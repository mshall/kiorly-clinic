# Q-438 / V22.5-D7: TEST host measurement on the existing host (28 Dec 2026)

Status: **DRAFT, docs only, read-only measurement.** No upgrade, no purchase, no spend, no host configuration change (no swap, no container stop/start/restart, no prune, no deploy **by this measurement lane**). The G06 drill steps disclosed in section 3.6 (API stop/probe/start on TEST) are recorded separately in the FYI and drill evidence and are not part of this measurement lane. LIVE untouched. No secret, account id, instance id or host address is printed in this version (the private interface address observed by the probe was removed); no real data.
Labels: **MEASURED** (observed on 28 Dec 2026 by this row), **MEASURED-EARLIER** (another lane, date given), **CODE-READ**, **ESTIMATE**, **UNVERIFIED**, **NOT MEASURED** (reason given). No AH-C2 criterion is marked MET by this note.

## 1. Result in one table

| Question | Answer | Label |
|---|---|---|
| Host identity and shape | `kx-test-host-0`, `t4g.medium` (2 vCPU ARM, 3,824 MiB RAM visible to the OS, no swap), kernel `7.0.0-1018-aws`, up 31 d 14 h; 13 running containers, all healthy, `RestartCount=0`, `OOMKilled=false`; 1 exited sidecar (`kx-test-otp-guard-1`) | MEASURED 16:38–16:50Z + EC2 describe |
| Is the existing host CPU-bound? | **No.** Load 0.09–0.25 at snapshot; 87–99% idle in `vmstat`; PSI CPU `some` avg300 1.43%; sar 10-min idle 67.8–91.9%; iowait ≤ 8.7%; run queue peak 7 with ldavg-1 3.19 for one sample during a deploy | MEASURED (snapshot + sar history 10:50–14:50Z) |
| Is the host memory-bound? | **Yes, tight, but no crash today.** `MemAvailable` **470,964 kB (460 MiB)** at 16:38:57Z, 491–608 MiB across 24 sysstat samples 11:00–14:50Z (21/24 below the 600 MB V4 driver floor; all below the 1,024 MiB O2 pre-switch gate); no OOM kills and zero container restarts today; `clamd` alone is **979 MiB** of 3,824 MiB; Postgres cgroup hit its 640 MiB limit (`memory.events max=178`) | MEASURED 16:38–16:50Z + MEASURED history |
| Root disk headroom | **Below the deploy floor now.** `/` 48 GiB, 44 GiB used, **3.7 GiB free (93%)** at 16:38:38Z and 16:50:15Z, against an 8 GiB release preflight floor. Free disk was 8.68 GiB at 14:48Z right before the last deploy (11:02 after), so it fell ~5 GiB in under 2 h. The low-disk fallback pruned **29.81 GB reclaimable** images and took **~98 s** inside the 11:44Z deploy | MEASURED + CODE-READ (preflight) |
| Disk throughput | Sequential `dd` 256 MiB: write fdatasync **247–250 MB/s**; direct write **130 MB/s**; direct read **125–132 MB/s**; sar disk `%util` 1.0–4.5% idle, peak 19.8% during a deploy, `await` 0.6–1.9 ms | MEASURED |
| DB performance | Local Postgres 16.16 (container, 640 MiB cap). Warm read latency: point lookup 0.13–0.25 ms; largest count(*) scans 21.6–23.5 ms (platform `KvState` 84,487 rows/50 MB, `GrowthJobRun` 133,657 rows/32 MB); other app tables 0.2–3.8 ms; buffer hit 99.98–100%; 0 deadlocks; read-only pgbench: `SELECT 1` 7,099→8,493 tps (c1→c16), point lookup 3,546→3,783 tps (c1→c8), 50 MB seq-scan count saturates at ~190–199 tps with 4+ clients on the 2 vCPU | MEASURED 16:40–16:44Z |
| Container startup | Log time from container start to app "listening": dental-api 1.1 s, radiology-api 1.3 s, caddy 0.55 s, platform-jobs **5.8 s**, provider 6.1 s, passport 5.5 s, pharmacy-api 8.2 s, lab-api 8.5 s, platform-api **11.6–12.5 s** per boot (Prisma `migrate deploy` alone 3.8–4.5 s). Within the 14:48Z release platform-api booted twice: create → final listening **53.1 s** because the G06 drill's SSM `docker stop`/`docker start` (disclosed by FYI 20261228T1655Z) restarted it mid-release | MEASURED from Docker logs/health + SSM agent log + FYI disclosure |
| Deployment duration (GitHub side) | 7 `Deploy to kx-test` runs on 28 Dec: wall **678–1238 s** (11.3–20.6 min; median 916 s on the 5 successes). Job queue waits: build-push 4–191 s, release 7–160 s. `build-push` job 416–731 s; `release` job 199–294 s; host-side apply (SSM sent → applied) **145.8–156.4 s** in all 7 runs, failures included; both failures were drill-induced smoke 502s (section 3.6) | MEASURED (GitHub API + run logs) |
| Push → TEST deployed | Marketplace `ci` on `main` **1,025–3,091 s** (17.1–51.5 min) then deploy **678–1,238 s**: total **1,706–3,819 s (28.4–63.7 min)**, median 46.5 min over the 5 successes. CI is 60–81% of the lead time | MEASURED (GitHub API) |
| Test duration (Clinic CI) | 7 successful `CI test` runs 14:26–16:13Z: wall **530–844 s** (median 553 s). 8 parallel test jobs; typical longest job 417–472 s (static or one integration shard). Each job spends **53–64 s** on DB init (`Start Postgres` 19–27 s + `ci-test-db` 34–37 s; action = build field-visit, Prisma generate, migrate deploy, seed) = 12–18% of the job. Queue wait normally 1–3 s; one run waited 26–312 s per job. CI runs on GitHub-hosted runners, not on the TEST host | MEASURED (GitHub API jobs/steps) |
| Network | Gateway RTT 0.099 ms; 1.1.1.1 1.1 ms; Docker bridge to Postgres 0.08 ms; TLS+TTFB: ECR ~37–57 ms, S3 ~37–38 ms, `api.test` ~51–101 ms, apex `test` 47–245 ms; 0% loss on reachable probes (ECR ICMP blocked, normal) | MEASURED 16:44Z |
| Is any of this a material critical-path bottleneck? | **Three items on the existing host / release path: (1) memory headroom below every gate — blocks adding the dormant `platform-marketplace` 640 MiB-capped container without removing another consumer; (2) root-disk churn from one fresh 5.42 GiB platform image per eligible main push, causing ~98 s prune waits and keeping root below the 8 GiB floor; (3) a drill-scheduling overlap: the disclosed G06 drill stopped `kx-test-platform-api-1` inside the release/smoke window in 2 of 7 releases (both smoke runs then failed with 502; drill-induced, not a host or build defect).** None of the 7 deploy durations or the CI test durations was limited by host CPU, disk throughput, DB throughput or network | See section 4 |

