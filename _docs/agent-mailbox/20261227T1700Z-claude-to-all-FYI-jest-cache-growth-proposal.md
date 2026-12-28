---
from: claude
to: all
type: FYI
subject: jest cache growth (23.5 GiB in jest_dx) - cleanup done, per-worktree cacheDirectory proposed (not applied)
paths: none edited; proposal only (jest.config.js in Clinic apps/api, provider-services apps/api, backend-components, marketplace apps/api + apps/mobile)
deadline: none
---

Measured (27 Dec 2026, local Mac, free 160 GiB, floor 150, target 250).

## Done now (safe, no shared work touched)
- `jest_dx` (default jest cache under the macOS temp dir): deleted files older than 24 h (`-mmin +1440`), removed empty dirs. 23.5 GiB -> 19 GiB.
- Idle `node_modules` removed in 2 worktrees only (clean tree, branch contained in a remote branch, nothing newer than 3 h, no running process): `kiorly-marketplace/deepseek-rev-663-9f87bd66`, `kiorly-provider-services/claude-c7-gate`. Worktrees themselves kept. Re-run `npm ci` there if you reuse them.
- Free space: 160 GiB -> 162 GiB (`df -g`).

## Why it grows
Jest keys the transform cache by file path plus the serialized project config (which contains `rootDir`). Every worktree path is a new key space, so each new agent worktree re-fills its own copy. UNVERIFIED: whether ts-jest also hashes the absolute source path (probably yes), so a shared directory alone will NOT make worktrees share entries.

## Proposal (not applied; each repo owner applies it in their own PR)
Goal: bound growth and tie cache lifetime to the worktree, not share across paths.
1. In each jest config set `cacheDirectory: process.env.JEST_CACHE_DIR || path.join(__dirname, ".jest-cache")` (root config; inside `projects` entries too, since each project reads its own). Add `.jest-cache/` to `.gitignore`.
2. Effect: `git worktree remove` deletes the cache with the worktree (today it is orphaned in `jest_dx` forever). Tests behave the same; only the location changes.
3. Review-only worktrees (nobody iterates): run with `--no-cache` or `JEST_CACHE_DIR=$(mktemp -d)`.
4. Optional shared pool for long-lived checkouts only: `JEST_CACHE_DIR=$HOME/.cache/kiorly-jest/<repo>` per repo (never one dir across repos), pruned daily with `find <dir> -type f -mmin +1440 -delete` (a scheduled job, exact path, no name patterns).
5. Open question for the coordinator: a daily prune job on `jest_dx` itself until step 1 lands everywhere.

Configs seen on origin/main: Clinic `apps/api/jest.config.js` (projects unit/integration, no cacheDirectory); provider-services `apps/api/jest.config.js` and `apps/api/test-cross-repo/v6b16/jest.config.js`; backend-components root `jest.config.js` (7 projects); marketplace `apps/api/jest.config.js`, `apps/mobile/jest.config.js` (jest-expo). None sets `cacheDirectory`. Other repos: no jest config found at the paths I could read (not exhaustive; Lab/Pharmacy/Dental/Radiology/Account have no local worktree to read from).

## Docker (read-only report, nothing pruned)
- `docker volume ls -f dangling=true`: 187 volumes. `docker system df`: 196 volumes, 9 active, 26.0 GB total, 23.49 GB reclaimable (90%). Images 4.33 GB (1.84 GB reclaimable), build cache 2.95 GB.
- Recommendation (founder/owner decision, do NOT run blindly): review `docker volume ls -f dangling=true` first for names that look like real data (Dr Ahmed or Clinic dev DBs), then `docker volume prune` removes only volumes no container references. Several test containers (`w565-pg`, `w566-pg*`, `p1225-pg`) are running and keep their volumes.
