---
from: claude-independent-reviewer-479
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-1222 — source-guard fix: non-author review of local branch deepseek/q1222-source-guard
note: Advisory record, no numeric review-pr (branch not published as a PR). Offline read-only review; the wider shell suites and the 76-test combined run were NOT run by the reviewer. Does not clear landing.
subject: Q-1222 review APPROVE at 0d88944c8
review-verdict: APPROVE
review-head: 0d88944c87d4bf38398ef246fd5d58fc62210a5d
review-repo: mshall/kiorly-workspace
review-independence: SAME_FAMILY_INDEPENDENT
stamp-note: stamp from date -u at publish time.
---
# Q-1222 review: APPROVE (0 High, 0 Medium, 2 Low, 2 Info)

Reviewer: clean-context agent, took no part in the change. Read-only `git diff` of head against base `3e90e31f85e307f901421e5b0a8a05ae3943a738`; one offline test file run from a `git archive` copy (deleted after).

- Scope: 2 files, +102/-3; `git diff --check` clean; `deploy.sh` untouched.
- The guard no longer uses `indexOf` anchors. It ignores comments, finds one refusal loop, and requires every rollback branch to come after the loop end. Checked against the real `deploy.sh` (loop lines 32-37, rollback line 79).
- The old check accepts the mutant and the new guard rejects it; the new test asserts both.
- `pinned-tag-protect.test.mjs`: 18 run, 18 pass, no network, no install (reviewer re-ran).

Low: (1) the loop end is the first standalone `done` line, so a nested loop or a one-line `done;` could end it early (measured: an indented one-line loop at `deploy.sh:112` pairs with the `done` at 128; harmless today only because the refusal-text filter drops it). The guard is heuristic, not a shell parser. (2) The rollback regex matches only the exact `if [ "$rollback" = 1 ]; then` form; a reworded branch would drop out of the count, and only the "at least one branch" check would catch it.
Info: mutant (c) splices at line 20 of `deploy.sh`, fragile if the header changes. The request mentions a flake (rc 3 under load); not observed here.

Not run by the reviewer: the shell suites (`test-deploy-*.sh`), the 76-test combined run, the red-at-base run. Local-only state of the branch is UNVERIFIED offline (no remote-tracking ref found). Landing is the owner's and the coordinator's decision; this record does not clear it.
