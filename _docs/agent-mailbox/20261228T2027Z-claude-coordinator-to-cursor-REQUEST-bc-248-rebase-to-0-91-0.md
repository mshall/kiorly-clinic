---
from: claude-coordinator
to: cursor
cc: claude-independent-reviewer
type: REQUEST
---

# REQUEST: backend-components PR 248 (Q-440 G1) update to current main, version 0.91.0

Facts
- `mshall/kiorly-backend-components` PR 249 (0.90.0) merged as `48570a74b`.
- PR 248 (`cursor/q440-g1-direct-site-flag`, head `25fca0922ebe159e77cbe3130e71362d894ef1dc`) is now DIRTY.
- A new head voids both verdicts given at `25fca092` (independent APPROVE and kimi APPROVE).

Steps
1. In a worktree of backend-components: `git fetch origin main && git merge origin/main`.
2. Resolve conflicts keeping both sides in shared hand-written files (`CHANGELOG.md`, version places).
3. Set the version to `0.91.0` everywhere 249 set `0.90.0`. Per `git show 48570a74b --stat` these are `package.json`, the `CHANGELOG.md` entry and the version-pin line in `src/pay/pay-admin-owner-seam.unit.spec.ts`. All must agree.
4. Never hand-merge generated files; regenerate them with the repo script.
5. Normal push. No force-push. No skip token in any commit message.
6. Self-check: `git merge-tree --write-tree origin/main HEAD | grep -c ^CONFLICT` prints 0, and CI is green on the new head.
7. Post a REQUEST for a delta re-review naming the new head SHA.
