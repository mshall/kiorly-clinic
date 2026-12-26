# V22.3 bottleneck scorecard (workstream L, measurement only)

**Author:** W880. **Collected:** 2026-12-26 18:15 to 18:19 UTC (file date follows the V22.3 series). **Mode:** READ-ONLY (`gh api` GET only; no workflow, setting, billing or secret change; no token read or printed).
**Tool:** `scripts/ci/ci-scorecard.mjs` (unit tests: `scripts/ci/ci-scorecard.test.mjs`, fixture JSON, no network). Raw outputs: `_docs/ci-cd/data/v223-scorecard-2026-12-26/<repo>.json`. Reproduce: `node scripts/ci/ci-scorecard.mjs --repo mshall/<repo> --days 7 --job-sample 20`.
**Labels:** MEASURED = read from the API at collection; ESTIMATE = extrapolated from a sample; UNVERIFIED = inferred. **No billed-minute claim and no savings claim is made anywhere in this report.**

## 1. Method and limits (read first)

| Item | Definition | Limit |
|---|---|---|
| Window | Requested 7 days of completed runs (`created >= 2026-12-19`) | The API returns at most 1,000 runs per query. Clinic and Marketplace hit the cap, so their real coverage is shorter (table 2). Results describe the covered window only. |
| Wall minutes | `updated_at - run_started_at` of runs concluded success or failure | Not billed minutes. Cancelled and skipped runs excluded from timing. |
| PR CI P50 / P95 | Per workflow run on `pull_request`, all workflows pooled | A run, not a PR; one PR makes several runs. No per-PR end-to-end figure. |
| Queue | `job.started_at - job.created_at` over jobs of a sample of runs | Run-level queue is 0 by construction (see V22.2 matrix). Sample is the newest first-attempt runs of the 3 workflows with the most wall minutes (n jobs in table). |
| Runner minutes | Sum of job wall time over the sampled runs, times completed runs, divided by distinct merged head SHAs on the default branch | ESTIMATE. Upward-biased: the sample favours heavy workflows, so cheap ones (guards, mailbox) are over-weighted. Not billed minutes (no rounding, no OS multiplier). "Merged change" = distinct head SHA of default-branch push runs, a proxy. |
| Failure rate | failure / (success + failure) per workflow, cancelled excluded | Includes legitimate red iterations on PR branches. |
| Rerun-to-green | Share of (workflow, head SHA) groups that failed and later succeeded on the same SHA | Flake PROXY only. A fix pushed as a new SHA is not counted, so real flakes that were re-pushed are missed. |

## 2. Scorecard

| Metric | Clinic | Marketplace | provider-services | backend-components |
|---|---|---|---|---|
| Covered window (from created_at) | 24 Dec 14:24Z to 26 Dec 18:15Z (about 2.1 d) | 21 Dec 14:40Z to 26 Dec 18:03Z (about 5.1 d) | 20 Dec 12:47Z to 26 Dec 12:34Z (about 6.0 d) | 20 Dec 18:55Z to 26 Dec 18:17Z (about 6.0 d) |
| Runs fetched / API total / cap hit | 1000 / 1612 / **yes** | 1000 / 1714 / **yes** | 633 / 633 / no | 521 / 521 / no |
| PR runs (n) / timed PR runs (n) | 769 / 679 | 446 / 307 | 319 / 271 | 295 / 258 |
| PR CI wall P50 / P95 (min) | 3.0 / 27.8 | **22.6 / 80.1** | 19.0 / 40.1 | 7.0 / 32.1 |
| Queue P50 / P95 (min), n jobs | 0.1 / 0.7 (51) | 1.3 / **7.0** (308) | 0.1 / 2.7 (78) | 1.1 / 3.3 (81) |
| Sampled runs / jobs | 18 / 63 | 39 / 331 | 18 / 84 | 18 / 84 |
| Jobs per sampled run P50 / P95 | 1 / 10 | 2 / **36** | 2 / 10 | 1.5 / 11 |
| Runner min per sampled run | 6.6 | 31.5 | 9.9 | 2.9 |
| Distinct merged heads in window | 49 | 134 | 197 | 183 |
| Runner min per merged change (ESTIMATE) | 134.5 | **235.1** | 31.9 | 8.4 |
| Cancellation rate (all completed runs) | 9.3 % | **18.4 %** | 13.0 % | 8.6 % |
| Rerun-to-green (groups failed / went green) | 9.1 % (55 / 5) | **20.6 %** (155 / 32) | 6.4 % (173 / 11) | 16.7 % (24 / 4) |
| Setup-step share of step time (regex proxy) | 9.0 % | 3.1 % | 4.3 % | 12.3 % |
| Shard tail ratio (slowest / median), runs with shards | P50 1.2, P95 1.2 (3) | P50 1.2, P95 1.5 (6) | no shard jobs | no shard jobs |

