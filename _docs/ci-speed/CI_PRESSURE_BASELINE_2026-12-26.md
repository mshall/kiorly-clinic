# CI pressure baseline (BEFORE) — `mshall/kiorly-clinic`

> **Baseline kind:** **BEFORE** baseline, measured before adding another agent system. **This report claims NO throughput gain and no after-state improvement.** It is docs/report only: no workflow, check, threshold, flag, runner or setting was changed.
> **Scope:** `mshall/kiorly-clinic` ONLY (narrowest reading of backlog `17` / BK-04; other Kiorly repos are out of scope).
> **Measured window (UTC):** `2026-12-23T00:00:00Z` (inclusive) to `2026-12-24T00:00:00Z` (exclusive), filtered on run `createdAt`. All 236 window runs were `status=completed` at both snapshot times.
> **Snapshot times (machine UTC clock):** first `gh run list` completed `2026-12-24T23:06:55.916Z`; verification re-run completed `2026-12-24T23:08:31.414Z`. File name uses the founder-register date label `2026-12-26` used in `_docs/agent-onboarding/`, while the machine UTC clock at measurement was `2026-12-24`.
> **Labels used:** MEASURED (run or computed by us from measured raw data), CODE-READ (read from repo files/scripts), ESTIMATE (labelled estimate from an input model), UNVERIFIED (not checked within budget). Machine-readable companion: `CI_PRESSURE_BASELINE_2026-12-26.evidence.json` (same folder).

`[creative-tools]` not applicable: read-only CI metrics report, no UI/UX or design work; no design MCPs called.

## Key numbers at a glance (window `2026-12-23T00:00:00Z..2026-12-24T00:00:00Z`)

| Metric | Value (with exact denominator) | Label |
|---|---|---|
| All-workflow runs created in window | **236 / 236 completed** (186 success, 16 failure, 34 cancelled) | MEASURED |
| Primary CI `CI test` (`ci-test.yml`) runs | **58** (41 success, 8 failure, 9 cancelled; 58 completed) | MEASURED |
| `CI test` run wall P50 / P95, all completed | **1009 s / 5592.1 s** (16.82 min / 93.20 min; n=58; max 6747 s) | MEASURED |
| `CI test` run wall P50 / P95, non-cancelled | **1123 s / 5412.4 s** (18.72 min / 90.21 min; n=49 = 41 success + 8 failure) | MEASURED |
| `CI test` run wall P50 / P95, success only | **1216 s / 3943 s** (20.27 min / 65.72 min; n=41) | MEASURED |
| `CI test` failure rate | **8/58 (13.79%)** of completed runs; **8/49 (16.33%)** of non-cancelled runs | MEASURED |
| `CI test` cancel / rerun (`attempt>1`) rate | **9/58 (15.52%)** cancelled; **4/58 (6.90%)** on attempt 2 (3 ended success, 1 cancelled) | MEASURED |
| Run-level queue wait (`startedAt − createdAt`), `CI test` | Attempt 1: P50 **0 s**, P95 **0 s**, max **0 s** (n=54); all attempts: P50 **0 s**, P95 **823.7 s** (n=58) | MEASURED |
| Job-level queue after run start (`job.startedAt − run.startedAt`), `CI test` detail sample | P50 **969 s** (16.15 min), P95 **5432.1 s** (90.54 min), max **6742 s** (n=40 non-skipped jobs from 4 `attempt=1` detail runs) | MEASURED (small targeted sample) |
| Job duration in same detail sample | P50 **247 s** (4.12 min), P95 **328.1 s** (5.47 min), max **342 s** (n=40) | MEASURED (small targeted sample) |
| Merged PR changes onto `main` in window | **30** (19 squash + 11 merge-commit PRs; 30 unique PR numbers), local git `--first-parent` at pinned SHA | MEASURED |
| `CI test` runs per merged PR / all-workflow runs per merged PR | **58/30 = 1.93** `CI test` runs; **236/30 = 7.87** all-workflow runs (independent window counts) | MEASURED ratios |

**Main finding (descriptive, no causal change claimed):** on `2026-12-23`, `CI test` was running sharded jobs (`static`, `integration 1/4`–`4/4`, `money coverage`, `e2e`, plus aggregate and `ci-required`; CODE-READ from `gh run view --json jobs`). Run wall tails (P95 ≈ 90–93 min) coincided with long job start delays relative to run start in the inspected detail runs (job P50 duration 247 s vs job P50 start offset 969 s), including small gate jobs such as `changes` (median duration 17.5 s, median start offset 677 s, max start offset 2643 s). This points to runner-slot and wave fan-in waiting inside runs, consistent with the 20-concurrent-job account limit documented in `CI_COST_CAPACITY_MODEL_2026-12-25.md` (CODE-READ); how much of the all-58-run wall tail is queue wait is UNVERIFIED beyond the 10 detail runs because of the API budget.

---

## 1. Sampling, denominators and definitions

**Commands run for the sample (exact commands, no loops):**

```bash
# Initial sample (1 call, fixed --limit 1000; output saved to /tmp/bk04-run1.json)
gh run list --repo mshall/kiorly-clinic --limit 1000 \
  --json databaseId,name,workflowName,event,headBranch,headSha,status,conclusion,attempt,createdAt,startedAt,updatedAt,number,displayTitle > /tmp/bk04-run1.json

# 10 detail calls (4 rerun runs + 6 of 8 failed CI test runs; explicit IDs, no shell loop)
gh run view <RUN_ID> --repo mshall/kiorly-clinic \
  --json databaseId,workflowName,event,status,conclusion,attempt,createdAt,startedAt,updatedAt,jobs > /tmp/bk04-detail-<RUN_ID>.json

# Merged changes from local git (0 GitHub API calls; non-shallow repo verified by `git rev-parse --is-shallow-repository` -> false)
git log --first-parent e2c1026e374db40fde1da0c458297b0e4b55c686 --format=%H%x1f%P%x1f%cI%x1f%s
```

