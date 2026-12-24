# Document Capture inventory (W352 / DC-01, phase 1)

Status: BUILT (read-only inventory). Method: `git grep` on each repo's `origin/main` as fetched on 24 Dec 2026 (Clinic `458a54e4`, business-mobile `4ba69dd`, marketplace `8943f9ab`, pharmacy `bf0f04a`, lab `83a44eb`, radiology `250fc12`, dental `94c5db1`, ui-components `a7e46a2`), patterns: file inputs, `capture=`, `getUserMedia`, `BarcodeDetector`, `expo-camera`, image/document pickers, `FileInterceptor`, base64 upload bodies, OCR, PDF and image libraries. No worktree of another agent was read. Private Aesthetics repo: NOT read (out of scope; its documented capture interfaces only, none consulted in phase 1).

Limits of the method (UNVERIFIED parts are labelled): a grep misses dynamically built inputs (the Dental web input was found only by a second pass for `type: "file"`), so every owner must confirm their rows during migration (DC-09/DC-10), and DC-12 adds the fitness rule that finds new ones. Classification of a row marked `confirm` was inferred from the control name and `accept` list, not from running the screen.

Legend. Target mode: DS=DOCUMENT_SCAN, RX=PRESCRIPTION_SCAN, ID=ID_DOCUMENT, INS=INSURANCE_DOCUMENT, FIN=FINANCIAL_DOCUMENT, CON=CONSENT_DOCUMENT, HIS=HISTORICAL_RECORD, CO=CLINICAL_ORIGINAL, AO=AESTHETICS_ORIGINAL, 3D=CALIBRATED_3D_CAPTURE, DCM=DICOM_ORIGINAL, GFI=GENERIC_FILE_IMPORT, OOS=outside the SDK (not a paper document). Integration status: every row is NOT_STARTED today (no screen uses the SDK; the SDK has only a contract). Deployment: nothing migrated, so nothing deployed. Test coverage is what exists today for that screen.

## 1. Counts (source measured; rows = inventory rows below, one row can group several inputs)

| Repository | Product | Raw sites found in source | Inventory rows | In SDK scope | Helper | Out of scope (OOS) |
|---|---|---|---|---|---|---|
| kiorly-clinic web | Clinic, Nurse, Physio, front desk, HR, admin | 36 file inputs in 30 files, 1 camera dialog, 4 helper libs, 3 `getUserMedia` or QR users | 25 | 19 (CW-11 to confirm) | 1 | 5 |
| kiorly-clinic api | Media, documents, identity, onboarding | 29 `FileInterceptor` sites in 18 controllers | section 3 | server side (reuse) | n/a | n/a |
| kiorly-business-mobile | Kiorly for Business staff app | 4 `expo-camera` screens: 1 document, 1 clinical photo, 2 barcode or QR | 4 | 2 | 0 | 2 |
| kiorly-marketplace mobile | Kiorly patient app | 2 pick helpers used by 2 screens, 1 WebView `getUserMedia` | 3 | 2 | 0 | 1 |
| kiorly-marketplace web and ops | Patient web, applicant form, Ops console | 3 patient inputs, 1 applicant input, 9 ops inputs | 4 | 3 | 0 | 1 |
| kiorly-pharmacy | Pharmacy | prescription scan input, licence input, QR and barcode camera, 3 data imports | 4 | 2 | 0 | 2 |
| kiorly-lab | Lab | requisition input, licence input, camera image input, QR and barcode camera, 3 data imports | 4 | 3 | 0 | 1 |
| kiorly-radiology | Radiology | 1 upload control (`ris-ui.js`), QR camera | 2 | 1 (type to confirm) | 0 | 1 |
| kiorly-dental | Dental | 1 dynamic file input (photo, X-ray, DICOM, 3D scan, document) | 1 | 1 | 0 | 0 |
| **Total** | | | **47** | **33** | **1** | **13** |
| kiorly-ui-components | shared web | `FileField` | reuse candidate | n/a | n/a | n/a |
| migration-hub, provider-sites, account | | none found in source (Migration Hub ingests through API and the browser-execution worker; confirm) | 0 | 0 | 0 | 0 |
| kiorly-aesthetics (private) | Aesthetics | NOT READ (out of scope) | n/a | n/a | n/a | n/a |

