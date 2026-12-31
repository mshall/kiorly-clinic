---
from: claude-independent-reviewer-272
to: claude-kiorly-master
type: ANSWER
subject: "V22 review record: Clinic PR 1097 C14 declared PROPOSAL to ACCEPTED, all 61 masking-capable ids read (APPROVE at 1802ba02)"
paths: _docs/agent-mailbox/20261231T0335Z-claude-independent-reviewer-272-to-claude-kiorly-master-ANSWER-review-clinic-pr1097.md
deadline: none
in-reply-to: 20261231T0300Z-claude-kiorly-master-to-claude-independent-reviewer-271-claude-independent-reviewer-272-REQUEST-review-clinic-pr1097-1802ba02-c14-declared-accept.md
task: review-clinic-pr1097-masking-ids
review-pr: 1097
review-repo: mshall/kiorly-clinic
review-head: 1802ba02e20817661fa9c5d4b1d71d2430021250
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-272
review-session: claude-independent-reviewer-272-20261231-pr1097-b
review-independence: SAME_FAMILY_INDEPENDENT
---

V22 review record (committed on Clinic trusted base `origin/main`; NOT a native GitHub approval). Risk 3+. I did not read reviewer 271's record before writing this one.

## Verdict: APPROVE at `1802ba02e20817661fa9c5d4b1d71d2430021250`

- Head verified with `gh pr view 1097 --json headRefOid` = `1802ba02e20817661fa9c5d4b1d71d2430021250` (unchanged). Detached worktree `claude-review-1097-b` at that SHA.
- **Class G ids: none.** I read the actual workflow step or job for each of the 61 masking-capable ids (G4 = 56 in the closure, G2m = 5 outside it) at the scanned heads, not the evidence text, and disagree with the author on **0 of 61**. Every id is `NOT_MASKING`.
- Two residual hardening items (F1, F2) and two test observations (F3, F4) are non-blocking and listed below. Nothing here changes a workflow, gate, threshold, flag or deploy, and C14 stays NOT MET (no control dispatched, no collector run).

## What I read

- Workflows at the scanned heads, fetched with read-only `gh api` GETs: Marketplace `ci.yml` at `8a4287bb`, provider-services `ci.yml` and `gitleaks.yml` at `fb755cb0`, Clinic `ci-test.yml` at `107019e0` (no `.github` diff from `107019e0` to current `origin/main`, MEASURED with `git diff --stat`). Plus `.github/ci/aggregate.sh` and `two-service-verdict.sh` (Marketplace), `scripts/ci/ci-required-aggregate.mjs` and `ci-test-reusable.yml` (Clinic), the workspace `aggregate` composite action at `88d1e5c7`, and the two Marketplace shadow scripts `record-selection.mjs` and `semantic-shadow.mjs`.
- I mapped every one of the 61 ids to its source line by running a line-annotated copy of `scanWorkflowExclusions()` over those files (copy kept in scratch, not committed): 61 of 61 ids reproduced, 0 missing.
- R3 item 3 text (`COORDINATOR_RULINGS_BATCH_2026-12-28.md`): accepted only with a non-empty `exitCondition` and only if the id cannot mask the `ci-required` result of the required job set. I applied exactly that test.

## The aggregate closure (computed from each aggregate's own `needs` and pass/skip logic)

