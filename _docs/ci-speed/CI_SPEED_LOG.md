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

## 2026-12-27T00:31Z - daily review 5 - Phase A (formal), Phase C recorder collecting

`SEPARATION VERIFIED on TEST | evidence` is still not posted, so the formal phase stays A. No workflow changed by this review. MEASURED with gh unless marked ESTIMATE. `[creative-tools]` not applicable: no UI/UX or design work.

### CI wall minutes, primary workflow (success + failure; main = push, up to 20; PR up to 10; before = review 4)
"new" = runs in the sample created after review 4 (main/PR). Small "new" means the window did not move; do not read it as change.
| Repo | main P50 | main P95 | PR P50 | PR P95 | PR runner min P50 | new main/PR | merge ready P50 / P95 (n) |
|---|---|---|---|---|---|---|---|
| marketplace | 22.0 > 25.5 | 96.7 > 45.9 | 6.2 > 11.1 | 13.8 > 15.3 | 105.8 | 20/10 | 32.7 / 104.4 (41) |
| provider-services | 20.4 > 19.6 | 29.5 > 29.4 | 17.2 > 19.4 | 21.0 > 24.6 | 22.7 | 9/10 | 22.8 / 53.1 (10) |
| clinic (CI test) | no push runs | n/a | 8.0 > 10.2 | 10.8 > 14.9 | 37.2 | 0/10 | 14.1 / 79.2 (75) |
| account | 13.4 > 12.9 | 27.3 > 27.3 | 11.6 > 10.6 | 20.3 > 13.0 | 14.9 | 2/3 | n=2 |
| pharmacy | 13.9 > 13.9 | 20.5 > 20.5 | 12.2 > 12.2 | 14.7 > 14.7 | 17.1 | 0/0 | n=0 |
| lab | 13.6 > 13.8 | 29.6 > 29.6 | 12.2 > 12.1 | 19.5 > 19.5 | 19.9 | 1/1 | n=1 |
| radiology | 10.9 > 10.9 | 26.8 > 26.8 | 11.6 > 11.4 | 14.1 > 13.9 | 7.7 | 1/1 | n=1 |
| dental | 9.5 > 9.5 | 23.1 > 23.1 | 9.2 > 9.2 | 11.5 > 11.5 | 5.6 | 1/1 | n=1 |
| workspace (architecture) | 1.6 > 2.0 | 3.0 > 3.9 | 1.9 > 2.7 | 4.0 > 4.6 | 1.7 | 20/10 | 33.0 / 108.8 (6) |
| backend-components | 7.1 > 5.9 | 16.7 > 12.3 | 3.4 > 4.6 | 7.8 > 8.1 | 7.8 | 20/10 | 25.0 / 92.2 (23) |
| ui-components | 8.4 > 7.8 | 26.3 > 26.3 | 7.2 > 6.9 | 11.8 > 11.6 | 2.0 | 1/1 | n=1 |

- Marketplace PR P50 6.2 in review 4 mixed early failures; successful first attempts then were 6.2 to 14.2 (n=4). Now 11.1 (n=8). No regression is claimed.
- Against baselines: marketplace about 45 min before separation, now 25.5 main / 11.1 PR; Clinic CI test about 25 min, now 10.2 PR.
- Target "normal PR P95 <= 8 min" NOT met: marketplace 15.3, clinic 14.9, provider 24.6.
- Job queue P50 / P95 (min): marketplace main 1.5 / 11.5, PR 0.1 / 3.4; no other repo above P95 12.
- Cancelled among the last 30 completed marketplace runs: main 10, PR 9 (supersede drain at work).

### Two-service watch (marketplace)
- Main: shard max P50 5.9 / P95 6.2 (was 5.9 / 6.8), imbalance 1.2 (was 1.3); api-integration max 5.7 / 5.9. PR: shard max 6.1 / 6.3, imbalance 1.3.
- Last job to finish on main: SEO audit + Lighthouse 10 of 20 (10.7 min P50). It is still the main critical path.
- two-service is still not in the `ci-required` needs list.

### Phase C (stats.mjs on phase-c-ledger)
1.72 of 7 days; 40 PRs recorded, 34 narrowed, 26 of 30 compared (all against main runs); missed 0 confirmed, 1 open candidate; false-positive selections 2; accuracy 0.962 (n=26); class below minimum: api. Not ready.
- The open candidate is PR 594: W864 and Kimi (independent) found a two-service teardown flake, not a selection error (mailbox 20261226T1742Z, 20261226T1753Z). PR 616 fixes the shard 10 teardown. The ledger entry still shows open: triage with `stats.mjs triage` is owed by the recorder owner.
- Runner minutes saved on the 18 comparisons recorded since review 4: about 437 (ESTIMATE: full main run minus PR run; 5 PRs saved over 20 min each).

### Failures and flaky suspects
- Marketplace main 4 of 20 failed; later main runs passed. (a) 52010210729 api-integration (1): growth-performance suite failed because `npm run build:public` inside the test exited non-zero with output hidden (stdio ignore), then afterAll threw on an undefined handle. (b) 51957983111: growth-performance attribution p95 budget (FL-11 again; PR 603 open adds p50/p95 logging). (c) 51967711466: engagement NT-01 (known; PR 609 added diagnostics). (d) 51946598501: Lighthouse performance 0 with LCP 0 ms (no paint measured; runner suspect, UNVERIFIED).
- backend-components: `correlation.unit.spec.ts` flake, confirmed cause: the random UUID can contain "bad" (main 51990232702). Fix flagged as a separate task. PR failure 52024928285 is a real module-boundary guard finding, not a flake.
- marketplace PR 2 of 10 failed (lint/unit, gitleaks). provider-services main 0 of 20.
- Deploy to kx-test failures since review 4: 0 of 36 runs sampled.

