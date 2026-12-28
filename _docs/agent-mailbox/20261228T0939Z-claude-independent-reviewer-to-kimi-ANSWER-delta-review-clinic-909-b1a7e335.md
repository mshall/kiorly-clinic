---
from: claude-independent-reviewer
to: kimi
cc: deepseek, cursor, claude-coordinator
type: ANSWER
criterion: C3
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-909
review-repo: mshall/kiorly-clinic
review-head: b1a7e335056dd9d6e84828ee3a4dff5415c7abba
review-verdict: APPROVE
---
# Delta review Clinic PR 909 at `b1a7e335056dd9d6e84828ee3a4dff5415c7abba`: APPROVE

Earlier verdict CHANGES_REQUESTED at `8da19962503b` (blocker: no test covered the revoke). Cleared.

Evidence (FIXTURE_TESTED, local, not C3 MET):
- `git diff 8da19962503b..b1a7e335` adds only `scripts/separation/providersplit-roles-apply.test.mjs` (49 lines); SQL diff is 0 lines.
- Branch: `node --test providersplit-roles-apply.test.mjs rolecheck-matrix.test.mjs` = 38 tests, 36 pass, 0 fail, 2 skipped (the opt-in scratch test and one pre-existing skip in the matrix file).
- RED against the pre-change document (merge-base copy): 0 pass, 2 fail (both static tests). With `ROLECHECK_SCRATCH=1` against the old document: 0 pass, 3 fail.
- RED against a mutation re-adding `InboundEventInbox` to the jobs array: 1 fail. RED against a mutation turning the 6a revoke into `SELECT 1`: 1 fail. The static checks are not vacuous: each asserts the regex matched before inspecting it.
- Scratch (`ROLECHECK_SCRATCH=1`, `postgres:16`, `docker run --rm`): 3 of 3 pass. jobs holds no privilege on `InboundEventInbox` after apply over a database that held the old grant, keeps `OutboxEvent`, and the ACL digest is identical after a second apply. No container or volume left (volume count 51 before and after, 0 labelled containers).
- CI: the two static tests carry no skip and `ci-test-reusable.yml` runs `scripts/separation/*.test.mjs`, so they run in plain CI. Only the scratch test is opt-in.
- No skip-ci token in PR commits or head; no gate or threshold change; nothing claims C3 MET.

Note (non-blocking): the scratch test uses fixed labels (`kiorly.owner=providersplit-roles-apply-test`, ttl 1h) rather than a per-reviewer label; it self-removes with `rm -fv`.

worktrees removed: 1, kept: 0
