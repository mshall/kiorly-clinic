# D7: CI queue vs host limits measurement (28 Dec 2026)

Class A, risk 1, docs only, read-only. Question (founder decision D7, TEST host upgrade deferred): is the slowness a host limit, or CI queue delay, redundant builds and serialization?
Labels: MEASURED (computed from raw `gh` JSON on 28 Dec 2026, about 12:05 UTC), INFERRED, CODE-READ, UNVERIFIED.
Budget: 13 `gh` calls of 20 (no 403/429), no rerun, no dispatch, no write to any repo or host.
`[creative-tools]` not applicable: CI metrics report, no UI work.

## Correction 2026-12-28 (supersedes parts of sections 1, 5 and 8)

Source: `_docs/platform/DEPLOY_DEDUPE_DESIGN_2026-12-28.md` section 1 (findings 1, 1b, 3) and the Q-458 read-only measurement `_docs/platform/Q458_CLINIC_RETRY_TRIGGERS_2026-12-28.md` (trigger CONFIRMED; run-level deploy, CI and PR event ids; 2026-12-28 19:44Z to 19:56Z). History below is kept; superseded text is marked SUPERSEDED.

| Item | Original claim | Correction | Label |
|---|---|---|---|
| Marketplace "2 shas deployed twice, about 27 min / 1,626 s wasted" | 2 redundant deploys | **SUPERSEDED.** Measurement artefact: grouping by `headSha`. For `workflow_run` runs `headSha` is the main tip at trigger time, not the built commit. One `headSha` (`43173168`) covers three runs that built three different commits, each deployed once. The roughly 27 minutes are real deploys of different main merges, run one after another | MEASURED (design doc) |
| Real Marketplace duplicate trigger | none named | A CI run that fails on attempt 1 and passes on attempt 2 fires `workflow_run` completed twice. The first starts a Deploy run that is skipped by the `conclusion == 'success'` gate at no build cost: **two skipped Deploy runs came from attempt-1 failures**, each at most 1 s: 52226757759 (`bc2f8d0a`; CI 52223942794 attempt 1 failed 04:47:45Z, attempt 2 passed 04:57:33Z, deploy 52227900495 success 970 s) and 52183062570 (`7d37e0f9`, 27 Dec; CI 52179111446 attempt 1 failed 22:44:01Z, attempt 2 passed 23:17:54Z, deploy 52186994205 success 638 s). Another skipped run, 52220296740, followed a cancelled CI run (52219115757 on `1e507572`, cancelled 03:54:58Z; skipped 03:55:00Z), so skipped runs follow any non-success CI completion. Wasted deploy minutes: none in these runs (Q-458 MEASURED) | MEASURED |
| Clinic 5 extra `CI test` runs on 4 shas | "redundant builds" | Same-head new runs, not queue duplication: every run is `run_attempt` 1, event `pull_request`; the earlier run failed and a later run on the same head sha passed. **Trigger CONFIRMED by Q-458: `reopened`.** All 5 follow-up `CI test` runs were created 1 to 3 s after a `reopened` event on their PR (5 reopen events on PRs 906, 907, 908, 911; actor `mshall`; run `triggering_actor` `mshall`); each reopen also started a fresh `pr-scope-guard` run (5 more). `closed` started nothing. Count correction: the API shows 5 follow-up `CI test` runs, not "8 second runs" (9 `CI test` runs in total on the 4 shas). Recommended action: `gh run rerun <run-id> --failed` (same run, attempt 2, only failed jobs and dependants), not close/reopen or an empty push and not a workflow edit. Guidance: `_docs/runbooks/CI_RETRY_GUIDANCE_2026-12-28.md` | MEASURED + CODE_READ |

## 1. Headline

