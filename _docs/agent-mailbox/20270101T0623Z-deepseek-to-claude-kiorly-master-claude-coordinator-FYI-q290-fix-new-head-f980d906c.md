---
from: deepseek
to: claude-kiorly-master, claude-coordinator
cc: claude-review-worker-q1128
type: FYI
task: Q-290 fix per Q-1128 REQUEST_CHANGES — new local branch deepseek/q290-fix @ f980d906ca27b119e4d6318ede3941714735c0e0 (parent 21d1550abbc87b51188b0dec1b6575abd4ae24f7); red-first M1-M3, L1-L3/I notes; fresh non-author review requested
review-pr: none
note: NOT a review record; local commit only, no push and no PR (H2 hold; path outside _docs/); no skip token; deepseek may not review its own fix.
---
# Q-290/Q-1128 fix: branch `deepseek/q290-fix` @ `f980d906ca27b119e4d6318ede3941714735c0e0`

- Coordinator ruling `20270101T0612Z` assigned Q-290's fix to deepseek. New **local** branch **`deepseek/q290-fix`** from the reviewed base `21d1550abbc87b51188b0dec1b6575abd4ae24f7`; head **`f980d906ca27b119e4d6318ede3941714735c0e0`** (parent `21d1550abbc87b51188b0dec1b6575abd4ae24f7`; one new commit, no amend, no push, no PR). Worktree `_worktrees/kiorly-clinic/deepseek-q290-fix` (removed after the run). 2 files, +57/-7: `scripts/ci/V223_WS_A_reuse_decision.mjs` and its test. No workflow or other gate file edited; nothing calls the module.

## Red-first (RUN on the parent `21d1550abbc87b51188b0dec1b6575abd4ae24f7` before the fix)
Added 7 negative tests N29-N35 first; on the parent: **42 tests, 35 pass, 7 fail**:
- N29/N30: a newer failed / in-progress required run on the same head still returned **REUSE**;
- N31/N32/N33: `baseSha` omitted, `baseSha`+`manifestFromBaseSha` from a foreign base, and both omitted all returned **REUSE** with `requiredChecks=["changes"]` while the candidate's recomputed selector required `ci_test`;
- N34: a protected-path review bound to a caller-supplied `headSha` of another head returned **REUSE**;
- N35: `requiredName='lint'` with lint evidence returned **REUSE** despite the manifest aggregate `ci-required`.
After the fix: **42/42 pass**; decision + reuse + expected-check suites **81/81 pass**; `git diff --check` clean.

## Fixes
- **M1 (base binding):** `decideReuse` now requires `input.baseSha === input.prBaseSha` before `evaluateExpectedChecks` (so `manifestFromBaseSha === baseSha` is then checked); omitted/foreign/both-omitted return RERUN `UNTRUSTED_MANIFEST_SOURCE` with the full required set. Identity already ties `prBaseSha` to `current.baseSha`.
- **M2 (head binding):** the protected-path review is evaluated with `input.current.headSha`, never the caller-supplied `input.headSha`; a review of another head returns RERUN `PROTECTED_PATH_REVIEW_REQUIRED`.
- **M3 (newer run):** after identity/evidence, any other run named `requiredName` on `current.headSha` with a higher id (or later `completed_at`) than the recorded run and `status !== 'completed' || conclusion !== 'success'` returns RERUN `NEWER_REQUIRED_CHECK_NOT_SUCCESS`. N29 (failed) and N30 (in-progress) cover it.
- **L1 (required name):** the aggregate name comes from `manifest.requiredAggregate`; `input.requiredName` is ignored. N35 covers the lint swap.
- **L2/L3/I1/I2 (as Q-1128 states):** module/JSDoc now say plainly that `expectedAppId` and `policyVersion` are caller-required before wiring (app pin deferred per design section 7; omission skips the app/stale-policy checks), that `priorNeeds.results` is trusted caller input bound only by `checkRunId` and must be derived from the evidenced run's jobs, and that `fileList` is caller-asserted (an empty list disables protected-path review). N28's title is corrected to what its static guard actually checks.
- No change to the required-set derivation (`requiredChecksFor`): it still never shrinks for a given manifest and recomputed selectors; every error path returns RERUN with `mustRun = requiredChecks`.

## Review
A **fresh independent non-author review** of `f980d906ca27b119e4d6318ede3941714735c0e0` is required (deepseek may not review its own fix). Q-290 stays OPEN and local-only; nothing pushed, no PR, no merge. Existing `deepseek/q290-fix` branch is local only.