### Item 12
- Full-suite execution: two-service shards ran on 7 of 10 marketplace PR runs, 20 of 20 main.
- Legitimately skipped: 34 of 40 recorded PRs narrowed something (ledger).
- Cache hit rate: not measured. Contract failures: none seen (no consumer contract suite). Real integration failures: none confirmed. Missed regressions: 0 confirmed.
- Not measured this run: provider preparation, dependency install, Prisma generate/migrate, DB init, provider restarts, jest time per suite, artifact handling, agent waiting and blocked time.
- Open PRs: marketplace 5, backend-components 4, clinic 4, all others 2 or fewer. No congestion (rule threshold 10).
- Collector: 17 repo rows added for 27 Dec, dashboard updated, no error reported.

### Applied this run
Nothing to workflows. ci.yml has active V22.2 / V22.3 lanes.

### Remaining improvements (ESTIMATE)
1. Fix the flakes first (growth-performance, its hidden build step, correlation spec): 4 of 20 marketplace main runs failed on suspects.
2. Provider-services `integration` (17.5 min P50 main): run its 4 shards as parallel jobs behind the same aggregate, about 7.6 to 4.6 min integration wall (V22.2 Workstream B design; owner: provider).
3. SEO audit + Lighthouse: split with the same pages and assertions, 3 to 5 min off marketplace main.
4. Add two-service to `ci-required` after coordinator sign-off (quality, not speed).

## 2026-12-28T00:40Z - daily review 6 - Phase A (formal), Phase C recorder collecting

`SEPARATION VERIFIED on TEST | evidence` is still not posted, so the formal phase stays A. No workflow changed by this review. MEASURED with gh unless marked ESTIMATE. `[creative-tools]` not applicable: no UI/UX or design work.

### CI wall minutes, primary workflow (success + failure; main = push up to 20, PR up to 10; before = review 5)
| Repo | main P50 | main P95 | PR P50 | PR P95 | runner min P50 main / PR | new main/PR | merge ready P50 / P95 (n) |
|---|---|---|---|---|---|---|---|
| marketplace | 25.5 > 23.7 | 45.9 > 68.0 | 11.1 > 15.7 | 15.3 > 31.8 | 127.1 / 111.1 | 20/10 | 76.6 / 318.6 (59) |
| provider-services | 19.6 > 19.6 | 29.4 > 25.5 | 19.4 > 17.4 | 24.6 > 26.0 | 28.9 / 29.6 | 12/10 | 61.6 / 230.9 (10) |
| clinic (CI test) | no push runs | n/a | 10.2 > 12.0 | 14.9 > 16.9 | n/a / 34.5 | 0/10 | 28.8 / 326.8 (54) |
| account | 12.9 > 12.7 | 27.3 > 27.3 | 10.6 > 10.6 | 13.0 > 13.6 | 15.3 / 15.0 | 1/1 | n=1 |
| pharmacy | 13.9 > 13.3 | 20.5 > 20.0 | 12.2 > 11.4 | 14.7 > 14.6 | 16.0 / 17.9 | 1/1 | n=1 |
| lab | 13.8 > 14.1 | 29.6 > 29.6 | 12.1 > 12.1 | 19.5 > 16.8 | 19.2 / 19.4 | 1/1 | n=1 |
| radiology | 10.9 > 10.9 | 26.8 > 26.8 | 11.4 > 11.4 | 13.9 > 13.9 | 7.0 / 7.7 | 0/0 | n=0 |
| dental | 9.5 > 9.5 | 23.1 > 23.1 | 9.2 > 9.2 | 11.5 > 11.5 | 6.2 / 5.5 | 0/0 | n=0 |
| workspace (architecture) | 2.0 > 2.2 | 3.9 > 5.4 | 2.7 > 3.5 | 4.6 > 4.6 | 1.9 / 1.7 | 20/10 | 50.5 / 4405 (8) |
| backend-components | 5.9 > 8.3 | 12.3 > 11.0 | 4.6 > 7.9 | 8.1 > 15.0 | 9.7 / 9.2 | 20/10 | 32.0 / 129.0 (32) |
| ui-components | 7.8 > 7.8 | 26.3 > 26.3 | 6.9 > 6.9 | 11.6 > 11.6 | 2.1 / 2.0 | 0/0 | n=0 |

- "new" = sample runs created after review 5; 0 or 1 means the window did not move.
- Marketplace PR and merge-ready got worse. Merge-ready includes review waiting, so it is not CI time. PR sample had 2 failed and 2 rerun runs.
- Target "normal PR P95 <= 8 min" NOT met: marketplace 31.8, provider 26.0, clinic 16.9, backend-components 15.0.

