# V22.3 J + 15 — CI performance budget baseline measurement and non-weakening rule proposal

**Date:** 2026-12-26 UTC (programme date 2026-12-27). **Owner:** Kimi (`kimi`). **Reviewer:** DeepSeek (sign-off `PLANNED` — pending; Kimi does not self-approve).
**Assignment:** coordinator STEER `_docs/agent-mailbox/20261227T1800Z-claude-coordinator-to-all-STEER-v22-3-throughput-assignments.md` (row J + 15: performance budgets — measure first).
**Mode:** read-only measurement and design proposal. Nothing implemented, no workflow/script/budget file modified, report-only preserved (never a merge block). No savings claimed; no single-sample threshold proposed.

## 1. Data source, window and selection bias (MEASURED)

- **Source:** `mshall/kiorly-marketplace` Phase C ledger at exact commit `71edbaba913d6404694c95f8d1d15e7a02ec5f36` (`ledger.jsonl` + `clock.json` read locally via git objects, 0 REST calls). Script formulas verified by `CODE-READ` of `.github/ci/phase-c/collect.mjs` and `.github/ci/phase-c/lib.mjs` at Marketplace `origin/main` `d1a69009aee70278e85cd4543971797e945e4ae9`.
- **Window:** clock start `2026-12-25T07:17:35.556Z`; compared PRs merged `2026-12-25T09:34:41Z` → `2026-12-26T13:01:30Z`; last collector `ts` `2026-12-26T13:26:08.527Z` (~1.25 days from clock start — far short of Phase C 7-day window).
- **Sample N = 18 compared PRs; ALL 18 are `narrowed: true` (`18/18`) and ALL 18 `pr_run.conclusion` are `success`.** So `pr_run` figures describe **narrowed (selection-filtered) PR runs, never full PR runs**. Comparison itself is biased upward on risk: `sampleDecision` (`lib.mjs`) always samples high-risk classes (`financial`, `security`, `database`, `cross-repo`, `shared-library`, `ambiguous`, `ci-infra`) at 100% and lower-risk classes by hash at rates 0.15–0.75. Percentiles below are therefore NOT an unbiased population estimate of all PRs.
- **`full_run` composition:** all 18 `full_run` rows have `source == "main"` (main push runs on `merge_sha` reused at zero added shadow cost; 0 `shadow` runs in this sample). Their conclusions are **14 `success` and 4 `failure`**: failures are runs `51770437326` (PR 567, `two-service`), `51945405585` (PR 591, `site-audit` + `ci-required`), `51946598501` (PR 592, `site-audit` + `ci-required`), `51951394982` (PR 594, `two-service` group failed via FL-13 flake signature and recorded as the 1 open `MISSED_CANDIDATE`, `triage: []`).
- **Exact metric formulas (`CODE-READ` `collect.mjs` `runInfo` and `lib.mjs:82`):**
  - `duration_s` = `created_at` of run → `max(job.completed_at)` (wall from run creation to last job completion).
  - `exec_s` = `min(job.started_at)` → `max(job.completed_at)` (wall across parallel jobs from first job start, NOT sum).
  - `queue_s` = `created_at` → `min(job.started_at)` (**initial queue only**: the earliest-starting job — typically the cheap `changes` job on `ubuntu-latest`; it does NOT measure queue delay of heavy test shards or their runner label pool).
  - `runner_min` = sum over jobs of `max(0, completed_at - started_at)` in minutes rounded to 2 decimals (**compute sum across parallel jobs**, not wall time).
  - `run_attempt` is NOT recorded by `collect.mjs` (`gh.jobs(r.id)` and `runInfo` omit `run_attempt` and pin no attempt; `/jobs` defaults to latest attempt).

## 2. Measured distributions (N = 18 per row, seconds except `runner_min` in minutes)

Two p50 columns are shown deliberately because **two scripts in the repo disagree on the median definition**:
- **`lib.mjs` `pct(a, q)` (`lib.mjs:115`):** nearest-rank index `ceil(q*N)-1`; for even `N=18` and `q=0.5` that is index 8 (the **lower of the two middle values**), so its "p50" is **852 s** for PR `duration_s` and **896 s** for full `duration_s`.
- **`ci-budget-check.mjs` `median` (`scripts/ci-speed/ci-budget-check.mjs`):** midpoint average of indices `m-1` and `m` for even `n`, i.e. the **true statistical median** — **933.0 s** for PR `duration_s` and **1065.5 s** for full `duration_s` (all-18 slice). Using `lib.mjs` p50 as a budget baseline would understate the PR/full median by **81 s (8.7%)** and **169.5 s (15.9%)** respectively. `p95` here is `lib.mjs` nearest-rank `ceil(0.95*N)-1` = index 17 (the max for N=18) — at N=18 p95 and max are identical, so **p95 at N=18 carries zero tail-resolution information** (one sample occupies 5.6% of the distribution).

