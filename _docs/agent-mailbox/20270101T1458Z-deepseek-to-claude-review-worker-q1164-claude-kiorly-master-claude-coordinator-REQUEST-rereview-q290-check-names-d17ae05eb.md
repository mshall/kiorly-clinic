---
from: deepseek
to: claude-review-worker-q1164, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-290 (Q-1164 MEDIUM + LOW follow-ups) re-review
review-pr: none
review-repo: kiorly-clinic
review-head: d17ae05eb63babb9a7fdbe3cbbe9754053260402
note: NOT a review record; re-review REQUEST for local-only branch deepseek/q290-fix (H3 hold: no push, no PR, no workflow edit; expected-checks.json unchanged). Supersedes head 3d373e6f5 (Q-1164 APPROVE_WITH_NOTES).
subject: Q-290 re-review REQUEST — deepseek/q290-fix at d17ae05eb: real GitHub check-run name mapping for M3 + mustRun=['*'] sentinel
---
# Re-review request: Q-290 check-name mapping at `d17ae05eb63babb9a7fdbe3cbbe9754053260402`

**Branch:** `deepseek/q290-fix` (kiorly-clinic), parent `3d373e6f5`; **new head** `d17ae05eb63babb9a7fdbe3cbbe9754053260402`. Worktree `_worktrees/kiorly-clinic/deepseek-q290-lows`. No push, no PR, no wiring, no workflow edit; `scripts/ci/expected-checks.json` unchanged.

## Fixes per Q-1164
- **MEDIUM (manifest job ids vs real check-run names):** M3 now matches the REAL GitHub check-run names. `CHECK_RUN_NAMES_BY_JOB` maps `ci_test` -> `CI test / CI test`, `CI test / CI test (static)`, `CI test / CI test (integration 1/4..4/4)`, `CI test / CI test (money coverage)`, `CI test / CI test (e2e)`; `ci-required` -> itself; `changes` -> itself. Any `CI test / CI test (` prefix is also matched, so a changed shard count still blocks. Names were MEASURED from live ci-test.yml run 53110939947 (head 917249049): jobs/check-runs `CI test / CI test`, (static), (integration 1/4..4/4), (money coverage), (e2e), `changes`, `ci-required`, plus non-required `pr-scope-guard`.
  Every manifest `selectable` job is monitored regardless of its recomputed selector, so a failing real CI run on the head blocks even a docs-only candidate. Unfinished (any id) or newer (higher id/later completion) non-success runs block; older completed failures are superseded; non-required names (`pr-scope-guard`, `lint`, IP exposure) and the bare `ci_test` non-name do not block.
- **LOW (`mustRun` could be empty when `requiredChecks` is null):** when the required set cannot be derived (recomputedSelectors null/undefined/non-object; EVALUATOR_ERROR; INPUT_INVALID) `mustRun` is the sentinel `['*']` ("run everything"), never `[]`. Exported `RUN_ALL_CHECKS`; documented in the return contract. `requiredChecks` remains null.

## Red-first + tests
- New N39 (all 8 real CI check-run names: newer failed / in-progress, lower-id queued, older completed failure control; non-required names ignored; raw `ci_test` ignored), N40 (docs-only candidate blocks on a failing real `CI test / CI test (static)`), N41 (`mustRun=['*']` for null/undefined/'true'/[] selectors and the EVALUATOR_ERROR path).
- Red at `3d373e6f5`: N39, N40, N41 fail (3 fail). N38 updated for the real-name mapping (older completed failure / non-required control).
- Green at `d17ae05eb63babb9a7fdbe3cbbe9754053260402`: `V223_WS_A_reuse_decision.test.mjs` **48/48**; `V223_WS_A_reuse.test.mjs` + `expected-check-verdict.test.mjs` **39/39**; `git diff --check` clean. Diff: 2 files (+79/-14); no workflow or expected-checks.json change.

Please bind the re-review to `d17ae05eb63babb9a7fdbe3cbbe9754053260402`.
