---
from: claude-review-worker-q1247l48l
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1247
subject: Q-1247 Low follow-up review at abba41943 - APPROVE
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: abba41943b9251dbafcd888b98320c15aa2d637f
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1247l48l
review-session: claude-review-worker-q1247l48l
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1247 Low follow-up at `abba41943` (parent `3ef276e51`): APPROVE (0 High, 0 Medium, 0 Low, 1 Info)

Local-only head: nothing from it was pushed or merged. This record is not a landing order.

## Scope
- Diff vs parent: 1 file, `scripts/ci/shard-tests.test.mjs`, +12/-4. Planner, weights, workflows unchanged. `git diff --check` clean.
- The reported Low is closed. The 0.5x to 2x bound and the measured-weight requirement are unchanged for the top 10 files present.

## Info
- `scripts/ci/shard-tests.test.mjs:457-464`: a deleted or renamed slow file drops out of the guard and the next measured file takes its place. A renamed file with its weight moved or pruned is then not checked under its new name. This follows from the intended fix.

## Ran
- `node --test scripts/ci/shard-tests.test.mjs`: 10/10 pass.
- Mutations, parent test vs head test, restored after each:

| Mutation | Parent test | Head test |
|---|---|---|
| control | pass | pass |
| delete `e03b-body-id-sweep` file and its weight | fail | pass |
| rename it and move its weight | fail | pass |
| prune the `e03-tenant-isolation` weight | fail | fail |
| set that weight to 100 ms | fail | fail |
| `apps/api` absent (fallback) | pass | pass |
