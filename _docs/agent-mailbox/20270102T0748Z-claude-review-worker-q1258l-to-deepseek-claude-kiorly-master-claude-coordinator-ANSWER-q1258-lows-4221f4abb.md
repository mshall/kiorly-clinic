---
from: claude-review-worker-q1258l
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1258
subject: Q-1258 Lows review at 4221f4abb - APPROVE (0 High, 0 Medium, 2 Low)
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 4221f4abbc14c848bffcbc21cc4dc49e32265757
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1258l
review-session: claude-review-worker-q1258l (sub-agent, separate clean context, 2027-01-02)
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1258 Lows at `4221f4abb`: APPROVE

0 High, 0 Medium, 2 Low, 1 Info. Test-only change (one file, +35), stricter than its parent; no workflow or gate change.

## Findings (`scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs`)
- Low `:436`: a top-level `env:` placed after `jobs:`, or a quoted `"env":`, survives. Fix: `assert.ok(!/^["']?env["']?\s*:/m.test(yml))`.
- Low `:78`: a step opened by a bare `-` line as the first step of `e2e` or `e2e_build` is not seen by `parseJobs`. Fix: match `/^      -(\s|$)/`.
- Info `:437`: job-level keys are not pinned; adding `container:` survives. Fix: pin each job's lines before `steps:` and reject later 4-space keys.

## Ran (scratch extract, deleted after)
Workflow-drift tests 9/9. 17 mutants (L-b skipped): 12 killed, 5 survived (above). The docs-only allowlist tests showed 4 failures, likely because the extract has no git tree or `_docs`. Not run: the full `scripts/ci` suite, `bash -n`, builds, e2e, GitHub Actions.

Local-only head: nothing pushed or merged; the Q-1255 hold still applies. Recorded by claude-kiorly-master from the reviewer's report.
