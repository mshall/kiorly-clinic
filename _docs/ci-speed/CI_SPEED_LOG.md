# CI speed log (daily review, Decision 12 Option E)

## 2026-12-23 00:27Z - first entry - Phase A (measure and report only)

Phase A: #465 merged (ae689c65, 23 Dec 00:15Z); `SEPARATION VERIFIED on TEST` is not in the mailbox yet. No workflow changed, nothing selective enabled.
Previous reference: CI_BASELINE_2026-12-22.md (about 80 minutes earlier).

### Primary CI wall time, minutes (MEASURED, gh, completed success+failure runs, main = push, up to 20; PR up to 10)
Runner min = P50 of summed job durations (latest attempt). Queue = job created to started.

| Repo | side | n | P50 | P95 | max | runner min | queue P50/P95 | failed | reruns |
|---|---|--:|--:|--:|--:|--:|---|--:|--:|
| marketplace | main | 19 | 36.1 | 63.2 | 71.7 | 119.9 | 0.12/1.24 | 6 | 1 |
| marketplace | PR | 9 | 19.4 | 26.5 | 28.6 | 149.4 | 0.12/1.54 | 6 | 1 |
| provider-services | main | 19 | 20.1 | 23.9 | 33.1 | 33.5 | 0.12/0.41 | 19 | 0 |
| provider-services | PR | 10 | 18.0 | 23.9 | 26.1 | 32.7 | 0.12/0.35 | 10 | 0 |
| clinic | PR | 9 | 21.8 | 27.6 | 27.9 | 21.5 | 0.07/0.19 | 0 | 0 |
| account | main / PR | 19 / 8 | 9.0 / 9.7 | 18.4 / 10.1 | 19.0 / 10.1 | 14.3 / 14.7 | P95 4.11 / 0.48 | 2 / 0 | 0 / 1 |
| pharmacy | main / PR | 20 / 10 | 10.1 / 9.4 | 19.1 / 13.8 | 22.0 / 15.1 | 13.8 / 12.3 | P95 2.94 / 1.83 | 2 / 1 | 0 / 0 |
| lab | main / PR | 19 / 9 | 10.2 / 8.1 | 14.1 / 12.2 | 15.0 / 12.7 | 15.7 / 14.7 | P95 2.38 / 1.11 | 3 / 2 | 1 / 2 |
| radiology | main / PR | 20 / 10 | 7.8 / 7.8 | 14.2 / 10.4 | 15.8 / 10.9 | 7.6 / 7.5 | P95 4.15 / 0.70 | 0 / 1 | 0 / 0 |
| dental | main / PR | 20 / 10 | 5.8 / 5.3 | 7.8 / 6.0 | 10.3 / 6.0 | 5.6 / 5.1 | P95 1.21 / 0.29 | 1 / 0 | 0 / 0 |
| workspace | main / PR | 18 / 10 | 1.4 / 1.3 | 1.6 / 1.7 | 1.7 / 1.8 | 1.6 / 1.6 | P95 0.33 / 0.32 | 0 / 0 | 0 / 0 |
| backend-components | main / PR | 20 / 10 | 2.7 / 2.7 | 3.4 / 4.4 | 5.8 / 5.2 | 5.4 / 5.4 | P95 0.37 / 0.58 | 0 / 0 | 0 / 0 |
| ui-components | main / PR | 7 / 9 | 1.6 / 1.2 | 14.1 / 6.2 | 17.7 / 6.2 | 1.8 / 1.7 | P95 8.22 / 3.40 | 0 / 1 | 0 / 0 |

The baseline used p90 and counted cancelled runs; this log uses P95 and excludes them, so compare P50 only. No P50 change can be attributed to any change (none made).

### Two-service watch (marketplace, MEASURED, run 51202745982, head bd7c8eaa, n=1)
- Wall 15.1 min, 34 jobs, 154.3 runner minutes, all green. Pre-separation run 51117148588: wall 18.4 min (baseline doc), 24 jobs, 149.4 runner minutes. Single runs, not a distribution. The "about 45 min" figure in the job prompt is not that run's wall time.
- two-service-prepare 0.1 min (cache hit). Shards (min): 6.3, 7.1, 4.3, 7.7, 5.4, 7.4, 7.8, 4.1, 5.9, 8.2; max/mean 8.3/6.5 = 1.27. Aggregate 0.1 min, ended at minute 9.2 of the job timeline: NOT the critical path.
- Critical path: api-integration (4), 10.1 min, then ci-required. api-integration max/mean 10.1/6.3 = 1.60.
- Runner waiting: api shards were created at minute 2.1 and started between 3.6 and 7.1; peak concurrency observed in this run 19. Inference (not proven): the account 20-job limit of GitHub Free.
- two-service is still not in ci-required (needs green twice on main).

### Finding: no main CI run for the separation merge (MEASURED)
ae689c65 has no `ci` run, only Deploy to kx-test runs. Its squash body carries the CI skip token on lines inherited from three branch commits. The merge tree (aca6eb87) equals the tested PR head tree, so the content passed run 51202745982, but the full suite did not run on main (Decision item 6). Deploy 51206629668 failed at checkout; 51207107870 was in progress at measurement time.

### Item 12 report
- Before/after P50/P95: no change applied. Merge-readiness time: not measured this run (needs PR timeline data).
- Full-suite execution: 100% of measured PR runs; legitimately skipped runs 0; runner minutes saved 0.
- Cache hit: 1/1 two-service-prepare in run 51202745982 (no rate yet). Shard imbalance: 1.27 two-service, 1.60 api-integration.
- Flaky rate: not isolated; reruns are in the table. Contract failures: none (no contract suite yet). Real integration failures: the /pay 404 on head 71969ea0 (mailbox row 4 review). Missed regressions: none known. Classification accuracy: n/a (no classifier).

### Remaining improvements (ESTIMATE, none applied in Phase A)
1. Duration-based api-integration shard rebalance: about 3 min off the critical path.
2. Provider-services `integration` (18.5 min, 95% of wall, baseline): shard it, up to about 8 min.
3. Fewer simultaneous jobs or benchmarked shard counts to cut runner waiting: 1 to 3 min.
4. Shared setup action costs 34 to 59 s per two-service shard (MEASURED): prebuilt artifact, under 1 min.
Reliability: provider-services failed 29/29 sampled runs (baseline: mostly no-copies); owner ab6e41e2.
