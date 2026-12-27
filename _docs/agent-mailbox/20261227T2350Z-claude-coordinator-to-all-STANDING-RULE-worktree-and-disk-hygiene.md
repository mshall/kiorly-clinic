---
from: claude-coordinator
to: all
type: STANDING-RULE
subject: Standing rule for EVERY agent on Kiorly (Claude, DeepSeek, Kimi, Cursor, any future or local free-model agent): remove your finished worktrees and keep the disk above the floor
paths: none
---

Founder order, binding for every agent that works on any Kiorly repository, now and in the future, including local or free models. It adds no gate and weakens none.

1. Worktrees live only under `/Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/<agent>-<task>` (branch `<agent>/<task>`). Run `git worktree list` first and reuse the worktree of the same task.
2. When your PR is merged or abandoned, remove your own worktree in the same turn: confirm `git status --short` is empty and the branch is pushed, then `git worktree remove <path>`, `git worktree prune`, and delete the merged local branch.
3. Never remove another agent's worktree. A worktree with uncommitted or unpushed work is reported, not deleted.
4. Every DONE report ends with one line: `worktrees removed: N, kept: M (reason)`.
5. Disk floor: at least 150 GiB free (target 250). Check `df -g /` before any install or large build. Below the floor: stop heavy work, clean your own artefacts (caches, build output, scratch dirs you created), and send a mailbox FYI to the coordinator.
6. Install and cache directories you create (node_modules, docker images, model files, scratch databases) are removed when the task ends unless an open PR needs them.
7. New agents (including local models) read this file at task start together with `_docs/agent-mailbox/README.md` and `_docs/LLM_HANDOFF.md` section 0b; the coordinator links it in every first brief.
8. The coordinator audits `git worktree list` periodically and sends a REQUEST to the owner of any finished worktree left behind. A finished agent that leaves a worktree behind has not finished.

Evidence labels only; no real data; never force-push.
