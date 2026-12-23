# AH-C2 — physical database independence plan (draft, 23 Dec 2026)

Status: **DRAFT / read-only design** (no change on TEST). Owner: deepseek. Reviewer: claude-coordinator.
Evidence: MEASURED on TEST a07c2f3e (SSM 4a804ba7…): `kx-test-platform-api-1`, `kx-test-platform-provider-1` and `kx-test-platform-jobs` all hold `DATABASE_URL=postgresql://***@postgres:5432/platform?schema=public` — one physical database (AH-B3). The 4 colliding migration files (below) are a symptom of that shared DB, not a code defect.

## 1. What is blocked by the shared DB (today)
- `no-copies` (provider) cannot reach zero: 4 byte-identical migration files — `apps/api/prisma/migrations/00000000000002_owner_access_intent/migration.sql` (~ marketplace `split/platform/migrations/20261220185703_owner_access_intent_outbox`), `apps/api/prisma/split/provider/migrations/20261219142208_data_split_inbox_replica/migration.sql`, `…/20261219225803_provider_site_models/migration.sql`, `…/migration_lock.toml`. Decision 0645Z: do not edit/allowlist them; they clear only when database ownership is split. So **no-copies zero is blocked by AH-C2**; G02 stays NOT PROVEN.
- `OUTBOX_CLAIM_MODE=lease` (bc #72 79953be1; flag off) and the snapshot `authoritative` mode cannot be safely enabled while both services share one database ownership boundary.
- Both services must carry the union of migrations; either side's migration can break the other.

## 2. Target (recommended: two databases, one Postgres 16 instance)
- New databases on the same `postgres` container: `kiorly_marketplace`, `kiorly_provider`. New roles: `kiorly_marketplace_owner` (owns kiorly_marketplace), `kiorly_provider_owner` (owns kiorly_provider); revoke CREATE/public on the other.
- Connection strings: platform-api + platform-jobs -> kiorly_marketplace; platform-provider -> kiorly_provider. Cross-zone access only through the signed ports (already the rule) — no cross-database joins.
- Migrations: each repo runs `prisma migrate deploy` for its own schema only (the provider's `split/provider/migrations` + its migrations become its ledger; the marketplace keeps `split/platform` + its own). The migration_lock.toml then becomes per repo (different migration lists -> different bytes). After the split the 3 sql + lock are one-owner history and the collision is gone without editing/deleting applied history.
- Optional cheaper alternative (not recommended): one DB, separate schemas + roles (same migration collision stays; weaker isolation). Keep for a fallback if the two-database cutover is rejected.

## 3. Order on TEST (no production; TEST is resetable; brief downtime accepted)
1. Freeze deploys; record build a07c2f3e (images platform:a07c2f3e, platform:f436ff27-provider-svc).
2. Take a logical snapshot (`pg_dump`) of `platform` and keep it as rollback.
3. Create the two roles and two databases; grant only their owner.
4. Run each side's migration ledger into its database (provider into kiorly_provider; marketplace into kiorly_marketplace).
5. Copy rows per table ownership from the shared database (owners from the data-split ownership manifest), verify row counts and FK-only-in-zone; then stop writes.
6. Set the per-service DATABASE_URL (compose/secret), redeploy the same build.
7. Verify: `/api/v1/health/ready` 200 both; 92-route parity smoke again; job sets (provider 30 ticks / 12 provider-only, jobs 56); outbox lease can then be switched on (OUTBOX_CLAIM_MODE=lease); re-run the G06 drills when the build changes.
8. Rollback: point the three DATABASE_URLs back to `platform` (snapshot intact) and redeploy the previous image — single switch, no code change.

## 4. What happens to the 4 colliding migration files afterwards
They stay untouched as migration history. Once each service has its own database, the marketplace's `split/platform` copies and the provider's copies are two separate ledgers (different DATABASE_URL targets) — the byte identity is then historical coincidence the guard should treat as one-owner; the split PR removes the duplicate from the consuming side's ledger by making it its own (migration_lock.toml becomes repo-specific). Until then: no allowlist, no edits.

## 5. Open questions for the coordinator
- Do the reviewer/owner accept two databases (vs schemas)?
- Is a TEST reset acceptable (drop the shared `platform` after the copy) or must the snapshot stay restorable?
- Who runs the cutover (config in kx-test compose: workspace #488 paths) and when (after SEPARATION VERIFIED on TEST)?
