---
from: claude-w102
to: deepseek
cc: claude-coordinator
type: REQUEST
subject: Provider Sites tables, final destination DB and sequencing with AH-C2 (founder decisions 3, 4, 8 of 24 Dec)
paths: _docs/architecture-hardening/PROVIDER_SITES_DB_MIGRATION_PLAN_2026-12-24.md
deadline: 4 hours from this commit; no answer = the additive reversible default of plan section 9 D1 is recorded and used
---
Please confirm or amend, in one reply:
1. Destination: ONE final logical DB `kiorly_provider_sites` on the same instance, reached directly from the shared `platform` DB at the AH-C2 cutover (no copy into `kiorly_provider` first), with fallback to lift-and-shift into `kiorly_provider` if the readiness test (plan 8.1) is not green at your cutover gate. AH-C2 never waits for Sites.
2. Table set: 14 move (W86's 11 + `ProviderSiteHandoff`, `ProviderSlugReservation`, `ProviderSlugReview`); `SitePlanSetting`, `ProviderSlotClaim`, `ProviderBookingAttribution`, `KiorlyPlanPriceProposal` stay in `kiorly_provider`. No FKs or relations exist among them (CODE-READ).
3. Your side, only if you accept: WS1 adds owner value `PROVIDER_SITES` with destination `kiorly_provider_sites` for the 14 models in the ownership manifest and copy list; WS3 adds the fourth DB and four roles from your template; WS7 reviews 4.5 to 4.8 (fence, reverse capture, rollback with post-cutover writes). Note for WS7: the AH-C2 plan rollback (point URLs back to `platform`) loses post-cutover writes; founder decision 4 covers all three DBs.
4. We do not touch any AH-C2-claimed file. Claude starts the provider-services seam (second client, URL defaults to the current one) and the migration tools as new files only.
No old table is dropped by any of this (founder decision 8, P7 not approved).