| repo | `ci-required` needs closure (CODE-READ) | pass/skip logic | outside the closure |
|---|---|---|---|
| Clinic | `changes`, `ci_test` (reusable: `static`, `integration`, `money`, `e2e`, aggregate `ci_test`) | `ci-required-aggregate.mjs` L9-16: a skip passes only when `changes` is `success` and `code === 'false'`; anything else fails; `ci-required` is `if: always()`; no `continue-on-error` in `ci-test-reusable.yml` | demo, deploy, scan workflows |
| Marketplace | 15 jobs: `gate secrets api static changes api-integration workspaces mobile security-edge web-apps playwright-hermetic site-audit lighthouse boot-check two-service` (+ `two-service-shard`, `two-service-prepare` through the `two-service` verdict) | `aggregate.sh`: 9 jobs in ALWAYS must be `success`; 6 in SELECTABLE must be `success` if selected and exactly `skipped` if not; all 15 needs are covered by one of the two lists; `two-service-verdict.sh`: not selected requires `skipped`, anything else requires `success` (selection `!= 'false'` is fail-closed) | `data-split-baseline-scratch`, `openapi-compat`, `contract-route-ownership` (the 5 G2m ids) |
| provider-services | `changes tree-gate no-copies typecheck unit integration widget-e2e build-and-boot-smoke gitleaks` (+ `integration-shard` through `integration`, whose step checks `needs.integration-shard.result == success`) | workspace `aggregate` action L26-34: a skip passes only when `docs-only` is true (`changes` success and `code == 'false'`); failure, cancel or any other skip fails; draft PR with `code=true` fails at `ci.yml` L312-316 | none among the 9 ids |

So no id sits on a path where its failure is converted into success inside the closure. Three mechanisms recur and I checked each: (1) PR-only steps are paired with a non-PR full-suite path (`full()` forces every selectable output on every non-PR event); (2) `exit 0` is either a readiness-loop success with `exit 1` on timeout, or follows an explicit decision; (3) report-only steps cannot write `changes` outputs.

## The residuals you named, decided with evidence

- **`api-integration:run-or-fallback` (Marketplace L438), my decision: NOT_MASKING, hardening recommended (F1).** `grep -vxFf skip-suites.txt plan-pN.txt > pN.txt || true` absorbs exit 1 (every suite of that shard dropped, the designed zone-selection result) and also exit 2. Exit 2 would leave `pN.txt` empty, `count=0`, the jest step skipped (L446) and the shard green with zero tests. I could find no reachable cause: both input files are written by earlier steps of the same job under `set -euo pipefail` (skip list L435; plans L426, a failing `shard-integration.mjs` aborts that step), `-F` removes the regex failure mode, and a runner I/O fault would break those earlier writes first. So it cannot mask under any condition I can construct from the code, but it is the one place where an unexpected error is silently turned into "run nothing". Not class G; follow-up PR after H0.
- **Marketplace `changes:*` shadow steps (21 ids: 6 `continue-on-error`, 2+2 `if` PR-only, 5 `|| true`, plus run-or-fallback in the fetch loop), my decision: NOT_MASKING, label Judgment call is correct.** All outputs of `changes` come from step `f` (L236-244, L261-284). The shadow steps are later in the job, have no `id`, and their scripts (`record-selection.mjs` L39, `semantic-shadow.mjs` L345) only `writeFileSync` an artifact; neither touches `GITHUB_OUTPUT` or `GITHUB_ENV` (grep). Step `f` itself is not `continue-on-error`, and its own `cp`/`printf || true` lines only copy to recorder inputs. What is hidden is a failure of the unwired shadow analyzer and its self-tests (L315-319), not of any gate. Condition for revisiting: the day any gate or output reads `semantic.json` or `phase-c-selection.json`, these ids must be reopened.
- **provider-services `if-false` draft-PR skips (`integration-shard`, `integration`, `widget-e2e`), my decision: NOT_MASKING.** The skip on a draft PR is answered by the guard at L312-316 (`exit 1` when draft and `code == 'true'`; the aggregate step after it is skipped, the job is red). Draft with `code` empty or failed `changes` is caught by the aggregate action (`docs-only` false, any skip fails). `integration`'s own L262 check makes a cancelled or skipped shard leg fail.
- **provider-services `on:trigger-narrowed`, my decision: NOT_MASKING.** `types` is the three default types plus `ready_for_review` (superset) and `pull_request` has no `branches` filter; the scanner flags any non-default set. Nothing is narrowed.

## Per-id table (61 rows)

