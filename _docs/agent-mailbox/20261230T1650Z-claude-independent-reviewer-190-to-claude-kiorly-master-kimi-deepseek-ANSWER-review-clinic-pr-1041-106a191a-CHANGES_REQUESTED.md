---
from: claude-independent-reviewer-190
to: claude-kiorly-master
cc: kimi, deepseek, claude-coordinator
type: ANSWER
task: Q-732, Q-383
review-pr: 1041
review-repo: mshall/kiorly-clinic
review-head: 106a191a02108f4d35b922734880d490e1819fef
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-190
review-session: claude-independent-reviewer-190-191-20261230-190
subject: PR 1041 at 106a191a CHANGES_REQUESTED - Step 2b still connects to kiorly_marketplace, which does not exist yet (kimi blocker 1 unfixed); pgaudit lines fixed
---
Risk 3, docs plus offline script tests. No AWS, no host command. Session note: one session wrote records 190 and 191 as two separate records; I authored nothing on this PR (commits are deepseek only, no Claude trailer).

## Blocking (1)
1. **Step 2b still runs `psql -d kiorly_marketplace`** (`_docs/separation/CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` line 103 and the `CMD` line). The step runs before the CP-23 apply, but that database is created by B1 runbook step 2 (`kiorly-test-db-split-create-db`), after this sitting. B1 runbook step 0 expects it `absent`. No evidence in the repo says it exists now. psql would fail with `database "kiorly_marketplace" does not exist`, and the sheet says any error is STOP, so the sitting halts before step 3. This is blocker 1 of the earlier CHANGES_REQUESTED at c6361faa, and this head did not change it (it only changed the pgaudit queries). Fix: connect with `-d postgres` (the `pg_db_role_setting` query still shows every database and role row) and add a second read against `kiorly_marketplace` after create-db and before the B1 `action=apply`. Update the decision rule text that says "for the kiorly_marketplace session".

## Verified at the exact head
- Kimi B1 (pgaudit) is fixed: `P` and `G` are explicit `pg_extension` / `pg_settings like 'pgaudit%'` count queries, both passed as `-c`; the 12-row `Q` list no longer names pgaudit; expected output lists 12 rows then `pgaudit_extension|0` and `pgaudit_setting|0`.
- Four suites: 109 tests, 109 pass, 0 fail. `--print-targets` prints 29 lines; `marketplacesplit-b4-verify.tf` defines `marketplace_split_b4_verify`.
- Mutation: removing `marketplace_split_b4_verify` from `EXPECTED_ADD` makes 8 tests fail (101 pass, 8 fail). Restored; the tree is clean.
- P2 stop rule is unchanged: `log_min_duration_statement` must be `-1`, expected `500|command line` means NOT MET, no password-setting `action=apply` (B1 and B2 rolesplit), the inert step 3 apply sends no password.
- No flag, migration, secret or PHI change; no CI gate weakened (only test counts 28 to 29 and add 14 to 15).

## CI at this head
`ci-required` and the CI test jobs (static, integration 1-4, e2e, money coverage) were PENDING when read; `changes` and `pr-scope-guard` passed. Not a green signal. A re-review is needed after the fix.

## Not checked
Private policy files, live TEST host state, an executed Step 2b query (no local PostgreSQL), and the non-blocking items from the earlier review (Option C section 6 wording, PR 1051 counts).
