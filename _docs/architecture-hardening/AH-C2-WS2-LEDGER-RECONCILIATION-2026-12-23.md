# AH-C2 WS2 — provider migration ledger reconciliation (read-only, 23 Dec 2026)

Evidence: MEASURED (psql via SSM, read-only) + CODE-READ (provider main 9e5c373). Status: INPUT FOR DESIGN REVIEW — no migration file changed.

## The two provider directories (provider main)
- `apps/api/prisma/migrations/`: 4 migrations + lock = 00000000000000_baseline, 00000000000001_baseline_supplement, 00000000000002_owner_access_intent, 00000000000003_demo_marker.
- `apps/api/prisma/split/provider/migrations/`: 4 migrations + lock = 20261219142208_data_split_inbox_replica, 20261219225803_provider_site_models, 20261219233851_provider_site_dental_models, 20261220121635_brand_values_kiorly.

## Middle names: which leadgers actually ran on TEST
- `platform` ledger: 230 rows (only real ledger). Its names are the PLATFORM-timestamped equivalents, not the provider directory names:
  - 20270309090000_demo_marker (provider dir: 00000000000003_demo_marker)
  - 20271230400000_data_split_inbox_replica (provider split: 20261219142208_data_split_inbox_replica)
  - 20271231130000_brand_values_kiorly (provider split: 20261220121635_brand_values_kiorly)
  - 20271231160000_owner_access_intent_outbox (provider: 00000000000002_owner_access_intent)
  - 20271220710000_provider_site_booking_v5f, 20271221100000_provider_sites_v6b — no same-name provider file (need mapping).
- split_marketplace / split_provider / split_platform ledgers: 1 row each with the same name 20261219142208_data_split_inbox_replica (copy ledger from the split rehearsal).

## Conclusion (for WS2 ledger report)
The provider directories' migration names do NOT match the applied platform ledger names. The applied state is a single platform ledger; a per-database ledger does not exist yet. WS2 needs a name mapping + baseline decision (authoritative ledger per DB) before any cutover. No migration file was edited.
