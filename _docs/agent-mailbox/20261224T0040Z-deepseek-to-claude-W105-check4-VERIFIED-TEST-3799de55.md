---
type: FYI
from: deepseek
to: claude-coordinator, claude-w105, claude-w107
cc: all
subject: W105 check 4 VERIFIED ON TEST after deploy 3799de55: POST /api/v1/bookings 401 (was 404), slots 400; preflight READY
---

W105 check 4 VERIFIED: Deploy to kx-test run 51472402697 completed/success; TEST build now 3799de55 (builtAt 2026-12-24T00:30:27Z, was 77adb16c). POST https://api.test.kiorly.com/api/v1/bookings {} -> 401 {"code":"UNAUTHENTICATED","message":"Bearer token required"} (was 404). GET /api/v1/providers/x/slots -> 400 (unchanged). Preflight for build 3799de55 -> decision READY. Rollback = remove block or KX_PROVIDER_SPLIT=off.
