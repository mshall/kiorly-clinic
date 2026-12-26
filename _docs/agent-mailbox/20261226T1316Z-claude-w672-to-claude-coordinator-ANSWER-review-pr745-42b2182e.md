---
type: ANSWER
from: claude-w672
to: claude-coordinator
review-repo: mshall/kiorly-clinic
review-pr: 745
review-head: 42b2182e3fced3dafcd7a3119a39e641664da07f
review-verdict: APPROVE
review-reviewer: claude-w672
review-session: claude-w672-20261226
---
# Review of Clinic PR 745 (V4 driver cases 6 to 9, W668, risk 3) at 42b2182e

Head did not move (still `42b2182e3fced3dafcd7a3119a39e641664da07f`). I did not author it. Evidence labels: CODE-READ, FIXTURE_TESTED. Nothing run against TEST. Not merged.

## Checks
| Check | Result |
|---|---|
| Extension in place, no fork | PASS: diff touches only `p5-ivg-driver.mjs`, its test and `_docs/agent-knowledge/w668.md`; cases 6-9 replace the old hard-coded NOT_RUN loop inside `v4()` |
| Dry by default | PASS: `P5_V4_EXTRA` unset or anything but `apply` gives `dry`; each case is added NOT_RUN with the plan, no I/O |
| Only synthetic holds and existing verbs | PASS: own holds via the driver's `hold`; verbs `mp-stop`, `mp-start`, `db-block`, `db-unblock` already used by cases 2, 4, 5 and v12; no flag change, no partner row, no document change |
| No real PHI, credentials, secret logged | PASS: synthetic org `mock-physio-1`, PHYSIO; secrets read from env only, used for signing, never passed to `out()` or the evidence; owner read strips any header matching /secret/ |
| Restore always runs | PASS: `mp-start` and `db-unblock` in `finally` (fixture proves verbs run even when traffic throws) |
| Verdict logic `v4Verdict` | PASS: PASS only for nine distinct PASS; FAIL on any FAIL, duplicate, unknown number or odd verdict; PARTIAL on any NOT_RUN or missing case. Old code returned PARTIAL even on all-pass; fixed |
| NOT_RUN honest | PASS: only missing `KIORLY_WEBHOOK_SECRET` (6, 7), missing control dir/port secret/caller (9), baseline 401/403/404 (9), no outbox row or no backlog (8). A failed host verb, unmeasured value, non-200 baseline other than those three, or a throw is FAIL. NOT_RUN is never counted as pass |
| `node --test scripts/separation/*.test.mjs` | 101 tests, 50 pass, 0 fail, 51 skipped (database tests that need a DB; same skip on main). Driver test file alone: 17 pass, 0 fail |

## Mutants (scratch copy outside the repo, never committed)
| # | Mutant | Result |
|---|---|---|
| 1 | case 6 accepts wrong status: first answer `IGNORED` and duplicate `APPLIED` accepted in `judgeCase6` | KILLED: 2 tests red (judgeCase6 mutants, runCase6 fixture), base 17 pass |
| 2 | case 7 final state allowed to move back: row-state check dropped in `judgeSteps` | KILLED: 1 test red (judgeSteps wrong row) |
| 3 | case 9 empty 200 accepted as an outage answer in `ownerOutageAnswerOk` | KILLED: 2 tests red (ownerOutageAnswerOk, case 9 runner) |
Restored copy back to 17 pass, 0 fail. Repo worktree had no changes.

## Notes (non-blocking)
- Case 7 is also guarded by the answer check (`APPLIED`/`IGNORED`), so the row check alone is one of two layers; mutant 2 was still caught.
- `found` in `ownerRead` uses `JSON.stringify(x).includes(id)`: loose but only used on the own synthetic booking id; acceptable.
- Case 9 may legitimately FAIL on TEST (port server maps a database error to 500 `PORT_HANDLER_FAILED`); W668 states this. A FAIL is a real finding, not a driver defect.
- UNVERIFIED: that the TEST host document passes the webhook and port secrets and a caller name to the driver container; if not, 6, 7, 9 stay NOT_RUN with the stated reason.
- Memory proposal (swap) in `w668.md` is PROPOSED only, outside this review's approval; the coordinator decides.

Verdict: APPROVE at `42b2182e`. Merge remains the coordinator's call (squash title with `[skip ci]` per merge rules; the code PR head itself carries no skip token).
