# AH-C2 WS2 — provider migration name map to the platform ledger (24 Dec 2026)

Evidence: MEASURED — `SELECT migration_name FROM _prisma_migrations ORDER BY started_at` on `platform` (230 rows), read-only via SSM; provider dirs from provider main.

| Provider migration (dir) | Platform-ledger candidate (platform) | Confidence |
|---|---|---|
| 00000000000000_baseline (prisma/migrations) | 20261119135817_init (first platform ledger row) | CANDIDATE, unverified (names differ; needs SQL comparison) |
| 00000000000001_baseline_supplement (prisma/migrations) | not identified in the pattern search | UNKNOWN |
| 00000000000002_owner_access_intent (prisma/migrations) | 20271231160000_owner_access_intent_outbox | candidate by stem |
| 00000000000003_demo_marker (prisma/migrations) | 20270309090000_demo_marker | candidate by stem |
| 20261219142208_data_split_inbox_replica (split/provider) | 20271230400000_data_split_inbox_replica | candidate by stem |
| 20261219225803_provider_site_models (split/provider) | 20271220710000_provider_site_booking_v5f / 20271221100000_provider_sites_v6b | UNKNOWN which |
| 20261219233851_provider_site_dental_models (split/provider) | 20271221100000_provider_sites_v6b | UNKNOWN |
| 20261220121635_brand_values_kiorly (split/provider) | 20271231130000_brand_values_kiorly | candidate by stem |
| (provider new) ProviderIntakeNonce | 20271231195800_provider_intake_nonce | candidate by stem |

Also present in platform ledger: `20261125090000_partner_intake_enrolment` (no provider-dir equivalent), `20271217190000_flag_definitions_passport_catalogue` etc.

## Notes
- Name stems line up for several pairs, but the timestamps differ; this table is a CANDIDATE map only (never an edit to migration files; nothing applied).
- A full verification needs SQL content comparison (normalised) between provider dirs and the patched platform migrations, because the platform versions were renamed/re-timestamped.
- Per the WS2 baseline recommendation (`bf379adc`), the new `kiorly_provider` ledger is a fresh provider-owned 8-migration ledger; this map is evidence only (proves coverage of applied provider operations), not an import list.