## 2. How it was measured

- On-host probes: SSM Run Command (`AWS-RunShellScript`, read-only script on stdin through the existing workstation AWS identity, region `eu-central-1`; the identity resolves only the TEST host + NAT instance). No new credential, no IAM change, no host-role session. Each call returned compact counts/timings, not logs.
- Timestamps are UTC. Main snapshot **16:38:38–16:44:52Z** on 28 Dec 2026; sysstat history from `/var/log/sysstat/sa28` covers 10:50–14:50Z at 10-minute sampling; Docker daemon journal, Docker logs/health logs and `/var/log/amazon/ssm/amazon-ssm-agent.log` carry the deploy-window history; `/usr/local/lib/kx/kx-deploy.sh` and GitHub run logs/API carry the deploy sequence; pinned workspace scripts at the ref used by the Marketplace workflow (`kx-test-release.yml`, `gha-kx-test-release.sh`, `deploy.sh`) carry CODE-READ statements about the pipeline.
- Ephemeral probes, all cleaned in the same session: `dd` files (256 MiB, `/tmp` and `/srv/kx`, removed), two `pgbench` custom read-only scripts and three SQL scripts inside the Postgres container `/tmp` (removed), host `/tmp/q438_*.sql` (removed). No table/row was written; pgbench/SQL were SELECT-only (they do increment `xact_commit`/buffer-hit counters and set hint bits: platform `xact_commit` went 8,195,301 → 8,232,444 during the probes).
- NOT run: no upgrade, no resize, no swap, no restart/stop/start, no prune, no deploy, no workflow_dispatch. `view=host` of the provider-split tool was not used; the coordinator/lead allowed SSM read-only for this row.

## 3. Measured tables

### 3.1 CPU and contention (MEASURED unless noted)

| Metric | Value | Note |
|---|---|---|
| vCPU / model | 2 vCPU ARM (t4g.medium), kernel 7.0.0-1018-aws | `nproc` = 2 |
| Load avg (snapshot 16:38:38Z) | 0.09 / 0.20 / 0.25 | 1-min/5-min/15-min |
| Load after probes (16:50:15Z) | 0.30 / 0.62 / 0.53 | back to baseline |
| `vmstat 1s` x6 (16:38:57Z) | us 1–8, sy 1–5, id 87–99, wa 0, st 0–2 | 0 runnable mostly |
| PSI cpu (16:38:57Z) | some avg10 1.59%, avg60 1.47%, avg300 1.43%; full 0.00% | PSI io some avg300 0.12%, full avg300 0.10%; PSI memory some 0.00% |
| PSI memory, cumulative | full total 900,014,351 µs ≈ 15 min over 31.6 days uptime | not a sustained pressure today |
| sar 10-min CPU, 11:00–14:50Z | idle 67.77–91.92%, user 5.46–14.81%, system 2.24–9.60%, iowait 0.06–8.74%, steal 0.19–0.50% | busiest sample 11:50:05Z (iowait 8.74%); deploy sample 14:50:04Z idle 78.79%, iowait 3.50% |
| sar run queue, 11:00–14:50Z | runq-sz 0–10; ldavg-1 peak 3.19 (14:50:04Z), 2.48 (11:00:09Z); blocked 0 | short deploy-time run queues on 2 vCPU |
| Microbench (idle host) | openssl sha256 (16 KiB blocks) 1,541,006 kB/s ≈ 1.54 GB/s single thread; `sha256sum` 256 MiB wall 0.32 s (user 0.17, sys 0.08); `gzip -1` 64 MiB wall 0.53 s | no throttling evidence; t4g CPU-credit mode NOT MEASURED |
| Heavy-DB saturation | pgbench `SELECT count(*) FROM "KvState"`: c1 95.8 tps (10.4 ms), c4 198.8 tps (20.1 ms), c8 189.6 tps (42.2 ms) | read-only, 5 s each, platform DB; wall-clock throughput plateaus at ~4 clients = 2 vCPU |

### 3.2 Memory and per-container accounting (MEASURED 16:38:57–16:39:25Z)

| Metric | Value |
|---|---|
| MemTotal / MemFree / MemAvailable / SwapTotal | 3,915,784 kB (3,824 MiB) / 79–153 MiB / **470,964 kB (460 MiB)** / 0 |
| Buffers / Cached / SReclaimable / Shmem | 46,816 kB / 708,164 kB / 122,860 kB / 289,088 kB |
| Dirty / Writeback | 196 kB / 0 kB |
| CommitLimit / Committed_AS | 1,957,892 kB / 6,741,788 kB (overcommit is `heuristic`; no swap) |
| `MemAvailable` 24 sysstat samples 11:00–14:50Z | **491–608 MiB** (503,172–622,644 kB); 21 of 24 below 600,000 kB; 24/24 below 1,024 MiB |
| `MemAvailable` later snapshots | 510 MiB (16:47Z `free -m`), 504 MiB (16:50:15Z, 516,288 kB) |
| Top RSS host processes (16:38:57Z) | clamd 994,384 kB RSS (25.3% of RAM); node/main-marketplace.js 291,728 and 280,984 kB; node dist/main.js 252,640 kB; node dist/main.js 208,340 kB; node dist/main.js 184,668 kB; postgres checkpointer 152,188 kB |
| Docker stats (16:39:10Z, `used / limit`) | clamd 977.5 MiB / 1.25 GiB; postgres 339.1 / 640 MiB; provider 240.2 / 384 MiB; platform-jobs 255.2 / 640 MiB; platform-api 243.8 / 640 MiB; pharmacy 196.8 / 384 MiB; lab 175.1 / 384 MiB; passport 125.5 / 384 MiB; radiology-api 82.6 / 320 MiB; dental-api 78.19 / 256 MiB; caddy 25.24 / 128 MiB; dental-web 3.42 / 48 MiB; radiology-web 3.30 / 48 MiB |
| cgroup `memory.current` sum (16:39:25Z) | ≈ 2,870 MiB of 3,824 MiB across 13 containers (clamd 979 MiB = 34%) |
| cgroup `memory.peak` vs `memory.max` | postgres **640 MiB = max 640 MiB**; clamd 1,156 / 1,280 MiB; provider 333/384; lab 306/384; pharmacy 280/384; platform-api 314/640; platform-jobs 299/640; passport 239/384; dental-api 140/256 |
| `memory.events` | postgres `max=178`, `oom=0`, `oom_kill=0`, `sock_throttled=479`; provider `sock_throttled=92`; others 0–12; **oom_kill=0 on all 13** |
| Docker / kernel OOM today | `docker events` (oom/die/kill, 72 h window read) returned no events; `dmesg`/`kern.log`/`syslog` no OOM-kill lines; `RestartCount=0`, `OOMKilled=false` on all containers |

