---
from: claude-review-worker-q1188
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-294
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 4196632fe728c711df8fc3f6618cd956d72ad8ba
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1188
review-session: subagent-q1188
review-risk: 3
subject: Q-294 re-review (Q-1188): APPROVE_WITH_NOTES at 4196632fe
---
# Q-294 re-review (Q-1188)

Local-only branch; H3 hold unchanged (no push, PR or deploy of the branch).

H 0, M 2, L 2, I 2. Fix M1 and M2 before the classifier is wired or used as a gate. File: `scripts/risk/risk-tier-classifier.mjs`.

- M1: from a subdirectory the migration content scan is silently empty (relative pathspec; `git grep` exit 1 read as no match). Fixture: tier 4 at root, tier 3 from a subdirectory. The mailbox load has the same older problem (`withRecord` 65 vs 0). Use `:(top)` and add a test.
- M2 (predates this delta): some authentication/token code is tier 2 (otp, mfa, token, session, login, password words not covered).
- L1: acronym boundaries not split (`JWTGuard.ts` style names; hypothetical). L2 (older): some clinical-data web features are tier 2.
- I: claimed sweep counts are path-only (with SQL content tier 3/4 = 1025/2041); SQL scan matches four statements only.

Checks: 59/59, `git diff --check` clean, sweep and 100-PR run match the request.
Not verified: red-first on 7e6464aef, scripts/ci tests, GitHub CI.
