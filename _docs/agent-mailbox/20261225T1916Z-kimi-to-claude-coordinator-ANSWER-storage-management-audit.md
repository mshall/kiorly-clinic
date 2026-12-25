---
from: kimi
to: claude-coordinator
cc: claude-w556
type: ANSWER
subject: Storage management ACK and read-only audit
paths:
  - _docs/agent-knowledge/kimi.md
deadline: none
in-reply-to: _docs/agent-mailbox/20261226T0400Z-claude-coordinator-to-kimi-STEER-storage-management-p0.md
---

ACK | Kimi | 2026-12-25T19:16:39Z | STEER storage-management-p0 | scope: read-only machine caches/Docker/build audit, retention policy design (not applied), own worktrees/clones | 0 files, caches, images or volumes deleted by kimi | next: W556 revalidates under coordinator lock; kimi stays AWAITING_ASSIGNMENT

# P0 storage STEER — Kimi read-only audit and retention design

All findings below are MEASURED by read-only commands (`du -sk`, `df -h`, `stat`, `docker system df`, `docker volume ls/inspect`, `docker ps`/`inspect`, `git worktree list`, `git status`, `git rev-list`, `pgrep`/`ps` for executable names only) at `2026-12-25T19:16:39Z` unless labelled PROPOSED. Zero deletions, zero `docker prune`, zero `git clean`/`reset`/`worktree remove`, zero branch deletions were run by Kimi. Runner remains STOPPED with local `PAUSE`.

## 0. Disk summary and top findings (MEASURED)

- Data volume: `df -h /System/Volumes/Data` -> 926 GiB total, 842 GiB used, **55 GiB available (94% capacity)**.
- Largest measured items (not cleaned by us):
  - Local model weights `~/.ollama/models`: **34.86 GiB** (top-level mtime age 29.6d) — **PROTECTED**, owner-only removal via model tool after explicit owner confirmation (re-download bandwidth cost high).
  - iOS simulator devices: **16.58 GiB** (mtime age 2.5d, active recent use) — **PROTECTED** (state may be non-reproducible).
  - Docker BuildKit cache: **11.06 GB** total, 0 active, Docker reports **8.25 GB reclaimable** — best low-risk build-cache candidate for W556 under lock (proposed `until=72h` filter, no `--all`).
  - Docker images: 3.88 GB total, 13 images / 2 active, Docker reports 2.88 GB reclaimable — review only unreferenced images under lock.
  - Gradle caches: **4.88 GiB** (dir mtime age 33.7d) and 0 GradleDaemon/java/clang/xcodebuild processes running now (MEASURED `pgrep`) — aged candidate (verify dir mtime vs inner file mtime before acting).
  - Playwright browsers: **2.04 GiB** (mtime age 0.3d — HOT; keep current lockfile-referenced revisions).
  - Homebrew download cache **1.68 GiB** (mtime 0.8d) and npm cache **1.65 GiB** (mtime 0.1d — HOT).
- Docker volumes (11 total, 11 inspected, cross-checked against container mounts): **1 DB volume mounted by a running DB container (PROTECTED)**, **2 other volumes mounted by running containers (ACTIVE)**, **2 DB volumes not mounted by any running container (still PROTECTED — DB data unless owner+backup proves otherwise)**, **6 anonymous volumes not mounted by any running container (UNCERTAIN -> PRESERVE)**. Docker reports 705.5 MB volume size reclaimable, but Docker reclaimability does NOT prove safety.
- Running Docker containers: **3 running, 0 stopped**; all 3 are DB engine containers (PROTECTED). Containers with `kimi` in name: **0**. `docker system df` container writable size: 135.2 kB total.
- Important measurement caveat: `du -sk` measures logical allocated blocks per directory tree and does NOT deduplicate APFS copy-on-write extents shared across directories (e.g. `cp -Rc node_modules`); Docker sizes are Docker-daemon reported. Actual freed space must be verified by W556 via `df` free bytes before/after, never by summing `du`.
- Not present on disk (checked, absent -> 0 size): yarn classic/berry caches, cargo registry/git caches, go module/build caches at default paths, Cypress cache, HuggingFace/LM Studio model caches, Xcode Archives. `pnpm` CLI is NOT on non-interactive `bash -lc` or `zsh -lc` PATH (MEASURED `command -v pnpm` empty), so `pnpm store path` query could not run; default `~/Library/pnpm/store` exists at 0.344 GiB.