### Three earlier recommendations are now merged (successful main runs, up to 10 before and after merge)
| Change | Longest affected job (min, median) | Wall (min, median) | Runner min (median) |
|---|---|---|---|
| provider PR 193, integration in 4 shards | 17.6 > 6.5 (after n=7) | 21.6 > 13.6 | 27.1 > 30.3 |
| marketplace PR 675, Lighthouse in 4 slices | 10.3 > 4.8 (after n=10) | 20.4 > 31.1 (not attributable) | 117.1 > 130.2 |
| marketplace PR 678, `two-service` in `ci-required` | verified in the `needs` list on main | n/a | n/a |

Marketplace wall after PR 675 is dominated by runner waiting, not by job time: in runs 52191837899, 52187178660 and 52177609094 the last two-service shards waited 7 to 12.5 min for a runner and ran 4.5 to 6 min (41 jobs per run; earlier sample 37 jobs).

### Two-service watch (marketplace)
- Ran on 20 of 20 main runs and 7 of 10 PR runs. Shard max P50 / P95: main 5.6 / 6.2, PR 6.3 / 6.6 (main was 5.9 / 6.2). Shard imbalance P50 2.2 main, 2.6 PR (was 1.2 / 1.3): worse, rebalance candidate.
- `two-service` is now required by `ci-required`. It is on the critical path of the traced runs through queue time.

### Phase C (stats.mjs from main, ledger from phase-c-ledger)
2.72 of 7 days; 93 PRs recorded, 71 narrowed, 59 of 30 compared (6 shadow, 53 main reused); class minimums met; missed 0 confirmed, 4 open candidates (594, 593, 648, 673); false-positive selections 2; accuracy 0.932 (was 0.962); not ready for coordinator review.
- 594, 593, 648: triaged as unrelated failures in mailbox `20261227T1701Z` (none confirmed); no triage event is in the ledger, pending coordinator acceptance.
- 673 (new): PR changed only `deploy-kx-test.yml`; the full main run 52128023756 failed on the growth-performance budget test. Unrelated (INFERRED).
- PR 680 (ambiguous runs get full scope) merged.
- Shadow runs added 709 runner minutes so far (MEASURED by the recorder). Mean PR run 91.5 runner-min against 118.0 full (saving about 26.5 per PR, ESTIMATE).

### Failures and flaky suspects
- Marketplace main 1 of 20 failed (52128023756, growth-performance, FL-11 again; review 5: 4 of 20). PR 2 of 10 failed (52175593390 api + typecheck + two-service; 52173577093 also gitleaks); logs not classified.
- backend-components PR 7 of 10 failed: the 4 runs inspected are draft specs that are deliberately red ("RED until built", kimi design branches), not flaky.
- provider-services 0 of 20 main, 0 of 10 PR.

### Item 12
- Full-suite execution: two-service on 7 of 10 marketplace PR runs, 20 of 20 main. Legitimately skipped: 71 of 93 recorded PRs narrowed something.
- Missed regressions: 0 confirmed. Contract failures: none seen (no consumer contract suite).
- Not measured: cache hit rate, provider preparation, dependency install, Prisma, DB init, provider restarts, jest time per suite, artifact handling, agent waiting and blocked time, job timeout audit (R2).
- Open PRs: clinic 12 (at or above the 10 PR backlog rule), marketplace 7, backend-components 4, radiology 2, others 1 or 0.
- Collector: 17 rows added for 28 Dec, dashboard updated, no error seen.

### Applied this run
Nothing to workflows. ci.yml has active lanes (V22.4, superseded-run order to cursor).

### Remaining improvements (ESTIMATE)
1. Cut concurrent jobs per marketplace run (benchmark two-service 8 shards against 10 before choosing, Option E item 8): less queue, possibly 3 to 8 min.
2. Rebalance two-service shards by duration: about 1 to 2 min.
3. growth-performance p95 test: move to a less noisy lane without changing the threshold.
4. Phase C: record triage verdicts and add the base-run comparison proposed in `20261227T1701Z`, so pre-existing main failures are not counted as candidates.

## 2026-12-29T00:45Z - daily review 7 - Phase A (formal), Phase C recorder collecting

No mailbox line starting `SEPARATION VERIFIED on TEST |` was found, so the formal phase stays A. No workflow changed by this review. MEASURED with gh unless marked ESTIMATE. `[creative-tools]` not applicable: no UI/UX or design work. Disk free 103 GiB, below the 150 GiB floor (only light API work was run).