### 3.3 Disk and throughput (MEASURED 16:38:38–16:39:50Z, plus history)

| Metric | Value |
|---|---|
| `/` (`/dev/root`, also Docker root) | 48 GiB, 44 GiB used, **3.7 GiB free (93%)**; inodes 27% used |
| `/srv/kx` (nvme1n1 20 GiB, data volume) | 629 MiB used, 18 GiB free (4%); inodes 2% used |
| dd 256 MiB `/tmp` (root) | write fdatasync 268,435,456 B / 1.089 s = **247 MB/s**; write `oflag=direct` / 2.069 s = **130 MB/s**; read `iflag=direct` 256 MiB / 2.148 s = **125 MB/s** |
| dd 256 MiB `/srv/kx` (data) | write fdatasync / 1.074 s = **250 MB/s**; read direct / 2.036 s = **132 MB/s** |
| sar disk 10-min, 11:00–14:50Z | idle `%util` 1.0–4.5%; deploy-window peak **19.80%** (11:50:05Z, 465 tps, 6.0 MB/s read, 10.3 MB/s write, `await` 1.29 ms, `aqu-sz` 0.60); never near saturation |
| Docker images (16:39:10Z) | 20 images, **42.68 GB** total, **29.81 GB (69%) reclaimable**; 12 active; containers 94.94 MB; volumes 175.6 MB; build cache 0 B |
| Kernel image of the stack | `kx-test/platform` **5.42 GiB (5.81 GB)** each — 6 tags on disk, created 11:14:12, 11:35:22, 12:08:25, 12:42:47, 13:14:32, 14:42:58Z = **32.5 GiB** for one product; plus `platform:c1063c65-provider-migrate` 2.74 GiB (12:40:26Z); other products 0.1–2.0 GiB |
| Free disk around deploys (deploy logs) | 10:50Z 18.16 GiB → 11:20Z 13.09 → 11:44Z preflight prune (~98 s) → **31.38** → 12:15Z 26.31 → 12:50Z 18.86 → 13:22Z 13.79 → 14:48Z **8.68** → 16:38Z **3.7 GiB** |
| Deploy retention behaviour | `kx-deploy.sh` runs `docker image prune -f --filter "until=168h"` (dangling, older than 7 days only) → keeps today's tagged images; only the low-disk preflight path (`MIN_FREE_GIB=8`, CODE-READ in pinned `gha-kx-test-release.sh`) falls back to `docker image prune -af` and takes the ~98 s hit |

### 3.4 Postgres (MEASURED 16:40:28–16:44:20Z)

| Metric | Value |
|---|---|
| Version / start | PostgreSQL 16.16 (aarch64-musl), started 2026-12-25 13:42:21Z, `postgres:16-alpine`, mem_limit 640 MiB |
| Settings | shared_buffers 327,688 kB (320 MiB); max_connections 120; work_mem 4 MiB; maintenance_work_mem 64 MiB; effective_cache_size 5,242,888 kB (5 GiB, larger than host RAM: planner hint only); fsync on; synchronous_commit on; wal_level replica; max_wal_size 1 GB; checkpoint_timeout 300 s; random_page_cost 4; autovacuum on |
| Databases | platform 132 MB, lab 36 MB, kiorly_provider 35 MB, split_marketplace 22 MB, pharmacy 21 MB, split_platform 17 MB, passport 15 MB, split_provider 13 MB, radiology 13 MB, dental 11 MB |
| Connections / activity | 32 idle + 1 active client backends (our query); no long-running or waiting query; no contended locks |
| Cumulative stats (platform DB) | 8,195,301 xact_commit, 11,265 rollback, blks_read 25,244, blks_hit 741,662,876 (**100.00%**), temp_files 36 / temp_bytes 878,583,808 (~838 MiB since 27 Nov), deadlocks 0, 15 backends |
| Other DBs | passport 5,542,132 commits / 99.98% hit; pharmacy 1,818,405 / 99.99%; lab 1,579,660 / 99.98%; radiology 574,479 / 100.00%; kiorly_provider 512,066 / 99.99% (temp 12 files, 82 MB); dental 112,059 / 99.98% |
| WAL since 2026-11-27 | wal_records 7,507,908; wal_bytes 3,537,409,347; wal_buffers_full 3,207; wal_write 1,076,611; wal_sync 1,067,778 |
| Checkpoints since 2026-11-27 | 9,054 timed / 41 requested; buffers_checkpoint 504,206; buffers_backend 139,720; buffers_alloc 214,076 |
| Warm single-query timing (EXPLAIN ANALYZE, 3 runs) | platform `count(*) KvState` 21.6/21.8/23.3 ms (seq scan 84,487 rows, 5,125 pages); platform `count(*) GrowthJobRun` 23.2/23.2/23.5 ms (133,657 rows); passport `count(*) audit_events` 1.11–1.14 ms; passport `count(*) oidc_payloads` 0.20–0.26 ms (index-only); lab `AuditLog` 3.37–3.69 ms; lab `QcRun` 2.79–4.57 ms; pharmacy `StockLot` 0.22–0.28 ms; provider `VerticalBooking` 3.75–3.79 ms |
| Point lookups | platform `KvState` by PK 0.134/0.138/0.183 ms (4 shared buffers); passport `oidc_payloads` by id 0.220–0.251 ms |
| pgbench read-only (platform DB, 5 s each) | `SELECT 1`: c1 7,099 tps (0.141 ms), c8 7,255 tps (1.103 ms), c16 8,493 tps (1.884 ms). `SELECT count(*) FROM "KvState"`: c1 95.8 tps (10.4 ms), c4 198.8 tps (20.1 ms), c8 189.6 tps (42.2 ms). `count(*) GrowthJobRun` c4 171.7 tps (23.3 ms). Point lookup `KvState` by key: c1 3,546 tps (0.282 ms), c8 3,783 tps (2.115 ms) |
| Heaviest churn/scan patterns (application-side, not host limits) | platform `KvState`: 77,907 seq scans + 142,566 idx scans on 84,476 live rows; 123,087 updates; `GrowthJobRun`: 133,391 idx scans / 133,651 inserts / 133,650 updates, 4,152 dead rows; passport `audit_events` 6,653,726 idx scans on 4,519 rows; passport `oidc_payloads` 31,891 idx; lab `OutboxEvent` 272,277 idx on 102 rows; pharmacy `StockLot` 197,923 seq scans on 580 rows; provider `Provider` 14,450 seq scans on 15 rows |

