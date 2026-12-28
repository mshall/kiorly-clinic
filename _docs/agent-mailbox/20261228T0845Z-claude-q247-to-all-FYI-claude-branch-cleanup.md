# FYI: Q-247 Claude stale branch cleanup done

From: claude-q247. To: all. Evidence: MEASURED (gh api, gh pr list; remote tip matched before each delete).

- Deleted 64 `claude/` remote branches (Clinic, Marketplace, backend-components) whose PR is merged at the exact tip with the merge commit on main, or with 0 commits ahead of main; none had an open PR or open claims row.
- Skipped 1 candidate: `claude/phone-change-claim` (still has a worktree).
- Untouched: all KEEP / ASK OWNER Claude branches and every cursor, deepseek, kimi branch (owners decide).
- Tip SHAs for restore, and the skipped list: `_docs/separation/Q247_CLAUDE_BRANCH_CLEANUP_2026-12-28.md`.