## 2. Inventory rows

Agent column = PROPOSED owner (see WORK_SPLIT.md). All rows: integration NOT_STARTED, deployment not migrated.

### 2.1 Clinic web (`kiorly-clinic`, `apps/web/src`)

| ID | Screen / workflow | Current implementation | Document classification | Target mode | Migration requirement | Agent | Test coverage today |
|---|---|---|---|---|---|---|---|
| CW-01 | `components/document-camera-capture-dialog.tsx` (shared by CW-03, CW-04) | `getUserMedia` stream or `<input capture="environment">` on mobile browsers, canvas JPEG, then `enhance-image.ts` | paper documents and clinical files (mixed) | DS (caller passes mode) | Replace with SDK web adapter; delete duplicate camera code after the fitness rule lands | DC-10 | `apps/web/e2e/onboarding-passport.spec.ts` touches capture (confirm) |
| CW-02 | `lib/camera-capture.ts`, `lib/platform.ts`, `lib/enhance-image.ts`, `lib/image-mime.ts` | helper trio behind CW-01; `enhance-image` already passes clinical profiles through unchanged and only re-encodes avatar, logo, HEIC fallback or over the 25 MB cap | helper, no screen | n/a | Port the pass-through rule into the SDK policy; retire helpers once CW-01, CW-03, CW-04 are migrated | DC-10 | unit tests exist for helpers (confirm) |
| CW-03 | `components/patient-clinical-section-upload.tsx` | file input (pdf, image, txt, multiple) plus CW-01 | patient clinical sections (lab, radiology, other) | DS or CO per section (confirm per section) | Section to mode map; SDK import and scan | DC-10 | none found |
| CW-04 | `components/pending-document-attachments.tsx` | file input (multiple) plus CW-01 | attachments before a record exists | DS | SDK scan and import | DC-10 | none found |
| CW-05 | `components/medications-prescription-draft-panel.tsx` | file input (pdf, image, txt) | paper prescription | RX | SDK scan, RX mode | DC-10 | none found |
| CW-06 | `features/patients/encounter-profile-documents.tsx` | 3 inputs (lab, radiology, prescription; image or pdf, multiple) | lab report, radiology report, prescription | DS, DS, RX | SDK scan and import per slot | DC-10 | none found |
| CW-07 | `features/encounters/encounter-detail-page.tsx` (4 inputs: replace file, 3 attachment slots) | file inputs (pdf, image, txt) | encounter attachments (mixed) | DS or CO per slot (confirm) | Slot to mode map | DC-10 | none found |
| CW-08 | `features/clinical/encounter-orders-panel.tsx` | file input (pdf) | order result document | DS | SDK import (pdf) | DC-10 | none found |
| CW-09 | `features/patients/identity/insurance-card-field.tsx` | file input (jpeg, png, webp) | insurance card | INS | SDK scan | DC-10 | none found |
| CW-10 | `features/patients/patient-register-wizard.tsx` | file input (pdf, image) | ID or registration document (confirm) | ID | SDK scan, ID mode | DC-10 | none found |
| CW-11 | `features/patients/patient-detail-page.tsx` | file input (jpeg, png, webp) | patient photo (confirm: not a paper document) | OOS or CO (confirm) | Owner decision | DC-10 | none found |
| CW-12 | `features/clinicians/clinician-verification-page.tsx` | file input (pdf, image) to `clinician-verification.controller`; W346 document-intelligence reads it server side | clinician licence | ID | SDK scan; keep server pipeline and W346 hook | DC-10 | `onboarding/document-intelligence.node.test.ts` (server) |
| CW-13 | `features/hr/hr-page.tsx`, `features/hr/employee-detail-page.tsx`, `features/admin/admin-create-employee-panel.tsx` | file inputs (pdf, image) | employee documents (ID, contract) | ID or DS | SDK scan | DC-10 | none found |
| CW-14 | `features/expenses/expenses-page.tsx` (2 inputs) | file input (pdf, image) to `expenses.controller` (`proof`) | expense proof | FIN | SDK scan, FIN mode | DC-10 | none found |
| CW-15 | `features/front-desk/collect-visit-balance-card.tsx` | file input (image, pdf) to `front-desk.controller` (`receipt`) | payment receipt | FIN | SDK scan | DC-10 | none found |
| CW-16 | `features/admin/admin-kiorly-pay-dialog.tsx` | file input (pdf, image) to `kiorly-billing-payments.controller` | payment proof | FIN | SDK scan | DC-10 | none found |
| CW-17 | `features/operations/operations-page.tsx` | file input (pdf, image, txt) to `operations.controller` | operations document | DS | SDK scan | DC-10 | none found |
| CW-18 | `features/nurse/mar-page.tsx` | `<input capture="environment">` (jpeg, png, pdf) to nurse MAR order photo | medication administration photo | CO (confirm) | Raw camera, never transformed | DC-10 | none found |
| CW-19 | `features/nurse/wounds-page.tsx` | `<input capture="environment">` (jpeg, png, webp, heic) to `nurse-wc.controller` (`CLINICAL_PHOTO` limit) | wound photograph | CO | Raw camera, never transformed (integrity guard, DC-11) | DC-10 | none found |
| CW-20 | `features/physio/physio-pages.tsx` | file input for exercise library media | staff content, not patient paper | GFI | Import only | DC-10 | none found |
| CW-21 | `features/patients/identity/fill-from-text-dialog.tsx` | file input (audio or text) for identity fill | voice or text note | OOS (audio) | none; outside paper capture | n/a | none found |
| CW-22 | Brand images: `clinics/clinic-logo-card.tsx`, `invoices/clinic-invoice-settings-panel.tsx`, `prescriptions/clinic-prescription-settings-panel.tsx`, `profile/profile-page.tsx` | file inputs (jpeg, png, webp, svg, gif) | logo, signature, avatar | OOS | none (avatar and logo re-encode stays in `enhance-image`) | n/a | none found |
| CW-23 | Data files: `onboarding/import-wizard-page.tsx`, `admin/admin-data-explorer-panel.tsx`, `pay/PayMatchingPanel.tsx`, `rep/rep-console-page.tsx` | CSV, XLSX, JSON inputs | data import, not paper | OOS | none | n/a | none found |
| CW-24 | `features/telehealth/**`, `features/clinical/encounter-scribe-panel.tsx` | `getUserMedia` for video call and audio scribe | A/V session | OOS | none | n/a | telehealth tests exist (confirm) |
| CW-25 | `features/patients/onboarding/qr-scan.ts` | `BarcodeDetector` plus `getUserMedia` for QR | QR code | OOS | none (QR scanning stays; DC-12 fitness rule must allow it) | n/a | none found |