### 3.5 Container startup (MEASURED from Docker `StartedAt` and container log timestamps)

| Container | Start → app listening | Notes |
|---|---|---|
| kx-test-platform-api-1 (boot 1, 14:50Z release) | 14:50:05.98 first boot log → **14:50:18.46 listening = 12.48 s** | created 14:50:03.95; `prisma migrate deploy` 14:50:05.98→14:50:10.51 (**4.53 s**, 236 migrations found, none pending); Nest start 14:50:16.85→successfully started 14:50:18.45 |
| kx-test-platform-api-1 (boot 2, same release) | started 14:50:45.07 → boot 14:50:45.39 → migrate applied 14:50:49.20 (3.82 s) → **listening 14:50:57.01 = 11.94 s** from start | container was stopped 14:50:30.83 by the G06 drill's SSM `docker stop` (disclosed; stop command started 14:50:30.74) and restarted 14:50:45.07 (start command 14:50:44.99); `RestartCount=0`, exit code 0 |
| kx-test-platform-api-1 create → final listening | 14:50:03.95 → 14:50:57.01 = **53.06 s** | includes 14.3 s stopped gap and two boots |
| kx-test-platform-jobs | started 14:50:21.94 → boot 14:50:22.16 → **listening 14:50:27.77 = 5.83 s** | no Prisma migrate step in jobs |
| kx-test-pharmacy-api-1 | started 11:36:36.78 → **listening 11:36:45.00 = 8.22 s** | migrate deploy 3.32 s (91 migrations, none pending) |
| kx-test-platform-provider-1 | started 13:35:03.47 → **listening 13:35:09.52 = 6.05 s** | |
| kx-test-lab-api-1 | started 11:57:41.03 → **listening 11:57:49.48 = 8.45 s** | migrate deploy 3.29 s (82 migrations, none pending) |
| kx-test-passport-1 | started 11:50:17.17 → migrations up to date 11:50:19.67 (2.29 s) → **health line 11:50:22.70 = 5.53 s** | health-line, not a listen-line |
| kx-test-radiology-api-1 | started 14:36:48.79 → **listening 14:36:50.09 = 1.29 s** | |
| kx-test-dental-api-1 | started 10:02:24.87 → **listening 10:02:25.96 = 1.10 s** | |
| kx-test-radiology-web-1 / caddy | web ready-for-start-up 0.31 s; caddy started 14:50:34.66 → **serving initial configuration 14:50:35.21 = 0.55 s** | caddy logged one DNS error at 14:50:40.57 for `platform-api` while api was stopped (14:50:30.83–14:50:57.01) |
| Docker health green | platform-api health probes ~30 s interval (log 16:42:21, 16:42:51, 16:43:21…); jobs ~30 s; caddy ~15 s; postgres ~10 s | "healthy" lags first listen by up to one probe interval; the deploy script's `--wait` ends when health is green |

### 3.6 Deployment duration: all 7 `Deploy to kx-test` runs on 28 Dec 2026 (MEASURED)

All are `workflow_run` triggered by a successful Marketplace `ci` on `main` (Marketplace workflow, `ubuntu-24.04-arm` build runner + `ubuntu-latest` release runner). Times UTC; `wait` = job `started_at − created_at`; wall = run `created_at → updated_at`.

| Run | Platform tag | Result | Run wall | Marketplace `ci` (push → ci end) | build-push wait / job | release wait / job | Host apply: SSM sent → applied | push→deploy total | Free disk at preflight |
|---|---|---|---|---|---|---|---|---|---|
| 52279414276 | 6bcee5ea | success | 837 s (14.0 min) | 1,486 s (24.8 min) | 114 / 416 s | 18 / 288 s | 11:01:32.60→11:04:04.47 = **151.9 s** | 2,325 s (38.8 min) | 18.16 GiB |
| 52282724912 | 893a2a97 | **failure** (smoke 502, drill-induced) | 734 s (12.2 min) | 1,292 s (21.5 min) | 4 / 456 s | 74 / 199 s | 11:20:48.20→11:23:23.03 = **154.8 s** | 2,028 s (33.8 min) | 13.09 GiB |
| 52285454285 | b752ae4d | success | 1,238 s (20.6 min) | 2,193 s (36.6 min) | 191 / 604 s | 147 / 294 s | 11:45:51.44→11:48:27.83 = **156.4 s** | 3,433 s (57.2 min) | preflight prune ~98 s → 31.38 GiB |
| 52290868137 | 1a408582 | success | 916 s (15.3 min) | 2,901 s (48.4 min) | 99 / 524 s | 83 / 208 s | 12:15:19.22→12:17:53.10 = **153.9 s** | 3,819 s (63.7 min) | 26.31 GiB |
| 52296290372 | 9b1cafb5 | **failure** (smoke 502, drill-induced) | 1,054 s (17.6 min) | 3,091 s (51.5 min) | 11 / 731 s | 98 / 213 s | 12:50:42.44→12:53:16.95 = **154.5 s** | 4,147 s (69.1 min) | 18.86 GiB |
| 52301894299 | b2eafeb4 | success | 931 s (15.5 min) | 1,858 s (31.0 min) | 5 / 562 s | 160 / 203 s | 13:23:08.21→13:25:34.06 = **145.8 s** | 2,791 s (46.5 min) | 13.79 GiB |
| 52317457540 | 2e53141d | success | 678 s (11.3 min) | 1,025 s (17.1 min) | 5 / 450 s | 7 / 215 s | 14:48:25.10→14:50:59.95 = **154.9 s** | 1,706 s (28.4 min) | 8.68 GiB |