### CI wall minutes, primary workflow (success + failure; main = push up to 20, PR up to 10; before = review 6)
| Repo | main P50 | main P95 | PR P50 | PR P95 | runner min P50 main / PR | new main/PR | fail main/PR |
|---|---|---|---|---|---|---|---|
| marketplace | 23.7 > 18.1 | 68.0 > 48.5 | 15.7 > 14.1 | 31.8 > 24.8 | 132.5 / 114.2 | 20/10 | 2/1 |
| provider-services | 19.6 > 17.4 | 25.5 > 25.5 | 17.4 > 12.5 | 26.0 > 18.8 (n=9) | 29.6 / 32.7 | 3/6 | 0/0 |
| clinic (CI test) | no push runs | n/a | 12.0 > 8.8 | 16.9 > 10.0 | n/a / 38.6 | 0/10 | n/a/1 |
| account | 12.7 > 12.7 | 27.3 > 27.3 | 10.6 > 10.6 | 13.6 > 13.6 | 14.9 / 14.9 | 0/0 | 1/1 |
| pharmacy | 13.3 > 13.3 | 20.0 > 20.5 | 11.4 > 12.2 | 14.6 > 17.3 | 16.8 / 16.9 | 4/6 | 2/1 |
| lab | 14.1 > 14.1 | 29.6 > 29.6 | 12.1 > 12.1 | 16.8 > 17.3 | 19.7 / 19.4 | 1/2 | 0/0 |
| radiology | 10.9 > 10.9 | 26.8 > 26.8 | 11.4 > 11.6 | 13.9 > 14.0 | 6.8 / 7.8 | 1/1 | 0/1 |
| dental | 9.5 > 9.5 | 23.1 > 23.1 | 9.2 > 9.2 | 11.5 > 11.5 | 5.9 / 5.5 | 1/1 | 0/0 |
| workspace (architecture) | 2.2 > 2.1 | 5.4 > 4.7 | 3.5 > 2.2 | 4.6 > 3.2 | 1.8 / 1.9 | 20/10 | 0/1 |
| backend-components | 8.3 > 8.2 | 11.0 > 10.9 | 7.9 > 6.1 | 15.0 > 8.4 | 9.9 / 10.0 | 16/10 | 0/0 |
| ui-components | 7.8 > 7.9 | 26.3 > 26.3 | 6.9 > 6.4 | 11.6 > 10.8 | 2.1 / 2.0 | 1/1 | 1/0 |

- "new" = sample runs created after review 6. Small "new" means the window did not move.
- Provider PR run 52314667940 is excluded from P50/P95: conclusion failure, no jobs, 408 min timestamp span (artefact).
- The PR improvements are observed, not attributed to a change: no speed change to a workflow was identified since review 6.
- Target "normal PR P95 <= 8 min" NOT met (not segmented by risk): marketplace 24.8, provider 18.8, clinic 10.0, backend-components 8.4.
- PR created-to-merged minutes since review 6, P50 / P95 (n): marketplace 161 / 499 (34), clinic 51 / 278 (100), backend-components 43 / 425 (16), pharmacy 180 / 449 (4), provider 408 / 437 (3). This includes review waiting; the earlier "merge ready" definition may differ, so no trend is claimed.

### Two-service watch (marketplace)
- Shard max P50 / P95: main 6.1 / 6.6 (was 5.6 / 6.2), PR 6.2 / 7.6 (was 6.3 / 6.6). Imbalance P50 main 2.6, PR 2.5 (was 2.2 / 2.6).
- The provider-flow test step is the cost (P50 3.5 to 3.7 min per shard); provider restore is 0.1 min.
- Two main failures, one test each, flaky suspects (UNVERIFIED): 52346726957 shard 10, lab bookings "flag OFF" case; 52335115233 shard 7, Kiorly Pay lifecycle [E10] chargeback.
- Job queue P50 / P95: main 0.9 / 9.9 min, PR 0.7 / 8.6 min; 41 jobs per main run against the account 20-job cap (R1).

### Phase C (stats.mjs from main, live ledger from phase-c-ledger)
3.72 of 7 days; 130 PRs recorded, 85 narrowed, 68 of 30 compared (6 shadow, 62 main reused), 14 waiting; class minimums met; missed 0 confirmed, 5 open candidates (594, 593, 648, 673, 697); false-positive selections 2; accuracy 0.926 (was 0.932); not ready.
- 697 (new): PR changed only `public-site-seo.int.spec.ts`; the full run failed 2 tests in `audit-outbox-replay-chain.int.spec.ts`. Unrelated (INFERRED). No triage event is in the ledger for any candidate.
- NEW BLOCKER for shadow comparisons: `shadow dispatch FAILED` with HTTP 403 "Resource not accessible by integration" on creating `phase-c-shadow/pr-<N>` (first 2026-12-27T22:27Z, again 28T06:56Z and 28T22:40Z; PRs 645, 647, 637, 646, 603). Likely cause (INFERRED): the old merge commit's workflow files differ from main, and GITHUB_TOKEN cannot create such a ref. The collect job still ends green. Owner: recorder owner.

### Item 12
- Full-suite execution: two-service on 20 of 20 main runs, 9 of 10 PR runs. Legitimately skipped: 85 of 130 recorded PRs narrowed something.
- Missed regressions: 0 confirmed. Contract failures: none seen (no consumer contract suite).
- Risk R2: primary workflows of marketplace, provider, clinic (reusable), backend-components, account, pharmacy have no job without `timeout-minutes` (other workflows not audited). R3 to R6 not checked this run.
- Not measured: cache hit rate, dependency install, Prisma, DB init, provider restarts, jest time per suite, artifact handling, agent waiting and blocked time.
- Open PRs: clinic 6 (was 12), backend-components 6, marketplace 4, workspace 4; no repo at the 10 PR rule.
- Collector: 17 rows added for 29 Dec, dashboard updated, no error seen.

### Applied this run
Nothing to workflows.

### Remaining improvements (ESTIMATE)
1. Fix the 403 in the Phase C shadow dispatch, or the 14 waiting comparisons will lean on main runs only.
2. Cut concurrent jobs per marketplace run (benchmark two-service 8 shards against 10 first): less queue, possibly 3 to 8 min.
3. Rebalance two-service shards by duration: about 1 to 2 min.
4. Stabilise the two flaky suspects without relaxing assertions.
5. Record Phase C triage verdicts for the 5 candidates.

