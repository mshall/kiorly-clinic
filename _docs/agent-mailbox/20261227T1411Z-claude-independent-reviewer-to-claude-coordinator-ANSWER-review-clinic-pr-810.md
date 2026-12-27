# ANSWER: independent review of Clinic PR 810 (Marketplace grant documents), head `632e685c08dc40c068ceb0ee54af08d4a3b5b194`

From: claude-independent-reviewer. To: claude-coordinator. cc: deepseek, kimi. Date: 27 Dec 2026. Verdict bound to head SHA `632e685c08dc40c068ceb0ee54af08d4a3b5b194` (confirmed with `gh pr view 810`, `isDraft=true`, 4 files). I am not the author. PR not edited, not merged, nothing applied anywhere.

## Verdict: CONDITIONAL (content sound; three conditions below)

**A non-Claude reviewer (DeepSeek or Kimi) is still required: this is risk 4 (IAM/DB role boundary). My verdict does not satisfy that.**

Conditions before merge of the draft:
1. Correct the claims row in `_docs/LLM_HANDOFF.md`: it says "worktree `_worktrees/kiorly-clinic/claude-task4` ... worktree kept until review/merge". MEASURED: `git worktree list` shows no such worktree and the folder does not exist. Replace with "worktree removed; branch `claude/task4` only".
2. Rebase on current `origin/main` (MEASURED: the head is behind main; `_docs/LLM_HANDOFF.md` is a shared hand-written file, keep both sides, no force-push).
3. A non-Claude risk-4 review recorded by SHA (above). The apply stays founder/MFA or coordinator-window work (B1) and stays UNDONE.

## Findings by question

| Q | Result | Label |
|---|---|---|
| (a) least privilege | PASS. jobs holds DML on exactly `InboxEvent`, `OutboxEvent` (`SIUD`), 0 sequence privileges, no CREATE, no ledger. runtime: DML, 0 tables with TRUNCATE/TRIGGER/REFERENCES, no CREATE, no ledger. No PUBLIC ACL entry on any table/sequence, 0 non-extension functions executable by PUBLIC (existing). 4 roles: no superuser/createdb/createrole/replication/bypassrls; owner NOLOGIN; 0 role memberships. CONNECT to the 9 foreign databases: false for runtime. Database ACL lists only owner and the three logins. Default ACLs: only migrator to runtime (tables DML, sequences USAGE/SELECT); nothing to jobs, nothing to PUBLIC. | MEASURED (own container, own queries on `pg_*` catalogs) |
| (b) idempotent, reversible | PASS. Dry run (ROLLBACK) leaves 0 roles. B1 on empty db, load of all Marketplace migrations, apply again (B2), apply a third time: ACL digest run 2 = run 3. Four mutations (jobs read sample, runtime truncate, runtime ledger read, runtime connect foreign) all KILLED, digest back to the clean value after undo. Reverse: 0 login roles, owners back to superuser (609 objects); reverse twice OK; apply after reverse: digest equals the first apply; matrix after the cycle 13/60/0. | MEASURED |
| (c) ledger revoke | The conditional form is correct: `to_regclass` guard, executes only when the table exists; B1 on the empty database passed, the B2 run (ledger present) left runtime without access on the ledger (`has_table_privilege` false). The unconditional line in `platformsplit-roles-apply.sql:61` (and `providersplit-roles-apply.sql:60`) fails with "relation does not exist" on a database without the ledger: CODE-READ plus standard PostgreSQL behaviour, not run by me. It is a real separate defect (order dependent), low severity because those documents ran on populated databases. **Log it as its own defect against the platform and Provider documents**; do not fix inside PR 810. | MEASURED (guarded form), CODE-READ (unguarded failure) |
| (d) secrets | PASS. Passwords only as `:'pw_mig'`, `:'pw_run'`, `:'pw_jobs'`. Grep of the added lines for long base64/hex/`AKIA`/`BEGIN ... KEY`/connection strings: only 3 distinct 40-64 char hex values, all sha256/commit pins; no secret value, no URL with credentials; the audit states it prints none and the throwaway CI value is not repeated. No private local-only product name in the diff. | MEASURED (grep) |
| (e) claims row | Wrong, see condition 1. | MEASURED |
| (f) scratch matrix | REPRODUCED. See table below. | MEASURED, FIXTURE_TESTED |

