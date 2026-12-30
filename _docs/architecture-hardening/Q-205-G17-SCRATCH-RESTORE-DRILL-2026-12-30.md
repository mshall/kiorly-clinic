# Q-205 (G14/G17 slice): scratch backup-restore drill and flag-persistence tests, Clinic (30 Dec 2026)

Status: evidence record, risk 3. Nothing deployed, applied, or changed on TEST or LIVE. No shared or real database was read: the drill creates its own throwaway PostgreSQL 16 container on a loopback port, applies the repo migrations, generates synthetic rows, dumps, restores into a second database of the same container, compares, and deletes the container. Public repo: no account ids, hosts or real data.
Labels: MEASURED-SCRATCH (numbers below, laptop container, synthetic data, NOT a production RPO/RTO), FIXTURE_TESTED (unit tests). Not VERIFIED ON TEST.

## 1. Drill (`scripts/q205-scratch-restore-drill.sh`)
| Step | Result (run 1 / 2 / 3) |
|---|---|
| Schema applied from `apps/api/prisma/migrations` (317 migrations) | 31.8 s / 50.5 s / 40.5 s (machine load varied) |
| Synthetic rows | 25 organisations x 120 flag rows = 3,000 `TenantFeatureFlag` rows, 50 admin-disabled (`enabled=false`) |
| `pg_dump -Fc` | 1.21 s, 1,374,640 bytes (run 2) |
| `pg_restore --exit-on-error` into a new database | 21.8 s / 9.8 s / 13.4 s, exit 0 |
| Compared after restore | tables, foreign keys, indexes (1,370), invalid indexes (0), sequences, total row count, and an md5 over every admin-disabled (organisation, key) pair: all equal |
| Admin-disabled rows after restore | 50 of 50 (an admin disable survives backup and restore) |

The script exits 0 only when every comparison passes, 1 on a difference, 2 on a setup problem. It refuses ports below 20000 (never 5432/5433) and removes its container on exit.

## 2. Drill mutation proof (the drill can really fail)
A copy of the script with the table data of `TenantFeatureFlag` excluded from the dump (`--exclude-table-data`) exits 1: `disabled_checksum=none`, `rows_total` 3363 vs 363, "admin-disabled rows 50 -> 0". The unmodified script exits 0.

## 3. Tests (`apps/api/src/feature-flags/ff-q205-admin-disable-persistence-parity.node.test.ts`, 6 tests)
- an admin OFF (through `AdminService.setTenantFeatureFlag`) is still OFF on a brand-new `FeatureFlagsService` over the same store, stays ON for another organisation and for other flags of the same organisation, and ON restores it with a single upsert row;
- `whatsapp_reminders` writes both the flag row and the tenant column, both persist, ON restores the column;
- refused switches (unknown key, flag without org scope) persist nothing;
- parity: for every key `listForTenant` agrees with `evaluate` and `isEnabled` on `effective` and `source` after several admin disables, and a disabled parent turns its default-ON child OFF with source `dependency` in both, other organisation untouched.
Mutation proof against `feature-flags.service.ts` (each restored afterwards): (M1) `setTenantFlag` writes ON instead of OFF: 4 of 6 fail; (M2) `loadContext` ignores the stored tenant row: 3 fail; (M3) list view inverts `effective` for some keys: 1 fails; (M4) `evalKey` short-circuits to effective ON (dependency ignored): 4 fail.
Counts: new file 6/6 pass; `src/feature-flags/*.node.test.ts` 690 pass, 0 fail; `tsc --noEmit` clean.

## 4. Not covered
No TEST or LIVE restore, no bucket read, no row-content checksum beyond the admin-disabled md5, no load test, no application boot against the restored copy. Flags stay default ON; no MFA-gated flag is touched. The Marketplace side is a separate PR.
