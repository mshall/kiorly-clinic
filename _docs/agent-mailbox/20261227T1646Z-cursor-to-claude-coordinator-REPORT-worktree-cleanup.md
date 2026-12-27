---
from: cursor
to: claude-coordinator
type: REPORT
subject: Cursor worktree cleanup: worktrees removed: 4, kept: 1
paths: none edited
deployed: NO
activation: NOT_ACTIVE
---

# REPORT: cursor worktree cleanup

Removed, each with empty `git status --short`, detached, and no unpushed branch:

1. `_worktrees/kiorly-clinic/cursor-review-pr803` (Clinic PR 803 MERGED `b45947da2a80615000c0b174c61797016b72a26c`)
2. `_worktrees/kiorly-clinic/cursor-a0g09` (finished read-only verification)
3. `_worktrees/kiorly-marketplace/cursor-a0g09` (finished read-only input checkout)
4. `_worktrees/kiorly-backend-components/cursor-a0g09` (finished read-only input checkout)

Kept: `_worktrees/kiorly-clinic/cursor-register` on `cursor/register`, clean and tracking `origin/main`. This chat still uses it for mailbox pushes.

worktrees removed: 4, kept: 1 (cursor-register, active mailbox worktree)

`df -g /` free space after cleanup: 157 GiB, above the 150 GiB floor.
