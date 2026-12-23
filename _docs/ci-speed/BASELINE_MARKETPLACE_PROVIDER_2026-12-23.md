# Marketplace & Provider Services CI baseline — Decision 12 Option E row 7 (2026-12-23)

> **Status:** MEASURED (read-only extension; docs-only) · **Snapshot:** 2026-12-23 00:25:31–00:37:02 UTC (04:25–04:37 GST) · **Scope:** `mshall/kiorly-marketplace`, `mshall/kiorly-provider-services`, workflow `ci.yml` · **Branch:** `deepseek/ci-baseline-mp` (worktree `kiorly-clinic/deepseek-ci-baseline-mp`, base `7f0b6399`; `CI_SPEED_LOG.md` read at `origin/main` `75a95d46`) · **No workflow, required check, runner or threshold changed.**

**Result in one line:** the CI_SPEED_LOG numbers stand unchanged — marketplace main wall **36.1m P50 / 63.2m P95 / 71.7m max** (119.9 runner-min P50), marketplace PR **19.4 / 26.5 / 28.6m** (149.4 runner-min P50), provider main **20.1 / 23.9 / 33.1m** (33.5 runner-min P50), provider PR **18.0 / 23.9 / 26.1m** (32.7 runner-min P50); the measured critical path is marketplace `api-integration` shards on main (**27.0m P50, 90% of wall**) and provider `integration` on both sides (**18.5m main / 17.2m PR, 95% of wall**), while on the green separation PR run `51202745982` `two-service` is **not** the critical path (`api-integration (4)` 10.1m; two-service ends 5.0m before `ci-required`). Provider CI is red on **29/29** sampled runs (`no-copies` 29/29) yet all 16 recent merged PRs were merged with a red final-head run.

