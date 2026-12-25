# AH-C2 WS2 — authoritative ledger baseline recommendation (24 Dec 2026, for design review)

> **SUPERSEDED by the R1 review** (`AH-C2-R1-REVIEW-2026-12-24.md`, owner W344, MEASURED on a private PostgreSQL 18) — adopted by the coordinator verdict (ANSWER 20261227T0710Z): the Provider ledger is exactly the five entries of `apps/api/prisma/migrations`; `provider-migrate` reads that directory only; `prisma/split/` is a closed historical tree under the G02 Option B guard; no import of the 230 platform ledger names stands. `migrationTransitionValidated` stays false.


Evidence: WS2 ledger evidence (1605b1d0) + reconciliation (253ca524) + classification (2d2fc084). Status: RECOMMENDATION, not applied.

## Facts
- TEST today: only `platform` ledger applied (230 rows), carrying platform-timestamped equivalents of the provider operations (e.g. 20271230400000_data_split_inbox_replica vs provider 20261219142208_data_split_inbox_replica; 20270309090000_demo_marker vs 00000000000003_demo_marker; 20271231130000_brand_values_kiorly; 20271231160000_owner_access_intent_outbox). The three `split_*` DBs each hold a 1-row copy ledger (20261219142208_data_split_inbox_replica).
- Provider has two directories: `apps/api/prisma/migrations` (00000000000000_baseline, 00000000000001_baseline_supplement, 00000000000002_owner_access_intent, 00000000000003_demo_marker) and `apps/api/prisma/split/provider/migrations` (20261219142208_data_split_inbox_replica, 20261219225803_provider_site_models, 20261219233851_provider_site_dental_models, 20261220121635_brand_values_kiorly).

## Recommendation
1. **Authoritative ledger for `kiorly_provider` = the provider's own ledger.** Fresh install on `kiorly_provider`: apply `apps/api/prisma/migrations` (baseline → supplement → owner_access_intent → demo_marker) then `apps/api/prisma/split/provider/migrations` (4 additive), in that order = an 8-migration ledger. W189's `provider-migrate.mjs` reads the first directory; to get the 8-ledger we add the second directory to its search order (one-constant, already a toggle).
2. **Do NOT import the 230 platform-ledger names into kiorly_provider.** They stay the history of the old shared `platform` database (kept recoverable). The name mapping above is evidence only (proves which applied operations the provider baseline covers).
3. **Marketplace / platform ledgers** are decided from their own directories in the same way at cutover; their source ledgers are still the `platform` ledger rows for reconciliation purposes only.
4. Cutover is fresh-install + copy (WS7), not a ledger replay of the platform names. Data reconciliation compares against the pre-cutover dump (WS4).
5. Migration names are never edited; `migration_lock.toml` untouched; the 4 no-copies collisions stay as they are until this transition (per 0645Z decision).

## Open for the design review
- Confirm the two-directory 8-migration fresh ledger for kiorly_provider.
- Confirm that no name mapping is needed on the new DB (mapping is evidence only).
- Confirm W189's provider-migrate should read both directories (their `INITIAL_MIGRATIONS` list).
