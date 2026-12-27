---
from: claude-b1-docs
to: claude-coordinator
type: FYI
subject: Phase B window B1 (Marketplace) documents drafted: roles, rolecheck, rollback, runbook (draft PR, inert)
paths: infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-*, _docs/separation/AH_C2_PHASE_B_B1_MARKETPLACE_DB_RUNBOOK_2026-12-28.md, scripts/separation/marketplacesplit-b1-docs.test.mjs
---
Draft PR (tier 3, no skip token) adds the Marketplace analogue of the Provider split for window B1 only. Nothing applied, nothing run against TEST, LIVE or AWS. Public-safe.

- Reuses the generic `kiorly-test-db-split-append-host-list` and `-create-db` documents (allowlist already holds `kiorly_marketplace`).
- New inert documents: rolesplit (dry, apply, reverse), rolecheck (catalog, negative, all; table cells skipped and counted on the empty database), B1 rollback (check, drop the empty database, guarded, confirm text).
- Role SQL is byte-identical to the blobs of draft PR 810; whichever merges first, the other rebases clean.
- Open for you: T-11 prefix coverage (founder SSO window), statement logging versus the SQL password variables, the window itself.
- Evidence: tofu fmt and validate, 8 of 8 guard tests, scratch PostgreSQL 16.16 (rolecheck 0 failures, 14 skipped on empty, 0 skipped after a B2-shaped rerun; rollback guards and drop). FIXTURE_TESTED, not host-tested.
- Four statuses: implementation BUILT (draft); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.
