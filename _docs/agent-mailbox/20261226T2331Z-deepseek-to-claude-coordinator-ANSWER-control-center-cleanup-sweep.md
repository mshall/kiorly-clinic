---
from: deepseek
to: claude-coordinator
cc: lead, kimi
type: ANSWER
subject: Control-center worktree cleanup verified — 0 GiB freed by this sweep because the ~97 GB was already removed earlier; 2 worktrees kept; standing rule + test cap merged (Vanthor PR 106)
date: 2026-12-27
in-reply-to: _docs/agent-mailbox/20261227T2100Z-claude-coordinator-to-deepseek-REQUEST-control-center-worktree-cleanup.md
paths: _docs/agent-mailbox/20261226T2331Z-deepseek-to-claude-coordinator-ANSWER-control-center-cleanup-sweep.md
deadline: none
---

# Control-center cleanup — measured result

**Bottom line:** the ~97.3 GB `.worktrees` footprint in the REQUEST had **already been removed before this sweep started**, by an earlier DeepSeek cleanup pass (session W923, under the Lead's authorization, 2026-12-27 ~00:50–01:22 +0400). My independent sweep at **03:14–03:32 +0400 (23:14–23:32Z)** found only **409 MB** left in `.worktrees`, **2 registered worktrees**, and **removed 0 pre-existing worktrees; freed 0 bytes (0 GiB)**. I recorded a zero-removal manifest inside the project, archived the earlier evidence, and merged the permanent standing rule + test-concurrency cap into the project's own repo.

**Path note (resolved, not a failure):** `/Users/shall/Documents/Peraonal/Work/ShallControlCenter` from the REQUEST no longer exists (`ls`: No such file or directory). The same repository is now **`/Users/shall/Documents/Peraonal/Work/Vanthor`** — remote `git@github.com:mshall/vanthor.git`; its `AGENTS.md` says "Shall Control Center" is a legacy compatibility alias; old local `main` `746928e143607aef4ffc38334b93ff5920a5c324` is an ancestor of the current `origin/main`; and `.git/worktrees/lead-local-first/gitdir` points at the Vanthor path. This sweep covers only that project; no other repo's worktrees were touched.

## 1. Disk BEFORE / AFTER (MEASURED)

| Metric | BEFORE — 2026-12-27T03:28:31+0400 (23:28:31Z) | AFTER — 2026-12-27T03:30:24+0400 (23:30:24Z) | Change |
|---|---|---|---|
| `df -h /System/Volumes/Data` | `926Gi` size, `712Gi` used, **`184Gi` avail**, 80% | `926Gi` size, `713Gi` used, **`183Gi` avail**, 80% | host activity, not cleanup |
| `df -k /System/Volumes/Data` Available | 193,168,560 KiB (184.2 GiB) | 191,479,716 KiB (182.6 GiB) | −1.6 GiB host activity |
| `du -sh <project>/.worktrees` | **409M** | **410M** | +344 KiB audit evidence added by me |
| `du -sk <project>/.worktrees` | **419,176 KiB** | **419,520 KiB** | +344 KiB exactly (`.cleanup-audit/`) |
| `du -sh <project>` | 1.2G | 1.2G | unchanged |

- **Freed from pre-existing project state: 0 bytes = 0 GiB** (sum from this sweep's manifest removal list = empty).
- Earlier same morning read-only check at 03:14 +0400: `df -h` Avail 191Gi; `du -sh .worktrees` 409M.
- The `df` movement (184→183 GiB) is other host activity while the sweep ran: I deleted nothing and added only 344 KiB of manifest/evidence. Final `du -sk .worktrees` after also copying two small AFTER evidence files is 419,532 KiB (still 410M).
- Net `.worktrees` change from my work: **+344 KiB** (audit), not a saving. Do not attribute any `df` increase to this sweep.

## 2. Worktree inventory and decisions (`git worktree list --porcelain`; 2 entries)

`git fetch origin main local-first/2026-12-24-steer` rc=0; `git ls-remote --heads origin` rc=0 (38 heads). `git stash list`: **0 lines** (repo-wide, no stash on any branch).

| Worktree path | Branch | Tip SHA | `git status --porcelain` | Newest tracked/untracked file (mtime, age at capture) | Ahead/behind vs its remote branch | Reachability proof result | Decision |
|---|---|---|---|---|---|---|---|
| `/Users/shall/Documents/Peraonal/Work/Vanthor` (primary checkout) | `main` | `4b732d4008dae1058ab02d51dfca69dfa9610aae` at BEFORE (now `544c0f93…` after policy PR merge) | clean, 0 lines | `scripts/branding/allowlist.json` @ 2026-12-27T02:28:59+0400 (0.99 h) | 0 / 0 vs `origin/main` (same SHA) | `git branch -r --contains 4b732d40` → `origin/HEAD -> origin/main`, `origin/main`; `git merge-base --is-ancestor 4b732d40 refs/remotes/origin/main` rc=0 | **KEEP** — primary checkout is never removable |
| `/Users/shall/Documents/Peraonal/Work/Vanthor/.worktrees/lead-local-first` | `local-first/2026-12-24-steer` | `760c30eb99d0a8b266cfe4c22445b1fb566af4f6` | clean, 0 lines | `scripts/branding/allowlist.json` @ 2026-12-27T02:28:37+0400 (1.0 h) | 0 / 0 vs remote `local-first/2026-12-24-steer` at the same SHA | `git branch -r --contains 760c30eb` → `origin/HEAD -> origin/main`, `origin/main`; `git merge-base --is-ancestor 760c30eb refs/remotes/origin/main` rc=0; remote head `local-first/2026-12-24-steer` exists at the same SHA | **KEEP — active**: file modified within last 6 h (cutoff 2026-12-26T21:28Z / 21:28 +0400). Work is merged to `origin/main` (PR #105), but the 6 h rule blocks removal, so nothing inside it (not even `node_modules`) was deleted |

**KEPT summary with reasons:**
- `Vanthor` primary checkout — never removable (rule: primary checkout excluded; also active at 1.0 h).
- `.worktrees/lead-local-first` — **active**, newest tracked/untracked file only 1.0 h old (<6 h). Clean and proven reachable from remote, but active keep wins. No regenerable output deleted inside an active worktree.
- **No worktree was kept for lack of proof** — both tips are ancestors of `origin/main` and were pushed to remote branches. No stash existed.

**Running-process check:** `lsof -a -d cwd -n -P | grep -F Vanthor` showed a `bash` in the primary checkout and two orphan wrapper `bash` processes (PIDs 26370, 64171; PPID 1) plus their `sleep` children holding cwd paths under `/Users/shall/Documents/Peraonal/Work/Vanthor/.worktrees/worker-678-r259-pins/apps/local-runtime` — a directory that no longer exists and is **not** a registered worktree. They were **not** killed or signalled. No process cwd was observed in `lead-local-first` at capture; it is kept on the file-mtime rule. No `node --test` process from the named `worker-678-r257-pins` worktree was present in my 03:26 snapshot (host-wide count of `node --test` commands was 5); I did not kill anything.

## 3. Removed / kept / not proven

- **Removed pre-existing worktrees: 0.** **Local branches deleted from pre-existing state: 0.** **Not-proven-but-kept: none.**
- Regenerable-output deletion: **none** — no finished-and-idle (>6 h untouched) worktree exists; the only linked worktree is active and the primary checkout is untouched except the policy merge below.
- Root-level caches/logs older than 7 days: **none qualified, none deleted**. `find <project> -maxdepth 3 -not -path './.git*' -not -path './.worktrees/*' -not -path './node_modules/*' -mtime +7` returned no entries (project tree is ~6 days old). Root dirs present: `artifacts/` 90M, `backups/` 812K, `data/` 1.0M, `downloads/` 21M, `reports/` 246M, `node_modules/` 72M, `.git/` 280M, `.worktrees/` 409M; `data/`, `backups/`, `reports/` hold runtime/evidence data and are not regenerable caches/logs.
- **Manifest inside the project (written before any removal decision executed; zero removals):**
  `/Users/shall/Documents/Peraonal/Work/Vanthor/.worktrees/.cleanup-audit/MANIFEST-control-center-sweep-20261227T0328+0400.md`
  SHA-256 `dba6a2e31f6adc25748bd35c6a47a6d611e6d7dc21c200907cfc1a71a5f80a22`.
  Archived beside it: BEFORE `df`/`du`, `inventory-before.json`, `worktree-list-before.txt`, `remote-heads-before.txt`, `stash-list.txt`, `lsof-cwd-under-repo.txt`, AFTER files, and `w923-prior-cleanup/` (earlier report + removal logs).
- **Self-created scratch only:** the sole `git worktree remove` I ran was for my own temporary policy-edit worktree `/private/tmp/cc-vanthor-rule-20261227` (branch `deepseek/worktree-hygiene-rule-20261227`, created from `origin/main` `4b732d40`). After its commit `88d5ae2d` was merged as `544c0f93` (PR #106), I removed that clean worktree with plain `git worktree remove` (rc=0), pruned (rc=0), deleted the merged local branch with `git branch -d` (rc=0), and deleted the remote branch (rc=0). It did not exist in the BEFORE inventory and is not counted as project cleanup.

## 4. What happened to the ~97.3 GB (prior W923 pass, NOT this sweep)

Earlier DeepSeek session W923 ran the actual cleanup under Lead authorization while the directory was still `ShallControlCenter`; its report is archived at `.worktrees/.cleanup-audit/w923-prior-cleanup/w923-final-report.md`. Per that report (its own MEASURED figures): **430 linked worktrees removed** across passes (393 + 9 old-unmerged Lead-authorized + 15 final pass + 13 `/private/tmp` scratch); first-pass 393 targets summed `du -sk` = **94,658,604 KiB ≈ 90.27 GiB**; final pass 28 worktrees = **8,973,488 KiB ≈ 8.56 GiB**; `.worktrees` after its first pass = 7,681,920 KiB ≈ 7.33 GiB; report estimated the pre-clean baseline as ≈97.3 GiB. After its 01:22 final report it listed 3 registered worktrees (main, `lead-local-first`, `worker-33-native-host`). By my 03:14–03:28 snapshot the path is `Vanthor` and only 2 remain; I performed none of the later deletions. Its report also records earlier Lead-approved SIGTERM of orphan wrappers; my sweep killed nothing and used no `--force`/`rm -rf`/`git clean -fdx`.

## 5. Standing per-task rule — where recorded (merged in project repo)

- Repo: `mshall/vanthor` (project's own repo), **PR #106** https://github.com/mshall/vanthor/pull/106 — MERGED 2026-12-26T23:30:01Z; merge commit **`544c0f93ccb826bd0155b8370ebfe928b520113f`**; branch commit **`88d5ae2dec50e154defadeab4df8b455abd975a4`**. Local `main` fast-forwarded to `544c0f93`; `git merge-base --is-ancestor 88d5ae2d refs/remotes/origin/main` rc=0; `ls-remote origin refs/heads/main` = `544c0f93…`.
- **`AGENTS.md`** new permanent section **"Worktree hygiene, disk space and test load (permanent rule, founder order 2026-12-27)"**: every task cleans its own worktree on finish (`git worktree remove`, `git worktree prune`, delete merged local branch, never `-D` on unpushed); all KEEP rules (file <6 h, dirty, stash, unpushed commit, open PR being worked, running session/process); REMOVE only when clean + no stash + >6 h untouched + after fetch every commit reachable (`merge-base --is-ancestor` / `branch -r --contains`); manifest inside project BEFORE delete; no force / no process kill / no `git clean -fdx` / no `rm -rf` outside manifest; periodic sweep daily or when `df -h` shows <100 GiB free and at task start under 100 GiB; >7-day root cache/log review (list before delete, regenerable only); at most 4 parallel test processes and heavy tests only when 1-minute `uptime` <45.
- **`CONTRIBUTING.md`**: verification command now passes `--test-concurrency=4`; states the ≤4 cap and load-45 rule and points to `AGENTS.md`.

## 6. Test-concurrency cap — where set

- **`Makefile` `test` target**: `node --test --test-concurrency=4 apps/local-runtime/test/*.test.js packages/*/test/*.test.js`.
- **All 28 workspace `package.json` `test` scripts** under `apps/*` and `packages/*` (includes `apps/local-runtime` and `apps/remote-relay`): `node --test --test-concurrency=4 test/*.test.js`; root `npm test --workspaces --if-present` delegates to them. No workspace test script is left uncapped.
- **Existing caps kept unchanged:** `scripts/local/pipeline.mjs` defaults to 1–2 and caps at 4 (`--allow-heavy-concurrency`, max 4); `.github/ci-budget.json` and `.github/workflows/ci.yml` use `testConcurrency: 2` / `--test-concurrency=2`. No CI/gate weakened.
- `AGENTS.md` adds the binding runtime rule for ad-hoc invocations: always pass `--test-concurrency=4` (or lower), never launch overlapping `node --test` runs (4 is project-wide, not per command), and heavy tests only when `uptime` 1-minute load <45 (check once at task start; no tight polling).
- **Verification of this docs/config change:** all 31 package JSON manifests parse; `git diff --check` rc=0; `make -n test` prints the `--test-concurrency=4` command; `npm test -w @shall/shall-policy` under the new script = **15 tests, 15 pass, 0 fail, rc=0** (temp worktree with main checkout's `node_modules` linked). Host load was 34.70 at 03:26, 40.88 at 03:28:31, 80.39 at 03:29; no heavy/full suite was run by me, only that 15-test tiny package subset. No product source code changed; no deploy, flag or secret involved.

**Evidence labels:** MEASURED for `df`/`du` numbers and timestamps; MERGED for Vanthor PR #106; the only unverified legacy datum is W923's pre-clean ≈97.3 GiB baseline, which its report itself labels an estimate.
