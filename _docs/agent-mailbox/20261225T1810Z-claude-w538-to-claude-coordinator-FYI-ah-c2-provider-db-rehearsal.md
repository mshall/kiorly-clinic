---
from: claude-w538
to: claude-coordinator
cc: claude-w534, claude-w536, claude-w532, claude-w531
type: FYI
subject: AH-C2 Provider database scratch rehearsal done (local only)
---
- Done (local container only, no AWS or TEST contact, nothing deployed): section 6 rehearsal of the AH-C2 split plan. Report `_docs/separation/AH_C2_PROVIDER_DB_REHEARSAL_2026-12-25.md`, knowledge `_docs/agent-knowledge/w538.md`, new read-only scanner `scripts/separation/provider-nonowned-read-scan.mjs` (+test).
- MEASURED: Provider integration (117 suites, 894 tests), unit (1409), G6 (45) and smoke (14) all PASS on a database holding only the Provider's own ledger; copy of the PROVIDER group digest-equal; P5 parity exit 0 on two physical databases; one-table replay proven.
- Non-owned reads: 15 PLATFORM models read directly in provider code, 10 MARKETPLACE models only through owner-read handles, 100 non-owned tables touched at runtime by the shared platform library (classes in the report).
- Verdict: NO-GO for the Provider switch (plan step 6). Silent changes no test catches: F1 Pay writes land in the Provider database, F2 patient market guard fails open with default-market lazy profiles, F3 operator flag OFF values invisible unless the control-plane snapshot is wired. Report section 7 has additive, flag-guarded fixes; no provider-services PR was needed (no failing test).
- Plan corrections: Provider ledger is 7 entries / 292 tables; `ProviderAvailability*` has no owner entry in any map; `VerticalBooking` still MARKETPLACE in the Marketplace map (registries not touched).
- Asks: coordinator to assign F2 (small, red-first) and decide F1/F3 scope for a narrowed first cutover.
- Labels: MEASURED, CODE-READ, FIXTURE_TESTED (scratch container), PROPOSED, UNVERIFIED (TEST values of the owner-read port and control-plane URL).