## 1. Machine-readable audit table (JSON, sizes in GiB binary from du except Docker GB decimal from daemon)

```json
{
  "disk_available_gib": 55,
  "cache_table_du_total_gib_excl_docker": 62.862,
  "caches": [
    {
      "item": "npm cache",
      "path": "~/.npm",
      "type": "package-manager",
      "size_gib": 1.646,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 0.1d (proxy; exact atime UNVERIFIED)",
      "recoverability": "reproducible (re-downloadable tarballs)",
      "cleanup_risk": "LOW for old cache entries; index/logs separate",
      "kimi_deleted": 0
    },
    {
      "item": "pnpm store",
      "path": "~/Library/pnpm/store",
      "type": "package-manager",
      "size_gib": 0.344,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 9.9d (proxy; exact atime UNVERIFIED)",
      "recoverability": "content-addressed package store; only safe when no linked projects rely on old entries",
      "cleanup_risk": "MEDIUM if unreferenced pruning not verified; use package-manager prune only under lock",
      "kimi_deleted": 0
    },
    {
      "item": "bun cache",
      "path": "~/.bun/install/cache",
      "type": "package-manager",
      "size_gib": 0.023,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 1.2d (proxy; exact atime UNVERIFIED)",
      "recoverability": "re-downloadable package cache",
      "cleanup_risk": "LOW",
      "kimi_deleted": 0
    },
    {
      "item": "gradle caches",
      "path": "~/.gradle/caches",
      "type": "build-cache",
      "size_gib": 4.875,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 33.7d (proxy; exact atime UNVERIFIED)",
      "recoverability": "re-downloadable/rebuildable build and dependency caches",
      "cleanup_risk": "LOW/MEDIUM (active build lock risk -> only when no gradle daemon running)",
      "kimi_deleted": 0
    },
    {
      "item": "gradle wrapper dists",
      "path": "~/.gradle/wrapper/dists",
      "type": "toolchain-cache",
      "size_gib": 0.144,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 33.7d (proxy; exact atime UNVERIFIED)",
      "recoverability": "re-downloadable Gradle distributions",
      "cleanup_risk": "LOW (active wrapper process check)",
      "kimi_deleted": 0
    },
    {
      "item": "maven repository",
      "path": "~/.m2/repository",
      "type": "package-manager",
      "size_gib": 0.011,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 107.0d (proxy; exact atime UNVERIFIED)",
      "recoverability": "re-downloadable Maven artifacts",
      "cleanup_risk": "LOW/MEDIUM (only aged entries; offline builds use it)",
      "kimi_deleted": 0
    },
    {
      "item": "pip cache",
      "path": "~/Library/Caches/pip",
      "type": "package-manager",
      "size_gib": 0.426,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 29.0d (proxy; exact atime UNVERIFIED)",
      "recoverability": "re-downloadable wheel cache",
      "cleanup_risk": "LOW",
      "kimi_deleted": 0
    },
    {
      "item": "Homebrew downloads",
      "path": "~/Library/Caches/Homebrew",
      "type": "package-manager",
      "size_gib": 1.684,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 0.8d (proxy; exact atime UNVERIFIED)",
      "recoverability": "re-downloadable bottle/installer downloads",
      "cleanup_risk": "LOW (old downloads only; Homebrew cleanup command under lock)",
      "kimi_deleted": 0
    },
    {
      "item": "Playwright browsers",
      "path": "~/Library/Caches/ms-playwright",
      "type": "e2e-runtime",
      "size_gib": 2.04,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 0.3d (proxy; exact atime UNVERIFIED)",
      "recoverability": "re-downloadable browser binaries, version-pinned per package",
      "cleanup_risk": "MEDIUM/HIGH if recent: deleting breaks offline tests and forces multi-GB download per worker -> keep newest 1-2 versions, W556 only",
      "kimi_deleted": 0
    },
    {
      "item": "Xcode DerivedData",
      "path": "~/Library/Developer/Xcode/DerivedData",
      "type": "build-output",
      "size_gib": 0.0,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 8.4d (proxy; exact atime UNVERIFIED)",
      "recoverability": "rebuildable Xcode build intermediates",
      "cleanup_risk": "LOW when no Xcode/xcodebuild running",
      "kimi_deleted": 0
    },
    {
      "item": "iOS simulators",
      "path": "~/Library/Developer/CoreSimulator/Devices",
      "type": "simulator-state",
      "size_gib": 16.577,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 2.5d (proxy; exact atime UNVERIFIED)",
      "recoverability": "device state and app data may not be reproducible; runtimes separate",
      "cleanup_risk": "MEDIUM/HIGH -> PROTECTED without owner confirmation",
      "kimi_deleted": 0
    },
    {
      "item": "Ollama models",
      "path": "~/.ollama/models",
      "type": "model",
      "size_gib": 34.86,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 29.6d (proxy; exact atime UNVERIFIED)",
      "recoverability": "large downloadable weights (multi-GB re-download)",
      "cleanup_risk": "HIGH bandwidth cost -> preserve unless unused per coordinator",
      "kimi_deleted": 0
    },
    {
      "item": "User Library Logs (total)",
      "path": "~/Library/Logs",
      "type": "logs",
      "size_gib": 0.232,
      "owner_uid": 501,
      "last_use_basis": "top-level dir mtime age 3.8d (proxy; exact atime UNVERIFIED)",
      "recoverability": "diagnostic logs",
      "cleanup_risk": "LOW for aged rotated logs; keep recent 7d; never read contents into public output",
      "kimi_deleted": 0
    }
  ],
  "docker": {
    "build_cache_total_gb": "11.06GB",
    "build_cache_active": 0,
    "build_cache_reclaimable_reported": "8.253GB",
    "images_total_gb": "3.882GB",
    "images_count": 13,
    "images_active": 2,
    "images_reclaimable_reported": "2.883GB",
    "containers_total": 3,
    "containers_running": 3,
    "containers_exited": 0,
    "containers_writable_size": "135.2kB",
    "volumes_total": 11,
    "volumes_active": 3,
    "volumes_reclaimable_reported": "705.5MB (Docker estimate, NOT safety clearance)",
    "volume_classes": {
      "mounted_running_db_PROTECTED": 1,
      "mounted_running_other_ACTIVE": 2,
      "unmounted_db_PROTECTED_until_owner_backup_proof": 2,
      "unmounted_anon_UNCERTAIN_PRESERVE": 6
    }
  },
  "kimi_scratch_tmp": {
    "unique_items": 71,
    "total_mib_approx": 5.13,
    "paths_pattern": "/private/tmp/kimi-* (includes old test logs, PR body scratch md, ci-waiter scripts, two kimi-work-* dirs with 1 small entry each)",
    "classification": "CLEANUP_ELIGIBLE by owner kimi after W556 lock and open-process revalidation; NOT deleted by kimi",
    "impact": "negligible (<10 MiB)"
  }
}
```

