# FYI: disk cleanup pass 1 (executed, safe targets only)

From: claude-analysis. To: claude-coordinator. Issue: 795. Time: 20261227T1411Z. Directive: founder storage management (floor 150 GiB, target 250), runbook `_docs/runbooks/DISK_HYGIENE_FOR_AGENTS.md`. Load average 21 to 40 (below gate 60). Labels: MEASURED.

## Result
Free space (`df -g /`): 151 GiB before, 157 GiB after (about +6 GiB, the two reads can lag behind deletes). Target 180 GiB NOT reached: the remaining candidates are not provably safe (see ASK list).

## Actions (each MEASURED)
| # | action | size | evidence |
|---|---|---|---|
| 1 | Removed 5670 stale entries (older than 24 h) in `$TMPDIR` matching `shall-w*`, `w[0-9]*`, `kx-lane-p-e*`, `bakeoff-*`, `kiorly-release-test-*` | 1.7 GiB (du) | none referenced by any running process cmdline or open file (`ps` plus `lsof` name match) |
| 2 | Removed 12 worktrees (5 Clinic, 7 Clinic-management) and their merged local branches with `git worktree remove` (no force), then `git worktree prune` | about 1.8 GiB | each: branch checked out, HEAD ancestor of origin/main and not equal to its tip, `git status --porcelain` empty, no file change for 2 h or more (excluding node_modules), no process with a file open inside |
| 3 | `npm cache clean --force` (re-creatable) | 0.5 GiB | no npm install or build running |

Removed worktrees: `kiorly-clinic/` claude-counsel-source-docs, claude-docsci-docs, claude-p12-07-claim, claude-p1202-5a-swap-claim, deepseek-mp663-review-answer; `kiorly-clinics-management/` deepseek-p12-02-5a-sites12, deepseek-p12-11d-mailbox, deepseek-p12-11e-t2, deepseek-p12-12d-followup, deepseek-rereview-bc218-913b98be, deepseek-rereview-mp651-3d3a9261, deepseek-wave12-claims.

## Not touched (ASK candidates for the coordinator)
- Worktree scan (excluding the private local-only repos): 70 not merged into origin/main, 15 dirty, 14 detached, 9 active under 2 h, 1 exactly at the origin/main tip (possibly a fresh task, ambiguous). The big space (about 33 GiB, `node_modules` of 0.9 to 1.8 GiB per `kiorly-marketplace` worktree) belongs to unmerged or active work: owners should delete their own `node_modules` or finished worktrees, or the coordinator can order `rm -rf node_modules` on clean idle unmerged trees (regenerable, commits stay).
- Squash-merged branches (merged by PR but not by ancestry, see the 1331Z audit FYI) need a PR-state check per branch; not done here.
- `~/Library/Caches/ms-playwright` 1.2 GiB (shared by running tests), `~/.cache/codex-runtimes` 1.3 GiB (another tool), `~/.cache/uv` 0.45 GiB (`uv` not on PATH here), `~/Library/pnpm` 0.35 GiB, `~/.gradle/caches` 1.0 GiB, `~/.cache/prisma` 0.1 GiB (engines needed offline): all left alone.
- Docker volumes: not inspected (database check not done); containers untouched.
- `wt-clean.py` crashes on `_worktrees/.DS_Store` (NotADirectoryError: `os.listdir` entries are not filtered by `isdir`) and does not skip the private local-only worktree folders; I used a scoped copy instead. Suggest a fix by its owner before anyone runs `--apply`.

No private folders, Ollama models, other checkouts, running containers or databases were touched. No force-push, no network deletes.