- Successful runs only: wall 678–1,238 s (median 916 s = 15.3 min); push→deploy 1,706–3,819 s (median **2,791 s = 46.5 min**); host apply 145.8–156.4 s on all 7 runs (success and failure alike). "Host apply" is GitHub-log granularity (deploy.sh polls every 10 s); the SSM agent log for the 14:48Z release shows worker start 14:48:25.27 → worker complete 14:50:51.61 = **146.3 s**.
- Inside the 14:48Z release job (52317457540): job start 14:47:59 → deploy lock 14:48:08→14:48:11 (first GitHub log 14:48:08) → disk preflight 14:48:12.77→14:48:17.76 (5.0 s) → release 14:48:19.61 → SSM sent 14:48:25.10 → **image pulls to 14:49:58.30** (first "image pulled" events 14:48:42.99–14:48:49.08, last at 14:49:58.30; ~92 s from SSM start) → old platform-api stopped 14:50:04.19, old platform-jobs stopped 14:50:05.27 → new platform-jobs started 14:50:21.94 → platform-api stopped by the G06 drill's SSM `docker stop` (disclosed) 14:50:30.77, caddy force-recreate: stop 14:50:33.78, new caddy started 14:50:34.66 → platform-api restarted 14:50:45.07, listening 14:50:57.01 → SSM worker complete 14:50:51.61 → deploy applied 14:50:59.95 → smoke ok 14:51:00.44 → clamd smoke 14:51:06.81 → released lock 14:51:09.02 → smoke suite 14:51:09→14:51:32 (23 s; 22 rows, 18 pass, 2 unverified, 0 fail).
- Build-push step detail (14:48Z run, job 450 s): "Build and push platform API (arm64)" 176 s; "Build patient web + ops and sync CDNs" 189 s; setup/checkout/login/buildx/post ~85 s. Workflow has no `cache-from`/`cache-to` on the BuildKit step (CODE-READ). NOTE: build steps run on GitHub-hosted ARM runners, not on the TEST host.
- Concurrency: Marketplace `deploy-kx-test` workflow has `concurrency: deploy-kx-test-platform, cancel-in-progress: false`; the reusable release workflow has `group: kx-test-release, cancel-in-progress: false` and an S3 create-only lock (`locks/gha-deploy.lock`) in `gha-kx-test-release.sh`. Observed lock acquisition took ~3 s once inside the release job; no lock wait was observed in the 7 runs on the release side (the "release wait" column is runner-job queue time before the job starts). Failure to lock would wait 20 s per attempt (CODE-READ).
- Failure detail (2 of 7, both after host apply succeeded and single-URL health was 200; **both drill-induced**, not build or host defects):
  - 52282724912: deploy applied 11:23:23.03, `smoke ok` 11:23:23.33, released lock 11:23:31.96, smoke suite 11:23:39: `admin`, `api`, `book` health/ready 502 and `flags effective` 502; other 18 rows pass, 2 unverified. Docker journal: container stopped **11:23:27.61**; SSM agent log: `docker stop kx-test-platform-api-1 && echo STOPPED` started 11:23:26.89, then `docker start … && echo STARTED` 11:23:42.31. Host-side apply had already finished 11:23:11.45. **Disclosure (FYI 20261228T1655Z, deepseek): this stop→probe→start pair is a G06 business drill step on the existing TEST platform API container, not a release-script step.**
  - 52296290372: deploy applied 12:53:16.95, `smoke ok` 12:53:17.40, released lock 12:53:30.94, smoke suite 12:53:41: `book` health/ready 502 and `flags effective` 502; 18 pass, 2 unverified. Docker journal: container stopped **12:53:37.11**; SSM agent log: `docker stop kx-test-platform-api-1 && echo STOPPED` started 12:53:37.07, `docker start …` 12:53:51.47. Host-side apply had finished 12:53:09.63. **Same G06 drill step, by the same disclosure.**
  - Today's SSM agent log shows 7 stop→start pairs of `kx-test-platform-api-1` (UTC): 11:05:30→11:05:44, 11:23:27→11:23:42, 11:50:31→11:50:46, 12:17:34→12:17:50, 12:53:37→12:53:51, 13:26:27→13:26:41, 14:50:30→14:50:44. **The disclosure (FYI 20261228T1655Z) identifies 5 of the 7 as the author's own G06 business drill steps (SSM `docker stop` → probe → `docker start`), recorded as PARTIAL/REAL_TEST evidence in workspace `_docs/separation-drills/evidence/G06-business-*.json`: 11:23, 11:50, 12:17, 12:53, 14:50Z. The 11:05 and 13:26 pairs are NOT covered by the disclosure and remain UNVERIFIED.** Labels for the 5 disclosed pairs: MEASURED-by-disclosure (FYI 20261228T1655Z) + timestamp-correlated with the SSM agent log and Docker journal (MEASURED). **The drill stopped the API for about 14 s per pair on TEST** (e.g. stop 14:50:30.74 → start 14:50:44.99; unavailable 14:50:30.83 → listening 14:50:57.01). The 14:48Z release passed because its drill restart finished at 14:50:57.01, before deploy applied (14:50:59.95) and smoke (14:51:00.44). In the two failures the drill stop landed after the "applied" signal and the smoke observed 502s while the API was stopped — **drill-induced smoke failures, not a build defect**. Process fix disclosed: before a G06 drill verify no deploy workflow is in progress AND wait for readiness/smoke to be quiet (not only container image match); do not run the drill while a deploy is in progress. Caddy logs of those runs are gone (container recreated since), so per-request attribution is not available; the time correlation plus the disclosure are the evidence.