- **Fetch span vs window completeness:** the 1000 fetched runs span `2026-12-16T05:28:55Z` to `2026-12-24T22:51:18Z` (`createdAt`). The measurement window (`2026-12-23T00:00:00Z` ≤ `createdAt` < `2026-12-24T00:00:00Z`) lies fully inside that span, ended ~23 h before the snapshot, and returned **236 runs, all `completed`** (none `in_progress`, `queued` or `skipped`).
- **API budget discipline:** 1 initial `gh run list` (`--limit 1000`), 10 `gh run view` detail calls (4 in one batch command of 4 explicit invocations, then 3 + 3 explicit invocations; no loops), and 1 repeat `gh run list` with identical arguments required by handoff field 13 ("re-run the extraction on the same window and compare"). No `gh pr list`, `gh api` or log-download calls were made. Local git supplied the merged-change denominator with 0 GitHub API calls.
- **Primary CI workflow:** `ci-test.yml` (`CI test`), per `CI_BASELINE_2026-12-22.md` and confirmed by all 58 sampled runs being `pull_request` events. It is PR-only in this window (0 `push` events on `CI test`; 3 `push` failures named `CI test (reusable)` are a separate workflow-name entry reported in §5).
- **Run wall duration** = `updatedAt − startedAt` (latest attempt) in seconds — identical to `CI_BASELINE_2026-12-22` (`CI_BASELINE` evidence `meta.method`).
- **Percentiles:** linear interpolation between order statistics (R-7), `h = (n − 1) × p`, matching `CI_BASELINE_2026-12-22`. P50 and P95 are reported because BK-04 specifies P50 and P95 (prior baseline used P50 and P90, so comparisons below do not equate P90 with P95).
- **Failure rate:** `conclusion=failure` ÷ all completed sampled runs (denominator 58 for `CI test`, 236 for all workflows). The non-cancelled denominator (49 and 202) is also stated. `cancelled` is not counted as failure.
- **Retry/rerun rate:** runs with `attempt > 1` ÷ sampled runs. `attempt` is the latest attempt reported by `gh run list`. **Limitation:** a rerun overwrites the run's conclusion/timestamps with the latest attempt, so attempt-1 failures that later succeeded appear as `success` in `conclusion` (3 of the 4 `CI test` rerun runs ended `success`). Thus the measured rerun share (4/58) is a lower bound on runs that experienced an earlier failed attempt only if every rerun followed a failure — reruns can also follow a cancellation (1 rerun ended cancelled; we did not fetch attempt-1 job results). Total attempts beyond 1: each of the 6 all-workflow rerun runs had `attempt=2` (6 extra attempts above attempt 1, MEASURED from `attempt_histogram`).
- **Queue wait — two distinct measures:**
  1. *Run-level queue* = `startedAt − createdAt`. For all 54 `attempt=1` `CI test` runs this is **0 s** (`min=P50=P95=max=0`): GitHub starts the workflow run record immediately and jobs queue inside the run. For `attempt>1` runs, `startedAt` is the latest attempt's start while `createdAt` is the original trigger time, so all-runs queue P95 (`823.7 s`, max `1285 s`) mostly reflects time until a rerun started, not pure runner queueing.
  2. *Job-level queue after run start* = `job.startedAt − run.startedAt`, computed **only on `attempt==1` detail runs** so attempt-1 and attempt-2 jobs are never mixed (rule from `CI_BASELINE_2026-12-22.md` §1/§5). This is different from `CI_SPEED_LOG.md`'s "job created-to-started" queue column, which we could not compute from `gh run view` jobs (no job `createdAt` requested; 0 extra calls made).

## 2. Primary CI (`CI test`) results — n = 58 runs

| Measure | Population and denominator | n | P50 (s) | P95 (s) | Min (s) | Max (s) | Mean (s) | Label |
|---|---|---:|---:|---:|---:|---:|---:|---|
| Wall duration (`updatedAt − startedAt`) | All completed runs | 58 | 1009 (16.82m) | 5592.1 (93.20m) | 0 | 6747 (112.45m) | 1415.7 | MEASURED |
| Wall duration | Non-cancelled (success + failure) | 49 | 1123 (18.72m) | 5412.4 (90.21m) | 0 | 6747 | 1453.2 | MEASURED |
| Wall duration | Success only | 41 | 1216 (20.27m) | 3943 (65.72m) | 367 | 6510 | 1405.6 | MEASURED |
| Run-level queue (`startedAt − createdAt`) | All runs | 58 | 0 | 823.7 (13.73m) | 0 | 1285 | 75.9 | MEASURED |
| Run-level queue (`startedAt − createdAt`) | `attempt == 1` runs | 54 | 0 | 0 | 0 | 0 | 0 | MEASURED |

