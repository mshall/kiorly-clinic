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

## 2026-12-24T00:37Z - daily review 2 - Phase A (measure and report only)

Phase A: `SEPARATION VERIFIED on TEST` is still not posted in the mailbox. This review changed no workflow. All numbers are MEASURED with gh unless marked ESTIMATE. Previous reference: 23 Dec 00:27Z.

### Decision 12 conflict to record (needs coordinator note)
- Marketplace PR #497 (`ec8214e6`, merged 23 Dec 21:55Z, W68) makes web-only PRs skip api-integration and two-service. It cites the founder directive of 24 Dec section 5 (affected checks "where safe").
- Decision 12 allows no selective execution before the Phase C proof (7 days and 30 PRs). That comparison has not been run for this rule.
- Not reverted by this job. Mitigations seen in the PR and workflow: push to main stays full, unknown or mixed paths stay full, 23-case fixture test. Missing: a record that the 24 Dec directive supersedes the Phase C gate for web-only, and a per-skip miss check.

### Primary CI wall minutes (main = push, up to 20; PR up to 10; success+failure)
| Repo | main P50 before > now | main P95 before > now | PR P50 before > now | PR P95 before > now | runner min P50 main / PR |
|---|---|---|---|---|---|
| marketplace | 36.1 > 25.6 | 63.2 > 45.0 | 19.4 > 23.9 | 26.5 > 36.4 | 163.7 / 152.3 |
| provider-services | 20.1 > 30.2 | 23.9 > 53.2 | 18.0 > 18.4 | 23.9 > 35.2 | 26.1 / 21.8 |
| clinic | n/a (see note) | n/a | 21.8 > 12.2 | 27.6 > 21.8 | 15.1 (deploy, old) / 30.8 |
| account | 9.0 > 9.1 | 18.4 > 18.3 | 9.7 > 9.7 | 10.1 > 69.4 | 14.7 / 15.5 |
| pharmacy | 10.1 > 11.2 | 19.1 > 19.0 | 9.4 > 12.4 | 13.8 > 45.5 | 13.9 / 13.4 |
| lab | 10.2 > 10.9 | 14.1 > 15.1 | 8.1 > 12.7 | 12.2 > 57.4 | 15.4 / 14.9 |
| radiology | 7.8 > 7.8 | 14.2 > 19.3 | 7.8 > 15.7 | 10.4 > 70.3 | 6.7 / 7.1 |
| dental | 5.8 > 5.9 | 7.8 > 12.4 | 5.3 > 10.2 | 6.0 > 57.8 | 5.6 / 5.5 |
| workspace | 1.4 > 2.2 | 1.6 > 4.9 | 1.3 > 3.1 | 1.7 > 5.3 | 1.6 / 1.6 |
| backend-components | 2.7 > 11.1 | 3.4 > 111.5 | 2.7 > 10.5 | 4.4 > 19.9 | 5.4 / 5.6 |
| ui-components | 1.6 > 5.1 | 14.1 > 17.7 | 1.2 > 11.4 | 6.2 > 86.8 | 1.8 / 1.7 |

- Small repos: runner minutes are flat while wall time grew, and job queue P95 is high (radiology PR 41.2, dental PR 47.2, ui-components PR 62.4, account PR 23.4 min). Inference: the shared 20-job account cap (risk R1). No concurrency sample was taken in this run.
- Clinic main: last 20 "Deploy to AWS" runs date from 14 to 16 Dec, so they are not comparable.
- Windows differ between repos and overlap the previous sample on quiet repos. No change is attributed to any single PR.

### Merge readiness
- Head push to all checks green, first attempt (P50 / P95 min): marketplace 24.1 / 46.4 (n=11), provider 25.9 / 46.1 (n=15), clinic 13.1 / 25.6 (n=16), workspace 3.1 / 5.3 (n=16).
- PR created to merged, last 24 h, collector (P50 / P95 min): marketplace 76.4 / 565.4 (n=33), provider 47.7 / 1115.7 (n=33), clinic 22.0 / 320.8 (n=55).
- Target "normal PR P95 <= 8 min" is NOT met (marketplace PR P95 36.4).