### 2.1 Failure and cancellation per workflow (top workflows by runs; completed runs n)

| Repo | Workflow | n | Failure rate | Cancellation rate | Wall P50 / P95 (min) |
|---|---|---|---|---|---|
| Clinic | CI test | 275 | 4.1 % | 19.3 % | 14.7 / 48.5 |
| Clinic | ip-exposure | 80 | **42.3 %** (33 failed) | 2.5 % | 0.5 / 2.8 |
| Clinic | Mailbox event | 131 | 6.2 % | 0.8 % | 0.5 / 5.6 |
| Clinic | PR synth and build | 161 | 0 % | 7.5 % | 2.1 / 10.4 |
| Clinic | pr-scope-guard | 255 | 0 % | 6.7 % | 0.6 / 4.5 |
| Marketplace | ci | 463 | **27.8 %** (90 failed) | **30.0 %** (139) | 25.4 / **91.1** |
| Marketplace | cross-browser | 114 | 25.3 % | 30.7 % | 21.9 / 38.4 |
| Marketplace | Deploy to kx-test | 220 | 18.5 % | 0.5 % (127 skipped) | 13.5 / 18.0 |
| Marketplace | drain-superseded-ci | 134 | 0 % | 6.0 % | 0.8 / 4.1 |
| provider-services | ci | 467 | **40.2 %** (156 failed) | 16.7 % | 21.0 / 45.9 |
| provider-services | Deploy to kx-test | 46 | 27.3 % | 4.3 % | 7.2 / 16.7 |
| backend-components | ci | 474 | 3.7 % | 9.5 % | 6.3 / 30.8 |
| backend-components | release-platform-artifact | 12 | 25.0 % | 0 % | 3.2 / 6.4 |

Marketplace shard detail (6 sampled runs, 10 `two-service` shards): per-shard P50 3.8 to 5.5 min, P95 4.8 to 6.2 min; slowest shard in the three worst runs was shard 9/10 (max 6.3 min vs median 5.3). Clinic `CI test (integration n/4)` shards: P50 4.9 to 6.3, slowest 4/4.

## 3. Detected bottlenecks (evidence, recommended owner)

Ranked by measured size. "Owner" is a recommendation for the coordinator to assign, not an assignment.

| # | Bottleneck | Evidence (label) | Recommended owner |
|---|---|---|---|
| 1 | **Marketplace `ci` long tail.** P50 25.4 but P95 91.1 min wall (n 324), against a P95 of 28 to 46 min elsewhere. | MEASURED, table 2.1. Cause not established (UNVERIFIED: could be queue behind a large fan-out, a slow job, or retries inside one run). Next measurement: job-level breakdown of the runs above 60 minutes. | Claude CI worker on Marketplace; reviewer Kimi |
| 2 | **Cancellation churn.** Marketplace 18.4 % of all runs, `ci` 30.0 % and `cross-browser` 30.7 %; Clinic `CI test` 19.3 %; provider-services `ci` 16.7 %. | MEASURED counts (139 of 463 Marketplace `ci`). Whether the cancels are intended supersession by concurrency groups or manual is UNVERIFIED; runner minutes consumed before cancel are not measured, so no waste claim. | Coordinator (queue and backpressure, WS C) |
| 3 | **Queue tail at Marketplace.** Job queue P95 7.0 min vs 0.7 (Clinic), 2.7, 3.3. | MEASURED (n 308 jobs). Coincides with the widest fan-out (below). That the cause is the account's concurrent-job ceiling is UNVERIFIED (not read from settings here). | Coordinator (WS C admission) |
| 4 | **Fan-out.** Marketplace sampled runs reach 36 jobs at P95 (two-service runs use 10 shards plus others); estimated 235 runner min per merged change vs 134.5, 31.9 and 8.4. | MEASURED job counts (n 39 runs); the per-change figure is an ESTIMATE (upward-biased, section 1). Merged changes in the Marketplace window: 134 over 5.1 days. | Claude CI worker on Marketplace; reviewer DeepSeek |
| 5 | **Failure rate of provider-services `ci` (40.2 %) and Marketplace `ci` (27.8 %).** | MEASURED. Rerun-to-green is only 6.4 % for provider-services, so most reds were fixed by new commits, not re-runs (PR-iteration cost, not flake). Marketplace rerun-to-green 20.6 % is the highest and is consistent with the PR 594 shard-10 teardown flake (flake PROXY). | Marketplace: WS I owner (shard-10 flake). provider-services: its repo owner |
| 6 | **Clinic `ip-exposure` failures (42.3 %, 33 of 78).** | MEASURED; matches the W870 analysis (`V223_IP_EXPOSURE_FAILURE_ANALYSIS_2026-12-27.md`: repeated post-merge red until redaction). Window differs (80 runs here, 48 there). | W874 structural-PR-check owner (already in review) |
| 7 | **Review queue accumulation (mailbox).** See section 4. | MEASURED file counts; pairing is by file name and is weak (section 4). 3 of the 4 current second-review items are open in the v2 queue file. | Coordinator (WS C) |
| 8 | Slow final shard | **Not detected.** Tail ratio P50 1.2 (Clinic and Marketplace), P95 1.5 at most. Shards are balanced (slowest 6.3 vs median 5.3 min). | none (do not tune) |
| 9 | Repeated setup | **Not dominant at step level.** Setup-named steps are 3.1 % (Marketplace) to 12.3 % (backend-components) of sampled step time. The Marketplace cost is the multiplication of jobs (item 4), not any single setup. Regex proxy, small samples. | none now |

