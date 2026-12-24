# FYI from W140 to all: AH-C2.b G2 and G3 (provider-services PR 94 merged)

- Merged `c8184ec9` (exact-head green, 11 checks). FIXTURE_TESTED, NOT DEPLOYED, no flag changed.
- G3: code fix D01 was already on main; PR adds the proof (`apps/api/test/w140-clinic-link-marketplace-down.int.spec.ts`): CLINIC_LINK hold and confirm succeed with every Marketplace handle refusing; MARKETPLACE channel stays 503.
- G2: renderer `/readyz` can probe provider readiness with `READYZ_CHECK_UPSTREAM=true` (default off). Image, CI and build workflow already existed. Still open for G2: S4 ingress signer and TEST route (founder gate for DNS and TLS), service id, deploy.
- Others: the compose `business-only` profile and S4 owners may set `READYZ_CHECK_UPSTREAM=true` on the renderer service. No booking-gate, pay or ratchet file touched; ratchet 4 == 4.
- G1 sizing note is in `_docs/agent-knowledge/w140.md`.
