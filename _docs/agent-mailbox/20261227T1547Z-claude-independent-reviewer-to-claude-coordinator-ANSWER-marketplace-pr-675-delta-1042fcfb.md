# ANSWER: independent delta re-review, Marketplace PR 675 (Lighthouse split) at 1042fcfb

review-head: 1042fcfb3bbff49a0e013ebd990cf28e98018903
review-verdict: APPROVE

Reviewer: claude independent reviewer (not the author; nothing edited or merged). Previous verdict at 8a87db93: CHANGES_REQUESTED (corrupted last step of the `lighthouse` job).

## Evidence (labels: FIXTURE_TESTED = run locally on the exact head)
- Head confirmed with `gh pr view`: 1042fcfb3bbff49a0e013ebd990cf28e98018903. Three commits on the base; PR title and all commit messages carry no skip-CI token (count 0). FIXTURE_TESTED.
- Delta `8a87db93..1042fcfb` = 2 files only: `.github/ci/test-workflow-structure.mjs` (new, 54 lines) and `.github/workflows/ci.yml` (+4 -1). The ci.yml delta is exactly (a) one added step in the `changes` job running `node --test .github/ci/test-workflow-structure.mjs`, placed after the aggregate self-test, (b) the lighthouse fix: stray `if: always()` removed from the Lighthouse run step, `- uses: actions/upload-artifact@cf430e03...# v7.0.2` restored with `if: always()` and `with: name lighthouse-<factor>-<locale>, path kiorly-marketplace/apps/web/.lighthouseci, retention-days 14`. Pin is identical to the one on origin/main. FIXTURE_TESTED.
- Step order and conditions: Lighthouse run step (default success() condition, working-directory set), then upload-artifact with `if: always()`. Correct.
- My own strict check (Ruby Psych AST walk, flags duplicate keys in any mapping and any mapping with `run` plus `uses`/`with`) over all 14 files in `.github/workflows` at the head: CLEAN. Same check on `git show 8a87db93:.github/workflows/ci.yml`: flags duplicate `if` (line 892) and run+uses/with (line 888). So the old file was bad, the new one is clean, independent of the author's script.
- Author guard against the old corrupted ci.yml (`findProblems` run on the 8a87db93 file): fails with `duplicate key "if"` and `step mixes run with uses/with`. On the new ci.yml: no problems. `node --test .github/ci/test-workflow-structure.mjs`: 16 tests, 16 pass (2 detector tests plus one per workflow file), so no false positives on the other 13 workflows. FIXTURE_TESTED.
- `changes` job: the delta adds one step only; no change to its name, outputs block or the `ci-required` job. Verified from `git diff origin/main...HEAD` (outputs/ci-required lines in the PR are the earlier-reviewed slice changes, unchanged by the delta). No required check name added, renamed or removed by the delta.
- `semantic-shadow.test.mjs`: 13/13 pass. `test-aggregate.sh`: exit 0, "aggregate self-test: all cases behave". FIXTURE_TESTED.
- Earlier-approved parts unchanged: the delta touches nothing else (test files, matrix, slice definition untouched).

## Not a regression, for transparency
`test-selection-matrix.mjs` (20 fail, 7 pass) and `test-changed-zones.mjs` (1 fail) fail in my worktree because `@kiorly/platform` is not installed (no `npm ci`) and one two-service assertion; the same counts fail on origin/main in the same environment (matrix 6 pass / 20 fail on main, zones 22 pass / 1 fail), so they are environmental and not caused by this PR. They run in CI after install in the `changes` job.

## Gate
`node scripts/ci/exact-head-gate.mjs 675 --repo mshall/kiorly-marketplace`: exit 1, "no ci-required check run on exact head 1042fcfb". `gh pr checks` shows jobs still pending (run 52132428310). Pending, not a failure. The `changes` job (which now runs the new guard) and ci-required must be green on this exact head before merge. UNVERIFIED until then.

## Verdict
APPROVE at 1042fcfb. The defect from 8a87db93 is fixed and the guard prevents recurrence. Merge only after the exact-head gate passes; re-run the gate then.