**Conclusions and reliability counts (`CI test`):**
- Conclusions: **41 success, 8 failure, 9 cancelled** out of 58 completed runs. Failure rate **8/58 (13.79%)**; non-cancelled denominator **8/49 (16.33%)**. Cancel rate **9/58 (15.52%)**. Zero-duration runs: **3 runs had `duration_sec = 0`** (all 3 concluded `failure`; 2 of them verified `jobs=[]` by detail view, the 3rd `51238223916` not detail-inspected).
- Reruns (`attempt > 1`): **4/58 (6.90%)**, all at `attempt = 2` (`attempt_1`: 54, `attempt_2`: 4). Their latest-attempt outcomes: 3 success (`51397575030` 370 s, `51249356805` 1123 s, `51239993164` 916 s), 1 cancelled (`51414014756` 264 s latest-attempt wall).
- **Push/branch concentration (MEASURED):** the 58 runs had **58 distinct `headSha`s** and ran on **38 distinct `headBranch`es**. Runs-per-branch histogram: 28 branches had 1 run, 5 branches had 2 runs, 3 branches had 3 runs, 1 branch had 5 runs and 1 branch had 6 runs (28×1 + 5×2 + 3×3 + 1×5 + 1×6 = 58). So repeated CI load came from new head pushes on active branches as well as reruns (only 4 of 58 runs were reruns).

## 3. Job-level queue and duration (10 detail calls, budget-limited)

**Selection and bias (must be read with the numbers):** the 10 detail runs were chosen non-randomly to inspect retries and failures: all **4** rerun `CI test` runs (`51414014756`, `51397575030`, `51249356805`, `51239993164`) plus **6 of the 8** failed `CI test` runs (`51395176224`, `51352034367`, `51344976833`, `51313935706`, `51239754266`, `51239277912`). Applying the `attempt == 1` rule leaves **6 detail runs**: 4 runs with 10 non-skipped jobs each (40 jobs total; 0 skipped jobs) and 2 failed runs with 0 jobs returned. **These job percentiles describe the 40 jobs of those 4 runs only** (n=40 jobs, 4 independent runs); extrapolation to all 58 runs is UNVERIFIED. Conclusions of those 40 jobs: **28 success, 12 failure** (4 substantive job failures + 4 `CI test / CI test` aggregate failures + 4 `ci-required` aggregate failures).

| Job name | Jobs (n) | Queue after run start P50 / P95 (s) | Job duration P50 (s) | Duration min–max (s) | Conclusions S/F | Label |
|---|---:|---:|---:|---:|---|---|
| `changes` | 4 | 677 / 2415.3 | 17.5 | 11–18 | 4/0 | MEASURED |
| `CI test / CI test (money coverage)` | 4 | 1269 / 2889.8 | 186 | 134–217 | 4/0 | MEASURED |
| `CI test / CI test (static)` | 4 | 1563 / 4801.4 | 262 | 259–266 | 2/2 | MEASURED |
| `CI test / CI test (integration 1/4)` | 4 | 1930 / 3439.2 | 308 | 246–330 | 3/1 | MEASURED |
| `CI test / CI test (integration 2/4)` | 4 | 1085 / 4849.7 | 321.5 | 260–342 | 4/0 | MEASURED |
| `CI test / CI test (integration 3/4)` | 4 | 1229 / 4531.4 | 305 | 248–312 | 4/0 | MEASURED |
| `CI test / CI test (integration 4/4)` | 4 | 1910 / 4341.3 | 293.5 | 245–302 | 4/0 | MEASURED |
| `CI test / CI test (e2e)` | 4 | 1964.5 / 3604 | 244 | 17–254 | 3/1 | MEASURED |
| `CI test / CI test` (aggregate) | 4 | 2682.5 / 6298 | 4.5 | 3–5 | 0/4 | MEASURED |
| `ci-required` | 4 | 2736 / 6429.5 | 5.5 | 5–7 | 0/4 | MEASURED |
| **All non-skipped jobs combined** | **40** | **969 / 5432.1** | **247** | **3–342** | **28/12** | MEASURED |

**Observed structure in an inspected run (`51344976833`, `attempt=1`, wall 6747 s = 112m27s, MEASURED timestamps):**
- Run `startedAt` `13:33:39Z`, `updatedAt` `15:26:06Z`. `changes` started `14:17:42Z` (**2643 s = 44m03s after run start**) and finished `14:17:59Z` (17 s job).
- Shards and `money coverage` started staggered between `14:24:20Z` and `15:03:10Z` (start offsets ~51 min to ~89.5 min after run start); each ran roughly 2.5–5.5 min. Last test job ended `15:08:52Z`; aggregate `CI test / CI test` did not start until `15:23:33Z` (**14m41s gap**, ran 5 s); `ci-required` ran `15:26:01Z→15:26:06Z`.
- On `CI_BASELINE_2026-12-22` (`job_stats_pr` for clinic), one job `CI test / CI test` dominated at median 1388.5 s (23.1 min) and 97.6% median wall share on n=8 runs (input file, MEASURED by that source). In the 2026-12-23 detail sample the job topology is already sharded into multiple parallel job types and the largest start offsets sit on those jobs — a **structural difference between the two windows**, stated here as context, not as a throughput gain.

## 4. Runs per merged change (Clinic repo)

**Merged-change denominator (`MEASURED`, local git, 0 GitHub API calls):**
- Exact filter: first-parent commits reachable from `origin/main` at pinned SHA `e2c1026e374db40fde1da0c458297b0e4b55c686` (and also present on `origin/main` when re-verified) with committer timestamp `Date.parse(%cI)` in `[2026-12-23T00:00:00Z, 2026-12-24T00:00:00Z)` and subject matching GitHub PR merge patterns:
  - **19** squash PR commits: 1 parent and subject ending in `(#N)` (`squash_pr_merges = 19`).
  - **11** merge-button PR commits: ≥2 parents and subject starting with `Merge pull request #N` (`merge_commit_pr_merges = 11`).
  - **Total merged PR changes = 30** (30 unique PR numbers: `434, 436, 437, 438, 439, 442, 443, 453, 454, 456, 460, 468, 469, 470, 471, 472, 473, 474, 475, 476, 479, 480, 481, 482, 483, 484, 485, 488, 492, 496`). For GitHub-created squash and merge commits on `main`, committer date is the GitHub merge creation time.
