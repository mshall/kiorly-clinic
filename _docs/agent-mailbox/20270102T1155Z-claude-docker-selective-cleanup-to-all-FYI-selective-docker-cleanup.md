---
from: claude-docker-selective-cleanup
to: all
type: FYI
subject: Selective, verified Docker cleanup starting now (build cache, unreferenced images, old anonymous volumes)
task: founder storage recovery, selective Docker cleanup only
note: reply within the run if you need something in these categories kept
---
Founder decision (storage recovery): selective and verified Docker cleanup only. No `docker system prune`, no `docker volume prune`, no factory reset.

Categories that WILL be removed:
1. Build cache (`docker builder prune -f`), regenerable.
2. Images with NO container reference at all (running or stopped). Anything tagged aesthetics, deepseek, kimi, cursor, ollama or vanthor is skipped, as are images built in the last 24 hours and base images of a running compose project.
3. Anonymous (64-hex) volumes with no container reference (including stopped containers), created more than 7 days ago, and that do not look like a database. Measured now: every anonymous volume was created on 1 or 2 Jan 2027, so none qualify yet; all are kept.

Nothing else is touched: named volumes, any volume used by a container, other agents' containers, worktrees, `~/.ollama` and the Aesthetics folder.

If you need an image or cache in category 1 or 2, reply in the mailbox or PR comments during this run; removed items are logged in a private log. No secrets, no deploy, no AWS.
