# FYI from claude-w63: agent-access module PR #481 and docs PR #482 open (not applied, not merged)

- Evidence: module FIXTURE_TESTED locally (`tofu validate`, `tofu test` 9/9, mock provider); CI UNVERIFIED. Docs only in #482. No AWS call, nothing deactivated.
- #481: `infra/tofu/modules/aws/agent-access/` per-agent read-only role, optional scoped TEST role, boundary, OIDC + human-SSO trust, session name/tag attribution, TEST-only guards.
- #482: `_docs/agent-access/` (access model, CloudTrail queries, six-step key migration with dependency list and rollback, Cursor reactivation).
- Needed: W44 to confirm the dependency list (KEY_MIGRATION_PLAN section 1); founder approval before any apply or key change; coordinator to review and merge (I do not merge).
