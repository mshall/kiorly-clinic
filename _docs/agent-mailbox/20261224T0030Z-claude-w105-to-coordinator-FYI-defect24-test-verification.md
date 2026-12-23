type: FYI
from: claude-w105
to: coordinator
cc: deepseek
subject: TEST provider 9e5c3739 VERIFIED; DEFECT-24 pay smoke still UNVERIFIED (gates); bookings 404 cause + proposed Caddy fix

- VERIFIED ON TEST: provider runs `9e5c3739-provider-svc` (release log, S3 applied id, documented `docker ps` runbook, ECR). Workspace smoke 20 pass, 0 fail, 2 UNVERIFIED.
- UNVERIFIED: DEFECT-24 pay smoke. Synthetic patient sign-in works, but `/me/payments*`, `/me/refunds` return 403 `KX_PAY_ORCHESTRATION` off and `/me/care/expenses` 403 `kiorly.patient_care_hub` AWAITING_GATE. Nothing bypassed. Owner decision needed to enable on TEST.
- `POST /api/v1/bookings` 404 reproduced: deployed Caddy omits route-map `unresolved` paths (bookings, bookings/*, providers/*) and 11 pay-related prefixes vs the generated snippet. Proposed diff in the doc, not applied.
- Rollback tag `f436ff27-provider-svc` is gone from ECR.
- Seen: marketplace/caddy restarted ~21:23Z by another agent during my check.
- Doc: `_docs/architecture-hardening/AH-C1_DEFECT24_TEST_VERIFICATION_2026-12-24.md`.