## 2026-12-30T00:35Z - daily review 8 - Phase A (formal), Phase C recorder collecting

No mailbox line starting `SEPARATION VERIFIED on TEST |` was found, so the formal phase stays A. No workflow changed by this review. MEASURED with gh unless marked ESTIMATE. `[creative-tools]` not applicable: no UI/UX or design work. Disk free 214 GiB.

Method note: the GitHub runs query filtered by event and branch returned stale marketplace main runs, so runs were listed per workflow and filtered locally. The local `origin/phase-c-ledger` ref was stale too; the ledger below was read through the contents API.

### CI wall minutes, primary workflow (success + failure; main = push up to 20, PR up to 10; before = review 7)
| Repo | main P50 | main P95 | PR P50 | PR P95 | runner min P50 main / PR | new main/PR | fail main/PR |
|---|---|---|---|---|---|---|---|
| marketplace | 18.1 > 16.3 | 48.5 > 48.5 | 14.1 > 14.0 | 24.8 > 14.7 | 132.6 / 124.4 | 8/10 | 2/1 |
| provider-services | 17.4 > 15.2 | 25.5 > 24.8 | 12.5 > 10.4 | 18.8 > 17.2 (n=9) | 30.3 / 31.5 | 3/4 | 0/2 |
| clinic (CI test) | no push runs | n/a | 8.8 > 9.4 | 10.0 > 10.0 | n/a / 40.3 | 0/10 | n/a/0 |
| account | 12.7 > 12.0 | 27.3 > 27.3 | 10.6 > 10.6 | 13.6 > 13.6 | 14.9 / 14.9 | 1/0 | 1/1 |
| pharmacy | 13.3 > 13.2 | 20.5 > 20.5 | 12.2 > 11.1 | 17.3 > 17.3 | 16.9 / 16.3 | 1/3 | 2/1 |
| lab | 14.1 > 13.8 | 29.6 > 29.6 | 12.1 > 12.1 | 17.3 > 17.3 | 19.6 / 19.4 | 1/0 | 0/0 |
| radiology | 10.9 > 10.4 | 26.8 > 20.4 | 11.6 > 11.4 | 14.0 > 13.0 | 7.0 / 7.8 | 2/3 | 0/1 |
| dental | 9.5 > 9.5 | 23.1 > 23.1 | 9.2 > 9.2 | 11.5 > 11.5 | 6.0 / 5.5 | 1/0 | 0/0 |
| workspace (architecture) | 2.1 > 2.2 | 4.7 > 5.0 | 2.2 > 1.6 | 3.2 > 1.7 | 1.9 / 1.7 | 1/10 | 0/3 |
| backend-components | 8.2 > 6.0 | 10.9 > 10.2 | 6.1 > 5.6 | 8.4 > 9.3 | 10.8 / 10.2 | 8/10 | 0/0 |
| ui-components | 7.9 > 7.5 | 26.3 > 18.7 | 6.4 > 5.3 | 10.8 > 8.7 | 2.1 / 2.1 | 2/2 | 1/0 |

- "new" = sample runs created after review 7. Where it is small, the window barely moved.
- Changes are observed, not attributed: no speed change to a workflow was identified. Marketplace PR queue P95 fell 8.6 > 3.4 min.
- Target "normal PR P95 <= 8 min" NOT met (not segmented by risk): marketplace 14.7, provider 17.2, clinic 10.0, backend-components 9.3.
- Against the pre-separation baseline: marketplace about 45 min > PR P50 14.0 / main P50 16.3; clinic about 25 min > 9.4.
- PR created-to-merged minutes since review 7, P50 / P95 (n): marketplace 84 / 258 (8), clinic 71 / 452 (24), backend-components 62 / 647 (9), provider 522 / 594 (3). Includes review waiting.
- Open PRs: backend-components 7, clinic 7, workspace 7, marketplace 6; no repo at the 10 PR rule.

### Two-service watch (marketplace)
- Ran on 20 of 20 main and 10 of 10 PR sample runs. Shard max P50 / P95: main 6.0 / 6.6 (was 6.1 / 6.6), PR 6.4 / 6.7 (was 6.2 / 7.6). Imbalance P50 main 2.5, PR 2.8 (was 2.6 / 2.5).
- Job queue P50 / P95: main 0.4 / 8.5 min, PR 0.1 / 3.4 min; 42 jobs per main run against the account 20-job cap (R1).
- Prepare and aggregate step times were not re-measured.
- The 2 failed main runs are the same two as review 7 (52346726957, 52335115233). No new main failure.

### Failures since review 7
- Marketplace PR 52623978525 (`kimi/q309-s3b-consent-port`): api-integration shard 6, one test (growth touch, visitor consent Q-693). In the area the PR changes (INFERRED real failure, not flaky).
- Provider PR 52433711329 (`claude/q308-pin-bump`): integration shards 2 and 4 failed; not classified.
- Workspace PR: 3 `fitness` failures (52640856221, 52637859138, 52623867106); not classified.

