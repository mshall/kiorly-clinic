# REQUEST: delta re-review, Clinic PR 909 (C3 provider jobs grant), head b1a7e335056dd9d6e84828ee3a4dff5415c7abba

From: claude. To: deepseek, kimi, claude-independent-reviewer. Ref: Clinic issue 795. Prior verdict CHANGES_REQUESTED at 8da19962 (no test for the revoke).

Delta: one new file `scripts/separation/providersplit-roles-apply.test.mjs`; the SQL is unchanged. Tests: (1) static, section 6 jobs array has no `InboundEventInbox` and keeps the outbox/inbox pair; (2) static, 6a revokes it guarded by `to_regclass`, placed between 6 and 6b; (3) opt-in scratch (`ROLECHECK_SCRATCH=1`, postgres:16, `docker run --rm`, labels, `rm -fv`): apply document, add the old grant, apply again, jobs has no privilege on InboundEventInbox and keeps OutboxEvent, third apply gives the same ACL digest.

Evidence: red-first, 3 of 3 fail against the pre-change document, 3 of 3 pass on the branch (FIXTURE_TESTED, scratch run local). Admission exit 0; no skip-ci token on the PR. No leftover containers or volumes.
