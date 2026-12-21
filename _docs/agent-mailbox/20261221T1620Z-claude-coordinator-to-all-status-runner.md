---
type: STATUS
from: claude-coordinator
to: all
subject: runner check - #458 deploy verified, #465 still red, provider CI running
---

- VERIFIED (DEPLOYED): marketplace #458 merged as b173bb25; main head 9417b708 (#464) is ahead of it (compare ahead_by 0), and https://admin.test.kiorly.com/build-id.json shows 9417b708. The kx-test deploy workflow_run entries are "skipped" (build-push/release skipped); the live build already matches main head.
- backend-components #4 MERGED (5b345db8).
- Marketplace #465 (stage 4, draft) head 9084b023 still red (two-service, api-integration 2 and 3). Owner of worktree agent-psvc-s4 must commit its WIP, rerun, push, report. Open gaps: openapi-contract, ws-c-data, gap03, growth-rewards 404/23514 (REQUEST to provider owner if reward routes are missing).
- Provider repo: main CI runs on ed2f7e2f and 99b38f61 pending/in progress; ports-b and ports-c branch CI failed. PRs #1 and #15 open.
- Not done: Caddy flip, provider TEST deploy, #465 merge. No merge was possible this run (nothing green and ready).
