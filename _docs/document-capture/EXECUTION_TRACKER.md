# Document Capture execution tracker

Owner: DC-01 (W352). Founder P0 24 Dec 2026. Updated by each DC agent on its own rows only (append or edit your own rows; on a conflict keep both sides).

Statuses: NOT_STARTED, IN_PROGRESS, IMPLEMENTED, FIXTURE_TESTED, CI_VERIFIED, DEVICE_VERIFIED, TEST_DEPLOYED, TEST_VERIFIED, LIVE_DEPLOYED, LIVE_VERIFIED, ENABLED, BLOCKED, UNSUPPORTED. No percentages. A status above FIXTURE_TESTED needs a PR number, a run id or a device-matrix row as evidence in the same row. Mobile distribution is one of: not built, build, submitted, store-approved, available (never inferred from a merge). Row ids point to `INVENTORY.md`.

Snapshot: 24 Dec 2026, Clinic `origin/main` `458a54e4`. Counts: 12 platform rows, 40 workflow x platform rows (32 in-scope inventory rows tracked; CW-11 waits for its owner to classify it; the 4 mobile workflows are split across 3 platforms).

## SDK and programme rows

| Row | Product | Workflow | Platform | Agent | Priority | Implementation | PR | Tests | Device validation | TEST / LIVE deployment | Activation | Mobile distribution | Remaining blocker |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SDK-01 | Platform | Contract, mode policy, quality, registry (`packages/document-capture`) | all | DC-01 | P0 | FIXTURE_TESTED (238 jest assertions local, PR open) | business-mobile PR (see report) | jest local green; CI pending | n/a | none / none | n/a (library) | n/a | CI exact-head green and merge |
| SDK-02 | Platform | iOS adapter `ios-visionkit` | iOS | DC-02 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | needs Expo module, physical iPhone |
| SDK-03 | Platform | Android adapter `android-mlkit` | Android (GMS) | DC-03 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | ML Kit terms UNVERIFIED; physical Android |
| SDK-04 | Platform | Huawei adapter `huawei-hms` plus capture UI | Huawei (HMS) | DC-04 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | not built | HMS facts UNVERIFIED; Huawei device |
| SDK-05 | Platform | HarmonyOS adapter | Harmony | DC-04 | P3 | UNSUPPORTED | none | none | none | none / none | not enabled | not built | no RN path, no device; founder: only when demonstrated |
| SDK-06 | Platform | Shared RN SDK layer, UI, packaging | iOS, Android, Huawei | DC-05 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | after contract merge |
| SDK-07 | Platform | Web adapter and web UI (replaces CW-01/CW-02 camera code) | Web | DC-05 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | after contract merge |
| SDK-08 | Platform | Processing and compression benchmark (synthetic ar/en/fr/es) | all | DC-06 | P0 | NOT_STARTED | none | none | n/a | none / none | n/a | n/a | fixture set to be generated |
| SDK-09 | Backend | Media and backend integration (modes to upload classes, metadata fields) | server | DC-07 | P1 | FIXTURE_TESTED (`apps/api/src/document-capture`, contract `_docs/document-capture/BACKEND_UPLOAD_CONTRACT.md`) | branch `w364/doc-capture-backend` (PR number in the mailbox FYI) | 14 unit + 26 real-DB integration, synthetic files | n/a | none / none | not enabled | n/a | TEST deploy and catalogue flag pending |
| SDK-10 | Governance | Clinical-integrity guard and fitness rule against new document camera code | all | DC-11 | P0 | NOT_STARTED | none | none | n/a | none / none | n/a | n/a | after contract merge |
| SDK-11 | Platform | OCR readiness hand-off to W346 engine port | server | DC-12 | P2 | NOT_STARTED | none | none | n/a | none / none | n/a | n/a | W346 interface not merged |
| SDK-12 | Platform | Device-test matrix (physical devices, evidence format) | all | DC-14 | P0 | NOT_STARTED | none | none | none | n/a | n/a | n/a | devices to be listed |

## Workflow rows

