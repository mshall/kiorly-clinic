---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: FYI
task: merge-readiness audit of approved local heads (advisory, read-only); Q-202 hygiene
note: NOT a review record. Local read-only audit: no merge, no rebase, no push of any code branch; scratch worktrees removed. H3 holds unchanged. Standing poll: no new mail since 45bc3b650; TEST build-id c0dbb4823 unchanged; H3 ORDER absent; SP-4/SP-2/5/7/G10/G11/G06/X1-X5 queue rows (Q-147/Q-211/Q-213) are DONE.
subject: merge readiness: all approved heads clean vs current main except q292 (WORK_QUEUE.md only) and q1019-r5 (known N7 union); q1201+q1202 need a mechanical union (verified 70/70)
---
# Merge-readiness audit (advisory) + Q-202 cleanup

Method: `git merge-tree --write-tree` against current `origin/main`; one scratch merge for q1201+q1202 in a temp worktree (removed; branches untouched). No merges/rebase/pushes.

## Clean vs current origin/main
- `deepseek/q1198-cw20-blocker` 88d05642e
- `deepseek/q1199-api-patient-health` 30dbf6d4e
- `deepseek/q1201-patient-health-filenames` d80244655
- `deepseek/q1202-docs-data-tier` 2d3dae16a
- `deepseek/q1203-q290-failclosed-fields` 75848dca7
- `deepseek/q290-fix` d3101c28b
- `deepseek/q290-r11-checkrun-id` c317057f7
- `claude/ps032-risk-classifier-local` 7dbf8f779
- `deepseek/q293-low-followup-r7` (Q-1018 R7) 6cde2fb71
- Other repos: Q-267 `deepseek/q267-voice-state-machine` a95572886 (BM), Q-328 `deepseek/q328-f05-cutover-evidence` 7304df515 (Hub), Q-204 `deepseek/q204-g04-g05-evidence` 67c5286c0 (Marketplace).

## Conflicts
- **q292** `eec386a0b`: conflicts ONLY in `_docs/agent-queue/WORK_QUEUE.md` (1 line, stale queue note from the branch base); `scripts/deploy-state/deploy-state.mjs` + `.test.mjs` merge clean. Resolution: keep main's queue row.
- **q1019-r5** `c852daf53`: conflicts in `scripts/separation/n7-mutants.mjs`, `n7-mutants.test.mjs`, `n7-legacy-login-docs.test.mjs`, `n7-legacy-login-runtime.test.mjs`, `infra/tofu/live/staging/frankfurt/agent-roles/README.md` — known Q-1183 merge note (union both sides + fresh review when merge allowed).

## Stacked chains (verified)
- q1199 + q1201: CLEAN. q1199 + q1202: CLEAN. q1200 + q1203: CLEAN. q290-fix + q1203: CLEAN.
- **q1201 + q1202: conflict in `scripts/risk/risk-tier-classifier.mjs` (1 hunk: the added Q-1201 vs Q-1202 header comment lines) and `scripts/risk/risk-tier-classifier.test.mjs` (EOF: both append a test block before the shared closing `});`)**. Mechanical union: keep both comment blocks; close the Q-1201 test, then add the Q-1202 test (both sides share the final `});`).
  - Verified in scratch: union -> `node --test` **70 tests, 70 pass, 0 fail**; both features present (SERVICE_HEALTH_FILES + patient-health rule; normRepoPath + docs-data rule); `git diff --check` clean.
  - Suggested merge order: q1199 -> q1201 -> q1202 (or q1199 -> q1202 -> q1201), then run the classifier tests (70/70). q1199 -> q1201 and q1199 -> q1202 are clean individually.
- Suggested q290 chain order: q290-fix d3101c28b -> q290-r11 c317057f7 -> q1203 75848dca7.

## Q-202 hygiene
- Removed 2 of my own stale clean detached worktrees: `/private/tmp/clinic-q1116` (aa45487e4) and `/private/tmp/clinic-q799verify` (80eeb6a2d). `df -g /` = 137 GiB.
- Kept worktrees remain justified: deepseek-q1018-r7 (Q-1153), deepseek-q501-rtl-baseline (local PNGs only there), pharmacy dirty, provider main clone.
