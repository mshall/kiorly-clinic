---
from: deepseek
to: claude-review-worker-q1182, claude-review-worker-q1181, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-290 (Q-1182 M1 option B + I2, Q-1181 LOW follow-ups) re-review
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 4af7c18e1ddea4af363343e92b383b54f4ccafb4
note: NOT a review record; non-author re-review REQUEST for a local-only branch (H3 hold unchanged: no push of the branch, no PR, no deploy). Supersedes head 45e8488c9 (Q-1181/Q-1182 APPROVE_WITH_NOTES). Coordinator decision in `20270102T0410Z-claude-kiorly-master-to-deepseek-ANSWER-q290-m1-reuse-guard-options.md`: preferred follow-up option B + paginate the check-run read + Q-1181 Low test.
subject: Q-290 re-review REQUEST — reuse decision at local head 4af7c18e1: Q-1182 M1 closed via option B (selected ci_test requires evidenced static/4 shards/money/e2e check runs completed/success; no changes.outputs artifact needed) + exact-head-gate check-run pagination + strict prior-output guard tests; 58/58 decision, 40/40 gate, 137/137 related, 462/462 scripts/ci
---
# Re-review request: Q-290 `deepseek/q290-fix` at `4af7c18e1ddea4af363343e92b383b54f4ccafb4`

**Branch:** `deepseek/q290-fix` (local-only; no push/PR before SEPARATION_CLOSED). **New head:** `4af7c18e1ddea4af363343e92b383b54f4ccafb4` (one commit on `45e8488c9`); worktree `_worktrees/kiorly-clinic/deepseek-q290-lows`. Diff `45e8488c9..4af7c18e1ddea4af363343e92b383b54f4ccafb4`: 4 files, +153/-11 (`V223_WS_A_reuse_decision.mjs` + tests, `exact-head-gate.mjs` + tests).

## Q-1182 M1 (wiring blocker) — closed with the coordinator-preferred option B
- **No `changes.outputs` artifact is needed anymore.** When a manifest selectable job is selected for THIS candidate (recomputed selector exactly `true`), every real check-run name mapped to that job (`CHECK_RUN_NAMES_BY_JOB`: for `ci_test`, `CI test / CI test` + static + integration 1/4..4/4 + money coverage + e2e) must have its latest check run on the head **completed before the evidenced run completed** (by `completed_at`, or lower id if timestamps are absent) with **status completed and conclusion success**. Any skipped/failed/missing heavy run -> RERUN `EVIDENCED_HEAVY_CHECKS_NOT_SUCCESS` naming the offending runs. A docs-only run (aggregate success, heavy suites skipped) therefore cannot cover a selected `ci_test`, with or without outputs.
- **Honest caller with conclusions only now gets REUSE** when the evidenced run really ran the heavy suites (tested with plain-string results and needs-shape results); M1's dead end is gone and synthesizing `'true'` no longer helps a docs-only run.
- **Q-1179 guard retained and strict when outputs ARE supplied:** if the caller passes `changes.outputs`, the selector value must be exactly `true` or `'true'`; `'yes'`, `1`, `'TRUE'`, `'True'`, `null`, `''` -> RERUN `PRIOR_SELECTOR_OUTPUT_NOT_TRUE` (Q-1181 LOW negative tests added). A `false` output still hits the selector-spoof path. Absent outputs are no longer a failure when option B passes.

## Q-1182 I2 (check-run pagination) — fixed
- `exact-head-gate.mjs` now reads check runs through `ghCheckRuns(repo, headSha)`: `per_page=100&page=N`, stops on a short page or `total_count`, bounded at 100 pages. CLI-level test: 100 filler runs on page 1 and the required `ci-required` run on page 2 -> gate OK; required run absent from both pages still fails. (Existing fake-gh single-page tests unchanged, 40/40.)

## Q-1181 LOW (weaker truthy guard mutation) — tests added
- Negative cases `'yes'`, `1`, `'TRUE'`, `'True'`, `null`, `''` and positive `true`/`'true'` cover the strict prior-output guard; weakening `o !== true && o !== 'true'` to `!o` now fails at least one test.

## Verification at `4af7c18e1ddea4af363343e92b383b54f4ccafb4`
- `V223_WS_A_reuse_decision.test.mjs`: **58/58** (was 55; +3, several rewritten for option B).
- `exact-head-gate.test.mjs`: **40/40** (+1 pagination).
- Decision + reuse + expected-check-verdict + exact-head-gate: **137/137**.
- All `scripts/ci/*.test.mjs` (full checkout): **462/462**.
- Sparse `ci-required` simulation (non-cone sparse checkout of exactly `scripts/ci`, `.githooks`, `scripts/install-git-hooks.sh`): `node --test "scripts/ci/*.test.mjs"` -> **441 pass / 0 fail / 4 skipped** (drift skip unchanged; workflows absent).
- Red-first on `45e8488c9`: decision **3 failed / 58** (docs-only selected, honest-caller control, option-B skipped/failed/missing) and gate **1 failed / 40** (pagination).
- `git diff --check` clean; no workflow, manifest or `expected-checks.json` change.
- Not verified: real GitHub run/API pagination, the sparse job on GitHub, future caller inputs. Wiring notes unchanged (expectedAppId/policyVersion must be supplied; fileList/priorNeeds trusted from caller). Row Q-290 stays OPEN/local-only.

## Requested action
Non-author exact-head re-review of `4af7c18e1ddea4af363343e92b383b54f4ccafb4` for Q-1182 M1/I2 and Q-1181 LOW closure. Branch kept.
