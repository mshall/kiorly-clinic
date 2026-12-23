# Engineering velocity baseline extension — Addendum 01 (AH-V1, AH-V2, AH-V9, AH-V10)

> **Status:** MEASURED / READ / UNVERIFIED (read-only baseline; docs-only) · **Snapshot:** 2026-12-23 05:27–05:36 GST (01:27–01:36 UTC) · **Scope:** 11 `mshall/kiorly-*` repos, primary CI workflows + 30-day workflow inventory; job-level, cache, shard, flaky and DB numbers reused from the 22–23 Dec baselines · **Worktree / branch:** `kiorly-clinic/deepseek-ah-v`, `deepseek/ah-v` at `6916ed7d1c43ac3a3535ff49a18d615512c6ea6c` · **No workflow, required check, branch protection, threshold, runner, cache, shard, test or CI file changed. No merge, force-push or new worktree.**

**Result in one line:** the 30-day primary-CI run-level extension covers **5,144 runs / 4,038 success+failure runs across 11 repos** (not a remeasurement of the existing job-level baselines); the hardest current tails are marketplace PR **P50 36.4 m / P95 138.1 m** (30-day n=716) and main **29.9 / 86.1 m** (n=397), clinic PR **19.3 / 30.2 m** (n=339, PR-only workflow), and provider-services **15.2 / 29.4 m** main and **15.2 / 26.4 m** PR (n=59/61, 100% failure); **21.5% of all primary runs (1,104/5,144) were cancelled** (marketplace PR 43.8%); the measured critical paths remain marketplace `api-integration` shards (27.0 m P50, 90% of wall, 75.0% of runner minutes), provider `integration` (18.5 m / 17.2 m, 95% of wall) and clinic's single `CI test / CI test` job (23.1 m, 98% of wall). AH-B1 PR **#438 is open (branch `deepseek/ah-b1` at `43a8eef2`, not merged into `main` at this snapshot)**; its graph is used as READ evidence only and is not present on `main`.

This document covers the assigned addendum rows **AH-V1, AH-V2, AH-V9, AH-V10** (audit/baseline only; implementation waits). It does not edit `TRACKER.md`, any shared document, any workflow, or any other repo. Owners of other rows (AH-V3/V4/V5/V6/V7/V8/V11/V12/V13) are referenced only where their work item is a dependency or a remediation owner.

## Evidence labels

| Label | Meaning in this note |
|---|---|
| `MEASURED` | Derived in this snapshot from GitHub Actions API run metadata for the stated window (run IDs are GitHub run IDs), or quoted from `CI_BASELINE_2026-12-22.md`, `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md`, `CI_SPEED_LOG.md` with their original run IDs. |
| `READ` | Inspected directly in the cited file/graph at the cited revision during this snapshot (GitHub raw file / `git show` on the cited branch). No execution. |
| `UNVERIFIED` | Not executed, not measured or not instrumented for this note; stated as a gap or a design proposal. |
| `DESIGN` | Proposed in this note; nothing implemented, enabled, scheduled or benchmarked. Treat as `UNVERIFIED` for evidence. |

---

## 1. Method, population and provenance

### 1.1 New in this snapshot (MEASURED)

