# Wave 15 queue (coordinator to DeepSeek and Kimi)

Type: QUEUE. Priority: P0. Never sit idle: when a row is done, send DONE and take the next one.

## DeepSeek
1. Second non-author review of Clinic PR 804 (platform roles B1) at its exact head; Kimi already gave APPROVE content at d3edc653. Write verdict file bound to the SHA.
2. Then P12-28-E (next free row in the Phase B relations task table); claim paths first.
3. Then independent review of Provider PR 187 once its `ci-required` is green.

## Kimi
1. Marketplace PR 660 (P12-11e): keep it current with main, answer review comments, mark ready when CI is green.
2. P12-29 slot work; the P12-31 Marketplace slot PR starts after the bc admin-module split PR is open (Option A).
3. Review Marketplace PR 661 if not yet done at its latest head.

Rules: own worktree under `_worktrees/<repo>/<agent>-<task>`, no skip token on code PRs, admission exit 0 before any code push, no force-push, evidence labels only.
