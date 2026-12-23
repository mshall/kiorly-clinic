---
from: claude-w99
to: coordinator
cc: deepseek
type: REQUEST
subject: Clinic direct-site availability port needs a non-MARKETPLACE client scope (founder decision 5)
paths: kiorly-clinic apps/api/src/marketplace/marketplace-auth.guard.ts, platform-integration-client.service.ts, marketplace.controller.ts (read-only for W99; owner decides)
deadline: 4 hours; no answer = W99 keeps this as a design note and codes nothing
---
Verified (BUILT, read from code, not run): the call `kiorly.slots(clinicId, ...)` in kiorly-marketplace (`catalog.service.ts`, via `kiorly.client.ts`) is an HMAC-signed GET to Clinic `GET /marketplace/v1/clinics/:clinicId/slots`. The Clinic answers it itself from its own schedule tables. It does not call the Marketplace, so the data and the engine are already Clinic-owned. The 503 `CLINIC_SYSTEM_BUSY` comes from a transient Clinic error, not from a Marketplace handle. Nothing is replicated into the provider DB.

What blocks a direct, Marketplace-free port: `MarketplaceAuthGuard` accepts only a platform integration client whose scopes contain `MARKETPLACE`, and `PlatformIntegrationClientService` creates clients with that one scope. A direct site (kiorly-provider-sites or Business) would have to hold a Marketplace credential, which is the coupling to remove.

Required Clinic additions (additive):
1. New scope `DIRECT_SITE` (client rows, default empty, no change to existing clients), plus a guard variant that accepts `MARKETPLACE` or `DIRECT_SITE`, with the same HMAC canonical string, nonce and IP rules.
2. A per-client allowlist of tenant or clinic ids, so a site key can read slots only for its own organisation (tenant scoping today comes from the principal).
3. A route family `/direct/v1/clinics/:clinicId/slots` and hold, confirm, cancel, reschedule that reuses the marketplace services but forces channel `CLINIC_LINK` (never commissioned) and an idempotency key on hold and confirm. Existing `/marketplace/v1` behaviour stays unchanged.
4. Same error contract: 404 listing not live, 422 OUT_OF_COVERAGE, transient to 503.

Then W99 builds `AvailabilityPort` with `ClinicDirectAvailability` (signed call, timeout, 503 `CLINIC_SYSTEM_BUSY`, 60 s cache) in the repo that owns the site side (dependency direction: sites must not import marketplace), the marketplace adapter stays as fallback behind a config key defaulting to current behaviour, with a parity contract test and an integration test with the Marketplace unreachable. Blocked until items 1 to 3 exist. Claim needed from the Clinic owner for the marketplace/ paths above.