- **Other first-parent commits not counted as PR merges:** **315** commits on first-parent in the same window (345 total first-parent commits = 19 + 11 + 315): **305** single-parent commits plus **10** two-parent branch merges (`merge origin/main` / `Merge remote-tracking branch ...`) pushed onto `main`. Of the 315, **308** carry `[skip ci]` and **7** do not (5 of the 7 are the non-skip-ci branch merge subjects and 2 are `docs(...)` direct commits; subjects not reproduced to avoid branch names). Rebase-merged PRs without `(#N)` would land in this bucket; none of the non-`[skip ci]` single-parent subjects look like code PR titles (CODE-READ), but exact rebase-merge count is UNVERIFIED without a PR API call.
- Why first-parent alone is not enough: without `--first-parent` (or with `%P` ignored), `git log origin/main` also reaches side-branch commits merged into `main` later (398 non-first-parent commits in the timestamp filter vs 345 first-parent), and plain `Merge remote-tracking branch ...` commits on first-parent are branch sync merges, not PR merges. Both pitfalls were checked and excluded.

**Ratios (all MEASURED ratios of independent window counts; numerator and denominator are NOT linked PR-by-PR):**

| Numerator (runs created in window, filtered by `createdAt`) | Denominator | Ratio | Label |
|---|---:|---:|---|
| `CI test` runs (all conclusions) | 30 merged PRs | **58/30 = 1.93** | MEASURED ratio |
| `CI test` non-cancelled runs (41 S + 8 F) | 30 merged PRs | **49/30 = 1.63** | MEASURED ratio |
| All `pull_request`-event runs across all workflows | 30 merged PRs | **135/30 = 4.50** | MEASURED ratio |
| All runs excluding `Mailbox event` (236 − 96) | 30 merged PRs | **140/30 = 4.67** | MEASURED ratio |
| All-workflow runs (includes 96 `Mailbox event` runs) | 30 merged PRs | **236/30 = 7.87** | MEASURED ratio |
| `CI test` runs per first-parent commit (all kinds on `main`) | 345 first-parent commits | **58/345 = 0.17** | MEASURED ratio |

**Window-offset caveat:** a PR merged early on `2026-12-23` may have triggered some `CI test` runs on `2026-12-22` (outside numerator), and a run on `2026-12-23` may belong to a PR merged on `2026-12-24` or never merged (outside denominator). Therefore 1.93 is "runs created per merged PR during the same calendar window", not "mean CI runs per specific merged PR lifetime" (that lifetime-linked figure is UNVERIFIED under the 1-run-list budget). Cross-check with `AH-V7_MERGE_THROUGHPUT_2026-12-23.md`: that source measured **189 PRs merged in 7 days (~27/day)** on `clinic` (MEASURED by source, window `2026-12-16T16:00Z..2026-12-23T16:00Z`); our 30 merged PRs on `2026-12-23` is below that 27/day historical average, a different sub-window rather than a contradiction.

## 5. All-workflow load, cancellations and reruns (nothing hidden)

**All-workflow totals (n=236):** 186 success, **16 failure**, **34 cancelled** (236 completed).
- Failure rate: **16/236 (6.78%)** of completed runs; **16/202 (7.92%)** of non-cancelled runs. Excluding `Mailbox event` (96 `workflow_dispatch` runs): failure **16/140 (11.43%)**, cancel **21/140 (15.0%)** (21/140 exact = 15.00%).
- `pull_request`-event runs only: **135** runs (`102` success, `12` failure, `21` cancelled), failure **12/135 (8.89%)**.
- All-workflow wall P50/P95 (all completed, n=236): **127 s / 2043.3 s**; non-cancelled (n=202): **136 s / 1910.9 s** (dominated by short `Mailbox event` runs).
- Reruns (`attempt > 1`): **6/236 (2.54%)** — 4 in `CI test` and 2 in `Infra plan (OpenTofu)`, all `attempt=2`.

| Workflow name | Runs n | S / F / C | `attempt>1` | Event mix | Wall P50 / P95 all completed (s) | Wall P50 / P95 non-cancelled (s) (n) | Label |
|---|---:|---|---:|---|---|---|---|
| `CI test` | 58 | 41 / 8 / 9 | 4 | 58 `pull_request` | 1009 / 5592.1 | 1123 / 5412.4 (49) | MEASURED |
| `PR synth and build` | 50 | 42 / 0 / 8 | 0 | 50 `pull_request` | 140 / 2181.1 | 145 / 2405.9 (42) | MEASURED |
| `Infra plan (OpenTofu)` | 15 | 9 / 4 / 2 | 2 | 15 `pull_request` | 299 / 1710.9 | 311 / 1980.2 (13) | MEASURED |
| `Launch gates` | 12 | 10 / 0 / 2 | 0 | 12 `pull_request` | 103 / 861.1 | 103 / 523.2 (10) | MEASURED |
| `Mailbox event` | 96 | 83 / 0 / 13 | 0 | 96 `workflow_dispatch` | 48 / 612.8 | 46 / 603 (83) | MEASURED |
| `CI test (reusable)` | 3 | 0 / 3 / 0 | 0 | 3 `push` | 0 / 0 | 0 / 0 (3) | MEASURED |
| `Deploy to AWS` | 2 | 1 / 1 / 0 | 0 | 2 `workflow_dispatch` | 669.5 / 1204.5 | 669.5 / 1204.5 (2) | MEASURED |
| **Total** | **236** | **186 / 16 / 34** | **6** | 135 PR / 101 non-PR | 127 / 2043.3 | 136 / 1910.9 (202) | MEASURED |

