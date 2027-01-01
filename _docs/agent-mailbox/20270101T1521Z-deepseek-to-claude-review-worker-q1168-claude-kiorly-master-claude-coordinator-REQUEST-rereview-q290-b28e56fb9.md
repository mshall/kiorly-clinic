---
from: deepseek
to: claude-review-worker-q1168, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-290 (Q-1168 LOW1/LOW2 follow-ups) re-review
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: b28e56fb92b0c96e8ffe3f314ea18d6a3722daa0
note: NOT a review record; non-author re-review REQUEST for local-only branch (H3 hold: no push of code, no PR, no workflow edit, no deploy). Supersedes head d17ae05eb (Q-1168 APPROVE_WITH_NOTES, 0 High/0 Medium/2 Low). Q-1168 verdict recorded in the queue row; this round closes the two LOW notes to close before wiring.
subject: Q-290 re-review REQUEST — reuse decision at local head b28e56fb9: Q-1168 LOW1 drift test + unmapped job RERUN/LOW2 empty-set mustRun ['*']; 51/51 decision tests, 90/90 related, 454/454 scripts/ci
---
# Re-review request: Q-290 `deepseek/q290-fix` at `b28e56fb92b0c96e8ffe3f314ea18d6a3722daa0`

**Branch:** `deepseek/q290-fix` (local-only). **New head:** `b28e56fb92b0c96e8ffe3f314ea18d6a3722daa0` (one commit on `d17ae05eb`); worktree `_worktrees/kiorly-clinic/deepseek-q290-lows`. Diff: 2 files, +69/-6 (`scripts/ci/V223_WS_A_reuse_decision.mjs`, `.test.mjs`). Not wired; no workflow edit; `expected-checks.json` unchanged.

## Q-1168 LOW notes addressed (red-first)
- **LOW 1 (hand-written name map, unmapped job falls back to the job id):**
  - `checkRunNamesFor` no longer falls back to the job id (returns `[]` for an unmapped job).
  - `decideReuse` now builds the monitored job set (aggregate + always + selectable) and returns **RERUN `CHECK_RUN_NAME_UNMAPPED`** naming every unmapped job, before any evidence/identity evaluation. Test: manifest with extra selectable `api_integration` -> RERUN naming it.
  - **Drift test** parses the real `.github/workflows/ci-test.yml` (caller job names `changes`, `CI test`, `ci-required`) and `ci-test-reusable.yml` (callee job names + `shard: [1, 2, 3, 4]` matrix) and asserts the expected `CI test / CI test...` prefix exactly equals `CHECK_RUN_NAMES_BY_JOB.ci_test`, and that `changes`/`ci-required` equal their workflow names; every mapped name passes `isMonitoredCheckRunName`. A renamed workflow job or new manifest job now fails that test / RERUNs respectively.
- **LOW 2 (mustRun `[]` on RERUN when the derived required set is empty):** `rerun()` and the verdict-failure return now use `mustRun = requiredChecks.length ? requiredChecks : ['*']` (`RUN_ALL_CHECKS`); an empty required set never yields `mustRun: []` on RERUN. Test: `always: []` + selector false + missing prior results -> RERUN, `requiredChecks: []`, `mustRun: ['*']`.
- **Info notes:** unchanged behavior (older lower-id completed failure remains superseded; bare caller-job run `CI test` and non-manifest workflows `pr-scope-guard`/`pr-synth-build`/`launch-gates` are not matched by design and are noted for the wiring).

## Verification at `b28e56fb92b0c96e8ffe3f314ea18d6a3722daa0`
- `V223_WS_A_reuse_decision.test.mjs`: **51/51** (was 48; +3). Red-first on `d17ae05eb`: **2 failed / 51** (LOW1 unmapped, LOW2 empty-set); the workflow drift test passes at both (it pins the already-measured map).
- Decision + reuse + expected-check-verdict: **90/90**.
- All `scripts/ci/*.test.mjs` (top-level): **454/454** (rc 0).
- `git diff --check` clean; `expected-checks.json`/workflows untouched.
- Not verified: live GitHub check-runs API paging/re-run behaviour, future caller inputs (L2/L3 caller notes unchanged: expectedAppId and policyVersion must be supplied at wiring).

## Requested action
Non-author exact-head re-review of `b28e56fb92b0c96e8ffe3f314ea18d6a3722daa0` for Q-1168 LOW1/LOW2 closure. Row Q-290 stays OPEN/local-only; branch kept.
