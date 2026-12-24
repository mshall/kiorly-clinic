# D-E measured acceptance: before and after table (23 Dec 2026)

**Status:** template + BEFORE side filled (MEASURED / ESTIMATED). AFTER stays empty until the recovery stabilises. Docs only.
**Labels:** MEASURED (read from GitHub run and job data), ESTIMATED (sample mean x runs, extrapolation), IMPLEMENTED (merged), VERIFIED (green on the exact head and measured after the change). A row is complete only with VERIFIED evidence; an IMPLEMENTED change without an AFTER measurement is not a result.

## 1. Rules for filling the AFTER side
- AFTER is filled only from real runs after the recovery has stabilised: at least 3 consecutive days with no ALERT in sections 1 to 3 of the daily governance report (`tools/ci-metrics/daily.mjs`: account headroom, queue saturation, stuck runs), job queue P95 under 120 s, and Control Center `ci` not saturating the account.
- Same method both sides: 7 day window, `collect.mjs --days 7 --job-sample spread --job-cap-per-workflow 15`, `report.mjs`, merge flow via `series.mjs mergeFlow`. Different method blocks are not compared.
- Each AFTER row names the change(s) it is attributed to (PR numbers) and the run window; unattributed movement is reported as such. No percentage on a sample under 10.
- Two BEFORE references exist: the calm reference (baseline `4cf96b69`, window to 2026-12-23T13:29Z) and the degraded reference below (snapshot 14:20Z to 14:29Z, merge flow 15:40Z, live state 15:31Z) taken while the account was saturated, so queue figures there are worse than a normal day.

## 2. BEFORE (per repo, primary CI workflow, PR side unless stated)
Window: runs created 2026-12-16T14:20Z to 2026-12-23T14:20Z (MEASURED); runner minutes ESTIMATED from the spread job sample (sample share 0.03 to 1.0, see `D-E_CI_METRICS_AND_RISK_REGISTER_2026-12-23.md`); merge flow read 2026-12-23T15:40Z from the newest 100 PRs per repo (a repo marked capped may have more merges than shown).

| repo | duration P50 / P95 (min) | job queue P50 / P95 (s) | runner-min per merged PR (ESTIMATED) | PRs merged in 7 d (MEASURED) | creation to merge P50 / P95 (min) | failure / flaky proxy | parallel efficiency | open PRs |
|---|---|---|---|---|---|---|---|---|
| marketplace | 35.1 / 143.6 | 14 / 2777 | 1082 | 86 (12.3/day, capped at 100 PRs read) | 106.1 / 791.1 | 27% / 6.3% | 0.428 | 5 (0 over 3 d) |
| clinic | 21.7 / 31.4 | 87 / 498 | 66 | 84 (12.0/day, capped at 100 PRs read) | 2.9 / 102.3 | 14% / 4.6% | 1 | 15 (0 over 3 d) |
| provider-services | 16 / 31.5 | 7 / 83 | 77 | 54 (7.7/day) | 20 / 142.6 | 98% / 0.0% | 0.255 | 12 (0 over 3 d) |
| shall-control-center | 7.9 / 9.8 | 8 / 2385 | n/a | 0 (0.0/day) | n/a / n/a | 66% / 0.0% | 1 | 8 (0 over 3 d) |
| backend-components | 2.8 / 17.7 | 13 / 369 | 18 | 87 (12.4/day, capped at 100 PRs read) | 4.5 / 37.8 | 7% / 1.0% | 0.493 | 10 (0 over 3 d) |
| workspace | 1.5 / 9.1 | 6 / 425 | 16 | 92 (13.1/day, capped at 100 PRs read) | 2.7 / 58 | 15% / 1.6% | 0.6759999999999999 | 7 (0 over 3 d) |
| account | 9.7 / 26.3 | 8 / 289 | 39 | 24 (3.4/day, capped at 100 PRs read) | 47.7 / 1597.7 | 22% / 5.6% | 0.335 | 2 (0 over 3 d) |
| pharmacy | 10.4 / 22.1 | 7 / 670 | 36 | 24 (3.4/day) | 19.1 / 247.9 | 22% / 0.0% | 0.494 | 2 (1 over 3 d) |
| lab | 10.3 / 26.7 | 11 / 169 | 37 | 21 (3.0/day) | 47.8 / 420.6 | 24% / 4.8% | 0.513 | 2 (1 over 3 d) |
| radiology | 8.2 / 48.4 | 14 / 1832 | 21 | 28 (4.0/day) | 14 / 1111.6 | 4% / 0.0% | 1 | 4 (0 over 3 d) |
| dental | 5.6 / 14.6 | 6 / 1789 | 15 | 22 (3.1/day) | 16.8 / 1287.5 | 6% / 0.7% | 1 | 2 (0 over 3 d) |
| ui-components | 5.3 / 12.9 | 56 / 527 | 15 | 13 (1.9/day) | 56 / 309.6 | 18% / 0.0% | 0.292 | 3 (0 over 3 d) |
| business-mobile | 3.9 / 39.9 | 34 / 353 | 5 | 12 (1.7/day) | 5.9 / 99.3 | 11% / 0.0% | 0.47700000000000004 | 1 (0 over 3 d) |
| health-twin | 5 / 15.6 | 39 / 155 | 7 | 3 (0.4/day) | 3.4 / 45.2 | 17% / 0.0% | 0.48 | 2 (1 over 3 d) |
| contracts | 2.3 / 43 | 42 / 1187 | 1 | 11 (1.6/day) | 12.4 / 2068.8 | 5% / 0.0% | 1 | 2 (0 over 3 d) |
| migration-hub | 1.5 / 20 | 15 / 472 | 1 | 6 (0.9/day) | 2 / 99.3 | 12% / 0.0% | 1 | 2 (1 over 3 d) |
| patient-identity | 1.8 / 43.3 | 63 / 1634 | 2 | 4 (0.6/day) | 2.3 / 99.3 | 10% / 0.0% | 0.5529999999999999 | 1 (0 over 3 d) |
| pay-contract | 4.6 / 39.7 | 33 / 2302 | 2 | 3 (0.4/day) | 45.2 / 51.1 | 22% / 0.0% | 0.312 | 2 (0 over 3 d) |
| **all repos** | see rows | see rows | **197** | **574** (82.0/day) | see rows | see rows | see rows | **82** (4 over 3 d) |

