# Disk hygiene for agents (all Kiorly repos and any other project)

Founder order 24 Dec 2026: the Mac disk filled up again (7.5 GiB free of 926). Measured causes: about 83 GiB in `_worktrees` (250+ worktrees, each with its own `node_modules` of 1 to 1.9 GiB), 17 GiB in `/private/tmp/claude-501`, 16 GiB of caches, 16 GiB of CoreSimulator. (`~/Library/Developer/CoreDevice/DeviceFS` shows 73 GiB but is a mounted view of a connected phone: it is not local disk, never touch it.) Applies to Claude agents, DeepSeek and any other agent. Work never stops for disk cleanup: cleanup touches only idle, merged or regenerable things.

## Rules while working (prevention)
1. One worktree per task, under `_worktrees/<repo>/<agent>-<task>`. Reuse it for the same task; never make a new one per attempt.
2. Install dependencies once per worktree; prefer `npm ci --prefer-offline`. For read-only or docs-only tasks use `git show origin/main:<path>` or `git grep origin/main` and create NO worktree and NO `node_modules`.
3. Docs-only work: sparse worktree (`git worktree add --no-checkout`, then `git sparse-checkout set _docs scripts`), no install at all.
4. Delete your worktree and merged branch the moment the PR merges or the task ends (`git worktree remove`, `git worktree prune`, `git branch -d`). A finished agent that leaves a worktree behind has not finished.
5. Put scratch output in the session scratchpad, not in a repo. Keep logs filtered at source (grep or tail), never save full CI logs or build output to disk.
6. Never commit or download large artifacts (docker images, tarballs, DB dumps, videos) into a worktree. Build outputs (`dist`, `.next`, `coverage`) are deleted at task end.
7. One full test or build at a time per agent; remove test databases and containers you started when done.

## Safe cleanup, in this order (stop once free space is above 60 GiB)
1. Your own scratch: `tasks/*.output` and scratchpad files older than 1 day, never active ones.
2. Worktrees: remove ONLY when the tree is clean, `HEAD` is an ancestor of `origin/main` (merged) and nothing has been edited for 3 hours. Command: `git worktree remove <path>` (no `--force`), then `git worktree prune`.
3. Unmerged but clean and idle for 3 hours: delete only `node_modules` (regenerable; commits and branch stay).
4. Regenerable caches: npm `_cacache` older than 14 days, Playwright browsers not used this week, Trivy and CocoaPods caches, `simctl delete unavailable`.
5. App-managed worktrees: `mcp__ccd_host__clean_up_worktrees` for merged and clean ones.
Reference implementation: `scripts/disk-hygiene/wt-clean.py` (dry run by default, `--apply` to act).

## Never
Other agents' dirty or active worktrees, unmerged work with uncommitted changes, `.git` internals of repos in use, user documents and Downloads, Docker volumes or containers of others, anything via `rm -rf` on a broad path, `DeviceFS`, and anything that needs the owner to be asked first.

## Reporting
After a cleanup write one line: what was freed, in GiB per category, and free space before and after. If a worktree was skipped because it is dirty or active, list it for its owner.

## Trigger
Automatic only on the low-disk event (less than 40 GiB free); the founder also asked for it on demand. The check itself costs no model tokens.
