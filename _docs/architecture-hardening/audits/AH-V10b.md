# AH-V10b: Dynamic sharding analysis (read-only)

## Scope
- Repo `mshall/kiorly-marketplace` (main at fetch time, last commit 2026-12-23T00:15Z): `.github/workflows/ci.yml`, `apps/api/scripts/two-service-shards.mjs`, `apps/api/test-two-service/shard-times.json`, `.github/ci/shard-integration.mjs`, `.github/ci/integration-durations.json`, `.github/ci/aggregate.sh`.
- Measured run: `51202745982` (event `pull_request`, branch `agent/psvc-stage4-delete`, conclusion success, 908 s created→updated). It is a PR run, so 14 suites are owned by `api`/`security-edge` and excluded from the integration shards; scope was `full`.
- Data pulled: jobs and steps via `gh api actions/runs/<id>/jobs`, plus the logs of 10 two-service shard jobs and 10 api-integration shard jobs, which hold per-suite jest seconds. Raw files are in `.../scratchpad/ah/w/`. About 30 API calls. Nothing was triggered or modified.
- Also covered: `mshall/kiorly-provider-services` (brief, section 5).
- Caveat: one run is one sample. Per-suite jest times printed in logs miss suites under about 1 s (3 of 71 two-service suites, ~7 of the api-integration suites).

## 1. Findings (ranked)

### F1. Shard count is not the bottleneck; plan accuracy is (MEASURED)
| | two-service (10 shards, runInBand) | api-integration (10 runners x 2 jest procs) |
|---|---|---|
| job duration min/max/spread | 250 / 497 / 247 s | 218 / 606 / 388 s |
| jest step min/max/spread | 168 / 409 / 241 s | 150 / 528 / 378 s |
| max/mean, max/min (jest step) | 1.36, 2.43 | 1.71, 3.52 |
| plan said | 353-358 s per shard, flat (log line `two-service shards:`) | 534-546 s per shard, per process 267-274 s (log `shard plan ok`) |
| fixed overhead per shard (job minus jest step) | mean 88 s (69-105) | mean 69 s (58-78) |
| runner-minutes measured | 64.8 | 62.9 |
| jest efficiency = sum(jest)/(N x max jest) | 0.74 | 0.59 |

- The planner thinks every shard is equal (spread under 6 s). Real spread is 241 s and 378 s, so the plan is wrong, not the count.
- Per-suite actual/recorded ratio for two-service: mean 1.06, min 0.21, max 9.2. The worst misses are the flag-off estimates (recorded 130 s each for parts 1-3, actual 45/100/76 s) and `marketplace-search` (recorded 5 s, actual 46 s) (MEASURED from the logs vs `shard-times.json`).
- The `shard-times.json` header says its numbers come from run `51198380967` and that the three flag-off parts are "an estimate". The api-integration durations are "mean over logs, two procs". Both files were last changed by commit `ae689c65` at 00:15:23Z, after the measured run. I did not diff its content against the previous version (UNVERIFIED).

### F2. Wall-clock is set by api-integration plus runner queueing, not by two-service (MEASURED)
- Critical path: `ci-required` ended at +853 s. `api-integration (4)` ended at +822 s (created +124 after `static`, queued 92 s, ran 606 s). `two-service` aggregate ended at +555 s, with the last shard (10/10) done at +524 s.
- Queue (created to started) for the api-integration shards: 5 / 8 / 8 / 27 / 52 / 92 / 159 / 173 / 179 / 185 s. `deep links + widget (Playwright)` queued 302 s. Peak concurrent jobs in the run was 19.
- Reading: the account's concurrency cap is probably what delays them. The directive says GitHub Free with zero spend, which documents 20 concurrent jobs. That limit I took from the directive's wording, not from a measurement (UNVERIFIED).
- Consequence: adding runners makes queue delay worse in the same window. 10 two-service + 10 api-integration + about 8 other jobs already ask for more than 20 slots at once.

### F3. Missing and removed suites are handled, but timing entries are never refreshed automatically (CODE-READ + MEASURED)
- Missing suite: `two-service-shards.mjs:19` gives it the median (`times[p] ?? median`). `shard-integration.mjs` does the same (`known[f] ?? median`). The partition stays valid with no refresh.
- Removed or renamed suite: stale keys are never read (two-service takes `listed` from `jest --listTests`; integration takes it from a directory walk). They are harmless but not reported.
- Current state on main (MEASURED against the main tree):
  - two-service has 71 suites, 70 recorded entries. 7 are stale. 8 suites are unrecorded and run at the median of 35 s, including `ws5-late-success`, `whatsapp-booking` and two `qualification/q-*`.
  - api-integration has 197 suites on main and 305 recorded keys (about 123 stale, mostly suites moved to `test-two-service`). 15 suites are unrecorded, for example `empi-*`, `stored-values-backfill` and `q-perf`.
- No CI step refreshes the timing files, and no step warns about drift. The only refresh path is manual: `shard-integration.mjs --from-log` for integration; nothing for two-service. Nothing fails or warns when the plan's own prediction diverges from the actual shard time.

