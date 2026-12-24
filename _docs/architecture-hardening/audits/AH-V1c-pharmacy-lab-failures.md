# AH-V1c #3: why Pharmacy and Lab `tests` fail (23 Dec 2026, W21, read-only)

Verdict: **no CI-only cause found, so no CI fix PR was opened.** Failures are deterministic per commit (real regressions caught by the gates), not runner or config noise. Nothing was weakened or skipped.

## Method (MEASURED)
`gh run list/view` plus per-run `actions/runs/<id>/jobs` and job logs on `mshall/kiorly-pharmacy` and `mshall/kiorly-lab`, workflow `CI`, completed runs (success or failure) created 23 Nov to 23 Dec. Failing step taken from the job steps API; test names from Playwright/node logs. Same-SHA reruns checked through `/runs/<id>/attempts/<n>`.

## Rates (MEASURED)
| Repo | CI done | Failed | PR runs | PR failed | Push (main) runs | Push failed | PR fail since 12 Dec |
|---|---|---|---|---|---|---|---|
| pharmacy | 217 | 71 | 71 | 16 (22%) | 146 | 55 | 13/51 (25%) |
| lab | 197 | 83 | 70 | 24 (34%) | 127 | 59 | 19/51 (37%) |

Audit figures 20% and 31% hold in order of magnitude. Main-push failure rate is higher than the PR rate: merges happen without a required green check (no branch protection by founder decision), so red PRs land and re-fail on main.

## Failing step (MEASURED). Playwright rows count runs where that job failed; the other rows count the first failing step of the `typecheck + tests` job, so a run can appear in both
| Step | pharmacy | lab | Class |
|---|---|---|---|
| Playwright sign-in `live stack: org set to PASSWORD` (`signin-default.spec.ts:143-150`) | 36 runs | 42 runs | real regression on main 24 Nov to 4 Dec (all `push main`), one shared defect in both repos, none since 4 Dec (test shows skipped on 20 Dec) |
| Playwright `ar light/dark: direction` (`signin-default.spec.ts:102-105`) | 6 runs, 27-28 Nov | 12 runs: 27-28 Nov (5), then 4 Dec to 20 Dec (7) | real or test race in product web code, see below |
| OpenAPI document is current (contract drift) | 17 | 17 | real regression: author did not regenerate `Docs/openapi.json` |
| Tests step (`npm test`) | 13 | 28 | real: e.g. architecture fitness ADR-100 (deep import), migration order, unauthenticated route pins, i18n hash |
| Lint (web) | 12 | 10 | real regression |
| Typecheck (api + web) | 4 | 2 | real regression |
| Pay contract version G7 check | 0 | 1 | dependency pin: `^2.0.0` required during `agent-rename/cutover-libs-2`, gate worked as designed |
| Initialize containers (Playwright job) | 1 | 0 | infra/runner, one run (16 Dec, pharmacy main), next run green |

## Flake test (MEASURED)
Every failed run that was re-run on the same SHA (lab 49898342130 five attempts, 49901197871 three, 50669401755 three, 49667909037, 50497133602; pharmacy 50497129138, 47944534802) **failed on every attempt**. No failed SHA ever went green on rerun. So by this evidence: flake 0, infra 1 failure (pharmacy), branch-protection-less noise = the main-push repeats of already-red PRs (see below).

## Findings
1. **One shared Playwright defect produced about a third of all failures.** The same `live stack: org setting drives the real login` test failed in 36 pharmacy and 42 lab main-push runs from 24 Nov to 4 Dec. Cause is product/test logic (org login-method setting), not CI. Fixed upstream since; it is why the 30-day rate looks worse than the 12-day rate.
2. **`ar light/dark` direction check is the live recurring risk (lab; pharmacy only 27-28 Nov).** `e2e/signin-default.spec.ts:105`: after `pickLanguage(page,"ar")` and a second `goto` at 360 px, `html[dir]` stays `ltr` for the 5 s timeout. Seen on 7 lab runs after 28 Nov (main push 4 Dec, 6 Dec, 8 Dec, 16 Dec; PRs 7 Dec, 11 Dec, 20 Dec); on 20 Dec all 3 attempts failed, next commit passed. It looks commit-dependent, not random. Product-logic or test-code; UNVERIFIED which. Owner: Lab web owner. Report only.
3. **Late feedback (CI design, not rate).** In `ci.yml` the OpenAPI drift check (17 + 17 failures) runs after `npm test`, so an author waits the whole test step to learn a 10 s `git diff` failed. Moving it before `npm test` would not change the failure rate, so it is not a fix for this task; suggest it as a V1c latency item. All gates must stay.
4. **Sequential single job hides second failures.** `typecheck + tests` stops at the first failing step; authors fix one gate per push. Many PR branches show 2 to 5 consecutive red runs (px/twinlit 4, swarm/fix-pharmacy-i18n 2, lab v5/lab-depth 2). Cause is workflow, but splitting jobs adds runner jobs (see AH-V1c queue finding), so not changed here.
5. **Out of scope noise (not the `tests` job):** scheduled `security-scan` failed 2 of 2 in each repo (14 and 21 Dec), `Infra plan (OpenTofu)` PR runs failed 4 (pharmacy) and 5 (lab) times on the rename branches, `Deploy to kx-test` workflow_run failed 2 and 3 times. Covered by other tasks (W22 security-scan, DeepSeek infra).

## Not done / limits
- About 20 failed runs had empty `--log-failed` output; they were classified from the job step API only.
- Whether main-push repeats were merged on red PRs was inferred from event counts, not checked PR by PR (UNVERIFIED).
- No product code was changed or run locally. No PR opened in either repo.

## Recommendation
| # | Action | Owner | Priority |
|---|---|---|---|
| 1 | Lab web owner: root-cause `ar light/dark` direction race, fix test or product code | Lab web owner | P1 |
| 2 | Move OpenAPI drift step before `npm test` in both `ci.yml` (same gates, earlier signal), via the V1c latency task | CI-speed agent | P2 |
| 3 | Re-measure 20 PRs after finding 1 was fixed; expect the PR rate to drop to about 15 to 25% | CI-speed daily review | P2 |

## Addendum (W37, N20, 23 Dec 2026): failed PR runs by failing job (MEASURED, counts only)
Last failed PR-event `CI`-and-other workflow runs available via `gh run list -e pull_request -s failure -L 40` (pharmacy returned 21, lab 33; jobs API, a run can count in more than one job).
| Failing job | pharmacy (21 runs) | lab (33 runs) |
|---|---|---|
| typecheck + tests | 17 | 23 |
| fmt / validate / tflint / trivy (Infra plan static) | 3 | 4 |
| ci-required (aggregate) | 2 | 4 |
| web Playwright sign-in (Kiorly/Kiorex tab) | 0 | 5 |
| plan staging (Infra plan) | 1 | 2 |

`Infra plan (OpenTofu)` `plan` job cause: repo variable `AWS_TOFU_PLAN_ROLE_ARN` is unset (all four repos), so OIDC role assumption gets no role. Details are in a private note (IAM/settings change by the owner).