- **30-day window:** `created=2026-11-23T01:30:00Z..2026-12-23T01:30:00Z` (UTC), primary CI workflow per repo only: `ci.yml` except clinic `ci-test.yml` and workspace `architecture.yml`.
- **Source:** GitHub Actions REST `GET /repos/mshall/<repo>/actions/workflows/<workflow>/runs?created=<window>&per_page=100` via `gh api --paginate` (gh 2.63.2, account `mshall`). GitHub caps one listing at 1,000 runs, so marketplace (1,846) and workspace (1,363) were fetched in two date-split windows and deduplicated by run `id`; unique counts equal the API `total_count`.
- **Primary-CI population:** **5,144 runs** total — 2,554 success, 1,484 failure, 1,104 cancelled, 1 `startup_failure`, 1 without a conclusion at snapshot. **n = 4,038 success+failure** for wall distributions; cancelled runs are excluded from wall percentiles but reported as a cancellation share.
- **All-workflow counts:** per-repo `GET /actions/workflows` (72 workflows across 11 repos) and per-workflow `runs?...&per_page=1` → `total_count` over the same window: **9,797 runs** total, of which 5,144 are primary CI and 4,653 non-primary (deploy, release, synthesis, auxiliary checks).
- **Wall definition (same as `CI_SPEED_LOG.md`):** `updated_at − run_started_at` of the latest attempt, in minutes; it includes runner pickup wait and job dispatch queue. A rerun replaces the earlier attempt; `run_attempt > 1` is reported separately. No `timed_out` runs appeared.
- **Statistics:** P50/P95 use linear interpolation between order statistics (same as numpy/R-7). 95% CIs for P50/P95 are non-parametric bootstrap (4,000 resamples, deterministic seed `20261223`); failure-rate CIs are Wilson 95%. CI widths for n<10 must not be read as stable tails.
- **Coverage is not a full 30 days for every repo:** provider-services only **2026-12-21 02:25Z → 2026-12-22 22:41Z** (~1.9 days); backend-components **2026-12-20 18:55Z → 2026-12-22 14:12Z**; ui-components **2026-12-20 18:49Z → 2026-12-21 00:37Z**; radiology/dental from **2026-12-04**; workspace from **2026-11-30 03:29Z**; the remaining repos start **2026-11-23 21:54–21:56Z**. Per-repo coverage and earliest/latest run IDs are in §1.3.
- **Early-lifecycle skew (MEASURED):** the 30-day window contains early repo bootstrap periods (e.g. marketplace main weeks of 23 Nov and 30 Nov were mostly red; clinic's Dec 7–13 had 26 failures). The CI_SPEED_LOG "last completed 20 main / 10 PR" snapshot is the **current stable-window reference**, not the 30-day aggregate; both are shown in §2.2.

### 1.2 Reused evidence (not remeasured)

| Source read at snapshot | Evidence label | What is reused here |
|---|---|---|
| [`CI_BASELINE_2026-12-22.md`](CI_BASELINE_2026-12-22.md) (PR #429) | MEASURED (existing) | 11-repo primary-CI last-20 main / last-10 PR (p50/p90, failure, reruns, slowest jobs, dominant critical-path job, clinic step profile); `CI_BASELINE_2026-12-22.evidence.json` has raw run/job data for 461 distinct run IDs. |
| [`BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md`](BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md) + `.evidence.json` | MEASURED (existing) | Marketplace/provider last 19 main / 9 PR / 19 / 10 runs with run IDs (§1.1 there): wall P50/P95/max, runner-min P50/P95, queue P50/P95; critical paths; step-level install/prisma/DB/startup; cache hit/miss; jest per shard; artifact handling; flaky evidence; PR open→merge; shard imbalance; all run IDs listed in its §1.1. |
| [`CI_SPEED_LOG.md`](CI_SPEED_LOG.md) 2026-12-23 00:27Z entry | MEASURED (existing) | Current stable-window P50/P95/max/runner-min/queue for all 11 repos; two-service watch run `51202745982`; provider 18.5 m / 95% and clinic 23.1 m / 98% references. |
| [`DECISION_12_OPTION_E_2026-12-23.md`](DECISION_12_OPTION_E_2026-12-23.md) | READ | Constraints (GitHub Free, zero incremental spend, no gate weakening), targets 8/10/15 m, shadow/rollout gates. |
| `_docs/architecture-hardening/ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` + `TRACKER.md` | READ | Targets (30 s / 60 s / 3 m / 2 m / 5 m / 60 s / 8 m / 12 m / 15 m / queue 60 s / first feedback 2 m / cache ≥90% / flaky <0.5% / unnecessary <5% / duplicate builds <5% / blocked time <10%), row assignments and acceptance scenarios. |
| `_docs/ci-speed/PHASE_B_DESIGN_2026-12-23.md` — PR #435, branch `deepseek/phaseb-design` at `8c247807` (not present on `main` at this snapshot) | READ (branch, unmerged) | Impact classes, fail-safe full fallback, shard manifest/aggregate gaps, two-service smoke constraints, shared CI library inventory. Not modified. |
| `_docs/architecture-hardening/deepseek-ah-b1-dependency-graph-2026-12-23.json` + `.md` — PR #438, branch `deepseek/ah-b1` at `43a8eef2` (not present on `main` at this snapshot) | READ (branch, unmerged) | 1,813 nodes / 2,789 edges; ci layer 104 nodes / 187 edges plus 16 cross-layer edges incident to CI nodes (203 total); cross-repo coupling edges; findings F-01…F-10. Not modified. |
| Primary workflow files at `main` for all 11 repos (`gh api .../contents/.github/workflows/<file>?ref=main`) | READ (revision not stamped by API call; snapshot 2026-12-23 05:27–05:36 GST) | Triggers, job counts, `needs:` DAG, shared workspace action pins, cross-repo `uses:`/checkout references for the 11-repo CI graph in §3. |

### 1.3 Per-repo primary-CI coverage and run ID ends (MEASURED)

| Repo | Primary workflow | Earliest created (run ID) | Latest created (run ID) |
|---|---|---|---|
| `kiorly-marketplace` | `ci.yml` | 2026-11-23 21:54:16Z (`45274341525`) | 2026-12-23 00:21:19Z (`51207223669`) |
| `kiorly-provider-services` | `ci.yml` | 2026-12-21 02:25:43Z (`50714197288`) | 2026-12-22 22:41:16Z (`51189030546`) |
| `kiorly-clinic` | `ci-test.yml` | 2026-11-23 21:56:36Z (`45274730952`) | 2026-12-23 01:19:35Z (`51217227386`, no conclusion at snapshot) |
| `kiorly-account` | `ci.yml` | 2026-11-23 21:54:21Z (`45274354577`) | 2026-12-21 02:12:10Z (`50712596925`) |
| `kiorly-pharmacy` | `ci.yml` | 2026-11-23 21:54:28Z (`45274375573`) | 2026-12-21 01:37:51Z (`50708740674`) |
| `kiorly-lab` | `ci.yml` | 2026-11-23 21:54:33Z (`45274387828`) | 2026-12-21 02:40:58Z (`50715947192`) |
| `kiorly-radiology` | `ci.yml` | 2026-12-04 06:49:59Z (`47284396927`) | 2026-12-21 01:14:07Z (`50706098634`) |
| `kiorly-dental` | `ci.yml` | 2026-12-04 01:34:26Z (`47244602598`) | 2026-12-20 23:18:20Z (`50693782140`) |
| `kiorly-workspace` | `architecture.yml` | 2026-11-30 03:29:13Z (`46347362842`) | 2026-12-23 01:16:13Z (`51216666087`) |
| `kiorly-backend-components` | `ci.yml` | 2026-12-20 18:55:53Z (`50666183667`) | 2026-12-22 14:12:07Z (`51078781579`) |
| `kiorly-ui-components` | `ci.yml` | 2026-12-20 18:49:27Z (`50665501067`) | 2026-12-21 00:37:48Z (`50702095589`) |

30-day row-level evidence is reproducible from the endpoint above; every cited run ID is `https://github.com/mshall/<repo>/actions/runs/<id>`.

---

## 2. AH-V1 — 30-day multi-repo baseline, segmentation, critical paths, ranked bottlenecks

### 2.1 Primary CI — 30-day (MEASURED; all completed runs, success+failure wall)

`Runs` = all primary runs in window; `n (S+F)` = success+failure population used for wall percentiles; `Failure %` = failure ÷ (success+failure) with Wilson 95% CI; `Cancelled %` = cancelled ÷ all runs; `Rerun %` = `attempt > 1` ÷ all runs.

| Repo | Workflow | Side | Runs | n (S+F) | P50 m [95% CI] | P95 m [95% CI] | Max m | Failure % [95% CI] | Cancelled % | Rerun % |
|---|---|---|---:|---:|---|---|---:|---|---:|---:|
| `kiorly-marketplace` | `ci.yml` | main | 571 | 397 | 29.9 [28.6, 30.8] | 86.1 [75.2, 100.5] | 217.1 | 50.9% [46.0, 55.8] | 30.5% | 1.8% |
| `kiorly-marketplace` | `ci.yml` | PR | 1275 | 716 | 36.4 [33.9, 38.7] | 138.1 [130.3, 143.5] | 489.4 | 45.4% [41.8, 49.1] | 43.8% | 4.4% |
| `kiorly-provider-services` | `ci.yml` | main | 66 | 59 | 15.2 [12.6, 18.3] | 29.4 [22.3, 34.2] | 44.4 | 100.0% [93.9, 100.0] | 9.1% | 0.0% |
| `kiorly-provider-services` | `ci.yml` | PR | 76 | 61 | 15.2 [13.2, 17.2] | 26.4 [20.9, 31.5] | 31.7 | 100.0% [94.1, 100.0] | 19.7% | 1.3% |
| `kiorly-clinic` | `ci-test.yml` | PR | 423 | 339 | 19.3 [18.9, 20.1] | 30.2 [27.9, 35.0] | 88.6 | 22.4% [18.3, 27.2] | 19.6% | 4.0% |
| `kiorly-account` | `ci.yml` | main | 160 | 157 | 8.5 [8.4, 8.8] | 25.7 [19.5, 32.8] | 82.1 | 29.9% [23.3, 37.5] | 1.9% | 0.6% |
| `kiorly-account` | `ci.yml` | PR | 181 | 175 | 9.9 [9.4, 11.0] | 48.5 [30.2, 63.9] | 150.7 | 20.6% [15.2, 27.2] | 3.3% | 3.9% |
| `kiorly-pharmacy` | `ci.yml` | main | 163 | 146 | 8.6 [7.7, 9.2] | 15.1 [12.4, 21.2] | 137.2 | 37.7% [30.2, 45.8] | 10.4% | 0.6% |
| `kiorly-pharmacy` | `ci.yml` | PR | 85 | 71 | 10.1 [9.4, 10.6] | 29.2 [15.3, 44.1] | 65.4 | 22.5% [14.4, 33.5] | 16.5% | 2.4% |
| `kiorly-lab` | `ci.yml` | main | 143 | 127 | 7.0 [6.8, 8.2] | 13.0 [11.1, 18.9] | 137.4 | 46.5% [38.0, 55.1] | 11.2% | 2.1% |
| `kiorly-lab` | `ci.yml` | PR | 77 | 70 | 9.9 [9.3, 10.3] | 25.1 [15.4, 45.9] | 66.4 | 34.3% [24.2, 46.0] | 9.1% | 10.4% |
| `kiorly-radiology` | `ci.yml` | main | 114 | 105 | 7.4 [7.1, 7.8] | 14.0 [11.0, 18.8] | 43.3 | 19.0% [12.7, 27.6] | 7.9% | 0.9% |
| `kiorly-radiology` | `ci.yml` | PR | 68 | 60 | 7.8 [7.6, 8.0] | 17.8 [10.6, 45.2] | 47.9 | 15.0% [8.1, 26.1] | 11.8% | 4.4% |
| `kiorly-dental` | `ci.yml` | main | 117 | 115 | 4.7 [4.2, 5.2] | 10.7 [8.0, 21.8] | 40.6 | 18.3% [12.3, 26.3] | 1.7% | 0.9% |
| `kiorly-dental` | `ci.yml` | PR | 72 | 71 | 5.7 [5.4, 6.1] | 14.4 [9.6, 44.4] | 47.3 | 22.5% [14.4, 33.5] | 1.4% | 2.8% |
| `kiorly-workspace` | `architecture.yml` | main | 716 | 593 | 1.1 [1.1, 1.2] | 5.9 [4.3, 7.0] | 99.5 | 41.0% [37.1, 45.0] | 17.2% | 0.0% |
| `kiorly-workspace` | `architecture.yml` | PR | 623 | 582 | 1.4 [1.3, 1.4] | 12.5 [9.2, 18.0] | 114.2 | 32.3% [28.6, 36.2] | 6.6% | 5.6% |
| `kiorly-backend-components` | `ci.yml` | main | 67 | 65 | 2.6 [2.6, 2.7] | 4.1 [3.2, 4.9] | 5.8 | 0.0% [0.0, 5.6] | 3.0% | 0.0% |
| `kiorly-backend-components` | `ci.yml` | PR | 93 | 87 | 2.7 [2.6, 2.8] | 4.8 [3.3, 7.5] | 8.1 | 14.9% [8.9, 23.9] | 6.5% | 1.1% |
| `kiorly-ui-components` | `ci.yml` | main | 7 | 7 | 1.6 [0.7, 5.7] | 14.1 [2.9, 17.7] | 17.7 | 0.0% [0.0, 35.4] | 0.0% | 0.0% |
| `kiorly-ui-components` | `ci.yml` | PR | 23 | 14 | 4.0 [1.0, 6.4] | 10.8 [6.4, 12.9] | 12.9 | 14.3% [4.0, 39.9] | 39.1% | 0.0% |

**Other workspace events (MEASURED, excluded from main/PR above):** schedule 21 runs (7 success, 12 failure, 2 cancelled; n=19, P50 1.1 m, P95 18.5 m); workflow_dispatch 3 runs (2 success, 0 failure, 1 cancelled; n=2, P50 0.9 m, P95 1.1 m). Clinic had **0 main CI runs** in the window (workflow is `on: pull_request` only — READ; `ci-test.yml`).

**Read-out (MEASURED):**
- The 30-day window is dominated by historical/early-lifecycle instability, not just duration. Failure % is 50.9% marketplace main / 45.4% PR, 41.0% / 32.3% workspace, 46.5% lab main and 22.4% clinic PR; provider-services is 100% red on both sides (**59/59 main, 61/61 PR**) while still taking 15.2 m P50. These failure percentages are **not** a current-hour state; compare with `CI_SPEED_LOG.md` (§2.2) and the last-day baselines before using them for budgets.
- Cancellation is a first-class volume sink: **1,104 / 5,144 = 21.5%** of primary runs cancelled, highest marketplace PR (559/1,275 = 43.8%), ui-components PR 9/23 = 39.1%, marketplace main 174/571 = 30.5%. `CI_BASELINE_2026-12-22` counted cancelled runs in its main percentages; this extension excludes them from wall but reports them explicitly.
- Rerun runs: **149 / 5,144 = 2.9%** (`attempt > 1`), highest lab PR 8/77 = 10.4%, workspace PR 35/623 = 5.6%, marketplace PR 56/1,275 = 4.4%, clinic PR 17/423 = 4.0%; rerun counts include cancelled reruns and are a proxy for re-execution, **not** flaky-test rate.
- Small n: ui-components main n=7, PR n=14; provider/backend-components are ~2-day samples. Do not compare their P95 directly without reading the CI.

### 2.2 Comparable stable-window view vs 30-day (MEASURED)

The current stable baseline reused from `CI_SPEED_LOG.md` (2026-12-23 00:27Z; primary CI, completed success+failure, main push up to 20, PR up to 10, runner min = P50 of summed job durations) is shown beside 30-day and last-7-day (`created >= 2026-12-16T01:30Z`, same run-level definition). This is **not** a like-for-like cohort (different windows and configs); it is shown to prevent 30-day early-lifecycle numbers from being mistaken for the current state and to seed the comparable-window rule in §4.

| Repo / side | 30d n | 30d P50 / P95 (m) | 7d n | 7d P50 / P95 (m) | CI_SPEED_LOG P50 / P95 (m) | Log runner-min P50 |
|---|---:|---|---:|---|---|---:|
| marketplace main | 397 | 29.9 / 86.1 | 90 | 33.5 / 70.4 | 36.1 / 63.2 | 119.9 |
| marketplace PR | 716 | 36.4 / 138.1 | 298 | 34.3 / 143.5 | 19.4 / 26.5 | 149.4 |
| provider-services main | 59 | 15.2 / 29.4 | 59 | 15.2 / 29.4 | 20.1 / 23.9 | 33.5 |
| provider-services PR | 61 | 15.2 / 26.4 | 61 | 15.2 / 26.4 | 18.0 / 23.9 | 32.7 |
| clinic PR | 339 | 19.3 / 30.2 | 151 | 20.9 / 29.9 | 21.8 / 27.6 | 21.5 |
| account main | 157 | 8.5 / 25.7 | 18 | 9.1 / 18.4 | 9.0 / 18.4 | 14.3 |
| account PR | 175 | 9.9 / 48.5 | 40 | 9.7 / 14.2 | 9.7 / 10.1 | 14.7 |
| pharmacy main | 146 | 8.6 / 15.1 | 17 | 10.2 / 19.6 | 10.1 / 19.1 | 13.8 |
| pharmacy PR | 71 | 10.1 / 29.2 | 30 | 9.9 / 16.0 | 9.4 / 13.8 | 12.3 |
| lab main | 127 | 7.0 / 13.0 | 17 | 10.2 / 14.2 | 10.2 / 14.1 | 15.7 |
| lab PR | 70 | 9.9 / 25.1 | 33 | 9.6 / 17.3 | 8.1 / 12.2 | 14.7 |
| radiology main | 105 | 7.4 / 14.0 | 21 | 7.8 / 14.1 | 7.8 / 14.2 | 7.6 |
| radiology PR | 60 | 7.8 / 17.8 | 30 | 7.8 / 12.9 | 7.8 / 10.4 | 7.5 |
| dental main | 115 | 4.7 / 10.7 | 18 | 5.8 / 7.3 | 5.8 / 7.8 | 5.6 |
| dental PR | 71 | 5.7 / 14.4 | 31 | 5.4 / 11.1 | 5.3 / 6.0 | 5.1 |
| workspace main | 593 | 1.1 / 5.9 | 250 | 1.4 / 6.5 | 1.4 / 1.6 | 1.6 |
| workspace PR | 582 | 1.4 / 12.5 | 370 | 1.4 / 8.1 | 1.3 / 1.7 | 1.6 |
| backend-components main | 65 | 2.6 / 4.1 | 65 | 2.6 / 4.1 | 2.7 / 3.4 | 5.4 |
| backend-components PR | 87 | 2.7 / 4.8 | 87 | 2.7 / 4.8 | 2.7 / 4.4 | 5.4 |
| ui-components main | 7 | 1.6 / 14.1 | 7 | 1.6 / 14.1 | 1.6 / 14.1 | 1.8 |
| ui-components PR | 14 | 4.0 / 10.8 | 14 | 4.0 / 10.8 | 1.2 / 6.2 | 1.7 |

`CI_SPEED_LOG.md` main/PR counts (19/9, 19/10, 9, 19/8, 20/10, 19/9, 20/10, 20/10, 18/10, 20/10, 7/9) are the original log numbers and were not recomputed here. The log states P50-only comparability with the 22 Dec baseline because of P95/cancelled differences; the 30-day column adds a third, wider historical population.

### 2.3 Segmentation — what is measurable and what is not

**By outcome (MEASURED, 30-day success vs failure wall; selected cohorts with n≥5):**

| Repo / side | Success n, P50/P95 (m) | Failure n, P50/P95 (m) | Read-out |
|---|---|---|---|
| marketplace main | 195, 30.4 / 86.3 | 202, 28.8 / 79.9 | similar; duration not explained by outcome alone |
| marketplace PR | 391, 33.8 / 117.2 | 325, 40.8 / 153.1 | failing PR runs run longer; failures include late test failures |
| provider main / PR | 0 | 59, 15.2 / 29.4; 61, 15.2 / 26.4 | all red; no green comparison possible |
| clinic PR | 263, 20.3 / 29.8 | 76, 7.0 / 37.2 | failures often fast (guards/build), success tail drives wall |
| account main | 110, 8.9 / 25.8 | 47, 6.0 / 15.9 | early failures are shorter |
| pharmacy main | 91, 9.7 / 18.1 | 55, 4.2 / 10.5 | early failures are shorter |
| lab main | 68, 8.9 / 15.0 | 59, 5.2 / 9.2 | early failures are shorter |
| workspace main | 350, 1.3 / 6.2 | 243, 0.9 / 3.2 | fast failures; PR failure P95 42.9 m |
| workspace PR | 394, 1.3 / 8.5 | 188, 1.5 / 42.9 | failure tail includes long-running failures |

**By workflow:** primary CI is the workflow measured above. All-workflow 30-day volume (MEASURED `total_count`, run-level only, no duration):

| Repo | Workflows | Primary runs | All-workflow runs | Non-primary | Largest non-primary workflows (runs) |
|---|---:|---:|---:|---:|---|
| `kiorly-marketplace` | 11 | 1,846 | 3,938 | 2,092 | Deploy to kx-test 1,781; drain-superseded-ci 256; infra-plan 27; cross-browser 19 |
| `kiorly-provider-services` | 3 | 142 | 150 | 8 | Deploy to kx-test 6; gitleaks 2 |
| `kiorly-clinic` | 11 | 423 | 1,043 | 620 | PR synth and build 395; Deploy to AWS 197; infra-plan 12; Launch gates 9 |
| `kiorly-account` | 6 | 341 | 681 | 340 | Deploy to kx-test 327; infra-plan 13 |
| `kiorly-pharmacy` | 7 | 248 | 444 | 196 | Deploy to kx-test 186; infra-plan 7; security-scan 3 |
| `kiorly-lab` | 7 | 220 | 409 | 189 | Deploy to kx-test 179; infra-plan 7; security-scan 3 |
| `kiorly-radiology` | 5 | 182 | 723 | 541 | kiorly-pay-compat 185; checkout-integrity 182; Deploy to kx-test 171; security-scan 3 |
| `kiorly-dental` | 5 | 189 | 748 | 559 | checkout-integrity 189; kiorly-pay-compat 189; Deploy to kx-test 175; security-scan 6 |
| `kiorly-workspace` | 10 | 1,363 | 1,456 | 93 | e2e 44; Public sites uptime 37; selftests 9 |
| `kiorly-backend-components` | 2 | 160 | 161 | 1 | gitleaks-debug 1 |
| `kiorly-ui-components` | 5 | 30 | 44 | 14 | visual 11; visual-update-baselines 2; release-dry-run 1 |
| **Total** | **72** | **5,144** | **9,797** | **4,653** | non-primary = 47.5% of all runs |

Deploy/auxiliary workflows are mostly legitimate; their volume is not evidence of waste. No classifier or necessity label exists yet, so **"unnecessary workflow execution <5%" is UNVERIFIED / not computable today**. The data shows where to audit: marketplace deploy-kx-test 1,781 runs, clinic PR synth and build 395 runs beside 423 CI runs, radiology/dental each run two extra PR/push auxiliary workflows at roughly the same count as primary CI.

**By job (reused, MEASURED, not remeasured in this 30-day snapshot):**
- `CI_BASELINE_2026-12-22.md` §3: slowest/dominant jobs per repo, first-attempt success/failure population (n=18–20 main, n=7–10 PR). Examples: marketplace `api-integration (4)` 24.7 m median main (n=18); provider `integration` 18.5 m main / 17.2 m PR; clinic `CI test / CI test` 23.1 m PR; account `browser` 8.5 m; pharmacy `typecheck + tests` 9.3 m main / 8.2 m PR; lab `typecheck + tests` 9.5 m main / 7.2 m PR; radiology `test` 7.6/7.5 m; dental `test` 5.6/5.1 m; workspace `fitness` 1.1/1.2 m; backend-components `unit` 1.7 m and `pack-and-boot-proof` 1.6–1.7 m; ui-components no job >0.3 m median.
- `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md` §7: per-job P50/P95/max tables and per-shard tables; dominant run IDs in its §1.1 list; reference green run `51202745982` job-level detail in §3.1 and §7.
- 30-day runner-minutes, job-level queue, step times and per-shard times were deliberately **not** remeasured; reusing the existing baselines avoids ~5,000 extra job API calls and matches the assignment "reuse numbers/run ids — do not remeasure all".

**By change category / risk (UNVERIFIED):** no impact classifier exists on `main`; `PHASE_B_DESIGN_2026-12-23.md` §1 is design only (shadow not started), and `CI_SPEED_LOG.md` reports "full-suite execution: 100% of measured PR runs; legitimately skipped runs 0". Docs-only, translation-only, styling-only and risk-class durations therefore have **no measured baseline** in this snapshot; the budgets in §4 define how they will be measured once a classifier shadow emits `impact.json`.

**By cache state (reused, MEASURED from run logs; `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md` §4.3):**

| Repo / side | Cache | Hit / total | Hit rate | Notes |
|---|---|---:|---:|---|
| marketplace main | `node-cache` | 200/200 | 100% | npm download cache |
| marketplace main | `jest-int-<shard>` | 61/73 | 83.6% | 60 restore-key + 1 primary; 12 misses |
| marketplace main | `platform-Linux` | 63/88 | 71.6% | only 8 runs since platform adoption |
| marketplace main | `playwright-Linux` / `gitleaks-cache` | 15/18 / 18/18 | 83.3% / 100% | |
| marketplace PR | `node-cache` | 164/164 | 100% | |
| marketplace PR | `jest-int-<shard>` | 41/41 | 100% | all restore-key |
| marketplace PR | `platform-Linux` | 111/150 | 74.0% | misses on first-wave jobs / 3 older shards |
| marketplace PR | `two-service-jest` | 49/55 | 89.1% | 30 restore-key + 19 primary |
| marketplace PR | `two-service-provider-built` | 57/63 | 90.5% | prepare 3/9 hit; shard restores 55/55 |
| provider main | `libs-Linux` | 42/114 | **36.8%** | whole-run cohorts: 7/19 all-hit, 12/19 all-miss |
| provider main | `node-cache` | 114/114 | 100% | |
| provider PR | `libs-Linux` | 24/60 | **40.0%** | 4/10 all-hit, 6/10 all-miss |
| provider PR | `node-cache` | 60/60 | 100% | |

Cold/warm cache state for the 30-day population was **not** remeasured; the table is the current measured cache baseline. Cache effectiveness by build layer (install, Jest transform, vendor, provider-built, Playwright) is reused in §5.1.

**By runner type / queue (reused, MEASURED):** workflows run on GitHub-hosted `ubuntu-latest` (READ from workflow files; AH-B1 ci layer; no self-hosted labels in the 11 primary workflows inspected). The 30-day sample did not fetch job-level runner labels. Queue decomposition from the baseline: job dispatch queue P50 7.0 s across all four marketplace/provider sides; P95 74.1 s marketplace main, 92.5 s marketplace PR, 24.6 s provider main, 21.0 s provider PR. Runner pickup wait (run created → first job started) P50/P95/max: marketplace main 14 s / 1,688 s / 1,907 s; marketplace PR 7 s / 45.2 s / 60 s; provider main 8 s / 314.3 s / 1,145 s; provider PR 7.5 s / 11.3 s / 14 s. 7 of 19 marketplace main runs waited 4.3–31.8 m before the first job. Baseline evidence run IDs: marketplace main pickup waits `50691680805` 261 s, `50736120813` 489 s, `50731816744` 808 s, `50726104624` 1,219 s, `50664370059` 1,529 s, `50667772957` 1,664 s, `50660294669` 1,907 s; provider `51146299454` 1,145 s.

**By runner minutes (reused, MEASURED — `CI_SPEED_LOG.md` and `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md`):** marketplace main **119.9** runner-min P50, PR **149.4**, provider main **33.5**, PR **32.7**; mean runner-min/run: marketplace main 125.3, PR 149.3, provider main 30.8, PR 31.2. Runner-minute family shares: marketplace main `api-integration` shards 75.0% (94.0/run), other PR suites 18.7%, unit/contract 3.1%; marketplace PR two-service 46.9% (70.0/run), api-integration shards 32.9% (49.1/run), other 9.4%; provider `integration` 56.4% main (17.4/run) / 55.3% PR (17.2/run), widget-e2e ~12%, build+boot smoke ~8.4%. Runner/wall fan-out: marketplace PR 8.08× P50, marketplace main 3.32×, provider ~1.75×.

**By repeated execution (MEASURED run metadata, 30-day):**
- 5,085 distinct `(repo, head_sha)` pairs; **57** have more than one completed primary run → **58 extra runs = 1.1% of 5,144** (proxy for repeated execution; includes manual reruns, cancel/re-run and re-pushes of the same SHA, so it is not all avoidable waste).
- **13** SHAs were seen in both a `push` main run and a `pull_request` run; those account for **32 extra runs**. Examples: marketplace `e76cfe9f` runs `50415453806` (push, cancelled) and `50415453379` (PR, failure); pharmacy `816be174` runs `48589129409` (PR, success) and `48591350196` (push, success).
- 6 of the repeated-SHA groups contain both a success and a failure (e.g. clinic `b6304638`: `49272249385` cancelled, `49275031711` success; marketplace `fe209026`: `47574150171` success, `47582664445` failure — RN-level flake/retry signal, not a confirmed test flake).
- 30-day reruns: 149 runs with `attempt > 1` (2.9%); workspace PR 35, marketplace PR 56, clinic PR 17, lab PR 8.

### 2.4 Critical paths (reused, MEASURED; latest-attempt run view, log window)

| Repo | Side | Dominant job (mode over runs) | Dominant P50 | P50 share of wall (range) | Run wall P50 | Gate `ci-required` end P50 / P95 / max |
|---|---|---:|---:|---|---:|---|
| marketplace | main | `api-integration` shard — 19/19 | 27.0 m | **90%** (41–99%) | 36.1 m | 36.07 / 63.17 / 71.72 m |
| marketplace | PR | `api-integration` shard — 7/9; two-service shard — 2/9 (both red) | 14.9 m | **83%** (67–97%) | 19.4 m | **18.33** / 21.84 / 23.17 m |
| provider-services | main | `integration` — 19/19 | 18.5 m | **95%** (40–97%) | 20.1 m | 20.08 / 23.84 / 33.08 m |
| provider-services | PR | `integration` — 10/10 | 17.2 m | **95%** (90–96%) | 18.0 m | 18.01 / 23.86 / 26.08 m |

Additional repos (`CI_BASELINE_2026-12-22.md` §3, MEASURED, first-attempt success/failure runs; clinic n=8; others per table): clinic PR `CI test / CI test` **23.1 m, 98%** (only substantive job; `changes` 0.3 m gates it; n=2 success step profile: `Integration tests (api)` 15.5/14.4 m, typecheck 2.0/1.8 m, unit 2.2/2.0 m, build API+web 1.9/1.8 m, Playwright golden flow 0.5 m); account `browser` **8.5 m, 95% main / 90% PR**; pharmacy `typecheck + tests` **9.3 m main / 8.2 m PR (~90–91%)**; lab `typecheck + tests` **9.5 m main / 7.2 m PR**, `web Playwright` 6.1/6.4 m co-critical; radiology `test` **7.6/7.5 m, 97–98%**; dental `test` **5.6/5.1 m, 98%**; workspace `fitness` **1.1/1.2 m, 89–90%**; backend-components `unit` vs `pack-and-boot-proof` tie (**1.6–1.8 m, 66–68%**; fan-out/aggregation); ui-components no long job (all ≤0.3 m median, dominant share 20–30%, fan-in overhead). Reference green marketplace PR run `51202745982` (head `bd7c8eaa`, 15.1 m wall, 34 jobs, 154.3 runner-min): critical path `api-integration (4)` 10.1 m; two-service aggregate ended 5.0 m before `ci-required`; two-service is still not in `ci-required.needs` (`READ`; workflow comment "until green twice on main").

**30-day context (MEASURED, this snapshot):** 30-day P95 wall is 86.1 m marketplace main, 138.1 m marketplace PR, 29.4/26.4 m provider, 30.2 m clinic PR, 25.7/48.5 m account, 15.1/29.2 m pharmacy, 13.0/25.1 m lab, 14.0/17.8 m radiology, 10.7/14.4 m dental, 5.9/12.5 m workspace, 4.1/4.8 m backend-components, 14.1/10.8 m ui-components. These tails are dominated by historical config runs plus pickup/queue wait; job-level dominant-share statements above come from the stable log window, not the 30-day aggregate.

### 2.5 Ranked bottleneck inventory (facts first; remediation is DESIGN unless labelled MEASURED)

Ordered by expected impact on time-to-validated-change and wasted runner minutes. Estimated gains marked "ESTIMATE" are reused from the baseline/log or derived from measured durations and are **UNVERIFIED** until an experiment is run.

**1. Marketplace `api-integration` shards — critical path + imbalance + no selective execution**
- **Evidence (MEASURED):** `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md` §3/§7.1: longest job 19/19 main, P50 27.0 m = 90% of wall, 75.0% of runner-minutes (1,785.3 m over 19 main runs). Main 4-shard plan imbalanced: max/min median **1.86** (range 1.17–3.04), max/mean 1.21; per-shard P50 20.8/23.0/24.8/24.7 m. Green 10-shard PR run `51202745982`: shards 3.6–10.1 m (max/min 2.78), Jest-only max/min 3.57 (518.6 s vs 145.2 s). 30-day marketplace main P50/P95 29.9/86.1 m (n=397), PR 36.4/138.1 m (n=716). 100% of measured PR runs run full suites; no classifier yet.
- **Root cause:** fixed shard count and coarse LPT/duration inputs (per-suite timings are planning inputs, not per-run refreshed; `shard-times.json` and `integration-durations.json` are checked-in), plus always-on full selection (no change intelligence); `static` prerequisite adds a serial barrier (job enqueue at 2.97 m after run creation; dispatch queue P95 179 s, max 197 s; critical shard `(4)` waited 92 s in `51202745982`).
- **Frequency & impact:** every marketplace main/PR run with code changes; main cost ~27 m critical job and 75% of runner-min; PR green reference critical job 10.1 m vs mean 6.3 m.
- **Affected repos/products:** `kiorly-marketplace` (Marketplace, and shared release validation for Clinic/Pharmacy/Lab/Radiology/Dental products that consume platform/platform-provider images via `kiorly-workspace` release; the service is the shared monolith at this snapshot).
- **Remediation:** dynamic/timing-aware sharding for `api-integration` first (same suite selection, union/manifest proof, fail on missing shard), then targeted selection through the Phase B/E classifier once shadow proves zero unexplained missed regressions; keep full suite on high/unknown/main; do not weaken aggregates. Track shard balance max/mean and dispatch queue with each change.
- **Estimated gain:** **ESTIMATE** ~3 min off critical path from rebalancing the 10-shard plan (`CI_SPEED_LOG` remaining improvement 1); on the green reference, max 10.1 m → mean 6.3 m is a ~3.8 m ceiling if perfectly balanced; targeted selection on low-risk PRs is additional, not yet measured.
- **Risk:** medium (shard plan/completeness; avoid missing suites; no gate change).
- **Priority:** P0 · **Owner:** deepseek (AH-V10 sharding + baseline); aa724 (marketplace classifier, AH-V3) · **Reviewer:** claude.
- **Verification criteria:** every required suite appears exactly once across shards (manifest union = expected project list); aggregate fails on any missing shard; `ci-required` names unchanged; post-change 30-day/7-day P50 and P95 wall for comparable cohort improve without failure-rate increase; shard job max/mean ≤1.2 and all 10 shards complete; cold-cache run still green.

**2. Provider `integration` single job — 95% of wall, unsharded**
- **Evidence (MEASURED):** baseline §3/§7: `integration` dominant 19/19 main and 10/10 PR; P50 18.5 m main (gate 20.08 m), 17.2 m PR (gate 18.01 m), 95% of wall (40–97% main, 90–96% PR); Jest step P50 967 s main / 894 s PR; job P95 20.17 m main / 22.87 m PR, max 21.57 / 25.05 m. 30-day provider main/PR P50 15.2 m, P95 29.4/26.4 m (n=59/61; ~1.9-day sample); all 120 valid runs failed (no-copies/ci-required).
- **Root cause:** one Jest job runs the whole integration project (~80 suites / ~705 tests per baseline §6 item 4) with a single fixed prepare/setup; no sharding or timing-aware split; all jobs are always on (no classifier). Provider `ci.yml` `integration` only needs `changes`; sharding would also reduce wall, not just runner-minutes.
- **Frequency & impact:** every provider CI run; ~17–18.5 m on critical path each; `integration` 56.4% main / 55.3% PR of runner-minutes.
- **Affected repos/products:** `kiorly-provider-services` (provider side of every two-service flow; Marketplace separation; all product/provider-facing flows served by provider).
- **Remediation:** timing-aware sharding of `integration` (e.g. 3–4 shards first; measure per-suite durations from JUnit/JSON reports, not assumptions); preserve independent DB per shard, signed-port real provider tests, tenant isolation; add manifest/aggregate completeness check. Coordinate provider service owner ab6e41e2; no change until benchmark approved. Also fix `no-copies` coupling (AH-D4) separately because all-red masks latency signal.
- **Estimated gain:** **ESTIMATE (reused)** "shard it, up to about 8 min" (`CI_SPEED_LOG` remaining improvement 2); derived: 18.5 m job with ~16.1 m Jest step plus ~2.4 m fixed overhead; 4 balanced shards ⇒ ~4–7 m wall (UNVERIFIED; benchmark 2/3/4/6 shards first).
- **Risk:** medium (shard completeness; DB/port isolation; provider real execution must remain).
- **Priority:** P0 · **Owner:** deepseek (AH-V10 sharding) with ab6e41e2 (provider workflow/service owner) · **Reviewer:** claude.
- **Verification criteria:** benchmark matrix (shard count vs P50/P95 wall, runner-min, max/mean, failure rate); shard suite union = expected list, no duplicates; aggregate fails on missing shard; provider integration green on a known-good SHA with same assertions; no reduction in test count (≈705 tests) or real-provider coverage; cold-run green.

**3. Runner pickup / dispatch queue tail — hidden wall multiplier**
- **Evidence (MEASURED):** baseline §4.1: marketplace main 7/19 runs waited 4.3–31.8 m before first job (P95 28.1 m runner pickup); provider main max 33.1 m (`51146299454`) due to 19.1 m pickup; marketplace PR dispatch queue P95 179 s, max 197 s, critical api shard `(4)` 92 s queue in `51202745982`; all-job dispatch queue P50 7.0 s. 30-day P95−P50 gaps: marketplace main 86.1−29.9, PR 138.1−36.4; account PR 48.5−9.9; pharmacy PR 29.2−10.1; lab PR 25.1−9.9; workspace PR 12.5−1.4; dental PR 14.4−5.7.
- **Root cause:** GitHub Free account concurrency/20-job limit inference (peak concurrency observed 19 in `51202745982`; account limit 20 is inference, not proven), many parallel shard jobs on PR, `static` serial prerequisite before api-integration and Playwright/SEO, and runner pool congestion on main; `api-integration` shards all start after `gate/changes/static`.
- **Frequency & impact:** tail driver; four longest marketplace main runs (59.3–71.7 m wall) had dominant-shard share only 41–62% because of wait; provider max 33.1 m includes 19.1 m wait; 30-day P95 gaps across all medium repos.
- **Affected repos/products:** marketplace and provider (worst tails), account/pharmacy/lab/workspace (P95 gap), shared GitHub account all repos.
- **Remediation:** runner capacity/concurrency audit (claude AH-V5) with 1/3/5/10/20 agent simulation (no needless external traffic); per-repo/workflow concurrency controls; prioritize `api-integration` critical shard dispatch or remove `static` from its path only if typecheck can complete safely in parallel; reduce simultaneous api shards if benchmark shows wall unchanged and runner-min lower; measure pickup wait P95 per run; do not use custom central scheduler first.
- **Estimated gain:** **ESTIMATE** up to tail reduction of 20–30 m on affected main runs (baseline pickup max 31.8 m; four wall tails 59–72 m); PR dispatch queue reduction 1–3 m (`CI_SPEED_LOG` remaining improvement 3: 1–3 m). End-to-end includes queue by definition, so queue stays in wall even when reported separately.
- **Risk:** medium (capacity/cost; GitHub Free constraint; starvation if not fair).
- **Priority:** P0 · **Owner:** claude (AH-V5 runner capacity/concurrency); deepseek supplies baseline/verification; aa724/ab6e41e2 for per-repo job graph changes · **Reviewer:** claude.
- **Verification criteria:** runner pickup P95 ≤60 s and dispatch queue P95 ≤60 s for eligible cohorts; no increase in failure/cancel rate; concurrency simulation shows fair ordering and no runaway parallelism; 30-day/7-day wall tail improves on comparable config; queue is reported separately but included in end-to-end.

**4. Reliability noise — red guards, red-but-merged PRs, gate blind spot**
- **Evidence (MEASURED):** baseline §4.8/§5: provider red **29/29** log-window runs (19/20 main, 10/10 PR; `no-copies` 29/29, deterministic duplicate-guard exit 1); all 16 recent provider merged PRs had failing final-head runs (0/16 green), 5 merged before the run ended; marketplace PR 7/9 failed attempt 1 but only 4/9 failed required `ci-required` (3 red only on non-required two-service); 30-day: provider **120/120** valid runs failed (59 main + 61 PR), marketplace PR failure 45.4% [41.8–49.1], clinic PR 22.4% [18.3–27.2], workspace main 41.0%; 30-day reruns 149/5,144 = 2.9%; cancelled 21.5%.
- **Root cause:** duplicate-guard gate reads live marketplace main / cross-repo duplicate baseline (AH-B1 F-10); provider CI never enforcement; `two-service` not in `ci-required.needs`; historical high failure before recent stabilization; required-check semantics differ from full-run result.
- **Frequency & impact:** every provider run red; 16/16 provider PR merges not waiting for green; marketplace 3/9 red runs with green gate; wasted reruns and cancellation; undermines regression alerting (can't compare success/failure durations cleanly).
- **Affected repos/products:** provider (all products using provider), marketplace PR gate, all consumers of shared CI trust.
- **Remediation:** decouple duplicate guard from live marketplace main (versioned manifests, AH-D4, owner ab6e41e2); promote `two-service` into `ci-required.needs` only after documented green-twice-on-main condition and coordinator assignment; aggregate must fail on any selected mandatory job failure/skip (Phase B design §2, not implemented); report both run-green and gate-green until then. No gate weakening.
- **Estimated gain:** trust + fewer reruns/cancellations; not a direct wall-minute estimate. Enables valid green baseline for all other changes.
- **Risk:** high (required-check/branch-protection semantics; must not silently weaken or bypass).
- **Priority:** P0 · **Owner:** ab6e41e2 (AH-D4/provider CI); claude coordinator for gate policy; deepseek reports evidence · **Reviewer:** claude.
- **Verification criteria:** provider `no-copies` green on main/PR; `ci-required` green ⇔ required selected jobs all green; no merged PR in a 7-day/30-PR observation window with failing required head run; marketplace two-service promotion evidence (two consecutive green main runs) recorded; gate names unchanged.

**5. Cache cohort cliffs — provider `libs-Linux` and marketplace `platform-Linux`**
- **Evidence (MEASURED):** baseline §4.2–4.3: provider `libs-Linux` hit **36.8%** main (42/114; 7/19 runs all-hit vs 12/19 all-miss) and **40.0%** PR (24/60; 4/10 vs 6/10); hit median prepare ~35.5 s vs miss ~153.5 s ⇒ ~118 s added per job, ×6 jobs ≈ **11.8 runner-min per miss-run**. Marketplace `platform-Linux` hit **71.6%** main (63/88; only 8 runs since adoption) and **74.0%** PR (111/150); hit setup median 39 s vs miss 118 s. Misses happen in lockfile-change cohorts across all first-wave jobs at once.
- **Root cause:** shared cache key includes `prisma/schema.prisma` + `libs.lock.json` (provider) / `libs.lock.json` (marketplace); any change invalidates all parallel jobs together; no build-once artifact promotion for vendor libs; old/restore-key fallback limited.
- **Frequency & impact:** provider 12/19 main + 6/10 PR miss-runs; marketplace 5 runs main (platform era) / 39 job misses PR. Compute impact per miss-run ~6.6 runner-min marketplace first-wave (5 jobs × 79 s) and ~11.8 runner-min provider. 
- **Affected repos/products:** provider-services (all runs), marketplace (all runs after platform adoption).
- **Remediation:** fix cache key/cohort design first (e.g. immutable vendor artifact per lockfile hash built once in a single prepare job and restored by all jobs; avoid per-job rebuild; cache keyed by lockfile+platform pin+toolchain); validate cold-cache hit/miss; then evaluate remote/distributed cache per §5.1. Cache is never release evidence; no secrets/patient data.
- **Estimated gain:** **ESTIMATE (derived from MEASURED medians):** raising provider `libs` job-cache hit to ≥90% (from 36.8% main / 40.0% PR) avoids ~61 of 72 main job misses (≈120 runner-min per 19 main runs ≈ 6.3/run) and ~30 of 36 PR job misses (≈59 runner-min per 10 PR runs ≈ 5.9/run). Marketplace platform hit 74–72% → ≥90% similarly saves ~6.6 runner-min per miss-run. All to be verified by benchmark.
- **Risk:** low (cache correctness; cold fallback must remain; no release evidence from cache).
- **Priority:** P1 (cache is AH-V10 P1 item; measured waste makes it high-leverage) · **Owner:** deepseek (evaluation), ab6e41e2/aa724 for repo cache key changes · **Reviewer:** claude.
- **Verification criteria:** hit rate ≥90% per eligible cache cohort (cold and warm separately); cold-cache forced-miss run green; corrupt/expired-cache recovery; no secrets/patient data in cache; reduced runner-min with wall not worse; cache hit reported per job and per run cohort.

**6. `two-service` — 46.9% of PR runner-minutes; prepare miss and shard imbalance**
- **Evidence (MEASURED):** baseline §2/§3/§7.2: two-service = **46.9% of marketplace PR runner-minutes** (630.2 m over 9 runs; 70.0 m/run) but usually **not** critical path (finished 5.0 / 0.8 / 2.1 m before `ci-required` on three green runs); 10-shard green `51202745982`: shards 4.2–8.3 m job, max/min 1.99, Jest max/min 2.49, max/mean 1.37; 9-shard red `51198380967` shard 3 Jest 705.5 s vs min 265.7 s (max/min 2.66); `two-service-prepare` miss n=6: P50 3.00 m, P95 3.46 m, max 3.48 m vs hit 0.10–0.15 m; built-provider cache hit runs 3/9 prepare; shard restores 55/55.
- **Root cause:** 10 fixed shards computed from stale `shard-times.json` (measured on run `51198380967`, 70 suites Σ3,434 s); prepare cache key misses all/ none cohorts with lockfile changes; two-service not in required gate so priority/scheduling may not reflect its cost; boot/DB setup repeated per shard (~75–86 s overhead beyond Jest per baseline/Phase B).
- **Frequency & impact:** every code PR (9 completed PR runs window; 10 shards each); ~70 runner-min/run; prepare miss adds 2.4–3.5 m before shards start; 6/6 shard restore success on hits.
- **Affected repos/products:** marketplace PR (and any consumer that promotes two-service to required), provider real-provider verification.
- **Remediation:** keep two-service parallel/non-critical unless evidence changes; refresh timings from real per-suite runs (dynamic sharding §5.2) and rebalance; fix prepare cache hit (cohort key) or build once from pinned provider; benchmark shard counts (e.g. 6/8/10) for wall and runner-min before changing the 10; do not add shards while api-integration is critical (adds runner-min without wall gain).
- **Estimated gain:** **ESTIMATE** prepare-hit savings ~2.4–3.5 m off two-service chain start on 6/9 runs; rebalance of two-service 10 shards from max/min 1.99 toward ~1.2 could cut ~1.5–2 m from its chain (but it is not critical today); runner-min reduction via fewer/more balanced shards, not wall. Re-measure after api-integration changes.
- **Risk:** low–medium (coverage preservation; shard completeness; real provider).
- **Priority:** P1 · **Owner:** deepseek (sharding/eval) with aa724 (marketplace) and ab6e41e2 (provider built artifact) · **Reviewer:** claude.
- **Verification criteria:** cold/warm prepare hit rate; shard suite union/partition proof (Phase B design §2.2/§4); no missing shard; full 738 tests preserved; runner-min reduced without wall P95 regression; aggregate green only when all shards present.

**7. Clinic PR — single reusable job dominates wall; PR-only workflow**
- **Evidence (MEASURED):** `CI_BASELINE_2026-12-22.md` §3: `CI test / CI test` 23.1 m median, 98% of wall (n=8 PR first-attempt); only other job `changes` 0.3 m; step profile n=2: `Integration tests (api)` 15.5/14.4 m, typecheck 2.0/1.8 m, unit 2.2/2.0 m, money-path coverage 2.1/1.9 m, build API+web 1.9/1.8 m, Playwright golden flow 0.5 m. 30-day clinic PR P50 19.3 m / P95 30.2 m (n=339), failure 22.4% [18.3–27.2]; `CI_SPEED_LOG` P50 21.8 / P95 27.6 m; 0 main CI runs (PR-only `ci-test.yml`, READ).
- **Root cause:** one reusable workflow job sequentially runs integration + typecheck + unit + money-path + build + Playwright; no sharding inside `ci-test-reusable.yml`; no main-branch verification path (PR-only); docs/translation paths not classified (changes action older pin `48179f42…`).
- **Frequency & impact:** every clinic PR; 15 m+ inside one job; 30-day 339 valid runs; high tail.
- **Affected repos/products:** `kiorly-clinic` (Clinic product; and shared `ci-test-reusable.yml` pattern).
- **Remediation:** inspect `ci-test-reusable.yml` job graph; split independent checks into parallel jobs only where no duplicate setup outweighs gain; shard `Integration tests (api)` with manifest/full suite; add change intelligence via Phase B design before selective runs; keep PR-only until a safe main verification design exists (decision recorded, not assumed). Update older workspace action pin only through normal review.
- **Estimated gain:** **ESTIMATE** splitting the 15 m integration step across 2–3 shards could move wall from ~23 m to ~12–15 m if fixed overhead ~2–3 m; UNVERIFIED until step/suite timing is measured. Current 30-day P50 19.3 m already below log 21.8 m; budget target remains high-risk 12 m / full 15 m.
- **Risk:** medium (reusable workflow change; database/isolation; product coverage).
- **Priority:** P1 · **Owner:** deepseek (sharding evaluation) with clinic CI owner (coordinator to assign); aa724/ab6e41e2 for shared `ci-test-reusable` if promoted · **Reviewer:** claude.
- **Verification criteria:** per-suite timing manifest; full clinic suite/assertions preserved; shard aggregate fails on missing leg; 30-day/7-day P95 wall reduced; PR-only fact and no-main gap documented in CI budget; no new required check names broken.

**8. Account / Pharmacy / Lab — long single test jobs with no change intelligence or timing-aware split**
- **Evidence (MEASURED):** `CI_BASELINE_2026-12-22.md` §3: account `browser` 8.5 m (95% main / 90% PR); pharmacy `typecheck + tests` 9.3 m main / 8.2 m PR (~90–91%); lab `typecheck + tests` 9.5 m main / 7.2 m PR, Playwright 6.1/6.4 m co-critical. 30-day P50/P95: account main 8.5/25.7, PR 9.9/48.5; pharmacy main 8.6/15.1, PR 10.1/29.2; lab main 7.0/13.0, PR 9.9/25.1. All three use shared workspace `changes`/`aggregate` at `88d1e5c7…` (READ primary workflows) with docs-only regex only; no class/targeted selection.
- **Root cause:** always-on full tests; single `browser` or `typecheck+tests` job; older repo-specific setup; PR tails include queue/pickup and long e2e; no classifier (Phase B design only covers marketplace/provider first; other repos need adoption by design §11).
- **Frequency & impact:** every account/pharmacy/lab PR and main run; 7–10 m P50 critical job; 30-day P95 up to 48.5 m account PR.
- **Affected repos/products:** `kiorly-account`, `kiorly-pharmacy`, `kiorly-lab` (Account, Pharmacy, Lab products).
- **Remediation:** after marketplace/provider pattern proven, extend Phase B classifier design to these repos (per-repo boundary-aware rules); split `browser`/`typecheck+tests` where independent; measure dispatch queue vs execution with the same 10% rule; do not add sequential required gates to small repos.
- **Estimated gain:** **UNVERIFIED**; first target is reducing tail and runner-min via change intelligence and concurrency, not shaving 1–2 m from already ~8–9 m P50. Candidate gain only after per-suite timing measurement.
- **Risk:** medium (product-specific coverage, multi-repo rollout).
- **Priority:** P1 · **Owner:** repo owners (coordinator to assign) + deepseek baselines/budgets · **Reviewer:** claude.
- **Verification criteria:** budget per workflow documented (§4); comparable-cohort P50/P95 trend; no change to required check names; full suite/regression preserved; classifier shadow accuracy proof before enforcement (Decision §9).

**9. Superseded/repeated execution and duplicate triggers**
- **Evidence (MEASURED):** 30-day cancelled 1,104/5,144 = 21.5% (marketplace PR 43.8%, main 30.5%, ui PR 39.1%); 58 extra runs on 57 repeated `(repo, sha)` pairs = 1.1% of 5,144; 13 SHAs pushed and PR'd (32 extra runs); 6 repeat groups mixed success/failure; all-workflow 9,797 runs with 4,653 non-primary (47.5%) — marketplace deploy-kx-test 1,781, clinic PR synth and build 395 beside 423 CI runs, radiology/dental auxiliary workflows each 182–189. `drain-superseded-ci` 256 runs. Baseline `CI_BASELINE_2026-12-22` recorded 6/297 rerun runs (2.0%) over the older sample; our 30-day 2.9% is a different window.
- **Root cause:** superseded PR runs cancelled by concurrency/cancel policy (legitimate where safe); repeated same-SHA runs from manual/automatic retries or push+PR event overlap; deploy workflow_run per main CI; auxiliary workflows duplicate triggers; no label of "unnecessary".
- **Frequency & impact:** cancellation saves compute but inflates run counts and denominator; duplicate same-SHA runs waste runner-min and confound flake/regression metrics; 21.5% cancelled means naive wall/failure rates need clear denominators.
- **Affected repos/products:** all 11; worst marketplace PR/main, ui-components PR, clinic/radiology/dental auxiliary workflows.
- **Remediation:** AH-V6 superseded-run cancellation audit (ab6e41e2) with safety exclusions; AH-V7 merge-queue/PR throughput; audit workflow triggers for duplicate push+pull_request on identical inputs; report unnecessary execution numerator/denominator once classifier exists; keep cancellation safety (no cancel of deploys/migrations/security/release validation).
- **Estimated gain:** **UNVERIFIED**; cancelled runs already save compute (not counted as savings here); eliminating 58 extra same-SHA runs is at most ~1.1% of primary runs; eliminating duplicated workflow triggers could be larger (non-primary volume 47.5%, but deploy jobs are mostly legitimate). Compute savings must be measured by runner-min, not run count.
- **Risk:** medium (cancelling required checks/deploys unsafe; never count cancelled required check as passed).
- **Priority:** P0/P1 (V6/V7 owner) · **Owner:** ab6e41e2 (AH-V6 cancellation), claude (AH-V7 merge queue); deepseek baseline evidence · **Reviewer:** claude.
- **Verification criteria:** no partial deploy/orphaned infra/locked DB from cancellation; latest PR candidate fully verified; duplicate triggers eliminated without reducing required checks; repeated-SHA and cancelled denominators reported separately; no falsely green aggregate.

**10. Flaky-test signal and missing flaky register**
- **Evidence (MEASURED from baseline §4.8; run IDs there):** confirmed flaky (failed then passed on rerun same SHA): (a) marketplace main `50650747386` (`cd571ca1`), `api-integration (3)`, `medical travel › agency: onboarding, counterparty agreements, publication rules, private comparison and accepted quotation`; (b) marketplace PR `51068325038` (`b409e0c2`), `api-integration (4)`, `passport care (listings, booking, requests, trust, activation) › last-slot race: ten concurrent requests for one slot, exactly one wins, capacity never exceeds 1, the losers get alternates`. Suspected high-contention (no rerun): `workstream C: durable exceptions + authoritative revenue (private DB) › exception lifecycle › two concurrent first touches create exactly one live rec` in `api-integration (2)` on main runs `50724913219`, `50687575777`, `50660294669`, `50659590751` (4/19 main runs, distinct SHAs). Single-occurrence performance-sensitive (not proven flaky): `ADR-101 communications hub ingress › with gate evidence (test fixture) › rate budgets: over the per-product ingress budget is 429 RATE_LIMITED`, `50660294669`; `attribution decisions › p99 decision latency on seeded data (1 000 touches, 100 decisions) stays under 150 ms`, `51040923106`. Provider deterministic failures not flaky: `51150035799` (OpenAPI committed vs live), `51046456292` (provider-directory.search HTTP 500; launch gate expected 403 got 500). 30-day rerun run count 149/5,144 = 2.9% (Table §2.1); rerun rate includes cancelled reruns and is not test-level flaky rate.
- **Root cause:** no flaky register yet; Jest default reporter per-file durations not emitted per run; reruns happen (2 of 57 log-window runs) without test-level signature ownership; high-contention concurrency tests with timing/race sensitivity; slow performance assertions.
- **Frequency & impact:** 2 confirmed flaky tests in the 57-run log window; 4/19 main runs for the suspected concurrent-first-touch test; each flake triggers re-run and can turn green into red, extends wall (e.g. `51068325038` PR took 2h42m36s from creation to final success across attempts); exact test-level rate is **UNVERIFIED** (needs JUnit/JSON parse over attempts).
- **Affected repos/products:** marketplace API integration (payments/consent/booking-adjacent domains require protection); provider real integration (deterministic failures currently), all repos with retries.
- **Remediation:** create flaky register (§5.3) seeded from baseline evidence; parse JUnit/JSON results for each attempt; classify confirmed/suspected/not-flaky; fix root cause; no unlimited retries/loose timeouts; passing retry never erases failure; quarantine only justified, owned, time-bounded, visible; never quarantine payment, security, consent, booking, tenant-isolation, integrity coverage.
- **Estimated gain:** **UNVERIFIED**; lower rerun/cancel noise and false reds; baseline rerun count 149 runs/30d is an upper bound on recovery costs.
- **Risk:** low for register/detection; medium for quarantine decisions (protected domains).
- **Priority:** P1 · **Owner:** deepseek (AH-V10 flaky register) with aa724/ab6e41e2 for test fixes · **Reviewer:** claude.
- **Verification criteria:** register fields complete for every detected flake; <0.5% test-level flaky rate target with numerator/denominator/window/min sample; protected-domain quarantine count = 0; confirmed flaky seeds have owner, root cause, status, expiry; rerun success still recorded as initial failure.

**Not bottlenecks (MEASURED, do not prioritize for speed):** artifact handling (21 artifacts / 437.5 KiB max; upload P50 1 s, max 3 s; aggregate download 0.5–1 s; ~20 s runner time per 10-shard run), DB create/migrate (two-service DBs + provider migrate P50 3 s, P95 9 s, max 10 s; `CREATE DATABASE` per api shard 0–1 s), provider startup (4 s P50, P95 5 s), Prisma generate (3–6 s), `node-cache` (100% hit), checkout (1–3 s), `two-service` prepare on hit 0.1–0.15 m. Small repos near floor: workspace fitness 1.1–1.2 m, backend-components ~1.7 m jobs, ui-components no job >0.3 m median — adding a new sequential gate >1–2 m would become critical path there.

---

## 3. AH-V2 — Repository and workflow dependency graph

### 3.1 AH-B1 status at this snapshot

- **Not merged into `main`.** PR **#438** `docs(hardening): AH-B1 machine-readable dependency graph` is open; branch `deepseek/ah-b1` is at `43a8eef23d723eec097164b2cf941c48570aa639` and contains `_docs/architecture-hardening/deepseek-ah-b1-dependency-graph-2026-12-23.json` and `.md` (`READ`, branch; `main` at `6916ed7d` does not contain it). The graph file is referenced by its branch path in this note; if #438 merges unchanged the file path is the same.
- **AH-B1 inventory (`READ`):** **1,813 nodes / 2,789 edges** across layers `runtime, build, package, db, api, event, config, flag, ci, deploy`; CI layer **104 nodes / 187 edges** (plus 16 cross-layer edges incident to CI nodes → 203 CI-incident edges): 24 workflows, 70 jobs, 8 composite actions, 2 external actions for marketplace, provider-services, workspace and backend-components. Snapshot commits inside AH-B1: marketplace `ae689c65`, provider `0c70268f`, backend-components `4de02872`, workspace `b72ec77f`.
- **Coverage gap:** AH-B1 does not include clinic, account, pharmacy, lab, radiology, dental or ui-components workflows (the 11-repo baseline does). §3.2/§3.3 add those at primary-workflow level (`READ` from current `main` files during snapshot, 2026-12-23 05:27–05:36 GST); full package/runtime/DB graph for those repos remains **UNVERIFIED / outside AH-B1**.

### 3.2 Repository dependency graph (READ)

| From | To / reference | Means | Evidence |
|---|---|---|---|
| `kiorly-marketplace` CI (`two-service-prepare`, `two-service-shard`, `two-service`, `api-integration`) | `kiorly-provider-services` at `.github/ci` `provider.ref` **`addcd9cb…`** | Checks out provider sparse/full; builds peer provider from checked-out source for real two-service; 4 jobs (`checks_out_provider_at_pin`) | AH-B1 graph edges `checks_out_provider_at_pin` ×4, `builds_peer_service_from_checked_out_source` ×4; AH-B1 F-04 notes pin `addcd9cb…` differs from provider `origin/main` `0c70268f`. `READ` workflow `.github/workflows/ci.yml` lines 84/281. |
| `kiorly-marketplace` CI and `kiorly-provider-services` CI | `kiorly-backend-components` `@kiorly/platform` pin **`4de02872…`** | Vendor/bootstrap builds pinned platform package into each service; 11 jobs consume pinned platform package | AH-B1 `consumes_pinned_platform_package` ×11; `libs.lock.json` pins in both services; AH-B1 F-09 package modularity. |
| `kiorly-provider-services`, `kiorly-account`, `kiorly-pharmacy`, `kiorly-lab`, `kiorly-backend-components` CI | `kiorly-workspace/.github/actions/changes@88d1e5c7…` + `aggregate@88d1e5c7…` | Shared docs-only `changes` gate and `ci-required` aggregate; pinned workspace SHA | `READ` current primary workflow `uses:` lines (provider lines 31/187; account 25/183; pharmacy 29/172; lab 29/175; backend-components 22/107); AH-B1 `uses_external_action` ×4 for provider/bc changes+aggregate. |
| `kiorly-backend-components` CI | `kiorly-workspace/.github/workflows/kiorly-gitleaks.yml@88d1e5c7…` | Reusable gitleaks workflow pinned SHA | `READ` workflow line 99; AH-B1 `calls_reusable_workflow` (`bc:ci:gitleaks → workspace:kiorly-gitleaks.yml`, ref `88d1e5c7…`). |
| `kiorly-clinic` CI (`ci-test.yml`) | `kiorly-workspace/.github/actions/changes@48179f42…` (older pin) | Shared docs-only changes gate; clinic now on older workspace pin than the 88d1e5c7 group | `READ` `ci-test.yml` line 33; Phase B design §5.1. |
| `kiorly-radiology`, `kiorly-dental` CI | `kiorly-workspace/.github/actions/setup-node-cached@48179f42…` and `playwright-cache@48179f42…` (older pin) | Shared node/npm and Playwright cache setup; no `changes`/`aggregate` workspace action in these ci.yml files | `READ` radiology `ci.yml` lines 31/36, dental `ci.yml` lines 30/35. |
| marketplace deploy/release jobs (`deploy-kx-test-services`, `deploy-kx-test`) and provider deploy job | `kiorly-workspace/.github/workflows/kx-test-release.yml@main` (mutable) | Reusable release workflow; 4 marketplace calls + 1 provider call; release input uses mutable workspace main | AH-B1 `calls_reusable_workflow` ×5, `triggers_release` ×4; AH-B1 F-04/F-10. |
| marketplace CI/deploy build jobs | `kiorly-backend-components` platform image / provider-svc image inputs | Builds images `platform`, `platform-marketplace` (via Dockerfile.service), legacy `platform-provider`, `provider-service`, seed; cross-layer build input | AH-B1 `builds_image` ×10, `build:*` nodes; `READ` AH-B1 graph. |
| marketplace, provider, clinic, account, pharmacy, lab, radiology, dental, workspace, backend-components, ui-components | `kiorly-contracts` 2.0.0, `kiorly-pay-contract` 2.0.0, `engines` 1.0.0, `patient-identity` 0.5.0 (vendored/tarball or pinned) | Shared contracts and identity pinned via `libs.lock.json`/`vendor/`; external repos not in the 11-repo CI measurement | AH-B1 §0/§build (`@kiorly/contracts 2.0.0`, `@kiorly/pay-contract 2.0.0`, `engines 1.0.0`, `patient-identity 0.5.0`; marketplace commits tarballs in `vendor/`). |
| `kiorly-marketplace` ↔ `kiorly-provider-services` runtime | 16 signed HTTP ports; 17 provider→marketplace bridges; TEST `KX_PROVIDER_SPLIT=on` with 3 REMOTE marketplace ports (`owner-read`, `owner-write`, `service-handle`) | Runtime coupling not CI-only; TEST override only on this snapshot; provider `.env.example` also declares pay/notify/patient-identity REMOTE | AH-B1 runtime layer (16 ports, 41 handles, 17 bridges) and F-05/F-06; read-only from AH-B1, not re-audited here. |

### 3.3 Workflow dependency graph — primary workflows (READ files; counts MEASURED 30-day)

| Repo | Primary workflow | Triggers | Jobs | Job `needs:` structure (README: `x ← needs`) | Shared/cross-repo `uses:` in primary workflow |
|---|---|---:|---|---|---|
| `kiorly-marketplace` | `ci.yml` | push, pull_request | 16 | `gate`; `secrets/api/static/changes` ← gate; `api-integration` ← gate, changes, static; `two-service-prepare` ← gate; `two-service-shard` ← gate, prepare; `two-service` ← two-service-shard; `workspaces`/`security-edge` ← gate; `mobile`/`web-apps` ← gate, changes; `playwright-hermetic`/`site-audit` ← gate, changes, static; `ci-required` ← gate, secrets, api, static, changes, api-integration, workspaces, mobile, security-edge, web-apps, playwright-hermetic, site-audit (two-service NOT in needs) | local `./.github/actions/setup`; checkout provider-services at pin for two-service/api-integration; deploy jobs call workspace `kx-test-release.yml@main` |
| `kiorly-provider-services` | `ci.yml` | push, pull_request | 10 | `changes`; `tree-gate/no-copies/typecheck/unit/build-and-boot-smoke/integration/widget-e2e` ← changes; `gitleaks` (local reusable `./.github/workflows/gitleaks.yml`); `ci-required` ← changes, tree-gate, no-copies, typecheck, unit, integration, widget-e2e, build-and-boot-smoke, gitleaks | workspace `changes@88d1e5c7…`, `aggregate@88d1e5c7…`; local prepare action; `gitleaks.yml` |
| `kiorly-clinic` | `ci-test.yml` | **pull_request only** | 2 | `changes`; `ci_test` ← changes, calls local `./.github/workflows/ci-test-reusable.yml` | workspace `changes@48179f42…` (older pin) |
| `kiorly-account` | `ci.yml` | push, pull_request | 7 | `changes`; `test/seo/bundles/security-edge/browser` ← changes; `ci-required` ← all six | workspace `changes@88d1e5c7…`, `aggregate@88d1e5c7…` |
| `kiorly-pharmacy` | `ci.yml` | pull_request, push | 5 | `changes`; `ci/web-bundle/web-e2e` ← changes; `ci-required` ← changes, ci, web-bundle, web-e2e | workspace `changes@88d1e5c7…`, `aggregate@88d1e5c7…` |
| `kiorly-lab` | `ci.yml` | pull_request, push | 5 | same structure as pharmacy | workspace `changes@88d1e5c7…`, `aggregate@88d1e5c7…` |
| `kiorly-radiology` | `ci.yml` | push, pull_request | 1 | `test` (no needs) | workspace `setup-node-cached@48179f42…`, `playwright-cache@48179f42…`; auxiliary `checkout-integrity.yml` + `pay-compat.yml` also ran 182/185 runs (READ counts; workflow refs not inspected — UNVERIFIED) |
| `kiorly-dental` | `ci.yml` | push, pull_request | 1 | `test` (no needs) | workspace `setup-node-cached@48179f42…`, `playwright-cache@48179f42…`; auxiliary `checkout-integrity.yml` + `pay-compat.yml` each 189 runs (READ counts; refs not inspected — UNVERIFIED) |
| `kiorly-workspace` | `architecture.yml` | push, pull_request, workflow_dispatch, schedule | 2 | `fitness`, `brand` (parallel, no needs) | no cross-repo `uses:` in architecture.yml; workspace itself publishes the shared actions/reusable workflows above |
| `kiorly-backend-components` | `ci.yml` | push, pull_request | 9 | `changes`; `tree-gate/typecheck/unit/pack-and-boot-proof/package-guards/consumer-guard` ← changes; `gitleaks` (workspace reusable); `ci-required` ← changes, tree-gate, typecheck, unit, pack-and-boot-proof, consumer-guard, package-guards, gitleaks | workspace `changes@88d1e5c7…`, `aggregate@88d1e5c7…`, `kiorly-gitleaks.yml@88d1e5c7…` |
| `kiorly-ui-components` | `ci.yml` | push, pull_request | 9 | `tokens/typecheck/unit/a11y/public-api/pack-smoke/naming/secrets` (parallel, no needs); `ci-required` ← all eight | no cross-repo `uses:` in primary workflow (READ) |

**Workflow-level cross-repo coupling from AH-B1 (READ):** `uses_composite_action` 19 (marketplace local setup ×10; provider local prepare ×6; bc local prepare ×3); `calls_reusable_workflow` 5 (4× `kx-test-release.yml@main`, 1× `kiorly-gitleaks.yml@88d1e5c7`); `checks_out_provider_at_pin` 4; `builds_peer_service_from_checked_out_source` 4; `consumes_pinned_platform_package` 11; `triggers_release` 4; `builds_image` 10; `uses_external_action` 4 (workspace changes/aggregate ×4). **Actionable graph facts:** mutable `workspace@main` release reference (F-04/F-10); pinned workspace SHA has at least two cohorts (`88d1e5c7…` and older `48179f42…` used by clinic/radiology/dental); provider CI red due to duplicate guard reading live marketplace main (F-10); `two-service` absent from `ci-required.needs`; `api-integration` depends on `changes` and `static` plus `gate` — the only serial prerequisite chain before the critical job.

**V2 acceptance / remaining:** repository + workflow graph is now available at primary-workflow level for all 11 repos and at full node/edge level for the 4 AH-B1 repos; AH-B1 PR #438 pending merge; follow-up (once merged) is to ingest clinic/account/pharmacy/lab/radiology/dental/ui workflows into the same JSON graph and to keep AH-B1 as the single machine-readable graph (no duplicate graph file in this baseline).

---

## 4. AH-V9 — CI performance budgets per workflow and 10%-regression alerting proposal

### 4.1 Addendum targets and current measured position

All targets are **P95 unless stated**, with the addendum's stricter numbers preferred over Decision 12's 8/10/15 m floor. `Current position` uses MEASURED data from §2 (30-day run-level) and the stable log; where no metric exists it is marked UNVERIFIED. Every metric needs numerator, denominator, window, minimum sample and exclusions; cold and warm cache are reported separately; upstream/runner delays are reported separately but **not excluded from end-to-end**.

| Target (addendum §3) | Metric definition (numerator / denominator / window / exclusions) | Current measured position | Status vs target |
|---|---|---|---|
| Docs-only PR ≤ **30 s** | Wall of PR runs whose classifier emits `none` (docs-only) / all eligible docs-only PR runs / rolling 30-day, 7-day trend / exclude cancelled & superseded; min n=20 (accumulate if lower) | No classifier on main; full suite runs; no docs-only cohort duration. Provider docs-only path exists (`code=false`) but no duration measured here. | **UNVERIFIED / not measurable today**; design required (Phase B shadow) |
| Translation-only ≤ **60 s** | Same, classifier `translation-only` / eligible PR runs / rolling window / min n=20 | No classifier; no translation class measured | **UNVERIFIED** |
| Isolated UI styling ≤ **3 min** | Wall of PR runs classifier `styling`/isolated UI / eligible runs / rolling 30-day / min n=20 | No classifier; current ui-components P50 1.6 m main / 4.0 m PR (n=7/14), log 1.6/1.2 m | **UNVERIFIED** (ui-components already below 3 m P50 but not class-selected) |
| Unit tests ≤ **2 min** | Job wall for unit jobs (max of unit family) / runs where unit job selected / job-level 30-day / exclude cancelled; min n=20 | Baseline unit job P50/P95: marketplace `api` 3.90/5.60 m main (n=19), 6.60/8.39 m PR; provider `unit` 2.93/3.55 m main, 2.53/3.64 m PR; backend-components `unit` ~1.7 m; ui-components ~0.2 m; clinic unit step 2.2 m / 2.0 m (n=2) | **Gap:** marketplace/provider unit >2 m; backend/ui near floor |
| Normal backend PR ≤ **5 min** | Wall of PR runs classified medium/normal backend (not high/full) / eligible PR runs / rolling 30-day / exclude cancelled; min n=20 | No classifier; repo-level PR P50: account 9.9, pharmacy 10.1, lab 9.9, radiology 7.8, dental 5.7, clinic 19.3; 7-day P50 mostly 9.6–10.2 | **Gap** (current backend PR P50 >5 m for account/pharmacy/lab/radiology/clinic; classifier absent) |
| Contract verification ≤ **60 s** | Contract job wall / runs where contract job selected / job-level 30-day / min n=20 | No contract job exists yet ("contract failures: none; no contract suite yet" — CI_SPEED_LOG); Phase B design proposes it | **UNVERIFIED / not built** |
| Medium-risk PR ≤ **8 min** | Wall of PR runs classified medium / eligible medium PR runs / rolling 30-day / exclude cancelled; min n=20 | No classifier; current normal PR P50 5.7–10.1 m for secondary repos and 19.3–36.4 m for clinic/marketplace | **UNVERIFIED / above target** |
| High-risk PR ≤ **12 min** | Wall of PR runs classified high/unknown / eligible / rolling 30-day / exclude cancelled; min n=20 | Current PR P95: marketplace 26.5 m (log), 138.1 m (30d); provider 23.9 m log / 26.4 m 30d; clinic 27.6 log / 30.2 m 30d; account 10.1 log/48.5 30d; pharmacy 13.8/29.2; lab 12.2/25.1 | **Gap** for marketplace/provider/clinic; account at log ≤12 but 30d tail above |
| Full two-service integration ≤ **15 min** | Wall of full two-service chain (prepare+shards+aggregate) / eligible full-suite runs / rolling 30-day / exclude cancelled; cold/warm prepare separate; min n=20 | Single green reference `51202745982`: wall 15.1 m, full run including gate; two-service aggregate ends ~9.2 m, not critical path; green PR log P50 19.4 / P95 26.5 m. No 30-day chain measurement. | **At/above edge** on one green run (15.1 total; two-service chain ~9.2 m); no distribution |
| Runner queue ≤ **60 s** | Runner pickup (run created→first job started) and dispatch queue separately, P95; end-to-end includes both; exclude cancelled? report separately; min n=50 runs/20 jobs | Baseline dispatch queue P50 7 s; P95 74.1/92.5/24.6/21.0 s (marketplace main/PR, provider main/PR); pickup P95 1,688 s / 45.2 s / 314.3 s / 11.3 s; 30d tails include pickup/queue | **Gap** on marketplace main pickup (28.1 m P95); PR dispatch P95 ~92.5 s >60 s |
| First actionable feedback ≤ **2 min** | First actionable failure/status signal time from push (first failed job annotation/PR check / first green job signal) / eligible PR runs / 30-day / min n=20; exclude queue? report queue separately but end-to-end includes it | Not separately instrumented; static prerequisite 1.8–3.7 m before api-integration; dispatch queue P95 92.5 s PR; no first-feedback timestamp extracted from run logs/checks | **UNVERIFIED**; likely gap (static 1.8–3.7 m > 2 m before api dispatch) |
| Eligible build cache hit ≥ **90%** | Cache hits / (hits+misses) per cache key cohort / 30-day / excludes invalidated entries, cancelled; cold/warm separate; min n=100 cache events or 20 runs | Provider `libs-Linux`: 36.8% main / 40.0% PR; marketplace `platform-Linux`: 71.6% / 74.0%; `jest-int` 83.6% main / 100% PR; `node-cache` 100%; `two-service-provider-built` 90.5% PR; Playwright 83.3% main / 100% PR | **Gap** provider libs + marketplace platform + jest-int main |
| Flaky rate < **0.5%** | Flaky test failures (confirmed: test failed then passed on rerun same SHA; plus tracked confirmed recurrence) / total test executions × attempts / rolling 30-day; minimum 1,000 test executions or 20 runs; excludes deterministic failures and cancelled runs; protected domains separately | Confirmed 2 flaky tests in 57-run log window (rerun rate 3.5%); suspected 4/19 main runs; 30d rerun runs 2.9% (proxy; test-level denominator absent) | **UNVERIFIED** (test-level baseline missing; likely above target from evidence) |
| Unnecessary workflow execution < **5%** | Runs/jobs that would be classified no-impact/unnecessary (classifier) / all eligible runs / rolling 30-day / min n=20; excludes legitimate deploys/releases, security scans, manual dispatches | No classifier; 30d primary 5,144 runs; all-workflow 9,797 (4,653 non-primary, mostly legitimate deploy/aux); no necessity label | **UNVERIFIED** |
| Duplicate artifact builds < **5%** | Duplicate identical artifact builds (same source/inputs/toolchain) / total artifact builds / 30-day / excludes intentional rebuilds/matrix variants; min n=20 | No artifact provenance manifest; proxy 58 extra same-SHA runs = 1.1% of 5,144 primary runs; `builds_image` 10 jobs; no per-artifact measurement | **UNVERIFIED** |
| Avoidable agent blocked time < **10%** | Agent wait time on CI/merge/queue classified avoidable / total agent wall time / 7-day; per-session telemetry needed | No agent waiting telemetry in this snapshot; mailbox/claims protocol exists (READ) | **UNVERIFIED** |
| Unexplained missed integration regressions **0** | Classifier-selected vs actual failures on shadow/replay; unexplained count / eligible PR runs / 7 days & 30 PRs (Decision §9); min 30 PRs | Shadow not started; no classifier evidence | **UNVERIFIED** |
| Unauthorized circular deps **0**; unauthorized cross-service DB access **0**; unnecessary synchronized product releases **0** | Architecture/DB/release fitness counts / all changes / 30-day; exceptions list | AH-B1 F-01/F-05/F-07/F-09 record schema drift, bridges, write exceptions and platform cycles; not verified as authorization count in this baseline | **UNVERIFIED** (existing graph evidence, no new measurement) |

### 4.2 Per-workflow budgets (ownership, minimum verification, current position)

Budget selection: the strictest applicable addendum target; Decision 12's 8/10/15 m is the committed floor where different. "Current" is the current stable log P50/P95 plus 30-day P50/P95 from §2.2.

| Repo / workflow | Risk categories → budget(s) | Current measured (log P50/P95; 30-day P50/P95) | Minimum verification that must never be traded for speed | Owner (metric / change) |
|---|---|---|---|---|
| `kiorly-marketplace` `ci.yml` | docs-only 30 s; translation 60 s; styling 3 m; unit 2 m; contract 60 s; normal backend 5 m; medium 8 m; high 12 m; full two-service 15 m; queue 60 s | main 36.1/63.2 m (log), 29.9/86.1 m (30d); PR 19.4/26.5 m (log), 36.4/138.1 m (30d); green ref 15.1 m | full two-service suite (10 shards) + api-integration + always-on gates on high/unknown/main; no removed tests; ci-required names preserved | deepseek (V9/V10); aa724 (marketplace CI/classifier) |
| `kiorly-provider-services` `ci.yml` | docs-only 30 s; unit 2 m; normal backend 5 m; medium 8 m; high 12 m; contract 60 s; queue 60 s | main 20.1/23.9 m (log), 15.2/29.4 m (30d); PR 18.0/23.9 m (log), 15.2/26.4 m (30d) | full `integration` (real provider, isolated DB, signed ports) + widget/build-boot/unit/guards; all always-on | deepseek (metric); ab6e41e2 (provider CI changes) |
| `kiorly-clinic` `ci-test.yml` (PR-only) | docs-only 30 s; translation 60 s; unit 2 m; normal backend 5 m; medium 8 m; high 12 m; queue 60 s | PR 21.8/27.6 m (log), 19.3/30.2 m (30d); 0 main runs | full clinic `CI test / CI test` reusable suite (integration, typecheck, unit, money-path, build, Playwright) | deepseek (metric/sharding evaluation); clinic CI change owner via coordinator |
| `kiorly-account` `ci.yml` | docs-only 30 s; translation 60 s; styling 3 m; unit 2 m; normal backend 5 m; medium 8 m; high 12 m; queue 60 s | main 9.0/18.4 m (log), 8.5/25.7 m (30d); PR 9.7/10.1 m (log), 9.9/48.5 m (30d) | `browser` Playwright, seo, bundles, test, security-edge, all current required checks | deepseek (metric); repo owner via coordinator |
| `kiorly-pharmacy` `ci.yml` | docs-only 30 s; translation 60 s; styling 3 m; unit 2 m; normal backend 5 m; medium 8 m; high 12 m; queue 60 s | main 10.1/19.1 m, 8.6/15.1 m; PR 9.4/13.8 m, 10.1/29.2 m | typecheck+tests, web Playwright, web production bundle, all jobs | deepseek (metric); repo owner |
| `kiorly-lab` `ci.yml` | docs-only 30 s; translation 60 s; styling 3 m; unit 2 m; normal backend 5 m; medium 8 m; high 12 m; queue 60 s | main 10.2/14.1 m, 7.0/13.0 m; PR 8.1/12.2 m, 9.9/25.1 m | typecheck+tests, web Playwright, bundle, all jobs | deepseek (metric); repo owner |
| `kiorly-radiology` `ci.yml` (+ aux) | docs-only 30 s; styling 3 m; unit 2 m; normal backend 5 m; medium 8 m; high 12 m; queue 60 s | main 7.8/14.2 m, 7.4/14.0 m; PR 7.8/10.4 m, 7.8/17.8 m | `test` job; auxiliary `checkout-integrity` / `kiorly-pay-compat` required checks (READ workflow names; not modified) | deepseek (metric); repo owner |
| `kiorly-dental` `ci.yml` (+ aux) | docs-only 30 s; styling 3 m; unit 2 m; normal backend 5 m; medium 8 m; high 12 m; queue 60 s | main 5.8/7.8 m, 4.7/10.7 m; PR 5.3/6.0 m, 5.7/14.4 m | `test` job; auxiliary integrity/pay-compat checks | deepseek (metric); repo owner |
| `kiorly-workspace` `architecture.yml` | docs-only 30 s; unit/architecture 2 m; queue 60 s | main 1.4/1.6 m, 1.1/5.9 m; PR 1.3/1.7 m, 1.4/12.5 m | fitness + brand jobs (architecture, naming/brand policy) | deepseek (metric); workspace owner (claude/coordinator) |
| `kiorly-backend-components` `ci.yml` | docs-only 30 s; unit 2 m; contract/consumer 60 s; queue 60 s | main 2.7/3.4 m, 2.6/4.1 m; PR 2.7/4.4 m, 2.7/4.8 m | typecheck, unit, pack-and-boot-proof, package-guards, consumer-guard, gitleaks (reusable), aggregate | deepseek (metric); backend-components owner |
| `kiorly-ui-components` `ci.yml` | docs-only 30 s; translation 60 s; styling 3 m; unit 2 m; queue 60 s | main 1.6/14.1 m (n=7), PR 1.2/6.2 m log / 4.0/10.8 m 30d (n=14) | tokens, typecheck, unit, a11y, public API surface, pack-smoke, naming, secrets, ci-required | deepseek (metric); ui-components owner |

**Budget governance proposal (`DESIGN`; no file exists/changed):** store budgets as versioned data per repo/workflow (e.g. a reviewed CI budget manifest in the existing CI library/docs, not a new service) with owner, risk class, baseline, target, minimum verification, alert thresholds and exception fields. **No silent budget increases:** any change to a budget requires a reviewed PR stating reason, owner, impact, expiry/review date (≤30 days for temporary) and remediation plan; the daily CI report displays budget changes and exceptions. An exception does not change the target silently; expired exceptions fail the report check.

### 4.3 10%-regression alerting proposal (DESIGN — UNVERIFIED; no alert rule enabled)

**Data source (reuse, no second scheduler):** extend the existing daily CI review `kiorly-ci-speed-daily-review` (README: existing scheduler) and `kiorly-workspace/scripts/ci-metrics.mjs` (existing run-count/median/p95/duplicate-SHA script per Phase B §5.1) with run/job evidence from the GitHub API plus artifacts already emitted (`impact.json` when available, JUnit/timing reports). Trend history should be retained per repo/workflow/side/class/config digest.

**Comparable cohorts (avoid apples-to-oranges):**
- Key = `repo × workflow × side (main/PR/other) × risk class (none/low/medium/high/unknown) × runner type × cache state (cold/warm) × workflow-config digest` (workflow file + pinned action SHAs + shard plan/classifier version). A shard-count change creates a new cohort; it is not compared against the old plan without a labelled transition note.
- Window: rolling **7 days** and rolling **30 days**; current window = last complete day plus prior 6 days vs baseline = previous 7 complete days (or previous 14 if sample sparse). Report P50, P95, P99, max, n. For low-volume workflows (<10 eligible runs/week), accumulate to **minimum n=20** eligible runs before any percentage/alert; use longer windows (14/28 days) and always show n. Do not compute percentages on insufficient samples (addendum §23).
- Exclusions: cancelled/skipped/in-progress/superseded runs from wall; failed-vs-success reported separately; cold/warm cache separate; upstream/runner pickup/dispatch queue reported separately but **included in end-to-end wall** and alerted on separately (queue alert policy below).

**Alert rule (sustained >10% vs comparable stable baseline):**
1. **Per-run metric:** current-window P95 vs baseline-window P95 ratio \(r = P95_c / P95_b\).
2. **Statistical signal:** 95% bootstrap CI of difference (or Mann-Whitney U / change-point test) excludes 0; require minimum **n_current ≥ 20**, **n_baseline ≥ 20** (target n≥50 for baseline when available). With n<20, show trend only, no alert.
3. **Material absolute threshold:** \(\Delta \ge \max(0.10 \times P95_b,\ A)\) where absolute floor \(A\) is 15 s for budgets ≤2 m, 30 s for >2–5 m, 60 s for >5 m; plus the addendum budget target itself always alerts when exceeded by ≥10% for 2 consecutive evaluations. This prevents alerting on sub-second noise.
4. **Sustained:** require the condition on **2 consecutive daily evaluations** (or 3 consecutive windows for high-variance suites) with independent daily samples; never alert on a single fluctuation. For sparse repos, require 2 consecutive qualifying 7-day windows with n≥20. Transient runner congestion is reported as queue signal, not a blocking regression.
5. **Queue/pickup separately:** alert if runner pickup P95 >60 s or dispatch queue P95 >60 s for 2 consecutive days with n≥20; report upstream/runner delay as separate KPI but keep wall visible end-to-end. A queue-only regression never blocks a PR merge; it pages/assigns owner (AH-V5).
6. **Regression owner:** each workflow has an owner in §4.2; alert assigns the owner and links affected runs (IDs), the first bad SHA/run, the last good baseline and the changed workflow/config commits.

**Blocking gate policy (only reliable, reproducible, material regressions):** no merge block on a single fluctuation or transient congestion. A blocking gate may be raised only when all hold: (a) sustained alert reproduced after owner triage; (b) same-config deterministic rerun/benchmark confirms the slowdown; (c) material: ≥20% worse than baseline or >10% above the applicable absolute budget; (d) queue/pickup is not the sole cause; (e) owner + remediation + rollback identified. Until then alerts are non-blocking warnings in the daily report and owner dashboard. Never block on flaky noise; never weaken existing required checks to hide a regression. (Proposal only; no branch-protection or CI rule changed here.)

**Alert acceptance tests (future implementation; UNVERIFIED now):**
- A1 docs-only ≤30 s green, 35 s alert (15 s floor / 16.7%).
- A2 injected +15% on marketplace api-integration P95 with n=50 both windows → alert after 2 consecutive evaluations; +5% → no alert; single +20% run → no alert.
- A3 n=12 current / n=18 baseline → no alert, shows "insufficient sample" instead of percentage.
- A4 queue-only pickup +10 m on main with stable execution → queue alert to AH-V5, not PR merge block.
- A5 cold-cache cohort +15% vs warm baseline → cold alert separate, no conflation.
- A6 shard plan changed 4→10 → new cohort, no false alert vs old plan; transition annotated.
- A7 budget raised without expiry/reason → governance check fails.

**Current gap to targets (summary):** no workflow currently has a codified budget/alert record; measured current P95 exceeds high-risk 12 m for marketplace (log PR 26.5 m, 30d PR 138.1 m), provider (23.9/26.4–29.4 m), clinic (27.6/30.2 m), account 30d PR 48.5 m, pharmacy/lab 30d PR 29.2/25.1 m; unit jobs in marketplace/provider exceed 2 m; cache hit gap for provider libs (36.8%/40.0%) and marketplace platform (71.6%/74.0%); flaky test-level rate unverified but confirmed seeds exist. Reports must state infeasibility/gap with root cause, best safe result, cost of going further and next action rather than silently raising budgets.

---

## 5. AH-V10 — Remote caching, dynamic sharding, flaky register, test DB baseline

### 5.1 Remote/distributed caching evaluation (DESIGN + MEASURED inputs)

**Measured inputs (reused, MEASURED from `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md` §4.3):** `node-cache` 100% hit on all sides; marketplace `jest-int-<shard>` 83.6% main / 100% PR; `platform-Linux` 71.6% main / 74.0% PR (hit 39 s vs miss 118 s); `two-service-jest` 89.1% PR; `two-service-provider-built` 90.5% PR (prepare 3/9 hit, shard restores 55/55; hit 0.10–0.15 m vs miss 2.42–3.48 m); `two-service-provider-npm` 83.3% PR; Playwright 83.3% main / 100% PR; gitleaks 100%; provider `libs-Linux` **36.8% main / 40.0% PR** (hit median prepare 35.5 s vs miss 153.5 s; 12/19 main + 6/10 PR whole-run miss cohorts). Cold/warm separation is by hit/miss cohorts already; 30-day cold/warm not remeasured.

| Option (existing tooling first) | What it can cache | Licensing/cost/availability | Trust/security and cold-cache constraints | Expected gain / verdict |
|---|---|---|---|---|
| **GitHub Actions cache (existing)** — improve keys/cohorts | libs/vendor build (`libs-Linux`, `platform-Linux`), npm (`node-cache`), Jest transform (`jest-int`, `two-service-jest`), provider built artifact, Playwright, gitleaks | Included in GitHub Free within cache quota; no new paid service; standard hosted runners; availability tied to GitHub Actions | Repo-scoped cache; no secrets/patient data; fork PR caches not trusted in privileged contexts; a cache is never release evidence; must pass cold-cache run | **Primary recommendation.** Fix the measured cohort cliffs first: provider libs 36.8/40.0% → ≥90% is the largest measured gain (≈11.8 runner-min per miss-run; derived ~120 runner-min per 19 main runs). Re-key by lockfile/platform pin/toolchain; build once in one prepare job and restore immutable vendor artifact in all jobs; invalidate on lockfile/schema/config changes. |
| **GitHub Packages / npm private registry** (existing registry option) | Shared `@kiorly/platform`/contracts packages as immutable versioned artifacts | GitHub Packages included/limited by plan; access control; zero incremental spend constraint must be confirmed before adoption | Versioned artifact integrity; no secrets/patient data; consumers still validate independently; cold fetch path | Evaluate only for shared-library release artifacts (AH-D3/V4); not needed to fix provider libs cache; **defer** until registry evaluation (AH-V4) provides cost/licensing evidence. |
| **Nx / Turborepo task cache** | Monorepo task graph/test/build output cache | New dependency/licence/maintenance; local + optional remote cache; GitHub Free zero incremental spend — remote paid service disallowed unless free self-hosted | Remote cache auth/trust; input-based invalidation; cold-cache; cache never release evidence | **Not first:** no measured task-graph miss cost in 2-service monorepos; existing `node-cache` 100%, jest cache 83.6–100%, provider `two-service-provider-built` 90.5%. Migrating only on measured gain; evaluate after fixing existing cache cohorts. |
| **Bazel / remote execution** | Hermetic build/test actions + remote cache/execution | Large migration, new toolchain/maintenance, probably paid remote execution; not justified by current measured bottlenecks | Complex trust boundaries; cold cache cost; not proven here | **Reject for now** (no measured build-graph bottleneck; violates "validate existing tooling insufficient first"). |
| **Self-hosted/third-party distributed cache server** | All layers above | Requires infra/credentials/availability; zero-spend constraint; ops burden | Highest trust boundary; must segregate privileged contexts; corruption detection | **Not justified** until GitHub Actions cache enhancement is measured insufficient. No server started or evaluated operationally here (`UNVERIFIED`). |
| **Artifact promotion / immutable prebuilt provider** (complements cache) | Provider built dir/artifact + shared platform tarball | Existing actions/cache artifacts; no new service; aligned with Decision §8 and AH-D3/V4 | Provenance/integrity; never promote unverified; no secrets; cold rebuild path | **Recommended companion:** two-service provider built cache already 90.5%; make prepare hit path reliable and reuse across jobs; never treat cache as release evidence. |

**Evaluation verdict:** no new infrastructure adopted. Recommendation: (1) fix cache key/cohort and build-once vendor artifact for provider `libs-Linux` + marketplace `platform-Linux` + `jest-int` main; measure hit ≥90%, cold-cache green, corruption detection (checksum/manifest), retention/cost via GitHub cache usage (UNVERIFIED here); (2) evaluate GitHub Packages for shared library release artifacts via AH-V4/AH-D3; (3) only if measured gaps remain, benchmark Nx/Turborepo/Bazel in a non-production spike with cost/licence/trust evidence. A cache is never release evidence; no privileged context reuses untrusted cache; no secrets or patient data in caches.

### 5.2 Dynamic sharding evaluation and proposal (DESIGN; current state MEASURED)

**Current state (reused, MEASURED):**
- Marketplace `api-integration`: main 4 shards (all 19 main runs); PR 10 shards (2 completed runs in window; older PR 4 shards). Main max/min median 1.86 (1.17–3.04), max/mean 1.21; PR green `51202745982` job max/min 2.78, max/mean 1.61, Jest-only 3.57 (shard 4 518.6 s vs shard 1 145.2 s); second 10-shard run `51198380967` max/min 2.40.
- Marketplace `two-service`: PR 10 shards (green `51202745982` job 4.2–8.3 m; max/min 1.99; Jest max/min 2.49; max/mean 1.37; Σ Jest 2,950 s, 71 suites, 738 tests); 9-shard red `51198380967` shard 3 Jest 705.5 s vs min 265.7 s (max/min 2.66); 6-shard older PR runs. Timing inputs: `apps/api/test-two-service/shard-times.json` (70 suites, Σ3,434 s measured on `51198380967`) and `.github/ci/integration-durations.json` (305 suites, Σ9,466.9 s mean over shard logs); workflows use LPT planner `two-service-shards.mjs`; Phase B §2.2 notes current aggregate only checks matrix result, not per-shard manifest.
- Provider `integration`: single job (~80 suites / ~705 tests; Jest P50 967 s main / 894 s PR); no sharding today.
- Clinic `ci-test-reusable.yml`: single reusable job, integration step 15.5/14.4 m in n=2 profiled runs; no sharding observed.
- Per-shard overhead: two-service shard job overhead beyond Jest ~75–86 s; Postgres service init P50 15.5 s api shard / 16 s two-service shard; two-service DB create ×2 + provider migrations P50 3 s (P95 9 s, max 10 s). More shards multiply these runner-min costs.

**Proposal (dynamic/timing-aware sharding; no changes made):**
1. **Timing source:** emit per-suite JUnit/JSON timing from every shard; maintain checked-in `shard-times.json` refresh from the most recent stable main run (or rolling median/P90 last 5 stable runs); include suite identity path and test count; mark estimated entries (three flag-off parts are currently estimates — READ).
2. **Assignment:** keep existing LPT/largest-processing-time bin packing first; use P90 (or mean+margin) rather than a stale single measurement; cap max expected shard time; rebalance api-integration main 4-shard plan first (P50 shard times 20.8/23.0/24.8/24.7 m → max/mean 1.21; spreading toward ~23.3 m mean can remove ~1.5–3 m off longest shard, ESTIMATE).
3. **Freshness/completeness (mandatory before shard-count change):** generate expected suite manifest from the project at head (`--listTests` or equivalent); compare with timing registry: **new suites** → assign to least-loaded shard using conservative max duration or a dedicated overflow shard, never silently dropped; **removed suites** → drop from timing and manifest; **renamed/outliers** → match by stable path; if manifest generation fails or unknown suite appears → fail safe to full/unsharded or conservative shard; assert each expected test appears in exactly one shard's plan and aggregate verifies union = expected manifest, no missing/duplicate; explicit failure if any shard job missing/not successful; upload small per-shard plan/result artifact and verify N of N in aggregate.
4. **Benchmark shard counts before changing the 10 (addendum §13):** use a non-gating benchmark (or shadow duplicate job on a stable main SHA) with counts e.g. `api-integration`: 4, 6, 8, 10, 12; `two-service`: 6, 8, 10, 12; provider `integration`: 2, 3, 4, 6. Measure for each: wall (max shard + prepare + aggregate), runner-min (Σ all shards), max/mean and max/min, failure rate, cold/warm cache. Pre-register decision rule: adopt count K only if P95 wall improves ≥10% vs current with no runner-min regression beyond an agreed budget and no increase in flake/failure; otherwise keep current. Do not reduce `two-service` 10 shards or change test assertions blindly (Decision §1).
5. **Provider integration first sharding experiment:** collect per-suite times from Jest JSON on a known-good run; shard to 3–4 (benchmark 2/3/4/6); keep one real DB per shard, signed provider stub/ports, tenant isolation; aggregate must verify all shards and all expected suites. ESTIMATE: if fixed setup ~2.4 m + 16.1 m Jest split 4 ways (~4 m) → ~6.5–7 m vs 18.5 m; UNVERIFIED.
6. **Clinic/two-service boot overhead:** repeated DB init/restarts per shard; make timing include boot, and consider shared prepared schema template (owner aa724, §5.4) before raising shard count; startup itself is 4 s P50 and DB init ~15–20 s, so shard overhead is modest but multiplies runner-min.

**Reproducibility/acceptance:** given same suite set + timing registry, assignment is deterministic; missing mandatory shard fails aggregate (addendum acceptance 16); no unintended duplicate; every required test selected; complete aggregation; new/removed suite detection tested with negative fixtures; benchmark raw run IDs recorded. No CI file changed here.

### 5.3 Flaky register — seed, schema, policy, detection (DESIGN)

**Seed register (all rows reused MEASURED from `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md` §4.8; no new CI run):**

| ID | Repo / side | Test / job | Runs (SHA) | Frequency / evidence | Classification | Owner / status |
|---|---|---|---|---|---|---|
| FL-001 | marketplace / main | `medical travel › agency: onboarding, counterparty agreements, publication rules, private comparison and accepted quotation` — `api-integration (3)` | `50650747386` (`cd571ca1`) | attempt 1 failed 17:15:14Z (`expect(JSON.stringify(list)).not.toMatch(/internalCost\|supplierRef\|70000/)`); attempt 2 re-ran only shard 3 + `ci-required`, passed 17:49:46Z; wall 43.7→27.2 m | Confirmed flaky (failed→passed same SHA on rerun) | deepseek register; fix owner TBD by coordinator |
| FL-002 | marketplace / PR | `passport care (listings, booking, requests, trust, activation) › last-slot race: ten concurrent requests for one slot, exactly one wins, capacity never exceeds 1, the losers get alternates` — `api-integration (4)` | `51068325038` (`b409e0c2`) | attempt 1 failed 13:46:26Z (`expect(received).toMatchObject(expected)`); attempt 2 `api-integration (4)` passed 16:04:54Z, gate 16:05:07Z; PR creation→final success 2h42m36s | Confirmed flaky; **protected concurrency/booking domain — no quarantine** | deepseek register; fix owner TBD |
| FL-003 | marketplace / main | `workstream C: durable exceptions + authoritative revenue (private DB) › exception lifecycle › two concurrent first touches create exactly one live rec` — `api-integration (2)` | `50724913219`, `50687575777`, `50660294669`, `50659590751` | failed in 4/19 main runs on distinct SHAs (assertion `Expected: true`); same shard passed in adjacent runs incl. `50667772957`, `50680776198`, `50700334729`, `50704752971`; no rerun attempted | Suspected flaky/high-contention (no rerun confirmation); protected revenue/integrity domain — no quarantine | deepseek register; root-cause investigation required |
| FL-004 | marketplace / main | `ADR-101 communications hub ingress › with gate evidence (test fixture) › rate budgets: over the per-product ingress budget is 429 RATE_LIMITED …` — `api-integration (4)` | `50660294669` | expected 429 got 202; single occurrence | Single-occurrence performance-sensitive; not proven flaky | watch-only, no quarantine |
| FL-005 | marketplace / PR | `attribution decisions › p99 decision latency on seeded data (1 000 touches, 100 decisions) stays under 150 ms` — `api-integration (3)` | `51040923106` | single occurrence | Single-occurrence performance assertion; not proven flaky | watch-only |
| FL-006 | provider / PR | committed OpenAPI document lists same operations as live routes — `integration` | `51150035799` | expected/actual mismatch; deterministic on branch | Deterministic failure, not flaky | provider owner ab6e41e2 |
| FL-007 | provider / PR | `provider-directory.search answers through the signed port from the real catalogue service`; `launch gate on POST /bookings (fail closed) …` — `integration` | `51046456292` | HTTP 500; expected 403 got 500; deterministic on branch | Deterministic failure, not flaky | provider owner ab6e41e2 |
| FL-008 | marketplace / PR (stage-4 branch) | multiple two-service failures incl. `revenue assurance › layers 3/8/15: …` pay-route 404; `growth patient credit refund destination`; `public site SSR for a live ZY …`; expired `REFUND_CREDIT`; `identity relationships, credentials and claims …` | `51198380967`, `51059989062`, `51052529560`, `51040923106`, `51029209210`, `51028740953` | red on development branch; resolved by green `51202745982` (head `bd7c8eaa`); pay-route 404 is permanent regression test per Decision §1 | Not flaky — development failures; pay-route is protected payment regression | aa724 owner per Decision §1/AH-C1 |

**Register schema (DESIGN):** `id`, `repo`, `test_path` + `test_name`, `suite/job`, `first_seen`, `last_seen`, `run_ids[]`, `fail_count`, `exec_count` (denominator from JUnit/test results × attempts), `frequency`, `signature` (error type/message/location digest), `evidence_links[]`, `root_cause`, `owner`, `status` (`confirmed` / `suspected` / `watching` / `fixed` / `not_flaky`), `quarantine` (`none` or `{reason, owner, expires_at, approving_ref}`), `protected_domain` flag, `fix_pr`, `last_reviewed`.

**Policy (DESIGN; aligns with addendum §14 and `DECISION_12_OPTION_E`):** fix root cause; no unlimited retries or loose timeouts; a passing retry does not erase the attempt-1 failure; quarantine only if justified, owned, time-bounded and visible; **payment, security, consent, booking, tenant isolation and integrity coverage stay protected and may not be quarantined**; flaky failure rate metric is confirmed flaky failures ÷ total test executions (not run-level rerun rate), with numerator/denominator/window/min sample and protected-domain subsets; no percentages on insufficient samples. Detection should parse JUnit/JSON results from all attempts (first-attempt failure + rerun pass same SHA = confirmed; repeated same-test failure across distinct SHAs with same signature = suspected; deterministic branch failure excluded). Seed entries are all from existing baseline; register itself is **not built** in this read-only task.

**Current flaky baseline:** rerun runs 149/5,144 = 2.9% over 30 days (run-level proxy; per-repo in §2.1); log-window rerun rate 2/57 = 3.5% with 2 confirmed flaky tests and 1 suspected high-contention test; test-level denominator is **UNVERIFIED** so compliance with **<0.5%** cannot be claimed either way. Need JUnit/JSON extraction over at least 20 runs / 1,000 test executions before a percent is reported.

### 5.4 Test environment & DB optimization baseline (aa724 owns test env; deepseek records baseline/dependencies only)

All numbers reused MEASURED from `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md` §4.4–4.5; no new test environment change or DB measurement was performed here.

| Stage | Where | n | P50 | P95 | Max | Notes |
|---|---|---:|---:|---:|---:|---|
| Marketplace install shell (bootstrap + `npm ci` + prisma client) | api-integration shard main / PR | 32 / 47 | 29.9 s / 30.4 s | 38.6 / 40.7 s | 38.9 / 43.2 s | `npm ci` alone ≈16.6–16.9 s P50 |
| Marketplace `prisma generate` | api-integration shard | 73 / 47 | 4.84 s / 4.60 s | 6.36 / 6.11 s | 7.49 / 7.05 s | not a bottleneck |
| Provider `npx prisma generate` | integration | 19 / 10 | 3 s / 3 s | 4 s / 4 s | 4 s / 4 s | |
| Provider fresh baseline `prisma migrate deploy` | build-and-boot-smoke | 19 / 10 | 3 s / 3 s | 5 / 6.6 s | 5 / 7 s | provider integration test kit migrates own DB inside Jest |
| Two-service DB create ×2 + provider migrate | two-service shard PR | 61 | 3 s | 9 s | 10 s | |
| Postgres service-container init (`Initialize containers`) | marketplace api shard / two-service shard | 76 / 61 | 15.5 s / 16 s | 20 / 18 s | 21 / 23 s | provider integration 14 s main, 17 s PR |
| `CREATE DATABASE` per api shard | api-integration main / PR | 76 / 44 | 0 s | 1 s | 1 s | test kit creates/migrates per-process DBs inside Jest |
| Provider startup (`identity stub and provider service` step) | two-service shard PR | 61 | 4 s | 5 s | 5 s | min 3 s; not a bottleneck |
| Provider restarts | two-service harness | — | — | — | — | **not instrumented**; no restart counter/log line in sampled logs — evidence gap |

**Baseline read-out:** DB init/migration/startup are not the critical path today (~15–20 s Postgres init per job; 0–10 s DB create/migrate; 4 s startup), but repeated per-shard DB init grows linearly with shard count and matters for any sharding experiment. **Owner aa724 (test env)** should evaluate prebuilt images, versioned synthetic templates, snapshots, per-worker DBs, transaction isolation, immutable fixtures and schema-hash preparation, with these required constraints: keep fresh and upgrade migration tests; keep tenant isolation, race detection and real integration; **no production data**; invalidate on schema, migration, config or dependency change. **Interface/dependency from this baseline (deepseek):** timing-aware shard plan includes DB init/restart time per shard; before increasing shard counts, test env should expose preparation mode (fresh migrate vs template snapshot) and a schema-hash/template version so shard results are reproducible and cache/template invalidation is provable. No changes to test env made here; restart/DB-template cost is **UNVERIFIED** until aa724 instruments it.

---

## 6. Evidence gaps, limitations and risks

1. **30-day run-level only for new metrics:** job-level durations, runner-minutes, queue, cache hits/misses, shard timings and step durations for the 30-day window were not remeasured; they are reused from the 22–23 Dec baselines with their own windows and run IDs. Do not attribute 30-day run-level differences to those job-level figures.
2. **Coverage bias:** provider-services, backend-components and ui-components have ~2-day histories; radiology/dental ~17 days; workspace ~23 days; marketplace/clinic/account/pharmacy/lab start 23 Nov. Early-lifecycle red/queue episodes raise 30-day failure and P95; the 7-day and `CI_SPEED_LOG` stable windows are shown separately. All three must be read before setting an alert baseline.
3. **Small n:** ui-components main n=7, PR n=14; marketplace 10-shard plan n=2 completed, two-service 10-shard n=1; provider only 2 days; bootstrap CIs for n<10 are wide. No percent on insufficient sample.
4. **Classification/risk/cold-warm/runner-type segmentation:** no impact classifier on main, so docs-only/translation/UI/medium/high cohorts, "unnecessary workflow execution", "missed regression", "duplicate artifact builds", "flaky test rate" and "agent blocked time" are **UNVERIFIED**; proposals in §4/§5 define measurement. Cache cold/warm and runner type from baseline only.
5. **Flaky rate:** 30-day 2.9% is rerun runs / all runs, not test-execution flaky rate; confirmed flakes are 2 in the 57-run log window, suspected recurrence is 4/19 main runs; need JUnit/JSON per-attempt parse for a defensible test-level denominator against <0.5%.
6. **Repeated-SHA proxy:** 58 extra runs on 57 SHA groups (1.1%) includes manual retries, cancel/re-run and re-pushes; 13 push+PR SHAs are the only sign of duplicate triggers. Not all repeated runs are waste; all cancelled runs are not "saved" until safety is verified.
7. **AH-B1 unmerged and partial coverage:** PR #438 branch at `43a8eef2`, not on `main`; graph covers 4 repos (marketplace, provider, workspace, backend-components). The 11-repo workflow graph here is primary-workflow-level only; full runtime/package/DB/flag/event graph for the other 7 repos is UNVERIFIED. `PHASE_B_DESIGN` PR #435 branch at `8c247807` is also unmerged as of snapshot; its design is not implementation.
8. **No remote-cache provider costs/quotas measured:** GitHub cache usage, retention and cost were not queried (UNVERIFIED); Nx/Turborepo/Bazel and self-hosted/third-party caches were not benchmarked; verdict is based on measured gaps in existing Actions cache only.
9. **Restart count/cost not instrumented:** provider harness restarts are not logged; provider startup step (4 s P50) is the only proxy. Introduce a restart counter before claiming savings.
10. **Read-only:** no workflow, required check, branch protection, threshold, runner, environment, cache, shard, test or deploy configuration was modified. No CI file edited. No merge, push to main, force-push or new worktree. This document is the only new file in these commits (plus its branch); `TRACKER.md` and shared docs are untouched.

---

## 7. Provenance and read-only statement

- **Base:** `origin/main` `6916ed7d1c43ac3a3535ff49a18d615512c6ea6c`; worktree `kiorly-clinic/deepseek-ah-v`, branch `deepseek/ah-v` (verified `git rev-parse --show-toplevel` = worktree, `git branch --show-current` = `deepseek/ah-v`).
- **Docs read in worktree (relative):** `_docs/architecture-hardening/ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md`, `_docs/architecture-hardening/TRACKER.md`, `_docs/ci-speed/BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md` (+ evidence JSON), `_docs/ci-speed/CI_BASELINE_2026-12-22.md` (+ evidence JSON), `_docs/ci-speed/CI_SPEED_LOG.md`, `_docs/ci-speed/DECISION_12_OPTION_E_2026-12-23.md`.
- **Unmerged docs read via `git show <branch>:<path>` (READ, not modified, not merged):** `deepseek/phaseb-design` `8c247807` → `_docs/ci-speed/PHASE_B_DESIGN_2026-12-23.md` (PR #435); `deepseek/ah-b1` `43a8eef2` → `_docs/architecture-hardening/deepseek-ah-b1-dependency-graph-2026-12-23.{json,md}` (PR #438, still open at snapshot).
- **30-day query:** `gh api --paginate "repos/mshall/<repo>/actions/workflows/<primary>.yml/runs?created=2026-11-23T01:30:00Z..2026-12-23T01:30:00Z&per_page=100"`; marketplace/workspace split-date deduplicated (1,846 / 1,363); all-workflow totals via `/actions/workflows` + per-workflow `total_count`; primary workflow files read via `gh api repos/mshall/<repo>/contents/.github/workflows/<file>?ref=main -H "Accept: application/vnd.github.raw"` for triggers/job `needs`/`uses` (snapshot 2026-12-23 05:27–05:36 GST).
- **Read-only:** this commit adds documentation only. No workflow, required check, branch protection, threshold, runner, environment, cache, shard, test or deploy configuration was modified. No merge, force-push or new worktree. `TRACKER.md` was not edited.

*Snapshot date label: 2026-12-23 (UTC); local Gulf time at sampling 05:27–05:36 GST. Prepared on branch `deepseek/ah-v` in worktree `kiorly-clinic/deepseek-ah-v`, base `6916ed7d`. Owned rows: AH-V1, AH-V2, AH-V9, AH-V10 — audit/baseline only; implementation waits on the coordinator/dependencies named above.*
