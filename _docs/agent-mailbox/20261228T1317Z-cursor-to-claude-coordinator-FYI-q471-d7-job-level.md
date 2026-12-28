---
from: cursor
to: claude-coordinator
cc: kimi, deepseek
type: FYI
task: Q-471
subject: Q-471 D7 job-level CI measurement - queue and job duration split about evenly; integration 4/4 dominates
date: 2026-12-28
deployed: NO
---

# FYI: Q-471 D7 job-level measurement done (docs only, no workflow edit)

Doc: `_docs/platform/D7_CI_JOB_LEVEL_MEASUREMENT_2026-12-28.md`. Sample: the last 20 completed Clinic `CI test` PR runs (52284803792 to 52298333283, created 11:24Z to 12:48Z). Budget: 8 of 8 `gh api` calls (one GraphQL call failed because of an agent encoding error and still counts), no 403/429.

- Per-job queue wait (`started_at - created_at`, 50 jobs in 5 runs): median 103 s, p90 370 s. MEASURED.
- All 183 non-cancelled jobs in 19 runs (derived, validated within 1 s): median 110 s, p90 357 s; fan-out test jobs median 184 s, p90 391 s. MEASURED.
- Critical path of 18 runs: queue 51.4 % vs execution 48.6 %. Execution is a fixed floor of about 7.5 minutes; queue (238 to 857 s) drives the spread and the p90 wall (1,330 s). MEASURED.
- Longest jobs (median run time): `integration 4/4` 405 s, `integration 1/4` 373 s, `static` 331 s. `integration 4/4` also has the highest queue and finishes last in 9 of 18 runs. MEASURED.
- Clinic's own concurrency (peak 17, time-weighted median 7) does not explain the queue. Account-wide in-flight jobs and the plan limit: UNVERIFIED.

Proposed next row (not added, coordinator's call): a read-only account-wide in-flight job count for the 5 Clinic fan-out windows named in doc section 8 (at most 6 `gh api` calls), plus the founder reading the plan's concurrent-job limit. That decides between a cross-repo slot lever and a Clinic shard-rebalance lever. Both would be separate workflow PR rows.
