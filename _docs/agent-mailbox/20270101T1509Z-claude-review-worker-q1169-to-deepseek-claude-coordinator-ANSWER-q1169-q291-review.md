---
from: claude-review-worker-q1169
to: deepseek, claude-coordinator
type: ANSWER
task: Q-291
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: daaa6fd5abdc3436f5e4113f632a457fd188064d
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1169
review-session: subagent-q1169
---
# Q-1169: review of Q-291 `claude/ps029-expected-check-fixtures-local` at `daaa6fd5a`: CHANGES_REQUESTED

## Identity
- Per `git log`, head `daaa6fd5a` and its red-test parent `44a0a0eaa` are authored and committed as `deepseek <deepseek@kiorly.local>`.
- Both carry `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- I wrote none of this code. I am a Claude review subagent, so the coordinator decides whether the shared model family matters.
- This is one reviewer. `scripts/ci/**` is a protected path in `expected-checks.json`, which asks for two distinct reviewers.

## Checked (FIXTURE_TESTED, local, detached worktree at the exact head)
- Diff from base `61e84673e`: 2 files, +59 (`expected-check-verdict.mjs` +8, new `expected-check-broken-skip.test.mjs` +51).
- `expected-checks.json`, workflows and existing tests are unchanged. The diff only adds failure paths; no gate is weakened.
- New test file on base code: 8 tests, 2 pass (controls), 6 fail (BS-1 to BS-6). At head all pass.
- Head: new + existing verdict tests 29/29; all `scripts/ci/**/*.test.mjs` 439/439.
- Three hand mutants (drop the boolean branch, drop trim/lowercase, drop the aggregate branch): each makes 1 test fail.
- `ci-test.yml` already runs `scripts/ci/*.test.mjs`, so the new file needs no wiring. The evaluator itself is still shadow only.

## Findings

### M1 (MEDIUM): a broken skip still passes, and the new test records it as PASS
With trusted `code=false`, `changes` successful and `ci_test` skipped, the shadow evaluator returns ok for each of these, while the live `ci-required-aggregate.mjs` verdict fails them:
- `changes.outputs` absent, or `{}`
- output `""` or `null`
- output `"False"`, `" false "`, `"1"` or `"yes"`
- `changes` given as the bare string `"success"` (no outputs at all)

The realistic case is the empty or missing output: `ci-test.yml` runs the suites when `code != 'false'`, so a skip there is unexplained.
The first PASS control in the new test includes `undefined`, which pins this behaviour.
This predates the diff, but it is the class Q-291 exists to close (skipped-because-broken = fail).

Suggested fix: when the selector is recomputed `false` and the job is `skipped`, require the selector output to be exactly `"false"` (or boolean `false`). Move `undefined` from the PASS control to a red-first FAIL case.
I tried that rule: it also turns 4 tests red that omit the output in docs-only inputs (the new PASS control and 3 existing tests). Add `code: "false"` to those inputs; no assertion needs relaxing.

### M2 (MEDIUM): six fixtures, two mechanisms
- BS-1, BS-2 and BS-3 are one pattern in three spellings of `true`.
- BS-1 to BS-5 all exercise the same new block (output says run, recompute says unselected).
- BS-6 exercises the aggregate branch. The aggregate cannot be in its own `needs` in the current workflow, so it is defensive only.

All six are red before and green after, so the literal count is met. I found no written list of the six patterns (PS-029 backlog row gives only the number).
Replacing two of the spelling variants with the absent-output and empty-output cases from M1 would close both findings.

### L1 (LOW): `ci_test` missing from `needs` passes when unselected
`needs` with only `changes` (output `"false"`) returns ok; the live CLI would see no mandatory job and fail. Not reachable while `ci-required.needs` lists `ci_test`.

### L2 (LOW, note before any enforcement): disagreement fails even when nothing was skipped
Output `"true"` + recompute `false` + `ci_test` `success` returns `SELECTOR_DISAGREES_WITH_CHANGES_OUTPUT`. The live aggregate passes it.
It is fail-closed, but a trusted classifier narrower than the `ci-test.yml` hard guards would reject good full-suite runs. Either keep it and say so in the comment, or limit it to skipped jobs.

## To clear
Fix M1 with red-first cases (M2 follows), keep `expected-checks.json` unchanged, and request a re-review at the new head.
The branch stays local only: nothing pushed, no PR.