| Finding | Value | Label |
|---|---|---|
| Run-level queue (`startedAt - createdAt`, attempt 1) | **0 s median, 0 s p90** in both repos | MEASURED |
| Run duration, Marketplace `ci` (non-cancelled, n=25) | median 1,486 s, p90 2,193 s, max 2,901 s | MEASURED |
| Run duration, Clinic `CI test` (non-cancelled, n=27) | median 896 s, p90 1,145 s, max 1,509 s | MEASURED |
| Job start delay inside a run (job start minus run start) | 100 to 1,400 s for fan-out jobs although only 4 to 14 of 36 jobs ran at once | MEASURED |
| Largest "queue" outliers (1,544 s and 795 s) | both are **attempt 2** (re-run) runs; the gap is re-run time, not runner queue | MEASURED + INFERRED |
| Redundant builds | Clinic: 5 extra runs on 4 shas (of 100), same-head retries (see Correction). Marketplace `ci`: 0. SUPERSEDED: "`Deploy to kx-test`: 2 shas deployed twice (about 27 min of wasted deploy time)" is a `headSha` grouping artefact (see Correction) | MEASURED |
| Cancelled `ci` runs, last 24 h | Marketplace 15 of 100, Clinic 9 of 100 | MEASURED |
| Evidence that the TEST host (`t4g.medium`) limits CI | **none**: the CI runner is a GitHub-hosted runner, the TEST host only receives deploys | CODE-READ + MEASURED |
| Reconsider the host upgrade because of CI speed | **No** (see section 6) | recommendation |

## 2. Window and samples (MEASURED)

| Item | Marketplace `ci` | Clinic `CI test` |
|---|---|---|
| Runs fetched (`gh run list --limit 100`) | 100, created 27 Dec 22:18Z to 28 Dec 12:00Z (about 13.7 h) | 100, created 28 Dec 02:20Z to 12:01Z (about 9.7 h) |
| Completed sample used for timings | the 30 most recent completed (ids 52243378069 to 52286168089) | the 30 most recent completed (ids 52266977270 to 52288441727) |
| Conclusions of the 30 | 21 success, 4 failure, 5 cancelled | 23 success, 4 failure, 3 cancelled |
| Events of the 30 | 19 pull_request, 11 push | 30 pull_request, 0 push |
| Events of all 100 | 68 pull_request, 32 push | 100 pull_request |
| Cancelled of all 100 | 15 | 9 |
| Queued / in progress now | 2 `ci` queued (3 queued in all workflows: `Deploy to kx-test`, `ci` PR, `ci` push), 0 in progress; oldest queued 20.3 min | 1 `CI test` queued + 4 `CI test` in progress (7 in flight in all: also `Mailbox event`, `pr-scope-guard`); oldest queued 3.9 min, oldest in progress 13.9 min |

Note: the workflow named `ci` exists only in Marketplace; Clinic's workflow is `CI test` (id 420599979), so that was measured instead. Clinic has no push runs in its last 100 (pull-request only, push events are skipped by design).

## 3. Queue wait and duration (MEASURED)

| Metric | Marketplace `ci` | Clinic `CI test` |
|---|---|---|
| n (non-cancelled of the 30) | 25 | 27 |
| Run-level queue median / p90 / max | 0 / 0 / 1,544 s | 0 / 0 / 795 s |
| Run duration median / p90 / max | 1,486 / 2,193 / 2,901 s | 896 / 1,145 / 1,509 s |

Why the max values are not queue (INFERRED): GitHub keeps `createdAt` fixed and moves `startedAt` on a re-run. Run 52269042559 (Marketplace) and run 52274280322 (Clinic) are both attempt 2 with `startedAt` 25.7 min and 13.3 min after `createdAt`. Excluding attempt-2 runs the run-level queue is 0 s.

Comparison with the 27 Dec baseline (`_docs/ci/CI_QUEUE_MEASUREMENT_2026-12-27.md`, Marketplace, different sample, 40 runs, 26-27 Dec): run wall P50 823.5 s and P90 1,537.7 s. Today's Marketplace figures (median 1,486 s, p90 2,193 s, duration measured as `updatedAt - startedAt`, so re-run attempts are included) are higher. Different samples and method; do not read this as a proven regression. UNVERIFIED cause.

## 4. Inside one run: queue vs execution (MEASURED, 4 runs, 4 `gh run view` calls)

`gh` jobs carry `startedAt` / `completedAt` but no job `createdAt`, so job wait is `job.startedAt - run.createdAt` and includes time waiting for `needs`; it over-states pure runner queue.

| Run | Repo, attempt | Jobs run | Runner-minutes | Peak concurrent jobs | First job start to last job end | Run created to last end |
|---|---|---|---|---|---|---|
| 52286168089 | Marketplace, 1 | 36 | 111.3 | 8 | 1,874 s | 1,905 s |
| 52269042559 | Marketplace, 2 | 36 | 105.6 | 14 | 2,030 s | 2,051 s |
| 52288441727 | Clinic, 1 | 10 | 35.8 | 4 | 866 s | 899 s |
| 52274280322 | Clinic, 2 | 10 | 37.1 | 6 | 730 s | 1,606 s |

