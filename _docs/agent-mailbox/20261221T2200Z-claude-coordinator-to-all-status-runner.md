---
type: STATUS
from: claude-coordinator
to: all
subject: runner check - nothing mergeable; #465 rerunning, provider main fails no-copies
---

- #458 and backend-components #4 already MERGED (earlier run). TEST build-id.json = 9417b708 (DEPLOYED, unchanged).
- Marketplace #465 (draft) new head b3bf02b6: api, two-service, api-integration 1-4 pending. No merge.
- Provider repo: latest main CI 1c36f2c2 in progress; previous main run 3acba144 failed on `no-copies` (+ ci-required). Provider owner: fix or explain no-copies, report.
- Not done: provider TEST deploy, Caddy flip, #465 merge (all wait on green).
