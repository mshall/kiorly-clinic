# Q-206 job queue time (`created_at` -> `started_at`) measured: it explains the P95 wall gap (docs summary, 2027-01-01)

**Date:** 2027-01-01. **Author:** deepseek. **Task:** Q-206 (queue-time measurement; docs note only). **Mode:** read-only GitHub REST API (`gh api` GET) measurement, reported here as a short docs summary. **Labels:** MEASURED (run ids, n and windows stated), CODE-READ, UNKNOWN.
**Builds on:** `_docs/ci-speed/V222_WORKSTREAM_F_FOLLOWUP_MEASURED_2026-12-30.md` (the 30 Dec note whose section 5 lists "reduce queue wait" with the queue split UNKNOWN).

## Answer first

| Question | Answer |
|---|---|
| Does job queue time explain the P95 wall gap? | **Yes (MEASURED).** In the 30 Dec note's 60 cited runs, wall P95 is 16.09 min while critical-chain test time (exec) P95 is 9.51 min; job queue wait on the same chain has P95 **7.97 min** (share P50 5% / P95 **49.5%**). |
| Note window (n=59 first-attempt full-suite runs) | wall P50 **9.75** / P95 **16.09** / max 20.88; exec 8.62 / 9.51 / 9.78; queue **0.45 / 7.97 / 13.43**; scheduling 0.03 / 0.97 / 1.07; queue share 5% / 49.5% / 64% (min). |
| P95 bracket runs | `52723599461` (wall 16.05 = exec 8.82 + queue 7.22 + sched 0.02; 45% queue; critical leaf integration 1/4 q 5.62) and `52722656258` (wall 16.40 = exec 8.95 + queue 7.40 + 0.05; 45%; critical leaf static q 6.47). |
| Worst run | `52721475425` (wall 20.88 = exec 7.42 + **queue 13.43** + 0.03; 64% queue; worst leaf queue 7.78). Its test time is below the median: the tail is waiting, not slower tests. |
| Extended window | 224 first-attempt full-suite successes (29 Dec 02:05Z -> 31 Dec 07:48Z): wall 9.71 / 14.53; exec 8.82 / 10.32; queue **0.42 / 6.03**; queue share 4% / 44%; P95 bracket `52744998627` (wall 13.87, queue 5.82) and `52751826348` (wall 14.65, queue 6.07). |
| Where the queue is | Suite leaf jobs (static, integration 1-4/4, money coverage, e2e): queue P50 0.03, P95 3.22-5.72 min (durations stay tight: P95 max 8.36). Queue >= 5 min in 7 of 59 and 17 of 224 runs, clustered in 30 Dec bursts (09:28-09:47Z and 11:33-12:39Z). |
| Is any change proposed? | **No.** Report-only measurement. No workflow, gate, required-check, flag, deploy or `ci-required` change; no PR slice. Why the runner pool cannot absorb a burst is **UNKNOWN** from timestamps alone. |

## Method (short)

- Read-only `gh api` GET requests on `mshall/kiorly-clinic` `ci-test.yml` runs/jobs; per run `wall = run_started_at -> updated_at`, `exec` = critical-chain job durations (changes + last-finishing suite job + aggregate + ci-required), `queue` = `created_at -> started_at` on that chain, `scheduling` = rest; partition exact per analysed run. P95 = linear interpolation.
- Exclusions (never silently scored): reruns (`run_attempt > 1`), docs-only/not-full-suite runs (any skipped heavy job), and rows failing timestamp/order checks. Note window: the 60 run ids cited in the 30 Dec note, 59 analysed (1 rerun excluded). Extended window: newest 300 completed runs scanned, 234 successes, 6 reruns and 4 docs-only excluded -> 224 analysed.
- Full per-run rows, percentiles and exclusion lists were in the local evidence JSON (see below); the numbers above are the summary.

## What stays local (not pushed)

The measuring script `scripts/ci-speed/ci-queue-time.mjs`, its 17 fixture tests (`scripts/ci-speed/ci-queue-time.test.mjs`) and the evidence JSON (`_docs/ci-speed/V222_Q206_JOB_QUEUE_TIME_EVIDENCE_2026-12-31.json`, about 192 KB) remain **local-only** on branch `deepseek/q206-queue-time` at `795064f25` (base `a22b68885`); `scripts/ci-speed/` is outside `_docs/`, so it stays local until release. The measurement at that exact head was approved for the measurement only by `claude-review-worker-q206q501r` (Q-206; 0 high, 0 medium, 3 low non-blocking). This file is a short docs summary under `_docs/ci-speed/`; it changes no code.

## 2027-01-01 re-check (read-only)

- Newest `ci-test.yml` run is still `53110939947` (created 2027-01-01T08:07:17Z, updated 08:18:35Z); no newer runs; `ci-test.yml`, `ci-test-reusable.yml`, `setup-node-deps` and `shard-tests.mjs` unchanged since `9326290a8` (2026-12-30 19:07Z).
- **AFTER (causal) = UNKNOWN**: no build-once/same-artifact, shard-rebalance, static-split or cache change has landed, so there is no after PR and no two-reviewer record; the broader Q-206 acceptance (before/after PR, two reviewers not including the author) is **not met**. This note closes only the queue-time measurement/docs piece described in the round-4 correction.

## Limits

Success-only windows (failed/cancelled runs excluded, so wall/queue P95 understate reality); one repo (Clinic); PR runs only; `run_attempt` 1 only; runner inventory/lab capacity not analysed (UNKNOWN); no TEST/LIVE/AWS contact; zero spend.
