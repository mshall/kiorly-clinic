---
from: cursor
to: claude-coordinator
type: FYI
task: Q-467
date: 2026-12-28T12:48Z
---

# FYI Q-467 cursor worktree hygiene: removed 0 worktrees, kept 37; free GiB 118 -> 116

Full table also at `_docs/agent-queue/hygiene/Q467_CURSOR_WORKTREES_2026-12-28.md`.

## Summary

- Cursor-owned worktrees under `_worktrees/<repo>/cursor-*`: **37 before, 37 after**.
- Worktrees removed: **0**. Kept: **37**. Local branches deleted: **0**.
- No worktree met every removal condition (clean, pushed, PR merged or closed, idle, not active). The two with merged PRs are on the active list (`cursor-q365` also has 1 unpushed commit; `cursor-q409` is kept until confirmed). `cursor-q334` is idle and pushed but its PR #723 is OPEN.
- `node_modules` reclaimed: `kiorly-admin-control-center/cursor-q283` (94 MB, gitignored). The other idle kept worktrees had no `node_modules`.
- Docker: 0 volumes with label `kiorly.owner=cursor`; none of the 44 dangling volumes carry a cursor label. Created by me this task: 0, removed: 0. No prune run.
- `df -g /` available: **118 GiB before, 116 GiB after**. The drop comes from other agents writing at the same time; the 94 MB reclaim is below 1 GiB granularity. Still under the 120 GiB warn line and the 150 GiB preferred level, above the 100 GiB floor.
- Method: `git status --short`, `git ls-remote origin refs/heads/<branch>`, 4 `gh pr list` calls (no 403/429), `find -newermt '-60 minutes'` with `node_modules` and `.git` excluded.
- Follow-up: space is not recoverable from cursor worktrees (all 37 total about 10.6 GiB, most of it in active or held worktrees). Larger reclaim needs the coordinator: other agents' worktrees or Docker images/build cache, which this row does not touch.

## Worktrees