This document **extends** the 2026-12-23 00:27Z entry of [`CI_SPEED_LOG.md`](CI_SPEED_LOG.md) and the earlier [`CI_BASELINE_2026-12-22.md`](CI_BASELINE_2026-12-22.md) (PR #429). Per the coordinator FYI, the log's P50/P95/runner/queue numbers are **reused unchanged and cross-referenced here, not remeasured**; this file fills the Decision 12 §2 items the log does not carry (queue decomposition, step-level breakdown, cache hit rates, jest per shard/suite, artifact handling, flaky tests, end-to-end PR merge-readiness, and the evidence gap on the main merge). Machine-readable evidence: [`BASELINE_MARKETPLACE_PROVIDER_2026-12-23.evidence.json`](BASELINE_MARKETPLACE_PROVIDER_2026-12-23.evidence.json).

---

## 1. Cross-reference to `CI_SPEED_LOG.md` (same numbers, evidence IDs)

### 1.1 Wall time, runner minutes, queue (MEASURED; identical to the log)

| Repo | Side | n | Wall P50 (m) | Wall P95 (m) | Wall max (m) | Runner-min P50 | Runner-min P95/max *(added)* | Queue P50/P95 (m) | Failed | Reruns |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| marketplace | main | 19 | 36.1 | 63.2 | 71.7 | 119.9 | 153.6 / 157.7 | 0.12 / 1.24 | 6 | 1 |
| marketplace | PR | 9 | 19.4 | 26.5 | 28.6 | 149.4 | 161.9 / 162.9 | 0.12 / 1.54 | 6 | 1 |
| provider-services | main | 19 | 20.1 | 23.9 | 33.1 | 33.5 | 38.8 / 39.1 | 0.12 / 0.41 | 19 | 0 |
| provider-services | PR | 10 | 18.0 | 23.9 | 26.1 | 32.7 | 39.5 / 42.6 | 0.12 / 0.35 | 10 | 0 |

**Reconciliation with the log sample (MEASURED).** The log's population is "completed success+failure runs, main up to 20, PR up to 10". At 00:25Z the live top-10 PR list for marketplace also contained queued `51207223669` (head `c711596b`, later completed success at 00:36:01Z, **after** the snapshot — excluded) and cancelled `51201761897`; the log's marketplace PR n=9 is the 8 completed success+failure runs among the live top-10 **plus** `51028740953` (the next completed run, failure, wall 28.63m, runner 127.05m). Recomputing the log window with `51028740953` in place of the queued run reproduces the log exactly: marketplace PR wall 19.4 / 26.5 / 28.6m, runner-min P50 149.4, failed 6, rerun 1; marketplace main 36.1 / 63.2 / 71.7m, runner P50 119.9; provider main PR and provider PR numbers match to the tenth. **Queue P50/P95** here is the log's definition — REST job `created_at → started_at` — and our all-job distribution matches it (P50 7.0s; P95 74.1s / 92.5s / 24.6s / 21.0s). §4.1 separates this dispatch queue from the much larger runner-pickup wait on main.

**Run IDs in the log window (MEASURED; newest → oldest):**
- marketplace main (19): `50888129073, 50761779580, 50753639940, 50736120813, 50731816744, 50726104624, 50724913219, 50713725976, 50704752971, 50700334729, 50691680805, 50687575777, 50680776198, 50676278172, 50667772957, 50664370059, 50660294669, 50659590751, 50650747386` (attempt 2 of last one).
- marketplace PR (9): `51202745982, 51198380967, 51117148588, 51068325038 (attempt 2), 51059989062, 51052529560, 51040923106, 51029209210, 51028740953`.
- provider main (19): `51189030546, 51159037168, 51152586496, 51146299454, 51146217580, 51083911814, 51066873724, 51054305957, 51045635422, 51035490249, 51030183538, 51025908153, 51019577404, 51011311887, 50993886101, 50955344787, 50948025205, 50942480106, 50918094075`.
- provider PR (10): `51183773071, 51154940963, 51150035799, 51148503470, 51133419455, 51103983165, 51079468672, 51064354382, 51050642465, 51046456292`.
- Excluded: marketplace main `50725188693` (cancelled, 0 jobs), marketplace PR `51201761897` (cancelled, 34 jobs), marketplace PR `51207223669` (queued at snapshot; post-snapshot success excluded), provider main `50918025444` (cancelled, 0 jobs).

**Sample caveat (MEASURED):** all 9 completed marketplace PR runs in the window are from the single branch `agent/psvc-stage4-delete` (PR #465) and span four workflow configurations: 4 api shards + 6 two-service shards (6 runs), 10 api + 9 two-service (1 run, `51198380967`), 10 api + 10 two-service (2 completed runs: `51202745982`, `51068325038` attempt 1; plus cancelled/queued runs). It is the literal last-10 PR list, not a mixed PR population. The provider PR window is 10 different branches.

---

## 2. Wall-clock latency vs total runner minutes (MEASURED)

Definitions are identical to the log: **wall** = run `updatedAt − startedAt` (latest attempt; includes GitHub pickup wait); **runner minutes** = sum of all job `completedAt − startedAt` in the run (latest-attempt `gh run view` jobs). They are different quantities and must not be reported as one number.

| Repo | Side | n | Σ wall (min) | Σ runner (min) | Runner mean (min/run) | Runner/wall ratio P50 (mean; max) |
|---|---|--:|--:|--:|--:|--|
| marketplace | main | 19 | 752 | 2,380 | 125.3 | 3.32× (3.43×; 4.55×) |
| marketplace | PR | 9 | 171 | 1,343 | 149.3 | 8.08× (8.38×; 11.31×) |
| provider-services | main | 19 | 375 | 586 | 30.8 | 1.75× (1.59×; 2.03×) |
| provider-services | PR | 10 | 182 | 312 | 31.2 | 1.77× (1.73×; 2.18×) |

**Where the runner minutes go (share of Σ runner minutes; avg per run):**

| Family | marketplace main | marketplace PR | provider main | provider PR |
|---|--:|--:|--:|--:|
| api-integration shards | **75.0%** (1,785.3m; 94.0/run) | 32.9% (441.8m; 49.1/run) | — | — |
| two-service (prepare+shards+aggregate) | 0% (not on main in window) | **46.9%** (630.2m; 70.0/run) | — | — |
| integration (jest) | — | — | **56.4%** (330.4m; 17.4/run) | **55.3%** (172.2m; 17.2/run) |
| other PR suites (web/mobile/Playwright/SEO/workspaces) | 18.7% (444.7m; 23.4/run) | 9.4% (125.8m; 14.0/run) | — | — |
| unit/contract specs | 3.1% (74.0m) | 4.4% (58.9m) | 7.7% (45.1m) | 7.5% (23.4m) |
| lint/typecheck | 1.7% (39.6m) | 1.7% (23.4m) | 7.2% (42.0m; 2.2/run) | 6.8% (21.3m; 2.1/run) |
| security-edge | 1.2% (27.6m) | 4.3% (58.3m; 6.5/run) | — | — |
| widget-e2e | — | — | 11.8% (69.0m; 3.6/run) | 12.9% (40.1m; 4.0/run) |
| build+boot smoke | — | — | 8.4% (49.4m; 2.6/run) | 8.4% (26.3m; 2.6/run) |
| guards (no-copies/tree-gate/gitleaks/changes) | — | — | 7.9% (46.0m; 2.4/run) | 8.3% (26.0m; 2.6/run) |
| guard/aggregator (gate/secrets/changed paths/ci-required) | 0.4% (9.2m) | 0.4% (4.9m) | 0.7% (4.0m) | 0.7% (2.3m) |

**Read-out:** marketplace PR buys a 19.4m P50 wall with 149.4 runner-min (≈8× fan-out) because two-service (10 shards) + api-integration (4–10 shards) + six other suites run concurrently; marketplace main buys 36.1m with 119.9 runner-min; provider buys ~18–20m with 32.7–33.5 runner-min using only ~1.75× fan-out because a single `integration` job is 95% of wall. **Halving runner minutes is not the same objective as halving merge latency**: on provider, parallelising `integration` is the latency lever; on marketplace PR, two-service is the runner-minute lever (46.9%) but not the latency lever.

---

## 3. Critical path (MEASURED)

Population: log window, latest-attempt run view for reruns (`50650747386` attempt 2, `51068325038` attempt 2). Dominant job = longest job in the run; share = dominant job duration ÷ run wall.

| Repo | Side | Dominant job (mode over runs) | Dominant P50 (m) | P50 share of wall (min–max) | Run wall P50 (m) | Gate (`ci-required`) end from run creation P50 / P95 / max (m) |
|---|---|---:|---:|---|---:|---|
| marketplace | main | `api-integration` shard — 19/19 | 27.0 | **90%** (41–99%) | 36.1 | 36.07 / 63.17 / 71.72 |
| marketplace | PR | `api-integration` shard — 7/9; two-service shard — 2/9 *(both red runs)* | 14.9 | **83%** (67–97%) | 19.4 | **18.33** / 21.84 / 23.17 |
| provider-services | main | `integration` — 19/19 | 18.5 | **95%** (40–97%) | 20.1 | 20.08 / 23.84 / 33.08 |
| provider-services | PR | `integration` — 10/10 | 17.2 | **95%** (90–96%) | 18.0 | 18.01 / 23.86 / 26.08 |

- **Marketplace main** — `api-integration` shard was the longest job in all 19 runs; the mode is a four-way spread (slowest-shard counts: `(2)` ×6, `(3)` ×7, `(4)` ×4, `(1)` ×2 over the 19 first-attempt job sets). Share of wall falls to 41–62% in the four longest-wait runs (`50726104624` 62%, `50664370059` 45%, `50667772957` 57%, `50660294669` 41%) and to 60–82% in three more with 4.3–13.5m pickup waits (`50691680805`, `50736120813`, `50731816744`); the first-job wait accounts for the difference, and the shard is the dominant execution job throughout.
- **Marketplace PR** — on the three completed **green** runs the critical path is `api-integration`: `51202745982` `api-integration (4)` **10.1m** (gate at 15.1m), `51117148588` `api-integration (2)` **14.9m** (gate 18.3m), `51068325038` attempt 2 `api-integration (4)` **12.0m** (gate 12.4m). `two-service` finished **5.0m / 0.8m / 2.1m before** `ci-required` in those runs. The two runs where a two-service shard was dominant were red: `51198380967` (`two-service shard 3/9` 13.2m; run red on shard 9/9 but the **required gate passed at 12.2m**, 1.6m before the two-service aggregate failed) and `51028740953` (old 6-shard config, `two-service shard 2/6` 24.3m on a widely broken branch head; its `ci-required` had already failed at 7.8m via `api`/`lint`).
- **Provider services** — `integration` is the longest job in 29/29 runs. Its share is only 40% in main run `51146299454` because pickup wait was 19.1m; otherwise 79–97%.
- **Two-service is not in `ci-required.needs`** (`ci.yml`: "NOT in ci-required until green twice on main"). On PR-attempt-1 data, 7 of 9 runs failed overall but only 4 failed `ci-required`: `51198380967`, `51052529560`, `51029209210` were **red runs with a green required gate** (two-service only). This is a merge-readiness measurement gap, not a threshold change.

### 3.1 Reference green run `51202745982` (head `bd7c8eaa`, PR #465) — MEASURED

- Wall **15.1m** (23:56:07Z → 00:11:15Z), 34 jobs, **154.3 runner-min**, all green.
- Critical path: `api-integration (4)` **10.1m** (00:00:37→00:10:43); `ci-required` 00:11:06→00:11:14 (gate at 15.1m). `two-service` aggregate 00:06:08→00:06:16 → **4.97m before the gate**; NOT the critical path.
- Two-service chain: `two-service-prepare` **0.1m** (cache hit; 23:57:16→23:57:22), shards started 23:57:27–23:57:42 and ran 4.2–8.3m (jobs 6.4, 7.2, 4.4, 7.7, 5.4, 7.4, 7.9, 4.2, 6.0, 8.3m; max/min **1.99**, max/mean 1.28), aggregate 0.1m.
- api-integration shards: 10 runners × 2 Jest processes, **184 suites reported, 1,724 tests passed + 5 skipped, 0 failed**; per-shard job durations 3.6, 8.3, 5.1, **10.1**, 6.3, 4.7, 6.2, 5.2, 6.3, 7.1m; max/min **2.78**, max/mean 1.61. Jest-reported process times: max process per shard 145.2, 405.2, 235.0, **518.6**, 304.4, 199.0, 294.5, 230.9, 297.3, 344.4s → jest-only max/min **3.57** (shard 4 vs shard 1); the fixed container/setup ~1.8m per job damps the job-level ratio.
- Dispatch queue inside the run: `api-integration (4)` was enqueued at 23:59:05 (2.97m after run creation, right after `static` finished) and started at 00:00:37 — **92s queue**; the 10 api shards started 3.05–6.05m after run creation (queue 5–185s; P50 52s, P95 ~179s). Two-service shards were enqueued 1.25m and started 1.33–1.58m after creation (queue 5–20s). This queue is why the 10-shard jest balance does not translate 1:1 into wall.

---

## 4. Decision 12 §2 items — measured breakdown

All step figures are `completedAt − startedAt` of the workflow step (P50/P95/max in seconds unless minutes marked). "Hit/miss" cache durations are measured per job from the same run logs.

### 4.1 Queue time: dispatch queue vs runner pickup (MEASURED)

| Component | marketplace main | marketplace PR | provider main | provider PR |
|---|---|---|---|---|
| **Job dispatch queue** (job `created_at→started_at`), P50 / P95 | 7.0s / 74.1s (log 0.12/1.24m) | 7.0s / 92.5s (log 0.12/1.54m) | 7.0s / 24.6s (log 0.12/0.41m) | 7.0s / 21.0s (log 0.12/0.35m) |
| Worst dispatch per-job P95 / max | api-integration 99.4s / 253s | api-integration 179s / 197s | unit 47.5s / 277s; typecheck max 226s; integration max 203s | 15.7s / 22s |
| **Pickup wait** (run created → first job started) P50 / P95 / max | **14s / 1,688s / 1,907s** | 7s / 45.2s / 60s | 8s / 314.3s / 1,145s | 7.5s / 11.3s / 14s |
| First job starts > 4 min after run creation | **7 of 19** runs (261–1,907s) | 0 of 9 (max 60s) | 2 of 19 (222s, 1,145s) | 0 of 10 |
| Run start → key job enqueue P50 | api-integration 195s (3.25m) after creation | api-integration 178s (2.97m) | integration 23s | integration 22.5s |

- **Runner pickup is the hidden tail on main.** `gh run list.startedAt` equals `createdAt`, so the log's wall includes this wait; the job-level queue (0.12m P50) does not. Seven marketplace main runs waited **4.3–31.8m** before the first job began: `50691680805` 261s, `50736120813` 489s, `50731816744` 808s, `50726104624` 1,219s, `50664370059` 1,529s, `50667772957` 1,664s, `50660294669` 1,907s. The four longest waits are the wall tail (59.3–71.7m; dominant-shard share 41–62%); the other three with 4.3–13.5m waits had walls 36.1–42.4m. Provider main's 33.1m max (`51146299454`) is the same effect (1,145s pickup wait).
- PR runs had almost no pickup wait (marketplace max 60s; provider max 14s); the marketplace PR dispatch queue is dominated by **api-integration shards waiting behind `static` then for a runner** (up to 197s; 92s for the critical shard of `51202745982`).

### 4.2 Provider preparation (two-service-prepare + provider `prepare` composite) (MEASURED)

| Measurement | n | P50 | P95 | max | range / notes |
|---|--:|--:|--:|--:|---|
| `two-service-prepare` job total, attempt-1 PR runs | 9 | 3.00m | 3.46m | 3.48m | cache **hit** 3 runs: 0.10, 0.12, 0.15m; **miss** 6 runs: 2.42–3.48m |
| ↳ `build the provider service` on miss (`npm run setup` + `npm run build`) | 6 | 166.5s | 180s | 180s | 122–180s |
| ↳ checkout provider repo / node-only setup / npm download cache / save built provider | 6 | 2s / 4.5s / 3.5s / 6s | — | 4s / 7s / 4s / 11s | on the miss path |
| provider `./.github/actions/prepare` in `integration` (main) | 19 | **140s** | 172s | 193s | libs cache hit median **32s** vs miss **162s** |
| provider `prepare` in `integration` (PR) | 10 | 124s | 171s | 181s | hit median 38.5s vs miss median 135s |
| provider `prepare` across all six jobs (main) | 114 job-caches | 131–140s per job | 164–172s | 193s | **hit n=42 median 35.5s (22–45s); miss n=72 median 153.5s (112–193s)** |
| marketplace `setup` composite, first-wave jobs (main, 8 platform-cache-era runs) | 40 | — | — | — | **platform cache hit n=15 median 39s; miss n=25 median 118s (91–154s)** |

- Provider preparation is a **cache-cohort cliff**: 12 of 19 main runs and 6 of 10 PR runs miss the vendor `libs-Linux` cache in **all six jobs at once** (every hit-run is 6/6 hit, every miss-run 6/6 miss). Hit vs miss adds ~118s per job → ~11.8 runner-min per miss-run (median-based derivation). `integration` is still 95% of wall because its Jest step is 16–18m regardless.
- Marketplace first-wave setup is bimodal for the same reason: a `libs.lock.json` change makes the five parallel first-wave jobs all miss the `platform-Linux` cache and each rebuild (~118s vs ~39s). `api-integration` shards start later and mostly hit even in those runs (63/88 main, 111/150 PR).

### 4.3 Cache restore and hit rates (MEASURED from run-log bundles, cancelled run excluded)

| Repo | Side | Cache | Hit | Miss | Total | Hit rate | Hit detail |
|---|---|---|--:|--:|--:|--:|---|
| marketplace | main | `node-cache` (npm download) | 200 | 0 | 200 | 100% | primary |
| marketplace | main | `jest-int-<shard>` (ts-jest) | 61 | 12 | 73 | **83.6%** | 60 restore-key (older SHA) + 1 primary; 12 misses on lockfile-change cohorts |
| marketplace | main | `platform-Linux` (@kiorly/platform vendor) | 63 | 25 | 88 | **71.6%** | only 8 main runs since platform adoption (`50713725976` onward); 11 earlier runs predate the cache. Misses only on first-wave jobs in 5 runs |
| marketplace | main | `playwright-Linux` | 15 | 3 | 18 | 83.3% | |
| marketplace | main | `gitleaks-cache` | 18 | 0 | 18 | 100% | |
| marketplace | PR | `node-cache` | 164 | 0 | 164 | 100% | |
| marketplace | PR | `jest-int-<shard>` | 41 | 0 | 41 | 100% | all restore-key (restores main cache by shard) |
| marketplace | PR | `platform-Linux` | 111 | 39 | 150 | **74.0%** | misses on first-wave jobs / 3 older two-service shards |
| marketplace | PR | `two-service-jest` | 49 | 6 | 55 | 89.1% | 30 restore-key + 19 primary |
| marketplace | PR | `two-service-provider-built` | 57 | 6 | 63 | 90.5% | **prepare 3/9 hit; shard restores 55/55 (100%)** (`fail-on-cache-miss: true`) |
| marketplace | PR | `two-service-provider-npm` | 5 | 1 | 6 | 83.3% | restore-key |
| marketplace | PR | `gitleaks-cache` / `playwright-Linux` | 8 / 7 | 0 / 0 | 8 / 7 | 100% | |
| provider-services | main | `libs-Linux` (vendor libs) | 42 | 72 | 114 | **36.8%** | whole-run cohort: 7/19 runs all-hit, 12/19 all-miss |
| provider-services | main | `node-cache` | 114 | 0 | 114 | 100% | |
| provider-services | PR | `libs-Linux` | 24 | 36 | 60 | **40.0%** | 4/10 runs all-hit, 6/10 all-miss |
| provider-services | PR | `node-cache` | 60 | 0 | 60 | 100% | |

Restore/install times: marketplace `setup-node` (node + npm-cache restore) P50 3.8–4.5s; jest transform cache restore P50 1–2s; built-provider restore P50 **6s** (P95 8s, max 9s); provider `actions/cache` (libs) P50 2.3–3.0s. Saves: marketplace jest cache save P50 3s; built-provider save P50 6s.

### 4.4 Dependency install, Prisma generate, migrations, DB init (MEASURED)

| Stage | Where | n | P50 | P95 | max | Notes |
|---|---|--:|--:|--:|--:|---|
| Marketplace install shell (bootstrap + `npm ci` + prisma client build) | api-integration shard (main / PR) | 32 / 47 | **29.9s / 30.4s** | 38.6s / 40.7s | 38.9s / 43.2s | `npm ci` alone ≈16.6–16.9s P50 |
| Marketplace `setup` composite total | api-integration shard main / PR | 76 / 44 | 32s / 42s | 49.3s / 54.6s | 54s / 57s | hit ~40s; first-wave miss 118s |
| Marketplace two-service shard install shell | PR | 59 | 32.9s | 49.1s | 140.6s | miss shards ~138–160s |
| Marketplace `prisma generate` | api-integration shard | 73 / 47 | **4.84s / 4.60s** | 6.36s / 6.11s | 7.49s / 7.05s | |
| Marketplace `prisma generate` | `api` job PR | 8 | 5.85s | 6.20s | 6.32s | runs after setup |
| Provider `Install dependencies` (bootstrap + `npm ci` + prisma client) | `integration` main / PR | 19 / 10 | **127.6s / 110.0s** | 160.8s / 159.4s | 170.8s / 164.9s | hit runs ~13s vs miss ~160s |
| Provider `npx prisma generate` | `integration` main / PR | 19 / 10 | **3s / 3s** | 4s / 4s | 4s / 4s | also unit/widget-e2e 3–4s |
| Provider `prisma migrate deploy` fresh baseline | `build-and-boot-smoke` main / PR | 19 / 10 | **3s / 3s** | 5s / 6.6s | 5s / 7s | provider integration test kit migrates its own DB inside Jest |
| Marketplace two-service DB create ×2 + provider `prisma migrate deploy` | two-service shard PR | 61 | **3s** | 9s | 10s | two DBs + provider migrations |
| Postgres service-container init (`Initialize containers`) | marketplace api shard / two-service shard | 76 / 61 | 15.5s / 16s | 20s / 18s | 21s / 23s | provider integration 14s main, 17s PR |
| `CREATE DATABASE` per api shard | api-integration main / PR | 76 / 44 | 0s / 0s | 1s / 1s | 1s / 1s | test kit creates/migrates per-process DBs inside the jest step (not separately timed) |
| `npm run build` | provider `build-and-boot-smoke` | 19 / 10 | 17s / 17s | 22.1s / 24.1s | 23s / 25s | |
| `Boot smoke` | provider `build-and-boot-smoke` | 19 / 10 | 4s / 4s | 5s / 4.6s | 5s / 5s | |

### 4.5 Provider startup and restarts (MEASURED / not instrumented)

- **Startup:** two-service shard step `identity stub and provider service` (identity stub + PostgreSQL two DBs + provider `node apps/api/dist/main.js` + health wait) — n=61, **P50 4s, P95 5s, max 5s, min 3s**. Startup is not a bottleneck.
- **Restarts:** not measurable from the captured logs/artifacts. The harness restarts the provider when a spec changes provider-served `process.env` (`TWO_SERVICE_PROVIDER_LAUNCH`/`restartProvider` in `apps/api/test/two-service.ts`; workflow comment). No restart counter or log line is emitted in the sampled logs; `TWO_SERVICE_CLOSE_LOG` artifacts only cover harness close steps. **Evidence gap** — record restart counts before optimising restart cost.
- Provider `integration` job starts its own server inside the test kit (single Jest step); per-process startup not separately exposed.

### 4.6 Jest time per shard and per suite (MEASURED per shard; per-suite from repo planning inputs)

**Per-shard (MEASURED).** `api-integration` shard job duration vs Jest-reported process time (two processes per runner) in the two completed 10-shard runs:

| Run | Shard | Job (m) | Jest proc max (s) | Suites (both procs) | Tests passed |
|---|---|--:|--:|---|--:|
| `51202745982` green | 1 | 3.6 | 145.2 | 16 | 129 |
| | 2 | 8.3 | 405.2 | 18 | 148 (+1 skipped) |
| | 3 | 5.1 | 235.0 | 18 | 194 (+1 skipped) |
| | 4 | **10.1** | **518.6** | 18 | 176 (+1 skipped) |
| | 5 | 6.3 | 304.4 | 19 | 209 |
| | 6 | 4.7 | 199.0 | 19 | 155 (+1 skipped) |
| | 7 | 6.2 | 294.5 | 19 | 157 |
| | 8 | 5.2 | 230.9 | 19 | 207 |
| | 9 | 6.3 | 297.3 | 20 | 187 (+1 skipped) |
| | 10 | 7.1 | 344.4 | 18 | 162 |
| `51198380967` red (two-service only) | 1–10 jobs | 5.3, 3.6, 4.4, 5.8, 7.4, 5.8, 6.4, 7.4, 5.4, 5.7 | 221.8, 161.0, 198.3, 270.9, 362.0, 250.8, 301.7, 354.5, 252.9, 256.8 | 16,18,18,18,19,19,19,19,20,18 | 1,724 passed, 5 skipped, 0 failed (api all green; the only failure was two-service shard 9/9) |

**two-service 10-shard run `51202745982` (MEASURED):**

| Shard | Suites | Jest time (s) | Tests | Job duration (m) |
|--:|--:|--:|--:|--:|
| 1 | 6 | 309.5 | 61 | 6.4 |
| 2 | 6 | 338.3 | 87 | 7.2 |
| 3 | 7 | 177.8 | 82 | 4.4 |
| 4 | 7 | 350.9 | 78 | 7.7 |
| 5 | 7 | 230.1 | 42 | 5.4 |
| 6 | 8 | 351.2 | 74 | 7.4 |
| 7 | 7 | 363.3 | 89 | 7.9 |
| 8 | 8 | 161.9 | 95 | 4.2 |
| 9 | 7 | 263.8 | 49 | 6.0 |
| 10 | 8 | 403.3 | 81 | 8.3 |
| **Total** | **71** | **2,950.0** | **738** | **64.9** |

Jest-only max/min **2.49** (403.3/161.9), max/mean 1.37; job-level max/min 1.99, max/mean 1.28. In the 9-shard red run `51198380967` (69 suites, 738 tests, jest Σ 3,552.4s), shard 3 alone was **705.5s (11.8m)** vs 265.7s min → jest max/min **2.66**, max/mean 1.79; it is the data behind "shard 3 took 13 min" in the branch history, and the plan was refreshed from that run.

**Per-suite (MEASURED on earlier reference runs — repo planning inputs, not re-timed per run).** Jest's default reporter does not emit per-file durations per run; the workflow's LPT planner reads two checked-in files at `ae689c65`:
- `apps/api/test-two-service/shard-times.json`: **70 suites, Σ 3,434s**, "seconds per suite MEASURED on CI run 51198380967 (head 71969ea0, one jest worker per shard); the three flag-off parts are an estimate (387s as one file)". Heaviest: `growth-credit` 165s, `assistant` 161s, `flag-off.contract.part1/2/3` 130s each, `pay-corporate` 127s, `surgical-care-closure` 125s, `growth-rewards` 118s, `surgical-care-v42` 105s, `availability` 99s, `growth-referral` 93s.
- `.github/ci/integration-durations.json`: **305 suites, Σ 9,466.9s mean over CI shard logs** (two jest processes/runner). Heaviest: `recovery-authz/authz-matrix` 164.8s, `growth-performance` 127.2s, `flag-off.contract.part1/2/3` 116s each, `passport-v2-g5` 111s, `growth-referral` 107.1s, `growth-ingest` 102.6s, `assistant` 101.9s, `surgical-care-closure` 101.9s.

**Other Jest steps (MEASURED, job step):** marketplace `api` unit P50 106s main / 59s PR, contract 69.5s, flag-OFF **136s P50 / 158s P95 / 162s max** (PR; runs only on PR), security-edge integration 238s P50 / 381s P95 / 451s max (PR only); marketplace web unit 109s main / 99s PR; mobile jest 68s / 59s; Lighthouse 586s P50 main (skipped on PR); provider integration Jest **967s P50 / 1,049s P95 / 1,104s max** main, **894s / 1,245s / 1,439s (24.0m)** PR; provider unit 26s / 29.5s; provider widget Playwright 50s / 47s.

### 4.7 Artifact handling (MEASURED)

| Run | Artifacts | Total size | Composition |
|---|--:|--:|---|
| marketplace `51202745982` (10 two-service shards) | 21 | 448,033 B = **437.5 KiB** | 10 `two-service-fallback-*` (172–370 B) + 10 `two-service-close-*` (13.6–87.9 KiB) + 1 gitleaks SARIF (6.8 KiB) |
| marketplace `51117148588` (6 shards) | 13 | 419,969 B (410.1 KiB) | 6 fallback + 6 close + gitleaks |
| marketplace `51198380967` (9 shards) | 19 | 439,777 B (429.5 KiB) | 9 fallback + 9 close + gitleaks |
| marketplace `50888129073` (main, no two-service) | 1 | 6,804 B | gitleaks only |
| provider `51189030546` | 1 | 14,120 B (13.8 KiB) | gitleaks only |

- Upload step: 2 uploads per two-service shard (n=116 steps over 61 shards), P50 **1s**, max 3s, total 122s across all shard instances (~2s per shard; ~20s runner time per 10-shard run). Aggregate `actions/download-artifact` P50 0.5–1s. SEO/Playwright/widget upload steps are P50 ≤1s and usually skipped except on failure. **Artifact handling is negligible**; the 20-s-per-run upload cost and 0.44 MiB storage are not a bottleneck.

### 4.8 Flaky tests and failures (MEASURED)

**Rerun rate:** 2 of 57 completed success+failure runs (3.5%): marketplace main 1/19, marketplace PR 1/9, provider main 0/19, provider PR 0/10. Both reruns of marketplace went failure→success on the same SHA.

**A. Confirmed flaky — failed then passed on rerun, same SHA:**

| Test | Repo/side | Run (SHA) | Failed job / attempt 1 | Rerun / attempt 2 | Evidence |
|---|---|---|---|---|---|
| `medical travel › agency: onboarding, counterparty agreements, publication rules, private comparison and accepted quotation` | marketplace / main | `50650747386` (`cd571ca1`) | `api-integration (3)` failed 17:15:14Z; `expect(JSON.stringify(list)).not.toMatch(/internalCost\|supplierRef\|70000/)` | attempt 2 started 17:22:46Z, re-ran only `api-integration (3)` + `ci-required`; passed 17:49:46Z; wall **43.7m → 27.2m**, runner 110.0 → 109.5m | run logs / attempts API |
| `passport care (listings, booking, requests, trust, activation) › last-slot race: ten concurrent requests for one slot, exactly one wins, capacity never exceeds 1, the losers get alternates` | marketplace / PR | `51068325038` (`b409e0c2`) | `api-integration (4)` failed 13:46:26Z; `expect(received).toMatchObject(expected)` | attempt 2 started 15:52:42Z, `api-integration (4)` passed 16:04:54Z, gate 16:05:07Z; wall **24.1m → 12.4m**, runner 150.2 → 140.6m; PR took 2h42m36s from creation to final success | run logs / attempts API |

**B. Recurring intermittent failure, no rerun confirmation (likely flaky, concurrency-sensitive):**
- `workstream C: durable exceptions + authoritative revenue (private DB) › exception lifecycle › two concurrent first touches create exactly one live rec` — `api-integration (2)`, main runs `50724913219`, `50687575777`, `50660294669`, `50659590751` (4 of 19 main runs, distinct SHAs), assertion `Expected: true`. Same shard passed in other main runs incl. adjacent `50667772957`, `50680776198`, `50700334729`, `50704752971`. No rerun was attempted; classify as suspected flaky/high-contention.

**C. Single-occurrence, performance-sensitive assertions (not proven flaky):**
- `ADR-101 communications hub ingress › with gate evidence (test fixture) › rate budgets: over the per-product ingress budget is 429 RATE_LIMITED …` — `50660294669` `api-integration (4)` expected 429 got 202.
- `attribution decisions › p99 decision latency on seeded data (1 000 touches, 100 decisions) stays under 150 ms` — `51040923106` `api-integration (3)`.

**D. Provider `integration` failures (deterministic on branch; not flaky, no reruns):**
- `51150035799`: `provider OpenAPI document (committed) matches the service › the committed document lists the same operations as the live routes` (expected/actual mismatch).
- `51046456292`: `provider-directory.search answers through the signed port from the real catalogue service` (HTTP 500) and `launch gate on POST /bookings (fail closed) › switch OFF in this process but the marketplace handles are remote …` (expected 403, got 500).

**E. Stage-4 branch development failures (red runs on `agent/psvc-stage4-delete`; not classified flaky — resolved by green `51202745982`):**
- `51198380967` `two-service shard 9/9`: `revenue assurance › layers 3/8/15: one fee per case and agreement, snapshot immutable, two-person invoice, no overcollection, idempotent replay, rever…` — expected 200 got **404** → **the 22 Dec pay-route 404 regression**; Decision §1 makes it a permanent explicit regression test.
- `51059989062`: `two-service shard 4/6` growth patient credit refund destination (expected `SETTLED`); `api-integration (3)` two generated role-matrix/allow-list tests.
- `51052529560`, `51040923106`, `51029209210`: `two-service shard 2/6` `public site SSR for a live ZY › the specialty subset chosen in the wizard is read by the catalogue and by search…` (same test, 3 runs).
- `51029209210`: `two-service shard 4/6` expired `REFUND_CREDIT` lot expected 1; `shard 1/6` `identity relationships, credentials and claims › refuses to publish a package, assign or reassign when the provider side is not eligible` expected 409 got 201.
- `51028740953`: `api-integration` `service handles (R1/R3 ports) › every handle is bound by exactly one owning module (provide: SVC.<key>) and exported`; lint/typecheck failures; `two-service` shards 1–5/6 failed (suite/test failures and suite-failed-to-run); head `627d4425`.

**F. Failure counts (attempt-1 runs; latest-attempt failures in §1.1 differ only by the two reruns):**
- marketplace main: 7/19 failed at attempt 1 (12 success). Failing jobs: `api-integration (2)` ×4, `api-integration (4)` ×1, `api-integration (3)` ×1 (rerun run attempt 1), `secrets` ×2, `ci-required` ×7. `secrets` = gitleaks findings on `50700334729` and `50691680805` (redacted; synthetic/fixture strings).
- marketplace PR: 7/9 attempt-1 failures (2 success). `api-integration (4)` ×1, `(3)` ×2, `api` ×1, `lint + typecheck (api)` ×1, two-service shards × many, `ci-required` ×4, `two-service` aggregate ×6. Only **4 of 9** runs failed the required gate; 3 runs were red solely on non-required two-service.
- provider main: **19/19 failed** — `no-copies` 19/19, `typecheck` 1/19 (`51035490249`), `ci-required` 19/19. `integration` succeeded 19/19.
- provider PR: **10/10 failed** — `no-copies` 10/10, `integration` 2/10 (`51150035799`, `51046456292`), `ci-required` 10/10.
- `no-copies` reason: `duplicate-guard.mjs` reports tracked provider files byte-identical to marketplace files (long list ending exit 1) — deterministic duplication-guard failure, not test flakiness.

---

## 5. End-to-end PR merge-readiness time (MEASURED; gap-fill not in the log)

**Method.** Recent merged PRs (marketplace #451–#466, n=16; provider-services #35–#51 recent 16 merged, n=16), joined via `gh api actions/workflows/ci.yml/runs?head_sha=<PR final headRefOid>`; PR open→merge comes from PR records (includes review/iteration/review waits, not pure CI); "final green run wall" is the pure CI wall of the green run; "last green→merge" is the post-CI merge decision latency. Provider PRs' final head run is the `ci` PR run that failed; note some PRs merged before it finished.

| Metric (minutes unless h) | marketplace (n=16) | provider-services (n=16) |
|---|---|---|
| PR open → merge, P50 / P95 / max | **65.6m / 13.33h / 39.98h** | **28.1m / 1.92h / 3.18h** |
| PR open → last green final-head run end, P50 / P95 / max | 52.0m / 15.08h / 39.91h (n=15) | — (0 green runs) |
| **Final PR-head CI run wall**, P50 / P95 / max | **31.4m / 38.8m / 40.1m** (green runs, n=15; all final-head runs P50 30.9m) | **19.1m / 29.7m / 31.7m** (all failed, n=16) |
| Last green run end → merge, P50 / P95 / max | **1.6m / 66.5m / 112.9m** (n=15) | n/a |
| Last PR run end → merge, P50 / P95 / max | 1.5m / 63.2m / 112.9m | 0.08m / 75.3m / 174.9m |
| Final-head run green / red | **15 / 1** | **0 / 16** |
| Merged before final run finished | 1 (#453: merged 10.85m before its red run ended) | **5** (#39, #41, #43, #44, #46); remaining 11 merged after the failed run |

- **Marketplace:** typical merge-readiness ≈ PR open→green 52m P50, of which the final CI run is 31.4m; once green, merge is typically **1.6m** later (P95 66.5m for cases needing review after green). Example PR #465: opened 2026-12-21 08:16:46Z (draft, 39.98h life), final green run `51202745982` ended 00:11:15Z, merged 00:15:24Z (4.15m later). PR #466: 4.50h life, 35.1m run, merged 0.7m after success. Only #453 was merged with a red final-head run (`50667709706`, failure).
- **Provider-services:** CI never blocked a merge in the window. All 16 final-head PR runs ended **failure** (`no-copies` in all 16), `ci-required` failed in all 16, yet all 16 merged; 5 merged before the run even finished and 11 after it failed. PR lifetime P50 28.1m is shorter than the final PR run wall P50 19.1m + merge dispatch, so merges are not waiting for green. This is a **measured enforcement gap relative to Decision §7** (report only; nothing changed). 
- **Full-suite execution:** 100% of measured PR runs executed the full selected suite; no classifier/selective skip exists yet (Phase A). `legitimately skipped runs`: 0; `classified` n/a.

---

## 6. Measured bottlenecks (facts only; no change applied in Phase A)

1. **Marketplace main — `api-integration` shards dominate both wall and runner minutes** (75.0% of runner minutes; longest job 19/19; 27.0m P50, 90% share). The 4-shard plan is imbalanced (**max/min median 1.86**, range 1.17–3.04; P50 shard durations 20.8/23.0/24.8/24.7m). The 10-shard PR plan is still imbalanced in the single green 10-shard run: job max/min 2.78, jest-only 3.57 (shard 4 518.6s vs shard 1 145.2s). Rebalancing is the direct critical-path lever; the log's ESTIMATE "about 3 min off the critical path" is consistent with the observed 10.1m max vs 6.3m mean.
2. **Runner pickup wait drives the main wall tail** — 7 of 19 marketplace main runs waited 4.3–31.8m before their first job (P95 28.1m); this, not shard runtime, explains the four 59–72m runs whose dominant-shard share is 41–62% (three more 4.3–13.5m waits had 36.1–42.4m walls). Provider main's 33.1m max is the same (19.1m pickup wait on `51146299454`).
3. **Dispatch queue behind `static` adds minutes on PR** — marketplace PR api-integration job dispatch queue P95 179s, max 197s; the critical shard `(4)` in the green reference run was enqueued at 2.97m and started at 4.50m (92s queue), shard `(10)` waited 185s. Two-service/other jobs were not queued (5–20s). `static` (1.8–3.7m) is a serial prerequisite for both api-integration and Playwright/SEO.
4. **Provider `integration` is the wall** — 18.5m P50 main / 17.2m PR, 95% of wall, 16.1m/14.9m Jest step; all other jobs ≤7.1m (widget-e2e main max; P50 3.6–3.9m). Sharding `integration` is the only material latency lever on provider; its Jest is a single 80-suite job (~705 tests).
5. **Cache cohorts waste runner time** — provider vendor libs cache hit only 36.8% (main) / 40.0% (PR) because every lockfile change makes all six parallel jobs miss and rebuild: hit prepare median **35.5s** vs miss **153.5s** → ~118s × 6 jobs ≈ 11.8 runner-min per miss-run (12/19 main + 6/10 PR runs). Marketplace `platform-Linux` hit 71.6% main / 74.0% PR with the same all-first-wave miss pattern (hit 39s vs miss 118s). Provider `libs` cache key includes `prisma/schema.prisma` + `libs.lock.json`.
6. **`two-service` is the PR runner-minute consumer but usually not the critical path** — 46.9% of PR runner minutes (630.2m over 9 runs; 70.0m/run), 10 shards; on green runs it finishes 0.8–5.0m before the gate. Its 6→9→10 shard history shows per-shard times still vary 2.0–2.5× (jest-only 2.49× in the 10-shard green run; 2.66× in the 9-shard red run with shard 3 at 11.8m jest), so further concurrency without rebalancing adds runner minutes, not wall savings, until api-integration catches up. Two-service preparation miss costs 2.4–3.5m before shards can start (chain start at 3.6m vs 1.25m on hit).
7. **Reliability noise** — provider is red 29/29 runs on deterministic `no-copies` (duplicate-guard) yet 16/16 PRs merged; marketplace PR is red on non-required two-service in 3 of 9 runs with green gate. Any Decision §7 `ci-required` enforcement work starts from a gate that is currently bypassed on provider and partially blind on marketplace two-service.
8. **Not bottlenecks (measured):** artifacts (≤437.5 KiB/run; ~1s per upload), DB create/migrate steps (0–10s), provider startup (4s P50), Prisma generate (3–6s), `node-cache` (100% hit), checkout (1–3s).

---

## 7. Shard imbalance tables (MEASURED)

### 7.1 `api-integration`

| Config | Runs (n) | Shard job durations per run (min) | max/min median (range) | max/mean median (range) | Slowest shard counts |
|---|---|--:|--:|--:|---|
| main, 4 shards (all 19 main runs) | 19 | P50: (1) 20.8, (2) 23.0, (3) 24.8, (4) 24.7 | **1.86** (1.17–3.04) | 1.21 (1.05–1.55) | (2) ×6, (3) ×7, (4) ×4, (1) ×2 |
| PR, 4 shards (older runs) | 6 | e.g. `51117148588`: 12.2, 14.9, 11.0, 13.1 | 1.61 (1.35–2.66) | 1.20 (1.15–1.36) | (2) ×2, (4) ×3, (3) ×1 |
| PR, 10 shards | 2 completed (`51202745982` green; `51198380967` red only on two-service) | `51202745982`: 3.6, 8.3, 5.1, **10.1**, 6.3, 4.7, 6.2, 5.2, 6.3, 7.1<br>`51198380967`: 5.3, 3.6, 4.4, 5.8, 7.4, 5.8, 6.4, 7.4, 5.4, 5.7 | **2.40** (2.03–2.78) | 1.45 (1.30–1.61) | (4) ×1; (5)&(8) tie ×1 |

### 7.2 `two-service` (PR only; no two-service jobs on main in window)

| Config | Runs (n) | Shard job durations per run (min) | max/min median (range) | max/mean median (range) | Slowest shard counts |
|---|---|--:|--:|--:|---|
| 6 shards (older config) | 7 (incl red) | `51117148588` green: 1/6 9.8, 2/6 8.6, 3/6 9.1, 4/6 13.2, 5/6 7.5, 6/6 13.7<br>`51068325038` att1: 9.6, 14.8, 6.7, 9.9, 11.9, 8.4 | **1.81** (1.67–2.22) | 1.33 (1.19–1.53) | 6/6 ×2, 2/6 ×2, 1/6, 4/6, 5/6 ×1 |
| 9 shards | 1 (`51198380967`, red) | 6.3, 6.3, **13.2**, 9.0, 7.9, 7.6, 8.9, 6.0, 7.4 | 2.22 | 1.64 | 3/9 |
| 10 shards | 1 completed green (`51202745982`; `51201761897` cancelled at snapshot; `51207223669` queued → post-snapshot success excluded) | 6.4, 7.2, 4.4, 7.7, 5.4, 7.4, 7.9, 4.2, 6.0, **8.3** | **1.99** | 1.28 (log 1.27) | 10/10 |

Log-aligned figures for `51202745982`: wall 15.1m, 34 jobs, 154.3 runner-min, two-service shards max/mean 1.27, api-integration max/mean 1.60, critical path `api-integration (4)` 10.1m, peak concurrency 19 observed (log; account 20-job limit inference, not proven). All reproduced here; our exact shard durations in minutes are the rounded forms of the log's truncated values (same `startedAt`/`completedAt` evidence).

### 7.3 Per-job duration table for fixed jobs (attempt-1 runs; P50 / P95 / max, minutes)

**Marketplace main (n=19; 12 success / 7 failure at attempt 1):** `api-integration (3)` 24.80 / 28.30 / 29.25; `(4)` 24.65 / 40.48 / 41.60; `(2)` 22.98 / 36.81 / 41.15; `(1)` 20.80 / 28.58 / 36.50; `SEO audit + Lighthouse` 12.37 / 13.02 / 13.07; `api` 3.90 / 5.60 / 5.63; `deep links + widget` 3.45 / 3.99 / 4.02; `web, ops, widget, public site` 3.00 / 4.46 / 5.43; `workspaces` 2.18 / 3.61 / 4.20; `patient mobile` 1.90 / 2.08 / 2.18; `lint + typecheck (api)` 1.87 / 3.56 / 3.85; `security + edge-case specs` 1.08 / 2.84 / 2.87; `secrets` 0.20 / 0.28 / 0.30; `changed paths` 0.12 / 0.17 / 0.18; `abandon superseded CI` 0.07 / 0.10 / 0.12; `ci-required` 0.07 / 0.10 / 0.12.

**Marketplace PR (n=9; 2 success / 7 failure at attempt 1):** `api` 6.60 / 8.39 / 8.47; `security + edge-case specs` 6.00 / 9.12 / 10.22; `web, ops, widget, public site` 3.92 / 5.88 / 5.93; `workspaces` 3.43 / 4.73 / 4.90; `two-service-prepare` 3.00 / 3.46 / 3.48; `deep links + widget` 2.82 / 3.00 / 3.03; `lint + typecheck (api)` 2.67 / 3.61 / 3.68; `SEO audit + Lighthouse` 2.29 / 2.58 / 2.62; `patient mobile` 1.73 / 2.03 / 2.05; `secrets` 0.20 / 0.24 / 0.25; `changed paths` 0.18 / 0.30 / 0.33; `two-service` aggregate 0.08 / 0.12 / 0.13; `ci-required` 0.08 / 0.11 / 0.13; `abandon superseded CI` 0.05 / 0.10 / 0.12. Shard rows are in §7.1–7.2; other fixed PR jobs: `api-integration`(4-shard) P50 … etc in evidence JSON.

**Provider main (n=19; 0 success / 19 failure):** `integration` 18.50 / 20.17 / 21.57; `widget-e2e` 3.63 / 4.83 / 7.07; `build-and-boot-smoke` 2.95 / 3.82 / 3.87; `unit` 2.93 / 3.55 / 3.58; `typecheck` 2.32 / 3.39 / 3.60; `no-copies` 2.27 / 2.93 / 3.17; `changes` 0.25 / 0.28 / 0.30; `ci-required` 0.22 / 0.27 / 0.30; `gitleaks` 0.13 / 0.18 / 0.18; `tree-gate` 0.13 / 0.22 / 0.22.

**Provider PR (n=10; 0 success / 10 failure):** `integration` 17.22 / 22.87 / 25.05; `widget-e2e` 3.94 / 7.67 / 10.37; `build-and-boot-smoke` 3.03 / 3.83 / 3.93; `typecheck` 2.65 / 3.25 / 3.37; `no-copies` 2.56 / 3.31 / 3.58; `unit` 2.53 / 3.64 / 3.72; `changes` 0.24 / 0.35 / 0.42; `ci-required` 0.23 / 0.25 / 0.25; `gitleaks` 0.15 / 0.18 / 0.20; `tree-gate` 0.15 / 0.19 / 0.20.

---

## 8. The 22 Dec merge `ae689c65613c` and current CI state (MEASURED evidence gap)

- **Merge:** marketplace PR **#465** (`agent/psvc-stage4-delete`, "stage 4, delete the provider zone") merged `2026-12-23T00:15:24Z` as commit **`ae689c65613cd17df16231c094a931026fcb7b93`** (`mergedAt`; PR opened 2026-12-21 08:16:46Z, life 39.98h). The immediate pre-merge head was `bd7c8eaa` = green run **`51202745982`** (wall 15.1m; §3.1).
- **No main CI run exists for the merge (evidence gap).** `gh api repos/mshall/kiorly-marketplace/actions/runs?head_sha=ae689c65…` returns only `Deploy to kx-test` runs: `51206629668` failure 00:17:56Z, `51207107870` failure 00:20:40Z, `51209814949` skipped 00:36:04Z. The newest `ci.yml` main run is still **`50888129073`** (`78a453b4`, success, created 2026-12-21 20:08:21Z → 20:37:22Z). `CI_SPEED_LOG.md` attributes the missing push run to the CI skip token carried in the squash body from three branch commits. The worktree tree was tested on PR head `bd7c8eaa`, but **the full suite did not run on main** — Decision §6 explicitly requires full execution on main during separation stabilization. This is a gap in evidence, not a measured pass.
- **Workflow at `ae689c65` vs measured main config:** the `ci.yml` on main now declares `api-integration` matrix `[1..10]` and `two-service-shard` matrix `[1..10]`. All 19 sampled main runs (`50888129073` back) used **4 api-integration shards and zero two-service jobs**. The 10/10 main configuration has **no completed main CI run** at snapshot; its only completed runs are PR `51202745982` (10/10 green) and `51198380967`/`51028740953` (10 shards api; 9 / 6 two-service). Any main-branch prediction for the new workflow is unmeasured.
- **Post-snapshot:** the queued marketplace PR run `51207223669` (head `c711596b`, branch `aa724/rm-private-stack`) completed **success** at 00:36:01Z (after the snapshot; excluded from all statistics). Its existence means the literal top-10 PR window shifts if re-sampled later; the log's n=9 completed window (with `51028740953`) is the cross-referenced baseline.
- **Provider current state:** newest `ci.yml` runs remain red: main `51189030546` (`0c70268f`, failure 22:56:25Z, `no-copies` + `ci-required`) and PR `51183773071` (`5b6d25d4`, failure 22:40:29Z, `no-copies` + `ci-required`; PR #51 merged 22:41:14Z, 45s after the failed run ended). No provider workflow changes were observed in the window.

---

## 9. Evidence gaps, definitions and provenance

**Gaps (stated, not hidden):**
1. **Provider restart count/cost** is not instrumented in logs; only startup step measured (4s P50). Introduce a restart counter before claiming restart savings.
2. **Per-suite Jest times per run** are not emitted by the default reporter; per-suite figures are the checked-in planning values (measured on run `51198380967` / mean over CI shard logs), not per-run measurements. Per-shard values are per-run MEASURED.
3. **10-shard 10-run samples are tiny**: api-integration 10-shard n=2 completed; two-service 10-shard n=1 completed; P95 for n=1–2 equals max and is not a tail estimate. All 9 completed marketplace PR runs are one branch.
4. **Provider PRs merge with red CI**: 16/16 recent merged PRs had a failing final-head run; observed from PR/run records, not from branch-protection configuration (not read/changed here).
5. **Rerun runs' logs**: `51068325038` run-log bundle is attempt 2 only (no two-service job logs); its attempt-1 two-service/cache state is taken from attempt-1 job timestamps, and its cache events are excluded from PR cache denominators where absent. Cache hit rates exclude the cancelled run `51201761897` partial logs.
6. **Provider cache hit/miss is measured from logs** ("Cache hit for" / "Cache not found for input keys"); actions/cache's internal key digest is not exposed; cache-lock change is inferred from the cohort pattern (not from diffing lockfiles per run). 
7. **Queue P50/P95 is the log's job dispatch queue** (`job created_at→started_at`); the larger runner-pickup wait (`run created→first job started`) is reported separately in §4.1 and is included in wall.
8. **`ci-required` green ≠ run green** on marketplace PR because two-service is outside `ci-required.needs`; we report both the required-gate end and the run wall.

**Definitions:** see §2/§4 and the evidence JSON `definitions`. All minutes are wall-clock minutes unless "runner-min" is stated. P50/P95 use linear interpolation between order statistics; P50 = median. "Attempt-1" job tables use the first attempt's jobs for both rerun runs (so a recovered flake still shows its initial failure); log tables use the latest attempt. Raw `gh run view --json jobs` / REST job JSON were captured during the snapshot; the committed evidence JSON carries the derived per-run, per-job, per-shard, cache, step, flaky and PR-timeline data (all run IDs are GitHub Actions run URLs `https://github.com/mshall/<repo>/actions/runs/<id>`).

**Read-only:** this commit adds documentation and evidence only. No workflow, required check, branch protection, threshold, runner, environment or deploy configuration was modified. No CI file was edited. No merge, force-push or new worktree was created.

*Snapshot date label: 2026-12-23 (UTC); local Gulf time at sampling 04:25–04:37 GST. Prepared on branch `deepseek/ci-baseline-mp` in worktree `kiorly-clinic/deepseek-ci-baseline-mp` (base `7f0b6399`; `origin/main` `75a95d46` read for `CI_SPEED_LOG.md`), extending PR #429's baseline and the 2026-12-23 00:27Z `CI_SPEED_LOG.md` entry.*
