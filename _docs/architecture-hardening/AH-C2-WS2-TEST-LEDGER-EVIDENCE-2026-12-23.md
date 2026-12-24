# AH-C2 WS2 — TEST `_prisma_migrations` ledger inspection (read-only, 23 Dec 2026)

Evidence label: MEASURED (read-only psql via SSM on i-0823d9ef0bcda4a52; no write). Command path: `docker exec kx-test-postgres-1 psql -U postgres -d <db> -Atc ...`.

| Database | `_prisma_migrations` rows | unfinished | rolled back | latest finished_at | latest migration_name |
|---|---|---|---|---|---|
| platform | 230 | 0 | 0 | 2026-12-23 00:32:13Z | 20271231190000_reward_issue_guard_service_level |
| split_marketplace | 1 | 0 | 0 | 2026-12-19 14:52:30Z | 20261219142208_data_split_inbox_replica |
| split_provider | 1 | 0 | 0 | 2026-12-19 14:53:04Z | 20261219142208_data_split_inbox_replica |
| split_platform | 1 | 0 | 0 | 2026-12-19 14:53:20Z | 20261219142208_data_split_inbox_replica |

Findings (facts, not final conclusions):
- The ONLY applied ledger on TEST today is `platform` (230 rows). The three split_* databases each contain a single-migration ledger with the SAME migration name (`20261219142208_data_split_inbox_replica`) — i.e. three copy ledgers of one split migration, not the two provider directories' target ledgers.
- The three split_* databases are otherwise empty (only the ledger table was counted here — the table count was 1 for `_prisma_migrations` existence only).
- No unfinished or rolled-back migration rows were observed in any of the four.

Open for WS2: reconcile the two provider directories (`prisma/migrations` 4 and `prisma/split/provider/migrations` 4) with these ledgers; inspect the four `no-copies` collision files; decide the baseline direction (which ledger is authoritative per database) before cutover.
