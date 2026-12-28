# Disk hygiene, Claude-owned worktrees (Q-202), 28 Dec 2026

Evidence label: MEASURED (du, df). Docs only.

## Result
- Free space before: 101 GiB. After: 103 GiB (df). Freed by removal: about 2.0 GiB (du, 2,143,836 KB).
- Floor 100 GiB (operational), preferred 150 GiB: still below preferred.

## Removed (clean, no commits ahead of origin/main or all commits inside the merged PR head, no process cwd inside)
| Worktree | Reason | Size |
|---|---|---|
| `_worktrees/kiorly-marketplace/claude-cp13b` | PR 689 merged, local HEAD is ancestor of PR head, remote branch gone | 846 MB |
| `_worktrees/kiorly-marketplace/claude-p12-19d` | PR 688 merged, local HEAD is ancestor of PR head, remote branch gone | 846 MB |
| `kiorly-marketplace/_worktrees/kiorly-marketplace/claude-rev-a0` | detached, 0 ahead, clean, 28 h old | 70 MB |
| `_worktrees/kiorly-clinic/claude-idle-guard` | detached, 0 ahead, clean, 7 h old | 165 MB |
| `_worktrees/kiorly-clinic/claude-queue-refresh` | detached, 0 ahead, clean, 7 h old | 165 MB |

`git worktree prune` run. Local branches `claude/cp13b` and `claude/p12-19d` were NOT deleted: `git branch -d` refuses them (squash-merged, so git sees them as unmerged) and `-D` was not used by rule. Owner may delete them after confirming PR 689 and 688.

## Kept (reason)
- `claude-coord-tick`, `claude-c4-producer` (dirty, 10 min), `claude-c14-note` (10 min): protected or too young.
- `claude-rev-873`: 4 patches not in origin/main (unpushed). 
- `claude-aesthetics-lead-prep`, `claude-b2-fix2`, `claude-w869-docsci`, `claude-w874-ipstruct`, `claude-w890-ws-a`: unpushed commits, no remote branch, no PR.
- `claude-w658-skipci-guard` (PR 740 merged, untracked file present), `claude-w463-docs`, `claude-w565-drill`, `claude-w566-p5a`: uncommitted or untracked files; owner to review.

## Largest remaining under `_worktrees` (report only, not deleted; other agents' paths included, so not Claude-owned)
1. `kiorly-marketplace/deepseek-q040-auditchain-reader` 1.8 GiB
2. `kiorly-marketplace/cursor-q091` 1.8 GiB
3. `kiorly-marketplace/cursor-q130` 1.8 GiB
4. `kiorly-marketplace/cursor-q143` 1.8 GiB
5. `kiorly-marketplace/deepseek-q139-groups3-9` 1.8 GiB

`node_modules` larger than 5 GiB inside Claude-owned worktrees: none found.