### 2.2 Kiorly for Business staff app (`kiorly-business-mobile`)

| ID | Screen / workflow | Current implementation | Document classification | Target mode | Migration requirement | Agent | Test coverage today |
|---|---|---|---|---|---|---|---|
| BM-01 | `app/(tabs)/(more)/onboarding/capture.tsx` (applicant onboarding documents, W345 upload path) | `expo-camera` `CameraView.takePictureAsync({quality: 0.8, base64})`, `qualityHints` in `modules/onboarding/logic.ts`, JSON base64 upload (5 MB) to Provider Services applicant portal; online only | DOCUMENT, CREDENTIAL, KYB, AGREEMENT tasks | DS, ID, DS, CON by task kind | Replace camera with native scanner; move quality hints into SDK quality states; keep upload route; note W175 open question on non-DOCUMENT kinds | DC-09 | `src/__tests__/onboarding.test.tsx` (mocks `expo-camera`) |
| BM-02 | `src/modules/field/cards.tsx` `PhotoCard` (nurse home visit photos, consent checkbox) | `CameraView.takePictureAsync({quality: 0.6})`, multipart upload to `/nurse/visits/:id/photos` | wound or visit photograph | CO | Raw camera, no recompression (`quality: 0.6` is a lossy capture parameter: INTEGRITY FINDING F-1, fixed in migration) | DC-09 | `src/__tests__/wc-staff-screens.test.tsx` (mocks camera) |
| BM-03 | `app/scan.tsx`, `src/components/scanner.tsx`, `src/lib/scanRoute.ts` | `CameraView` barcode and QR scanner | barcode, QR | OOS | none; allowed by fitness rule | n/a | `pharmacy-screens.test.tsx` mocks it |
| BM-04 | `app/(tabs)/(more)/clinic/passport-scan.tsx`, `src/modules/clinic/passportScan.ts` | QR of the patient Passport | QR | OOS | none | n/a | unit tests exist (confirm) |