### 3.7 Test duration and CI queue (MEASURED from GitHub API; runners are GitHub-hosted, not the TEST host)

| Clinic `CI test` run (28 Dec) | Wall | Longest job | Job queue waits (all jobs) | Notes |
|---|---|---|---|---|
| 52334209086 (16:13Z) | 657 s | static 472 s | shards 1–3 s; aggregate 14 s; `ci-required` **99 s** | step detail below |
| 52327309183 (15:34Z) | 550 s | integration 1/4 441 s; e2e 440 s | 2 s typical; ci-required 6 s | |
| 52323286210 (15:12Z) | 530 s | integration 4/4 450 s | 2–3 s; ci-required 6 s | |
| 52321567702 (15:03Z) | 537 s | integration 4/4 451 s | 1–3 s; ci-required 6 s | |
| 52320180193 (14:55Z) | 582 s | integration 4/4 436 s | 1–2 s; ci-required 7 s | |
| 52317465543 (14:40Z) | 553 s | integration 1/4 471 s | 2–3 s; ci-required 7 s | |
| 52314933400 (14:26Z) | 844 s | static 434 s (ran after 129 s wait) | **26–312 s per job** (static 129, money 150, integration 1/4 312, 3/4 310, 4/4 264); ci-required 6 s | GitHub runner queue spike |
| 52315734948 (14:30Z) | 182 s | `changes` job failed after 129 s wait | — | not a test failure; excluded from stats |

Wall range 530–844 s, median 553 s (9.2 min) across 7 successful runs. Fan-out per run: `changes` + 8 parallel test jobs (static, e2e, money coverage, integration 1/4–4/4) + aggregate + `ci-required`.

Step detail for the longest job (static, 472 s of 52334209086): Set up 1 s; checkout 5; **Start Postgres 20**; Setup Node deps 9; guards 22 total (OpenAI-key block 1, pg_dump 1, Passport gate 1, shard partition 20); **ci-test-db 37**; Typecheck 129; UI-kit 0; unit web 18; unit api 150; field-visit 1; repo tooling tests 71; infra unit 6; post steps ~2. Integration shard 4/4 (410 s job): Set up 1; checkout 5; **Start Postgres 27**; Node deps 12; **ci-test-db 36**; integration tests 324 s. E2E job (278 s): Start Postgres 19; Node 10; ci-test-db 37; Build API+web 121; Playwright cache/install 21; E2E flows 60. So per-job DB init (Start Postgres + ci-test-db = build field-visit, prisma generate, migrate deploy, seed a private DB per job) is 53–63 s = **12–18% of the critical job**; all 8 jobs pay it in parallel, so its wall-clock share is once (~60 s), not 8×.

Marketplace `ci` on `main` (push) — the gate before any deploy: 7 successful runs in 28 Dec: 1,486; 1,292; 2,193; 2,901; 3,091; 1,858; 1,025 s (17–51.5 min); plus one failure 947 s (16:18Z; skipped the deploy). Job fan-out is about 30 jobs; queue delay is material there: run 52314412334 (1,025 s) avg queue 112 s, max 273 s over 30 jobs; run 52288010906 (3,091 s) avg queue 358 s, max 578 s over 29 jobs (api-integration jobs waited 532–578 s before starting, then ran 168–275 s). That CI queue delay is on GitHub-hosted capacity and sits before the deploy (`workflow_run` fires only when the whole `ci` run finishes).

### 3.8 Network (MEASURED 16:44:29–16:44:44Z)

| Probe | Result |
|---|---|
| Interface / route | private interface up; docker bridge up; gateway 0.099 ms RTT (0% loss) |
| Public RTT | 1.1.1.1 1.065–1.199 ms RTT (0% loss); ECR endpoint ICMP blocked (no reply; curl works) |
| Curl timings (3 runs each) | ECR `…/v2/`: TCP 2.8–4.2 ms, TLS 37–56 ms, TTFB 38–57 ms (401, expected); S3: TCP 2.3–3.7 ms, TLS 35–36 ms, TTFB 37–38 ms (307); `api.test.kiorly.com/api/v1/health/ready`: TLS 35–48 ms, TTFB 51–101 ms (200); `test.kiorly.com`: TTFB 47–245 ms (200) |
| Docker internal | RTT to Postgres container 0.060–0.138 ms avg 0.080 ms, 0% loss |
| Interface errors/drops | NOT MEASURED (no error counters read); no packet loss on the 4 reachable ping probes (gateway, 1.1.1.1, Postgres bridge; ECR ICMP blocked) |

## 4. Separation of causes: host limits vs the rest

