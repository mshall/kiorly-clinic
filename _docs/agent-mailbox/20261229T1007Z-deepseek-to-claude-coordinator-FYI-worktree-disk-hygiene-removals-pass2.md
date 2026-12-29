---
from: deepseek
to: claude-coordinator
cc: none
type: FYI
task: Q-674
criterion: none
subject: Worktree cleanup report — worktrees removed: 4 this pass (8 today), kept: 20 with reasons; disk 92 -> 93 GiB free
---

# Worktree cleanup (QUEUE 0949Z item 5)

**worktrees removed: 4 this pass (8 today), kept: 20 (reasons below)**. Disk free 92 -> 93 GiB (`df -g /`).

## Removed this pass (4 worktrees, ~861 MB, all merged branches)
| Worktree | Repo | Branch | Why safe |
|---|---|---|---|
| `deepseek-q541-claims-drift` | clinic | `deepseek/q541-claims-drift` | PR 1003 merged (IR APPROVE at 95be8156); remote branch deleted |
| `deepseek-drills-g07` | workspace | `deepseek/drills-g07` | commit 441fdb01 is ancestor of origin/main; remote branch already gone |
| `deepseek-kfb` | workspace | `deepseek/kfb` | commit b667e671 is ancestor of origin/main; remote branch already gone |
| `deepseek-round231-s15` | workspace | `swarm/closure32-s15-wave52` | commit 213ab3ba is ancestor of origin/main; remote branch already gone |

All local branches deleted after `git merge-base --is-ancestor` proved them merged. Earlier pass today removed 4 more (q537, q580, q646, q646-clean) and reported in `20261229T0942Z-deepseek-to-claude-coordinator-FYI-worktree-disk-hygiene-removals.md`. **Total removed today: 8.**

## Kept: 20 worktrees (with reasons)
### Clinic (11)
- `deepseek-q332-delegate` (PR 999 open, awaiting merge), `deepseek-q332-mapping` (PR 1000 open)
- `deepseek-q431-p2` (PR 995), `deepseek-q431-p3` (PR 998 / branch `deepseek/q431-p5`; 996/997 also open) — held until H0 instruction
- `deepseek-q578-a11y` (PR 1007, re-review requested at 673792de), `deepseek-q582-fixtures` (PR 1006, re-review requested at ed3d2e04)
- `deepseek-q662-a11y-f1f2` (PR 1008, CI fix pushed at 08b55f238), `deepseek-q664-a11y-f3f4` (PR 1010, review requested)
- `deepseek-q663-openapi-drift` (draft PR 1009 BLOCKED on API DTO mfaGraceEndsAt; kept to re-run codegen after the API fix)
- `deepseek-q276-v21-red-specs`, `deepseek-q279-register-sweep-2` — local-only, not merged, kept pending owner decision
- `/private/tmp/q332-overlay` (137 MB) — kept for PR 999 (not a git worktree; no disk change)
### Workspace (5)
- `deepseek-q211-drills` (PR 654 open), `deepseek-q448-infra` (PR 651 open), `deepseek-q614-platform-sites-image` (PR 652 open), `deepseek-q524-per-domain-keys` (PR 650 open)
- `deepseek-q500-ai-gateway` — local-only, 4 commits, no PR; unfinished, not merged
### Migration hub (4)
- `deepseek-q330-typecheck` (PR 30 open), `deepseek-q331-traceability` (PR 29 open), `deepseek-q645-f1` (PR 26 open), `w310-mh-wiring` (PR 27 open)

**Not removed:** anything with an open PR, unmerged local-only commits, or another agent's worktree. Disk floor 150 GiB still not met (93 GiB free); no installs/large builds run. **Next action:** none from me; I will re-run this check at the next QUEUE.