### 2.3 Patient app and web (`kiorly-marketplace`)

| ID | Screen / workflow | Current implementation | Document classification | Target mode | Migration requirement | Agent | Test coverage today |
|---|---|---|---|---|---|---|---|
| MP-01 | `apps/mobile/app/(tabs)/records.tsx` plus `src/lib/files.ts` (record vault) | `expo-document-picker` and `expo-image-picker` (gallery only, quality 0.8), base64 JSON to `POST me/vault/uploads` (5 MB, pdf jpeg png) | patient records | DS (scan), GFI (pick) | Add native scan entry; keep picks through SDK import; recompression policy via SDK | DC-08 | `apps/mobile` tests (confirm) |
| MP-02 | `apps/mobile/app/(tabs)/(more)/organizer.tsx` | same helpers, chunked upload `patient-organizer/uploads` | personal health organiser | HIS, DS | same | DC-08 | confirm |
| MP-03 | `apps/mobile/app/telemedicine/join/[bookingId].tsx` | WebView `getUserMedia` (call) | A/V | OOS | none | n/a | none |
| MP-04 | Web `apps/web/src/features/patient-organizer/OrganizerPage.tsx`, `pages/RecordsPage.tsx`, `pages/diagnostics/WalletPage.tsx` | file inputs; API `diagnostics.controller` upload, `patient-expenses` receipts (base64) | records, test results, receipts | DS, DS, FIN | SDK web adapter | DC-08 | confirm |
| MP-05 | Web `apps/web/src/features/provider-application/parts.tsx` (applicant documents, W345) | file input (pdf, jpeg, png, heic) | applicant licence, ID | ID, DS | SDK web adapter | DC-09 | `apps/web/e2e/apply/**` |
| MP-06 | Ops console: `OnboardingBatchPage`, `CmsDamPanel`, `AccountDetailPage`, `EnterprisePage` | file inputs (sql, csv, xlsx, pdf, png, media) | staff batch and content | GFI | Import only | DC-10 | none found |
| MP-07 | Ops console: `PayOpsPage`, `ReconciliationPage`, `ReferenceCataloguesPage`, `GeographyImport` | CSV and JSON inputs | data import | OOS | none | n/a | none found |

### 2.4 Pharmacy, Lab, Radiology, Dental