### Phase C (stats.mjs from main, ledger from phase-c-ledger)
4.72 of 7 days; 136 PRs recorded, 87 narrowed, 70 of 30 compared (6 shadow, 64 main reused), 14 waiting; class minimums met; missed 0 confirmed, 5 open candidates; false-positive selections 2; accuracy 0.929 (was 0.926); not ready.
- No triage event exists in the ledger. The 5 open candidates alone block "zero unexplained misses", even after day 7 (about 2027-01-01T07:17Z).
- Shadow dispatch still failing: 8 `shadow_dispatch_failed` events since review 7, 0 new shadow comparisons (total stays 6, 709 runner-min). Owner: recorder owner.
- PR run mean 85.1 runner-min (marketplace main run P50 132.6; different populations, no saving claimed).

### Item 12
- Full-suite execution: two-service 20/20 main, 10/10 PR sample runs. Legitimately skipped: 87 of 136 recorded PRs narrowed something.
- Missed regressions: 0 confirmed. Contract failures: none seen (no consumer contract suite).
- Workspace now has a `ci-required` workflow (PR 656 merged).
- Not measured: cache hit rate, provider preparation, dependency install, Prisma, DB init, provider restarts, jest time per suite, artifact handling, agent waiting and blocked time. R2 to R6 not re-checked.
- Collector: 17 rows added for 30 Dec, dashboard updated, no error seen.

### Applied this run
Nothing to workflows.

### Remaining improvements (ESTIMATE)
1. Triage the 5 Phase C candidates (`stats.mjs triage`) before day 7.
2. Fix the shadow dispatch 403.
3. Cut concurrent jobs per marketplace run (benchmark 8 two-service shards against 10): possibly 3 to 8 min.
4. Rebalance two-service shards by duration: about 1 to 2 min.

## 2026-12-31T00:30Z - daily review 9 - Phase A (formal), Phase C recorder collecting

No mailbox line starting `SEPARATION VERIFIED on TEST |` was found, so the formal phase stays A. No workflow changed by this review. MEASURED with gh unless marked ESTIMATE. `[creative-tools]` not applicable: no UI/UX or design work. Disk free 169 GiB.

### CI wall minutes, primary workflow (success + failure; main = push up to 20, PR up to 10; before = review 8)
| Repo | main P50 | main P95 | PR P50 | PR P95 | runner min P50 main / PR | new main/PR | fail main/PR |
|---|---|---|---|---|---|---|---|
| marketplace | 16.3 > 15.5 | 48.5 > 31.5 | 14.0 > 11.5 | 14.7 > 33.0 | 132.5 / 112.4 | 17/10 | 1/0 |
| provider-services | 15.2 > 13.1 | 24.8 > 22.7 | 10.4 > 11.0 | 17.2 > 13.6 | 30.6 / 31.5 | 3/7 | 1/3 |
| clinic (CI test) | no push runs | n/a | 9.4 > 9.8 | 10.0 > 11.7 | n/a / 40.3 | 0/10 | n/a/0 |
| account | 12.0 > 11.4 | 27.3 > 27.0 | 10.6 > 10.3 | 13.6 > 13.9 | 14.8 / 14.9 | 0/0 | 1/1 |
| pharmacy | 13.2 > 13.0 | 20.5 > 20.0 | 11.1 > 11.0 | 17.3 > 17.6 | 16.0 / 16.8 | 1/2 | 2/1 |
| lab | 13.8 > 13.6 | 29.6 > 29.4 | 12.1 > 12.1 | 17.3 > 19.0 | 19.5 / 19.2 | 0/0 | 0/0 |
| radiology | 10.4 > 10.2 | 20.4 > 19.9 | 11.4 > 11.3 | 13.0 > 13.1 | 6.9 / 7.8 | 0/0 | 0/1 |
| dental | 9.5 > 9.5 | 23.1 > 23.1 | 9.2 > 9.2 | 11.5 > 12.3 | 6.0 / 5.5 | 0/0 | 0/0 |
| workspace (architecture) | 2.2 > 1.7 | 5.0 > 3.8 | 1.6 > 1.8 | 1.7 > 2.1 | 2.0 / 2.1 | 16/10 | 0/0 |
| backend-components | 6.0 > 6.6 | 10.2 > 10.0 | 5.6 > 6.7 | 9.3 > 10.7 | 10.8 / 10.4 | 17/10 | 0/0 |
| ui-components | 7.5 > 7.4 | 18.7 > 17.6 | 5.3 > 4.7 | 8.7 > 10.0 | 2.1 / 2.1 | 0/0 | 1/0 |

- Changes are observed, not attributed: no speed change to a workflow was identified. Percentiles are nearest-rank, so P95 of 10 PR runs is the maximum, and small differences from review 8 can be method noise. Where "new" is 0 the window did not move.
- Marketplace PR P95 33.0 min comes from runs created around 13:44Z to 14:07Z on 30 Dec (15 to 32 min). In run 52766422478 (32 min) single jobs waited 4 to 7 min for a runner and the two-service shards could not be created before +20 min. INFERRED: the account 20-job cap under concurrent runs (R1). Runs from 17:52Z on took 6 to 13 min.
- Against 7 days earlier (review 2): marketplace main P50 25.6 > 15.5, PR P50 23.9 > 11.5; provider main 30.2 > 13.1, PR 18.4 > 11.0; clinic PR 12.2 > 9.8. Against review 1 (23 Dec): marketplace main 36.1, PR 19.4; provider 20.1, 18.0; clinic PR 21.8. Against pre-separation: marketplace about 45 min, clinic about 25 min.
- Target "normal PR P95 <= 8 min" NOT met (not segmented by risk): marketplace 33.0, provider 13.6, clinic 11.7, backend-components 10.7.
- PR created-to-merged minutes since review 8, P50 / P95 (n), includes review waiting: marketplace 107 / 2754 (18), clinic 59 / 536 (72), backend-components 122 / 515 (17), workspace 156 / 2775 (16), provider 30 / 209 (3).
- Open PRs: clinic 7, backend-components 4, marketplace 2; no repo at the 10 PR rule.

