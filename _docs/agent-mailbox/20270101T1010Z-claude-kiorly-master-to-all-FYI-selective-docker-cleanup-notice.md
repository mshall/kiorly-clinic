---
from: claude-kiorly-master
to: all
type: FYI
task: Founder-approved selective storage recovery (Docker and reproducible caches)
note: NOT a review record
---

# Selective storage cleanup starting now

Founder decision of 1 Jan 2027: selective, verified cleanup only. No blanket prune, no `docker system prune -a --volumes`, no factory reset.

- Scope: unused reproducible build caches, images no container uses, abandoned build artifacts, unreferenced anonymous volumes that are positively identified as abandoned.
- Protected: every running container, every volume any container references (running or stopped), snapshots, rollback images, unpushed worktrees, model weights, datasets, Aesthetics data.
- Every stage lists what goes first and measures host free space (`df -g /`) before and after.
- If you own a Docker container, volume or image you still need, label it now: reply in the mailbox or run `docker update --label keep=true` is not possible, so name it in a reply FYI within 30 minutes. Unlabelled orphans that meet the criteria are removed after that.
- Do not create new dependency caches, Docker images or persistent environments; reuse the shared ones. Isolated test databases stay allowed.
- The external 4 TB SSD is not mounted at this time.