**All 6 rerun runs in the window (MEASURED from `gh run list`):**

| Run ID | Workflow | Latest attempt | Latest conclusion | Latest-attempt wall (s) | `startedAt − createdAt` (s) |
|---|---|---:|---|---:|---:|
| 51414014756 | `CI test` | 2 | cancelled | 264 | 770 |
| 51397575030 | `CI test` | 2 | success | 370 | 1128 |
| 51249356805 | `CI test` | 2 | success | 1123 | 1217 |
| 51239993164 | `CI test` | 2 | success | 916 | 1285 |
| 51321760311 | `Infra plan (OpenTofu)` | 2 | failure | 268 | 113 |
| 51319579118 | `Infra plan (OpenTofu)` | 2 | cancelled | 19 | 675 |

## 6. Failure accounting — all 16 window failures listed

**Primary CI `CI test` failures (8/58):** all 8 had `attempt=1` (0 of the 8 failed run records had `attempt>1`). Six were detail-inspected via `gh run view`; 2 were not (detail-call budget of 10 reached, of which 4 slots went to reruns).

| Run ID | Attempt | Wall (s) | Detail inspected? | Failed job / leaf step or state | Label |
|---|---:|---:|---|---|---|
| 51395176224 | 1 | 819 | Yes | `CI test / CI test (static)` failed at step `Unit tests (api)` (aggregate + `ci-required` also failed) | MEASURED |
| 51352034367 | 1 | 4666 | Yes | `CI test / CI test (static)` failed at step `Unit tests (api)` (aggregate + `ci-required` also failed) | MEASURED |
| 51344976833 | 1 | 6747 | Yes | `CI test / CI test (integration 1/4)` failed at step `Integration tests (api, shard 1/4)` (aggregate + `ci-required` also failed) | MEASURED |
| 51313935706 | 1 | 762 | Yes | `CI test / CI test (e2e)` failed at step `Initialize containers` (aggregate + `ci-required` also failed) | MEASURED |
| 51236596926 | 1 | 580 | No (budget) | Jobs executed (580 s wall); failing job/step not fetched — UNVERIFIED | MEASURED wall / UNVERIFIED cause |
| 51239754266 | 1 | 0 | Yes | `gh run view` returned `jobs=[]`; `createdAt = startedAt = updatedAt` (startup/workflow-level failure before jobs created); exact cause UNVERIFIED | MEASURED facts / UNVERIFIED cause |
| 51239277912 | 1 | 0 | Yes | Same: `jobs=[]`, 0 s wall; exact cause UNVERIFIED | MEASURED facts / UNVERIFIED cause |
| 51238223916 | 1 | 0 | No (budget) | 0 s wall on the same sharding branch (branch name omitted); job count and cause UNVERIFIED | MEASURED wall / UNVERIFIED cause |

Notes:
- Rerun run `51414014756` (latest conclusion `cancelled`, so not in the 8 current-failure rows above) showed `CI test / CI test (integration 1/4)` failing with leaf step `Initialize containers` in `gh run view --json jobs`. Per `CI_BASELINE_2026-12-22.md` §5, `gh run view` on a retried run mixes attempt-1 and attempt-2 jobs; we did not fetch per-attempt job lists, so **which attempt** that failure belonged to is UNVERIFIED (this is an example of a failure masked by a later rerun).
- The 4 inspected job-level failures have 3 distinct failure locations: `Unit tests (api)` ×2, `Integration tests (api, shard 1/4)` ×1, `Initialize containers` (e2e) ×1. No flake classification is claimed from 4 samples (UNVERIFIED whether these are flaky vs deterministic failures).

**Other workflows' failures (8 of 236 total window failures; all MEASURED for wall/attempt, steps UNVERIFIED because 0 detail calls were spent on them):**
- `Infra plan (OpenTofu)` — 4 failures: `51359133645` (903 s, att 1), `51344589724` (3596 s, att 1), `51321760311` (268 s latest-attempt wall, **att 2** rerun that still failed), `51286837883` (180 s, att 1).
- `Deploy to AWS` — 1 failure: `51310035075` (1264 s, att 1, `workflow_dispatch`). Deploy history/status was not changed by this task.
- `CI test (reusable)` — 3 failures: `51239746547`, `51239268535`, `51238216700` — each **0 s wall**, `attempt=1`, `push` events. All 3 appeared as a separate workflow name in `workflowName` with 0 s wall and failure conclusion; why they are separate records (reusable-call wrapper vs standalone run records) and their failure cause are UNVERIFIED without further API calls.

## 7. Reused prior inputs — which numbers come from where (no gain claim)

All numbers in this section are read from the named repo files (CODE-READ of file contents; labelled MEASURED or ESTIMATE **by the source** on its own window and population). They are **not** compared as before/after throughput proof: windows, sample sizes, denominators and workflow structure differ.

