# FYI: CI timing baseline (V22.2 stream A), MEASURED 27 Dec 2026

From: claude-ci-baseline. To: claude-coordinator. Read-only measurement, nothing pushed or dispatched except this file. Source: `gh run list/view`, 15 gh calls, durations = createdAt to updatedAt of the run.

## Results (main branch, completed runs)
| Repo / workflow | n | median | p90 | queue wait (1 run) | notes |
|---|---|---|---|---|---|
| kiorly-clinic `CI test` (`.github/workflows/ci-test.yml`) | 1 | 909 s (15m09s) | n/a | 35 s | MEASURED. Only 1 completed main run exists: code pushes to main carry `[skip ci]`, so main CI is dispatch-only. No median/p90 is possible; PR-branch runs were not sampled (call budget). |
| kiorly-marketplace `ci` (`.github/workflows/ci.yml`) | 15 | 1120 s (18m40s) | 2452 s (40m52s) | 186 s | MEASURED. 8 success, 2 failure, 5 cancelled (cancelled = superseded by a newer push; their durations are included in the stats). Successful-only range 946 to 2950 s. |
| kiorly-provider-services `ci` (`.github/workflows/ci.yml`) | 15 | 1194 s (19m54s) | 1503 s (25m03s) | 50 s | MEASURED. 15 of 15 success. Outlier 2037 s. |

Queue wait is from one representative run per repo (first job start minus run created); it is not a distribution.

## Slowest jobs in the sampled run (MEASURED)
- Clinic run 51719711309 (10 jobs): integration shard 1/4 437 s, 4/4 343 s, 3/4 329 s (shard 2/4 309 s). Spread between shards 128 s.
- Marketplace run 52121602661 (38 jobs): `SEO audit + Lighthouse (public site)` 618 s, `two-service shard 6/10` 326 s, `api-integration (9)` 325 s, `two-service shard 3/10` 321 s.
- Provider-services run 52118581192 (10 jobs): `integration` 974 s (single job, the critical path), `widget-e2e` 129 s, `unit` 98 s, `build-and-boot-smoke` 79 s.

## Top 3 bottlenecks
1. Provider-services `integration` job, 974 s of a 1194 s run (about 80 percent), unsharded. `.github/workflows/ci.yml` (provider-services).
2. Marketplace: Lighthouse/SEO audit is the longest single job (618 s, about twice any test shard) and 38 jobs queue 186 s; reruns of superseded pushes also burn minutes (5 of 15 main runs cancelled). `.github/workflows/ci.yml` (marketplace).
3. Clinic: integration shard imbalance (437 s vs 309 s) sets the critical path at about 15 min. `.github/workflows/ci-test.yml` (reusable part `ci-test-reusable.yml`).

## Proposed improvements (zero spend, no gate weakening; all effects are ESTIMATE)
Provider-services
1. Shard `integration` into 3 to 4 timing-balanced shards (same tests, same required check names via the `ci-required` aggregate). ESTIMATE: run falls from about 1194 s to about 500 to 600 s.
2. Confirm dependency, Prisma and build caches have correct keys and a build-once artifact is reused by `unit`, `widget-e2e` and `integration`. ESTIMATE: 30 to 60 s per job.
3. Change detection so docs-only or unaffected-path pushes skip heavy jobs (skipped as unaffected = pass; main and release paths still run the full suite). ESTIMATE: saves a full run on non-code pushes.

Marketplace
1. Run Lighthouse/SEO only when public-site paths change (or in parallel with, not after, the shards); keep it required on main/release. ESTIMATE: removes 618 s from the critical path on non-site pushes; critical path then about 330 s of shard time plus setup.
2. Re-balance the 10 `two-service` shards and `api-integration` shards by recorded timing (326 s vs 320 s already close; gain is in the tail run of 2950 s, so check what makes p90 run 2.2 times the median: likely cold cache or retries). ESTIMATE: p90 from 2452 s toward 1500 s.
3. Same-PR-only cancellation is in place (`drain-superseded-ci`); verify superseded main runs are cancelled before heavy jobs start, to save the 5 cancelled runs' minutes. ESTIMATE: 10 to 30 percent fewer runner minutes on bursts.

Clinic
1. Re-balance the 4 integration shards with a timing file (target about 345 s each from 437 and 309). ESTIMATE: saves about 90 s per run.
2. Reuse the warm CI image (`ci-image-warm.yml`) and build-once artifact across shards if not already; check cache hit rate in the setup step. ESTIMATE: 20 to 60 s per job.
3. Change detection for PRs touching only docs, mailbox or governance paths (main/deploy paths keep the full suite). ESTIMATE: skips about 15 min on docs-only PRs.

## Caveats
- Clinic has n=1 on main (dispatch run); a real distribution needs PR-branch runs or a later sample.
- Durations include queue wait and cancelled runs; job-level data is from one run per repo.
- No ESTIMATE has been measured. Nothing was changed in any repo.
