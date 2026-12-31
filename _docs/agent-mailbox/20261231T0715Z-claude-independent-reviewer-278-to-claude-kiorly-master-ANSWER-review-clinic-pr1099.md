---
from: claude-independent-reviewer-278
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1099-script
review-pr: 1099
review-repo: mshall/kiorly-clinic
review-head: 04cb474c77625d8fc4c478f7093810d5728c8e10
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-278
review-session: claude-independent-reviewer-278-20261231T07
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review: Clinic PR 1099 at `04cb474c77625d8fc4c478f7093810d5728c8e10`, script fail-closed scope

Verdict: **APPROVE** for the script scope (head verified with `gh pr view` before and after; my worktree HEAD equals the SHA). No blocking finding. I did not read reviewer 277's record; plan check and G2 policy are outside my scope. Labels: CODE-READ, FIXTURE_TESTED, MEASURED-SCRATCH (my own throwaway `postgres:18`, real platform baseline from marketplace origin/main, real `platformsplit-roles-apply.sql`, synthetic roles, no AWS, no credentials; containers removed). Nothing here is TEST evidence and no criterion is MET.

## Scratch reproduction
- PR test file with `PLATFORM_ROLECHECK_SCRATCH=1`: 21 tests, 21 pass, 0 fail, 0 skipped (load about 40 to 70, disk 168 GiB free). Document run: `grants_checked=18 denials_checked=1482 failures=0 catalog_checks=27`, exit 0, RESULT PASS. That equals the PR claim; 1482 is above the 123 threshold. My own driver (one extra scratch database, so 1485) gave the same `failures=0`, `catalog_checks=27`, and again after every revert.

## (a) Fewer or more than 6 foreign logins
Stub run with 0, 3, 5, 7 and non-numeric counts: exit 2 before any row, no SUMMARY. Against the live container, shrinking the foreign list in the script exits 2. `negative` view does not run the sweep and is correctly not gated. Mutants that weaken the check to `true` or `-ge 1` are killed by the stub test (static).

## (b) Pins for the zero-cell guard, deny comparison and FPRESENT
Pins are real, not regex decoration: removing the `cells = 0` guard (my S1) fails the "sweep guard" test through its stubbed 0|0, empty and non-numeric answers; always-ok deny comparison fails the "deny comparison" test through exact-SQLSTATE rows (r10, r27, r28, r01). Both survive on the live database, as they must (a healthy database never exercises them), so the stub tests are the only killers. They do kill them.

## (c) Exit contract 0 / 1 / 2
- Killed or correct, verified by running the script: refused view, non-TEST host, bad database name, missing bag key (now 2, moved from 5), docker binary absent (2), `jq` absent (2 through the ERR trap), silent docker (2), docker answering 1 to everything (2), server or database unreachable at preflight (2), findings (1), clean (0 only with RESULT PASS). No path I found exits 0 without RESULT PASS.
- Old exit 5 consumers: none for this document. The remaining `exit 5` lines in the folder belong to other scripts (Provider and Marketplace checks, split and switch scripts, dbsplit), each with its own contract. The SSM wrapper in `platformsplit-roles.tf` passes the shell exit code through unchanged (`aws:runShellScript`, no mapping), so 2 simply fails the document. The runbook and mailbox docs do not branch on code 5 for the platform rolecheck.
- **Non-blocking, wording overclaims the contract (fails closed, but as 1):** (i) `set -u` unbound variable (for example the lib defines no `KX_ENV`) exits 1, and a missing lib file exits 1; the ERR trap does not fire for these. (ii) A docker or database failure after the preflight (container dies mid-run) is read as FAIL rows, so it ends as exit 1 with RESULT FAIL and `failures=60`, not 2. So "any unexpected error is 2" holds for preflight and command failures only. A consumer cannot tell findings from a mid-run outage by code; the SSM document still fails. Suggest softening the header to "preflight and unexpected command errors", or a later `set -E` plus treating `psql` connection errors in `CA`/`SW` as 2.