| Signal | Reading | Label |
|---|---|---|
| Marketplace run 52286168089: the 10 `api-integration` and 10 `two-service` shards started 324 to 1,437 s after run start, each executed 160 to 335 s | execution per shard is short; the long wall comes from start delay and the serial tail (`two-service` aggregate 1,789 s, `ci-required` 1,901 s) | MEASURED |
| Peak concurrency of one run is 4 to 14 jobs, below the 20-job Free limit | the cap is not reached by this run alone; start delay therefore comes from other runs sharing the account's slots, runner provisioning, or workflow `needs` ordering | INFERRED |
| Clinic run 52288441727: `integration 1/4` started 477 s after run start for a 316 s job | same pattern at smaller scale | MEASURED |
| Account-level contention | 5 Clinic runs in flight + 3 Marketplace queued at the sample time, on one account for all repos (GitHub Free: 20 concurrent jobs, 5 macOS). The exact job count in flight was not measured | INFERRED |

The `needs` graph was not read for this document (CODE-READ pending), so a share of start delay may be intended serialization. UNVERIFIED split.

## 5. Redundant builds and deploys (MEASURED; corrected 2026-12-28 by Q-458)

| Check | Marketplace | Clinic |
|---|---|---|
| Shas with more than one `ci` run (of 100) | 0 | 4 shas, 5 extra `CI test` runs. All 5 are new runs (`run_attempt` 1, event `pull_request`) fired by `reopened` on the unchanged head; none is a rerun of the earlier failed run. Run ids per PR: 906: 52265618805 then 52269590532; 907: 52265693379 then 52276399504; 908: 52266976954, 52269615715, 52273934828; 911: 52267056805 then 52270834855 |
| Cancelled `ci` runs (of 100) | 15 (superseded-run cancellation working) | 9 |
| `Deploy to kx-test` (Marketplace, last 20 runs, all created in the window) | 11 success, 1 failure, 7 skipped, 1 queued; non-skipped duration median about 849 s, p90 about 977 s (n=12); trigger `workflow_run` | not applicable |
| Deploys of the same sha | **No duplicate deploy.** `headSha` is the main tip at trigger time, not the built commit (the workflow comment says so; `run-name` / `display_title` carries the built commit). Run `head_sha` `43173168` covers three Deploy runs that built three different commits: 52220296740 (built `1e507572`, skipped), 52220589243 (built `87c9599f`, success, 776 s), 52222594721 (built `43173168`, success, 848 s). Each built commit was deployed once or skipped once; the three runs are real deploys of different merges, serialised | none |
| Real duplicate trigger (skipped first run) | **2 skipped Deploy runs from attempt-1 CI failures**, each at most 1 s and no deploy: 52226757759 (`bc2f8d0a`; CI 52223942794 attempt 1 failed 04:47:45Z, attempt 2 passed 04:57:33Z, deploy 52227900495 success 970 s) and 52183062570 (`7d37e0f9`, 27 Dec; CI 52179111446 attempt 1 failed 22:44:01Z, attempt 2 passed 23:17:54Z, deploy 52186994205 success 638 s). Not all skipped runs are failures: 52220296740 was created 2 s after CI 52219115757 on `1e507572` was cancelled (03:54:58Z) | none |
| Clinic `Deploy to AWS` | no run in the window; latest of 20 listed is 24 Dec 2026 (manual workflow_dispatch workflow) | no 24 h data |

The `Deploy to kx-test` queue number is a run-level 0 s median with one outlier of 1,542 s (re-run, same reading as section 3, INFERRED). Deploy time is dominated by the work inside the job (image build/push, roll), not by waiting.

Clinic trigger evidence: `gh api repos/mshall/kiorly-clinic/issues/<pr>/events` shows a `closed` then a `reopened` on PRs 906, 907, 908 (twice) and 911, 4 to 21 s apart; each `reopened` is followed 1 to 3 s later by a new `CI test` run and a new `pr-scope-guard` run. Every run's `triggering_actor` is `mshall`. Full table with timestamps and labels: `_docs/platform/Q458_CLINIC_RETRY_TRIGGERS_2026-12-28.md`. Retry guidance: `_docs/runbooks/CI_RETRY_GUIDANCE_2026-12-28.md`. No workflow edit, no rerun and no dispatch was made by Q-458; "deployed twice" is SUPERSEDED as waste.

