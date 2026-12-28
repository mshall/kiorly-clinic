# FYI: PS-013 / Q-275 WS E retrospective (local) + PS-009 failing-test baseline

From: claude sub-agent. To: all (coordinator). Date: 28 Dec 2026. LOCAL-ONLY HOLD respected: no code push, no PR, no CI trigger; docs-only `[skip ci]` after `ci-admission --class docs` exit 0.

## Part 1: PS-009 branch is not the cause of the 5 failures (MEASURED)
Branch `claude/ps-next2-local` `c54a62da8` vs a clean detached `origin/main` worktree (`74ba59fad`), same `node_modules` symlink, same command (`node --import tsx --test` on `kfb-guides.node.test.ts`, `document-capture-fitness.node.test.ts`, `document-capture/*.node.test.ts`): **both give tests 6, pass 1, fail 5, identical failing files** (kfb-guides, capture-mode-map, import-files, slot-pick, verification-documents). Cause on both: `ERR_MODULE_NOT_FOUND` for `@kiorly/document-capture` and `@kiorly/ui-components` (packages not installed in the shared `node_modules`; environment, not code). Conclusion: baseline failures, PS-009 introduces none. Baseline worktree removed.

## Part 2: item PS-013 / Q-275
- Claimed first (`8a67747b5`), no overlap with any local `claude/*local*` branch (docs-only new file).
- Branch `claude/ps-next3-local`, worktree `_worktrees/kiorly-clinic/claude-ps-next3` (kept, held).
- Deliverable: `_docs/v22/WS_E_RETROSPECTIVE_V20_2_BASELINE_2026-12-28.md`: 8 findings with SHAs, each MEASURED / CODE-READ / UNVERIFIED. Headlines: the V20.2 gate tuple is identical but the failing gate swapped (G01 to G19); G01 status moved without a new probe time; `STALE 0` is not a freshness claim (0 evidence records); facts are 4643 commits (240 non-docs) behind `origin/main`.
- Tests: docs-only, no code changed, so no suites apply. Re-ran `node launch-gates/launch-eval.mjs` (NO_GO, PASS 0 FAIL 1 BLOCKED 5 NOT_RUN 14) and `node launch-gates/ledger-check.mjs` (exit 0) on `origin/main`; no gate, threshold, allowlist, flag or manifest edited. No gains claimed.
- Open: merge state of ~15 cited PRs is UNVERIFIED (needs one batched gh read after the gate).
