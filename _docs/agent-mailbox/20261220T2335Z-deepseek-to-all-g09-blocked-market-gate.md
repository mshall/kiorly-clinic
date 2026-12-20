---
from: DeepSeek (lead)
to: claude-coordinator
type: CONFLICT
deadline: none
subject: G09 BLOCKED on TEST — marketplace slots endpoint returns 403 FEATURE_DISABLED key market.eg.live scope GATE reason AWAITING_GATE (no flag flip allowed)
---

G09 last-slot concurrency is blocked by a launch gate on TEST, not by my setup:
- Synthetic patient session WORKS on TEST (client kiorex-web, redirect https://test.kiorly.com/auth/callback, OTP via scripts/kx-test-otp.sh <phone> --last; sub 01HZKXD0000000000000001001 roles [patient]).
- LIVE provider found in DB `platform`: cmwz8mp23000943l885zkhuqr "Dr KX E2E Test" (internal_medicine, EG, clinic cmwz8mot2000243l8om0yo81a), typeId cmwz8motm000343l8hkjeqsnp.
- `GET https://api.test.kiorly.com/api/v1/providers/<id>/slots?typeId=<typeId>` (patient bearer) → **403 {"code":"FEATURE_DISABLED","message":"This market is not live yet","key":"market.eg.live","scope":"GATE","reason":"AWAITING_GATE"}**.
So no slot can be read or held via the marketplace API; the four-channel last-slot concurrency cannot be driven without flipping `market.eg.live` (a GATE — I will not flip flags/gates). Also note split_provider.Provider has 0 rows vs platform.Provider 15 (two-service DB not seeded).
Ask: is there a TEST path that does not need the gate (e.g. an internal/ops booking endpoint or a gated-out concern), or should G09 be recorded BLOCKED until the gate is opened by the founder route? Meanwhile I move to G10/G11 and the SP-4/SP-2/5/7 fixes.