### F4. Can a suite run twice or be dropped? (CODE-READ)
- Both planners assign each suite to exactly one bin, deterministically (stable sort, tie on name). Both assert the partition:
  - two-service: `two-service-shards.mjs:22-23` exits 1 on `union != listed` or a duplicate.
  - integration: ci.yml:201-216 runs `--verify` and `diff jest-list plan-list` (union of shards plus owned suites must equal `jest --listTests`).
- Gaps:
  1. The shard count is a literal in several places (matrix `[1..10]`, `/10` in the script call at ci.yml:400, the job name, the `for i in 1..10` loop at ci.yml:214). Nothing checks that matrix size equals N. If someone shrinks the matrix or fails to expand it, shards N+1.. never run. The aggregate still passes, because it only looks at `needs.two-service-shard.result`, which covers jobs that were created. The same applies to api-integration: `aggregate.sh` only sees the `api-integration` matrix result.
  2. An empty shard list: `npx jest --runTestsByPath $(cat shard.txt)` with an empty file runs the whole project, which means duplicate execution. This is not reachable at N <= 71 suites but becomes reachable at high N. api-integration guards it with `[ -s ... ]`; two-service does not (ci.yml:404).
  3. Each shard recomputes the plan itself (no shared artifact). Determinism makes this fine today. A `jest --listTests` difference between runners would break only per-shard asserts, which cannot see other shards.

### F5. The `two-service` aggregate does not gate merges (CODE-READ)
- `two-service` is `if: always()`, `needs: [two-service-shard]` and fails unless the matrix result is `success` (ci.yml:430-447). That correctly fails on a failed, cancelled or skipped shard.
- But `ci-required` (ci.yml:666) lists only `gate secrets api static changes api-integration workspaces mobile security-edge web-apps playwright-hermetic site-audit`. Neither `two-service` nor `two-service-shard` is in it. The comment says "stays out of ci-required until green twice on main". Whether `two-service` is a separate required check in branch protection is UNVERIFIED (the founder deferred branch protection, per memory).
- `aggregate.sh` itself is sound: `ALWAYS` jobs must be `success`; a `SELECTABLE` job that was selected must be `success`, so a skipped selected job fails; an unselected job must be `skipped`. A missing result reads `"missing"` and fails.

### F6. Setup overhead (MEASURED, per step, two-service shard job)
- `Initialize containers` 12-19 s, `setup` composite action (checkout/install/prisma/build) 34-59 s (mean about 49 s), provider restore 4-9 s, DB creation plus provider start about 8 s, the rest (post steps, artifact upload, summary) about 10 s. Total mean 88 s, or about 23% of the average job.
- api-integration: containers 12-18 s, setup 32-50 s (mean about 43 s), total overhead 69 s.
- Setup time varies by 25 s between runners (34 s to 59 s), which is noise you cannot plan out.

## 2. Model: wall-clock and runner-minutes by shard count
Method: LPT scheduling, suite times from the run's logs (two-service: 71 suites, 2940 s of suite work, 3 unlogged set to 1 s; api-integration: 163 logged suites, 5543 s of suite work measured under two-process contention, so treat it as a sum of times under contention), plus the measured mean overhead per shard (88 s and 69 s). "Recorded-plan" means the planner uses the checked-in timing file (median for unknown) and the result is evaluated on the actual suite times of this run, which is what CI really does. "Ideal" is LPT on the actual times, i.e. a perfectly refreshed timing file. This is MODELED, based on one run, with no queueing and no contention effect from a different shard count.

### two-service (runInBand, one process per runner)
| N | ideal jest s | ideal wall s | recorded-plan jest s | recorded-plan wall s | runner-min |
|---|---|---|---|---|---|
| 6 | 494 | 581 | 661 | 748 | 57.8 |
| 8 | 371 | 459 | 468 | 556 | 60.7 |
| **10 (now)** | 296 | 384 | 388 | 475 | 63.6 |
| 12 | 249 | 336 | 363 | 451 | 66.5 |
| 16 | 188 | 275 | 249 | 337 | 72.4 |
| 20 | 150 | 237 | 267 | 354 | 78.2 |
Measured actual at N=10 on this run: max job 497 s, 64.8 runner-min (model reproduces 475 vs 497 s: modeled recorded-plan is within 5%, MEASURED/MODELED).

### api-integration (2 jest procs per runner)
| N | ideal jest s | ideal wall s | recorded-plan jest s | recorded-plan wall s | runner-min |
|---|---|---|---|---|---|
| 6 | 464 | 532 | 561 | 629 | 53 / 57 |
| 8 | 349 | 418 | 468 | 536 | 56 / 61 |
| **10 (now)** | 280 | 349 | 469 | 538 | 58 / 61 |
| 12 | 233 | 302 | 320 | 388 | 60 / 66 |
| 16 | 183 | 252 | 268 | 337 | 65 / 71 |
Measured actual at N=10: max job 606 s, 62.9 runner-min (model 538 s is about 11% below; the actual run had CPU contention noise and 7 unlogged suites).