### Two-service watch (20 green main runs, marketplace)
- Shard max P50 9.2 / P95 13.0 min; imbalance (max/mean) P50 1.39 / P95 1.70; prepare P50 0.1 / P95 3.6 min (cache hit rate not counted).
- Shard step medians: provider-flow suites 309 s, shared setup 44 s, containers 16 s, provider restore 6 s.
- Last job to finish: api-integration 8 of 20, SEO audit + Lighthouse 8 of 20, two-service 4 of 20. SEO audit median 12.7 min is now co-critical.
- api-integration max P50 8.9 / P95 11.5 min. In the 11 runs after the duration refresh (#489) the median imbalance is 1.37; per-shard medians span 5.0 to 7.3 min.
- two-service is still not in ci-required.

### Item 12
- Full-suite execution: 10 of 11 marketplace PR runs since #497 did not skip (includes failed and cancelled runs). Legitimately skipped: 1 (run 51452969506, web-only; also mobile).
- Runner minutes saved: about 126 on that run (ESTIMATE: PR P50 152.3 minus 26.3 actual).
- Flaky rate: not isolated. PR reruns: marketplace 2/10, account 3/10, lab 2/10.
- Contract failures: none seen in the inspected runs. Real integration failures: two-service shards 1, 2, 10 failed in run 51459995981 (w108/pay-e2e, cause not read; branch later green, 51469221064). Runs 51459911088 and 51454442988 failed at checkout.
- Provider-services main: 5 of 20 failed (previous 19 of 19); the 3 inspected failed in the no-copies guard.
- Missed regressions: none known. Classification accuracy: fixture test only; real accuracy not measured.
- Audit (R2/R3): no non-ok finding in the 11 repos listed. R4: no run older than 60 min in progress at check time.

### Applied this run
Nothing. ci.yml is under active work by other owners, and a further api-integration rebalance is worth about 1 min at most (ESTIMATE) while SEO audit is co-critical.

### Remaining improvements (ESTIMATE)
1. SEO audit + Lighthouse (12.7 min): split or shard it with the same pages and assertions, 3 to 5 min off main wall time.
2. Provider-services `integration` (18.0 min main median): shard behind an aggregate with the same check name, up to 8 min. Owner: provider separation.
3. Account-cap waiting: benchmark fewer shard counts; take the 60-minute concurrency sample on a busy hour.
4. Cancel superseded runs is already on; no action.

## 2026-12-25T00:35Z - daily review 3 - Phase A (measure and report only)

Phase A: no actual `SEPARATION VERIFIED on TEST | evidence` posting found in the mailbox (only conditional mentions). No workflow changed. MEASURED with gh unless marked ESTIMATE. `[creative-tools]` not applicable: no UI/UX or design work.

### Primary CI wall minutes (main = push, up to 20; PR up to 10; success + failure; "before" = 24 Dec review)
| Repo | main P50 | main P95 | PR P50 | PR P95 | runner min P50 main / PR |
|---|---|---|---|---|---|
| marketplace | 25.6 > 36.6 | 45.0 > 97.2 | 23.9 > 35.5 | 36.4 > 74.1 | 117.7 / 69.2 |
| provider-services | 30.2 > 25.4 | 53.2 > 47.0 | 18.4 > 18.7 | 35.2 > 24.8 | 22.1 / 21.5 |
| clinic (CI test) | n/a | n/a | 12.2 > 9.2 | 21.8 > 28.0 | n/a / 33.8 |
| account | 9.1 > 12.5 | 18.3 > 27.3 | 9.7 > 12.8 | 69.4 > 34.1 | 14.8 / 14.9 |
| pharmacy | 11.2 > 17.5 | 19.0 > 35.8 | 12.4 > 15.0 | 45.5 > 19.6 | 14.9 / 15.0 |
| lab | 10.9 > 14.2 | 15.1 > 28.4 | 12.7 > 12.9 | 57.4 > 15.9 | 16.9 / 18.2 |
| radiology | 7.8 > 11.1 | 19.3 > 26.8 | 15.7 > 19.5 | 70.3 > 25.8 | 7.2 / 7.2 |
| dental | 5.9 > 9.4 | 12.4 > 23.1 | 10.2 > 10.2 | 57.8 > 18.4 | 5.8 / 5.8 |
| workspace (ci-library-selftest) | 2.2 > no push run sampled | 4.9 > n/a | 3.1 > 0.7 (n=7) | 5.3 > 1.5 | n/a / 0.2 |
| backend-components | 11.1 > 10.3 | 111.5 > 31.5 | 10.5 > 8.6 | 19.9 > 23.9 | 6.4 / 6.8 |
| ui-components | 5.1 > 13.1 | 17.7 > 38.7 | 11.4 > 8.5 | 86.8 > 11.8 | 2.0 / 2.0 |

- Windows are short (marketplace PR: 7.5 h) and overlap; no change is attributed to a single PR.
- Runner minutes are down or flat while several wall times grew. Live sample 00:31Z: 17 running, 21 queued, headroom 3 of 20; 9 marketplace jobs queued over 10 min, oldest 18.6 min. Inference: the shared 20-job account cap (R1) drives the wall time.
- Marketplace job queue (min) P50 / P95: PR 6.7 / 27.7, main 2.6 / 32.6.
- Merge readiness, PRs merged in the last 24 h, created to merged P50 / P95 (min): marketplace 80.6 / 300.6 (n=41), provider 29.9 / 330.8 (n=49), clinic 23.0 / 56.8 (n=48), workspace 12.9 / 455.4 (n=48). Push to all checks green: marketplace 52.9 / 86.6 (n=14), provider 19.2 / 35.6, clinic 10.5 / 30.1, workspace 2.9 / 4.7 (method counts every check, may differ from 24 Dec).
- Target "normal PR P95 <= 8 min" NOT met.

### Two-service watch (marketplace)
- Main, 20 runs: shard max P50 6.0 / P95 9.7 min, imbalance P50 1.3 / P95 1.4; prepare 0.1 / 0.3 min; api-integration max 5.2 / 8.3 min.
- Last job to finish: two-service 14 of 20 main runs and 5 of 10 PR runs. Shard duration is 6 min inside a 36 min wall, so waiting dominates, not shard length (inference).
- Shard step medians: provider-flow suites 215 s, shared setup 44 s, containers 16 s, provider restore 6 s.
- two-service is still not in `ci-required`.

### Findings that need action
1. **PR 547 merged before two-service finished.** Created 22:39:44Z, `ci-required` green 22:50:02Z, merged 22:51:09Z with shards still running; the run was then cancelled and `two-service` reports failure (run 51679916042). The merge rule requires it green on the exact head. Main run 51681445825 then failed shard 8 (`pay-claim.int.spec.ts` E04b); the next success on main was 51684231302.
2. **Selective execution is live before the Phase C proof.** #497 (W68) and #509 (W149, merged 24 Dec 05:31Z) skip or narrow api-integration and two-service on PRs. Decision 12 section 9 needs 7 days and 30 PRs of comparison first. Main stays full. Founder row added (CI-12C).
3. **growth-performance p95 budget failed main twice** (runs 51656959379 after a web-only PR 545 that skipped it; 51615457428 after PR 533 that ran it in full and passed). Timing test, flaky suspect, not a proven classifier miss. Added to the flaky register.

### Item 12 (successful and failed runs, cancelled excluded)
- Full-suite execution: two-service ran on 5 of 10 marketplace PR runs (50%), 20 of 20 main runs. Skipped or partial: 5.
- Runner minutes saved: about 390 on those 5 PR runs (ESTIMATE: full-run mean 108 minus partial mean 30).
- Cache: two-service-prepare P50 0.1 min (hit rate not counted). Imbalance: two-service 1.3, api-integration 1.3.
- Flaky rate: not isolated; 2 suspects above. Marketplace main 4 of 20 failed, 3 reruns. Audit: 0 jobs without timeout-minutes (116 workflows), 1 unattended workflow without concurrency; no stuck run; superseded and retry proxies below alert levels.
- Contract failures: no contract suite yet. Real integration failures: E04b above. Missed regressions: none proven. Classification accuracy: fixture tests only, not measured on real PRs.
- workspace `architecture` failed 7 of 10 PR and 9 of 20 main runs (cause not read).

### Applied this run
Nothing. The bottleneck is runner waiting, and `ci.yml` had active owners (aa724 shard rebalance after #509). Collector row and dashboard updated.

### Remaining improvements (ESTIMATE)
1. Fewer concurrent jobs per marketplace PR (benchmark 10 vs 6 to 8 two-service shards): may cut queue time, to be measured first.
2. Provider-services `integration` (13.6 min P50, the longest job): shard behind the same check name, up to about 6 min.
3. Make merge tooling wait for `two-service` (or add it to `ci-required` after coordinator sign-off): quality, not speed.
4. SEO audit + Lighthouse (10.5 min P50 on main): split, 3 to 5 min when runners are free.

## 2026-12-26T00:30Z - daily review 4 - Phase A (formal), Phase C recorder collecting

`SEPARATION VERIFIED on TEST | evidence` is still not posted, so the formal phase stays A. The Phase C shadow-comparison recorder (W495, marketplace PR 568) is running; its clock started 2026-12-25T07:17:35Z. Nothing was applied by this review. MEASURED with gh unless marked ESTIMATE. `[creative-tools]` not applicable: no UI/UX or design work.

### CI wall minutes, primary workflow (success + failure; main = push up to 20, PR up to 10; before = review 3)
| Repo | main P50 | main P95 | PR P50 | PR P95 | runner min P50 main / PR | merge ready P50 / P95 (n) |
|---|---|---|---|---|---|---|
| marketplace | 36.6 > 22.0 | 97.2 > 96.7 | 35.5 > 6.2 (see note) | 74.1 > 13.8 | 120.1 / 104.5 | 65.9 / 412.2 (29) |
| provider-services | 25.4 > 20.4 | 47.0 > 29.5 | 18.7 > 17.2 | 24.8 > 21.0 | 26.3 / 25.9 | 22.4 / 53.4 (28) |
| clinic (CI test) | n/a | n/a | 9.2 > 8.0 | 28.0 > 10.8 | n/a / 34.7 | 24.0 / 222.4 (61) |
| account | 12.5 > 13.4 | 27.3 > 27.3 | 12.8 > 11.6 | 34.1 > 20.3 | 14.8 / 14.8 | 15.2 / 1926 (5) |
| pharmacy | 17.5 > 13.9 | 35.8 > 20.5 | 15.0 > 12.2 | 19.6 > 14.7 | 16.6 / 17.1 | 17.5 / 812 (23) |
| lab | 14.2 > 13.6 | 28.4 > 29.6 | 12.9 > 12.2 | 15.9 > 19.5 | 20.0 / 20.2 | 17.8 / 1186 (17) |
| radiology | 11.1 > 10.9 | 26.8 > 26.8 | 19.5 > 11.6 | 25.8 > 14.1 | 6.7 / 7.7 | 14.6 / 1336 (10) |
| dental | 9.4 > 9.5 | 23.1 > 23.1 | 10.2 > 9.2 | 18.4 > 11.5 | 5.9 / 5.5 | 12.6 / 56.8 (7) |
| workspace (architecture) | n/a > 1.6 | n/a > 3.0 | n/a > 1.9 | n/a > 4.0 | 1.8 / 1.9 | 9.7 / 87.0 (28) |
| backend-components | 10.3 > 7.1 | 31.5 > 16.7 | 8.6 > 3.4 | 23.9 > 7.8 | 7.0 / 7.2 | 21.6 / 109.1 (29) |
| ui-components | 13.1 > 8.4 | 38.7 > 26.3 | 8.5 > 7.2 | 11.8 > 11.8 | 2.1 / 1.9 | 7.9 / 15.1 (6) |

- Runner queue collapsed: marketplace job queue P50 / P95 was 6.7 / 27.7 (PR) and 2.6 / 32.6 (main); now 0.1 / 2.7 and 1.1 / 23.3. Inference: less load on the shared 20-job account cap (risk R1), not a workflow change. Main P95 is still long.
- Note on marketplace PR P50 6.2: the sample mixes reruns (timed from the rerun start) and early failures. Successful first-attempt runs: 6.2 (selective), 10.7, 12.4, 14.2 min (n=4). Target "normal PR P95 <= 8" NOT met.
- Merge readiness is created-to-merged for PRs merged since 2026-12-25T00:35Z; long P95 values include PRs left open and are not CI time. P95 on n < 10 is indicative only.
- Workspace rows use a different workflow from review 3, so there is no before value.

### Two-service watch (marketplace)
- Main 20 runs: shard max P50 5.9 / P95 6.8 min (was 6.0 / 9.7), imbalance P50 1.3, prepare 0.1 / 0.2, api-integration max 5.3 / 5.6 (was 5.2 / 8.3).
- Last job to finish: SEO audit + Lighthouse 11 of 20 main runs (10.8 min P50, the longest job), two-service 9 of 20. PR: two-service 5 of 10. SEO audit is now the main-run critical path.
- two-service is still not in the `ci-required` needs list.

### Phase C counters (stats.mjs on branch phase-c-ledger)
0.72 of 7 days; 12 PRs recorded, 9 narrowed, 8 of 30 compared (all against the main run, 0 shadow runs, 0 added minutes); missed failures 0 confirmed, 0 open; 2 false-positive selection candidates (PR 565: playwright-hermetic, site-audit); accuracy 1.0 on n=8 (too small to claim); classes below minimum: ui, api, database, financial, security. Not ready for coordinator review.

### Failures and flakiness
- Marketplace main 2 of 20 failed: 51770437326 (shard 10/10, `lab-correction-wallet.int.spec.ts` suite failed to run, pg `Socket` TypeError with 97 of 97 tests passing; flaky suspect, FL-13) and 51724767930 (`growth-performance.int.spec.ts` p95 122 ms against 80 ms, FL-11 again). Later main runs passed.
- PR 51832853391: `engagement.int.spec.ts` NT-01 failed once in two-service (not classified).
- PR failures marketplace 3 of 10 with 3 reruns in the sample; provider-services 0 of 20 main and 0 of 10 PR; contract failures: none seen in the sample (no consumer contract suite yet).

### Item 12
- Full-suite execution: two-service ran on 7 of 10 marketplace PR runs (was 5 of 10), 20 of 20 main. Of the 3 without it, 2 failed early; 1 was a successful selective run (39 runner min against about 106 for full runs: about 67 saved, ESTIMATE).
- Cache hit rate: not measured. Shard imbalance 1.3. Missed regressions: 0 recorded.
- Collector rows for 26 Dec and dashboard updated.

### Applied this run
Nothing.

### Remaining improvements (ESTIMATE)
1. SEO audit + Lighthouse: split into two jobs with the same pages and assertions, 3 to 5 min off the marketplace main wall. Marketplace owner; `ci.yml` has had several active lanes.
2. Provider-services `integration` (16.9 min P50 main, 14.3 PR; other jobs about 2 min): shard behind the same check name, about 6 to 8 min. Owner: provider separation.
3. growth-performance p95 test: move to a lane less sensitive to shared runners without changing the threshold (owner: marketplace).
4. Require two-service on the exact head in merge tooling, or add it to `ci-required` after coordinator sign-off (quality, not speed).