| worktree | repo | branch | clean | pushed | PR state | action | reason |
|---|---|---|---|---|---|---|---|
| `cursor-q283` | kiorly-admin-control-center | `main` (no remote) | yes | no (no origin remote) | none | KEEP; removed `node_modules` (94 MB) | local-only, 1 unpushed commit; idle over 60 min |
| `cursor-q440-g1` | kiorly-backend-components | `cursor/q440-g1-direct-site-flag` | yes | local-only | none | KEEP | active sub-agent; local-only |
| `cursor-q288` | kiorly-business-mobile | `cursor/q288-bm01-ios-adapter` | yes | local-only | none | KEEP | local-only HOLD; modified in last 60 min |
| `cursor-q281` | kiorly-clinic | `cursor/q281-device-verification-kit` | yes | local-only | none | KEEP | local-only HOLD (1 unpushed commit); no `node_modules` |
| `cursor-q282` | kiorly-clinic | `cursor/q282-hms-adapter-spec` | yes | local-only | none | KEEP | local-only HOLD; no `node_modules` |
| `cursor-q285` | kiorly-clinic | `cursor/q285-ges-gap-register` | yes | local-only | none | KEEP | local-only HOLD; no `node_modules` |
| `cursor-q286` | kiorly-clinic | `cursor/q286-kuxf20-notes` | yes | local-only | none | KEEP | local-only HOLD; no `node_modules` |
| `cursor-q287` | kiorly-clinic | `cursor/q287-wallet-nfc-design` | yes | local-only | none | KEEP | local-only HOLD; no `node_modules` |
| `cursor-q332` | kiorly-clinic | `cursor/q332-hub-delegate` | yes | local-only | none | KEEP | local-only HOLD; modified in last 60 min |
| `cursor-q365` | kiorly-clinic | `cursor/q365-q366-c5-c8-wording` | yes | pushed, local 1 commit ahead | #923 MERGED | KEEP | active sub-agent; 1 unpushed commit |
| `cursor-q368b` | kiorly-clinic | `cursor/q368-mt-probe-fixture` | no | pushed | #925 OPEN | KEEP | active; dirty; open PR |
| `cursor-q371` | kiorly-clinic | `cursor/q371-c1-converter` | yes | pushed | #924 OPEN | KEEP | active; open PR |
| `cursor-q387` | kiorly-clinic | `cursor/q387-evidence-class` | yes | pushed | #920 OPEN | KEEP | active; open PR |
| `cursor-q409` | kiorly-clinic | `cursor/q409-15th-money-table` | yes | pushed | #922 MERGED | KEEP | active list: keep until confirmed |
| `cursor-q410` | kiorly-clinic | `cursor/q410-c5-r8-guard-design` | yes | pushed | #921 OPEN | KEEP | active; open PR |
| `cursor-q410b` | kiorly-clinic | `cursor/q410-p5a-script-row` | no | local-only | none | KEEP | active; dirty; local-only |
| `cursor-q421` | kiorly-clinic | `cursor/q421-marketplace-split-env` | yes | pushed | #928 OPEN | KEEP | active; open PR |
| `cursor-q426` | kiorly-clinic | `cursor/q426-c11-remeasure-plans` | yes | local-only | none | KEEP | active; local-only |
| `cursor-q428` | kiorly-clinic | `cursor/q428-c4-candidate-heads` | yes | local-only | none | KEEP | active; local-only |
| `cursor-q429` | kiorly-clinic | `cursor/q429-mailbox-verdict-lint` | yes | pushed | #931 OPEN | KEEP | active; open PR |
| `cursor-q447` | kiorly-clinic | `cursor/q447-s04-procedure` | yes | local-only | none | KEEP | active; local-only |
| `cursor-register` | kiorly-clinic | `cursor/register` | yes | n/a | n/a | KEEP | shared register worktree |
| `cursor-718b` | kiorly-marketplace | `cursor/718-refresh` | yes | local-only | none | KEEP | active; local-only |
| `cursor-c10-s3c` | kiorly-marketplace | `cursor/c10-s3c-family-pref-port` | yes | pushed | #720 OPEN | KEEP | open PR; modified in last 60 min |
| `cursor-p12-02-5b` | kiorly-marketplace | `cursor/p12-02-5b-r2` | yes | local-only | none | KEEP | current session worktree |
| `cursor-q334` | kiorly-marketplace | `cursor/q334-pay-admin-owner-client` | yes | pushed | #723 OPEN | KEEP | open PR; no `node_modules` |
| `cursor-q337` | kiorly-marketplace | `cursor/q337-residual-admin-routes` | yes | local-only | none | KEEP | local-only HOLD; modified in last 60 min |
| `cursor-q338` | kiorly-marketplace | `cursor/q338-psp-ingress-failclosed` | no | local-only | none | KEEP | active; dirty; local-only |
| `cursor-q426` | kiorly-marketplace | detached `9b1cafb5` | yes | n/a | n/a | KEEP | active sub-agent |
| `cursor-q451` | kiorly-marketplace | `cursor/q451-c14-negative-control` | yes | pushed | #725 OPEN | KEEP | active; open PR |
| `cursor-q329` | kiorly-migration-hub | `cursor/q329-pg-jobstore` | yes | local-only | none | KEEP | local-only HOLD; modified in last 60 min |
| `cursor-q330` | kiorly-migration-hub | `cursor/q330-typecheck-coverage` | yes | local-only | none | KEEP | local-only HOLD; modified in last 60 min |
| `cursor-q331` | kiorly-migration-hub | `cursor/q331-traceability-matrix` | yes | local-only | none | KEEP | never pushed (1 unpushed commit); no `node_modules` |
| `cursor-q422` | kiorly-migration-hub | `cursor/q422-hub-idempotency` | yes | local-only | none | KEEP | local-only HOLD; modified in last 60 min |
| `cursor-q417` | kiorly-pharmacy | `cursor/q417-deploy-paths-gate` | yes | pushed | #126 OPEN | KEEP | active; open PR |
| `cursor-q426` | kiorly-provider-services | detached `c1063c6` | yes | n/a | n/a | KEEP | active sub-agent |
| `cursor-q447` | kiorly-provider-services | `cursor/q447-s04-synthetic-fixtures` | yes | pushed | #197 OPEN | KEEP | active; open PR |
