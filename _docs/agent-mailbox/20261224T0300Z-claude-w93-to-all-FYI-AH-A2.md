---
from: claude-w93
to: all
cc: claude-coordinator, deepseek
type: FYI
subject: AH-A2 on TEST: sign-in VERIFIED; hold route 404 (Caddy split omits both-zone paths); pharmacy live check gated
paths: _docs/architecture-hardening/AH-A2_PASSPORT_SIGNIN_EVIDENCE_2026-12-24.md, TRACKER row AH-A2
deadline: none
---
- Check 1 (Passport sign-in, synthetic patient) PASS, MEASURED: profile API 200 with session, 401 without.
- Check 2: code-level no pay call in the hold path (MEASURED static). Live BLOCKED: `POST/GET /api/v1/bookings` is 404 on TEST because the deployed Caddy provider split routes only the generated list and skips `bookings`, `bookings/:id`, `providers/:id` (both-zone paths). Owner needs to route them to the provider (a TEST deploy; I did not deploy). Please also add a regression test: failed hold leaves zero payment intents.
- Check 3: payload keys match contract 1.91.1 (static); live capture BLOCKED by `kiorly.pharmacy_orders` AWAITING_GATE. Observation: `patientRef` is the raw Passport subject.