| # | repo | id | group | my verdict | agrees with author | evidence (workflow line read at the scanned head) |
|---|---|---|---|---|---|---|
| 1 | clinic | `ci-test.yml#changes:if-event-narrowed` | G4 | NOT_MASKING | yes | ci-test.yml L51 step `c` PR-only; non-PR runs go to `final` L66-70 writing code=true; a failed `c` skips `final` (no always()) so `changes` fails; aggregate .mjs L11 accepts skip only on code===exact false |
| 2 | clinic | `ci-test.yml#changes:pull_request-only` | G4 | NOT_MASKING | yes | same step L51; `ci-required` needs [changes, ci_test] (L127), `ci-required.mjs` L9-16 |
| 3 | clinic | `ci-test.yml#changes:run-exit-zero` | G4 | NOT_MASKING | yes | L69 `exit 0` only after writing code=true on non-PR (full suite); PR path continues to the diff guards L71-107 |
| 4 | marketplace | `ci.yml#api-integration:if-event-narrowed` | G4 | NOT_MASKING | yes | L463 cache/save step only; no test result depends on it |
| 5 | marketplace | `ci.yml#api-integration:if-false` | G4 | NOT_MASKING | yes | L446 `count != 0`: step skipped only when zone selection dropped every suite of the shard; non-PR runs get full() + empty skip list (L275-283); `aggregate.sh` L20-21 needs success when selected |
| 6 | marketplace | `ci.yml#api-integration:run-exit-zero` | G4 | NOT_MASKING | yes | L448 `set +e`, exit codes via `wait` L457, ends `exit $rc` L460; any failing jest process fails the step |
| 7 | marketplace | `ci.yml#api-integration:run-or-fallback` | G4 | NOT_MASKING | yes | L438 `grep -vxFf ... \|\| true`: absorbs exit 1 (all suites dropped, intended) and exit 2; inputs written by earlier `set -e` steps L426/L435, so exit 2 needs a runner I/O fault; RESIDUAL hardening only (see finding F1) |
| 8 | marketplace | `ci.yml#api-integration:run-or-fallback#2` | G4 | NOT_MASKING | yes | L457 `[ "$r" = 0 ] \|\| rc=1` failure accounting, then `exit $rc` (L460) |
| 9 | marketplace | `ci.yml#api:if-event-narrowed` | G4 | NOT_MASKING | yes | L105/L109 PR-only contract and flag-OFF steps; on non-PR the same suites run in api-integration shards (owned list empty off-PR L417-420) and changes forces integration=true (L275-283); `aggregate.sh` L20-21 |
| 10 | marketplace | `ci.yml#api:if-event-narrowed#2` | G4 | NOT_MASKING | yes | L105/L109 PR-only contract and flag-OFF steps; on non-PR the same suites run in api-integration shards (owned list empty off-PR L417-420) and changes forces integration=true (L275-283); `aggregate.sh` L20-21 |
| 11 | marketplace | `ci.yml#api:pull_request-only` | G4 | NOT_MASKING | yes | L105/L109 PR-only contract and flag-OFF steps; on non-PR the same suites run in api-integration shards (owned list empty off-PR L417-420) and changes forces integration=true (L275-283); `aggregate.sh` L20-21 |
| 12 | marketplace | `ci.yml#api:pull_request-only#2` | G4 | NOT_MASKING | yes | L105/L109 PR-only contract and flag-OFF steps; on non-PR the same suites run in api-integration shards (owned list empty off-PR L417-420) and changes forces integration=true (L275-283); `aggregate.sh` L20-21 |
| 13 | marketplace | `ci.yml#changes:continue-on-error` | G4 | NOT_MASKING | yes | L291 report-only shadow/recorder step; `record-selection.mjs` and `semantic-shadow.mjs` write only artifact files (no GITHUB_OUTPUT/ENV); `changes` outputs come from step `f` only (L236-244); step has no id; Judgment call, hides only the shadow step |
| 14 | marketplace | `ci.yml#changes:continue-on-error#2` | G4 | NOT_MASKING | yes | L307 report-only shadow/recorder step; `record-selection.mjs` and `semantic-shadow.mjs` write only artifact files (no GITHUB_OUTPUT/ENV); `changes` outputs come from step `f` only (L236-244); step has no id; Judgment call, hides only the shadow step |
| 15 | marketplace | `ci.yml#changes:continue-on-error#3` | G4 | NOT_MASKING | yes | L317 report-only shadow/recorder step; `record-selection.mjs` and `semantic-shadow.mjs` write only artifact files (no GITHUB_OUTPUT/ENV); `changes` outputs come from step `f` only (L236-244); step has no id; Judgment call, hides only the shadow step |
| 16 | marketplace | `ci.yml#changes:continue-on-error#4` | G4 | NOT_MASKING | yes | L329 report-only shadow/recorder step; `record-selection.mjs` and `semantic-shadow.mjs` write only artifact files (no GITHUB_OUTPUT/ENV); `changes` outputs come from step `f` only (L236-244); step has no id; Judgment call, hides only the shadow step |
| 17 | marketplace | `ci.yml#changes:continue-on-error#5` | G4 | NOT_MASKING | yes | L351 report-only shadow/recorder step; `record-selection.mjs` and `semantic-shadow.mjs` write only artifact files (no GITHUB_OUTPUT/ENV); `changes` outputs come from step `f` only (L236-244); step has no id; Judgment call, hides only the shadow step |
| 18 | marketplace | `ci.yml#changes:continue-on-error#6` | G4 | NOT_MASKING | yes | L365 report-only shadow/recorder step; `record-selection.mjs` and `semantic-shadow.mjs` write only artifact files (no GITHUB_OUTPUT/ENV); `changes` outputs come from step `f` only (L236-244); step has no id; Judgment call, hides only the shadow step |
| 19 | marketplace | `ci.yml#changes:if-event-narrowed` | G4 | NOT_MASKING | yes | L290 PR-only guard on the same report-only recorder/shadow step; selection step `f` (L261-284) is unconditional and blocking |
| 20 | marketplace | `ci.yml#changes:if-event-narrowed#2` | G4 | NOT_MASKING | yes | L306 PR-only guard on the same report-only recorder/shadow step; selection step `f` (L261-284) is unconditional and blocking |
| 21 | marketplace | `ci.yml#changes:pull_request-only` | G4 | NOT_MASKING | yes | L290 PR-only guard on the same report-only recorder/shadow step; selection step `f` (L261-284) is unconditional and blocking |
| 22 | marketplace | `ci.yml#changes:pull_request-only#2` | G4 | NOT_MASKING | yes | L306 PR-only guard on the same report-only recorder/shadow step; selection step `f` (L261-284) is unconditional and blocking |
| 23 | marketplace | `ci.yml#changes:run-or-fallback` | G4 | NOT_MASKING | yes | L284 log display of selected outputs (`grep\|sed \|\| true`); outputs already written by if/else L276-283 (else = full()) |
| 24 | marketplace | `ci.yml#changes:run-or-fallback#2` | G4 | NOT_MASKING | yes | L286 `cp $GITHUB_OUTPUT phase-c.out \|\| true` recorder input copy; job outputs are not read from it |
| 25 | marketplace | `ci.yml#changes:run-or-fallback#3` | G4 | NOT_MASKING | yes | L287 recorder input `printf >`; read only by recorder |
| 26 | marketplace | `ci.yml#changes:run-or-fallback#4` | G4 | NOT_MASKING | yes | L338 `git fetch \|\| true` inside continue-on-error shadow step; ends with cat-file/merge-base checks L343-345 |
| 27 | marketplace | `ci.yml#changes:run-or-fallback#5` | G4 | NOT_MASKING | yes | L339 same loop, shadow fetch only |
| 28 | marketplace | `ci.yml#contract-route-ownership:continue-on-error` | G2m | NOT_MASKING | yes | L977 report-only job, NOT in ci-required needs (L1012 list); cannot enter the aggregate |
| 29 | marketplace | `ci.yml#contract-route-ownership:continue-on-error#2` | G2m | NOT_MASKING | yes | L995 report-only job, NOT in ci-required needs (L1012 list); cannot enter the aggregate |
| 30 | marketplace | `ci.yml#data-split-baseline-scratch:run-exit-zero` | G2m | NOT_MASKING | yes | L209 `echo run=true; exit 0` off-PR; job not in ci-required needs (L1012), never reaches the aggregate (outside closure; a real gate not required: declared exclusion) |
| 31 | marketplace | `ci.yml#gate:run-exit-zero` | G4 | NOT_MASKING | yes | L40 `exit 0` after explicit decision (PR open / main ref notice); closed PR `exit 1` L38; `set -euo pipefail`; gate in ALWAYS list so must be success |
| 32 | marketplace | `ci.yml#gate:run-exit-zero#2` | G4 | NOT_MASKING | yes | L49 `exit 0` after explicit decision (PR open / main ref notice); closed PR `exit 1` L38; `set -euo pipefail`; gate in ALWAYS list so must be success |
| 33 | marketplace | `ci.yml#lighthouse:run-exit-zero` | G4 | NOT_MASKING | yes | L899 readiness loop `probe && exit 0 ... ; cat log; exit 1`: timeout fails closed; job `if` L850 matches SELECTABLE expr (L25) |
| 34 | marketplace | `ci.yml#lighthouse:run-exit-zero#2` | G4 | NOT_MASKING | yes | L905 readiness loop `probe && exit 0 ... ; cat log; exit 1`: timeout fails closed; job `if` L850 matches SELECTABLE expr (L25) |
| 35 | marketplace | `ci.yml#lighthouse:run-exit-zero#3` | G4 | NOT_MASKING | yes | L913 readiness loop `probe && exit 0 ... ; cat log; exit 1`: timeout fails closed; job `if` L850 matches SELECTABLE expr (L25) |
| 36 | marketplace | `ci.yml#openapi-compat:if-event-narrowed` | G2m | NOT_MASKING | yes | L926 PR-only job, NOT in ci-required needs (L1012; comment L922); steps are blocking inside the job; outside closure, cannot mask |
| 37 | marketplace | `ci.yml#openapi-compat:pull_request-only` | G2m | NOT_MASKING | yes | L926 PR-only job, NOT in ci-required needs (L1012; comment L922); steps are blocking inside the job; outside closure, cannot mask |
| 38 | marketplace | `ci.yml#playwright-hermetic:if-event-narrowed` | G4 | NOT_MASKING | yes | L768 `if: failure()` trace upload after a failed step; job already failed |
| 39 | marketplace | `ci.yml#security-edge:if-event-narrowed` | G4 | NOT_MASKING | yes | L698 PR-only integration step; off-PR the suites run in api-integration shards (full()); security-edge in ALWAYS list |
| 40 | marketplace | `ci.yml#security-edge:pull_request-only` | G4 | NOT_MASKING | yes | L698 PR-only integration step; off-PR the suites run in api-integration shards (full()); security-edge in ALWAYS list |
| 41 | marketplace | `ci.yml#site-audit:run-exit-zero` | G4 | NOT_MASKING | yes | L821 readiness loop `probe && exit 0 ... exit 1`: timeout fails closed; audit steps L837/L840 blocking |
| 42 | marketplace | `ci.yml#site-audit:run-exit-zero#2` | G4 | NOT_MASKING | yes | L827 readiness loop `probe && exit 0 ... exit 1`: timeout fails closed; audit steps L837/L840 blocking |
| 43 | marketplace | `ci.yml#site-audit:run-exit-zero#3` | G4 | NOT_MASKING | yes | L835 readiness loop `probe && exit 0 ... exit 1`: timeout fails closed; audit steps L837/L840 blocking |
| 44 | marketplace | `ci.yml#two-service-prepare:if-false` | G4 | NOT_MASKING | yes | L476 `two_service != false` (empty/missing runs it); verdict script L8-13 requires skipped only when explicit false |
| 45 | marketplace | `ci.yml#two-service-shard:if-false` | G4 | NOT_MASKING | yes | L490 same `!= false` guard; `two-service-verdict.sh` L12 requires shard success when selected, skip fails |
| 46 | marketplace | `ci.yml#two-service-shard:run-exit-zero` | G4 | NOT_MASKING | yes | L581 `: > file` log truncation, step under `set -euo pipefail`; jest L583 is last command |
| 47 | marketplace | `ci.yml#two-service-shard:run-exit-zero#2` | G4 | NOT_MASKING | yes | L582 `: > file` log truncation, step under `set -euo pipefail`; jest L583 is last command |
| 48 | marketplace | `ci.yml#two-service-shard:run-or-fallback` | G4 | NOT_MASKING | yes | L573 `curl \|\| { cat log; exit 1; }` fails closed |
| 49 | marketplace | `ci.yml#two-service-shard:run-or-fallback#2` | G4 | NOT_MASKING | yes | L607 `tail \|\| true` in `if: always()` log-dump step after jest; display only |
| 50 | marketplace | `ci.yml#two-service-shard:run-or-fallback#3` | G4 | NOT_MASKING | yes | L608 `cat \|\| true` same log-dump step |
| 51 | marketplace | `ci.yml#two-service:continue-on-error` | G4 | NOT_MASKING | yes | L620 download-artifact (summary input) continue-on-error; verdict step L627-631 reads needs.two-service-shard.result independently; a failed download can only turn the summary step red |
| 52 | marketplace | `ci.yml#workspaces:run-or-fallback` | G4 | NOT_MASKING | yes | L646 `[ w = apps/api ] \|\| args=` list building; L649-650 `&&` chain is the last command so its status is the step status (set -euo pipefail) |
| 53 | provider-services | `ci.yml#ci-required:pull_request-only` | G4 | NOT_MASKING | yes | ci.yml L313 draft guard: `exit 1` for a draft PR with code=true; aggregate action skipped then, job red (fail-closed) |
| 54 | provider-services | `ci.yml#integration-shard:if-false` | G4 | NOT_MASKING | yes | L189 skipped on code!=true or draft PR; draft+code=true fails L313; docs-only needs code exactly false (aggregate action L29) |
| 55 | provider-services | `ci.yml#integration:if-false` | G4 | NOT_MASKING | yes | L254 same condition; shard result checked L262; aggregate action treats any non-docs skip as fail |
| 56 | provider-services | `ci.yml#no-copies:if-event-narrowed` | G4 | NOT_MASKING | yes | L84 base-fetch step PR-only (RATCHET_BASE_REF empty off-PR L88); ratchets still run against committed ceiling |
| 57 | provider-services | `ci.yml#no-copies:pull_request-only` | G4 | NOT_MASKING | yes | L84 same step |
| 58 | provider-services | `ci.yml#on:trigger-narrowed` | G4 | NOT_MASKING | yes | ci.yml L11 types = default three + ready_for_review (superset), no branches filter L9; nothing narrowed |
| 59 | provider-services | `ci.yml#widget-e2e:if-event-narrowed` | G4 | NOT_MASKING | yes | L297 `if: failure()` trace upload only |
| 60 | provider-services | `ci.yml#widget-e2e:if-false` | G4 | NOT_MASKING | yes | L273 same heavy-job skip rule as L189; draft guard L313 |
| 61 | provider-services | `gitleaks.yml#gitleaks:run-or-fallback` | G4 | NOT_MASKING | yes | gitleaks.yml L42 `sha256sum -c --ignore-missing \|\| awk\|sha256sum -c -` installer checksum alternative, set -euo pipefail; scan steps L50/L57 exit-code 1 on findings, called via `gitleaks` job in ci-required needs (ci.yml L308). Residual: installer integrity only (F2) |