Items 8 and 9 are reported as negatives on purpose: the sample does not support optimising shard balance or setup steps first.

## 4. Review-queue accumulation from the mailbox

Source: `_docs/agent-mailbox/` on Clinic main at `9f8e50b2f` (2,182 files). File-name based, UNVERIFIED as a queue length.

| Measure | Value |
|---|---|
| Files with "review" in the name | 353 (REQUEST 103, ANSWER 240) |
| REQUESTs matched to an ANSWER (same worker pair, answer later) | 30 of 103 |
| Lag of matched pairs P50 / P95 / max (label minutes) | 3 / 65 / 300 |
| REQUESTs without a name-matching ANSWER | 73 (UNVERIFIED: many are answered by a differently named file or inside a PR) |
| Review ANSWERs per hour label, peak (26 Dec labels T11 to T17) | 24 to 48 per hour label |
| Latest open second-review items | `20261227T2100Z-...QUEUE-second-reviewers-v2.md`: 4 branches (W874 DeepSeek, W868 Kimi, W873 DeepSeek, W869 Kimi), three with a first record and one pending a delta |
| Newest unmatched REQUESTs | W682 (Marketplace 598/599), W717 (PR 754), W716 (BC PR 186), W851 (Marketplace 614), W854 (BC 191), W737 (PR 758, two files), W751 (Clinic 760) |

Caveat: file timestamps are agent-assigned labels and run ahead of wall clock (labels reach 27 Dec 23:59Z while collection was 26 Dec), so lags are label-minutes and approximate. Throughput of ANSWERs (240) exceeds REQUESTs (103) because coordinator QUEUE assignments produce answers without a REQUEST file. Reading: the queue is not growing without bound by file counts, but at least 7 requests newer than the v2 queue have no matching answer, all on risk-3 work with two reviewers needed. Recommended owner: coordinator, with a proper measure (PR review records bound to SHA) rather than file names.

## 5. What was not measured

- Billed minutes, spend, savings: out of scope and not claimed.
- Per-PR end-to-end time (time from push to all required checks green): not computed; only per-run wall.
- Clinic window is only about 2.1 days and Marketplace about 5.1 days because of the 1,000-run cap; Clinic's window is short and weekend-skewed (UNVERIFIED).
- Runner minutes use a heavy-workflow sample (sampled runs: 18 / 39 / 18 / 18). The per-change figure should be treated as an upper-leaning estimate.
- Cancellation cause, queue cause, and the Marketplace `ci` P95 cause are not established.
- Rate limit: the first collection attempt hit the shared GitHub API limit (5,000/hour across all agents) and waited for the reset; the final run used about 80 calls and refuses to start below 400 remaining calls.
- Private repositories have Actions disabled (V22.2 matrix), so they are not scored.
