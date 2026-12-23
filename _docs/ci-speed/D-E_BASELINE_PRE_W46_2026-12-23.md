# D-E pre-optimization CI baseline (before any W46 workflow PR merges), 23 Dec 2026

**Status:** MEASURED (collector) + ESTIMATE where marked. **Docs only, no workflow, required check, runner or threshold changed.**
**Snapshot window:** runs created 2026-12-16T13:29Z to 2026-12-23T13:29Z (7 days). Collected 2026-12-23T13:29Z to about 13:55Z with `tools/ci-metrics/collect.mjs` (kiorly-workspace `main`, `--days 7 --max-job-runs 30`; the six extra repos with `--max-job-runs 20`). Base: Clinic `origin/main` `3033a31d`.
**Evidence:** `D-E_BASELINE_PRE_W46_2026-12-23.evidence.jsonl` (one JSON line per repo and workflow: sample, P50/P75/P90/P95/max, queue, failure, cancelled, superseded, retries, flaky_suspect, PR/main split). Counts and durations only.
**Use:** every later D-E before/after comparison uses this window. W46's workflow PRs (shall-control-center #6) must not merge until this file is on `main`.

## Method (same as `ci-series.jsonl`, so rows compare)
- Duration = run `updated_at - run_started_at`, completed success+failure runs only (cancelled and skipped excluded), nearest-rank percentiles. PR = `pull_request` event, main = other events on the default branch.
- Queue = job `created_at -> started_at` of completed, non-skipped jobs of the newest 20 to 30 runs per workflow (so queue samples are small: read as indicative).
- Redundant run = cancelled run with a newer run of the same workflow on the same branch (`superseded_cancel`). Flake = `flaky_suspect`, a run that succeeded on attempt 2 or later (proxy, no logs read).
- Run minutes are NOT in the collector: the compute column is an ESTIMATE = completed runs x P50 runner minutes from `CI_SPEED_LOG.md` (23 Dec 00:27Z). All repos checked are public, so these minutes are a concurrency load, not a bill (AH-V5 finding 4, plan itself UNVERIFIED).
- Clinic `main` has no `CI test` runs because merges carry the skip token; Clinic PR numbers are the whole picture.

## A. Heavy two-service repos
| repo | primary workflow | n | PR P50 / P95 (min) | main P50 / P95 (min) | job queue P50 / P95 (s) | failed | cancelled (superseded) | retries | flaky suspect |
|---|---|--:|---|---|---|--:|---|--:|--:|
| marketplace | `ci` | 667 | 35.0 / 143.6 (n 529) | 32.8 / 71.7 (n 137) | 149 / 2164 | 138 | 274 (264) | 44 | 37 |
| provider-services | `ci` | 165 | 16.0 / 31.5 (n 95) | 15.2 / 29.8 (n 70) | 17 / 261 | 139 | 23 (23) | 2 | 0 |

The marketplace PR P95 of 143.6 min and the 2164 s job queue P95 are the saturation tail (the window includes the separation PR burst). Provider failed 139 of 165 runs (84%), mostly `no-copies`, so its minutes are largely red-run cost.

## B. Clinic (sharded monolith)
| workflow | n | PR P50 / P95 (min) | queue P50 / P95 (s) | failed | cancelled (superseded) | retries |
|---|--:|---|---|--:|---|--:|
| `CI test` | 147 | 21.7 / 31.4 | 96 / 702 | 13 | 16 (15) | 9 |
| `PR synth and build` | 121 | 20.1 / 37.5 | 53 / 203 | 8 | 14 (13) | 5 |
| `Deploy to AWS` (main) | 22 | 30.7 / 53.6 | n/a | 4 | 3 (3) | 0 |

## C. Vertical product repos (primary CI)
| repo | n | PR P50 / P95 (min) | main P50 / P95 (min) | queue P50 / P95 (s) | failed | cancelled | retries | flaky suspect | `Deploy to kx-test` P50 (min) |
|---|--:|---|---|---|--:|--:|--:|--:|--:|
| account | 55 | 9.7 / 17.4 | 9.1 / 19.0 | 8 / 323 | 5 | 5 | 4 | 4 | 3.5 |
| pharmacy | 46 | 10.1 / 18.8 | 11.6 / 22.0 | 28 / 184 | 9 | 1 | 1 | 0 | 4.5 |
| lab | 44 | 10.2 / 18.8 | 10.9 / 15.3 | 55 / 219 | 7 | 3 | 6 | 3 | 4.9 |
| radiology | 45 | 7.9 / 14.5 | 7.7 / 15.8 | 51 / 233 | 2 | 0 | 0 | 0 | 3.2 |
| dental | 39 | 5.4 / 11.9 | 5.8 / 10.3 | 7 / 136 | 4 | 0 | 1 | 1 | 2.6 |
| migration-hub | 17 | 1.5 / 8.8 | 0.9 / 4.1 | 18 / 251 | 2 | 1 | n/a | n/a | n/a |
| patient-identity | 10 | 1.6 / 7.8 | 2.2 / 3.5 | 24 / 166 | 1 | 1 | n/a | n/a | n/a |
| business-mobile | 18 | 3.9 / 13.2 | 4.5 / 6.7 | 38 / 344 | 2 | 0 | n/a | n/a | n/a |

