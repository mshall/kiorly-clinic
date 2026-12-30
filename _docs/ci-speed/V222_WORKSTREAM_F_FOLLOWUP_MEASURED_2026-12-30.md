# V22.2 workstream F follow-up (Q-206): is build-once / same-artifact in place, and what do the real `CI test` runs show now

**Date:** 30 Dec 2026 (capture about 11:35Z). **Author:** claude-kiorly-master. **Mode:** docs only; read-only GitHub REST API (`gh api`). No workflow, script, gate, flag or deploy changed. Builds on `V222_WORKSTREAM_F_BUILD_ONCE_ARTIFACT_2026-12-27.md` (DeepSeek, "F audit") and the daily review log `CI_SPEED_LOG.md` (review 8); this note does not repeat their measurements of other repos.
**Labels:** MEASURED (API job/step data, n and window stated), CODE-READ, ESTIMATE, UNKNOWN.

## 0. Answer first

| Question | Answer |
|---|---|
| Was any build-once-test-many / same-artifact change implemented after the F audit (27 Dec)? | **No (CODE-READ).** `git log origin/main` for `ci-test-reusable.yml` and `deploy-aws.yml` shows last edits 25-26 Dec (`f1f393806`, `939dc0d2f`, `227c8cabd`); both predate the F audit. The audit's F-A/F-B/F-C are still PLANNED, NOT BUILT. |
| So is there a before/after? | **No "after" exists.** This note is the refreshed BEFORE on current main. The F audit's own numbers are the earlier baseline; they are compared below. UNKNOWN: any deploy-side gain (no `Deploy to AWS` run since 24 Dec; last 5 runs: 3 failure, 2 no-op success, newest 51550813849). |
| Does the in-CI build-once idea have anything to save? | **Very little wall time.** The only app build in `CI test` is `Build API and web for E2E`, in one job (`e2e`): P50 1.74 min, P95 2.08 (n=60). It runs once per run, not once per shard, and `e2e` is never the critical path. Build-once-test-many has nothing to share between Clinic test jobs. |
| Is a safe zero-risk speed-up proven? | **No.** Section 5 lists what the data supports and why none is zero-risk and material. No implementation proposed; one low-value, low-risk ESTIMATE only. |

## 1. Method

- Source: last 100 completed `ci-test.yml` runs (`gh api repos/mshall/kiorly-clinic/actions/workflows/ci-test.yml/runs?status=completed&per_page=100`), the newest 60 with `conclusion=success`, window `2026-12-30T~00:00Z .. 11:30Z` area back to the most recent 60 successes (newest 52739645774, oldest 52607213388). Per run `actions/runs/{id}/jobs`; durations = `completed_at - started_at`, 0.01 min. Run wall = `run_started_at -> updated_at`. Queue time excluded from job durations.
- All 60 runs executed the full suite (static, 4 integration shards, money, e2e); none was docs-only. Clinic has no push-to-main `CI test` runs, so "main" is not measurable here (UNKNOWN); PR runs only.
- Percentiles use linear interpolation over n=60 (P95 is therefore near the 3rd worst run).
- Run ids: `52739645774, 52739258888, 52738689064, 52738506581, 52737797917, 52737344459, 52735727590, 52735227984, 52732486483, 52732436695, 52732203171, 52732113512, 52731878508, 52731235600, 52728313965, 52726980443, 52725805719, 52725273929, 52724335378, 52723599461, 52723099080, 52722935120, 52722656258, 52721475425, 52721375166, 52718992946, 52717260804, 52705782229, 52704256528, 52697754215, 52695399605, 52692979059, 52691443424, 52687762642, 52687628093, 52685375885, 52684870709, 52684372649, 52682452383, 52682415594, 52681016871, 52680600092, 52680391546, 52677883268, 52677073064, 52673794453, 52672509577, 52671487731, 52671359959, 52669805921, 52668726143, 52665685448, 52664869833, 52650066638, 52637256768, 52635947935, 52632731949, 52618854329, 52609773599, 52607213388`.

## 2. Per-job durations (MEASURED, n=60 successful full-suite runs)

| Job | P50 min | P95 min | Critical-path (slowest suite job) in n runs |
|---|---|---|---|
| `changes` | 0.58 | 0.72 | - |
| `CI test (static)` | 6.90 | 8.00 | 25 |
| `CI test (integration 1/4)` | 7.09 | 8.35 | 29 |
| `CI test (integration 2/4)` | 5.49 | 6.35 | 0 |
| `CI test (integration 3/4)` | 5.78 | 7.07 | 5 |
| `CI test (integration 4/4)` | 5.38 | 6.33 | 1 |
| `CI test (money coverage)` | 3.01 | 3.98 | 0 |
| `CI test (e2e)` | 4.43 | 4.90 | 0 |
| `CI test` aggregate | 0.10 | 0.22 | - |
| `ci-required` | 0.42 | 0.50 | - |
| **Run wall** (`run_started_at -> updated_at`) | **9.74** | **16.07** | - |
| **Runner-minutes per run** (sum of job durations) | **39.10** | **41.82** | - |

Reading: the wall is `changes` + the slower of static / integration 1/4 + aggregate + `ci-required`, which accounts for about 8.1 to 8.6 min at P50; the rest of the 9.74 is queue and scheduling (not separately measured here, UNKNOWN split). P95 wall 16.07 min is far above P95 of any job (max 8.35), so the tail is queue/runner wait, not test time.