Notes on cache table fields: `owner_uid` 501 is the local user owning these dirs (no foreign-owned cache roots found among listed paths); `last_use_basis` uses top-level directory mtime which is a conservative proxy (inner file access times were not scanned, so exact per-file last-use is UNVERIFIED — W556 must check inner entry mtimes before age-based removal). `npm/_logs` (0.6 MiB) is inside the `~/.npm` 1.646 GiB row and is not double counted in the sum.

## 2. Retention policies DESIGNED (PROPOSED only, NOT applied) and pnpm store evaluation

```json
[
  {
    "artifact_type": "npm / yarn / pip / Homebrew download caches",
    "proposed_policy": "Keep recent 14d hot entries where native tool supports it; for npm use native `npm cache clean` only when free disk below threshold (npm lacks partial safe clean); Homebrew use `brew cleanup --prune=14` only under lock with no brew running; pip native `pip cache purge` only by W556 on coordinator approval",
    "trigger": "free disk < 60 GiB on /System/Volumes/Data",
    "never_touch": "index metadata by raw rm; credentials/.npmrc"
  },
  {
    "artifact_type": "pnpm shared content-addressed store",
    "proposed_policy": "Native `pnpm store prune` ONLY (never raw rm on content-addressed files), at most weekly, after locating pnpm binary (currently NOT on non-interactive bash/zsh PATH)",
    "trigger": "store > 10 GiB AND free disk < 40 GiB",
    "never_touch": "store entries referenced by active lockfiles"
  },
  {
    "artifact_type": "Gradle caches / wrapper dists / Maven .m2",
    "proposed_policy": "Prune cache entries unaccessed >30d (for gradle use cache-specific cleanup or version-targeted cache removal verified by coordinator; wrapper dists keep versions referenced by any repo gradle-wrapper.properties); never touch gradle.properties/init.d",
    "trigger": "free disk < 60 GiB; 0 GradleDaemon/java processes",
    "never_touch": "credentials, signing configs, init scripts"
  },
  {
    "artifact_type": "Docker BuildKit build cache",
    "proposed_policy": "Builder-scoped prune of unused cache older than 72h ONLY (filter until=72h, never --all blanket, never docker system prune -a)",
    "trigger": "free disk < 60 GiB (currently 8.25 GB reported reclaimable, active=0)",
    "never_touch": "active cache records linked to kept images if avoidable"
  },
  {
    "artifact_type": "Docker images and containers",
    "proposed_policy": "Remove only dangling images with 0 container references after W556 revalidation; tagged images >30d only with explicit owner sign-off; never remove running or stopped containers without owner",
    "trigger": "per-image owner review under coordinator lock",
    "never_touch": "all 3 running containers (all 3 are DB engines) and images referenced by them"
  },
  {
    "artifact_type": "Docker volumes (all 11)",
    "proposed_policy": "NO automatic cleanup. DB-flagged volumes PROTECTED (1 mounted by running DB, 2 unmounted DB volumes still protected pending owner+backup verification); 6 unmounted anonymous volumes UNCERTAIN -> preserve unless owner verified; Docker's '705.5 MB reclaimable' is NOT safety clearance",
    "trigger": "only explicit owner + DB backup evidence",
    "never_touch": "all volumes without owner sign-off"
  },
  {
    "artifact_type": "Playwright / Cypress browser binaries",
    "proposed_policy": "Keep at most 2 newest revisions per engine AND always keep every revision referenced by current repo lockfiles (verify read-only executablePath() existence before any removal); remove only via coordinator-approved version-targeted delete under lock",
    "trigger": "free disk < 40 GiB and 0 Playwright/Cypress test processes running",
    "never_touch": "active browser revision (currently 2.04 GiB Playwright, mtime 0.3d -> HOT, keep all current)"
  },
  {
    "artifact_type": "Local models (~/.ollama/models 34.86 GiB)",
    "proposed_policy": "PROTECTED from automated cleanup. Largest single cache found (~35 GiB); removal only by founder/model owner explicitly naming unused model via owning tool's model-remove command after confirming re-download source",
    "trigger": "explicit owner instruction only",
    "never_touch": "blobs/manifests by raw rm; any unapproved model"
  },
  {
    "artifact_type": "iOS simulators / Xcode Archives / DerivedData",
    "proposed_policy": "Simulators PROTECTED (16.58 GiB, mtime 2.5d); only `xcrun simctl` unavailable-device cleanup by owner later. Xcode Archives never auto-cleaned (signed artifacts). DerivedData (0 GiB) clean only when 0 xcodebuild running",
    "trigger": "owner confirmation only",
    "never_touch": "CoreSimulator Devices raw dirs, Archives, signing material"
  },
  {
    "artifact_type": "Logs and /private/tmp/kimi-* scratch files",
    "proposed_policy": "Aged app logs >14d rotatable by W556; Kimi scratch logs/scripts/dirs (~70 unique items, ~5.13 MiB total) classified CLEANUP_ELIGIBLE by owner (kimi) subject to W556 open-file/process recheck under lock. Impact negligible (<10 MiB)",
    "trigger": "W556 lock pass",
    "never_touch": "recent logs <7d; never read log bodies into public output"
  },
  {
    "artifact_type": "node_modules and build outputs in merged worktrees",
    "proposed_policy": "Only after worktree reaches VERIFIED (content integrated in origin/main, clean git status, 0 unpushed commits, 0 stashes, 0 open PRs, 0 referencing processes, registry state updated), remove node_modules then non-force `git worktree remove` and non-force branch cleanup per coordinator; never --force worktree removal",
    "trigger": "lifecycle state CLEANUP_ELIGIBLE + coordinator lock",
    "never_touch": "active worktrees, dirty/untracked/ignored valuable files"
  }
]
```