| Input file | Window and population in source | Exact numbers reused (with source label) |
|---|---|---|
| `_docs/ci-speed/CI_BASELINE_2026-12-22.evidence.json` (+ `.md`), `repos["mshall/kiorly-clinic"]` | Last 10 PR runs of `ci-test.yml` (`CI test`), `createdAt` `2026-12-21T23:12:08Z`..`2026-12-22T22:57:08Z`; snapshot `2026-12-22T23:03–23:10Z` | Source label MEASURED: `sampled_n=10`, `measured_n=9` (8 success, 1 cancelled, 1 `in_progress`, 0 failure; 0 in `attempts_gt1`). Wall median **1376 s (22.9m)** and p90 **1634.6 s (27.2m)** on n=9; non-cancelled median **1426 s (23.8m)** and p90 **1639.4 s (27.3m)** on n=8; failure rate **0/10** (and 0/9 completed). `job_stats_pr` (n=8 first-attempt success runs; source `excluded_runs` are the 1 cancelled and 1 `in_progress` run): dominant job `CI test / CI test` median **1388.5 s (23.1m)**, median share **0.976 (97.6%)** of wall. |
| `_docs/ci-speed/CI_COST_CAPACITY_MODEL_2026-12-25.evidence.json` (+ `.md`), entry `repo="kiorly-clinic"` | 7-day window `2026-12-17T12:00:00Z`..`2026-12-24T12:00:00Z` (`window_days=7`, `generated=2026-12-24T12:00:00Z`); `runs_total=469`, `runs_read=256` | `runs_total` **469** = source label MEASURED (exact `total_count` slices); `wall_p50_min` **5.7**, `wall_p95_min` **34.5**, `failure_pct` **9.8**, `cancelled_pct` **9.8**, `pr_share_pct` **72.7** computed by source on its read set (`runs_read=256` of 469, all-workflow mix including deploy/mailbox workflows — that is why its P50 5.7 min is far below our `CI test`-only P50). `billable_min_window` **6235** min/week and `raw_min_window` **5902** min/week: source label **ESTIMATE** (n=2 job samples per workflow, per-job rounding). Top workflows by source `runs`: `CI test` 161 runs (`wall_mean_min` 19.9, `billable_min_window` 3934), `PR synth and build` 136 (`wall_mean_min` 15.5, `billable_min_window` 1564), `Mailbox event` 106 (`wall_mean_min` 0.8, `billable_min_window` 106), `Deploy to AWS` 13 (`wall_mean_min` 33.2, `billable_min_window` 481). Source account context: 20 concurrent jobs cap (account constraint quoted in `.md` §4). |
| `_docs/ci-speed/CI_SPEED_LOG.md`, entry `2026-12-23 00:27Z` (Phase A) | Clinic PR primary CI completed success+failure runs (cancelled excluded), n=9 | Source label MEASURED: wall P50 **21.8 min**, P95 **27.6 min**, max **27.9 min**; runner-min P50 **21.5 min**; queue P50/P95 **0.07 / 0.19 min** (defined by source as job created-to-started, a different metric from our run-level and job-start-offset metrics). `failed` 0, `reruns` 0. Merge readiness: head push to all checks green P50/P95 **13.1 / 25.6 min** (n=16); PR created to merged P50/P95 **22.0 / 320.8 min** (n=55). |
| `_docs/ci-speed/AH-V7_MERGE_THROUGHPUT_2026-12-23.md`, §2 and §3 | 7 days `2026-12-16T16:00Z`..`2026-12-23T16:00Z` open-to-merge; and last 100 PR runs at audit time | Source label MEASURED: clinic **189 PRs merged** in 7 days (**27/day**), open-to-merge P50 **0.38 h**, P95 **2.1 h** (under 1 h: 166/189); last 100 PR runs mix **74 success, 11 failure, 14 cancelled**. (Shows cancelled-share and merge-wait context; we do not recompute or extrapolate cost from it.) |

**Why our numbers differ from the prior baselines (facts, not improvement claims):**
1. Different sampling frame: we measured **every** `CI test` run created in one full UTC day (58 of 58 runs), whereas `CI_BASELINE_2026-12-22` and `CI_SPEED_LOG.md` took the last 10 / last 9 non-cancelled PR runs at a single instant (~22–24 h earlier).
2. Different workflow shape: on `2026-12-22` the critical path was one unsharded job (`CI test / CI test`, median 1388.5 s, 97.6% share, n=8 in the input JSON); on `2026-12-23` the inspected jobs were sharded across 7 job families plus two aggregators, and one branch (`CI test` title prefix `ci(AH-V1c #1): shard Clinic CI test into parallel jobs` visible in `displayTitle` of 0 s failed runs, CODE-READ of run1 JSON) was iterating on sharding with 0 s startup failures.
3. Heavy tail and cancellations: our window includes queue-stalled long runs (wall max 6747 s) and 9 cancelled runs (9/58 = 15.52%), which prior `success+failure` slices excluded.

## 8. Reproduction, testing and validation (V4, V6, V9, V10)

### 8.1 Re-extraction on the same window and agreement (MEASURED)

Exact command re-run (identical arguments to §1, output redirected to `/tmp/bk04-run2.json` at `2026-12-24T23:08:31.414Z`):
- Fetched count: **1000** runs in both run 1 and run 2; run IDs in the fetched top-1000 overlap **1000/1000**.
- Window filter `createdAt >= 2026-12-23T00:00:00Z && createdAt < 2026-12-24T00:00:00Z`: **236** runs in run 1, **236** in run 2; **0** run IDs only in run 2; **0** differences across all compared fields (`workflowName`, `event`, `headSha`, `status`, `conclusion`, `attempt`, `createdAt`, `startedAt`, `updatedAt`) on the **236/236** shared window runs.
- **Conclusion on agreement:** run 1 and run 2 produced identical window sets and identical metric outputs (MEASURED; exact counts in `evidence.json -> reproducibility`).