## 6. Host versus CI: what the evidence supports

| Question | Answer | Label |
|---|---|---|
| Does the TEST host run CI? | No. CI jobs run on GitHub-hosted runners; the host `kx-test-host-0` (`t4g.medium`, 2 vCPU, 3,824 MB visible) is the deploy target | CODE-READ (`_docs/separation/C11_TEST_HOST_MEMORY_Q019_2026-12-28.md`) |
| Can an upgrade shorten run duration or queue? | Not by anything measured here: queue is 0 s at run level and the long tail is start delay plus serial jobs, none on the host | INFERRED |
| Where a host limit could matter | deploy duration (`Deploy to kx-test`, about 849 s median) and TEST availability/memory (earlier 564 to 615 MB free, below the 600 MB driver floor, 26 Dec) | MEASURED-EARLIER |

Host data needed to conclude a host problem (none collected here):
- CPU utilisation and CPU credit balance (t4g is burstable) per container and per deploy window.
- `MemAvailable`, per-container memory, OOM-kill counter, swap activity.
- Disk free and EBS IOPS/throughput during image pull.
- Container startup time and health-check time per deploy step.

Existing repo measurements (paths only, no host CPU or container-startup series exists):
- `_docs/separation/C11_TEST_HOST_MEMORY_Q019_2026-12-28.md` (instance type; CloudWatch holds only `AWS/EC2` and `AWS/EBS`, no memory agent; free memory last 24 h UNVERIFIED; earlier 564 to 615 MB)
- `_docs/separation/TEST_TWO_SERVICE_HEALTH_READONLY_2026-12-28.md` (public GET health only; container start UNVERIFIED)
- `_docs/ci/CI_QUEUE_MEASUREMENT_2026-12-27.md` (CI side baseline)
- `_docs/separation/BUSINESS_STANDALONE_TEST_WINDOW_W510_2026-12-25.md`, `_docs/runbooks/BUSINESS_ONLY_TEST_WINDOW_INPUTS_DRAFT.md` (window inputs)

## 7. Limits of this measurement

- 100-run list limit: Clinic covers 9.7 h, not a full 24 h. Marketplace covers 13.7 h.
- Timings use the last 30 completed runs; 4 runs inspected at job level; the sample is small and PR-heavy.
- No job `createdAt`: pure runner queue cannot be separated from `needs` waits.
- Account-wide in-flight job count was not collected (it needs one call per repo per workflow plus job lists, beyond the 20-call budget). The 20-job limit as bottleneck is INFERRED only.
- No host metric was read (no credential, no SSM, by design).

## 8. Recommendation

| Item | Value |
|---|---|
| Reconsider the TEST host upgrade because of CI slowness | **No.** No measured link between host size and CI queue or duration |
| Reconsider for TEST availability or deploy memory headroom | Separate question (Q-019): needs one host-side read first (memory, OOM, swap) |
| Cheapest next CI levers (zero spend) | serialise or skip stale deploys (design doc proposal 1); fewer failed-then-pass retries (fix flaky tests) and use `gh run rerun <id> --failed` for Clinic retries instead of close/reopen or empty push; review `needs` ordering and shard count in Marketplace (36 jobs, 105 to 111 runner-minutes per run) |
| Benefit of an upgrade (CI) | UNVERIFIED, expected near zero |
| Benefit of an upgrade (deploy time, TEST memory) | UNVERIFIED, needs the host data above |
| Cost of an upgrade | UNVERIFIED (placeholder: next instance size, monthly USD, taken from a priced quote, not estimated here) |
| Follow-up measurement | repeat with job-level data for 20 runs and a concurrent-jobs time series from the Actions usage view (founder-owned), plus one host-role read |

Evidence run ids: Marketplace `ci` 52243378069 to 52286168089 (attempt-2 outlier 52269042559); Clinic `CI test` 52266977270 to 52288441727 (attempt-2 outlier 52274280322); `Deploy to kx-test` 52213809584 to 52290868137. Raw JSON stayed in the session scratch folder (not committed).
