# D7 follow-up: job-level CI queue measurement, Clinic `CI test` (28 Dec 2026)

Queue row Q-471 (measurement, docs only, risk 2), follow-up line of `_docs/platform/D7_CI_QUEUE_MEASUREMENT_2026-12-28.md` section 8. No workflow edit, no rerun, no dispatch, no spend, no runner change.
Labels: MEASURED (computed from raw `gh api` JSON read 28 Dec 2026 13:13:26Z to 13:13:51Z), CI-READ (field values read as returned by the Actions API), UNVERIFIED (not measured).

## 1. Headline

| Finding | Value | Label |
|---|---|---|
| Per-job queue wait (`started_at - created_at`), 50 jobs in 5 runs | **median 103 s, p90 370 s**, max 482 s | MEASURED |
| Per-job queue wait, all 183 non-cancelled jobs in 19 runs (derived, see method) | **median 110 s, p90 357 s**, max 543 s | MEASURED (derived, validated within 1 s) |
| Fan-out test jobs only (7 per run, 126 jobs) | queue median 184 s, p90 391 s | MEASURED (derived) |
| Per-job run time (`completed_at - started_at`), 183 non-cancelled jobs | median 273 s, p90 409 s | MEASURED |
| Run wall (run `created_at` to last job end), 19 runs | median 975 s, p90 1,330 s | MEASURED |
| Critical path, 18 runs with completed fan-out | queue 9,302 s vs execution 8,802 s: **queue 51.4 %** | MEASURED (derived) |
| Critical path per run | queue median 478 s / p90 781 s; execution median 449 s / p90 790 s | MEASURED (derived) |
| Job that dominates queue wait | `CI test (integration 4/4)`: highest median queue (240 s derived, 333 s measured), longest median run time (405 s), and the last fan-out job to finish in 9 of 18 runs | MEASURED |
| Three longest jobs (median run time) | `integration 4/4` 405 s, `integration 1/4` 373 s, `static` 331 s | MEASURED |
| Three longest single jobs | `static` 824 s (run 52290544484), `integration 4/4` 728 s (run 52289008444), `integration 4/4` 465 s (run 52290388098) | MEASURED |
| Peak concurrent Clinic `CI test` jobs (this sample) | 17 at 12:04:36Z; time-weighted median 7, p90 14 | MEASURED |
| Runner labels | fan-out and `CI test / CI test`: `ubuntu-24.04`; `changes`, `ci-required`: `ubuntu-latest`; runner group `GitHub Actions` (GitHub-hosted), 50 distinct runner names for 50 jobs | CI-READ (5 runs); UNVERIFIED for the other 15 |

## 2. Method and call budget

Row cap: at most 8 `gh api` calls. Used: **8 of 8**, no HTTP 403/429 on these calls.

| # | Call | Result |
|---|---|---|
| 1 | `GET repos/mshall/kiorly-clinic/actions/workflows/420599979/runs?event=pull_request&status=completed&per_page=20` | 20 runs, ids 52284803792 to 52298333283 (1,180 completed PR runs in total) |
| 2 | `gh api graphql` (`nodes(ids:)` with the 20 run node ids) | **failed, no data**: the id list was passed as one string (agent encoding error, `NOT_FOUND`); counted against the cap |
| 3 | `gh api graphql`, same query with the ids inlined: `WorkflowRun.checkSuite.checkRuns(filterBy:{checkType:LATEST})` with `name, conclusion, startedAt, completedAt` | 190 jobs from 19 runs (run 52294980135 was cancelled before any job started) |
| 4 to 8 | `GET .../actions/runs/<id>/jobs?filter=latest&per_page=100` for 5 runs (every 4th run, newest first): 52298333283, 52295243157, 52293204104, 52290388098, 52288441727 | 10 jobs each (one page, no pagination needed), with `created_at`, `started_at`, `completed_at`, `labels`, `runner_name`, `runner_group_name`, `conclusion` |

