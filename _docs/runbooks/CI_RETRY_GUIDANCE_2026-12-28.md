# CI retry guidance for agents: Clinic `CI test` PR runs (28 Dec 2026)

Status: active guidance. Queue row Q-458 (D7 follow-up; design doc `_docs/platform/DEPLOY_DEDUPE_DESIGN_2026-12-28.md` section 4 option A). Scope: a failed pull-request run of Clinic `CI test` (workflow id 420599979). The same rule applies to any failed PR check you own; a repository's stricter policy wins. No workflow edit, no rerun and no dispatch was made when writing this guidance.

## Rule

1. **Retry the same run, once.**
   ```
   gh run rerun <run-id> --failed --repo mshall/kiorly-clinic
   ```
   The run id is in the run URL `https://github.com/mshall/kiorly-clinic/actions/runs/<run-id>` or from `gh pr checks <pr> --repo mshall/kiorly-clinic`. `--failed` reruns only the failed jobs and their dependants in the same run: the run id stays the same, `run_attempt` becomes 2 on the first rerun, `createdAt` stays and the green jobs are not repeated. The run must be completed first; `gh` refuses to rerun a run that is still in progress (earlier MEASURED note: `_docs/agent-knowledge/w116.md`). CODE_READ of `gh run rerun --help`, confirmed by the earlier PR runs cited in `_docs/agent-knowledge/w111.md` and `w137.md`.
2. **Do not retry by closing and reopening the PR.** `reopened` is a workflow trigger in Clinic `ci-test.yml` (and `pr-scope-guard.yml`). Closing and reopening creates a brand-new run (`run_attempt` 1, event `pull_request`) of every job on the unchanged head SHA; it does not re-use the failed run. The closed event itself starts nothing. This was MEASURED on 28 Dec 2026: 5 reopen events on 4 PRs each produced a fresh `CI test` run and a fresh `pr-scope-guard` run within 1 to 3 seconds (table in `_docs/platform/Q458_CLINIC_RETRY_TRIGGERS_2026-12-28.md`).
3. **Do not push an empty commit and do not dispatch a new run to get a retry.** An empty commit changes the head SHA and invalidates every existing result and review bound to it; a fresh `pull_request` event starts every job again. Neither is a rerun.
4. **Read the red job before rerunning.** Open the failing job/step (for example `gh run view <run-id> --repo mshall/kiorly-clinic --json jobs`). If the failure is your code or test, push the fix. A rerun is for a known infrastructure or flake cause, and only ONCE per run (standing rule `_docs/agent-onboarding/08-CI-CD-AND-RELEASES.md`: "Rerun a failed PR job ONCE for a Docker pull-rate-limit failure; never rerun or cancel main push runs"). A second red attempt on the same code is a finding, not a rerun loop.
5. **Never** rerun or cancel a main push run, another agent's PR run without asking its author, or a run to make a red code failure disappear. Never weaken a gate, change a required check name, or use `[skip ci]` in a commit message as a retry (`[skip ci]` in a commit message also skips the PR run; Clinic uses the token in the squash/merge title only).
6. **No polling.** One `gh pr checks` per five minutes at most; no `gh run watch` loops (shared GitHub API budget, `_docs/agent-onboarding/08-CI-CD-AND-RELEASES.md`).

## Why: what the measured reopen did instead of a retry

| PR | Unchanged head | Close then reopen events (UTC, actor `mshall`) | Fresh `CI test` run (UTC) | Fresh `pr-scope-guard` run (UTC) | `CI test` result |
|---|---|---|---|---|---|
| 906 | `b6f24f52` | closed 09:48:50Z, reopened 09:48:55Z | 52269590532 (09:48:57Z) | 52269590566 (09:48:57Z) | success |
| 907 | `bf0f1127` | closed 10:30:53Z, reopened 10:31:14Z | 52276399504 (10:31:17Z) | 52276399296 (10:31:16Z) | success |
| 908 | `c19e46b0` | closed 09:49:00Z, reopened 09:49:05Z; closed 10:15:31Z, reopened 10:15:47Z | 52269615715 (09:49:07Z), 52273934828 (10:15:50Z) | 52269615619 (09:49:07Z), 52273934705 (10:15:50Z) | failure, then success |
| 911 | `0249c72f` | closed 09:56:43Z, reopened 09:56:47Z | 52270834855 (09:56:49Z) | 52270834871 (09:56:49Z) | success |

All follow-up `CI test` runs: `run_attempt` 1, event `pull_request`, `triggering_actor` `mshall`, created 1 to 3 seconds after `reopened`. Every earlier failed run stays failed; every job ran again from the start. The trigger is correct for a PR that was genuinely closed and reopened; it is not a retry button. Full run ids, the 09:24Z to 10:31Z Clinic timeline and evidence labels are in `_docs/platform/Q458_CLINIC_RETRY_TRIGGERS_2026-12-28.md`.

## What to do when a required Clinic PR check is red

1. Confirm the run is completed and read the failed job step. If the failure is not infrastructure or flake, fix the code or test and push a real commit.
2. If it is a known infrastructure/flake failure, rerun the same run once: `gh run rerun <run-id> --failed --repo mshall/kiorly-clinic`.
3. Let the same run finish attempt 2. The aggregate `CI test` and `ci-required` checks report on that run in the normal way; no check name changes, no new run is created.
4. If attempt 2 is red for the same reason, stop: record the failure (job, step, run id, attempt) and diagnose. Do not close/reopen, push an empty commit or rerun in a loop.

## Limits

- Q-458 did not run `gh run rerun`; executing the guidance is a normal author action on an author's own PR. The measured evidence is that reopening caused fresh runs; the rerun's same-run behaviour is from `gh run rerun --help` (CODE_READ) and earlier measured agent notes, not from a rerun executed for this row.
- The measured sample is the 4 Clinic PRs and 9 + 9 runs on 28 Dec 2026 from D7 (`_docs/platform/D7_CI_QUEUE_MEASUREMENT_2026-12-28.md` section 5, corrected). No workflow file was changed.