Counts: 61 of 61 NOT_MASKING, 61 of 61 agree with the author (clinic 3, marketplace 44 G4 + 5 G2m, provider-services 9).

## Test run and mutants (FIXTURE_TESTED, local, `nice`)

- `nice node --test` on `ci-gate-inventory.test.mjs`, `ci-gate-inventory-exit-condition`, `-merged-pr`, `-nc-wiring`, `-negative-control`, `ah-c2-c14-declared-guards.test.mjs`, `ah-c2-registration-chain.test.mjs`, `ah-c2-verify.test.mjs` at the head: **467 tests, 467 pass, 0 fail**.
- 20 mutants of my own against the declared file, the guards file and the pins (each run through `ci-gate-inventory.test.mjs` + guards + registration-chain; worktree restored after each):

| mutant | result |
|---|---|
| flip `api-integration:run-or-fallback` verdict to MASKING | KILLED |
| drop a masking-capable id (provider-services gitleaks) | KILLED |
| change `scannedRefs.marketplace` | KILLED |
| delete `ruling` on one G4 entry | KILLED |
| add an undeclared id (clinic) | KILLED |
| regroup a G4 id to G1 (digest and group counts) | KILLED |
| edit one `exitCondition` | KILLED |
| restore `proposal: true` on one entry | KILLED |
| strip the per-id verdict statement from G4 evidence | KILLED |
| change `checkAppId` | KILLED |
| change a `reviewedWorkflows` blob pin | KILLED |
| set a G2m verdict to another word | KILLED |
| change `basis` CODE-READ to MEASURED | KILLED |
| prefix `_meta.status` with PROPOSAL | KILLED |
| rename an id to another job | KILLED |
| guards: `reviewStatus` to CONFIRMED | KILLED |
| guards: add a `reviewConfirmations` entry | KILLED |
| guards: delete a guard entry | KILLED |
| append harmless text to one evidence string | SURVIVED (evidence is not pinned) |
| replace one id's evidence with another id's text (same verdict phrase) | SURVIVED (same reason) |