| Row | Product | Workflow | Platform | Agent | Priority | Implementation | PR | Tests | Device validation | TEST / LIVE deployment | Activation | Mobile distribution | Remaining blocker |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CW-01 | Clinic web | components/document-camera-capture-dialog.tsx (shared by CW-03, CW-04) | Web | DC-10 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-03 | Clinic web | components/patient-clinical-section-upload.tsx | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-04 | Clinic web | components/pending-document-attachments.tsx | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-05 | Clinic web | components/medications-prescription-draft-panel.tsx | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-06 | Clinic web | features/patients/encounter-profile-documents.tsx | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-07 | Clinic web | features/encounters/encounter-detail-page.tsx (4 inputs: replace file, | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-08 | Clinic web | features/clinical/encounter-orders-panel.tsx | Web | DC-10 | P2 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-09 | Clinic web | features/patients/identity/insurance-card-field.tsx | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-10 | Clinic web | features/patients/patient-register-wizard.tsx | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-12 | Clinic web | features/clinicians/clinician-verification-page.tsx | Web | DC-10 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-13 | Clinic web | features/hr/hr-page.tsx, features/hr/employee-detail-page.tsx, feature | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-14 | Clinic web | features/expenses/expenses-page.tsx (2 inputs) | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-15 | Clinic web | features/front-desk/collect-visit-balance-card.tsx | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-16 | Clinic web | features/admin/admin-kiorly-pay-dialog.tsx | Web | DC-10 | P2 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-17 | Clinic web | features/operations/operations-page.tsx | Web | DC-10 | P2 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-18 | Clinic web | features/nurse/mar-page.tsx | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-19 | Clinic web | features/nurse/wounds-page.tsx | Web | DC-10 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| CW-20 | Clinic web | features/physio/physio-pages.tsx | Web | DC-10 | P2 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| BM-01 | Kiorly for Business | app/(tabs)/(more)/onboarding/capture.tsx (applicant onboarding documen | iOS | DC-09 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | SDK adapter for this platform not built; screen not migrated |
| BM-01 | Kiorly for Business | app/(tabs)/(more)/onboarding/capture.tsx (applicant onboarding documen | Android (GMS) | DC-09 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | SDK adapter for this platform not built; screen not migrated |
| BM-01 | Kiorly for Business | app/(tabs)/(more)/onboarding/capture.tsx (applicant onboarding documen | Huawei (HMS) | DC-09 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | Huawei capture UI and HMS facts UNVERIFIED (PLATFORM_FACTS.md) |
| BM-02 | Kiorly for Business | src/modules/field/cards.tsx PhotoCard (nurse home visit photos, consen | iOS | DC-09 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | SDK adapter for this platform not built; screen not migrated |
| BM-02 | Kiorly for Business | src/modules/field/cards.tsx PhotoCard (nurse home visit photos, consen | Android (GMS) | DC-09 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | SDK adapter for this platform not built; screen not migrated |
| BM-02 | Kiorly for Business | src/modules/field/cards.tsx PhotoCard (nurse home visit photos, consen | Huawei (HMS) | DC-09 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | Huawei capture UI and HMS facts UNVERIFIED (PLATFORM_FACTS.md) |
| MP-01 | Patient app / Marketplace | apps/mobile/app/(tabs)/records.tsx plus src/lib/files.ts (record vault | iOS | DC-08 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | SDK adapter for this platform not built; screen not migrated |
| MP-01 | Patient app / Marketplace | apps/mobile/app/(tabs)/records.tsx plus src/lib/files.ts (record vault | Android (GMS) | DC-08 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | SDK adapter for this platform not built; screen not migrated |
| MP-01 | Patient app / Marketplace | apps/mobile/app/(tabs)/records.tsx plus src/lib/files.ts (record vault | Huawei (HMS) | DC-08 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | not built | Huawei capture UI and HMS facts UNVERIFIED (PLATFORM_FACTS.md) |
| MP-02 | Patient app / Marketplace | apps/mobile/app/(tabs)/(more)/organizer.tsx | iOS | DC-08 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | not built | SDK adapter for this platform not built; screen not migrated |
| MP-02 | Patient app / Marketplace | apps/mobile/app/(tabs)/(more)/organizer.tsx | Android (GMS) | DC-08 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | not built | SDK adapter for this platform not built; screen not migrated |
| MP-02 | Patient app / Marketplace | apps/mobile/app/(tabs)/(more)/organizer.tsx | Huawei (HMS) | DC-08 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | not built | Huawei capture UI and HMS facts UNVERIFIED (PLATFORM_FACTS.md) |
| MP-04 | Patient app / Marketplace | Web apps/web/src/features/patient-organizer/OrganizerPage.tsx, pages/R | Web | DC-08 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| MP-05 | Patient app / Marketplace | Web apps/web/src/features/provider-application/parts.tsx (applicant do | Web | DC-09 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| MP-06 | Patient app / Marketplace | Ops console: OnboardingBatchPage, CmsDamPanel, AccountDetailPage, Ente | Web | DC-10 | P2 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| PH-01 | Pharmacy | Pharmacy pages/RxQueue.tsx ("rx.scan") | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| PH-02 | Pharmacy | Pharmacy pages/KiorlyConnect.tsx (licence) via kiorly-connect.controll | Web | DC-10 | P2 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| LB-01 | Lab | Lab features/portal/DoctorPortalPage.tsx | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| LB-02 | Lab | Lab features/kiorly/KiorlyConnectPage.tsx (licence) via kiorly-connect | Web | DC-10 | P2 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| LB-03 | Lab | Lab features/phleb/PhlebApp.tsx (capture="environment", image/*) plus  | Web | DC-10 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| RD-01 | Radiology | Radiology apps/web/public/ris-ui.js:259 upload control | Web | DC-10 | P1 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
| DN-01 | Dental | Dental apps/dental-web/public/js/views/records.js (filesTab, POST /v1/ | Web | DC-10 | P0 | NOT_STARTED | none | none | none | none / none | not enabled | n/a (web) | SDK web adapter not built; screen not migrated |
