# Q-458: Clinic CI second-run triggers and Marketplace skipped-deploy evidence (28 Dec 2026)

Queue row Q-458 (risk 1, docs plus read-only measure; coordinator ORDER queue-refill-1 `2026-12-28T1935Z` item 6). Read-only measurement of GitHub Actions data already recorded by the runs. No workflow edit, no rerun, no dispatch, no deploy was made for this note.

Measured 2026-12-28 19:44Z to 19:56Z via `gh api` against `mshall/kiorly-clinic` and `mshall/kiorly-marketplace`. Workflow files were read (CODE_READ) from Clinic `origin/main` after the Q-458 claim; Marketplace `deploy-kx-test.yml` was read through the contents API at `main`.
Labels: **MEASURED** (GitHub API JSON), **CODE_READ** (file read), **INFERRED**, **UNVERIFIED**.

## 1. Result

| Question | Answer | Label |
|---|---|---|
| Trigger of the Clinic follow-up `CI test` runs | **`reopened`** (`pull_request` event). Every follow-up run was created 1 to 3 seconds after a `reopened` event on its PR, on the same head sha; every run is `run_attempt` 1, event `pull_request` | MEASURED |
| Who triggered | PR event actor `mshall`; run `triggering_actor` = `mshall` on all 9 `CI test` runs and all 9 `pr-scope-guard` runs; `actor` = `mshall` on the 9 `CI test` runs | MEASURED (GitHub login only; human versus automation behind the shared `mshall` account is UNVERIFIED) |
| Did `closed` start a run | No. Each `closed` precedes its `reopened` by 4 to 21 seconds and no run on that head sha exists in that gap. `ci-test.yml` triggers on `opened, synchronize, reopened` only; `pr-scope-guard.yml` is the only other Clinic workflow whose trigger includes `reopened`, and it also started fresh runs at the same second | MEASURED + CODE_READ |
| How many follow-up runs | **5 `CI test` follow-up runs** (4 success, 1 failure) on 4 PRs from 5 reopen events. Adding the parallel `pr-scope-guard` workflow gives 5 more, 10 follow-up runs in all. Q-458 and the design doc say "8 second runs"; the API does not reproduce that number: these 4 shas have 9 `CI test` runs in total (4 initial + 5 follow-up) and 9 `pr-scope-guard` runs (4 + 5) | MEASURED |
| `gh run rerun <id> --failed` as the retry | Same run, attempt 2, only failed jobs and their dependants (`gh run rerun --help`, CODE_READ). Guidance published at `_docs/runbooks/CI_RETRY_GUIDANCE_2026-12-28.md`; Q-458 itself ran no rerun | CODE_READ (guidance); the option was NOT executed by Q-458 |

## 2. Clinic trigger table (4 PRs, 9 `CI test` runs)

PRs mapped from the four head branches in the D7 evidence list through `gh pr list --head <branch> --state all`. All four PRs are MERGED docs PRs: 906, 907, 908, 911. `opened` for the initial run is INFERRED (PR `createdAt` is 2 to 3 seconds earlier and the workflow lists `opened`; the issue-events payload does not repeat the `opened` event). Everything in the "follow-up" rows is MEASURED.

| PR | Head sha | Role | `CI test` run | Created UTC | Conclusion | `run_attempt` / event / `triggering_actor` | PR event immediately before | Gap | Label |
|---|---|---|---|---|---|---|---|---|---|
| 906 | `b6f24f52` | initial | 52265618805 | 09:24:36Z | failure | 1 / pull_request / mshall | PR created 09:24:33Z | 3 s after create | MEASURED run; opened INFERRED |
| 906 | `b6f24f52` | follow-up | 52269590532 | 09:48:57Z | success | 1 / pull_request / mshall | closed 09:48:50Z, **reopened 09:48:55Z** (actor mshall) | **2 s after reopened** | MEASURED |
| 907 | `bf0f1127` | initial | 52265693379 | 09:25:03Z | failure | 1 / pull_request / mshall | PR created 09:25:00Z | 3 s after create | MEASURED run; opened INFERRED |
| 907 | `bf0f1127` | follow-up | 52276399504 | 10:31:17Z | success | 1 / pull_request / mshall | closed 10:30:53Z, **reopened 10:31:14Z** (actor mshall) | **3 s after reopened** | MEASURED |
| 908 | `c19e46b0` | initial | 52266976954 | 09:32:46Z | failure | 1 / pull_request / mshall | PR created 09:32:43Z | 3 s after create | MEASURED run; opened INFERRED |
| 908 | `c19e46b0` | follow-up 1 | 52269615715 | 09:49:07Z | failure | 1 / pull_request / mshall | closed 09:49:00Z, **reopened 09:49:05Z** (actor mshall) | **2 s after reopened** | MEASURED |
| 908 | `c19e46b0` | follow-up 2 | 52273934828 | 10:15:50Z | success | 1 / pull_request / mshall | closed 10:15:31Z, **reopened 10:15:47Z** (actor mshall) | **3 s after reopened** | MEASURED |
| 911 | `0249c72f` | initial | 52267056805 | 09:33:17Z | failure | 1 / pull_request / mshall | PR created 09:33:14Z | 3 s after create | MEASURED run; opened INFERRED |
| 911 | `0249c72f` | follow-up | 52270834855 | 09:56:49Z | success | 1 / pull_request / mshall | closed 09:56:43Z, **reopened 09:56:47Z** (actor mshall) | **2 s after reopened** | MEASURED |

