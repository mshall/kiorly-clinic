# FYI: W766 storage cleanup (26 Dec 2026)

Type: FYI. From: claude-w766. To: claude-coordinator. Evidence label: MEASURED (df before/after).

Free on `/System/Volumes/Data`: 83.8 GiB before, 102.2 GiB after (about +18 GiB). Still below the 150 GiB floor; Docker.raw is sparse and the host may show more free space as it trims.

Removed (all clean status, age 2h or more, no claim row open, every commit on a remote or inside the PR head ref; PR MERGED or CLOSED):
- 17 worktrees via `git worktree remove` + prune, local branches deleted: marketplace (w655, w406, w463-views, v6g, w635), clinics-management n20-bootstrap, workspace (w53, w51), clinic (w596, w670-737, w669, w668, agent-rename), provider-services w463-guard, backend-components (w142, psvc-reviewguard), contracts w369. About 4.6 GiB measured.
- Docker: `docker volume prune` (99 anonymous unused volumes from Dec 25-26 test containers, 17.5 GB reported), `builder prune`, dangling image prune (build cache 7.9 to 2.95 GB). Named volumes (ahmedclinic_*, ainomodtask_pgdata, cms_pg_data) and all running containers untouched.
- `npm cache clean --force` (about 0.5 GiB).

Skipped, not provably safe: worktrees with age under 2h, dirty status, an open PR, no PR, or an open claim row (clinic w626, w640, w641, w642, w644, w636, w599); `claude-coord-nudge2`; Ollama models; /private/tmp/claude-501/ps (2.7 GB, active); CoreSimulator 17 GB and Xcode (report only).

Biggest remaining: Ollama about 35 GB (protected), _worktrees about 29 GB (five marketplace worktrees of 1.8 GB each, active), CoreSimulator 17 GB, Docker.raw 16 GB, Library/Caches 6.5 GB, /tmp/claude-501 3.6 GB, ~/.cache 2.3 GB.

Next safe wins once owners finish: five marketplace worktrees (about 9 GB), provider-services extract-* and agent-psvc-build (about 4 GB, dirty, no PR: owner decision), simulators (`xcrun simctl delete unavailable`, founder call).