Reading:
- At N=10 ideal vs actual: two-service could drop from 497 s to about 384 s (-113 s, -23%), api-integration from 606 s to about 349 s (-257 s, -42%), at zero extra runner minutes. This beats any count change.
- Going N=10 to 12 or 16 on top of a refreshed plan saves 48 s / 109 s per service for +2.9 / +8.8 runner-min on two-service, and +2.3 / +7.2 on api-integration. All of that before queueing, which the cap (F2) will eat.
- Going down to 8 costs +75 s on two-service (ideal) and +69 s on api-integration, and saves only 2.9 / 2.3 runner-min.
- With the unrefreshed plan, both services show non-monotonic behaviour (N=20 is worse than N=16 on two-service, N=10 worse than N=8 on api-integration per jest time): the recorded timings make bin quality wander.

## 3. Recommendation (the directive forbids changing blindly)
Do not change the count now. Count is not the cost driver; plan accuracy and the concurrency cap are. Evidence needed before any change:
1. 5+ main runs with per-suite jest seconds per service (the existing `--from-log` or a new workflow-summary artifact), to show how stable per-suite time is (one run is not enough: ratio range 0.21-9.2 may be one-off noise, or real drift).
2. A before/after of the same SHA with a refreshed `shard-times.json` / `integration-durations.json` at N=10 (expected per this model: two-service wall -100 s, api-integration -250 s). If the real gain is under 50% of the modeled one, stop and investigate contention instead.
3. Concurrency evidence: peak and queue time per run over 5+ runs, measured with the jobs API (`created_at`, `started_at`), including the interaction of two-service and api-integration. If queueing exceeds about 60 s regularly, adding runners will not help.
4. Only then re-run this model at N=12/16 with fresh data.

## 4. Risks
- R1 (high): stale timings cause 2.4x to 3.5x shard imbalance; unrecorded suites (8 and 15 today) all get the median. A slow new suite lands at the median and creates a straggler shard silently.
- R2 (medium): matrix-size drift. A change to the matrix without the literal `10` lets suites go unrun with all checks green (F4 gap 1).
- R3 (medium): the `two-service` aggregate is outside `ci-required`; a failing real-provider shard does not block `ci-required` (F5).
- R4 (medium): an empty `shard.txt` runs everything in a two-service shard (F4 gap 2); reachable when N is raised near the suite count or most suites are skipped.
- R5 (low): queue delays under the concurrency cap (F2) make wall-clock depend on what else runs.
- R6: dynamic timing refresh in CI (auto-committing times) would touch generated files in a shared repo; keep it as artifact or PR, not an auto-push.

## 5. `mshall/kiorly-provider-services` (brief)
- No sharding. CI (`.github/workflows/ci.yml`) has a single `integration` job, `timeout-minutes: 60`, no matrix (CODE-READ).
- Latest main run found (`51189030546`, failure only because `no-copies` failed): `integration` took 860 s while the other jobs took 6-141 s. So integration is the critical path of that repo by a wide margin (MEASURED, one run). I have no per-suite times for it (UNVERIFIED), so I cannot say how many shards would help; the first step is to collect per-suite seconds from its log.

## 6. Recommended next actions
| # | Action | Owner (proposed) | Priority |
|---|---|---|---|
| 1 | Add a CI step that prints a drift report: unrecorded suites, stale keys, planned vs actual per shard (warn only first, fail above a threshold, e.g. max/mean > 1.3) | CI owner (ci-speed agent) | P1 |
| 2 | Refresh both timing files from 3+ main runs (artifact or PR), not from one PR run; replace the three estimated flag-off entries | CI owner | P1 |
| 3 | Add a guard that matrix size equals N (compute N once from `fromJSON`, or assert `strategy.job-total` vs script argument), plus fail on empty `shard.txt` in two-service | CI owner | P1 |
| 4 | Decide whether `two-service` joins `ci-required` or branch protection requires it (founder gate) | Coordinator / founder | P2 |
| 5 | Collect queue/concurrency data across 5 main runs; decide shard count only after items 2 and 3 of section 3 | DeepSeek (B7 baseline owner) or this audit's follow-up | P2 |
| 6 | Provider-services: capture per-suite seconds from `integration`; shard only if suites are splittable and total >> 8 min | Provider-services owner | P3 |

## 7. Open questions
- Is the account's concurrency cap really 20? Check the plan's runner limits; the peak of 19 in this run suggests it.
- Was the content of `ae689c65` (00:15:23Z) a timing refresh? If so, repeat the imbalance measurement on a run that used the new files.
- Does a main-branch run (no PR exclusions, no zone selection) change the api-integration imbalance? This run was PR, so the 14 owned suites were absent.
- Why does `api-integration` start 124 s after the run starts? It waits on `static` (108 s) by design; is that dependency worth the delay for suites that don't need typecheck results? (Not measured; design question.)