Each PR's full `CI test` history was read with `actions/workflows/420599979/runs?branch=<branch>`: exactly the runs above, none missing or cancelled. `gh api repos/mshall/kiorly-clinic/issues/<pr>/events --paginate` returned only these state events (all actors `mshall`):

| PR | Closed UTC | Reopened UTC | Merged UTC |
|---|---|---|---|
| 906 | 09:48:50Z | 09:48:55Z | 10:15:43Z |
| 907 | 10:30:53Z | 10:31:14Z | 11:15:17Z |
| 908 | 09:49:00Z, 10:15:31Z | 09:49:05Z, 10:15:47Z | 10:34:37Z |
| 911 | 09:56:43Z | 09:56:47Z | 10:15:47Z |

## 3. The parallel `pr-scope-guard` runs confirm the same reopen trigger

`pr-scope-guard.yml` has `pull_request.types: [opened, synchronize, reopened, edited]`; `ci-test.yml` has `[opened, synchronize, reopened]`. For every reopen event both workflows started a new run within the same second or one second apart. All are `run_attempt` 1, event `pull_request`, `triggering_actor` `mshall`, conclusion success (MEASURED).

| PR | Initial run (UTC) | Follow-up run 1 (UTC) | Follow-up run 2 (UTC) |
|---|---|---|---|
| 906 | 52265618890 (09:24:36Z) | 52269590566 (09:48:57Z) | not applicable |
| 907 | 52265693374 (09:25:03Z) | 52276399296 (10:31:16Z) | not applicable |
| 908 | 52266976773 (09:32:46Z) | 52269615619 (09:49:07Z) | 52273934705 (10:15:50Z) |
| 911 | 52267056705 (09:33:17Z) | 52270834871 (09:56:49Z) | not applicable |

## 4. Workflow code read

- Clinic `.github/workflows/ci-test.yml`: `on.pull_request.branches: [main]`, `types: [opened, synchronize, reopened]` (no `closed`). Concurrency group `ci-test-pr-<number>` for pull requests, `cancel-in-progress: true` for pull requests; this cancels a superseded in-flight run but cannot merge runs that are not concurrent. No `push` trigger. CODE_READ.
- Clinic `.github/workflows/pr-scope-guard.yml`: `types: [opened, synchronize, reopened, edited]`, concurrency group `pr-scope-guard-<number>`. It is the only other workflow file in Clinic `.github/workflows/` that mentions `reopened` (a grep of the tree at `origin/main`). CODE_READ.
- A rerun of a completed run is a different mechanism: `gh run rerun <run-id> --failed` re-executes only failed jobs and their dependencies in the same run (attempt 2) and does not create a new run; `--help` says "Rerun only failed jobs, including dependencies". `gh` refuses a rerun before the run completes (earlier MEASURED note, `_docs/agent-knowledge/w116.md`). CODE_READ + earlier MEASURED.
- Because each reopen created a new run (`run_attempt` 1, event `pull_request`), the earlier failed run stays failed and all jobs run from the start. The reopened trigger is correct for a PR that was genuinely closed and reopened; it is not a retry button.

## 5. Marketplace deploy evidence used to correct D7 section 5

Marketplace `deploy-kx-test.yml` (workflow id 443399334) at `main`: `run-name` carries the built commit as `Deploy to kx-test @ <workflow_run.head_sha> (ci push)`; the workflow comment states that a `workflow_run` run lists the main tip at trigger time as its `headSha` while the build uses `workflow_run.head_sha`. The `build-push` job `if` requires `github.event.workflow_run.conclusion == 'success'`, `head_branch == 'main'`, and event push or dispatch. CODE_READ.

`run.head_sha` below is the API run field; "built" is the commit in the run name (`display_title`). Durations are `updated_at - created_at` (second resolution).