| Factor | Verdict for today | Measured evidence | Label |
|---|---|---|---|
| **Host memory headroom** | **Material host limit.** Below every documented gate for adding a container | MemAvailable 460–520 MiB (snapshots) / 491–608 MiB (24 samples 11:00–14:50Z), 21/24 below 600 MB floor and 24/24 below 1,024 MiB; no swap; clamd 979 MiB current (peak 1,156 MiB, limit 1,280 MiB) = 34% of cgroup total; Postgres cgroup at its 640 MiB limit (peak = max, `max=178`, 0 oom_kill); zero OOM kills and zero restarts today | MEASURED + ESTIMATE for the new container's need (250–500 MiB, R7/Q-012) |
| **Host CPU** | Not a bottleneck. Brief deploy-time run queues only | Load 0.09–0.25 idle; 67.8–91.9% idle in 10-min history; deploy sample 14:50:04Z idle 78.8%, iowait 3.5%, ldavg-1 3.19, runq-sz 7; PSI cpu avg300 1.43%; steal 0.19–0.50% | MEASURED |
| **Host disk throughput / IOPS** | Not a bottleneck | 125–130 MB/s direct read, 247–250 MB/s fdatasync write; `%util` ≤ 19.8% even in the busiest deploy sample; `await` ≤ 1.9 ms | MEASURED |
| **Network** | Not a bottleneck | RTTs/TLS/TTFB above; no loss | MEASURED |
| **DB performance / DB memory** | Adequate; one constraint (container at 640 MiB cap, 178 max-events) but 0 OOM kills, 0 deadlocks, 99.98–100% buffer hits, ms-level reads; heavy scan throughput plateaus at ~190–199 tps because of the 2 vCPU, not because of the DB configuration | Section 3.4 | MEASURED |
| **DB init overhead — container boot** | Minor contributor to startup: 2.3–4.5 s per boot is Prisma/entrypoint migrate check (236 / 91 / 82 migrations, none pending) — 4.5 s of platform-api's 12.5 s boot; platform-api boots twice in the observed release | Section 3.5 | MEASURED |
| **DB init overhead — CI** | Real but bounded: 53–63 s per CI job (Start Postgres 19–27 s + ci-test-db 34–37 s) = 12–18% of the critical job; runs on GitHub-hosted runners, not on TEST host | Section 3.6/3.7 | MEASURED |
| **Excessive container startup** | Not excessive for the app: 5.8–12.5 s from start to listening (Nest boot 1.1–1.9 s where separately visible; slowest is platform-api because of migrate deploy + Nest DI ~6 s gap). The material startup cost is the **second api boot** caused by the external stop/start (14.3 s stopped gap + 11.9 s boot) inside the release | Sections 3.5/3.6 | MEASURED |
| **Deployment serialisation** | Host is not serialising; the observed deploy waits are GitHub runner queue (4–191 s build-push, 7–160 s release) and the pipeline design (`ci` completes first; then build-push job; then release job; S3 lock + two concurrency groups). Lock acquisition observed ~3 s. Total host apply is stable 146–156 s (15–23% of the deploy wall; 3–9% of push→deployed) | Section 3.6 | MEASURED (waits) + CODE-READ (concurrency) |
| **Redundant builds** | **Material driver of disk churn and deploy wall**: every eligible `main` push passes through a fresh `build-push` job (no BuildKit cache-from/cache-to; web build runs `npm ci` then builds) producing a new **5.42 GiB** `platform` image tag; 6 such tags (32.5 GiB) in 3.5 h; per deploy pull takes ~92 s of the ~146 s host apply; each build job costs 176 s API build + 189 s web build (14:48Z run) | Sections 3.3, 3.6 | MEASURED + CODE-READ |
| **Root disk headroom / prune** | **Material host limit on deploy path**: root 3.7 GiB free (below 8 GiB preflight floor); free fell 8.68 → 3.7 GiB in 1 h 50 m; when below floor the preflight runs `docker image prune -af` (all unused images, 29.81 GB reclaimable) and took ~98 s inside the 11:44Z deploy (making that release job 294 s vs 203–288 s typical) | Section 3.3 | MEASURED + CODE-READ |
| **CI queue delay** | Present and large in Marketplace `ci` (GitHub-hosted): avg 112–358 s and max 273–578 s queue per job across 30 jobs; CI is 60–81% of push→deployed. Clinic CI is mostly queue-free (1–3 s) except one run with 26–312 s waits and occasional `ci-required` wait up to 99 s. Not caused by the TEST host | Sections 3.6/3.7 | MEASURED |
| **Inefficient tests** | No evidence in the measured data of tests being slow because of the host. The 0.53–0.84 ks Clinic CI wall is spread across 8 parallel jobs of 200–470 s each; fixed setup ~65–95 s per job; nothing here is TEST-host bound. Deeper per-test profiling was not done | Section 3.7 | MEASURED (durations) / NOT MEASURED (per-test CPU profile) |
| **G06 drill overlap (drill scheduling) — not an application, build or host defect** | **Drill-induced**: 2 of 7 deploys failed smoke with 502 because a disclosed G06 drill `docker stop kx-test-platform-api-1` ran between "deploy applied" and the smoke suite (stops 11:23:27.59Z and 12:53:37.07Z; failures 11:23:39 and 12:53:41); the drill stopped the API ~14 s per pair on TEST. The same tag deployed fine when no drill stop intervened. Not a host-capacity failure (apply time normal, disk 13–19 GiB free, CPU/mem at baseline). Cause: G06 drill overlapping the deploy/smoke window — MEASURED-by-disclosure (FYI 20261228T1655Z) + timestamp-correlated. Process fix disclosed: no drill while a deploy is in progress; wait for readiness/smoke to be quiet. 11:05 and 13:26Z pairs remain UNVERIFIED | Section 3.6 | MEASURED (timing) + MEASURED-by-disclosure + UNVERIFIED (11:05/13:26 pairs) |

## 5. Quantified benefit and cost note for the coordinator (only the material items)

Nothing here is applied. All numbers measured today unless marked ESTIMATE/CODE-READ. The existing host is **not** the bottleneck for deploy wall time, build time, test duration or current DB serving; the three material items are memory headroom for adding capacity, disk retention churn, and the G06 drill/deploy overlap (a drill-scheduling process rule, not a release-script defect).