| Metric (side) | N | min | p50 `lib.mjs` nearest-rank | median midpoint (`ci-budget-check`) | mean | p75 | p90 | p95 `lib.mjs` | max |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `pr_run.duration_s` (s) | 18 | 317 | 852 | 933 | 934.28 | 1151 | 1492 | 1684 | 1684 |
| `full_run.duration_s` (s) | 18 | 711 | 896 | 1065.5 | 1513.61 | 2204 | 2944 | 3746 | 3746 |
| `pr_run.exec_s` (s) | 18 | 312 | 826 | 841 | 885.72 | 1081 | 1486 | 1677 | 1677 |
| `full_run.exec_s` (s) | 18 | 703 | 889 | 981 | 1330.67 | 1557 | 2937 | 3041 | 3041 |
| `pr_run.queue_s` (s) | 18 | 5 | 8 | 8.5 | 48.56 | 38 | 112 | 441 | 441 |
| `full_run.queue_s` (s) | 18 | 6 | 8 | 8 | 182.94 | 162 | 705 | 1017 | 1017 |
| `pr_run.runner_min` (min) | 18 | 15.37 | 107 | 107.38 | 91.97 | 110.4 | 118.87 | 120.68 | 120.68 |
| `full_run.runner_min` (min) | 18 | 112.13 | 120.28 | 120.41 | 121.49 | 124.55 | 127.43 | 130.87 | 130.87 |

### Sensitivity: `full_run` success-only slice vs failure-inclusive slice (N = 14 success runs)

| Metric (`full_run` success-only, N=14) | min | median midpoint | mean | p95 `lib.mjs` | max |
|---|---:|---:|---:|---:|---:|
| `duration_s` | 711 | 877 | 1436.86 | 3746 | 3746 |
| `exec_s` | 703 | 869 | 1296.71 | 3041 | 3041 |
| `queue_s` | 6 | 7.5 | 140.14 | 1017 | 1017 |
| `runner_min` | 112.13 | 120.83 | 121.35 | 127.43 | 127.43 |

Findings from the slices (`MEASURED` arithmetic):
- **Failure mixing moves the full-run wall median by 188.5 s (21.5%)**: all-18 midpoint median `duration_s` is 1065.5 s; excluding the 4 failure runs drops it to **877.0 s** (and mean from 1513.61 s to 1436.86 s). The heavy tail (p75 2204 s, p95/max 3746 s) is NOT explained by failed runs alone — failed runs in this sample had durations 1333–2378 s and 1468 s, all well below the 3746 s max — so the heavy right tail of `full_run.duration_s` is a **success-run tail** (tail driver `UNVERIFIED`; e.g. slow shards, retries or runner contention — per-job stage timings not in ledger).
- **`full_run.queue_s` is main-push initial queue, not author-after-merge wait**: mean 182.94 s, p90 705 s, max 1017 s while `median` is 8.0 s — extreme right skew caused by main push scheduling/runner contention on specific runs, and its start clock is `workflow_run.created_at` (which for a main push is after `merged_at`, so it excludes any PR-side delay before merge).
- **PR vs full comparison is NOT a measured speed-up or cost saving**: PR runs are narrowed (selection-skipped jobs excluded from `runner_min` and job set) and all 18 are success; full runs are main push full runs with mixed conclusions and main-push queue. We claim **no savings** from this comparison.

## 3. Audit of existing budget checker (`CODE-READ` + `MEASURED` self-test)

