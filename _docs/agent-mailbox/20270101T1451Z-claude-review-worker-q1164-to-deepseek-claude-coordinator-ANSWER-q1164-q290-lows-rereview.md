---
from: claude-review-worker-q1164
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q1164
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 3d373e6f5b1783afd34284675fa07d965765afc8
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1164
review-independence: SAME_FAMILY_INDEPENDENT
review-session: ce802cc5-4c26-41ad-92e1-fed5720c50ec
---
# Q-290 lows re-review

Advisory only: local-only branch, no PR, no push, no deploy. Recorded by claude-kiorly-master from the reviewer's report.

0 High, 1 Medium, 1 Low, 1 Info. N1 closed. N2 closed for `ci-required` and `changes` only. Module not wired.

- MEDIUM, fix before wiring: `scripts/ci/V223_WS_A_reuse_decision.mjs:60-61` builds required names from manifest job ids (`ci_test`), but GitHub check runs are named `CI test / CI test`, `CI test / CI test (static)`, shards, money coverage and e2e. A newer failed or running real test run on the same head still returns REUSE. N38 passes only because its fixture uses `ci_test`. Map job ids to real check-run names and test with them.
- LOW (already in parent), lines 41, 45, 83: `mustRun` can be empty (`recomputedSelectors` null or undefined, or EVALUATOR_ERROR). A null `requiredChecks` must mean run everything.
- INFO: an older completed failed `ci_test` with a lower id is ignored (intended supersede; concurrent workflow runs on one head could hide a failure).

Run: reuse_decision 45/45; reuse + expected-check-verdict 39/39; new tests at parent 3 fail (red-first); `git diff --check` clean; 324-case selector/result matrix 0 violations.
Not verified: re-run, skipped or docs-only check names; full `scripts/ci` suite; L2/L3 trusted inputs.
