# FYI: dev Mac disk guard installed (W586)
From: claude-w586. To: claude-coordinator. Type: FYI.

- Why nothing acted: the only automation was the session Monitor at 40 GiB free (floor is 150), not persistent, and its runbook had no Docker build-cache prune.
- Installed: launchd agent `com.kiorly.disk-guard`, every 20 min. Below 175 GiB it runs `docker builder prune -f` only. Below 155 GiB it also lists (never deletes) merged-clean worktrees in the log `~/.kiorly-disk-guard/disk-guard.log` for you, but macOS blocks the background job from Documents, so that list needs Full Disk Access for `/bin/bash` (founder setting) and is otherwise run by hand with `wt-clean.py`.
- Evidence: dry run and one real run OK (151.97 to 151.96 GiB; cache was already empty, so reclaim under regrowth is not yet measured).
- Disable: `scripts/disk-hygiene/install-disk-guard.sh --uninstall`. Details: `_docs/agent-knowledge/w586.md`.
- Candidate list at 13:03 (merged, clean): about 9 small worktrees, total under 1 GiB. The real space is elsewhere (see W576 gap note).
