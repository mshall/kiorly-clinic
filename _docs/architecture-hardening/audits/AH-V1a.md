# AH-V1a: CI baseline for kiorly-clinic, kiorly-pharmacy, kiorly-lab (2026-12-23)

Read-only. About 33 GitHub API calls. Raw data is in `scratchpad/ah/data/`. Method matches `_docs/ci-speed/BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md`.

- Wall = `updatedAt - startedAt`.
- Queue = `startedAt - createdAt`.
- Runner minutes = sum of job `completedAt - startedAt`.
- Percentiles use linear interpolation over completed success+failure runs only.

## 1. Scope

| Repo | Sample | Date range (UTC) | Runs per day |
|---|---|---|---|
| clinic | `gh run list --limit 100` (MEASURED) | 19 Dec 13:29 to 23 Dec 01:19 | 29 / 36 / 15 / 17 / 3 |
| pharmacy | same | 16 Dec 02:22 to 21 Dec 10:57 | 22 / 22 / 8 / 4 / 31 / 13 |
| lab | same | 16 Dec 20:47 to 21 Dec 10:48 | 18 / 13 / 8 / 4 / 40 / 17 |

- Per-job detail came from `gh run view --json jobs` on the 3 slowest successful CI runs per repo, plus 2 slowest clinic `PR synth and build` runs. That is 11 run views.
- I added 12 `actions/runs/{id}/jobs` calls for job `created_at` versus `started_at`. These were the 10 clinic samples and 2 spot checks.
- Not covered: merge to deploy, deploy to verification, and merge-queue wait. Clinic has no push-CI runs in the window, and no queue-wait data was collected.
- Clinic: 100 runs across 38 distinct branches. 95 are PR branches. The 5 `main` rows are deploy, infra and security workflows, not CI.
- Pharmacy and lab: 67 and 69 of the 100 runs are on `main`. Most of those are `Deploy to kx-test`, 49 and 53 runs, triggered by `workflow_run`. 33 and 40 of the deploy runs are `skipped`.
- Deploy runs are not CI failures. The Clinic `Deploy to AWS` failure (1) and `Deploy Demo test environment` failures (3 of 4) are deploy, not CI. I do not infer anything about them.
- The 100-run cap gives only 3 to 5 days per repo, so every number below is a short-window figure.
- Confidence limits:
  - n ≥ 26 gives usable P50 and P75.
  - P90 and P95 are indicative only. With n = 26 to 47, P95 rests on about 2 runs.
  - Max is a single observation.
  - n < 10 gives no percentile claim.
  - Clinic, pharmacy and lab contribute 3, 3 and 3 detailed-job runs, so job and step splits are illustrative, not distributions.
  - P99 is not reported.

## 2. Findings (ranked)

### Wall, queue, failure, per workflow (MEASURED, completed success+failure runs)

| Repo / workflow / event | n | P50 | P75 | P90 | P95 | max (min) | Failure rate |
|---|--:|--:|--:|--:|--:|--:|--|
| clinic `CI test` (all PR) | 38 | 24.4 | 27.8 | 32.6 | 35.2 | 43.5 | 0/38 (7 cancelled, 1 in progress) |
| clinic `CI test`, 19 Dec only | 10 | 31.9 | | 41.8 | | 43.5 | |
| clinic `CI test`, 20 Dec onward | 28 | 23.7 | | 27.7 | | 31.4 | |
| clinic `PR synth and build` (PR) | 29 | 2.5 | 28.5 | 38.4 | 40.8 | 49.5 | 1/29 |
| clinic `Launch gates` | 8 | 0.4 | 2.2 | 3.1 | 3.7 | 4.3 | 0/8 |
| clinic `Infra plan (OpenTofu)` | 8 | 2.0 | | | | 4.8 | 8/8 |
| pharmacy `CI` all | 47 | 10.1 | 11.5 | 14.6 | 18.2 | 22.0 | 7/47 (15%) |
| pharmacy `CI` PR | 30 | 9.9 | 11.4 | 12.8 | 16.0 | 18.8 | 6/30 (20%) |
| pharmacy `CI` push (main) | 17 | 10.2 | 12.1 | 16.2 | 19.6 | 22.0 | 1/17 (6%) |
| lab `CI` all | 39 | 9.8 | 11.0 | 14.2 | 15.6 | 26.7 | 8/39 (21%) |
| lab `CI` PR | 26 | 9.5 | 10.4 | 14.0 | 17.9 | 26.7 | 8/26 (31%) |
| lab `CI` push (main) | 13 | 10.8 | 11.1 | 13.6 | 14.4 | 15.0 | 0/13 |
| pharmacy `Deploy to kx-test` | 16 | 4.4 | | 7.7 | 10.3 | 14.2 | 2/16 (deploy, not CI) |
| lab `Deploy to kx-test` | 14 | 4.6 | | 6.2 | 7.2 | 8.3 | 3/14 (deploy, not CI) |