Notes on method:
- GraphQL check runs carry no job `created_at` and no runner label, so true queue wait (`started_at - created_at`) and labels come only from the 5 REST runs. One REST call per run was the only way to get `created_at`; 20 runs would need 21 calls.
- **Derived queue wait** for all 19 runs: job start minus the moment the job became runnable (run `created_at` for `changes`; `changes` end for the 7 fan-out jobs; the last fan-out end for `CI test / CI test`; `CI test / CI test` end for `ci-required`). On the 50 REST jobs the derived value equals the measured `started_at - created_at` within 0 to 1 s (job creation follows the predecessor's end within 1 s), so it is reported as MEASURED (derived). The dependency order is taken from these timestamps, not from reading the workflow file.
- GraphQL and REST `started_at` / `completed_at` matched exactly on all 50 overlapping jobs.
- Run time statistics exclude the 7 cancelled jobs of run 52293707895. Percentiles are nearest-rank.
- Concurrency counts only jobs of these 20 runs. Jobs of other Clinic workflows, of Clinic `CI test` runs outside the sample, and of other repos on the same account were not read.
- Raw JSON stayed in the session scratch folder (not committed).
- Separate from the cap: the required `scripts/ci/ci-admission.mjs --class docs` check (it uses `gh run list` internally, not `gh api`) returned UNKNOWN with HTTP 403/429 three times (12:53Z, 13:00Z, 13:06Z) and docs OK at 13:12Z. The GraphQL `rateLimit.remaining` fell from 4,995 to 4,322 between calls 2 and 3 (8 s apart, each costing 1 point), so other clients on the same account were using the quota at the time. MEASURED.

## 3. The 20 runs (attempt 1, event `pull_request`, created 11:24:03Z to 12:48:53Z)

Critical path = `changes`, the last fan-out job to finish, `CI test / CI test`, `ci-required`. "Clinic jobs at fan-out" = jobs from this sample running when the run's fan-out became runnable. Source: R = REST jobs read (queue MEASURED from `created_at`), G = GraphQL only (queue MEASURED derived).

| Run id | PR | Conclusion | Created (UTC) | Wall s | Path queue s | Path exec s | Fan-out queue median / max s | Peak jobs of this run | Clinic jobs at fan-out | Src |
|---|---|---|---|---|---|---|---|---|---|---|
| 52298333283 | 926 | success | 12:48:53 | 927 | 478 | 449 | 245 / 333 | 5 | 2 | R |
| 52296681008 | 924 | success | 12:38:38 | 1,072 | 679 | 393 | 209 / 543 | 5 | 7 | G |
| 52296594913 | 931 | failure (`ci-required`) | 12:38:06 | 1,017 | 620 | 397 | 227 / 375 | 7 | 8 | G |
| 52295397862 | 921 | success | 12:30:45 | 975 | 513 | 462 | 285 / 391 | 5 | 10 | G |
| 52295243157 | 920 | success | 12:29:55 | 822 | 334 | 488 | 195 / 346 | 6 | 9 | R |
| 52295191280 | UNVERIFIED (none in API) | success | 12:29:35 | 875 | 393 | 482 | 52 / 98 | 7 | 9 | G |
| 52294980135 | UNVERIFIED (none in API) | cancelled, no job started | 12:28:16 | n/a | n/a | n/a | n/a | 0 | n/a | G |
| 52293707895 | UNVERIFIED (none in API) | cancelled (7 fan-out cancelled; `CI test / CI test`, `ci-required` failure) | 12:20:30 | 547 | n/a | n/a | n/a | 7 | 10 | G |
| 52293204104 | UNVERIFIED (none in API) | success | 12:17:26 | 1,255 | 781 | 474 | 397 / 482 | 5 | 3 | R |
| 52293047096 | 928 | success | 12:16:31 | 1,036 | 610 | 426 | 429 / 491 | 4 | 2 | G |
| 52291345667 | 926 | success | 12:06:07 | 762 | 312 | 450 | 111 / 240 | 5 | 11 | G |
| 52290572828 | 920 | success | 12:01:12 | 1,138 | 716 | 422 | 215 / 453 | 6 | 16 | G |
| 52290544484 | 925 | success | 12:01:02 | 1,119 | 238 | 881 | 163 / 292 | 6 | 12 | G |
| 52290388098 | 924 | success | 12:00:09 | 748 | 244 | 504 | 103 / 162 | 7 | 13 | R |
| 52290299285 | UNVERIFIED (none in API) | success | 11:59:35 | 769 | 323 | 446 | 3 / 34 | 7 | 8 | G |
| 52289008444 | UNVERIFIED (none in API) | success | 11:51:04 | 1,357 | 567 | 790 | 217 / 361 | 7 | 4 | G |
| 52288441727 | UNVERIFIED (none in API) | success | 11:47:22 | 899 | 474 | 425 | 194 / 411 | 4 | 6 | R |
| 52287280818 | 921 | success | 11:39:50 | 1,127 | 706 | 421 | 261 / 319 | 7 | 4 | G |
| 52286754226 | 920 | success | 11:36:20 | 1,330 | 857 | 473 | 109 / 268 | 6 | 1 | G |
| 52284803792 | UNVERIFIED (none in API) | success | 11:24:03 | 876 | 457 | 419 | 303 / 357 | 7 | 0 | G |

All MEASURED except where marked. PR: the run's `pull_requests` array was empty for 8 runs (UNVERIFIED which PR they belong to). Conclusions: 18 success, 1 failure, 2 cancelled.

## 4. Per job name

Queue (R) = `started_at - created_at`, 5 REST runs. Queue (derived) and run time: 18 or 19 runs, non-cancelled jobs.

| Job | Runner label (5 runs) | Queue (R) median / p90 s | Queue (derived) median / p90 / max s | Run time median / p90 / max s | n |
|---|---|---|---|---|---|
| `CI test / CI test (integration 4/4)` | `ubuntu-24.04` | 333 / 464 | 240 / 459 / 464 | 405 / 465 / 728 | 18 |
| `CI test / CI test (integration 1/4)` | `ubuntu-24.04` | 345 / 425 | 217 / 411 / 425 | 373 / 441 / 443 | 18 |
| `CI test / CI test (integration 3/4)` | `ubuntu-24.04` | 24 / 303 | 207 / 406 / 491 | 292 / 359 / 372 | 18 |
| `CI test / CI test (integration 2/4)` | `ubuntu-24.04` | 194 / 397 | 198 / 453 / 543 | 325 / 356 / 366 | 18 |
| `CI test / CI test (money coverage)` | `ubuntu-24.04` | 99 / 278 | 162 / 353 / 438 | 193 / 212 / 212 | 18 |
| `CI test / CI test (e2e)` | `ubuntu-24.04` | 122 / 482 | 122 / 322 / 482 | 253 / 283 / 317 | 18 |
| `CI test / CI test (static)` | `ubuntu-24.04` | 103 / 284 | 116 / 284 / 375 | 331 / 433 / 824 | 18 |
| `ci-required` | `ubuntu-latest` | 58 / 100 | 48 / 100 / 276 | 23 / 24 / 33 | 19 |
| `CI test / CI test` | `ubuntu-24.04` | 30 / 108 | 40 / 251 / 265 | 7 / 11 / 13 | 19 |
| `changes` | `ubuntu-latest` | 32 / 108 | 33 / 131 / 197 | 33 / 38 / 38 | 19 |

All 50 REST jobs: conclusion success, `run_attempt` 1, runner group `GitHub Actions`. Failures in the 19 runs: `ci-required` in 52296594913; `CI test / CI test` and `ci-required` in 52293707895 (after its fan-out was cancelled). MEASURED.

## 5. Concurrency (Clinic `CI test` jobs in this sample only)

| Signal | Value | Label |
|---|---|---|
| Window covered by job execution | 11:25:59Z to 13:04:20Z | MEASURED |
| Peak concurrent jobs | 17 at 12:04:36Z | MEASURED |
| Time-weighted concurrent jobs | median 7, p90 14; 5.9 % of seconds at 15 or more | MEASURED |
| Peak concurrent jobs inside one run | 4 to 7, although 7 fan-out jobs become runnable in the same second | MEASURED |
| Queue vs Clinic load: fan-out max queue when fewer than 8 sample jobs were running at fan-out | median 361 s (n=9) | MEASURED |
| Same, with 8 or more running | median 292 s (n=9) | MEASURED |
| Account-wide in-flight jobs (all repos, all workflows) at any instant | not read | UNVERIFIED |
| Account concurrent-job limit (plan) | not read | UNVERIFIED |

Clinic's own load does not explain the queue: run 52293204104 waited up to 482 s with 3 sample jobs running, and run 52286754226 waited 857 s on its critical path with 1. MEASURED. Where the waiting slots went (other repos' jobs, other Clinic workflows, or GitHub-hosted runner provisioning) is UNVERIFIED.

