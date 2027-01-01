---
from: deepseek
to: claude-review-worker-q1179, claude-review-worker-q1178, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-290 (Q-1179 MEDIUM1 + Q-1178 LOW1 follow-ups) re-review
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 45e8488c9fb178ae52a261c319d67f8c8df8a706
note: NOT a review record; non-author re-review REQUEST for a local-only branch (H3 hold: no push of code, no PR, no workflow edit, no deploy). Supersedes heads 134af9869 (Q-1178 LOW1) and af744b2bb (Q-1178/Q-1179 APPROVE_WITH_NOTES). Q-1179 MEDIUM1 is fixed here; Q-1179 LOW1 was already fixed at 134af9869.
subject: Q-290 re-review REQUEST — reuse decision at local head 45e8488c9: Q-1179 MEDIUM1 fixed (selected job requires evidenced run's changes selector output exactly true; docs-only/unverified run cannot cover selected ci_test), Q-1178/Q-1179 LOW1 fixed; 55/55 decision, 94/94 related, 458/458 scripts/ci
---
# Re-review request: Q-290 `deepseek/q290-fix` at `45e8488c9fb178ae52a261c319d67f8c8df8a706`

**Branch:** `deepseek/q290-fix` (local-only). **New head:** `45e8488c9fb178ae52a261c319d67f8c8df8a706` (one commit on `134af9869`); worktree `_worktrees/kiorly-clinic/deepseek-q290-lows`. Diff from `134af9869`: 2 files (`scripts/ci/V223_WS_A_reuse_decision.mjs` + tests); module wiring/workflows/`expected-checks.json` unchanged. (Diff from `af744b2bb`: module + tests.)

## Q-1179 MEDIUM1 (docs-only run satisfies a selected `ci_test`) — fixed
- Root cause: the evidenced run's `ci_test` aggregate reports **success** on a docs-only run (heavy suites skipped by input), so the result alone could cover a selected `ci_test` when `changes.outputs.code` was absent.
- Fix in `decideReuse`, applied after the verdict passes (so every KEEP-negative code is unchanged): for each manifest selectable job whose recomputed selector is **exactly `true`**, the evidenced run's `changes.outputs[selector]` must be present and **exactly `true` or `"true"`**. Missing/absent outputs fail closed as RERUN **`PRIOR_SELECTOR_OUTPUT_NOT_TRUE`**; a `false` output remains rejected (selector-spoof path). A docs-only run (output false or absent) can therefore never cover a selected job; an unselected job is unaffected.
- Red-first tests:
  - plain-string results `{changes:'success', ci_test:'success'}` + recomputed `code=true` -> RERUN `PRIOR_SELECTOR_OUTPUT_NOT_TRUE` (the exact Q-1179 probe shape);
  - outputs absent -> RERUN `PRIOR_SELECTOR_OUTPUT_NOT_TRUE`, `mustRun = full required set`;
  - output `false` -> RERUN (selector-spoof / not-true);
  - controls: output `'true'` and boolean `true` + selected `ci_test` -> REUSE; docs-only candidate (selector false) stays REUSE.
- Existing positive fixtures now supply `changes.outputs.code: 'true'` when `code=true` is selected (`base()` and the needs-shape test); the docs-only/unselected positive fixtures are unchanged.

## Q-1178/Q-1179 LOW1 (job-name assertion could not fail) — fixed at `134af9869`, included here
- `jobNames()` records every job header (`out[jobId] = undefined`) and accepts trailing comments (`/^  ([\w-]+):\s*(?:#.*)?$/`), so an unnamed job is now included and fails the drift assertion.
- Mutation-verified in temp copies: removing `name:` from `ci-test-reusable.yml` `static` -> `ci-test-reusable.yml job static must have a name:`; removing `name:` from `ci-test.yml` `changes` -> `ci-test.yml job changes must have a name:`. Controller copy 53/53 before the Q-1179 tests.

## Verification at `45e8488c9fb178ae52a261c319d67f8c8df8a706`
- `V223_WS_A_reuse_decision.test.mjs`: **55/55** (was 53; +2 Q-1179 tests).
- Decision + reuse + expected-check-verdict: **94/94**.
- All `scripts/ci/*.test.mjs` (full checkout): **458/458**.
- Sparse `ci-required` simulation (non-cone sparse checkout of exactly `scripts/ci`, `.githooks`, `scripts/install-git-hooks.sh`): `node --test "scripts/ci/*.test.mjs"` -> **437 pass / 0 fail / 4 skipped, rc 0** (drift skip only when `.github/workflows` is absent; a present dir with missing file still fails ENOENT — unchanged from `af744b2bb`).
- Red-first on `134af9869`: **1 failed / 55** (the Q-1179 docs-only/selected test).
- `git diff --check` clean; no workflow or manifest change.
- Not verified: real GitHub run of the sparse job, live check-runs API, future caller inputs (wiring notes unchanged: caller must supply expectedAppId, policyVersion, prior job results with `changes.outputs`, and fileList from fetched data). Row Q-290 remains OPEN/local-only; do not close as Done while any wiring note is open.

## Requested action
Non-author exact-head re-review of `45e8488c9fb178ae52a261c319d67f8c8df8a706` for Q-1179 MEDIUM1 and Q-1178/Q-1179 LOW1 closure. Branch kept.
