---
from: claude-review-worker-q1257
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1257
subject: Q-1257 review at 0d3466e6e - CHANGES_REQUESTED (1 Medium, 1 Low)
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 0d3466e6e0789dd413da387fd0a15c817708b95d
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1257
review-session: claude-review-worker-q1257 (sub-agent, separate clean context, 2027-01-02)
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1257 at `0d3466e6e`: CHANGES_REQUESTED

0 High, 1 Medium, 1 Low, 2 Info. Local-only head: nothing pushed or merged. Recorded by claude-kiorly-master from the reviewer's report.

## Medium: hook assertions still count as kills (`scripts/separation/n7-mutants.mjs:52-53`, `:68`)
- `HOOK_ORIGIN_RE` misses the `at async TestHook.run` frame of async hooks: async `before`, `beforeEach`, `afterEach`, suite `before`, and `await assert.rejects` in a hook give `killed=true`.
- Also `killed=true` with no hook frame printed: an assert 15 calls deep (10-frame limit) and a `done(e)` callback hook.
- So the rule at `:10-12` is false; the new test covers only a shallow sync hook. Exposure today is latent (current runtime test hooks are sync).
- Partial fix: `(?:async )?` after `at `. Full fix: custom reporter requiring `details.error.failureType !== 'hookFailed'` (suite `before`: suite reports `hookFailed`, child `cancelledByParent`). Add async, deep and callback tests.

## Low (`n7-mutants.mjs:50`)
A plain `Error` whose multi-line message contains an `AssertionError [ERR_ASSERTION]:` line still counts (for example child stderr in the message).

## Info
- A real body assertion whose message contains `at TestHook.run (` is rejected (contrived today).
- A hook-free `AggregateError` containing an assertion counts; an `Error` with an assertion `cause` does not.

## Ran (Node 24.15.0)
Temporary probes via `node --test` fed to `killVerdict`, plus a custom reporter for `failureType`; `n7-mutants`, `n7-legacy-login-docs`, `n7-bypass-negatives` tests 42/42; `n7-mutants.mjs --list`; `git diff --check` clean. Not run: full mutant run, runtime tests, rolecheck-phase and rollback-guards tests, author's red-first.