## 6. Which dominates: queueing or job duration

Neither dominates outright: on the critical path of 18 runs, queueing is 51.4 % (9,302 s) and execution 48.6 % (8,802 s), and on the 5 REST runs, where queue comes straight from `created_at`, the split is 2,307 s vs 2,340 s (49.6 % queue). But execution is close to a fixed floor (path execution median 449 s; only the two runs with a slow `static` or `integration 4/4` job, 52290544484 at 881 s and 52289008444 at 790 s, go far above 500 s). Queue varies from 238 to 857 s and makes the spread: the fastest runs (748 s, 762 s) had 244 s and 312 s of path queue; of the three slowest runs, 1,330 s and 1,255 s had 857 s and 781 s of path queue, and only 1,357 s (52289008444) was split 567 s queue and 790 s execution (a 728 s `integration 4/4`). So job duration sets a floor of about 7.5 minutes, and queue wait roughly doubles it and drives the p90. Most of that queue sits on the 7 parallel test jobs (fan-out queue median 184 s, p90 391 s), and the largest share falls on `integration 4/4`, which also runs longest and finishes last in half of the runs. This matches section 4 of the source doc ("start delay plus serial tail") with per-job numbers. MEASURED; the cause of the queue is UNVERIFIED (section 5).

## 7. Not measured (UNVERIFIED)