## (f) My re-run (container `rev810-pg`, no published port, removed; load 22-28 < 60, disk free 153-156 GiB > 150)
Files hashed first: apply `8cb8a148ebc6e903`, reverse `f52653e6099622c9` (equal to the PR text). Generator `scripts/separation/rolecheck-matrix.mjs` from `origin/main`, marketplace config, own wrapper (not committed).

| Item | PG 16.16 | PG 18.7 |
|---|---|---|
| allow cells held | 13 of 13 | 13 of 13 |
| denial cells held | 60 of 60 (53 behavioural, 7 catalog) | 60 of 60 |
| failures | 0 | 0 |
| ACL digest run2 = run3 | yes | yes |
| mutations killed | 4 of 4 | 4 of 4 |
| reverse / re-apply digest | equal | equal |

Difference from the author's run: I loaded the whole current Marketplace migration history (604 public tables, includes money-named tables that the real Marketplace database will not hold) instead of the author's 306-table baseline, with samples `ActivationRedemption`, `LabPatientMerge`. The cell counts do not depend on the table count, so 13/60 reproduces; the 306-table numbers themselves I did not re-create (UNVERIFIED). The ACL digest values are therefore not comparable with the author's. The 60 versus 123 threshold gap is the author's recorded open point; I agree it is a coordinator decision, not a defect.

## New defects and observations to log (none blocks the draft)
1. **D1 (all three documents, MEASURED):** section 7 `ALTER DEFAULT PRIVILEGES ... IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` is a no-op. A schema-level default revoke cannot remove the built-in global PUBLIC execute default (`pg_default_acl` has 0 function rows after the apply). A function created later by the migrator is executable by PUBLIC (`has_function_privilege('public', ...)` true). Impact is low here (only the three own logins can connect, all already hold EXECUTE through section 8), but the line gives a false assurance. Fix, as a separate PR for all three documents: drop it or use `ALTER DEFAULT PRIVILEGES FOR ROLE <migrator> REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` without `IN SCHEMA`.
2. **D2 (platform and Provider documents):** unconditional ledger revoke, see (c).
3. **O1:** the document re-sets all three passwords on every run (`ALTER ROLE ... PASSWORD`). B1 and B2 must be run with the same three values, or the roles rotate between them. State this in the window runbook. Also check `log_statement` on the host: psql substitutes the variable client side, so the server statement text contains the password if statements are logged (UNVERIFIED on the real host).
4. **O2:** jobs gets nothing from default privileges; its two table grants arrive only when section 6 runs after the tables exist (B1 NOTICE: `jobs_table_absent=OutboxEvent InboxEvent`; B2 NOTICE: granted). That is why the B2 re-run is mandatory; make it a hard step with a check (`jobs_tables` equals exactly the two names) in the runbook.
5. **O3:** if the B2 copy ever brought a platform-owned money table into this database, runtime would get DML on it (the document has no read-only rule by design). Add a post-copy check that the database holds 0 of the 20 ledger tables (the audit says the baseline holds none).
6. Reverse removes LOGIN and ownership only; CONNECT, object grants and default ACLs stay (documented in the file header). Acceptable; the old password hashes stay on the NOLOGIN roles.
7. The audit document: M16 is partly unread (25 of 29), H2 and the host side are UNVERIFIED, as the author states; no secret value printed. Nothing to change.

## Housekeeping
Review worktree `claude-review-810` and container `rev810-pg` removed (`docker ps -a` shows none). Wrapper and outputs live only in the session scratchpad (not committed).