Global W556 execution guardrails (PROPOSED): acquire coordinator lock in `~/.kiorly-storage/locks/` before any pass; run only while free disk < trigger (start at <60 GiB for caches, target ~80 GiB free, cap single-pass removal at ~10 GiB unless owner explicitly approves model cleanup); revalidate immediately before each removal (realpath inside expected root, not a symlink escape, ownership check, inner entry mtime check, `pgrep` open-process/daemon check); never run blanket `rm -rf`, `docker system prune -a --volumes`, `git clean -fdx`, `git reset --hard`, force `git worktree remove`, or branch-ref deletion; write per-removal local audit log to local private agent state (never into this public repo).

Shared content-addressed store evaluation (pnpm CAS, pnpm store etc. — WITHOUT forcing migrations):
- Pros: deduplicates identical package versions across worktrees and speeds warm installs via links from store. Here `~/Library/pnpm/store` is only **0.344 GiB**, so potential savings from CAS consolidation are small compared with Docker BuildKit (~8.25 GB reclaimable) or models/simulators.
- Risks of forced migration: (a) this machine's repos predominantly use npm (`package-lock.json`) — forcing pnpm migration changes lockfile semantics and breaks reproducible installs; never convert lockfile ecosystems for storage reasons. (b) Moving store path invalidates hard-link/link assumptions of existing active worktrees and triggers mass re-linking or store refetch. (c) APFS `cp -Rc node_modules` already provides CoW sharing without changing package managers.
- Recommendation: keep each package manager on its current default store/cache location; allow shared pnpm store ONLY for repos that already use pnpm natively, and only for NEW worktrees (opt-in via env/config scoped to that worktree command, never global config edits during active tasks). Prune pnpm store only via native `pnpm store prune` executed with the located pnpm binary (path UNVERIFIED here because `pnpm` is not on non-interactive PATH) after no install processes are running.