- `Infra plan (OpenTofu)` fails in 14 of 14 runs across the three repos: clinic 8/8, pharmacy 2/2, lab 4/4. These runs are 1 to 5 minutes. That is a persistent red check, not flakiness. Cause: UNVERIFIED (not investigated).
- Cancelled or superseded, MEASURED:
  - Clinic: 10 cancelled runs. 7 are `CI test` at 0, 2.6, 4.1, 9.0, 9.1, 13.1 and 13.4 min, which sums to about 51 wall-min of superseded work.
  - Pharmacy: 1 cancelled run, 3.0 min.
  - Lab: 2 cancelled runs, 7.1 and 2.0 min.
  - CI skipped rate is 0. The skipped runs are `Deploy to kx-test` gated on CI via `workflow_run` (33 of 49 in pharmacy, 40 of 54 in lab).
- Queue field caveat (MEASURED): the run-level `startedAt` equals `createdAt` for most runs, and for reruns it is the latest attempt's start. Run-level queue is therefore P50 0.0 for all workflows.
  - Run-level queue max is 1570.6 min on pharmacy run `50497129138` and lab run `50497133602`. These are re-run artifacts, not real queue time. Ignore them.
  - Lab shows run-level queue P90 14.8 and P95 73.3 min. This is driven by reruns and `Infra plan` (4 runs, P50 6.0 min, max 127.5 min). It is not representative of the `CI` workflow.
  - Job-level queue is the real measure (below).

### F1. Clinic `CI test` is one 18.6 to 26.1 min serial job, and Integration tests are 50 to 60% of it (MEASURED, 3 detailed runs + 10 job samples)

- The job `CI test / CI test` on `ubuntu-24.04` runs as a single job. Steps are serial: unit, integration, coverage gate, build, E2E.
- Wall is job duration plus small `changes` job (about 0.3 min). Job runtime across 10 sampled runs: 17.6 to 27.4 min.
- Detailed step split for `50497536869` (26.1 min job):

| Step | Time |
|---|--:|
| Integration tests (api) | 922 s (15.4 min, 59%) |
| Unit tests (api) | 133 s |
| Money-path coverage gate (QA-02) | 130 s |
| Typecheck | 120 s |
| Build API and web for E2E | 112 s |
| Containers | 19 s |
| Setup Node (cache restore + install) | 11 s |
| Playwright install | 14 s |
| Playwright E2E | 30 s plus 13 s |

- Setup and cache cost is small (about 11 s install, 14 s Playwright with cache). Install and cache are not the bottleneck.
- Run `50502276148` shows the same shape: Integration 670 s of 18.6 min (60%).
- No sharding in `ci-test-reusable.yml` (CODE-READ lines 30 to 152, single job). Unit and integration also run twice in effect: the coverage gate step re-runs tests (UNVERIFIED, step name only). The 130 s coverage gate is of the same size as unit tests.
- Runner minutes ≈ wall for a single job. Parallelism efficiency is about 1.0.

### F2. Clinic job queue is infra delay on some days, but it is not the current state (MEASURED, 13 jobs)