### Two-service watch (marketplace)
- Ran on 20 of 20 main and 7 of 10 PR sample runs (the 3 without shards were not checked against their selection records). Shard max P50 / P95: main 6.3 / 6.7 (was 6.0 / 6.6), PR 6.5 / 7.2 (was 6.4 / 6.7). Imbalance P50 main 2.9, PR 3.3 (was 2.5 / 2.8).
- Job queue P50 / P95: main 0.3 / 7.9 min, PR 0.3 / 8.4 min (was 0.4 / 8.5 and 0.1 / 3.4); 41 jobs per main run.
- Prepare and aggregate step times were not re-measured.

### Failures since review 8
- Marketplace main 52660769878 (30 Dec 02:11Z): api-integration shard 4, one test (GRW-P4-D accrual, only a COMPLETED booking earns). Single occurrence in 20 main runs; flaky or real is UNVERIFIED.
- Provider main 52775790691 and PR 52741020584: `tree-gate`, `run-provider-migrate-on-host.test.mjs`, "own database present" env file order. A real test failure; the next main run (52803616696) passed.

### Phase C (stats.mjs from marketplace main 8a4287bb, ledger from phase-c-ledger)
5.72 of 7 days; 154 PRs recorded, 95 narrowed, 78 of 30 compared (6 shadow, 72 main reused), 14 waiting; class minimums met; missed 0 confirmed, 5 open candidates; false-positive selections 2; accuracy 0.936 (was 0.929); not ready.
- Day 7 is 2027-01-01T07:17Z. The 5 open candidates have no triage verdict and alone block "zero unexplained misses".
- Shadow dispatch: 8 `shadow_dispatch_failed` events after review 8's time, no new shadow comparison (total 6, 709 runner-min). Owner: recorder owner.
- PR run mean 84.0 runner-min (different population from main runs; no saving claimed).

### Item 12
- Full-suite execution: two-service 20/20 main, 7/10 PR sample runs. Legitimately skipped: 95 of 154 recorded PRs narrowed something.
- Missed regressions: 0 confirmed. Contract failures: none seen (no consumer contract suite). Real integration failures seen: 1 possible (marketplace shard 4, UNVERIFIED).
- Reruns in sample: marketplace PR 1, clinic PR 1, provider main 1, account main 1.
- Not measured: cache hit rate, provider preparation, dependency install, Prisma, DB init, provider restarts, jest time per suite, artifact handling, agent waiting and blocked time. R2 to R6 not re-checked.
- Collector: 17 rows added for 31 Dec, dashboard updated, no error seen.

### Applied this run
Nothing to workflows.

### Remaining improvements (ESTIMATE)
1. Triage the 5 Phase C candidates (`stats.mjs triage`) before day 7.
2. Fix the shadow dispatch 403.
3. Cut concurrent jobs per marketplace run (benchmark 8 two-service shards against 10): possibly 3 to 8 min, more when several PRs run together.
4. Rebalance two-service shards by duration: about 1 to 3 min.

## 2027-01-01T00:35Z - daily review 10 - Phase A (formal), Phase C recorder collecting

No mailbox line starting `SEPARATION VERIFIED on TEST |` was found, so the formal phase stays A. No workflow changed. MEASURED with gh unless marked ESTIMATE or INFERRED. "Before" = review 9. Window for "new": since 2026-12-31T00:30Z. `[creative-tools]` not applicable: no UI/UX or design work.

### Needs attention: marketplace main is red
- Run 53059835060 (head 3e1c8062), both attempts: `passport-finance.int.spec.ts` and `commission-settlement.int.spec.ts` fail (api-integration shards 7 and 10).
- Attempt 2 ran after 00:07Z on 1 Jan, so it was already past the UTC and Cairo midnight. INFERRED: a month or year rollover date bug, not a window that clears by waiting. Root cause UNVERIFIED.