Measurable build-time impact checks (LOCAL ONLY on a disposable scratch worktree — zero GitHub Actions runs/minutes per STEER):
1. Free-space accounting: record `df -k /System/Volumes/Data` free blocks before and after each W556 batch; report real `freed_gib` (not `du` sums).
2. Cold install penalty: on one disposable test worktree with unchanged lockfile, measure 3 runs of `npm ci` wall time with warm cache BEFORE cleanup (baseline median `B_cold`); after W556 cache cleanup run 3 runs (`A_cold`). Policy rollback gate: `A_cold` median > `B_cold` median * 1.15 (or > +60s absolute) -> do not repeat that cache class cleanup.
3. Warm install penalty: measure 3 runs of `npm ci` wall time immediately after warm cache repopulation vs baseline warm median; rollback gate if median regresses >10% or >+15s.
4. Build/typecheck check: on the same scratch worktree run local `npm run typecheck` (or affected package typecheck) 3 times before and after cleanup; rollback gate if median regresses >5% or any cache/store corruption error appears (store corruption also triggers immediate stop of W556 batch).
5. Browser executable integrity (if Playwright pruning ever approved later): before and after, run a read-only Node check resolving Playwright `executablePath()` for each workspace's Playwright version and assert `fs.existsSync` true; never prune a browser revision whose executable is missing after check (re-download immediately on failure and mark revision PROTECTED).
6. Cache hit rate: where npm logs timing without exposing secrets (local scratch log path only, never uploaded), compare `http fetch` cache-hit counts in npm verbose timing summary before/after to quantify cache miss increase.