- 19 Dec runs showed job pickup waits: 17.4 min (`50497536869`), 15.6, 21.6, 14 min (synth `50515370958` created 17:09:08, started 17:23:04). Other 19 Dec samples: 9.5 and 3.1 min.
- 20 to 23 Dec samples (8 runs) show 0.0 to 0.1 min for `CI test` and 0.0 to 0.8 for `changes`.
- Clinic `CI test` wall P50 was 31.9 min on 19 Dec (n = 10) and 23.7 on 20 Dec onward (n = 28). Difference is about 8 min and fits the queue.
- Cause of the 19 Dec waits is UNVERIFIED. Hypothesis only: shared-account concurrency saturation across many agents. I did not verify runner capacity, and I do not claim it.
- Because the 100-run cap leaves only 10 runs on 19 Dec, this cannot be distinguished from a single incident.

### F3. Clinic duplicate full-suite run on PRs: fixed in current workflow, visible in the 19 Dec history (CODE-READ + MEASURED)

- On 19 Dec, both `CI test` and `PR synth and build` ran for the same PR. The synth run's jobs included `CI test / CI test` (25.7 to 26.1 min) plus `synth-and-build` (1.2 to 1.4 min). That is run `50497157155` (49.5 min wall) and run `50515370958` (41.5 min wall).
- Evidence: two workflows on the same branch and same minute (`claude/v20-launch-gates` 17:09 and `claude/svc-lkg-flags` 14:10). Runner minutes doubled, about 27 per run.
- Current `pr-synth-build.yml` on `main` has only a `synth-and-build` job. Its comment says calling `CI test` from both ran "the 27 minute suite twice per PR" (CODE-READ).
- The duplicate is therefore gone, but the 100-run window still holds about 12 old synth runs of 26 to 50 min wall. The current expected synth run is about 1.4 to 2.7 min wall.
- Bimodal `PR synth and build`: P50 2.5 versus P75 28.5 min. This is the old and new workflow versions mixed in the sample.
- Recommended verification: after 24 h of new runs, recompute synth P50/P95 on post-fix runs only.

### F4. Pharmacy and lab `main` push CI waits for the previous run (serialized by concurrency) (MEASURED + CODE-READ)

- Both repos use `group: ci-${{ github.ref }}` with `cancel-in-progress` set only for `pull_request` (CODE-READ pharmacy ci.yml lines 14 to 16, lab ci.yml lines 14 to 16).
- Pharmacy run `50674477356` (push, main): created 20:14:27, first job created 20:25:20. The previous main run `50674398255` finished at 20:25:20 (MEASURED). That is a 10.9 min serialised wait, with run wall 22.0 min of which 10.9 was waiting.
- Pharmacy main push wall P50 10.2 and max 22.0 min. The max is driven by this wait. Other detailed pharmacy runs show job start offsets of +6.8 to +14.7 min from run start, which is the same pattern: run `50401835294` (push, main) wall 19.0 min with the first job at +6.8.
- Under bursty merges, main deploys and CI drain one at a time. This is intended for deploy safety but it adds latency to merge-ready for stacked merges.
- Cancelling superseded main pushes is not appropriate for Kiorly because each main commit may deploy; any change here needs owner decision (see Risks).

### F5. Pharmacy and lab: one `typecheck + tests` job is the critical path, tests are 80 to 85% of it (MEASURED, 6 runs)

| Run | Job | Tests step | Share of job |
|---|---|--:|--:|
| pharmacy `50674477356` | 10.5 min | 479 s | 76% |
| pharmacy `50401835294` | 7.8 min | 361 s | 77% |
| pharmacy `50398884131` | 8.3 min | 374 s | 75% |
| lab `50398860662` | 10.2 min | 434 s | 71% |
| lab `50515250228` | 10.5 min | 449 s | 71% |
| lab `50666155053` | 7.2 min | 303 s | 70% |

- Sibling jobs `web Playwright` (3.6 to 6.7 min) and `web production bundle` (0.3 to 0.5 min) run in parallel. Lab Playwright (5.4 to 6.7 min) is close behind the tests job but not critical.
- Runner minutes (sums of job durations, 3 runs each): pharmacy 12.3 to 14.7, lab 14.5 to 17.0. That gives parallelism 1.3 to 1.5x, with the tests job alone about 70 to 75% of wall.
- Install and build are small: `npm ci` 7 to 15 s, Build 22 to 40 s, Typecheck 21 to 40 s. Lab Playwright seeding is 107 to 137 s (about 25% of that job).
- These repos already use `changes` plus `ci-required` (introduced by the class-B and rollout runs; pharmacy run `50674477356` and lab run `50666155053` have 5 jobs). Older runs (3 jobs) predate it. This is CI-speed library adoption, already in place on the most recent runs.

