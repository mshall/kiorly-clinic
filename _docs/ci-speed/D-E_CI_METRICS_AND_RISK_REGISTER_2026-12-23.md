# D-E CI metrics report, risk register and run-minute verification (23 Dec 2026)

**Status:** MEASURED snapshot + ESTIMATE where marked. Docs and read-only analysis. No workflow, required check, runner, billing or visibility setting changed by this document.
**Extends:** `D-E_BASELINE_PRE_W46_2026-12-23.md` (`4cf96b69`), `D-E_PLATFORM_CI_GOVERNANCE_2026-12-23.md`, `tools/ci-metrics` (workspace PR #527, no second tool).
**Founder decisions in force (23 Dec):** Kiorly repos stay PUBLIC for now (an Organization move is planned after launch); CI optimisation continues across all repos, public or private.

## 1. Verification of the "about 35,000 run-minutes in 30 days" figure

**Where it is quoted:** Clinic mailbox `20261223T1407Z-w46-to-coordinator-FYI-visibility-classification-method.md` ("about 35,000 run-min/30d ESTIMATE versus the 2,000 free", wrongly attributed to the W47 baseline `4cf96b69`, which contains no such number) and private findings `repo-visibility-classification-2026-12-23.md` (lines 24 and 75, "lower bound" and "35,000+/month").

**How it was computed (from `ci-usage-baseline-2026-12-23.md`, CODE-READ):** the sum of run wall time (`updatedAt - startedAt`) of the newest at most 500 runs per public repo from `gh run list --limit 500`, 12 product repos, created on or after 2026-11-23. My re-addition of its per-repo figures is 34,990.

**What that number is and is not:**
1. It is **wall-clock minutes of runs, not billed minutes.** GitHub bills each job rounded up to a minute and parallel jobs add up. A run with 34 jobs of 5 minutes each is 5 wall minutes but about 170 billable minutes.
2. It is **truncated by the 500-run cap**, so it covers fewer than 30 days for busy repos (marketplace and Clinic have far more than 500 runs in 30 days); the label "30d" is wrong for them.
3. It includes queue wait inside the wall time and counts cancelled runs by their elapsed time, which is not what is billed.
4. It is a true **lower bound** of runner minutes but understates the demand by an order of magnitude; "35,000+" is therefore safe as a floor and misleading as a size.
5. For **public** repos hosted minutes are free, so the figure matters only for the 20 concurrent job cap and queue, and for any repo that becomes private (UNVERIFIED docs; plan not read, billing needs the founder).

**Recomputed from job timing (this snapshot, 7 day window to 2026-12-23T14:20Z, jobs read per workflow, evenly spaced):** runner minutes per run = sum of job durations; extrapolated per day then x30. ESTIMATE (sample share per repo 0.03 to 1.0, see section 2; the window includes the separation PR burst, so 30 day totals from it overstate a calm month).

| repo | W46 wall figure (min) | 7 day run-minutes scaled to 30 days (ESTIMATE) | ratio |
|---|---:|---:|---|
| marketplace | 5,437 | 398,910 | 73.4x |
| clinic | 8,166 | 23,850 | 2.9x |
| provider-services | 2,425 | 17,820 | 7.3x |
| backend-components | 1,088 | 6,870 | 6.3x |
| workspace | 1,350 | 6,330 | 4.7x |
| account | 5,424 | 3,990 | 0.7x |
| pharmacy | 3,206 | 3,660 | 1.1x |
| lab | 2,800 | 3,360 | 1.2x |
| radiology | 2,294 | 2,520 | 1.1x |
| dental | 2,116 | 1,380 | 0.7x |
| ui-components | 316 | 810 | 2.6x |
| business-mobile | 368 | 240 | 0.7x |
| **12 product repos** | **34,990** | **469,740** | **13.4x** |

Marketplace is the gap (about 399,000 runner-min per 30 days at the current rate: 10 + 10 shards per PR run). If the large repos were private the 2,000 allowance would be used in under a day by marketplace and in about 2 to 3 days by Clinic alone (Clinic about 800 runner-min/day). So W46's conclusion (private-by-default is blocked by hosted-minute cost) **stands and is stronger**; only the size is wrong. Corrected statement for any decision: "hosted run-minutes for the product repos are of the order of 400,000 to 500,000 per 30 days at the current rate (ESTIMATE), roughly 13x the figure quoted; wall-clock minutes of the newest 500 runs were about 35,000".

**Corrections made:** a mailbox correction note (append-only, W46's file untouched) and an appended CORRECTION block in the private findings file. Nothing else quotes the figure as fact (searched Clinic `origin/main`, kiorly-workspace `main`, private findings).

## 2. Unified CI metrics report: definition and first measured snapshot

**Definition (one row per repo, from `tools/ci-metrics/report.mjs`):** primary workflow P50 and P95 duration (completed success and failure runs, PR split); job queue P50 and P95 (job `created_at` to `started_at`); runner minutes (sum of job durations; label MEASURED only when every completed run was read, otherwise ESTIMATE with the sample share); billable minutes (each job rounded up to a minute): public repo = 0 billable (hosted Linux minutes free), private repo = estimated billable minutes per 30 days and its share of the 2,000 allowance (UNVERIFIED plan); failure rate; flaky proxy (succeeded on attempt 2 or later); superseded share; critical job (longest single job, a lower bound of the critical path because the jobs API has no `needs` graph) and its share of the run; parallel efficiency (runner seconds / (span x peak parallel)), fan-out and peak width; bottleneck flags from thresholds (queue P95 over 120 s, failure over 25%, superseded over 25%, one job over 80% of a run of 5 min or more, efficiency under 0.3 at width 4 or more, flaky proxy over 0.5%). Report-only; definitions and the daily-review output spec are in `tools/ci-metrics/README.md`.

**Snapshot:** collected 2026-12-23T14:20:54Z to 14:28:58Z; runs created 2026-12-16T14:20Z to 2026-12-23T14:20Z; 18 repos; 15 job reads per workflow spread evenly over the window. Evidence: `D-E_SNAPSHOT_2026-12-23T1420Z.evidence.jsonl`.

Account load: about 16178 runner-min/day (ESTIMATE), about 11.2 average concurrent jobs over 24 h and 22.5 over a 12 h working day, against a cap of 20.

| repo | vis | primary workflow | P50 / P95 min | PR P50 / P95 | queue P50 / P95 s | runner-min/day (label, sample share) | billable 30d (share of allowance) | fail | flake proxy | superseded | critical job min (share of run) | parallel eff. (fan-out, peak) | bottlenecks |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kiorly-marketplace | public | ci | 34.5 / 140.9 | 35.1 / 143.6 | 14 / 2777 | 13297 (ESTIMATE, 0.03) | 0 (public) | 27% | 6.3% | 20% | 24.6 (0.85) | 0.43 (4, 15) | queue P95 2777s over 120s; failure 27% of runs; one job is 85% of the run (24.6 min): shard or speed up; flaky proxy 6.3% |
| kiorly-clinic | public | CI test | 21.7 / 31.4 | 21.7 / 31.4 | 87 / 498 | 795 (ESTIMATE, 0.24) | 0 (public) | 14% | 4.6% | 13% | 20.3 (1) | 1 (1, 3) | queue P95 498s over 120s; one job is 100% of the run (20.3 min): shard or speed up; flaky proxy 4.6% |
| kiorly-provider-services | public | ci | 15.3 / 31.3 | 16 / 31.5 | 7 / 83 | 594 (ESTIMATE, 0.123) | 0 (public) | 98% | 0% | 13% | 12.2 (0.93) | 0.26 (1.5, 7) | failure 98% of runs; one job is 93% of the run (12.2 min): shard or speed up; parallel efficiency 0.255 at peak width 7: long tail or idle shards |
| shall-control-center | public | ci | 8.6 / 16.3 | 7.9 / 9.8 | 8 / 2385 | 512 (ESTIMATE, 0.065) | 0 (public) | 66% | 0% | 5% | 7.5 (1) | 1 (1, 1) | queue P95 2385s over 120s; failure 66% of runs |
| kiorly-backend-components | public | ci | 2.8 / 18.6 | 2.8 / 17.7 | 13 / 369 | 229 (ESTIMATE, 0.074) | 0 (public) | 7% | 1% | 8% | 1.9 (0.71) | 0.49 (2.1, 6) | queue P95 369s over 120s; flaky proxy 1% |
| kiorly-workspace | public | architecture | 1.5 / 8.6 | 1.5 / 9.1 | 6 / 425 | 211 (ESTIMATE, 0.086) | 0 (public) | 15% | 1.6% | 6% | 1.1 (0.96) | 0.68 (1.3, 2) | queue P95 425s over 120s; flaky proxy 1.6% |
| kiorly-account | public | ci | 9.5 / 19 | 9.7 / 26.3 | 8 / 289 | 133 (ESTIMATE, 0.216) | 0 (public) | 22% | 5.6% | 6% | 8.4 (0.93) | 0.34 (1.6, 6) | queue P95 289s over 120s; one job is 93% of the run (8.4 min): shard or speed up; flaky proxy 5.6% |
| kiorly-pharmacy | public | CI | 10.5 / 22 | 10.4 / 22.1 | 7 / 670 | 122 (ESTIMATE, 0.235) | 0 (public) | 22% | 0% | 1% | 8.3 (0.94) | 0.49 (1.4, 3) | queue P95 670s over 120s; one job is 94% of the run (8.3 min): shard or speed up |
| kiorly-lab | public | CI | 10.6 / 18.8 | 10.3 / 26.7 | 11 / 169 | 112 (ESTIMATE, 0.198) | 0 (public) | 24% | 4.8% | 3% | 7.6 (0.9) | 0.51 (1.5, 3) | queue P95 169s over 120s; one job is 90% of the run (7.6 min): shard or speed up; flaky proxy 4.8% |
| kiorly-radiology | public | ci | 7.9 / 38.4 | 8.2 / 48.4 | 14 / 1832 | 84 (ESTIMATE, 0.262) | 0 (public) | 4% | 0% | 0% | 7.4 (1) | 1 (1, 1) | queue P95 1832s over 120s |
| kiorly-dental | public | ci | 5.8 / 11.9 | 5.6 / 14.6 | 6 / 1789 | 46 (ESTIMATE, 0.325) | 0 (public) | 6% | 0.7% | 0% | 5.1 (1) | 1 (1, 1) | queue P95 1789s over 120s; flaky proxy 0.7% |
| kiorly-ui-components | public | ci | 5.1 / 17.5 | 5.3 / 12.9 | 56 / 527 | 27 (ESTIMATE, 0.535) | 0 (public) | 18% | 0% | 14% | 0.3 (0.2) | 0.29 (1.3, 8) | queue P95 527s over 120s; parallel efficiency 0.292 at peak width 8: long tail or idle shards |
| kiorly-business-mobile | public | CI | 4.5 / 39.9 | 3.9 / 39.9 | 34 / 353 | 8 (ESTIMATE, 0.833) | 0 (public) | 11% | 0% | 0% | 1.8 (0.48) | 0.48 (1, 3) | queue P95 353s over 120s |
| kiorly-health-twin | private | ci | 3.1 / 15.6 | 5 / 15.6 | 39 / 155 | 3 (MEASURED, 1) | 129 (0.1) | 17% | 0% | 14% | 0.5 (0.25) | 0.48 (0.5, 1) | queue P95 155s over 120s |
| kiorly-contracts | public | ci | 1.6 / 43 | 2.3 / 43 | 42 / 1187 | 2 (ESTIMATE, 0.75) | 0 (public) | 5% | 0% | 5% | 0.6 (1) | 1 (1, 1) | queue P95 1187s over 120s |
| kiorly-migration-hub | public | CI | 0.9 / 20 | 1.5 / 20 | 15 / 472 | 1 (ESTIMATE, 0.833) | 0 (public) | 12% | 0% | 6% | 0.5 (1) | 1 (1, 1) | queue P95 472s over 120s |
| kiorly-patient-identity | public | ci | 1.8 / 43.3 | 1.8 / 43.3 | 63 / 1634 | 1 (MEASURED, 1) | 0 (public) | 10% | 0% | 9% | 0.3 (0.21) | 0.55 (0.6, 1) | queue P95 1634s over 120s |
| kiorly-pay-contract | public | ci | 2.9 / 39.7 | 4.6 / 39.7 | 33 / 2302 | 1 (MEASURED, 1) | 0 (public) | 22% | 0% | 10% | 0.3 (0.19) | 0.31 (0.3, 1) | queue P95 2302s over 120s |

Read with care:
- **Queue P95 here is much higher than in the 13:30Z baseline** for repos that were calm then (dental 136 s to 1789 s, radiology 233 s to 1832 s, pay-contract 327 s to 2302 s) because this sample is spread over the whole window and so includes jobs queued during the 23 Dec account stall (section 3); the baseline sampled the newest runs. Consistent with the incident, not proof of it.
- Sample share is low for marketplace (0.03) and Control Center (0.07): their run-minute totals are ESTIMATES with wide error; the marketplace figure agrees with the 13:30Z baseline estimate (13,600 per day) within 3%.
- Account load about 16,200 runner-min per day, about 11 average concurrent jobs over 24 h but about 22 over a 12 hour working day, above the cap of 20 (ESTIMATE, MODEL for the 12 h assumption).
- Remaining bottlenecks by size: marketplace shards (one job 24.6 min, 85% of the run, 20 shards), provider-services red runs (98% failed in this sample), account and verticals one long job (7 to 8 min), Control Center test failures (W46: real Linux test failures).

## 3. New verified root cause and tracked CI risks (register)

**Incident (REPORTED by the coordinator as verified; not independently re-measured here):** about 20 hung Control Center `ci` jobs triggered by push to main, with no `timeout-minutes` and no concurrency group, held all 20 account concurrent job slots from about 11:53Z to about 14:15Z on 23 Dec and stalled every repo. Code facts I verified (CODE-READ, Control Center `main` before PR #6): `ci.yml` job `test`, `release.yml` job `verify` and `security.yml` job `secret-scan` have no `timeout-minutes` (GitHub's default job limit is 360 minutes, UNVERIFIED docs) and the three workflows have no `concurrency`; `ci` runs on every push and failed on 226 of 253 main runs in the baseline week.

| id | risk | indicator and threshold (report-only) | evidence | owner | status |
|---|---|---|---|---|---|
| R1 | Account concurrency headroom: one account cap of 20 jobs shared by 18 repos; a single misbehaving workflow starves all | headroom = 20 minus peak running jobs from `collect.mjs --sample-concurrency`; warn when peak is 18 or more in over 10% of samples; alert when queued jobs exist while running is 20 for over 10 minutes | incident above; AH-V5 peak 19 to 20 MEASURED; snapshot queue P95 | CI-speed owner (daily review) | OPEN, indicator defined, not yet running |
| R2 | Any workflow job without `timeout-minutes` on an unattended trigger (push, schedule, workflow_run, release) | `audit.mjs` finding count must trend to 0; new findings listed daily | table below (17 jobs in 11 workflows) | each repo owner | OPEN, 3 small PRs open |
| R3 | Push-triggered workflow without a `concurrency` group | `audit.mjs` risk `no-concurrency` or `timeout-gap+no-concurrency` | 4 workflows (3 Control Center, 1 workspace) plus 3 `no-concurrency` | repo owners; W46 for Control Center | OPEN |
| R4 | Stuck job detector missing | daily review lists any job running over 2x its workflow P95 or over 60 min with no timeout; incident class | spec in `tools/ci-metrics/README.md` | CI-speed owner | OPEN (spec written) |
| R5 | Red runs consume the cap (provider 98% failed, Control Center 66% to 89%) | failure over 25% for 7 days | snapshot | owners | OPEN |
| R6 | Scheduled bursts (8 weekly scans at 03:23 UTC) | scheduled jobs starting in the same 5 minute window over 4 | CODE-READ | repo owners | OPEN (governance PR 3) |

### 3.1 Repo audit: jobs without `timeout-minutes` (CODE-READ, `audit.mjs` over 88 workflow files of 18 repos at `main`, 23 Dec ~13:50Z; `D-E_WORKFLOW_AUDIT_2026-12-23.evidence.jsonl`)

| repo | workflow path | jobs without timeout | trigger | no concurrency | proposed PR |
|---|---|---|---|---|---|
| kiorly-marketplace | `.github/workflows/ci.yml` | `secrets`, `two-service`, `workspaces`, `security-edge`, `web-apps`, `playwright-hermetic`, `site-audit` (7 of 17) | pull_request, push | no | **not touched** (separation HOLD, coordinator): list only |
| shall-control-center | `ci.yml` (`test`), `release.yml` (`verify`), `security.yml` (`secret-scan`) | 3 | push, PR | yes (all three) | **not touched** (W46, PR #6) |
| kiorly-dental | `checkout-integrity.yml` (`csp`), `pay-compat.yml` (`compat`) | 2 | pull_request, push | no | **dental #62 open** |
| kiorly-radiology | `checkout-integrity.yml` (`csp`), `pay-compat.yml` (`compat`) | 2 | pull_request, push | no | **radiology #62 open** |
| kiorly-workspace | `public-sites-uptime.yml` (`check`, every 15 min) | 1 | schedule | yes | **workspace #526 open** (also concurrency for `capacity-harness-test.yml`) |
| kiorly-clinic | `deploy-aws.yml` (`changes`) | 1 | workflow_dispatch | no | list only (deploy path, owner review) |
| kiorly-contracts | `publish.yml` (`publish`) | 1 | workflow_dispatch | no | list only (release path; add a timeout of 15, never cancel) |
| kiorly-provider-services | `gitleaks.yml` | 0 (job has timeout) | schedule, workflow_call | **no** | list only: a group in a reusable workflow can deadlock with the caller's group, owner to decide |
| kiorly-ui-components | `release.yml` | 0 | push | **no** | list only: add a non-cancelling group |

All other 74 workflow files pass (every non-call job has a job-level `timeout-minutes`; step-level timeouts and comments are not counted). The earlier coverage table in the governance doc counted `timeout-minutes` text occurrences against job-like keys and was wrong; it is replaced by this table (see its correction note).

Opened PRs (small, workflow-only, no check name or trigger change, never cancelling main, release or deploy): dental #62, radiology #62, workspace #526. Not opened: marketplace, Control Center, and the four list-only rows (deploy, release or reusable-workflow paths need the owner).

## 4. Daily review output spec (D-E addition)

Appended to the existing daily review, no second scheduler (defined in `tools/ci-metrics/README.md`): the section 2 table; the account load line; the `kind:"concurrency"` headroom row (R1); the stuck-job list (R4); new `audit.mjs` findings since the previous day (R2, R3). The scheduled task prompt (`kiorly-ci-speed-daily-review`) lives in the coordinator's local task config and was **not edited** by me: it needs one line pointing to this section after workspace PR #527 merges.

## 5. Evidence and limits
MEASURED: snapshot rows, queue and failure figures, audit findings (CODE-READ). ESTIMATE: runner and billable minutes totals and every 30 day scaling; MODEL: the 12 hour concurrency figure. REPORTED: incident window. UNVERIFIED: GitHub default job timeout, plan and allowance, private-repo behaviour. Nothing DEPLOYED. No billing data read.