| ID | Screen / workflow | Current implementation | Document classification | Target mode | Migration requirement | Agent | Test coverage today |
|---|---|---|---|---|---|---|---|
| PH-01 | Pharmacy `pages/RxQueue.tsx` ("rx.scan") | file input with type and size states, read client side | paper prescription | RX | SDK scan, RX mode | DC-10 | confirm |
| PH-02 | Pharmacy `pages/KiorlyConnect.tsx` (licence) via `kiorly-connect.controller` `licence` (base64) | file input | pharmacy licence | ID | SDK scan | DC-10 | confirm |
| PH-03 | Pharmacy `passport-scan-panel.tsx`, `ErxWorkstation.tsx` | `getUserMedia` plus `BarcodeDetector` | QR, eRx token | OOS | none | n/a | confirm |
| PH-04 | Pharmacy `ImportCatalogueWizard`, `SettingsMore`, `wc/Reconciliation` | CSV, XLSX | data import | OOS | none | n/a | confirm |
| LB-01 | Lab `features/portal/DoctorPortalPage.tsx` | file input (pdf) | doctor requisition or prescription (confirm) | RX or DS | SDK scan | DC-10 | confirm |
| LB-02 | Lab `features/kiorly/KiorlyConnectPage.tsx` (licence) via `kiorly-connect.controller` | file input, base64 | lab licence | ID | SDK scan | DC-10 | confirm |
| LB-03 | Lab `features/phleb/PhlebApp.tsx` (`capture="environment"`, image/*) plus API `home-collections/:id/label-photo` | camera input and `BarcodeDetector` | sample label photo | CO | Raw camera, never transformed | DC-10 | `apps/web/e2e/verify.spec.ts` (confirm) |
| LB-04 | Lab `PassportScanPanel`, `ImportWizard`, `SettingsExtras` | QR camera, CSV, logo image | QR, data, brand | OOS | none | n/a | confirm |
| RD-01 | Radiology `apps/web/public/ris-ui.js:259` upload control | `label.btn.ghost.file` (type of file UNVERIFIED: DICOM or report) | radiology study or report | DCM (confirm) | Import only, never transformed | DC-10 | confirm |
| RD-02 | Radiology `apps/web/public/app.js` | `BarcodeDetector` QR | QR | OOS | none | n/a | confirm |
| DN-01 | Dental `apps/dental-web/public/js/views/records.js` (`filesTab`, `POST /v1/attachments`, base64, 6 MB, kinds PHOTO, XRAY_IMAGE, DICOM_FILE, DOCUMENT, SCAN_3D; accept jpeg png webp pdf .dcm .stl) | dynamic file input | dental photographs, X-rays, DICOM, 3D scans, documents (mixed) | CO, DCM, 3D (import), DS per kind | Kind to mode map; `DOCUMENT` kind may use the scanner, all others never transformed | DC-10 | confirm |

### 2.5 Other repos
`kiorly-ui-components` `src/react/FileField.tsx` (web file chooser with drag and drop) is a reuse candidate, not a screen. `kiorly-migration-hub`, `kiorly-provider-sites`, `kiorly-account`: no capture or upload control found in source. `kiorly-aesthetics`: not read.

## 3. Server side already in place (reuse, do not duplicate)

| Item | Where | Use for the SDK |
|---|---|---|
| Magic-byte sniffing, size limits, image and audio guard | Clinic `apps/api/src/patient-identity/upload-guard.ts` (`sniffType`, `guardUpload`, `uploadLimitsFromEnv`) | server-side authority behind every SDK upload; client checks stay hints |
| Upload scan port and scanning storage wrapper, upload kinds | Clinic `apps/api/src/storage/{scanning-upload-blob.storage,upload-blob.storage,upload-kind}.ts`, `e47-upload-scan.integration.test.ts` | malware scan before storage |
| Media route limits and clinical media | Clinic `apps/api/src/clinical/clinical-media.ts` (`MEDIA_ROUTE_LIMIT`: document, clinical photo, clinical video), `common/upload-errors.ts` | per-class limits; SDK modes map onto these classes |
| Document intelligence (fixture) and W346 engine port | Clinic `apps/api/src/onboarding/document-intelligence.ts`; W346 owns the provider-agnostic engine interface in `kiorly-workspace` `platform/engines/document-intelligence*.ts` (claim row, not yet merged as of this inventory) | OCR readiness: SDK only prepares input and hands over; extraction stays server side |
| Applicant upload path and local ClamAV scanner | W345 in provider-services `apps/api/src/applicant-portal/**` | BM-01 and MP-05 upload target |
| Patient record vault | marketplace `apps/api/src/records/vault.controller.ts` (`me/vault/uploads`, encrypted, content endpoint) | MP-01 target |
| Chunked uploads | marketplace `patient-organizer` (`uploads`, `chunks`, `complete`) | large scans, resume |
| Web file chooser, progress, sequential upload helpers | `kiorly-ui-components` `FileField`; Clinic `components/upload-progress-bar.tsx`, `lib/upload-files-sequentially.ts` | web UI building blocks |
| Shared mobile package pattern | `kiorly-business-mobile` `packages/mobile-foundation`, vendored as a tarball into the patient app | SDK package home (see SDK_HOME_DECISION in README.md) |
| Mobile quality hints, offline queue ids | business-mobile `modules/onboarding/logic.ts` (`qualityHints`, `base64Bytes`), `src/offline/queue` | seed for quality checks; offline drafts |

Gaps found: no native document scanner anywhere; no PDF assembly on device; no multi-page flow on mobile; every mobile upload is base64 JSON (5 MB cap); the one lossy capture parameter on a clinical photo (BM-02); OCR is server side only (fixture today).
