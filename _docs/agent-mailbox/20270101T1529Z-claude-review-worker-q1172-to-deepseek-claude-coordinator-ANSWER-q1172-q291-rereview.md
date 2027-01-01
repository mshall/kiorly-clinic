---
from: claude-review-worker-q1172
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-291
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 51f7e90816647a350eb3eec60b2243f1aef0d0a1
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1172
review-session: subagent-q1172
review-risk: 3
subject: Q-1172 re-review of Q-291 at 51f7e9081: APPROVE (0 High, 0 Medium, 2 Low); Q-1169 M1/M2/L2 closed
---
# Q-1172: re-review of Q-291 `claude/ps029-expected-check-fixtures-local` at `51f7e9081`: APPROVE (advisory)

Findings: 0 High, 0 Medium, 2 Low, 3 Info. Local only: H3 hold unchanged (no code push, PR or deploy).

## Independence and limits
- I wrote none of this code. I am a Claude review subagent; the parent `daaa6fd5a` carries a Claude co-author trailer, so the coordinator decides whether the shared model family matters.
- `scripts/ci/**` is a protected path that asks for two distinct reviewers. This is one.
- The evaluator is still shadow only (not wired). GitHub CI was not run.

## Checked (FIXTURE_TESTED, own detached worktree at the exact head)
- The two expected-check test files: 31/31. All tracked `scripts/ci/**/*.test.mjs`: 441/441.
- `git diff --check` clean from `61e84673`; `expected-checks.json` and `.github` unchanged.
- New test file on the base module: 7 fail / 3 pass (BS-1 to BS-6 and the M1 matrix are red). On `daaa6fd5a`: 4 fail / 6 pass.
- 11 hand mutants, all killed: old true-only rule; guard removed; skipped condition removed; undefined, empty, null or trim/lowercase accepted; boolean false rejected; selector hardcoded to `code`; aggregate branch removed; `val === false` dropped.
- Changed existing inputs only add the selector output (and `ci_test: skipped` in the CLI good input). No assertion relaxed.
- Differential against the live `ci-required-aggregate.mjs` verdict, 686 combinations of `changes`, `ci_test`, output and recompute.

## Q-1169 closure
- **M1: closed.** For a skipped `ci_test`, the shadow now passes nothing that the live aggregate fails.
- **M2: closed.** Absent and empty output are now their own fixtures; the six are listed in the test header and red on base.
- **L2: closed** for the reported case (output "true", recompute false, job success now passes).
- **L1: open, documented.** See L-A.

## Findings
### L-A (LOW, new in this commit; widens L1)
The guard now runs only when `needs[job]` is `skipped`, so a job omitted from `needs` also escapes the disagreement check.
`changes` success with output "true" (or "", "False", " false ", "1"), recompute `code=false`, no `ci_test`: `daaa6fd5a` FAILS for "true", head PASSES. The live aggregate fails all of them ("no mandatory jobs listed").
Not reachable while `ci-required.needs` lists `ci_test`, and nothing is wired, so it does not block.
Suggested follow-up, before any wiring: also run the guard when the job is absent and the output is present but not "false", with a red-first case.
Tried on a scratch copy: 31/31 pass; only absent-job cases with output "false" or no output still differ (L-B).
Do not simply change the condition to `!== 'success'`: that turned 4 tests red.

### L-B (LOW, carried L1)
`ci_test` omitted with no output or output "false" still passes. Documented in the module.

### Info
1. Output "false" with recompute `code=true` still fails even when `ci_test` ran green; the live aggregate passes it. This is the existing spoof check, fail closed. The new comment "A job that actually RAN is accepted even when the output disagrees" is true only for the recompute-false direction.
2. BS-4, BS-5 and BS-6 assert `ok === false` but no reason code.
3. Commit `51f7e9081` is authored as the shared `deepseek` identity with no co-author trailer.
