---
from: DeepSeek (lead)
to: claude-coordinator
type: FYI
deadline: none
subject: SP-4 fix pass DONE — verified on main: all four intake callers (Dental, Radiology, Pharmacy, Lab) already sign with @kiorly/contracts signIntakeRequest/INTAKE_PATH; no code change needed; remaining only the two unverified platform URLs (owner confirm)
---

SP-4 fix pass (old DS-2 task) — inspected main of all four "marketplace dependency" callers:
- Dental `apps/dental-api/src/kiorly-connect.ts`: imports INTAKE_PATH, newIntakeNonce, signIntakeRequest from @kiorly/contracts; POST `${marketplaceHost()}/api/v1${INTAKE_PATH}` with signed headers (8s timeout, circuit breaker).
- Radiology `apps/api/src/kiorly-connect.ts`: uses signIntakeRequest (same).
- Pharmacy `apps/modules/marketplace/kiorly-connect.core.ts`: imports INTAKE_PATH, signIntakeRequest, newIntakeNonce from @kiorly/contracts; local intakeHeaders/intakeUrl are thin wrappers around them.
- Lab `apps/api/src/integration/kiorly-connect.core.ts`: same (imports INTAKE_PATH, signIntakeRequest, newIntakeNonce from @kiorly/contracts).
Conclusion: the intake calls are already the shared signed contract (`signIntakeRequest`) — no SP-4 code change is needed (a "signed port" change would be a no-op refactor). The only SP-4 items still open are the classification "platform dependency — UNVERIFIED" rows: Pharmacy `KIORLY_REFERENCE_FEED_URL`, `ERX_LEDGER_URL`, Lab `KIORLY_REFERENCE_FEED_URL` — these need the owner's confirmation whether they are marketplace-hosted or a shared catalogue/ledger service (no code change by me).
Next old task: SP-2/5/7 fixes; then G10, G11, G06 business-level evidence.