### F6. CI failure rates in pharmacy and lab PRs are high (MEASURED)

- Pharmacy `CI` PR: 6 of 30 failed (20%). Lab `CI` PR: 8 of 26 (31%). Main push: pharmacy 1 of 17, lab 0 of 13.
- Clinic `CI test` has 0 of 38 failures, but 7 cancelled.
- A 31% PR failure rate with n = 26 has a wide interval (roughly 15 to 51% at 95%). I did not analyse failure causes, so I cannot say whether they are flaky tests, real defects or infra. That is UNVERIFIED.
- Failed lab and pharmacy PR runs were not decomposed by job or step (not requested, API budget).

### F7. Persistent red `Infra plan (OpenTofu)` check (MEASURED)

- 14 of 14 runs failed across the three repos, at 1 to 5 min each. They are cheap in runner minutes but add noise and may mask real failures. Cause not investigated. Whether the check is required is UNVERIFIED.

## 3. Cache / install / build / test split (where step names allow, MEASURED)

| Phase | Clinic `CI test` | Pharmacy `typecheck + tests` | Lab `typecheck + tests` |
|---|---|---|---|
| Setup, install, cache restore | about 11 s | 13 s | about 7 to 13 s |
| Typecheck and lint | 80 to 120 s | 47 s | 38 s |
| Unit | 83 to 133 s | (inside Tests step) | (inside Tests step) |
| Integration / api tests | 670 to 926 s | 479 s | 303 to 449 s |
| Coverage gate | 80 to 130 s | n/a | n/a |
| Build | 79 to 112 s | 32 s | 28 to 40 s |
| E2E (clinic only) | about 43 to 60 s | separate Playwright job | separate Playwright job |

Install and cache restore are under 1 to 2% of job time everywhere. Test execution is 55 to 77%.

## 4. Ranked bottleneck inventory

| # | Bottleneck | Repo | Evidence | Remediation | Est. gain | Risk | Priority | Verification |
|---|---|---|---|---|---|---|---|---|
| 1 | Single serial integration step in `CI test` | clinic | MEASURED 670 to 926 s of 18.6 to 26.1 min (3 runs), CODE-READ single job | Split `Integration tests (api)` into N shards (matrix), keep one aggregate required check `CI test / CI test`; fail aggregate if a shard is missing | Estimate: P50 wall 24 min to about 14 min with 3 shards (ESTIMATE, not measured); runner minutes up 15 to 25% | Medium: DB isolation per shard, shard timing balance, required-check name must not change | P0 | Cold and warm run: P50 of 10 runs after change; aggregate fails if a shard is removed; no test count drop |
| 2 | 19 Dec runner pickup waits (14 to 21 min) | clinic | MEASURED job `created_at` to `started_at`, 4 of 13 samples | First verify whether waits recur (watch daily report). Only then act: queue or concurrency budget across agents | Up to about 8 min P50 on affected days (MEASURED difference between 19 Dec and later) | Low to measure, unknown to fix | P1 (measure first) | Daily job-level queue P50 and P95 per repo |
| 3 | Main push CI serialisation behind previous run | pharmacy, lab | MEASURED 10.9 min wait on `50674477356`; CODE-READ concurrency | Do not cancel. Option: let queued pushes proceed in parallel for CI only, keep deploy serialised by its own concurrency group | Up to 6 to 11 min on burst merges (MEASURED one case) | Medium: deploy ordering and `[skip ci]` semantics; owner decision | P1 | Burst of 3 merges: time to last green; deploy order unchanged |
| 4 | Duplicate `CI test` run per PR | clinic | MEASURED on 19 Dec runs; CODE-READ fixed on `main` | Already fixed; confirm by recomputing synth after fix | about 27 runner-min per PR (MEASURED then); 0 now | None | Done, verify | Post-fix synth P50 below 3 min and no `CI test` job in synth runs |
| 5 | Money-path coverage gate (QA-02) repeats test execution | clinic | MEASURED 80 to 130 s; re-run content UNVERIFIED | Inspect step; if it re-runs unit tests, collect coverage once in the unit step | 1.3 to 2.2 min per run | Medium: money-path gate must not weaken | P1 | Same coverage thresholds, same pass/fail on a seeded regression |
| 6 | High PR failure rate | lab 31%, pharmacy 20% | MEASURED, n = 26 and 30 | Classify failures by job and cause (flaky, real, infra) before changing anything | Not estimable | Low | P1 | Failure causes table for the last 40 failed runs |
| 7 | `Infra plan (OpenTofu)` red on 14 of 14 | all three | MEASURED | Find cause; decide whether it is required; fix or make path-gated | Removes noise; saves under 1 runner-min per run | Low | P2 | 5 consecutive green or documented skip |
| 8 | Superseded runs | clinic | MEASURED 7 cancelled `CI test` runs, about 51 wall-min wasted | Already cancel-in-progress. Reduce pushes per PR; cheap checks first | Small | Low | P2 | Cancelled wall-min per day in daily report |
| 9 | Lab Playwright seed 107 to 137 s | lab | MEASURED 3 runs | Snapshot or reuse seed across tests | about 1 to 2 min on that job, not critical path now | Low | P2 | Playwright job time |
| 10 | Pharmacy tests step 6 to 8 min | pharmacy | MEASURED 5 of 6 detailed runs | Shard only if critical path; wall is already P50 10 min | about 3 to 4 min (ESTIMATE) | Medium | P2 | Same as #1 |

