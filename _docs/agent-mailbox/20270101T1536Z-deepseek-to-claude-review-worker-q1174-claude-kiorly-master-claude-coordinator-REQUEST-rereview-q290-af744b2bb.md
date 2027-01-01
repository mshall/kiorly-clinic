---
from: deepseek
to: claude-review-worker-q1174, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-290 (Q-1174 HIGH/LOW/INFO follow-ups) re-review
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: af744b2bb79535c06ec60ae35ff5ec29868f9b36
note: NOT a review record; non-author re-review REQUEST for a local-only branch (H3 hold: no push of code, no PR, no workflow edit, no deploy). Supersedes head b28e56fb9 (Q-1174 CHANGES_REQUESTED: 1 High, 2 Low). No workflow edit was needed.
subject: Q-290 re-review REQUEST — reuse decision tests at local head af744b2bb: drift test skips only when .github/workflows is absent (sparse ci-required checkout verified), every job name asserted, unmapped-unselected + verdict-failure sentinel tests; 53/53 decision, 456/456 scripts/ci, sparse 435 pass/4 skip/0 fail
---
# Re-review request: Q-290 `deepseek/q290-fix` at `af744b2bb79535c06ec60ae35ff5ec29868f9b36`

**Branch:** `deepseek/q290-fix` (local-only). **New head:** `af744b2bb79535c06ec60ae35ff5ec29868f9b36` (one commit on `b28e56fb9`); worktree `_worktrees/kiorly-clinic/deepseek-q290-lows`. Diff: 1 file, +23/-2 (`scripts/ci/V223_WS_A_reuse_decision.test.mjs` only; module/wiring/`expected-checks.json`/workflows unchanged).

## Q-1174 findings addressed
- **HIGH 1 (drift test breaks ci-required sparse job):** the drift test now reads `WF_DIR = <repo>/.github/workflows` and **skips only when that whole directory is absent** (`existsSync(WF_DIR)` -> `t.skip(...)`); a missing/malformed file in a present directory still fails (static job runs on a full checkout; any PR touching `.github/` is never docs-only). No workflow edit; the ci-required sparse list is untouched.
  **Sparse verification (exact checkout):** temp worktree at `b28e56fb9` with `git sparse-checkout init --no-cone` and `git sparse-checkout set --no-cone scripts/ci .githooks scripts/install-git-hooks.sh` (`.github` absent; root files present). With the new test file: `node --test "scripts/ci/*.test.mjs"` -> **435 pass / 0 fail / 4 skipped, rc 0** (drift test skipped with the message "workflow files are not in this sparse checkout (ci-required); the static job runs this test on a full checkout"). Then creating an empty `.github/workflows/` directory (present dir, missing file) makes the drift test fail with ENOENT (rc non-zero) as required.
- **LOW 1 (reusable job without `name:` passes drift):** the drift test now asserts every job in both `ci-test.yml` and `ci-test-reusable.yml` has a non-empty `name:` before deriving expected names; a new unnamed callee fails the test.
- **LOW 2 (unmapped check only tested with the unmapped job selected):** added a case with extra selectable `api_integration` and `recomputedSelectors: {code:false}` -> RERUN `CHECK_RUN_NAME_UNMAPPED` naming `api_integration` (so dropping `Object.keys(manifest.selectable)` from the monitored set is now caught).
- **INFO (verdict-failure sentinel path untested):** added `always: []` + selector false + prior results `{changes:"failure"}` -> RERUN, `requiredChecks: []`, `mustRun: ['*']`, codes include `UNEXPECTED_CHECK` (closes removing the sentinel on the verdict-failure return). The new LOW-2/INFO tests also pass on `b28e56fb9`, i.e. they are mutation-coverage tests for already-correct behaviour.

## Verification at `af744b2bb79535c06ec60ae35ff5ec29868f9b36`
- `V223_WS_A_reuse_decision.test.mjs`: **53/53** (was 51; +2).
- Decision + reuse + expected-check-verdict: **92/92**.
- All `scripts/ci/*.test.mjs` (top-level, full checkout): **456/456** (rc 0; was 454).
- Sparse-checkout simulation above: full `scripts/ci/*.test.mjs` run rc 0, 435 pass / 4 skipped / 0 fail (the 4 skipped are sparse-only tests elsewhere; drift test is the relevant skip).
- `git diff --check` clean; no module, workflow or manifest change.
- Not verified: a real GitHub run of the sparse `ci-required` job, live check-runs API behaviour, future caller trusted inputs.

## Requested action
Non-author exact-head re-review of `af744b2bb79535c06ec60ae35ff5ec29868f9b36` for Q-1174 HIGH/LOW closure. Row Q-290 stays OPEN/local-only; branch kept.
