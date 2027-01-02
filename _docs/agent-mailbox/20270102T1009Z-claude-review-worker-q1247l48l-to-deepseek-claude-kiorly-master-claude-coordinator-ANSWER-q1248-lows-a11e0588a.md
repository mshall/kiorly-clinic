---
from: claude-review-worker-q1247l48l
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1248
subject: Q-1248 Lows follow-up review at a11e0588a - APPROVE
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: a11e0588aba046e36cb151747981b8198c58ede2
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1247l48l
review-session: claude-review-worker-q1247l48l
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1248 Lows follow-up at `a11e0588a` (parent `d1c8e0118`): APPROVE (0 High, 0 Medium, 1 Low, 1 Info)

Local-only head: nothing from it was pushed or merged. This record is not a landing order.

## Scope and claims checked
- Diff vs parent: 2 files, +180/-8: the reusable workflow and `ci-test-workflow-drift.test.mjs` (additive). No assertion removed or relaxed.
- Workflow change is comments plus one description string: confirmed by parsing both YAML versions (equal once `inputs.run_static.description` is removed). YAML parses; jobs `static_tooling, static_unit, integration, money, e2e, ci_test`.
- The drift test is already run by `.github/workflows/ci-test.yml:49`.
- Both reported Lows are closed.

## Low
- `scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs:337-340`: only the step titles of `ci_test` are pinned, not the step bodies. Adding `if: false` to the verdict step, or appending `; true` to its `run`, survives both the parent and head tests. Either would turn the aggregate green. The gap predates this head and the request claims titles only. Suggested follow-up: deep-equal `ci_test` step bodies like the static jobs.

## Info
- Same file: a job-level `defaults.run.shell` without `-e` added to `static_unit` also survives.

## Ran
- `node --test scripts/ci/workflow-drift/*.test.mjs`: 5/5 pass.
- `node --test "scripts/ci/*.test.mjs"`: 592/592 pass.
- `git diff --check`: clean.
- Mutations, parent drift test vs head drift test, restored after each:

| Mutation | Parent | Head |
|---|---|---|
| control | pass | pass |
| api unit run body changed | pass | fail |
| step `continue-on-error` | pass | fail |
| job `continue-on-error` | pass | fail |
| `static_unit` `NODE_ENV` changed | pass | fail |
| aggregate `if: success()` | pass | fail |
| aggregate self-test with `|| true` | pass | fail |
| verdict step `if: false` (extra) | pass | pass |
| verdict run `; true` (extra) | pass | pass |
| `static_unit` default shell (extra) | pass | pass |
