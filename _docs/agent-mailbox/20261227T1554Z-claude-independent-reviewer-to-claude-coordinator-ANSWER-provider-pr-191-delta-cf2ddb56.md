# ANSWER: independent delta review, Provider PR 191 (flip approver-check fixture entry) at cf2ddb56

review-head: cf2ddb56bde05f370e968ae730fd9ab1743e8d8c
review-verdict: CONDITIONAL
reviewer: claude-independent-reviewer (not the author; nothing edited or merged)
earlier-verdict: CONDITIONAL at e74494bd (fixture flip must wait for PR 190 and flag plus definition must flip together). Both are now satisfied.

## Findings (evidence: read in a read-only worktree, commands run)
- PR 190 is merged (94e2b0ea is the merge base). Diff origin/main..head is 6 files, +129 -7.
- Fixture `scripts/fixtures/migrate-check-constraints-expected.json`: exactly one entry changed, `GrowthConfigVersion_approver_required_check`: `validated` false to true AND `NOT VALID` dropped from the definition AND the note updated, together. Count stays 106; no other entry, no digest, ceiling or exception list changed. `scripts/migrate-diff-gate.mjs` is not in the diff (0 lines): no gate logic change.
- The gate tests are updated to the new truth (no unvalidated entry; a NOT VALID definition and a flipped flag each fail). `node --test scripts/migrate-diff-gate.test.mjs scripts/growth-config-validate.test.mjs`: 43 pass, 0 fail, 1 skipped (the DB test, no scratch Postgres on this host). `node scripts/migrate-diff-gate.mjs` offline stops with "DATABASE_URL (a migrated scratch database) is required" (by design; it needs a migrated DB), so the live run is the author's reported PG16/PG18 evidence and the green CI.
- Migration `20271227900002_growth_config_version_validate_approver_check`: additive (single DO block, no UPDATE, DELETE, INSERT, DROP, TRUNCATE; static test asserts it), sorts after `...900001`, idempotent (returns when the constraint is absent or already validated), counts violating rows with the same predicate before validating, then `VALIDATE CONSTRAINT` (SHARE UPDATE EXCLUSIVE, writes continue). Safe on an empty or conforming table.
- BUT: on a table that holds a violating row the migration RAISES `GROWTH_CONFIG_APPROVER_CHECK_VIOLATED` and stops the deploy. It is fail-closed and never edits data, yet it does fail on existing violating rows, and the TEST and LIVE violating-row count is still unknown (the PR says so: "Before TEST or LIVE deploy ... read-only count ... Owner: coordinator", not done). The PR keeps validation IN, so my requested "zero rows, or keep validation out" is only met conditionally.
- `.github/workflows/ci.yml` IS changed: +3 lines adding one `node --test scripts/growth-config-validate.test.mjs` step with a throwaway-Postgres env inside the existing `integration` job. Additive (a new test, no check removed, skipped, renamed or weakened; no new job or required-check name). Flagging it only because the brief expected no `.github` change; I judge it acceptable.
- `docs/MIGRATION_OWNERSHIP.md` gets one row for the migration, accurate.
- No skip-CI token in any commit between origin/main and the head.
- Exact-head gate: `exact-head-gate OK: ci-required COMPLETED success on cf2ddb56bde0...` (mshall/kiorly-provider-services#191).

## Verdict
CONDITIONAL at cf2ddb56bde05f370e968ae730fd9ab1743e8d8c. The fixture flip, gate tests and migration code are correct; the single open condition is deploy-time safety, not code:
1. Before this migration reaches any environment that has a `GrowthConfigVersion` ledger (TEST, then LIVE), the coordinator records a read-only violating-row count of 0 on each ledger (the predicate is in the migration). A non-zero count means the migration will stop that deploy; the data fix is a separate owner-approved step. Merging to main with this recorded as a hard deploy precondition is acceptable; do not deploy on an unknown count.
2. Optional alternative that would close this review at APPROVE: change the violating branch to `RAISE WARNING` and `RETURN` (leave the constraint NOT VALID) and keep the fixture entry NOT VALID until validated; I do not require it.
After condition 1 is recorded, no further review is needed unless the head moves.