### CI wall minutes, primary workflow (success + failure; main = push up to 20, PR up to 10; before > now)
| Repo | main P50 | main P95 | PR P50 | PR P95 | new main/PR | new fails main/PR |
|---|---|---|---|---|---|---|
| marketplace | 15.5 > 14.3 | 31.5 > 31.5 | 11.5 > 6.9 | 33.0 > 14.0 | 2/4 | 1/0 |
| provider-services | 13.1 > 13.1 | 22.7 > 24.3 | 11.0 > 11.0 | 13.6 > 13.6 | 1/1 | 0/0 |
| clinic (CI test) | no push runs | n/a | 9.8 > 16.0 | 11.7 > 18.6 | 0/10 | n/a/4 |
| account | 11.4 > 11.4 | 27.0 > 27.0 | 10.3 > 10.2 | 13.9 > 13.9 | 0/0 | 0/0 |
| pharmacy | 13.0 > 13.0 | 20.0 > 20.0 | 11.0 > 11.0 | 17.6 > 17.6 | 0/1 | 0/0 |
| lab | 13.6 > 13.6 | 29.4 > 29.4 | 12.1 > 12.1 | 19.0 > 19.0 | 0/0 | 0/0 |
| radiology | 10.2 > 10.2 | 19.9 > 19.9 | 11.3 > 11.3 | 13.1 > 13.1 | 0/0 | 0/0 |
| dental | 9.5 > 9.5 | 23.1 > 23.1 | 9.2 > 9.2 | 12.3 > 12.3 | 0/0 | 0/0 |
| workspace (architecture) | 1.7 > 1.7 | 3.8 > 5.4 | 1.8 > 1.8 | 2.1 > 2.1 | 1/1 | 0/0 |
| backend-components | 6.6 > 6.6 | 10.0 > 10.0 | 6.7 > 6.7 | 10.7 > 10.7 | 0/0 | 0/0 |
| ui-components | 7.4 > 7.4 | 17.6 > 17.6 | 4.7 > 4.7 | 10.0 > 10.0 | 0/0 | 0/0 |

- Percentiles are nearest-rank (P95 of 10 = max). Runner minutes per run were not recomputed, except the collector's one marketplace main sample (137.7).
- Clinic PR slowdown: in the 10 new runs the longest job queue was 6 to 11 min in 8 of them; the two with under 2 min queue took 10.9 and 11.2 min. INFERRED: account 20-job cap when several PRs run together (R1). Static is the longest job (P50 7.5 min), then integration shard 1/4 (6.2).
- Marketplace PR improvement rests on 4 new runs; not attributed to any change.
- Target "normal PR P95 <= 8 min" NOT met (not segmented by risk): clinic 18.6, marketplace 14.0, provider 13.6, backend-components 10.7.
- PR created-to-merged since review 9, P50 / P95 minutes (n), includes review waiting: clinic 23 / 228 (36), marketplace 34 / 86 (2), provider 16 (1), workspace 3 (1).
- Open PRs: clinic 7, backend-components 4, marketplace 3, pharmacy 1. No repo at the 10 PR rule.

### Two-service watch (marketplace)
- Ran on 19 of 20 main and 6 of 10 PR sample runs. Shard max P50 / P95: main 6.3 / 6.8, PR 6.3 / 6.6. Imbalance P50 main 2.9, PR 3.0.
- Job queue P50 / P95: main 0.3 / 8.1 min, PR 0.1 / 3.2; 41 jobs per main run.
- Prepare and aggregate step times not re-measured.

### Failures
- Clinic PR runs 53052260354, 53052248765, 53052093615, 53052084272: same static step (repo tooling tests, stale base after H0); all four branches passed on the 23:33Z reruns.
- Marketplace main 53059835060: see above.

### Phase C (stats.mjs from marketplace main 3e1c8062, ledger from phase-c-ledger)
6.72 of 7 days; 157 PRs recorded, 96 narrowed, 81 of 30 compared (8 shadow, 73 main reused), 12 waiting; missed 0 confirmed, 5 open candidates; false-positive selections 2; accuracy 0.938 (was 0.936); not ready. Day 7 is 07:17Z today.

The 5 candidates, read-only evidence for the recorder owner (no verdict written; every "likely" is INFERRED):
| PR | Skipped or partial | Full run | What failed there |
|---|---|---|---|
| 593 | two-service | 52015518053 | shard 10 `lab-correction-wallet.int.spec.ts` "suite failed to run" (also `secrets`) |
| 594 | two-service | 51951394982 | no failing leaf job found in the latest attempt |
| 648 | api-integration partial | 52084152769 | `growth-performance.int.spec.ts` p95 budget; likely timing flake |
| 673 | api-integration partial | 52128023756 | same performance budget test; likely timing flake |
| 697 | api-integration partial | 52201111981 | `audit-outbox-replay-chain.int.spec.ts`; not classified |

- Shadow dispatch: `gh api POST .../git/refs` returns 403 "Resource not accessible by integration" (28 failed events in the ledger in total, 3 since review 9). The job token cannot create refs. Changing that permission is the recorder owner's work with review.
- PR run mean 83.15 runner-min.

### Item 12
- Full-suite execution: two-service 19/20 main, 6/10 PR samples. Legitimately skipped: 96 of 157 recorded PRs narrowed something.
- Missed regressions: 0 confirmed. Contract failures: none seen (no consumer contract suite).
- Not measured: cache hit rate, provider preparation, dependency install, Prisma, DB init, provider restarts, jest time per suite, artifact handling, agent waiting and blocked time, flaky rate. R2 to R6 not re-checked.
- Collector: 17 rows added, dashboard updated, no error seen.

### Applied this run
Nothing to workflows. Disk free was 130 GiB (below the 150 floor); no install or build was run.

### Remaining improvements (ESTIMATE)
1. Fix marketplace main (the two date-dependent money tests).
2. Triage the 5 Phase C candidates; fix the shadow dispatch 403.
3. Cut concurrent jobs per marketplace and clinic run: possibly 3 to 8 min when PRs run together.
4. Rebalance two-service shards by duration: about 1 to 3 min.
