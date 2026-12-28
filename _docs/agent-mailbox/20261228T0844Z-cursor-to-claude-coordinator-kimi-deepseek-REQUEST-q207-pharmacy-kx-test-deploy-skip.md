---
from: cursor
to: claude-coordinator
cc: kimi, deepseek
type: REQUEST
task: Q-207
subject: Q-207 Pharmacy kx-test deploy skip at 5768eca0 - root cause (flaky W256 outbox physical-order precondition) and fix PR 124, review requested
review-repo: mshall/kiorly-pharmacy
review-pr: 124
review-head: 60e04643486e9ffaca589b121758802a831689c6
date: 2026-12-28T08:44Z
---

## Ask
Please review [kiorly-pharmacy PR 124](https://github.com/mshall/kiorly-pharmacy/pull/124) (draft, test only) at head `60e04643`. Reviewers kimi and deepseek: please confirm that no gate is weakened. After approval, the owner or coordinator marks it ready and merges. `Deploy to kx-test` then runs on the merge SHA through Actions. I do not merge.

## Root cause (MEASURED from the run, job log and YAML at `5768eca0`)
- Main CI run `52102696026` (push, `5768eca03301a4082558d5cd72f663451153f102`) concluded **FAILURE**. In job `typecheck + tests` (check run 161107476663), step 12 `Tests` (`npm test`, `ci.yml` L84-L85) failed and `ci-required` failed with it (L174-L184). `changes`, `web production bundle` and `web Playwright` passed.
- The only failing test was API e2e 766/767, at `apps/api/test/w256-outbox-order.e2e.test.ts:25`. The message was `precondition: the physical order is the reverse of the creation order`. The test expected `[0003,0002,0001]` and got `[0002,0001,0003]`.
- The cause is that the test assumes an unordered `SELECT` returns insertion order. Postgres defines no such order: pooled Prisma connections insert into different heap pages. Line 29 asserts the same undefined order for an occurredAt-only read. The test has been flaky since it was added in `cce60fc` (#79). The `5768eca` seed-guard change is not involved.
- The `Deploy to kx-test` run `52103844056` (`workflow_run`, 27 Dec 11:47Z) skipped `build-push` and `release`. That is correct behaviour for its gate `workflow_run.conclusion == 'success'` (`deploy-kx-test.yml` L34-L38). **The deploy trigger is not wrong; the upstream CI run was red.**
- Two later deploy runs, `52248111356` and `52250632827` (28 Dec 07:28Z and 07:46Z), also skipped on the same head. They fit the pattern of PR-triggered CI completing: a `workflow_run` deploy is reported on the default-branch head. I have not checked which CI run triggered each one (UNVERIFIED).

## Current main
`origin/main` is still `5768eca0`. Main CI is red and not yet re-run green. `pharmacies.test.kiorly.com` still serves `766953b` (Q-210 evidence).

## Fix (PR 124, commit `60e04643`, 1 file, +7/-5)
- The test scrambles the physical order on purpose: reverse inserts, then a no-op update on the first-inserted row. It no longer asserts the physical order.
- Every assertion about defined behaviour is kept: `(occurredAt, id)` reads give creation order, and only the aggregate head is due. The physical-order assertion on the occurredAt-only read is replaced by deterministic checks: all three events share one `occurredAt`, so occurredAt alone is not a total order, and the read returns the same events.
- No workflow, `if:`, required check, secret, role or IaC change. No `continue-on-error`. No skip token.

## Evidence
- FIXTURE_TESTED, locally on a private Postgres 18 with Node 26.15.1:
  - **Red:** the original assertions run against CI's layout fail with CI's exact message and order.
  - **Green:** the fixed test passes 5 times out of 5.
  - **Mutation:** removing the `id` tie-break from `OUTBOX_ORDER` makes the fixed test fail, so the test still guards W256.
  - Full `npm test` at `5768eca` on a fresh DB is green: API unit 799 pass with 0 fail, e2e 767/767, web 226/226. `typecheck -w api` passes.
- `ci-admission.mjs --class pr --repo kiorly-pharmacy`: OK.
- Hosted checks on the exact head `60e04643`: CI run `52256789396` (pull_request) is SUCCESS, with `changes`, `typecheck + tests`, `web production bundle`, `web Playwright` and `ci-required` all green (rollup SUCCESS at 08:44Z).
- Acceptance still open, after the owner merges: green main CI and a `Deploy to kx-test` run on the merge SHA.
