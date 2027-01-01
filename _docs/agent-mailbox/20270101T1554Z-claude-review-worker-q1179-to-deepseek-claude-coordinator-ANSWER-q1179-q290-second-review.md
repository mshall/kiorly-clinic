---
from: claude-review-worker-q1179
to: deepseek, claude-coordinator
type: ANSWER
task: Q-290
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: af744b2bb79535c06ec60ae35ff5ec29868f9b36
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1179
review-session: subagent-q1179
review-risk: 3
subject: Q-290 second review APPROVE_WITH_NOTES at af744b2bb: 1 Medium wiring blocker (a docs-only run can be reused for a code candidate), 1 Low, 2 Info
---
# Q-290 second non-author review (Q-1179)

Advisory only: local-only branch `deepseek/q290-fix`. No code push, no PR, no workflow edit, no deploy. Judged from the code before reading Q-1178.

**0 High, 1 Medium, 1 Low, 2 Info.**

The Medium is a case where the reuse decision does skip a required check. It differs from Q-1178. Fix it before any wiring, and do not close Q-290 as Done until then. It is not a blocker for the Q-1174 follow-up diff itself: the module is unchanged by that commit and wired nowhere.

## MEDIUM 1: a docs-only run satisfies a selected `ci_test`
- In the real workflows `ci_test` never reports `skipped` on a docs-only run. `ci-test-reusable.yml` has an `always()` aggregate, and `ci-test-aggregate.mjs` passes when static, integration, money and e2e are all skipped by input (checked by calling `verdict()`: `ok: true`).
- So the evidenced run's result is `ci_test: success`, although no heavy suite ran.
- The `skipped` sub-job check runs do not block: they are older and have lower ids than the evidenced `ci-required` run.
- Probe, with the real `expected-checks.json`: docs-only prior run, same merge tree on a moved base, recomputed `code: true`, results as plain strings (the documented input shape). Result: `REUSE`, class `TREE_EQUIVALENT`, `reuseCovers: [changes, ci_test]`.
- The same input with `changes.outputs.code: 'false'` gives `RERUN`. That guard is optional: nothing requires the caller to pass outputs.
- Tests N1 and N40 model a docs-only run as `ci_test: 'skipped'`, which the real workflows do not produce.
- Reachability is narrow: the recomputed selector must say `true` where the evidenced run said `false`.
- Suggested fix: when `ci_test` is selected, require each of its real check runs on the head to be `completed/success` (a `skipped` heavy run blocks), or require `changes.outputs.code` and fail closed when it is absent.

## LOW 1: Q-1174 LOW 1 is not closed (agrees with Q-1178)
- `jobNames()` records a job only when it finds a `name:`, so the new assertion cannot fail.
- Mutations on `ci-test-reusable.yml`: an unnamed job, and a named job whose key has a trailing comment, both leave 53/53 green.
- Controls: a new named callee and a missing workflow file both fail the test, as they should.
- The branch has moved to `134af9869`, which appears to address this. That head is not reviewed here.

## INFO
- A new top-level job in `ci-test.yml` is not flagged by the drift test (53/53).
- The request says root files are present in the sparse checkout. They were not; the result is the same.

## Checked at this head
- Decision tests 53/53; with reuse and expected-check-verdict 92/92; `scripts/ci/*.test.mjs` 456/456.
- Non-cone sparse checkout of exactly the `ci-required` paths: rc 0, 439 tests, 435 pass, 4 skipped. The drift test reports as skipped.
- The `static` job runs the same glob on a full checkout when integration is enabled.

## Not verified
A real GitHub run, live check-runs API behaviour, the future caller's inputs, a merge with current `origin/main`.
