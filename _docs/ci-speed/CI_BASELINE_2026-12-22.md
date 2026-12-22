# CI Speed Baseline — 2026-12-22 (UTC snapshot)

> **Status:** MEASURED (read-only baseline) · **Snapshot:** 2026-12-22 23:03–23:10 UTC (2026-12-23 03:03–03:10 GST) · **Scope:** 11 repos (`mshall/kiorly-*`), primary CI workflow, last 20 main + last 10 PR runs · **Changes:** docs-only; no workflow, required check or threshold changed.

**Result in one line:** median primary-CI wall time ranges from **1.3–1.6m** (`workspace`, `backend-components`, `ui-components`) to **18–23m** (`provider-services`, `marketplace`, `clinic` PR); the dominant cost in the slow repos is one long job/step family (`integration`, `api-integration` shards, clinic's single `CI test / CI test` reusable job), while the highest failure rates come from fast-failing guard jobs (`no-copies`, `two-service`) that do not drive wall time.

## Key numbers

- **Main branch (primary CI workflow, last 20):** slowest medians — `kiorly-marketplace` **33.3m** median / **60.8m** p90 (n=20), `kiorly-provider-services` **19.8m / 22.4m** (n=20), `kiorly-lab` **10.2m / 12.2m** (n=20), `kiorly-pharmacy` **10.1m / 14.8m** (n=20), `kiorly-account` **9.0m / 18.2m** (n=20), `kiorly-radiology` **7.8m / 11.3m**, `kiorly-dental` **5.8m / 6.8m**, `kiorly-backend-components` **2.7m / 3.2m**, `kiorly-ui-components` **1.6m / 10.5m** (n=7 only), `kiorly-workspace` **1.4m / 1.6m**. `kiorly-clinic` has **0 main runs**: `CI test` is PR-only.
- **PR (primary CI workflow, last 10):** slowest medians — `kiorly-clinic` **22.9m / 27.2m** p90 (9 measured of 10; 1 in progress; non-cancelled **23.8m / 27.3m**, n=8), `kiorly-marketplace` **20.1m / 24.4m**, `kiorly-provider-services` **18.0m / 21.6m**, `kiorly-account` **9.6m / 10.0m**, `kiorly-pharmacy` **9.4m / 12.4m**, `kiorly-radiology` **7.8m / 9.9m**, `kiorly-lab` **7.7m / 11.4m**, `kiorly-dental` **5.3m / 5.9m**, `kiorly-backend-components` **2.7m / 3.5m**, `kiorly-ui-components` **1.3m / 6.2m**, `kiorly-workspace` **1.3m / 1.6m**.
- **Critical path (longest job in first-attempt success/failure runs, mode):** marketplace `api-integration` shards (main dominant **27.3m = 88%** of wall; PR **17.3m = 83%**); provider-services `integration` (**18.5m = 95%** main; **17.2m = 95%** PR); clinic `CI test / CI test` (**23.1m = 98%** PR, n=8); account `browser` (**8.5m**, 90–95%); pharmacy & lab `typecheck + tests` (**9.3m/8.2m** and **9.5m/7.2m**, 89–95%); radiology `test` (**7.6m/7.5m**, 97–98%); dental `test` (**5.6m/5.1m**, 98%); workspace `fitness` (**1.1m/1.2m**, 89–90%); backend-components `unit` ≈ `pack-and-boot-proof` (**1.7–1.8m**, 66–68%); ui-components has no long job (each ≤0.3m median; dominant share 20–30%).
- **Failure hotspots:** `kiorly-provider-services` **19/20 (95%)** main and **10/10 (100%)** PR failures — almost all from `no-copies` (a fast guard job) while `integration` still runs ~17–18m. `kiorly-marketplace` **6/20 (30%)** main, **7/10 (70%)** PR — main failures hit `api-integration (2)` 4×; PR failures hit `two-service` aggregate 7× (not yet in `ci-required`). All other repos ≤20% failure; `clinic` has **0 failures** in 10 PR CI runs (8 success, 1 cancelled, 1 in progress).
- **Reruns:** **6 / 297** sampled CI runs (2.0%) have `attempt > 1`: 5 later succeeded; `mshall/kiorly-lab` PR run **50669401755** (attempt 3) still failed. Full list in §4.

## 1. Scope, sampling and definitions

**Repos (11, exact names discovered with `gh repo list mshall`):** `mshall/kiorly-marketplace`, `mshall/kiorly-provider-services`, `mshall/kiorly-clinic`, `mshall/kiorly-account`, `mshall/kiorly-pharmacy`, `mshall/kiorly-lab`, `mshall/kiorly-radiology`, `mshall/kiorly-dental`, `mshall/kiorly-workspace`, `mshall/kiorly-backend-components`, `mshall/kiorly-ui-components`. Other `mshall` repos (e.g. `kiorly-contracts`) were outside the requested list and are not measured.

**Primary CI workflow per repo** (chosen as the code-validation workflow that runs on `main`/PRs):

| Repo | Workflow file | Display name | Trigger observations in sample |
|---|---|---|---|
| `kiorly-marketplace` | `ci.yml` | `ci` | push main (20), pull_request (10) |
| `kiorly-provider-services` | `ci.yml` | `ci` | push main (20), pull_request (10) |
| `kiorly-clinic` | `ci-test.yml` | `CI test` | **pull_request only** (workflow file); main 0; PR (10) |
| `kiorly-account` | `ci.yml` | `ci` | push main (20), pull_request (10) |
| `kiorly-pharmacy` | `ci.yml` | `CI` | push main (20), pull_request (10) |
| `kiorly-lab` | `ci.yml` | `CI` | push main (20), pull_request (10) |
| `kiorly-radiology` | `ci.yml` | `ci` | push main (20), pull_request (10) |
| `kiorly-dental` | `ci.yml` | `ci` | push main (20), pull_request (10) |
| `kiorly-workspace` | `architecture.yml` | `architecture` | push main (19) + schedule (1), pull_request (10) |
| `kiorly-backend-components` | `ci.yml` | `ci` | push main (20), pull_request (10) |
| `kiorly-ui-components` | `ci.yml` | `ci` | push main (7 total), pull_request (10) |

*Workflow mapping notes:* `kiorly-workspace` has no workflow named CI; `architecture.yml` is its push/PR validation workflow. `kiorly-radiology` and `kiorly-dental` also run `checkout-integrity` and `kiorly-pay-compat` on PR/push (each sub-2m in the sampled runs) — excluded from the primary table; Appendix A quantifies all-workflow slices. `kiorly-clinic` also has `PR synth and build`, `Launch gates`, `security-scan`, deploy and infra workflows on main/PR — see Appendix A. `kiorly-ui-components` also has `visual` on PR — see Appendix A.

**Sampling commands (executed 2026-12-22 23:03–23:10 UTC, gh 2.63.2, account `mshall`):**

```bash
# main / PR sample (primary CI workflow)
gh run list --repo mshall/<repo> --workflow <primary.yml> --branch main --limit 20 \
  --json databaseId,name,workflowName,event,headBranch,status,conclusion,attempt,createdAt,startedAt,updatedAt,headSha,number,displayTitle

gh run list --repo mshall/<repo> --workflow <primary.yml> --event pull_request --limit 10 \
  --json databaseId,name,workflowName,event,headBranch,status,conclusion,attempt,createdAt,startedAt,updatedAt,headSha,number,displayTitle

# job-level durations (461 distinct run ids inspected in total, incl. Appendix A slices)
gh run view <run-id> --repo mshall/<repo> \
  --json databaseId,name,workflowName,event,headBranch,status,conclusion,attempt,createdAt,startedAt,updatedAt,jobs

# rerun attempt split for 51068325038
gh api "repos/mshall/kiorly-marketplace/actions/runs/51068325038/attempts/1/jobs?per_page=100"
gh api "repos/mshall/kiorly-marketplace/actions/runs/51068325038/attempts/2/jobs?per_page=100"

# all-workflow slices used only in Appendix A
gh run list --repo mshall/<repo> --branch main --limit 20 --json ...
gh run list --repo mshall/<repo> --event pull_request --limit 10 --json ...
```

**Definitions (applied uniformly; raw values are in the evidence JSON):**

- **Run wall time** = `updatedAt − startedAt` in seconds, the recorded (latest) attempt. `createdAt` is when the run was triggered; GitHub resets `startedAt`/`updatedAt` when a run is retried (reruns are called out in §4–§5).
- **Duration population:** completed runs with a duration; `skipped` runs and `in_progress` runs are excluded from duration stats. Cancelled runs are included in the main table because they completed, and non-cancelled values are listed in a footnote to Table 1.
- **Median / p90:** computed on sorted seconds with linear interpolation between order statistics (R-7 / numpy default). p90 with n=20 interpolates the 18th–19th sorted values; with n=10 the 9th–10th. Small-n p90 is not a stable tail estimate (notably `kiorly-ui-components` main n=7, clinic PR n=9, and sparse runs).
- **Failure rate** = runs with `conclusion=failure` ÷ all completed sampled runs (success, failure and cancelled in the denominator; counts are shown so any other denominator can be recomputed). `cancelled` is not counted as failure.
- **Rerun rate** = runs with `attempt > 1` ÷ sampled runs. `attempt` is the current attempt number reported by `gh run list`; a rerun replaces the earlier attempt's result on the run record.
- **Job duration** = `completedAt − startedAt` of a job. Job tables use only `attempt=1` runs that completed with `success` or `failure` (and jobs with conclusion `success`/`failure`/`timed_out`). Cancelled, in-progress and rerun runs are excluded from job aggregates and listed separately, because `gh run view <id> --json jobs` on a retried run mixes jobs re-executed in the latest attempt with jobs retained from earlier attempts (demonstrated in §5).
- **Critical-path job:** with no cross-job dependency timestamps exposed by `gh run view`, we define the per-run *dominant job* as the **longest-duration job** in that run, and report the **mode** across first-attempt success/failure runs plus that job's median duration and median share of run wall time. `ci-required` and `changes` are short aggregator/wrapper jobs (they finish last by construction) and are never the longest job; workflow `needs:` edges were checked for the primary workflows to explain why the dominant jobs are the bottleneck.

## 2. Primary CI results — last 20 main runs and last 10 PR runs

| Repo | Primary CI workflow | Main measured/sampled | Main median | Main p90 | PR measured/sampled | PR median | PR p90 |
|---|---|---:|---:|---:|---:|---:|---:|
| `mshall/kiorly-marketplace` | ci.yml (`ci`) | 20/20 | 33.3m | 60.8m | 10/10 | 20.1m | 24.4m |
| `mshall/kiorly-provider-services` | ci.yml (`ci`) | 20/20 | 19.8m | 22.4m | 10/10 | 18.0m | 21.6m |
| `mshall/kiorly-clinic` | ci-test.yml (`CI test`, PR-only) | 0/0 | — | — | 9/10 | 22.9m | 27.2m |
| `mshall/kiorly-account` | ci.yml (`ci`) | 20/20 | 9.0m | 18.2m | 10/10 | 9.6m | 10.0m |
| `mshall/kiorly-pharmacy` | ci.yml (`CI`) | 20/20 | 10.1m | 14.8m | 10/10 | 9.4m | 12.4m |
| `mshall/kiorly-lab` | ci.yml (`CI`) | 20/20 | 10.2m | 12.2m | 10/10 | 7.7m | 11.4m |
| `mshall/kiorly-radiology` | ci.yml (`ci`) | 20/20 | 7.8m | 11.3m | 10/10 | 7.8m | 9.9m |
| `mshall/kiorly-dental` | ci.yml (`ci`) | 20/20 | 5.8m | 6.8m | 10/10 | 5.3m | 5.9m |
| `mshall/kiorly-workspace` | architecture.yml (`architecture`) | 20/20 | 1.4m | 1.6m | 10/10 | 1.3m | 1.6m |
| `mshall/kiorly-backend-components` | ci.yml (`ci`) | 20/20 | 2.7m | 3.2m | 10/10 | 2.7m | 3.5m |
| `mshall/kiorly-ui-components` | ci.yml (`ci`) | 7/7 | 1.6m | 10.5m | 10/10 | 1.3m | 6.2m |

**Table 1 notes**

- `kiorly-clinic`: `CI test` is defined `on: pull_request` only, so main = **0 runs** (not a missing-data failure). PR measured 9/10: run **51192013714** was `in_progress` at snapshot (excluded); cancelled 1-second run **51060413099** is included in 22.9m / 27.2m; excluding cancelled gives **23.8m / 27.3m** (n=8).
- `kiorly-ui-components`: only **7** `ci.yml` main runs exist in fetched history (all 7 measured). Main p90 10.5m reflects the slowest run 17.7m (**50666974618**); the other six main runs are 0.6–5.7m; the 7-run median is 1.6m.
- `kiorly-workspace`: main sample = 19 push + 1 schedule run (**51016065101**, 1.4m).
- Non-cancelled medians (excluding cancelled runs) differ materially only for: marketplace main **36.1m** (p90 61.0m, n=19), marketplace PR **19.9m** (24.9m, n=9), clinic PR **23.8m** (27.3m, n=8), account PR **9.7m** (10.1m, n=8), lab PR **8.1m** (11.6m, n=9), ui-components PR **1.2m** (6.2m, n=9), lab main **10.2m** (12.4m, n=19), account main **9.0m** (18.2m, n=19), workspace main **1.4m** (1.6m, n=19). Provider-services main moves 19.8m → 20.1m (22.4m p90 unchanged).
- The separate `--branch main --limit 20` all-workflow slice gives very different numbers (e.g. marketplace main 20/20 skipped deploy runs; clinic main median 27.9m from deploys). Those are in **Appendix A** and are not a CI baseline.

## 3. Critical-path job and slowest 3 jobs

| Repo | Critical-path job (mode; dominant duration; share of run) | Slowest 3 jobs — main (median; n) | Slowest 3 jobs — PR (median; n) |
|---|---|---|---|
| `kiorly-marketplace` | main: `api-integration (2)` ×6; `api-integration (3)` ×6; `api-integration (4)` ×4; `api-integration (1)` ×2; dominant 27.3m; 88%<br>PR: `api-integration (4)` ×3; `api-integration (2)` ×2; `api-integration (3)` ×1; `two-service shard 2/6` ×1; `api-integration (1)` ×1; dominant 17.3m; 83% | `api-integration (4)` 24.7m (n=18); `api-integration (3)` 24.6m (n=18); `api-integration (2)` 23.8m (n=18) | `api-integration (4)` 14.8m (n=7); `api-integration (1)` 14.3m (n=7); `api-integration (2)` 13.8m (n=7) |
| `kiorly-provider-services` | main: `integration` ×19; dominant 18.5m; 95%<br>PR: `integration` ×10; dominant 17.2m; 95% | `integration` 18.5m (n=19); `widget-e2e` 3.6m (n=19); `build-and-boot-smoke` 3.0m (n=19) | `integration` 17.2m (n=10); `widget-e2e` 3.9m (n=10); `build-and-boot-smoke` 3.0m (n=10) |
| `kiorly-clinic` | main: — (no main CI runs)<br>PR: `CI test / CI test` ×8; dominant 23.1m; 98% | — | `CI test / CI test` 23.1m (n=8); `changes` 0.3m (n=8) |
| `kiorly-account` | main: `browser` ×19; dominant 8.5m; 95%<br>PR: `browser` ×7; dominant 8.5m; 90% | `browser` 8.5m (n=19); `test` 2.6m (n=19); `seo` 2.2m (n=19) | `browser` 8.5m (n=7); `test` 2.3m (n=7); `seo` 2.1m (n=7) |
| `kiorly-pharmacy` | main: `typecheck + tests` ×19; `web production bundle (no dev-only feature, no localhost)` ×1; dominant 9.3m; 90%<br>PR: `typecheck + tests` ×9; `web Playwright (sign-in, edge, Kiorly tab)` ×1; dominant 8.2m; 91% | `typecheck + tests` 9.3m (n=20); `web Playwright (sign-in, edge, Kiorly tab)` 3.9m (n=20); `web production bundle (no dev-only feature, no localhost)` 0.4m (n=20) | `typecheck + tests` 8.2m (n=10); `web Playwright (sign-in, edge, Kiorly tab)` 3.5m (n=10); `web production bundle (no dev-only feature, no localhost)` 0.4m (n=10) |
| `kiorly-lab` | main: `typecheck + tests` ×17; `web Playwright (sign-in, edge, Kiorly tab)` ×1; dominant 9.5m; 95%<br>PR: `typecheck + tests` ×6; `web Playwright (sign-in, edge, Kiorly tab)` ×1; dominant 7.2m; 89% | `typecheck + tests` 9.5m (n=18); `web Playwright (sign-in, edge, Kiorly tab)` 6.1m (n=18); `web production bundle (no dev-only feature, no localhost)` 0.4m (n=18) | `typecheck + tests` 7.2m (n=7); `web Playwright (sign-in, edge, Kiorly tab)` 6.4m (n=7); `web production bundle (no dev-only feature, no localhost)` 0.4m (n=7) |
| `kiorly-radiology` | main: `test` ×20; dominant 7.6m; 98%<br>PR: `test` ×10; dominant 7.5m; 97% | `test` 7.6m (n=20) | `test` 7.5m (n=10) |
| `kiorly-dental` | main: `test` ×20; dominant 5.6m; 98%<br>PR: `test` ×10; dominant 5.1m; 98% | `test` 5.6m (n=20) | `test` 5.1m (n=10) |
| `kiorly-workspace` | main: `fitness` ×19; dominant 1.1m; 89%<br>PR: `fitness` ×10; dominant 1.2m; 90% | `fitness` 1.1m (n=19); `brand` 0.5m (n=19) | `fitness` 1.2m (n=10); `brand` 0.4m (n=10) |
| `kiorly-backend-components` | main: `unit` ×11; `pack-and-boot-proof` ×9; dominant 1.8m; 68%<br>PR: `pack-and-boot-proof` ×6; `unit` ×4; dominant 1.8m; 66% | `unit` 1.7m (n=20); `pack-and-boot-proof` 1.6m (n=20); `typecheck` 1.1m (n=20) | `pack-and-boot-proof` 1.7m (n=10); `unit` 1.7m (n=10); `typecheck` 1.1m (n=10) |
| `kiorly-ui-components` | main: `consumer smoke (packed tarball, ESM + CJS + SSR)` ×3; `unit` ×2; `typecheck` ×1; `public API surface` ×1; dominant 0.3m; 20%<br>PR: `consumer smoke (packed tarball, ESM + CJS + SSR)` ×4; `public API surface` ×3; `tokens are generated from source` ×2; dominant 0.3m; 30% | `consumer smoke (packed tarball, ESM + CJS + SSR)` 0.2m (n=7); `unit` 0.2m (n=7); `typecheck` 0.2m (n=7) | `consumer smoke (packed tarball, ESM + CJS + SSR)` 0.3m (n=9); `public API surface` 0.2m (n=9); `unit` 0.2m (n=9) |

**Reading the critical path**

- **`kiorly-marketplace`** — main: four `api-integration` shards start after `gate`, `changes` and `static` (`lint + typecheck (api)`); in run 51117148588 `static` finished 17:04:31 and all four shards started 17:04:37–17:04:38. Longest-shard counts over 18 first-attempt main runs: shard 2 ×6, shard 3 ×6, shard 4 ×4, shard 1 ×2; dominant median **27.3m = 88%** of wall. PR: shard 4 ×3, shard 2 ×2, shard 3 ×1, shard 1 ×1, `two-service shard 2/6` ×1 over 8 runs; dominant median **17.3m = 83%**. The `two-service` aggregate job is not in `ci-required.needs` in the PR-branch `ci.yml` (comment: not required until green twice on main); the `origin/main` copy fetched in the snapshot has no two-service jobs. `api-integration` remains the main-branch critical path.
- **`kiorly-provider-services`** — `integration` is the longest job in **19/19** main and **10/10** PR runs; all other jobs are ≤3.9m median (`widget-e2e` 3.6–3.9m, `build-and-boot-smoke` 3.0m). `no-copies` is the failure hotspot but is short and does not set wall time.
- **`kiorly-clinic`** — one substantive job, `CI test / CI test` (reusable workflow call): **23.1m** median (n=8), **98%** of wall; `changes` (0.3m) gates it. Only two successful runs were step-profiled (`51171831664`, `51148305491`, MEASURED n=2): inside the job, `Integration tests (api)` = **15.5m / 14.4m**; typecheck 2.0/1.8m; unit 2.2/2.0m; money-path coverage 2.1/1.9m; build API+web 1.9/1.8m; Playwright golden flow 0.5m. Step-level figures are indicative (n=2), not a distribution.
- **`kiorly-account`** — `browser` **8.5m** median, 95% of wall (n=19 main) and 90% (n=7 PR); next jobs `test` 2.3–2.6m, `seo` 2.1–2.2m, `security-edge` 0.6m.
- **`kiorly-pharmacy`** — `typecheck + tests` 9.3m main / 8.2m PR (~90% of wall); `web Playwright (sign-in, edge, Kiorly tab)` 3.9m / 3.5m; bundle 0.4m.
- **`kiorly-lab`** — `typecheck + tests` 9.5m main / 7.2m PR; `web Playwright` 6.1m / 6.4m is co-critical (Playwright was the longest job in 1 of 18 main runs and 1 of 7 PR runs).
- **`kiorly-radiology`** — single `test` job: 7.6m main (n=20) / 7.5m PR (n=10), 97–98% of wall. **`kiorly-dental`** — single `test` job: 5.6m / 5.1m, 98%.
- **`kiorly-workspace`** — `fitness` 1.1m main / 1.2m PR (89–90%); `brand` 0.4–0.5m runs in parallel.
- **`kiorly-backend-components`** — `unit` (1.7m) and `pack-and-boot-proof` (1.6–1.7m) are effectively tied (longest job: `unit` 11 vs `pack-and-boot-proof` 9 on main; `pack-and-boot-proof` 6 vs `unit` 4 on PR); `typecheck` 1.1m. Dominant share only 66–68%, so wall time is fan-out + `ci-required` aggregation rather than one outlier job.
- **`kiorly-ui-components`** — eight parallel jobs each ~0.1–0.3m (median); dominant share 20% main / 30% PR. No single long job; median wall 1.3–1.6m is scheduling/fan-in overhead; p90 tails (6.2m PR, 10.5m main n=7) are not caused by a long critical job.
- Job sample counts differ from run counts because reruns/cancelled/in-progress runs are excluded (per §1): marketplace main n=18, PR n=8; provider main n=19, PR n=10; clinic PR n=8; account main n=19, PR n=7; lab main n=18, PR n=7; workspace main n=19; ui PR n=9; others n=run count.

## 4. Reliability — failure and rerun rates

| Repo | Main S/F/C | Main failure | PR S/F/C/I | PR failure | Rerun main | Rerun PR |
|---|---|---:|---|---:|---:|---:|
| `kiorly-marketplace` | 13/6/1 | 6/20 (30%) | 2/7/1/0 | 7/10 (70%) | 1/20 | 1/10 |
| `kiorly-provider-services` | 0/19/1 | 19/20 (95%) | 0/10/0/0 | 10/10 (100%) | 0/20 | 0/10 |
| `kiorly-clinic` | 0/0/0 | 0/0 (—) | 8/0/1/1 | 0/10 (0%) | 0/0 | 0/10 |
| `kiorly-account` | 17/2/1 | 2/20 (10%) | 8/0/2/0 | 0/10 (0%) | 0/20 | 1/10 |
| `kiorly-pharmacy` | 18/2/0 | 2/20 (10%) | 9/1/0/0 | 1/10 (10%) | 0/20 | 0/10 |
| `kiorly-lab` | 16/3/1 | 3/20 (15%) | 7/2/1/0 | 2/10 (20%) | 1/20 | 2/10 |
| `kiorly-radiology` | 20/0/0 | 0/20 (0%) | 9/1/0/0 | 1/10 (10%) | 0/20 | 0/10 |
| `kiorly-dental` | 19/1/0 | 1/20 (5%) | 10/0/0/0 | 0/10 (0%) | 0/20 | 0/10 |
| `kiorly-workspace` | 19/0/1 | 0/20 (0%) | 10/0/0/0 | 0/10 (0%) | 0/20 | 0/10 |
| `kiorly-backend-components` | 20/0/0 | 0/20 (0%) | 10/0/0/0 | 0/10 (0%) | 0/20 | 0/10 |
| `kiorly-ui-components` | 7/0/0 | 0/7 (0%) | 8/1/1/0 | 1/10 (10%) | 0/7 | 0/10 |

*S/F/C = success/failure/cancelled; I = in_progress at snapshot (clinic PR 51192013714). Fractions are counts over the sampled runs.*

**Reruns (6 of 297 sampled CI runs = 2.0%; main 2/187, PR 4/110):**

| Repo | Side | Run ID | Attempt | Current conclusion |
|---|---|---|---:|---|
| `kiorly-marketplace` | main | 50650747386 | 2 | success |
| `kiorly-marketplace` | PR | 51068325038 | 2 | success (attempt 1 failed on `api-integration (4)`; see §5) |
| `kiorly-account` | PR | 50707983005 | 2 | success |
| `kiorly-lab` | main | 50037505783 | 2 | success |
| `kiorly-lab` | PR | 50694280009 | 4 | success |
| `kiorly-lab` | PR | 50669401755 | 3 | **failure** |

**Where first-attempt failed runs failed** (failed jobs per run; `gh run view` on attempt-1 failed runs, aggregator `ci-required` counted but listed last):

- `kiorly-marketplace` main (6 failed runs: 50724913219, 50700334729, 50691680805, 50687575777, 50660294669, 50659590751): `api-integration (2)` ×4, `api-integration (4)` ×1, `secrets` ×2, `ci-required` ×6.
- `kiorly-marketplace` PR (7 failed runs: 51059989062, 51052529560, 51040923106, 51029209210, 51028740953, 51017080097, 51004723815): `two-service` aggregate ×7, `two-service shard 2/6` ×6, shard 4 ×5, shard 1 ×3, shard 5 ×3, shard 3 ×2, shard 6 ×2; `api-integration (3)` ×2, `api` ×1, `lint + typecheck (api)` ×1, `ci-required` ×3. Because `two-service` is not in `ci-required.needs`, a PR can be red on `two-service` while the required aggregate is unaffected.
- `kiorly-provider-services` main (19 failed runs; IDs in evidence JSON): `no-copies` ×19, `typecheck` ×1, `ci-required` ×19. PR (10 failed): `no-copies` ×10, `integration` ×2, `ci-required` ×10.
- `kiorly-account` main (2 failed: 50674489542, 50191203589): `test` ×1, `browser` ×1, `ci-required` ×1. PR: none failed (2 cancelled).
- `kiorly-pharmacy` main (2 failed: 49898156900, 49664111753): `typecheck + tests` ×2, `web Playwright` ×1. PR (1 failed: 50699847129): `typecheck + tests` ×1, `ci-required` ×1.
- `kiorly-lab` main (3 failed: 49788903377, 49781221220, 49664120384): `typecheck + tests` ×2, `web Playwright` ×1. PR first-attempt failure (50710790978): `typecheck + tests` ×1, `ci-required` ×1; the other PR failure is rerun run 50669401755 (attempt 3, current failure).
- `kiorly-radiology` PR: 50682548741 (`test` ×1). `kiorly-dental` main: 49597592939 (`test` ×1). `kiorly-ui-components` PR: 50675199395 (`naming gate ...` ×1, `ci-required` ×1). `kiorly-clinic`, `kiorly-workspace`, `kiorly-backend-components`: 0 failures in the sampled CI runs.

## 5. Marketplace `two-service` timings — runs 51117148588 and 51068325038

Both runs are on branch `agent/psvc-stage4-delete` (run 51117148588 = `ci` PR run, attempt 1; run 51068325038 = `ci` PR run, attempt 2 after a retry). The `two-service` jobs exist in the `ci.yml` at each PR head (51117148588 head `7f073ed290b7bba53a0144def6bdf8c52db8dd9b`; 51068325038 head `b409e0c2ce3bba556fa80a5e17a062d8e1af5a99`). The `ci.yml` on `origin/main` fetched in this snapshot did not contain them, and in the PR-branch workflow `ci-required.needs` does not include `two-service` (comment: not required until green twice on main). Timings below are UTC on 2026-12-22.

| Job | 51117148588 att. 1 (success) UTC | Duration | Jest step | 51068325038 att. 1 (failed) UTC | Duration | Jest step |
|---|---|---:|---:|---|---:|---:|
| `two-service-prepare` (cache miss; build provider 2m48s) | 17:01:40→17:04:53 | **3m13s** (193s) | — | 13:23:13→13:23:22 (cache hit; build steps skipped) | **0m09s** (9s) | — |
| `two-service shard 1/6` | 17:04:58→17:14:46 | **9m48s** (588s) | 8m33s | 13:23:30→13:33:05 | **9m35s** (575s) | 8m01s |
| `two-service shard 2/6` | 17:04:58→17:13:33 | **8m35s** (515s) | 7m18s | 13:23:29→13:38:18 | **14m49s** (889s) | 13m19s |
| `two-service shard 3/6` | 17:05:00→17:14:04 | **9m04s** (544s) | 7m39s | 13:23:28→13:30:09 | **6m41s** (401s) | 5m28s |
| `two-service shard 4/6` | 17:04:59→17:18:08 | **13m09s** (789s) | 11m50s | 13:23:28→13:33:24 | **9m56s** (596s) | 8m41s |
| `two-service shard 5/6` | 17:05:16→17:12:49 | **7m33s** (453s) | 6m07s | 13:23:29→13:35:24 | **11m55s** (715s) | 10m26s |
| `two-service shard 6/6` | 17:04:59→17:18:40 | **13m41s** (821s) | 12m17s | 13:23:30→13:31:55 | **8m25s** (505s) | 7m00s |
| `two-service` (aggregate) | 17:18:48→17:18:54 | **0m06s** (6s) | — | 13:38:24→13:38:29 | **0m05s** (5s) | — |

Notes:
- **51117148588 — attempt 1, success, wall 18m23s (17:01:21 → 17:19:44).** `two-service-prepare` was a cache miss: job 3m13s (193s), of which step `build the provider service` = **2m48s** (168s) and `save the built provider...` = 6s. Shards started 17:04:58–17:05:16; the Jest `provider-flow suites against the real provider` step accounts for all but 75–86s of each shard job (the rest is container bring-up, setup, DB/provider start and teardown). `two-service` aggregate (6s) ended 17:18:54. In parallel, `api-integration` shards 1–4 ran from 17:04:37–17:04:38 starts → ends 17:16:47 / 17:19:29 / 17:15:38 / 17:17:46; `ci-required` 17:19:36→17:19:41; run updated 17:19:44. **Run critical path = `api-integration (2)` (14m52s); the two-service chain finished 35s before it.**
- **51068325038 — attempt 1, failure, 24m05s (13:22:32 → 13:46:37); attempt 2, success, wall 12m26s (15:52:42 → 16:05:08).** The `two-service` timings are from **attempt 1**, which ran the shards:
  - `two-service-prepare`: 13:23:13→13:23:22 = **9s** (built-provider cache hit; checkout/setup/npm-cache/build/save steps `skipped`).
  - Shards started 13:23:28–13:23:30 and ended 13:33:05 / 13:38:18 / 13:30:09 / 13:33:24 / 13:35:24 / 13:31:55 for shards 1–6 (longest **shard 2/6 = 14m49s**). `two-service` aggregate 13:38:24→13:38:29 (5s).
  - Attempt 1 critical path was **`api-integration (4)` 21m42s (13:24:44→13:46:26), which failed**; `ci-required` 13:46:32→13:46:36 failed; run updated 13:46:37. The two-service chain finished ~7m57s before that failed shard.
  - Attempt 2 started **15:52:42** (2h06m05s after attempt 1 ended) and re-ran only **`api-integration (4)` 15:52:54→16:04:54 = 12m00s (success)** and **`ci-required` 16:05:01→16:05:07 = 6s (success)**; run updated 16:05:08. From createdAt 13:22:32 to final success 16:05:08 = **2h42m36s**; the run list's current-attempt wall is 12m26s.
- **`gh run view` on a retried run mixes attempts.** `gh run view 51068325038 --json jobs` returns 24 jobs: attempt-1 jobs for everything not re-run (including all two-service jobs) plus the attempt-2 `api-integration (4)` (job 157797819674, 15:52:54→16:04:54) and `ci-required` (job 157807531581, 16:05:01→16:05:07). Per-attempt truth comes from `gh api .../attempts/1/jobs` and `.../attempts/2/jobs`. This is why §3 excludes reruns from job aggregates.

## 6. Read-only observations for the speed-up queue (no workflow/check/threshold changed)

- **Do not serialize new required work behind the long jobs.** The measured critical paths are marketplace `api-integration` shards, provider-services `integration`, account `browser`, pharmacy/lab `typecheck + tests`, clinic's single `CI test / CI test`, radiology/dental `test`. Any new required check ordered after them adds directly to median and p90.
- **`provider-services`: firing `no-copies` red does not explain the long wall.** 19/20 main and 10/10 PR runs failed, almost all at `no-copies`, yet runs still took ~20m median because `integration` (95% of wall) runs in parallel to completion. Shortening `integration` is the wall-time lever; fixing `no-copies` is a reliability lever.
- **`marketplace`: keep `two-service` parallel while it is additive.** On PR it runs alongside `api-integration`; in run 51117148588 its longest shard ended 35s before the critical `api-integration (2)`, so its overlap margin is thin. On main runs (where the current origin/main `ci.yml` fetch has no two-service jobs) the four `api-integration` shards are 83–88% of wall; shard balance and duration are the lever. Rebalancing shards or moving work into `two-service` must be re-measured on both main and PR.
- **`clinic`:** CI is PR-only. The 25–27m PR critical job is one reusable job whose integration-test step alone was 14.4–15.5m in the two profiled runs. Splitting/parallelizing inside that job would be the lever, subject to the founder's no-new-bottleneck rule and existing required checks/thresholds (unchanged here).
- **Small repos have little headroom left:** `workspace` (fitness 1.1–1.2m), `backend-components` (unit ≈ pack-and-boot-proof ≈ 1.7m), `ui-components` (no job >0.3m median; fan-in dominates). Adding any sequential gate longer than ~1–2m would become the new critical path there.
- **Baseline guardrails for future comparisons:** use identical sampling commands and definitions; compare median and p90 separately (marketplace main p90 60.8m vs median 33.3m shows tail risk from shard variance); track failure and rerun rates so speed does not come from more cancellations or skipped work. Current failure rates are inflated by fast guard jobs, so report wall time and failure rate side by side.

## Appendix A — All-workflow slices (`--branch main --limit 20`, `--event pull_request --limit 10`)

These are the literal "last 20 runs touching `main` branch / last 10 pull_request runs across all workflows" slices, for completeness. They are **not** comparable CI speed numbers because they mix deploy, infra, security and skipped `workflow_run` deploy runs.

| Repo | Main n | Main non-skipped | Main skipped | Main median | Main p90 | PR n | PR measured | PR median | PR p90 | PR in-progress/skipped |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `kiorly-marketplace` | 20 | 0 | 20 | — | — | 10 | 10 | 20.1m | 24.4m | 0/0 |
| `kiorly-provider-services` | 20 | 20 | 0 | 19.5m | 33.5m | 10 | 10 | 18.0m | 21.6m | 0/0 |
| `kiorly-clinic` | 20 | 20 | 0 | 27.9m | 44.9m | 10 | 9 | 21.2m | 27.2m | 1/0 |
| `kiorly-account` | 20 | 6 | 14 | 6.2m | 13.8m | 10 | 10 | 6.1m | 9.9m | 0/0 |
| `kiorly-pharmacy` | 20 | 15 | 5 | 6.0m | 13.2m | 10 | 10 | 9.2m | 11.5m | 0/0 |
| `kiorly-lab` | 20 | 9 | 11 | 4.9m | 10.4m | 10 | 10 | 7.0m | 8.6m | 0/0 |
| `kiorly-radiology` | 20 | 16 | 4 | 1.4m | 6.6m | 10 | 10 | 1.0m | 7.8m | 0/0 |
| `kiorly-dental` | 20 | 15 | 5 | 1.6m | 5.4m | 10 | 10 | 1.0m | 5.2m | 0/0 |
| `kiorly-workspace` | 20 | 15 | 5 | 1.4m | 1.6m | 10 | 10 | 1.3m | 1.6m | 0/0 |
| `kiorly-backend-components` | 20 | 20 | 0 | 2.7m | 3.2m | 10 | 10 | 2.7m | 3.5m | 0/0 |
| `kiorly-ui-components` | 8 | 8 | 0 | 1.2m | 9.3m | 10 | 10 | 0.6m | 1.3m | 0/0 |

Examples of the distortion: `kiorly-marketplace` main 20/20 = `Deploy to kx-test` runs concluded `skipped` (no duration); `kiorly-clinic` main 20 = 16 `Deploy to AWS` workflow_dispatch + 3 `Deploy Demo test environment` + 1 `security-scan` (median 27.9m, p90 44.9m); `kiorly-account` main 14/20 skipped deploy runs; `kiorly-lab` main 11/20 skipped; `kiorly-radiology`/`kiorly-dental` PR slices include fast `kiorly-pay-compat` (~0.4m) and `checkout-integrity` (~1m) runs; `kiorly-ui-components` PR slice includes `visual` (~0.3–0.7m). Counts above count every run in the slice; non-skipped = measured duration population.

## Appendix B — Provenance: sampled run ID ranges (primary CI workflows)

| Repo | Main run IDs (oldest → newest) | Main created range (UTC) | PR run IDs (oldest → newest) | PR created range (UTC) |
|---|---|---|---|---|
| `kiorly-marketplace` | 50650747386 → 50888129073 | 2026-12-20 16:31 → 2026-12-21 20:08 | 51001369476 → 51117148588 | 2026-12-22 07:33 → 2026-12-22 17:01 |
| `kiorly-provider-services` | 50918025444 → 51189030546 | 2026-12-21 22:47 → 2026-12-22 22:41 | 51046456292 → 51183773071 | 2026-12-22 11:31 → 2026-12-22 22:14 |
| `kiorly-clinic` | — | — | 50922463111 → 51192013714 | 2026-12-21 23:12 → 2026-12-22 22:57 |
| `kiorly-account` | 49670886410 → 50712596925 | 2026-12-15 23:09 → 2026-12-21 02:12 | 50694155211 → 50707983005 | 2026-12-20 23:21 → 2026-12-21 01:30 |
| `kiorly-pharmacy` | 49466740068 → 50708740674 | 2026-12-15 04:54 → 2026-12-21 01:37 | 50664748729 → 50707761721 | 2026-12-20 18:42 → 2026-12-21 01:28 |
| `kiorly-lab` | 49466532734 → 50715947192 | 2026-12-15 04:53 → 2026-12-21 02:40 | 50669401755 → 50714906107 | 2026-12-20 19:25 → 2026-12-21 02:31 |
| `kiorly-radiology` | 49788288093 → 50706098634 | 2026-12-16 11:41 → 2026-12-21 01:14 | 50652110776 → 50705113211 | 2026-12-20 16:44 → 2026-12-21 01:05 |
| `kiorly-dental` | 49426139303 → 50693782140 | 2026-12-15 00:07 → 2026-12-20 23:18 | 50628925729 → 50692271995 | 2026-12-20 13:05 → 2026-12-20 23:03 |
| `kiorly-workspace` | 50841174363 → 51183496759 | 2026-12-21 16:03 → 2026-12-22 22:13 | 51049897638 → 51183470825 | 2026-12-22 11:49 → 2026-12-22 22:12 |
| `kiorly-backend-components` | 50952578133 → 51078781579 | 2026-12-22 02:17 → 2026-12-22 14:12 | 51015353923 → 51078083577 | 2026-12-22 08:52 → 2026-12-22 14:08 |
| `kiorly-ui-components` | 50666974618 → 50702095589 | 2026-12-20 19:03 → 2026-12-21 00:37 | 50668580291 → 50675321332 | 2026-12-20 19:18 → 2026-12-20 20:22 |

- All created/updated timestamps in the evidence JSON are UTC (`Z`). Range columns are the oldest → newest sampled run IDs and createdAt timestamps.
- Event mix: all main samples are `push` events except `kiorly-workspace` (19 push + 1 schedule) and `kiorly-clinic` (none); all PR samples are `pull_request` events.
- In-progress at snapshot: `mshall/kiorly-clinic` run **51192013714** (PR, CI test, sampled in the top 10; excluded from duration/job stats).
- Machine-readable per-run and per-job evidence (timings, conclusions, attempt, dominant jobs, slowest-job distributions, two-service job/step timings): `_docs/ci-speed/CI_BASELINE_2026-12-22.evidence.json`. Raw `gh` JSON was captured in `/tmp/ci-baseline` during the snapshot (not committed because of size); every cited run ID is a GitHub Actions run URL `https://github.com/mshall/<repo>/actions/runs/<id>`.
- Read-only baseline: this commit adds documentation/evidence only. No workflow, required check, branch protection, threshold, environment or deploy configuration was modified.

---

*Snapshot date label: 2026-12-22 (UTC); local Gulf time at sampling: 2026-12-23 03:03–03:10 GST. Prepared on branch `deepseek/ci-baseline` in worktree `kiorly-clinic/deepseek-ci-baseline`.*