| Deploy run | Conclusion | Created to updated (UTC) | Duration | `run.head_sha` | Built commit (run name) | Trigger CI run and its end |
|---|---|---|---|---|---|---|
| 52220296740 | skipped | 03:55:00Z to 03:55:01Z | 1 s | `43173168` | `1e507572` | CI 52219115757 on `1e507572` was **cancelled**, updated 03:54:58Z (+2 s) |
| 52220589243 | success | 03:57:31Z to 04:10:27Z | 776 s | `43173168` | `87c9599f` | CI 52217517041 on `87c9599f`, success, updated 03:57:29Z (+2 s) |
| 52222594721 | success | 04:14:01Z to 04:28:09Z | 848 s | `43173168` | `43173168` | CI 52220290256 on `43173168`, success, updated 04:14:00Z (+1 s) |
| 52226757759 | skipped | 04:47:47Z to 04:47:47Z | at most 1 s | `bc2f8d0a` | `bc2f8d0a` | CI 52223942794 **attempt 1 failure**, updated 04:47:45Z (+2 s) |
| 52227900495 | success | 04:57:35Z to 05:13:45Z | 970 s | `bc2f8d0a` | `bc2f8d0a` | CI 52223942794 **attempt 2 success**, updated 04:57:33Z (+2 s) |
| 52183062570 (27 Dec) | skipped | 22:44:02Z to 22:44:03Z | 1 s | `7d37e0f9` | `7d37e0f9` | CI 52179111446 **attempt 1 failure**, updated 22:44:01Z (+1 s) |
| 52186994205 (27 Dec) | success | 23:17:56Z to 23:28:34Z | 638 s | `7d37e0f9` | `7d37e0f9` | CI 52179111446 **attempt 2 success**, updated 23:17:54Z (+2 s) |

Findings (all MEASURED unless noted):

1. **No duplicate deploy.** Run `head_sha` `43173168` covers three Deploy runs that built three different commits: `1e507572` (52220296740, skipped), `87c9599f` (52220589243, success, 776 s) and `43173168` (52222594721, success, 848 s). Each built commit has at most one successful deploy and at most one skipped trigger. The three are runs for three different main commits (two deployed, one skipped because its CI was cancelled), serialised; none is a duplicate deploy of one commit. The "2 shas deployed twice, about 27 min wasted" reading is a `headSha` grouping artefact (grouping by the API `head_sha` instead of the built commit in the run name).
2. **Two skipped Deploy runs came from attempt-1 CI failures**: 52226757759 (`bc2f8d0a`; CI 52223942794 attempt 1 failed 04:47:45Z, attempt 2 passed 04:57:33Z, deploy 52227900495 success 970 s) and 52183062570 (`7d37e0f9` on 27 Dec: CI 52179111446 attempt 1 failed 22:44:01Z, attempt 2 passed 23:17:54Z, deploy 52186994205 success 638 s). Each skipped run cost at most 1 second; no image was built and nothing deployed.
3. **Not every skipped Deploy run is an attempt-1 failure.** 52220296740 (built `1e507572`) was created 2 s after CI run 52219115757 on `1e507572` was cancelled at 03:54:58Z, while a newer main commit (`43173168`) had arrived at 03:54:56Z; the run was skipped in 1 s. Skipped runs therefore follow any non-success CI completion; the attempt-1-failure class is the two runs in item 2. A full attribution of every skipped Deploy run in the window was not measured here.
4. Stale-deploy gap of the design doc (a late re-run of an older commit deploying over a newer one) is unchanged: CODE_READ + INFERRED there, not observed in this sample.

## 6. Method and limits

- Clinic: `gh api repos/mshall/kiorly-clinic/actions/runs/<id>` for the 9 run ids in D7; `gh api repos/mshall/kiorly-clinic/issues/<pr>/events --paginate` for PRs 906, 907, 908, 911; `gh api -X GET repos/mshall/kiorly-clinic/actions/workflows/420599979/runs -f branch=<branch> -f per_page=50`; `gh api -X GET repos/mshall/kiorly-clinic/actions/runs -f head_sha=<sha> -f per_page=100`; repo `git grep reopened .github/workflows`.
- Marketplace: `gh api repos/mshall/kiorly-marketplace/actions/runs/<id>` for the 7 Deploy runs above; `actions/runs/52223942794/attempts/1` and `actions/runs/52179111446/attempts/1` for the attempt-1 conclusions; `actions/workflows/443399334/runs?created=2026-12-27T22:00:00Z..2026-12-28T12:01:00Z&per_page=100` for the Deploy list; `actions/runs?head_sha=<sha>` for CI run 52219115757. The current workflow file was read through the contents API.
- Limits: only the named runs and PRs were inspected individually; GitHub timestamps have one-second resolution, so "at most 1 s" covers a zero difference; whether a human or a script operated the shared `mshall` login is not exposed by these fields (UNVERIFIED). No rerun, workflow dispatch, workflow edit or deploy was made; Q-458 is documentation and read-only measurement only.