**Versus the F audit (27 Dec, n=7 successes):** runner-minutes P50 36.9 then, 39.1 now (+2.2, +6%); e2e build P50 1.63 then, 1.74 now. Different samples (n=7 vs 60); the difference is within what a small earlier sample allows, no workflow change explains it (none made). Not claimed as a regression.

## 3. Shard balance (MEASURED, n=60)

- Slowest minus fastest integration shard: **P50 2.03 min, P95 3.44 min**. Slowest-shard P50 7.22, fastest-shard P50 4.84.
- Shard 1/4 is the slowest in most runs: its test step P50 5.77 min vs 4.43 / 4.18 / 4.12 for shards 3 / 2 / 4 (n=60 each). The shard partition (`scripts/ci/shard-tests.mjs`) is by file; it is not duration-weighted for Clinic (CODE-READ header: "Shard partition ... proved exhaustive and disjoint").
- If shards were perfectly balanced the shard job P50 would be about 5.94 min (mean of the four, ESTIMATE from MEASURED inputs). That would move the slowest shard from 7.09 to about 5.94, but `static` (6.90 P50) is then the critical path, so the wall gain is capped at about 0.2 min P50 (ESTIMATE) and about 0.35 min P95 (8.35 to 8.0, ESTIMATE). Gain in runner-minutes: none (same work).

## 4. Cache evidence (MEASURED)

- `Setup Node.js dependencies` (composite `.github/actions/setup-node-deps`: restores `node_modules` on exact lockfile-hash hit, runs `npm ci` only on miss): 420 step executions across the 60 runs (7 suite jobs each), **0 over 1.0 min, maximum 0.55 min**, P50 0.23-0.25, P95 0.40-0.43. A real `npm ci` miss would be far above 1 min, so cache hits in all 420 samples are INFERRED from duration; the step `cache-hit` output is not exposed in the jobs API, so exact hit count is UNKNOWN.
- Playwright cache (`Cache Playwright browsers` 0.07 P50, `Install Playwright (Chromium)` 0.27 P50 / 0.54 P95): restored; the install residue is OS-level deps.
- Fixed per-job overhead that repeats in each of the 7 suite jobs: `Start Postgres` 0.32 + `ci-test-db` (build field-visit, prisma generate, migrate, seed) 0.52-0.55 + node deps 0.23 = about 1.1 min P50 per job, about 7.7 of 39.1 runner-minutes (ESTIMATE, sums of MEASURED step P50s). This is runner-minute cost, not wall (jobs run in parallel).
- Repository cache inventory (`actions/caches` listing): not read in this pass, UNKNOWN.

## 5. Candidate speed-ups, assessed against the zero-risk bar

| Candidate | Wall gain (ESTIMATE) | Risk | Verdict |
|---|---|---|---|
| Build-once artifact for PR test jobs (F-D in the F audit) | 0, since only `e2e` builds and it is off the critical path | Cache/artifact is not release evidence | **Not worth it.** Confirmed by data. |
| Duration-weighted shard partition (rebalance 1/4 vs others) | about 0.2 min P50 / 0.35 min P95 | Low; partition script is proved exhaustive and disjoint by the `static` verify step, so a wrong partition fails closed. Still touches test selection tooling. | Optional, **low value**. Not proposed as a zero-risk change. |
| Split `static` (typecheck 1.77 + api unit 1.93 + tooling 1.13 + shard verify 0.32 + Postgres/db 0.85) into parallel jobs | up to about 2 min on `static`, then shard 1/4 (7.09) becomes critical; only combined with rebalance (about 5.9) does the wall drop to about 6 min, a gain of about 1 min P50 (ESTIMATE) | **Medium.** New job names change the check list that feeds `ci-required` and the `ci_test` aggregate, which are required-check names. Needs coordinator decision and two reviewers (risk 3 on CI policy surface). | **Not zero-risk. Not proposed as implementation here.** Candidate for a separate, reviewed PR. |
| Reduce queue wait (P95 wall 16.07 vs max job 8.35) | up to about 7 min at P95 (ESTIMATE from the gap, queue split UNKNOWN) | Needs runner/queue data: `started_at` vs `created_at` per job is available via API, not collected here | **Next measurement**, not a change. |
| Deploy-side F-A (image built once in parallel with `ci_test`, deploy by digest) | about 5 min per `full`/`api` deploy (F audit ESTIMATE, not re-benchmarked) | Risk 3, infra and deploy path | Unchanged: PLANNED, needs benchmark and coordinator approval. UNKNOWN today: no real deploy since 24 Dec. |

**Conclusion for the queue row:** build-once-test-many holds as a concept for deploys (F-A) but there is no measured, safe, zero-spend change that is ready; the CI test path has no duplicate build to remove. No workflow change is proposed in this note. The two measurements worth doing next are job queue time (to explain the 16.07 min P95 wall) and an actual `Deploy to AWS` full run benchmark.

## 6. Limits

n=60 successful PR runs only (failed/cancelled excluded, so wall P95 understates reality); one repo (Clinic); run wall includes queue; cache hits inferred from step duration; no push-to-main CI runs exist for Clinic; no change was applied. Owner check: no claims row or mailbox names an owner for Q-206 other than the queue assignment (kimi, OPEN); daily review 8 does not measure Clinic per-job or shard balance, so this extends rather than duplicates it.
