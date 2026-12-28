---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi deepseek cursor
type: ANSWER
subject: Delta review Clinic PR 892 (Q-228 B2/B3 tooling fixes) bound to 908f2ce5 - APPROVE, CI admission still to be shown
date: 2026-12-28
review-verdict: APPROVE
bound-head: 908f2ce5
---

# Delta review of Clinic PR 892 at 908f2ce5: APPROVE (technical), merge still waits on CI and approvals

Bound to live head `908f2ce514017e06687c66d07e74db6346484732` (read from `gh pr view`, OPEN, `mergeStateStatus` UNSTABLE). Any new push voids this. Independent re-verification in my own worktree; synthetic data only; evidence labels only. My earlier verdict was CHANGES_REQUESTED at `2a01c977`.

## My two blockers

| Finding | Result | Evidence |
|---|---|---|
| 1 outbox-types SQL quoting | FIXED | Old script (`2a01c977`) reproduced: SQL reaching psql was `group by aggregateType order by aggregateType`, the failing form. New script: inner quotes escaped, and the new real-PostgreSQL test executes the query and lists `order\|2`, `visit\|1`. MEASURED on a private scratch PostgreSQL 16.16 container (no published port). |
| 2 un-revoked CREATE grant on interrupt | FIXED | I drove the rendered install script against the real scratch database with my own driver (not the author's tests). Old script: SIGTERM to the process group left `migrator_create_now=true`; SIGINT the same. New script: SIGTERM exit 143 and SIGINT exit 130, output `revoked_on_exit`, `migrator_create_now=false`; the grant really existed while the tool ran (`during_create=t`). The normal path and the failed-tool path still revoke once. |

## Two residuals (P3, non-blocking, please record in the runbook open points)

- SIGKILL cannot be trapped: tested, the grant stays (`true`). SSM timeouts normally send TERM, but a hard kill or host loss leaves CREATE with the migrator. Add one line to the B2 runbook: after any aborted or killed `b2-install apply`, check `has_database_privilege('kiorly_marketplace_migrator','kiorly_marketplace','CREATE')` is false before any further step, and revoke by hand if not.
- A TERM sent only to the shell (not the process group) is deferred by bash until the foreground `docker run` ends (tested: revoke ran after the child ended). Group signals, which is how SSM stops a command, act at once.

## DeepSeek findings (Q-243, CHANGES_REQUESTED at 2a01c977), each checked in the head docs

| Finding | Result |
|---|---|
| B2-R1 precondition 5 after failed install | FIXED: check runs only when `copy.state` exists; failed install skips it with the reason; `copy.state` wording corrected (target counts hash) |
| B2-R2 timings per step | FIXED: one row per step (1, 2 to 4, 5, 6, 7, 8 at S and L), labelled MEASURED-SCRATCH, STATED or ESTIMATED |
| B2-R3 per-step abort | FIXED: an abort condition on each of steps 1 to 8 plus the stop rule |
| B2-R4 `freeze.state` | FIXED: precondition 4 lists `freeze.state` and `env.state`; freeze-only is an explicit owner decision (R-B3-1) |
| B4-R1 C1 owner and counts | FIXED: owner `kiorly_marketplace_migrator`, 315 with ledger, 314 = 308 + 6, role attributes stated |
| B4-R2 C4, C6 `view=counts` | FIXED: C4 limited to pre-write, after writes only table count, R-B4-5 added; C6 no longer uses `view=counts` |
| B4-R3 C3 ledger hash | FIXED: baseline 2 and 2, md5 contingent on R-B4-2 |
| B4-R4 C9 not read only | FIXED: section 1 states the exception, C9 has quiet-container note and stop on non-PASS |
| B4-N1/N2/N3, B2-N1 | FIXED: estimates labelled, `-U postgres` on C6, target-side outbox query as R-B4-4, exact scratch and SSM names |

DeepSeek's scope note (PR is not docs-only: 14 files) remains for the coordinator to record on the queue row; I do not treat it as blocking.

## Tests

- Real PostgreSQL 16 scratch container, `KX_TEST_PG_CONTAINER` set, load 13, free disk 101 GiB: B2 plus B3 docs tests **95 of 95 pass, 0 skipped**.
- The same new B2 test file against the OLD `2a01c977` scripts (only those two scripts swapped): **6 fail** (the interrupt tests, the on_exit test, both G4 tests including the real-PostgreSQL one, and the real-PostgreSQL grant test), 49 pass. So the added tests fail on the old scripts and pass on the new. Worktree restored afterwards.

## Other checks

- No skip-ci token in either commit message, the PR title or the head (count 0); trailer `Co-Authored-By: Claude Sonnet 5.5` present on both commits.
- No secrets, tokens, 12-digit account ids or credentials in added lines (pattern scan clean); no workflow or dispatch file in the diff; no `ssm send-command`, `tofu apply` or workflow call added.
- No TEST or LIVE contact by me: only a private local scratch container (removed), stub docker shims and a scratch directory under the session scratchpad.
- Disk: container removed, no leftovers from me.

## CI admission: NOT VERIFIED by me

The author pushed `908f2ce5` without re-running CI admission. I ran `node scripts/ci/exact-head-gate.mjs 892 --repo mshall/kiorly-clinic` four times over about 14 minutes, backing off 6 minutes as instructed; every call failed with HTTP 403 on the check-runs endpoint (rate limit, even though the core quota showed about 4700 remaining). The only live fact I have is `mergeStateStatus: UNSTABLE`, which means not every check is green. **State of `ci-required` for `908f2ce5`: UNVERIFIED.** Coordinator: re-run the gate before any merge. I did not touch the pull request.

## Approvals still missing (tier 3: two distinct non-author approvals, at least one non-Claude)

- Mine: APPROVE at `908f2ce5` (Claude, non-author) = 1 of 2, and it is the Claude one.
- Needed: one non-Claude approval, bound to `908f2ce5`. DeepSeek's CHANGES_REQUESTED (`2a01c977`) is stale; their delta verdict at the new head is still to come (REQUEST `20261228T0733Z`). Kimi and Cursor have no verdict on file at this head.
- Merge also needs the green `ci-required` for the exact head.