## D. Libraries and contracts
| repo | n | PR P50 / P95 (min) | main P50 / P95 (min) | queue P50 / P95 (s) | failed | cancelled | retries |
|---|--:|---|---|---|--:|--:|--:|
| ui-components | 45 | 5.3 / 12.9 | 3.8 / 17.7 | 119 / 503 | 5 | 10 | 0 |
| backend-components | 217 | 2.8 / 17.6 | 2.7 / 19.1 | 174 / 777 | 14 | 18 | 2 |
| contracts | 18 | 1.5 / 10.1 | 1.4 / 3.3 | 20 / 280 | 1 | 1 | 0 |
| pay-contract | 8 | 0.9 / 9.4 | 0.6 / 2.9 | 33 / 327 | 0 | 1 | n/a |
| health-twin (private) | 6 | 5.0 / 8.2 | 0.9 / 2.1 | 49 / 155 | 0 | 1 | n/a |

## E. Workspace and tooling
| repo | workflow | n | PR P50 / P95 (min) | main P50 / P95 (min) | queue P50 / P95 (s) | failed | cancelled |
|---|---|--:|---|---|---|--:|--:|
| workspace | `architecture` | 605 | 1.4 / 8.4 | 1.4 / 7.9 | 90 / 311 | 81 | 37 |
| workspace | `workspace e2e` (nightly) | 8 | n/a | 3.5 / 32.8 | n/a | 8 | 0 |
| workspace | `Public sites uptime` (every 15 min, job gated off) | 30 | n/a | n/a | n/a | 0 | 0 |
| shall-control-center (separate trust boundary, W46) | `ci` | 263 | 7.9 / 9.8 (n 7) | 8.9 / 16.3 (n 253) | n/a | 234 | 0 |
| shall-control-center | `security` | 262 | 0.5 / 0.7 | 0.4 / 6.7 | 219 / 966 | 97 | 0 |

Shall Control Center numbers are reported read-only for completeness; W46 owns the fixes and its own 30-day usage baseline lives in the private findings folder (not copied here).

## F. Derived measures
| measure | marketplace | provider | clinic | verticals (5) | basis |
|---|---|---|---|---|---|
| superseded (redundant) runs, share of runs in window | 264 of 667 (40%) | 23 of 165 (14%) | 15 of 147 (10%) | 9 of 229 (4%) | MEASURED |
| compute, runner-min per day, completed runs | about 13,600 | about 780 | about 450 | about 370 | ESTIMATE (runs x P50 runner-min, success+failure only, cancelled partial cost excluded) |
| failure rate of completed runs | 21% | 84% | 9% | 12% (27 of 229) | MEASURED |
| cache hit rate | not measured | not measured | not measured | not measured | NOT MEASURED (1 of 1 `two-service-prepare` hit on 23 Dec); the collector does not read cache steps |
| deploy lead time, merge to TEST deploy done (CI main P50 + Deploy P50) | about 44 min | about 20 min | Deploy to AWS 30.7 min (CI skipped on main) | 8 to 16 min | ESTIMATE (sequential workflow_run, queue between not included) |

Cost per validated PR (runner-min per merged PR) cannot be stated from this window: merged-PR counts per 7 days were not collected (the daily series has only 23 Dec partial day: marketplace 12 merged, clinic 51, provider 13). Collecting `merged` over the same 7-day window is item 1 of the follow-up list in `D-E_PLATFORM_CI_GOVERNANCE_2026-12-23.md`.

## Limits
- Sample sizes below 10 are noise (marked n). Queue figures use at most 20 to 30 runs per workflow. Marketplace and provider windows overlap the separation PR burst, so they overstate the steady state.
- No billing data was read (founder-only). No log text, no source, no secrets were read.