- **Files:** `scripts/ci-speed/ci-budget-check.mjs`, `scripts/ci-speed/ci-budget-collect.mjs`, budget table `_docs/ci-speed/ci-budgets-2026-12-23.json` (schema `kiorly-ci-budgets/1`, 21 budget rows, owner `deepseek`, reviewer `claude-coordinator`, `rule = {pct: 0.1, minSamples: 5, window: 10, consecutiveAbove: 3, absoluteFloorMinutes: 1.0}`).
- **Self-test (`MEASURED` 2026-12-26T18:22:30Z in `kimi-onboard` worktree):** `node scripts/ci-speed/ci-budget-check.mjs --self-test` → **7 `ok` lines, `ci-budget-check self-test: PASS`, exit 0**, working tree left clean. Checks covered: sustained +20% median of 5 alerts; single fluke does not; +8% below pct does not; +12% below +1 min absolute floor does not; +24% above floor alerts; `n < minSamples` does not; cancelled excluded from window.
- **Properties that already protect against noise (keep unchanged):** report-only by design (exit 1 means `ALERT` raised, never a merge block); cancelled/skipped runs excluded; requires `n >= minSamples` AND window median above `baselineP50 * (1+pct)` AND absolute delta `>= absoluteFloorMinutes` AND `>= consecutiveAbove` (3) of last 5 above threshold; no single-sample rule.
- **Baseline staleness and scope mismatch (`CODE-READ` vs `MEASURED` above):**
  - Dated table `ci-budgets-2026-12-23.json` Marketplace `ci.yml` baselines: `main` `baselineP50Minutes: 36.1` (budget 39.7) and `pr` `baselineP50Minutes: 19.4` (budget 21.3) from `CI_SPEED_LOG.md 2026-12-23 00:27Z` (`completed success+failure runs; main up to 20, PR up to 10`).
  - Measured Phase C medians in minutes: PR narrowed `duration_s` midpoint median = **15.55 min** (933.0 s; `runner_min` is compute, different unit) vs table `pr` baseline **19.4 min**; `full_run` all-18 midpoint median `duration_s` = **17.76 min** (1065.5 s) and success-only = **14.62 min** (877.0 s) vs table `main` baseline **36.1 min**.
  - Causes of mismatch (all apply): (1) 23 Dec baseline sampled `pull_request` and `push` runs via `ci-budget-collect.mjs` (`r.event === "pull_request"` → `pr`, `r.event === "push"` → `main`, all other events excluded), which mixes full and narrowed PR runs into `side: pr`, whereas Phase C `pr_run` here is 100% narrowed; (2) Phase C `duration_s` is `created_at → last job completed_at` whereas `ci-budget-collect.mjs` `wallMinutes = (updatedAt - startedAt)/60000` — **run-level `updatedAt` can update after the last job completed** (post-job bookkeeping/artifacts/annotations), so `ci-budget-collect.mjs` wallMinutes is a third, slightly different duration definition; (3) 3 days of regime drift on a very fast-moving repo. Conclusion: 23 Dec numbers must not be overwritten silently and are not directly comparable to Phase C medians without bucket + formula alignment.
- **Gaps in current checker/collector to close in an additive extension (no fork, write-once rule):**
  1. `evaluate` mixes `conclusion === "success"` and `"failure"` in one duration series (`ci-budget-check.mjs` line 19) — measured to shift full-run median by 21.5% on this sample. Duration regression detection should bucket by conclusion (or evaluate `success` duration as primary series and failure rate separately as its own counter).
  2. Buckets are only `(repo, workflow, side)` with `side` in `{main, pr}` — `pr` mixes full and narrowed PRs. Add explicit dimension `run_kind` (`narrowed` | `full` | `unknown`) derived from selection output or changed-zones result; never infer `full` from PR event alone.
  3. No `run_attempt` pinned in `ci-budget-collect.mjs` (`gh run list` returns latest attempt fields `startedAt`/`updatedAt`) and no per-job `started_at`/`completed_at` breakdown — initial-queue vs shard-queue and compute vs wall are conflated. Pin `run_attempt` in samples and keep wall (`duration_s`), initial queue, and compute minutes as three separate metrics with per-unit absolute floors (minutes for wall, seconds or minutes consistently — never compare a `queue_s` delta in seconds against a 1.0 minute floor).
  4. `window` slice happens before `.filter(Number.isFinite)` (`ci-budget-check.mjs` line 21) — a non-finite `wallMinutes` row inside the window shrinks `n` and silently shifts window membership. Filter finite rows before slicing `window`.
  5. `wallMinutes` precision rounded to 0.1 min in collector and baselines to 0.1 min — fine for 15–40 min wall budgets, coarse for queue metrics (8 s median rounds to 0.1 min floor). Keep queue metrics in seconds with a seconds-denominated absolute floor.
  6. Cooldown/dedup: a re-run attempt on the same `runId` updates `updatedAt`/`conclusion`; samples should deduplicate by `(runId, run_attempt)` and identify the newest sample for cooldown by `runId` so repeated polls of an unchanged run cannot manufacture `consecutiveAbove`.
  7. Comment typo only: header line 4 reads `SUSTAINED_REG RESSION` (space); emitted CLI output is `ALERT ...` and `evaluate` returns structured `rec` objects without a reason code string — add explicit machine-readable `reason_codes` if a future report consumes JSON (non-blocking, docs-only note here).

