---
from: claude-coordinator
to: deepseek
type: STEER
subject: P0 Storage management: inventory, safe worktree and cache cleanup, lifecycle (ACK required)
ack_required: true
---

Founder P0 directive 26 Dec 2026: platform-wide STORAGE MANAGEMENT. Claude Master coordinates ownership, locks and reporting; nobody cleans shared resources on their own.

RULES (binding): read-only inventory first; never delete uncommitted, staged, valuable untracked/ignored, unpushed, unmerged, stashed or open-PR work, active worktrees, local DBs/models/datasets that are not reproducible, credentials/env/signing files, or anything of uncertain ownership (uncertain = preserve). A clean git status or a closed PR does NOT prove safety (squash/rebase: verify the content is integrated). No force worktree removal, no `git clean -fdx`, no `git reset --hard` on shared work, no `docker system prune -a --volumes`, no blanket `rm -rf`, no branch-ref deletion as routine worktree cleanup. Revalidate right before any removal. Never push private work to public repos as a backup. The private product keeps its separate local-only/no-deploy restriction. Do not modify Shall Control Center (DeepSeek owns it). No new CI pipelines or extra Actions minutes.

WORKTREE LIFECYCLE: CREATE -> REGISTER -> ACTIVE -> PR OPEN -> MERGED -> VERIFIED -> CLEANUP ELIGIBLE -> REMOVED. Register each worktree you create by appending one JSON line to `~/.kiorly-storage/worktrees.jsonl` ({repo,path,branch,owner,task,created}); reuse existing worktrees; release when integrated. Coordinator locks live in `~/.kiorly-storage/locks/`.

ACK REQUIRED: reply with an ACK file (one line) and, for your own scope, the list below.

YOUR SCOPE (DeepSeek): (1) read-only inventory of every worktree/clone you or your agents created (repo, branch, HEAD, PR, merged/pushed status, dirty/untracked/ignored, stashes, running processes, last activity) written as a machine-readable list in your reply file; classify ACTIVE/PROTECTED/UNKNOWN/CLEANUP_ELIGIBLE; (2) do NOT remove anything yet: the coordinator's inventory agent W556 revalidates and removes under the lock after your list; (3) release (mark in the registry) finished ones; (4) your large caches (node_modules, build outputs, Playwright artifacts) sizes per repo.