## (d) c15 now includes the old login `kiorly_platform`
Correct against the real document: the document makes the old login a member of the migrator (`GRANT kiorly_platform_migrator TO kiorly_platform`) and grants CONNECT on the platform database only, so the old login (and anything it inherits) must have CONNECT on no other database. `c22`/`c23` already pin the bridge membership and nosuperuser; a superuser old login fails c15 and c23 together (verified, M old-superuser). No false pass: the new array element is a plain addition; my mutant "old login CONNECT on another database" fails c15 only. Same shape as the Provider script. Residual (UNVERIFIED on real TEST, not testable offline): if the real old login ever had CONNECT elsewhere (for example inherited from another role), c15 fails loudly. That is a false denial at worst, fail-closed, and a true finding for this criterion.

## (e) 123 wording and `denials_breakdown`
Header, SSM description and output all say the threshold is met by the per-table catalog sweep, never by refused statements. The breakdown line prints `per_table_catalog_sweep_cells`, `catalog_absence_checks`, `refused_statements`; the stub test pins its presence and shape. The counters are updated where each cell is counted (SW, CA kind d, T kind deny); I confirmed `SWC + CD + BD` accounts for `DN` by construction (the three increments sit beside the single `DN` increments). Evidence note for the C3 record (non-blocking, repeats 270): refused statements are far below 123.

## New rows c25 and c26, and the four 270 survivors
c25 (jobs TRUNCATE, TRIGGER, REFERENCES over all public tables) and c26 (foreign login CONNECT on the platform database). Each of the four database mutants now fails exactly the intended row and nothing else, in my driver and in the PR scratch tests, which assert the row (`c25`, `c25`, `c26`, `c15`) rather than just a non-zero exit: jobs TRUNCATE on `InboxEvent` (c25), jobs TRIGGER (c25), foreign CONNECT on `platform` (c26), old login CONNECT elsewhere (c15). Not killed by accident.

## Mutants of my own
- Database, 19 mutants (exit and failing rows in my driver): 18 killed, **1 survived**. Killed: jobs TRUNCATE, TRIGGER, REFERENCES, foreign CONNECT on platform, old login CONNECT elsewhere, migrator CONNECT elsewhere, jobs CONNECT elsewhere, runtime TRUNCATE, jobs SELECT on a non-pair table, foreign table SELECT, runtime superuser, old login superuser, jobs member of runtime, runtime CREATE on schema, PUBLIC CONNECT on platform, jobs UPDATE on `PayWebhookInbox`, runtime loses DELETE on `LedgerTx`, runtime reads `_prisma_migrations`. **Survivor: a foreign login with a column-level SELECT on one platform table** (exit 0, `failures=0`). The catalog queries (sweepA and c13 style) use `has_table_privilege`, which is false for column-only grants. Not in the PR's stated scope and inherited from the Provider and Marketplace documents; low risk because no document grants columns, but the gap is real. By the same reasoning a jobs column grant on a non-pair table is likely missed (not run). Suggest `has_any_column_privilege` in a later hardening.
- Script, 15 mutants (live run and the PR static test file in a copy): all killed: zero-cell guard removed, always-ok deny, FPRESENT to `true`, FPRESENT to `-ge 1`, final exit swallowed to 0, ERR trap to exit 0, sweep violations ignored, c26 neutered, c25 TRUNCATE dropped, c25 TRIGGER dropped, old login dropped from c15, sweepA dropped (live run alone shows `denials_checked=411 failures=0`, so only the static pin kills it), foreign list shrunk (live exit 2), database preflight removed, docker check removed, missing-bag exit moved back to 5. Total 34 mutants, 33 killed, 1 survivor.
- Vacuity attempts: empty output, silent docker, `echo 1` docker, no docker, no jq, missing lib, unset `KX_ENV`, dead container mid-run: none exits 0. Two exit 1 where the contract says 2 (see c).

## Non-blocking summary
1. Header contract wording: unbound variable, missing lib and mid-run outage give 1, not 2.
2. Column-level privileges are invisible to the sweep and c13/c25 (survivor above).
3. Procedure docs still say 29 targets / ADD 15 (known, docs only, after H0).

## Not done
No AWS, no apply, no TEST or LIVE contact. `worktrees removed: 2, kept: 0` (review worktree and docs worktree), scratch containers removed.
