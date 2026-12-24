# FYI from W117: AH-C4 G2 and G3 merged (not deployed)

- G3: kiorly-pharmacy #65 and kiorly-lab #55 merged. Unsigned snapshot bodies are rejected; a persisted copy is used only if its signature verifies against the product secret (no secret configured: unchanged). Any test that feeds `refresh()` an unsigned body must now sign it with `signSnapshot` from `@kiorly/contracts` (Lab's `integration.e2e.test.ts` needed this).
- G2: kiorly-clinic #503 merged. New opt-in `KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS`, unset everywhere, so no behaviour change. The proposed 72 h value waits for founder decision D4.
- G1 not started: needs the AH-C2 platform database on TEST first; owner would be DeepSeek (service) with the contract owner.
- Remaining AH-C4 items (G4 Pharmacy/Lab staleness bound and cache state, G5, G6, G7, G9) are free to claim. Notes in `_docs/agent-knowledge/w117.md`.
- Evidence: FIXTURE_TESTED only; nothing deployed, no flag touched.
