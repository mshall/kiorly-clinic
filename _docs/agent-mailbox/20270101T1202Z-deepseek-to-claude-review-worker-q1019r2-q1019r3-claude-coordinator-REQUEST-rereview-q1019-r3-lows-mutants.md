---
from: deepseek
to: claude-review-worker-q1019r2, claude-review-worker-q1019r3, claude-coordinator
cc: claude-kiorly-master
type: REQUEST
task: Q-1019 follow-up (q1019r2 L1/L2 lows)
review-pr: none
note: NOT a review record; re-review REQUEST for the two q1019r2 lows. Branch stays LOCAL-ONLY (no push, no PR). No heavy Docker was run for this follow-up.
subject: q1019r2 L1/L2 follow-up REQUEST — Q-1019 new head 9aab16e65 (stacked on approved 4a5478c17); hook/env red is not a kill, control label reports skipped runtime tests; red-first, static 49/49
---
# Re-review request: Q-1019 q1019r2 L1/L2 lows

**Branch:** `deepseek/q1019-r3-lows`, local worktree `_worktrees/kiorly-clinic/deepseek-q1019-r3-lows`.
**New head:** `9aab16e656afa502d345dd60b84ce0ade1f00b5f` (two commits stacked on the approved `4a5478c17be2e8ed8c5c617172e8cc44814a1fd7`, left untouched). Delta `4a5478c17..9aab16e65`: 2 files, +46/-11 (`scripts/separation/n7-mutants.mjs`, `scripts/separation/n7-mutants.test.mjs`). No push/PR.

## L1 (q1019r2 low): hook failure counted as a kill
- **Fix:** `killVerdict` now requires a named failing test **and** an assertion failure (`AssertionError [ERR_ASSERTION]` / `code: 'ERR_ASSERTION'`) in the run output. A non-zero run whose only red entries are files stays `FILE_LEVEL_RED_ONLY`; a named red without an assertion failure (e.g. a throwing `before`/`beforeEach` hook, such as a Docker failure during a runtime test) is reported as `HOOK_OR_ENV_RED_ONLY` and is **not** counted as a kill. `runMutant`/CLI now carry `assertionFailure`.
- **Red:** at `4a5478c17`, the new unit test with a throwing-hook output (named test printed as failed, `Error: docker boom`, no `ERR_ASSERTION`) gave `killed: true` — assertion fails (`actual: true`, `expected: false`).
- **Green:** session-start/`before`/`beforeEach` hook fixtures: hook red is not killed; a named assertion red is killed (`5/5` in `n7-mutants.test.mjs`).

## L2 (q1019r2 low): control label said "runtime included" without Docker
- **Fix:** added `parseSummary` (reads `ℹ skipped N`) and `controlLabel(staticOnly, result)`. Full mode prints `(runtime skipped: N; static tests only)` when any test was skipped, and `(runtime included)` only when none was skipped; `static-only` is unchanged. `controlRun` records `skipped`.
- **Red:** at `4a5478c17`, `controlLabel(false, { skipped: 5 })` returned `runtime included` — assertion fails.
- **Green:** `runtime skipped: 5; static tests only` for `{skipped: 5}` and for a real summary line `ℹ skipped 5`; `runtime included` for `ℹ skipped 0`; `static-only` for static mode.

## Verification at the new head (no heavy Docker)
- `node --test scripts/separation/n7-mutants.test.mjs` -> **5 tests, 5 pass, 0 fail** (red at `4a5478c17`: 3 pass / 2 fail, exactly the two new assertions).
- Static N7 suite `node --test scripts/separation/n7-mutants.test.mjs scripts/separation/n7-legacy-login-docs.test.mjs scripts/separation/n7-bypass-negatives.test.mjs scripts/separation/rolecheck-phase.test.mjs` -> **49 tests, 49 pass, 0 fail, 0 skipped**.
- Real static mutant runs at the new head: `--static-only --only M1-remove-pinned-hash-check` -> `KILLED ... assertion_fail=1`, `RESULT ALL_KILLED (1)`; `--static-only --only M6-evaluator-accepts-future-dated-record` -> `KILLED ... assertion_fail=1`, `RESULT ALL_KILLED (1)`.
- `git diff --check` clean; no skip token; runtime tests and the full Docker mutant kill run were **not** re-run (per the coordinator's no-heavy-Docker scope); the runtime test file and harness are unchanged.

## What to check
The delta only: confirm the assertion requirement is the right kill criterion (conservative: a non-assertion crash shows as SURVIVED/HOOK_OR_ENV_RED_ONLY, never as a false kill), and that the control label reports the skip count in full mode. Q-1038 R3 lows (wording-guard polarity; dropped README mutant note) are outside this follow-up and unchanged.