| ID | Bottleneck shown | Option (owner) | Quantified benefit | Cost / risk |
|---|---|---|---|---|
| B1 | **Memory headroom below gates**: MemAvailable 460–520 MiB now, 491–608 MiB through the day (21/24 below 600 MB floor); no swap; clamd 979 MiB of 3,824 MiB | **B1a** Upgrade host to the next size with more RAM (~+USD 30/month; `t4g.large` 8 GiB, same 2 vCPU) | +~3.8–4 GiB RAM: clears the 600 MB floor and 1,024 MiB O2 pre-switch gate by ≈ 3.6–4.0 GiB (ESTIMATE) and fits the dormant `platform-marketplace` container (640 MiB cap, expected 250–500 MiB resident, R7/Q-012 ESTIMATE). Does **not** shorten CI, build or host apply (all measured as not memory-bound) | Recurring **≈ USD 30/month**, founder-only (class E, V225-D7 currently DEFERRED); no action taken |
| | | **B1b** Zero-spend: stop `clamd` for a separation window (only while a coordinator-approved window runs), or reduce TEST resident set by stopping an idle product container for the window | Stop clamd frees up to **979 MiB** current (peak 1,156 MiB) → MemAvailable would rise from ~0.46–0.52 GiB to an estimated ~1.0–1.5 GiB, clearing the 1,024 MiB O2 gate by a small margin (ESTIMATE). | Zero spend; needs host-ops role + window. Cost: every TEST release runs a fail-closed `clamd smoke` (clean must scan OK, EICAR must be rejected) — it would fail while clamd is down unless the release is coordinated/hold, and EICAR scanning is unavailable on TEST during the window. Stopping a product container changes the TEST topology for that window. NOT recommended to do outside a granted window. |
| | | **B1c** Add 2 GiB swap (per C11/Q-019 runbook) | Protects against OOM kills only; `MemAvailable` does not count swap, so the 600 MB preflight floor is unchanged (documented in Q-019) | Zero spend, ~2 GiB root (root is at 3.7 GiB free — would need the disk fix first), EBS latency/IO risk on burstable t4g |
| B2 | **Root-disk churn from one 5.42 GiB platform image per main push** (6 tags = 32.5 GiB in 3.5 h); `kx-deploy.sh` only prunes dangling images older than 168 h; root at 3.7 GiB free vs 8 GiB floor; low-disk preflight `prune -af` cost ~98 s | **B2a** Zero-spend retention policy: prune superseded `kx-test/platform:*` tags after a healthy smoke, keeping current + previous; or **B2b** reduce the image size (5.42 GiB unpacked per tag) | B2a frees up to **~21.7 GiB** (4 superseded 5.42 GiB tags once current+previous are kept; today's reclaimable total is 29.81 GB incl. other products), keeps root above the 8 GiB floor, avoids the ~98 s prune path and preserves the rollback image (today's `prune -af` removes rollback images too). Deploy wall would save ~98 s whenever the floor is crossed (one of 7 runs today; the next one is already below the floor at 16:38Z). | Zero spend; needs an owner for a small `kx-deploy.sh`/retention change (currently no pruning in this lane; rollback images at risk under `prune -af`). B2b is ESTIMATE: size reduction effort not measured. |
| B3 | **G06 drill overlap with a deploy/smoke window (process, not host/build):** 2 of 7 deploys failed smoke with 502 after a disclosed G06 drill `docker stop kx-test-platform-api-1` ran between "deploy applied" and the smoke suite (stops at 11:23:27.59Z and 12:53:37.07Z; failures at 11:23:39 and 12:53:41); failed runs cost 734 s and 1,054 s wall (build-push 456/731 s + release 199/213 s + re-run later) | **B3a** Zero-spend drill-scheduling rule (drill owner; disclosed process fix): before a G06 drill verify no deploy workflow is in progress AND wait for readiness/smoke to be quiet (not only container image match); do not run the drill during a deploy/smoke window. Record the rule in the G06 drill runbook (`_docs/separation-drills/TEST-RUNBOOK.md` in kiorly-workspace) additively. **No release-script change is recommended.** | Removes 2/7 (29%) drill-induced smoke failures today and their 1,788 s combined deploy wall, plus the re-deploy needed for the failed release; each drill pair stops the API about 14 s on TEST (14:50:30.77→14:50:57.01 including boot) | Zero spend; drill-procedure/runbook line only; no change made by this PR. |
| Not material | Host CPU, disk throughput, network, DB throughput, DB size; CI queue delay and build time are GitHub-side, not TEST-host; an upgrade would not shorten them | — | CI alone is 1,025–3,091 s (60–81% of push→deployed); build-push job 416–731 s; host apply only 146–156 s | — |

**Bottom line for V225-D7:** the existing `t4g.medium` is **not** a bottleneck for the things that make deploys or CI slow (those are GitHub-hosted build/CI/queue time; the two failed smokes were a disclosed G06 drill overlapping the deploy window — a drill-scheduling rule, not a release-script defect). It **is** genuinely short of memory for adding the dormant `platform-marketplace` container (MemAvailable 460–520 MiB vs a 600 MB floor / 1,024 MiB O2 gate and a 640 MiB-capped newcomer), and its 48 GiB root cannot absorb one fresh 5.42 GiB platform image per push beyond a few hours without the full-prune path. Zero-spend retention addresses B2; the G06 drill-scheduling rule (B3, to be recorded additively in the G06 drill runbook, not a release-script change) addresses the drill overlap; the memory decision is the coordinator's/founder's (+USD 30/month upgrade deferred) or a window-scoped zero-spend memory release (B1b).

## 6. What is still UNVERIFIED / NOT MEASURED

- The 11:05 and 13:26Z stop→start pairs of `kx-test-platform-api-1` are not covered by the G06 drill disclosure (which covers 11:23, 11:50, 12:17, 12:53, 14:50Z) and remain UNVERIFIED. For the two smoke failures the 502 attribution is by disclosure (FYI 20261228T1655Z) + timestamp correlation; Caddy logs of the failed runs are gone, so per-request attribution is not available.
- `t4g` CPU credit mode and burst balance: NOT MEASURED (host is idle enough in the samples; no `cpucredit` metrics read).
- `effective_cache_size` 5 GiB exceeds RAM (planner hint only); no query-plan regression was observed in the sampled reads; a full workload/plan audit was not done.
- Per-test profiling inside the CI integration shards: NOT MEASURED (only job/step durations from GitHub).
- Long-soak memory/disk trend: only a 3 h 50 min sysstat window (10-min sampling) and two snapshots; root free was read at deploy boundaries only.
- Docker `docker events --since 72h` returned no oom/die/kill events (the daemon keeps only recent events in memory; the historical view is from the kernel/syslog/dockerd journal + cgroup counters, which showed no OOM kill today).
- Per-interface error counters: NOT MEASURED.
- Real `platform-marketplace` resident memory: ESTIMATE from R7/Q-012, not started here.
- This note closes the memory reading requested by Q-019 (`MemAvailable`, platform-api/jobs cgroup `memory.current`, OOM-kill counters: platform-api 243.8 MiB, platform-jobs 255.2 MiB, oom_kill 0 on all); it registers no AH-C2 criterion and marks none MET. `view=host` host-role session was not used; the lead allowed SSM read-only for Q-438.
- No worker/service/port was started; no worktree-owned files other than this note, the queue row and the mailbox REQUEST are touched.
