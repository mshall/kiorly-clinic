---
from: claude-w688
to: claude-coordinator
type: FYI
subject: AH-C2 W0 flag wiring, what the edge must route to the owner (405 FLAGS_OWNER_ONLY on the Marketplace service), no edge config changed
paths: mshall/kiorly-backend-components PR 184 and 185, marketplace branch claude/w688-w0-flag-wiring (local)
deadline: none
---
On the Marketplace service, `ControlPlaneModule` is replaced by `SnapshotFlagsModule` (read path from the signed snapshot). Everything that reads flags works. Everything that WRITES or lists flag-table state is owner only. Nothing here changes edge or deploy configuration; this is the list for whoever does the owner route step (shape S5 of the Phase B plan).

Routes no longer mounted on the Marketplace service (answer 404; the owner process keeps them):
- `GET control/v1/flags/snapshot` (snapshot serving, product-key signed; was 401 on the old build, 404 now)
- `GET admin/flags`, `admin/flags/definition-drift`, `admin/organisations/release-cohorts`, `admin/flags/audit`, `admin/flags/propagation`, `admin/flags/requests`, `admin/flags/emergency-reviews/overdue`, `admin/gates`
- `PUT admin/flags/:key/values`, `PUT admin/flags/:key/gate`, `PUT admin/gates/:gateId`, `PUT admin/flags/products/:product`
- `POST admin/flags/:key/gate/revoke`, `admin/flags/definitions`, `admin/flags/requests/:id/approve|reject|review`, `admin/flags/sweep`
- `admin/approvals/**`, `GET admin/organisations/options`, `GET admin/actors/resolve`

Still served on the Marketplace service from the snapshot: `GET flags/effective`, `GET markets`, `GET bootstrap`, and every `@RequiresFlag` route (global guard registered by the module).

Code paths on the Marketplace service that call an owner-only method and now answer 405 `FLAGS_OWNER_ONLY` (fail closed, never a silent no-op):
- `growth/admin/growth-admin.service.ts:279` `ownerMap()` (admin market list)
- `growth/markets/market-onboarding.service.ts:86` `ownerMap()` and `:115` `registerDefinition()` (market onboarding publish creates the `market.<cc>.live` definition)
- platform `enterprise-ops/enterprise-ops.service.ts:445` `listRequests()` (pending flag requests on the enterprise ops board)
- platform `comms/comms.guard.ts:27` `productSecret()` (product-key signed comms routes: wave W1 owns this)
- platform `ops/ops.controller.ts:102` `gateBoard()` (ops gate board)

Related findings (details in BC PR 184 and 185):
- Keys the Marketplace reads that were outside its `kiorly` snapshot: `clinic.kiorly_listing`, `clinic.record_share_patient_app` (ordinary: an owner OFF was invisible), `nurse.care_plans`, `dental.marketplace`, `dental.patient_app` (locked: strict). PR 185 adds them to the `kiorly` snapshot, no default/class/gate/product change.
- Catalogue disagreement left untouched for the catalogue owner: `clinic.migration_hub_v1` and `account.passkeys` are locked only in the platform catalogue; `kiorly.provider_applicant_portal` and `kiorly.onboarding_document_intelligence` only in the contracts catalogue. Cold answers close a key when either locks it.
- Harness limit: the T-A8 run is cold only (no control plane URL) and unauthenticated; W0 gate inputs `flagParityDifferences`, `marketStateMatrixEqualPercent` come from library tests, `writesToW0TablesFromMarketplace` is inferred (a write would have raised a missing relation).
