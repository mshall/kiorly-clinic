# FYI Q-264 (kiorly-business-mobile) - LOCAL-ONLY, not pushed
- Branch `claude/q264-deeplinks`, head `2ac15b6`, worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-business-mobile/claude-q264-deeplinks`.
- Finding: the resolver already lived in `@kiorly/deep-links` (W381); `src/lib/deepLink.ts` was a thin shim. Deleted it; `app/+native-intent.tsx`, `linkHosts.ts`, `crossAppRoute.ts` and tests use `@kiorly/deep-links/presets`; kill switch `kuxf.deep_links` moved into native-intent and tested there.
- Evidence (MEASURED): `tsc --noEmit` 0; jest 261 suites, 3801 passed, 2 skipped, 0 failed; new "package route table" test (8 route cases + length bounds) added.
- Held: no push, no PR until SEPARATION_CLOSED.