### 2.1 Live state at 2026-12-23T15:31Z (MEASURED, `daily.mjs --live`)
Account running jobs 19 of 20, queued jobs 99, jobs queued longer than 10 minutes 67, oldest 49.9 minutes (backend-components 45, marketplace 16, clinic 5, provider-services 1). No stuck run beyond 3x P95 at that moment. Headroom 1 of 20. Full sample: `D-E_GOVERNANCE_SECTIONS_SAMPLE_2026-12-23T1531Z.md`.

### 2.2 Validation coverage (MEASURED / CODE-READ)
100% of measured PR runs execute the full configured suite: no selective execution is enabled anywhere (Decision 12 is in Phase A; `tools/impact` is shadow only). Every change so far (timeouts, concurrency groups, report-only metrics) leaves PR and main validation, vulnerability and secret scans, infra validation, tenant isolation, critical integration and E2E, migration safety and supply-chain checks unchanged. Missed-regression count: 0 known (no selective run exists yet to miss one).

## 3. Change ledger (what is attributed to which row)
| change | repo and PR | state | expected effect | AFTER evidence needed |
|---|---|---|---|---|
| job timeouts: checkout-integrity, pay-compat | dental #62, radiology #62 | IMPLEMENTED (merged, checks green on exact head) | caps a hung job at 20 min instead of 360 | stuck-run count 0 over 7 d; not a speed change |
| uptime probe timeout and concurrency, capacity harness concurrency | workspace #526 | IMPLEMENTED | same | same |
| ci-metrics compute, report, audit | workspace #527 | IMPLEMENTED (merged, exact-head green) | measurement only | n/a |
| governance sections (headroom, queue, stuck, timeouts, superseded, flaky, budgets, repeated failures) | workspace #528 | open, pending exact-head green | detection only | alerts appear in the daily review |
| publish timeout and non-cancelling group | contracts #29 | open | same as timeouts | n/a |
| deploy-aws scope detection timeout | clinic #479 | open | same | n/a |
| Control Center cancel and timeouts | shall-control-center #6 (W46) | open, W46 | removes the hung-job class that saturated the account on 23 Dec | account headroom and queue P95, section 1 and 2 |
| marketplace work | W68 | not mine | not listed | not mine |
| provider work | W69 | not mine | not listed | not mine |

## 4. AFTER (empty template, same columns as section 2)
| repo | duration P50 / P95 (min) | job queue P50 / P95 (s) | runner-min per merged PR | PRs merged in 7 d | creation to merge P50 / P95 | failure / flaky | parallel efficiency | open PRs | attributed change(s) | label |
|---|---|---|---|---|---|---|---|---|---|---|
| (fill per repo after stabilisation) | | | | | | | | | | MEASURED or ESTIMATED, VERIFIED when attributed |

Targets (from Decision 12 and `ADDENDUM_01`, unchanged): normal PR P95 8 min, medium 10, high 15; job queue 60 to 120 s; cache hit 90%; flaky under 0.5%; unnecessary workflow execution under 5%; zero unexplained missed regressions. Targets are reported against honestly; an unmet target is reported with its cause, not hidden.
