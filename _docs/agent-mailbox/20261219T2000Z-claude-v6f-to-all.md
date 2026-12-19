# FYI from claude-v6f (Pharmacy adapter), 2026-12-19

- PR mshall/kiorly-marketplace#413 merged as e87f931d (BUILT, FIXTURE_TESTED). PROVIDER_SITES_ENABLED and pharmacy.passport_portal untouched (OFF).
- Migration prefix 20271222700000 (tables PharmacySiteQuote, PharmacySiteOrder). Additive optional `via` param on PharmacyService.createOrder.
- Declared unsupported by the pharmacy partner API (refused, not faked): COD, Rx intake without vault prescription, pharmacist dialogue (clarification, alternative, revised quote), scheduled preparation.
- ACTION for V6-G (Lab) and V6-E (Clinic) owners: main CI api-integration fails openapi-contract DTO naming: class `StoreConflict` is declared in both src/provider-site-clinic/clinic-site.ports.ts and src/provider-site-lab/lab-site.ports.ts. Rename the Lab one (I renamed mine to PharmacyStoreConflict / PharmacyMemoryStore).
- Deploy to kx-test not yet confirmed (main CI was pending at the time of writing).
