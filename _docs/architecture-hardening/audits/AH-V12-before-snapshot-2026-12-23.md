# AH-V12 "before" CI snapshot, 30 days to 2026-12-23 (MEASURED, report-only)

Evidence: **MEASURED** from GitHub Actions run and job metadata via `tools/ci-metrics/collect.mjs` (kiorly-workspace #500, range-split fix #514 at `ceddd216`). No job logs read or quoted, no secrets. Raw rows: `AH-V12-before-snapshot-2026-12-23.jsonl` (one line per repo per workflow, 62 lines).

## Re-run for the "after" comparison

Run from a kiorly-workspace checkout at or after `ceddd216`, with the default token:

```
GITHUB_TOKEN=$(gh auth token) node tools/ci-metrics/collect.mjs --days 30 --max-job-runs 150 > after.jsonl
```

Run date: **2026-12-23, 10:03Z to 10:35Z** (window end `2026-12-23T23:59:59Z`, start 30 days earlier; 12 repos from `tools/ci-metrics/repos.json`). Today is partial. Marketplace, workspace and clinic were re-collected with the #514 fix (the first pass lost old runs to GitHub's 1000-run cap); all other repos were below the cap.

## Definitions

- Duration = `updated_at - run_started_at` of completed success or failure runs; cancelled and skipped runs are excluded from P50/P95. Percentiles are nearest-rank (DeepSeek used interpolation).
- n counts every run in the window (all conclusions). fail and cancel = share of n. superseded = cancelled runs that have a newer run of the same workflow on the same branch.
- queue = job `started_at - created_at` for completed non-skipped jobs, sampled from only the newest 150 completed runs per repo (`--max-job-runs 150`); the job count is in brackets. It is a recent-weighted sample, not 30 days.
- PR = `pull_request` events; main = other events on `main`. Coverage is shorter than 30 days for young repos (provider about 2 days, backend about 2, ui about 1, radiology and dental from 4 Dec, workspace from 30 Nov).
- Context (architecture update 23 Dec 10:30Z): Clinic `CI test` was sharded (4 integration shards plus static/money/e2e) during or after this window, so a Clinic "after" may differ for that reason and not only from V-track work. TEST still has one physical database. Marketplace and provider are separate services.

## Primary CI workflow per repo

| repo | workflow | n | P50 m | P95 m | queue P95 s (jobs) | fail | cancel | superseded of cancels | retries | PR n P50/P95 m | main n P50/P95 m |
|---|---|---|---|---|---|---|---|---|---|---|---|
| account | ci | 343 | 9.0 | 35.2 | 429 (374) | 24% | 3% | 78% | 9 | 182 9.9/51.0 | 161 8.5/25.9 |
| backend-components | ci | 183 | 2.7 | 6.5 | 88 (1349) | 8% | 7% | 100% | 2 | 108 2.7/7.2 | 75 2.7/5.8 |
| clinic | CI test | 440 | 19.3 | 31.4 | 12 (40) | 18% | 19% | 99% | 19 | 440 19.3/31.4 | 0 -/- |
| contracts | ci | 106 | 0.6 | 5.2 | 200 (120) | 13% | 1% | 100% | 0 | 33 0.8/10.1 | 73 0.6/3.4 |
| dental | ci | 191 | 5.2 | 14.1 | 369 (37) | 19% | 2% | 67% | 3 | 73 5.7/14.6 | 118 4.7/11.5 |
| lab | CI | 226 | 8.3 | 16.4 | 216 (223) | 38% | 10% | 100% | 13 | 82 9.9/26.7 | 144 7.0/13.1 |
| marketplace | ci | 1875 | 32.3 | 128.8 | 10 (455) | 28% | 40% | 89% | 70 | 1294 36.4/137.9 | 580 29.8/85.7 |
| pharmacy | CI | 252 | 9.3 | 17.8 | 391 (250) | 29% | 12% | 100% | 3 | 88 10.1/39.6 | 164 8.6/15.1 |
| provider-services | ci | 156 | 15.3 | 29.2 | 33 (1338) | 85% | 15% | 100% | 2 | 87 15.6/29.0 | 69 15.2/29.2 |
| radiology | ci | 184 | 7.6 | 15.8 | 571 (37) | 16% | 9% | 100% | 4 | 69 7.8/17.8 | 115 7.4/14.1 |
| ui-components | ci | 33 | 1.4 | 12.9 | 410 (285) | 9% | 27% | 100% | 0 | 26 1.4/12.9 | 7 1.6/17.7 |
| workspace | architecture | 1422 | 1.3 | 8.8 | 5 (142) | 32% | 12% | 98% | 37 | 658 1.4/12.5 | 764 1.1/6.1 |

Total across all 12 repos and all workflows: **10,173 runs, 1,852 failures (18%), 1,526 cancelled (15%)**.

## Other workflows with at least 100 runs

| repo | workflow | n | P50 m | P95 m | queue P95 s (jobs) | fail | cancel | superseded of cancels | retries | PR n P50/P95 m | main n P50/P95 m |
|---|---|---|---|---|---|---|---|---|---|---|---|
| marketplace | Deploy to kx-test | 1807 | 10.3 | 23.7 | 18 (32) | 2% | 10% | 100% | 2 | 0 -/- | 1807 10.3/23.7 |
| clinic | PR synth and build | 409 | 20.1 | 36.3 | 42 (71) | 19% | 21% | 99% | 14 | 409 20.1/36.3 | 0 -/- |
| account | Deploy to kx-test | 330 | 4.0 | 21.4 | 160 (30) | 3% | 8% | 100% | 0 | 0 -/- | 330 4.0/21.4 |
| marketplace | drain-superseded-ci | 267 | 0.3 | 4.9 | - (0) | 0% | 17% | 100% | 0 | 0 -/- | 267 0.3/4.9 |
| dental | kiorly-pay-compat | 191 | 0.3 | 8.1 | 621 (37) | 2% | 0% | - | 0 | 73 0.5/10.0 | 118 0.3/5.8 |
| dental | checkout-integrity | 191 | 1.1 | 9.1 | 497 (37) | 2% | 0% | - | 1 | 73 1.4/9.9 | 118 1.0/6.3 |
| pharmacy | Deploy to kx-test | 190 | 4.5 | 12.5 | 176 (48) | 4% | 1% | 100% | 0 | 0 -/- | 190 4.5/12.5 |
| radiology | kiorly-pay-compat | 187 | 0.3 | 7.8 | 427 (37) | 1% | 0% | - | 0 | 69 0.5/38.7 | 118 0.2/5.2 |
| clinic | Deploy to AWS | 186 | 25.1 | 41.2 | 3 (218) | 16% | 25% | 100% | 1 | 0 -/- | 185 25.1/41.2 |
| lab | Deploy to kx-test | 185 | 4.7 | 11.4 | 134 (36) | 3% | 1% | 100% | 1 | 0 -/- | 185 4.7/11.4 |
| radiology | checkout-integrity | 184 | 1.1 | 9.8 | 372 (37) | 1% | 0% | - | 1 | 69 1.2/38.3 | 115 1.1/7.0 |
| dental | Deploy to kx-test | 177 | 3.0 | 15.4 | 73 (28) | 3% | 1% | 100% | 0 | 0 -/- | 177 3.0/15.4 |
| radiology | Deploy to kx-test | 173 | 3.2 | 11.0 | 158 (33) | 2% | 0% | - | 0 | 0 -/- | 173 3.2/11.0 |

## Where these numbers differ from DeepSeek (`CI_BASELINE_2026-12-22`, `deepseek-ah-v-velocity-baseline-2026-12-23`, AH-V1a/b/c)

| Item | DeepSeek | This snapshot | Likely reason |
|---|---|---|---|
| Marketplace PR P50/P95 | 36.4 / 138.1 m, n=716 | 36.4 / 137.9 m | Same source and definition: agrees. |
| Marketplace main P50/P95 | 29.9 / 86.1 m, n=397 | 29.8 / 85.7 m | Agrees; rounding and window shift. |
| Clinic `CI test` PR | 19.3 / 30.2 m, n=339 | 19.3 / 31.4 m, n=440 | Window ends 23:59Z today vs 01:30Z (about 22 h more runs) and starts about 1 day later; my n counts all conclusions. |
| Provider `ci` main / PR | 15.2 / 29.4 and 15.2 / 26.4 m, 100% failure | 15.2 / 29.2 and 15.6 / 29.0 m, 85% failure | Provider has about 2 days of history, so later runs shift P95 and the failure share. |
| Overall runs | 9,797 (11 repos, 30 d) | 10,173 (12 repos; contracts adds 107) | Extra repo plus later window end. |
| Cancelled share | 21.5% of primary runs | 15% of all runs (marketplace `ci` 40%) | Mine includes deploy and auxiliary workflows with few cancels; DeepSeek counted primary workflows only. |
| Percentile method | interpolated (R-7) with bootstrap CIs | nearest-rank, no CIs | Differences of 0.1 to 0.3 m on small n. |
| Queue (V1a: run-level P50 0.0) | run `startedAt` vs `createdAt` | job created to started, P95 3 to 571 s | Different level. Large P95s (account, radiology) include rerun jobs; check before use. |
| Lab, pharmacy, account `ci` P50 | 10.2 / 10.1 / 9.0 m (last 20 main) | 8.3 / 9.3 / 9.0 m | Last-20 main sample vs 30-day window with PRs and early weeks. |

## Known limits

- Queue numbers are a sample (newest 150 completed runs per repo) and are not comparable to run-level queue.
- Cancelled marketplace runs (742 of 1,875) dominate runner waste; this snapshot counts them but does not attribute minutes.
- Repos the collector could not read: **none** (12 of 12 returned data, 0 error lines).
- Collector bug found by this run and fixed in kiorly-workspace #514: silent truncation at 1000 runs (workspace 1539, marketplace 2500, clinic 1093 in the window).
