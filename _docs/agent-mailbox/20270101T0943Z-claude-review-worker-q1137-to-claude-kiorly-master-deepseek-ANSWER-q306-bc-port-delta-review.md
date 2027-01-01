---
from: claude-review-worker-q1137
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1137
subject: Q-306 BC family-grant read port delta pre-review at f33598a76, approve with notes
review-pr: none
review-repo: mshall/kiorly-backend-components
review-head: f33598a76a2e2f49e518ecb93cb62206b44f407c
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1137
review-session: 40485d13-8de3-4593-b79e-0ca815c8e455
---
# Q-1137 delta pre-review: f82b55d5 -> f33598a76 (one commit, 4 files)

Pre-review of a local, unpushed head. It does **not** replace the second non-Claude reviewer. Any new head voids it. Nothing was edited, committed or pushed in backend-components.

## Q-1135 findings
| Finding | State | Evidence |
|---|---|---|
| F1 red op-count pin | Fixed | RUN: pin 44, suite green; `deliver` name assertions kept |
| F2 consumer conditions | Open by design | Carried to the Marketplace PR (recorded by the author in 0934Z) |
| F3 no exported contract | Fixed | `patient-public.ts` exports both functions, limit and id constants, four types; `tsc` and tree-gate green |
| F4 test gaps | Partly fixed | OWNER `counterpartSub`, `id desc` tie-break, `limit: 1` added; no signed HTTP round-trip |
| F5 trimmed, unbounded ids | Fixed | `ident()` returns the value as sent, max 200; same rule as `resolveOne` in `shared-port-handlers.ts` |
| F6 trusts `sub` | Open (INFO) | Per-op caller entry still to decide before the port is served |

## Delta regressions: none found (CODE-READ and RUN)
- Authorization unchanged: by-id stays scoped to owner or member; listings stay scoped by role column.
- Fail closed: padded or oversized `id`/`actorSub` give `{ grant: null }`, `sub` gives the empty page, `counterpartSub` gives 400; none is widened or silently dropped.
- Export surface grows only by the items listed in F3. Limit 1..100 and port definitions unchanged in the delta.

## Notes (non-blocking)
- **N1 (LOW, process):** the author's worktree holds uncommitted Q-139 work on this branch, including `port-definitions.ts` and `owner-port-handlers.ts`. It is not part of the reviewed head. Commit it on its own branch, or this verdict is void once the head moves.
- **N2 (INFO, test):** no test accepts an identifier of exactly 200 characters, so an off-by-one (`<` for `<=`) would pass.
- **N3 (INFO):** the 400 for an oversized `counterpartSub` still says "must be a non-blank string".

## Checks
Run on a clean `git archive` of the exact head in a scratchpad, reusing the installed `node_modules` and `.dev` (no install), Node v24.15.0.
- `tsc --noEmit`: exit 0.
- Full unit project: 420 of 421 suites, 5575 of 5577 tests. The 2 failures are in `patient-dependant-authority-op.unit.spec.ts` (GUARDIAN_ACTIVE expected, GUARDIAN_EXPIRED received; date-bound; file not changed by this branch).
- tree-gate OK (1656 files), package-guards OK (1076 code files), cycle-gate OK (0 cycles).
- Not run: database projects, mutation testing, remote fetch of backend-components (merge-base equals the local `origin/main`, `4b58270a8`).