## 5. Risks

- Short windows and small n. The 3 to 5 day window mixes workflow versions (the F3 duplicate and the `changes`/`ci-required` adoption). Compare only post-change runs.
- The run-level queue figure is misleading. `startedAt` equals `createdAt` for run-level, and reruns inflate it up to 1570 min. Daily reporting must use job-level queue from `created_at` and `started_at`.
- Clinic main pushes deploy to the live pilot unless the message has `[skip ci]`. There are no push CI runs in this sample, so the clinic baseline covers PR CI only. Do not treat deploy failures as CI failures. Merge-to-deploy is not measured here.
- Sharding or concurrency changes must keep the `ci-required` and `CI test / CI test` names and fail on a missing shard (acceptance scenario 16). Weakening the money-path coverage gate (QA-02) is not allowed.
- Cancelling main push CI is a deploy-safety decision, not a CI-speed one.
- Pharmacy and lab detailed-job evidence is only 3 runs each. Treat the step shares as illustrative.

## 6. Recommended next actions

| Action | Proposed owner | Priority |
|---|---|---|
| Shard clinic API integration tests behind unchanged aggregate check, with cold-cache proof | CI-speed agent (clinic) | P0 |
| Add job-level queue (created_at to started_at) to the daily review; stop using run-level queue | `kiorly-ci-speed-daily-review` owner | P0 |
| Re-measure clinic `PR synth and build` and `CI test` on post-fix runs only (24 h) | AH-V1 follow-up | P1 |
| Inspect QA-02 coverage gate for duplicated test execution | Clinic QA owner | P1 |
| Classify last 40 failed pharmacy and lab PR runs by cause | Pharmacy and lab owners | P1 |
| Decide pharmacy and lab main-push CI/deploy serialization policy | Coordinator + founder (deploy safety) | P1 |
| Investigate persistent `Infra plan (OpenTofu)` failure | Infra owner | P2 |

## 7. Open questions

- Is `Infra plan (OpenTofu)` a required check, and why does it fail on every PR?
- Was the 19 Dec runner pickup wait a one-day capacity event? Is there a GitHub concurrency budget shared across all agent repos?
- Does the QA-02 coverage gate re-run tests, or only collect coverage?
- Is there any clinic push CI on `main`? The sample shows none; confirm whether `[skip ci]` is used on every main merge or the workflow is PR-only.
- What are the failure causes of the 14 failed pharmacy and lab PR runs, and are any tied to repeated flaky tests?