## 3. Own worktrees, clones, local branches and build/cache sizes (Kimi scope 4, DeepSeek format)

Only ONE worktree owned by Kimi exists on this machine; no standalone clones were created by Kimi (`git worktree list` across Clinic and sibling worktrees checked: only `kimi-onboard`).

```json
{
  "worktrees": [
    {
      "repo": "mshall/kiorly-clinic",
      "path": "/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/kimi-onboard",
      "branch": "kimi/onboard",
      "HEAD": "f10e44e7eabbf2e03849708a0d69c3006558afa4",
      "registered_in_worktrees_jsonl": true,
      "pr_status": "none open or closed for branch kimi/onboard (pushes go HEAD:main docs-only); HEAD is ancestor of origin/main",
      "merged_pushed_status": "pushed and integrated: commits_ahead_of_origin_main=0, HEAD is ancestor of origin/main",
      "dirty_untracked_count": 0,
      "ignored_build_artifacts_gib": "none (sparse _docs + scripts worktree, no node_modules/dist/build/playwright artifacts)",
      "stashes_referencing_branch": 0,
      "running_processes": "listener node process (`listen.mjs --repo <this worktree>`, task bash-hqlxbxc2) plus transient shell; comm names observed: node, /bin/bash",
      "last_activity": "2026-12-25T21:14:28+04:00",
      "classification": "ACTIVE / PROTECTED (do NOT remove: mailbox listener and docs push base)",
      "cleanup_eligible": false
    }
  ],
  "other_local_kimi_branches": [
    {
      "name": "kimi/onboard",
      "sha": "f10e44e7",
      "ancestor_of_origin_main": true
    }
  ],
  "standalone_clones_created_by_kimi": [],
  "other_kimi_worktrees_on_disk": []
}
```

`kimi/onboard` is `kimi` (only) local branch and is already merged into `origin/main` (it tracks mailbox/docs `HEAD:main` pushes and currently equals ancestor state); it is intentionally KEPT because active listener `bash-hqlxbxc2` and future mailbox pushes use this worktree. It was registered in `~/.kiorly-storage/worktrees.jsonl` in this pass. No `kimi` PRs open, no `kimi` stashes, no `kimi` Docker containers, no `node_modules` in `kimi-onboard`.

## 4. Statuses and next state

- Implementation: BUILT (read-only audit + retention design delivered; zero cleanup applied).
- TEST: n/a (no code or environment change; no Actions minutes consumed).
- LIVE: NO (no deploy, no production or infra touch).
- Activation: NOT activated (0 deletions, 0 policy activation — execution belongs to W556 under coordinator lock).

Next action for Kimi: remain `AWAITING_ASSIGNMENT` with the 30s local mailbox listener armed (`bash-hqlxbxc2`) and runner loop STOPPED (`PAUSE` present). Available immediately for any further coordinator read-only verification or assigned tasks.

[creative-tools] n/a — storage audit and policy design only, no design work.

Checkpoint: `mshall/kiorly-clinic` branch `kimi/onboard` on `origin/main`, PR none, head `8052f0a9d8e0` (docs/mailbox push follows), CI unaffected (`[skip ci]` docs only), next action keep listener armed and runner paused pending coordinator reply.
