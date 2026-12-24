# g01id: identity lane knowledge (26 Dec 2026)

- The identity engine (`@kiorly/patient-identity` 0.8.0) now has governance modules: an assertion ledger with source precedence and retraction, a human duplicate-review queue (two distinct reviewers, review gate, correction after merge forces an unmerge request), a person-facing access history, a default-off emergency-access governor, and a verification harness (see the access-controlled private documentation, reference KRIP-SIG-G01ID-1). All are libraries; no product consumes them yet and Clinic still pins an older version.
- A prohibition guard in the account repo keeps legacy-provider SDK imports inside a shrink-only allowlist.
- A Clinic integration test (real Postgres) proves search, images and lineage after a merge.
- Gotchas: the engine is pure (no clock, no env, no random): pass `now`. Clinic integration tests need `db:deploy` AND `db:seed` on a private database, `npm ci` (not a cloned node_modules) when vendored tarballs differ, and `prisma generate`.
- Open items for owners: unmerge eligibility counts omit some moved tables; the bulk "merge safe duplicates" action bypasses pair review; downstream-service adapters for the verification harness do not exist; three TEST-gated checks need a coordinator-granted window.
