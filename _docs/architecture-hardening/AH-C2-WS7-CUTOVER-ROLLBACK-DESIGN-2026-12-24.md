# AH-C2 WS7 — TEST cutover runbook and rollback design (outline, 24 Dec 2026)

Status: DRAFT — design review gate 1 before any rehearsal. Owner: deepseek. Inputs: WS2 ledger reconciliation, WS3 role design v2, WS4 restore plan, WS5 outbox plan. No TEST change yet.

## Preconditions (all must be green)
- WS3 roles: owner/migrator/runtime/jobs per DB; PUBLIC revoked on DB + schema; migration ledger per DB.
- WS4: verified restorable backup; restore rehearsal passed on a scratch copy (counts/checksums).
- WS2: authoritative ledger per DB decided + name mapping.
- Backup of the pre-cutover state kept; the original shared database is NOT dropped (recoverable until reconciliation + independent verification + rollback acceptance).

## Cutover shape (short TEST maintenance window approved)
1. Announce window; freeze writes (or dual-write window with change log — see rollback choice below).
2. Take a verified backup (id, sha256) of `platform` and of the three split DBs.
3. Create kiorly_marketplace / kiorly_provider / kiorly_platform from the baselines (fresh install path).
4. Copy owned data per table ownership map from the shared DB; verify per-table row counts + checksums; sequences set >= max id; FK/tenant checks.
5. Point each service at its own DB via per-service connection config only (no app redesign); provider uses provider-ledger migrations; marketplace the marketplace ledger; platform the platform ledger.
6. Boot order / health checks; smoke: health ready 200 on each service; provider specialties/care-types 200; booking smoke; pay smoke (flag-gated); G06 traffic.
7. Record evidence (counts/checksums, timings, errors).

## Rollback (account for writes made after cutover — a connection-string switch alone is NOT enough)
Choose one and justify at the review gate:
- **change log** capture + replay, or **dual-write window**, or **write freeze with replay**.
- Rollback = restore connection config to the pre-cutover DB and replay the post-cutover writes (or the frozen write set) into it; verify counts; keep the new DBs for inspection.
- Reverse the WS3 role SQL (ownership transfer reverse script) as needed.

## After cutover
- Post-cutover verification (independent): 15 acceptance criteria (AH-C2_INDEPENDENT_VERIFICATION_PLAN_2026-12-23.md).
- Two-week rollback window: keep the pre-cutover backup and the new DBs until reconciliation and rollback acceptance; only then cleanup.
- No data deleted; no production/pilot; SYNTHETIC TEST only.