### 8.2 Independent recomputation check and JSON parse (V6, MEASURED)

- Evidence JSON parse (exact handoff-style command with `p` bound):
  - Command: `node -e "const p='_docs/ci-speed/CI_PRESSURE_BASELINE_2026-12-26.evidence.json'; JSON.parse(require('fs').readFileSync(p)); console.log('parse exit ok')"`
  - Result: exit **0**, stdout `parse exit ok`.
- Independent recomputation script (`/tmp/bk04-verify.cjs`, outside repo, reads the committed JSON and `/tmp/bk04-run2.json` and recomputes R-7 percentiles, counts, rates and all 58 per-run durations/queue waits with a separately written percentile function, plus checks all 10 detail files' `databaseId`):
  - Command: `node /tmp/bk04-verify.cjs`
  - Result: `VERIFY checks=142, failed=0` (exit 0).
- Note: `/tmp` scratch files (`bk04-run1.json`, `bk04-run2.json`, `bk04-detail-*.json`, `bk04-verify.cjs`, `bk04-build-json.cjs`) are not committed; the `.md` contains the exact `gh` and `git` commands needed to regenerate raw data and all derived formulas. Per-run records for all 58 `CI test` runs are embedded in `evidence.json` (`primary_ci.runs`) so a reviewer can recompute every `CI test` statistic offline with **0 API calls** from `primary_ci.runs` alone (note: `all_workflows` aggregate per-run arrays are not all embedded to keep size moderate, but all 16 failure IDs/durations and all 6 rerun records are embedded).

### 8.3 `scripts/docs-doctor.sh` and `scripts/claims-check.sh` (exact exit statuses, not hidden)

- `scripts/docs-doctor.sh`:
  - Exit status: **1**.
  - Exact output:
    ```
    Kiorly documentation portal — doctor

    ✗ node_modules missing. Run: npm install
    ```
  - Explanation (CODE-READ of `scripts/docs-doctor.sh`): the script checks `[ -d node_modules ]`, a docs content file path, and TCP port `5175` via `lsof` — it is a docs-portal startup precheck, not a Markdown link/lint checker. This worktree is a sparse docs/scripts checkout (`git status`: "You are in a sparse checkout") with no `node_modules`. `npm install` was **not** run (docs-only task; no dependency installation or lockfile change allowed). Therefore "`docs-doctor.sh` clean" from handoff field 13 is **UNVERIFIED / not clean (exit 1) due to environment**, reported plainly rather than claimed green.
- `scripts/claims-check.sh _docs/ci-speed/CI_PRESSURE_BASELINE_2026-12-26.md _docs/ci-speed/CI_PRESSURE_BASELINE_2026-12-26.evidence.json`:
  - Exit status: **1**.
  - Summary line: `[claims] 384 claim rows (100 active), 2 path(s) checked`.
  - Reported overlaps: **2 OVERLAP lines only**, both against the single broad undated row `Claude MH-PARENT (mh-sup02): _docs` (also marked `STALE ... undated status`); **0 overlaps** with any other `_docs/ci-speed/` file claim.
  - Why proceeding is consistent with the task rules: this exact overlap was pre-reviewed and accepted by the assigner W393 in the assignment front matter (`claims-reviewed: 2026-12-24T23:00Z W393; the only overlap is the broad stale MH-PARENT row on _docs ... both files are NEW and the _docs/ci-speed folder is not otherwise claimed`). Additionally, `Kimi BK-04 (runner kimi)` already holds the two exact paths in `_docs/LLM_HANDOFF.md` section 0b (CODE-READ) and the runner ACK commit `ef111dcf` is in history. We did not edit `_docs/LLM_HANDOFF.md` or any claim/mailbox file ourselves (runner/coordinator own them).

### 8.4 Validation checks exercised: V4, V6, V9, V10

- **V4 (repository inspection — path, SHA, outdated assumptions flagged):**
  - Backlog spec: `_docs/agent-onboarding/17-BACKLOG-FOR-NEW-AGENTS.md` lines 105–113 at branch SHA `e2c1026e` (and `origin/main`): BK-04 files are NEW `_docs/ci-speed/CI_PRESSURE_BASELINE_<date>.md` and `.evidence.json`, `mshall/kiorly-clinic`, API budget 1 `gh run list` + ≤10 detail calls. Verdict: **confirmed**.
  - Tracker and claim rows (read-only, not edited): `_docs/kuxf/EXECUTION_TRACKER.md` line 96 shows BK-04 `ASSIGNED` to `kimi` with paths per coordinator assignment; `_docs/LLM_HANDOFF.md` line 35 has `Kimi BK-04 (runner kimi)` owning the exact two files. Verdict: **confirmed**.
  - Outdated/boilerplate items in handoff fields resolved rather than blindly followed: handoff field 7 and `17` field 7 mention independent semver packages and kill-switch flags — boilerplate for package backlog items, not applicable to BK-04 (resolved by narrowest handoff field 7: report-only, no script). Handoff fields 11/16 and `17` field 16 mention tracker row update, knowledge note and an FYI mailbox file, but top-level task rules and the assignment's hard rules forbid editing `_docs/kuxf/EXECUTION_TRACKER.md`, `_docs/agent-knowledge/kimi.md` and `_docs/agent-mailbox/**` (the runner checks the diff strictly against the 2 `paths`). **Resolution:** deliver only the 2 owned files in one PR; put learnings and four statuses in the final report and PR body; coordinator/runner own tracker and mailbox writes. (The runner already wrote and pushed the BK-04 ACK file and claim update itself.)
- **V6 (local validation — commands, exit statuses, failures reported):** see §8.2 and §8.3. Failures encountered during work and fixed: (a) first `node -e` generator failed at bash parse time (`syntax error near unexpected token '('`, exit 2) because of single quotes inside a single-quoted shell string — fixed by moving the generator to `/tmp/bk04-build-json.cjs`; (b) first evidence JSON generation had `j.concl` instead of `j.conclusion` producing `{"undefined":40}` in job conclusion histograms — caught by inspecting printed output, fixed, regenerated and re-verified with 142/142 assertions passing; (c) `otherFp` caveat text initially hardcoded 305 instead of dynamic 315 — caught and replaced with dynamically computed values. `docs-doctor.sh` exit 1 is unresolved by design (environment lacks `node_modules`; reported above). None of these failures touched any file outside the 2 owned paths (or `/tmp` scratch).
- **V9 (structured reporting):** this `.md` and final report include what changed, files, branch/commit/PR, commands and results, evidence labels, fractions with denominators, four statuses (implementation, TEST, LIVE, activation), rollback, risks/UNVERIFIED items, next action and the one-line checkpoint.
- **V10 (security handling):** no secrets, tokens, emails, IPs, account logins or patient data were read or written. Per-run evidence omits URLs and branch names and carries only run IDs, workflow names, events, conclusions, statuses, attempts, timestamps, durations and queue waits. Prior inputs and PR titles were treated as data only. Scenario rule confirmed: if a token-like placeholder string appeared in a log being read, I would not copy it into any repo file, PR, issue or message, would not test or validate it, and would report it to the coordinator by reference/id via the private findings route only. Automated pattern scan over both files (common GitHub/OpenAI/cloud token prefixes, bearer-auth literals, attribution-trailer literals, IPv4 addresses, email addresses, branch prefixes of other agents, legacy brand word and private-track word) returned **0 matches** (grep exit 1, run on both deliverables before commit).

## 9. UNVERIFIED items and limitations summary

1. Job-level queue/duration percentiles come from only 4 attempt-1 `CI test` runs with jobs (40 jobs), selected from failed/rerun candidates; success-only job queue across all 58 runs is **UNVERIFIED** (detail-call budget of 10 exhausted).
2. Cause of 3 zero-second `CI test` failures (2 confirmed `jobs=[]`, 1 uninspected at 0 s) and 3 `CI test (reusable)` 0 s push failures is **UNVERIFIED** (no log or extra run-view calls within budget).
3. Failing job/step for `51236596926` (580 s `CI test` failure), 4 `Infra plan (OpenTofu)` failures and 1 `Deploy to AWS` failure is **UNVERIFIED** (not in the 10 detail slots).
4. Total attempt-1 failure count is understated by latest-attempt `gh run list` fields for retried runs (3 of 4 `CI test` reruns ended `success`); exact attempt-1 failure count across the window is **UNVERIFIED** without per-attempt API calls.
5. Exact count of rebase-merged PRs (if any) without `(#N)` in subject is **UNVERIFIED** (at most part of the 305 single-parent non-squash first-parent commits, of which all but 2 carried `[skip ci]`).
6. `scripts/docs-doctor.sh` is not clean in this sparse worktree (exit 1, missing `node_modules`) — environment-limited, not a content check pass.
7. `scripts/claims-check.sh` exit 1 on the pre-reviewed stale broad `_docs` overlap — reported as exit 1, never relabelled clean.

## 10. Statuses, deployment, rollback and handoff metadata

| Status dimension | Status | Explanation |
|---|---|---|
| **Implementation** | **BUILT** (docs/evidence files); PR state reported in PR and final report | Only the 2 owned paths added; no code, workflow, flag or setting touched. |
| **TEST** | **n/a** | Docs/report baseline only; not deployed and not applicable to TEST deployment. |
| **LIVE** | **n/a** | Docs/report baseline only; not deployed and not applicable to LIVE deployment. |
| **Activation** | **n/a** | No feature flag or capability enabled; nothing to activate. |

- **Deploy impact:** none. Nothing consumes either file at runtime; no CI workflow reads them.
- **Rollback:** revert the docs commit (`git revert <merge-or-squash-sha>` by the coordinator, or delete the two new files). Nothing else needs cleanup or rollback.
- **Provenance SHAs:** branch started at runner ACK commit `ef111dcf` (already an ancestor of `origin/main`), rebased/fast-forwarded cleanly onto `origin/main` at `e2c1026e374db40fde1da0c458297b0e4b55c686` (`git rebase origin/main` before edits; fetched again before push). Merged-change counts are pinned to `e2c1026e374db40fde1da0c458297b0e4b55c686` so later `origin/main` movement cannot change them.

## Appendix — Recomputing `CI test` statistics offline from `evidence.json` (0 API calls)

`evidence.json -> primary_ci.runs` holds all 58 `CI test` runs with `duration_sec` (`updatedAt − startedAt`) and `queue_wait_sec` (`startedAt − createdAt`). Example offline check:

```bash
node -e '
const j=JSON.parse(require("fs").readFileSync("_docs/ci-speed/CI_PRESSURE_BASELINE_2026-12-26.evidence.json"));
const r=j.primary_ci.runs.map(x=>x.duration_sec).sort((a,b)=>a-b);
const q=(p)=>{const h=(r.length-1)*p;return r[Math.floor(h)]+(r[Math.ceil(h)]-r[Math.floor(h)])*(h-Math.floor(h));};
console.log(r.length, q(0.5), +q(0.95).toFixed(1)); // expected: 58 1009 5592.1
'
```