- True `created_at`-based queue and runner labels for the 15 runs not read over REST (the derived queue covers queue time only, with the 1 s validation above).
- Account-wide concurrent jobs and the plan's concurrent-job limit, so whether a full account pool causes the queue.
- Jobs of Clinic `CI test` runs created before 11:24:03Z or still in progress at 13:13Z, which also used slots in the window.
- Any host metric (the TEST host does not run CI: source doc section 6).

## 8. Smallest next step (no workflow edit here)

One read-only measurement row (owner cursor, at most 6 `gh api` calls): for the 5 REST-sampled Clinic fan-out windows in this doc (fan-out runnable at 11:48:28Z, 12:00:54Z, 12:19:48Z, 12:30:30Z, 12:50:37Z), count account-wide in-flight jobs using this doc's two-call pattern per repo (1 runs list filtered by `created` window + 1 GraphQL `nodes(ids:)` check-run read) for Marketplace `ci` (36 jobs per run, source doc section 4) and Clinic workflows other than `CI test`. Done = in-flight job count per window, plus the account plan limit read by the founder from the billing view (founder-owned, not an agent read).
- If the count is at the account limit while Clinic jobs wait, the lever is account-wide slot use (Marketplace shard count or cross-repo concurrency), decided as a separate workflow PR row.
- If it is below the limit, the wait is runner provisioning, and the zero-spend lever is fewer runner jobs per Clinic run (for example, rebalancing `integration 4/4`, about 113 s longer at the median than `integration 3/4`), again as a separate workflow PR row with red-first evidence.

Evidence run ids: 52298333283, 52296681008, 52296594913, 52295397862, 52295243157, 52295191280, 52294980135, 52293707895, 52293204104, 52293047096, 52291345667, 52290572828, 52290544484, 52290388098, 52290299285, 52289008444, 52288441727, 52287280818, 52286754226, 52284803792 (workflow `CI test`, id 420599979, `mshall/kiorly-clinic`).