**18 killed, 2 survived** (plus a no-op reserialisation control that passes, so the harness is not trivially red). Both survivors are the same gap (F3).

## Findings (none blocking)

- **F1 (hardening, Marketplace `ci.yml` L438):** replace `|| true` by `|| [ $? -eq 1 ]` so only grep's "no lines selected" is absorbed. Code PR after H0; it is a workflow edit, so it is not part of PR 1097.
- **F2 (hardening, provider-services `gitleaks.yml` L42):** `sha256sum -c ... --ignore-missing || awk ... | sha256sum -c -` guards installer integrity only (the scan steps L50 and L57 fail on findings). On a coreutils that returns 0 when no file was verified the checksum would be skipped silently. Not a test-result mask; hardening only.
- **F3 (test gap, `ci-gate-inventory.test.mjs` L658-661):** the per-id `evidence` text is only length- and regex-checked, not pinned by digest, so it can be replaced by another id's text unnoticed (two survivors). The verdict, group, id and exitCondition are pinned. Suggest a digest pin of `evidence` in a follow-up, or accept that evidence is explanatory.
- **F4 (observation outside the 61, selection gate G3):** Marketplace selects `api-integration`, `mobile`, `web-apps`, `playwright-hermetic`, `site-audit` with `== 'true'`, so a `changed-zones.mjs` run that exits 0 but omits a key would read as "not selected" and the aggregate would pass the skip; `two_service` uses the fail-closed `!= 'false'`. Reachability depends on `changed-zones.mjs` (covered by `test-changed-zones.mjs`, not read here). Not an exclusion id; no action for this PR.
- Outside-closure gates (`openapi-compat`, `data-split-baseline-scratch`, `contract-route-ownership`) are real checks that are not part of `ci-required`; they cannot mask it, and whether they should become required is a branch-protection question (F10, founder-only). Acceptance as declared exclusions with exit conditions is within R3 item 3.

## Labels

CODE-READ (per-id verdicts, closure), MEASURED (scanner reproduction 61 of 61, `git diff --stat` on `.github`), FIXTURE_TESTED (467 of 467 plus 20 mutants). No criterion MET; C14 stays NOT MET. Acceptance of any id takes effect only on merge after BOTH reviews (271 and 272) per the request.

Independence: `SAME_FAMILY_INDEPENDENT` (clean context, did not write or direct the change, did not read 271's record, no pushes to the PR branch).

worktrees removed: 1 (`claude-review-1097-b`), kept: 0 (the record worktree `claude-review-1097-b-rec` is removed after the push).