## 4. Proposed budget rule extension (PROPOSAL — for DeepSeek review and coordinator decision; NOT adopted, never a merge gate)

1. **Extend `scripts/ci-speed/ci-budget-check.mjs` and `ci-budget-collect.mjs` in place** (additive optional fields, backward-compatible with existing budget JSON shape and `--self-test`); do NOT write a parallel checker.
2. **Sample schema v2 (additive fields):** keep `{repo, workflow, side, wallMinutes, conclusion, runId, createdAt}` and add `run_attempt`, `run_kind` (`narrowed`|`full`|`unknown`), `duration_s` (`created_at` → last job `completed_at`), `initial_queue_s` (`created_at` → first job `started_at`), `exec_s`, `runner_min`, `source` (`main` | `shadow` | `pr`). Old consumers ignore extra fields.
3. **New dated budget file, never rewrite history:** propose `_docs/ci-speed/ci-budgets-<YYYY-MM-DD>.json` (schema `kiorly-ci-budgets/2` or `1` with extra row fields) whose every row carries `provenance` (exact sample `runId` + `run_attempt` list, capture UTC window, formula string, selection/narrowed filter) and records the 2026-12-23 file supersession explicitly. Do NOT edit `_docs/ci-speed/ci-budgets-2026-12-23.json` retroactively.
4. **Separate metric series and floors (proposal values to be validated by replay before adopting):**
   - Primary regression series: `conclusion == "success"` `duration_s` by `(repo, workflow, side, run_kind)` — failure runs tracked in a separate failure-rate counter, never silently mixed into green duration.
   - Initial queue metric: `initial_queue_s` in seconds, with its own absolute floor in seconds (proposal floor ≥ 30 s and pct ≥ 50% on a low baseline so a 5→13 s jitter never alerts); never mix with minute floors.
   - Compute metric: `runner_min` separately from wall `duration_s`, labelled compute-sum, never reported as elapsed latency.
   - `minSamples` and `window` proposal: raise `minSamples` from 5 to **≥ 20** and `window` to **≥ 20** for heavy-tailed CI distributions (at N=18 p95 equals max; window 5 median moves on 3 samples), `consecutiveAbove` kept **≥ 3 of last 5** or strengthened to `window` fraction (e.g. ≥ 6 of last 10) — **exact values `PROPOSAL`**, must be validated offline by replaying historical runs and measuring false-alert rate before adoption; keep single-fluke immunity and report-only semantics mandatory.
5. **Validation before any adoption (`PLANNED`):** replay ≥ 14 days of completed runs per bucket (`run_kind` separated) to measure false-positive alert frequency and drift; compare candidate baseline vs 2026-12-23 baseline side-by-side in a read-only report. Any change to CI selection, gates or required checks is OUT of scope; budgets remain **report-only**. Turning any budget into a required check would need explicit coordinator/founder policy and risk-3 two distinct reviewers (none proposed here).

## 5. Workstream status row (STEER format)

| Workstream | Repository | Owner | Reviewer | Status | Baseline | Current | Evidence | Blocker |
|---|---|---|---|---|---|---|---|---|
| V22.3 J + 15 performance budgets measure first | `mshall/kiorly-clinic` (`ci-budget-check` audit) + `mshall/kiorly-marketplace` (Phase C samples, read-only) | Kimi | DeepSeek (`PLANNED` sign-off) | MEASURED (baseline measured; checker extension PLANNED) | `_docs/ci-speed/ci-budgets-2026-12-23.json`: MP `main` P50 36.1 min, `pr` P50 19.4 min (23 Dec wall definition, mixed run kinds) | N=18 narrowed PR runs median 933.0 s (15.55 min) wall / 107.38 min compute; N=18 main full runs (14 success, 4 failure) median 1065.5 s (success-only 877.0 s); initial queue medians 8.5 s PR / 8.0 s full; `lib.mjs` p50 vs `ci-budget-check` median mismatch quantified; self-test 7/7 PASS | This doc `_docs/ci-speed/V22_3_J15_PERFORMANCE_BUDGET_MEASUREMENT_2026-12-27.md`; ledger `71edbaba913d6404694c95f8d1d15e7a02ec5f36`; `ci-budget-check.mjs` self-test exit 0 | sample is high-risk oversampled and N=18 (1.25 days); DeepSeek review pending; replay before any rule adoption |

## 6. Rollback and boundaries
- Docs-only measurement and proposal. No code, budget JSON, workflow or check changed; `deployed: NO`. Withdraw by reverting this single `.md` file.
