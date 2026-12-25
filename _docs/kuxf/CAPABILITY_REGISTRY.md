# KUXF capability registry

Version 0.1 (phase 1 discovery, 25 Dec 2026). Owner: KUXF-01 (W353). Canonical: this file is the single registry; other repos and agents link to it and never copy it. Companions in this folder: `APPLICABILITY_MATRIX.md`, `OWNERSHIP_AND_FILE_MAP.md`, `EXECUTION_TRACKER.md`, `PLATFORM_FACTS.md`, `WAVE_PLAN.md`. Document Capture (DC-01, W352) is a separate workstream: its inventory and tracker live in `_docs/document-capture/` and are linked here, never restated.

Evidence labels: CODE-READ (source read at the commit below, nothing executed), UNVERIFIED (not confirmed), FIXTURE_TESTED / DEPLOYED are not claimed anywhere in this file. Public repo: no secrets, no findings, no invention details. The private Aesthetics repo was not read.

## 1. Method and limits
- Read-only. `git grep` and `git show` against `origin/HEAD` of each repo (no checkout, no install, no tests run, no other agent's worktree opened). Greps were keyword-based, then each hit cluster was opened and read; a keyword hit alone was never counted.
- Classification is by what the source shows. `FIV` (fully implemented and verified) needs device and deploy evidence that phase 1 did not collect, so no row is `FIV`. `IND` is used only where the source itself says the artefact is not served. Deployment and flag defaults are UNVERIFIED for every row.
- Missing means "no implementation found by CODE-READ in the repos below", not "cannot exist".

| Repo (scan key) | Commit read (`origin/HEAD`) |
|---|---|
| clinic (Clinic, Nurse, Physio) | `b2be49ef` |
| ui-components | `a7e46a2` |
| backend-components (`@kiorly/platform`) | `c0512da` |
| business-mobile (Kiorly for Business app) | `4ba69dd` |
| marketplace (Kiorly app `apps/mobile`, web, ops, api) | `7a4aa218` |
| dental `94c5db1`, radiology `250fc12`, pharmacy `bf0f04a`, lab `83a44eb` | as listed |
| account (Passport, IdP) `32e20e2`, migration-hub `86df4d5`, provider-sites `86e43d3`, provider-services `097eecc` | as listed |
| pay-contract `64b4a0a`, contracts `c91c1da`, patient-identity `dbc5cf9`, health-twin `8fa76d2`, erx-core `ec91496` | as listed |
| shall-control-center `2276f2ef` (separate desktop product), workspace `3aac5bc7` | as listed |

## 2. Headlines
- Strongest shared-worthy assets already exist in one place only: Biz offline queue and vault, Biz scanner and scan router, Biz deep-link resolver, Passport WebAuthn on the IdP, `@kiorly/vertical-framework` queue core, `field-visit` package.
- The two mobile apps are a copy-paste pair: 12 source files are byte-identical and 22 more share a path and have diverged (34 shared paths under `src/`). Both consume `@kiorly/mobile-foundation` as a vendored tarball that today holds only `env-icons`.
- Not found anywhere (all products): wallet passes, NFC, OS widgets and shortcuts, Bluetooth LE, HealthKit/Health Connect/Huawei Health, AR, on-device AI, notification action buttons, paste-assisted entry, drawn-signature capture, HMS adapters.
- Four independent web or mobile offline queues exist (Biz, Clinic drafts, pharmacy POS, lab phlebotomy) with different safety rules: see POLICY-01 and POLICY-02.

## 3. Counts per capability (rows by classification)

A row is one implementation cluster or one gap, not a file. Counts are computed from the tables in section 4. `FIV` is empty everywhere: nothing was device-tested or deploy-checked in phase 1.

| Capability | FIV | INI | PAR | DUP | DIS | IND | MIS | UNS | Rows |
|---|---|---|---|---|---|---|---|---|---|
| CAP-01 Barcode / QR | - | 2 | 1 | 3 | - | - | 1 | - | 7 |
| CAP-02 Biometrics, passkeys, step-up | - | 2 | 1 | - | - | - | 2 | - | 5 |
| CAP-03 Offline-first | - | 4 | - | 1 | - | - | 1 | - | 6 |
| CAP-04 Background sync | - | - | 1 | 1 | - | - | 1 | - | 3 |
| CAP-05 Network adaptation | - | - | 1 | - | - | - | 1 | - | 2 |
| CAP-06 Media optimisation | - | 1 | - | 1 | - | - | 1 | - | 3 |
| CAP-07 Smart forms | - | - | 1 | 2 | 1 | - | - | - | 4 |
| CAP-08 Printing and labels | - | 2 | - | 2 | - | - | 1 | - | 5 |
| CAP-09 Secure sharing | - | 2 | - | 2 | - | - | 1 | - | 5 |
| CAP-10 Deep links | - | 1 | - | 2 | - | 1 | - | - | 4 |
| CAP-11 E-signature and consent | - | 3 | - | 1 | - | - | 1 | - | 5 |
| CAP-12 Voice dictation | - | 1 | - | - | 2 | - | 1 | - | 4 |
| CAP-13 Smart search | - | 2 | - | 1 | - | - | 1 | - | 4 |
| CAP-14 Accessibility | - | 2 | - | 1 | - | - | - | - | 3 |
| CAP-15 Adaptive layouts | - | 1 | - | 2 | - | - | - | - | 3 |
| CAP-16 Clipboard-assisted entry | - | - | - | 1 | - | - | 1 | - | 2 |
| CAP-17 Wallet passes | - | - | - | - | - | - | 1 | - | 1 |
| CAP-18 Notification actions | - | 1 | - | 2 | - | - | 1 | - | 4 |
| CAP-19 NFC | - | - | - | - | - | - | 1 | - | 1 |
| CAP-20 Widgets and shortcuts | - | - | - | - | - | - | 1 | - | 1 |
| CAP-21 Bluetooth medical devices | - | 1 | - | - | - | - | 1 | - | 2 |
| CAP-22 Health platform data (HealthKit, Health Connect, Huawei Health) | - | - | 1 | - | - | - | 1 | - | 2 |
| CAP-23 Wearables | - | - | - | - | - | - | 1 | - | 1 |
| CAP-24 Medication reminders | - | - | - | 1 | - | - | - | - | 1 |
| CAP-25 Digital queue | - | 1 | - | 1 | - | - | 1 | - | 3 |
| CAP-26 Mobile-to-desktop handoff | - | 1 | - | 1 | - | - | 1 | - | 3 |
| CAP-27 AR | - | - | - | - | - | - | 1 | - | 1 |
| CAP-28 On-device AI | - | - | - | - | - | - | 1 | - | 1 |
| CAP-29 Device capabilities (permissions, haptics, secure storage, HMS adapters) | - | 1 | - | 1 | - | - | 1 | - | 3 |
| **Total** | **0** | **28** | **6** | **26** | **3** | **1** | **25** | **0** | **89** |

Legend: `FIV` Fully implemented and verified; `INI` Implemented, not integrated everywhere; `PAR` Partial; `DUP` Duplicated; `DIS` Implemented but disabled (gated); `IND` Implemented but not deployed; `MIS` Missing; `UNS` Unsupported on a platform.

## 4. Registry entries

### CAP-01 Barcode / QR
Logical package: `barcode`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `INI` | business-mobile | `src/components/scanner.tsx`, `src/lib/scanRoute.ts`, `app/(tabs)/(more)/pharmacy/barcode.tsx` | Universal scanner sheet on `expo-camera` CameraView (qr, ean13/8, code128/39, upc, datamatrix, itf14, pdf417), debounce, manual entry, pure router by code shape. Used by pharmacy, lab, onboarding capture. Kiorly app has no scanner. | ? |
| `DUP` | clinic, pharmacy, lab | `apps/api/src/growth/provider-links/qr-svg.ts`, `apps/api/src/modules/growth/qr-svg.ts` (x2) | One QR SVG encoder, byte-identical in three repos (same git blob). | ? |
| `DUP` | dental, lab, account, marketplace, control-center | `dental-api/src/qr.ts` (own encoder v1-10), `lab .../specimens/qr.ts` (own encoder v1-6), `account dev-idp/src/qr.ts` (qrcode-generator), `marketplace apps/web/src/components/QrImage.tsx`, `shall-control-center remote-relay/src/qr-code.js` (own encoder) | Five further independent QR producers (four different implementations plus one npm wrapper). | dental: Y |
| `DUP` | business-mobile, marketplace | `src/lib/qrImage.ts`, `src/components/QrSaveButton.tsx`, `src/modules/pay/PayQr.tsx` (Biz); `qrcode` dependency plus `types-qrcode.d.ts` (Kiorly app) | QR rendering on both mobile apps via the `qrcode` npm package, separately wired. | ? |
| `INI` | pharmacy | `apps/api/src/modules/inventory/gs1.ts`; flag `pharmacy.serial_scan`; device registry class `barcode_scanner` | GS1 parsing on the server; Biz `scanRoute.ts` re-implements GTIN shape checks (partial duplication of GS1 logic). | ? |
| `PAR` | pharmacy, lab | `apps/web/src/lib/kiorly-passport-scan.ts` (x2, same name, different blobs), `PassportScanPanel` | Web Passport-QR scan panels; no shared web camera scanner (BarcodeDetector or library) found; keyboard-wedge scanners UNVERIFIED. | ? |
| `MIS` | all | Huawei Scan Kit adapter, web camera barcode, Kiorly app scanner | No implementation found. | ? |

### CAP-02 Biometrics, passkeys, step-up
Logical package: `biometrics`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `PAR` | business-mobile | `src/auth/lock.tsx` (`expo-local-authentication`) | App re-lock after background grace (default 30 s) using the OS biometric prompt. It is a screen lock over an existing server session, not authentication and not step-up; disabled on web. | ? |
| `INI` | account (Passport IdP) | `apps/dev-idp/src/*`, `apps/passport-ui/src/pages/*`, `packages/idp-provider/src/recovery/*`; flag `account.passkeys`; `@simplewebauthn/server` and `/browser` | WebAuthn/passkey registration and assertion, MFA policy, alternate-factor policy, recovery with passkey verifier hook. Web only; no native passkey client in either mobile app. | Y |
| `INI` | backend-components, clinic, marketplace | backend-components `src/auth/*` (break-glass, jwt guard, internal roles, effective-access); clinic `apps/api/src/auth/kiorly-oidc.service.ts`; marketplace `apps/ops/src/auth/*` | Server-side privileged step-up and MFA pool, per product, wired differently. | ? |
| `MIS` | marketplace | Kiorly app has no `expo-local-authentication` | No app lock, no biometric re-auth on the patient app. | ? |
| `MIS` | all | Native passkeys (Credential Manager, ASAuthorization), HMS/Harmony biometric and FIDO paths | UNVERIFIED on Huawei (see PLATFORM_FACTS). | ? |

### CAP-03 Offline-first
Logical package: `offline`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `INI` | business-mobile | `src/offline/{queue,mutate,vault,network,readCache,SyncDriver}`, `Docs/OFFLINE_SYNC.md`, `app/(tabs)/(more)/sync.tsx` | Most complete offline write queue: AES-256-GCM vault keyed in Keychain/Keystore, per-owner FIFO, idempotency key, base-revision precondition, conflict parking (never silent overwrite), `clinical` flag, ordering (`after`), queueable allow-list with online-only list for Rx sign, lab approve, money. Offline classes are implicit in `queueable`. | Y (`core-offline`, `offline-vault`) |
| `INI` | clinic | `apps/web/src/features/patients/onboarding/offline/*`, API `patient-onboarding/offline-drafts.*`; flag `patients.offline_drafts` | Encrypted offline registration drafts with sync endpoint and race test (web). | Y (sync race integration test) |
| `INI` | clinic | `apps/web/src/lib/pwa.ts`, `vite.config.ts` workbox cache `kiorly-today-offline`, `lib/phi-runtime-cache.ts` | PWA with NetworkFirst runtime cache of dashboard, appointments, patients (PHI); sign-out purge logic. | Y (`phi-runtime-cache.node.test`) |
| `DUP` | pharmacy, lab | `apps/web/src/lib/offline.ts` (x2) | Two more IndexedDB queues: pharmacy POS (catalogue bundle plus queued sales via `/pos/sync`, queued sale carries a `payments` array: see POLICY-01) and lab phlebotomy PWA (idempotency-key write queue). Third and fourth independent offline engine next to Biz and Clinic. | ? |
| `INI` | clinic, business-mobile | `packages/field-visit/src/*`; flag `clinic.field_offline`; Biz `app/(tabs)/(more)/clinic/field/*` | Field visit lifecycle, geostamp, privacy, safety, zones as a vendored package; offline use via the Biz queue. | Y (lifecycle, privacy, safety, zones) |
| `MIS` | marketplace | Kiorly app: no queue, no read cache module | Only AsyncStorage storage helper found. | ? |

### CAP-04 Background sync
Logical package: `sync`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `PAR` | business-mobile | `src/offline/SyncDriver.tsx` | Replays on reconnect, on foreground and every 60 s while online. No OS background task (`expo-background-task` not a dependency). | ? |
| `DUP` | backend-components, pharmacy, lab, clinic, dental, radiology | `outbox.service.ts` (x3), `outbox-resilience.ts` (x5), `outbox-delivery.service.ts` (x2) | Server outbox and resilience code copied per repo (server-side delivery, not client sync, listed because the sync contract must reuse it). | ? |
| `MIS` | all | Web Background Sync / periodic sync, OS background tasks (WorkManager, BGTaskScheduler), HMS background work | No implementation found. | ? |

### CAP-05 Network adaptation
Logical package: `network-adaptation`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `PAR` | business-mobile | `src/offline/network.ts` (`@react-native-community/netinfo`) | Binary online/offline state only. No effective-type, saveData, latency estimate, adaptive payload or image quality. | ? |
| `MIS` | all | Quality-based adaptation on web and Kiorly app | No implementation found. | ? |

### CAP-06 Media optimisation
Logical package: `media-optimization`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `INI` | clinic | `apps/api/src/storage/processing/image-processor.ts` (sharp, piexifjs, quality policy, SSIM, raster hash) | Server-side image processing with quality policy. W352 (Document Capture) owns the capture side: link, do not duplicate. | Y (enhance-image node test on web side) |
| `DUP` | clinic, pharmacy | clinic `apps/web/src/lib/enhance-image.ts`, `camera-capture.ts`; pharmacy `apps/web/src/lib/scan.ts` | Client-side compression done twice with different strategies (enhance vs step-down to a character budget). | Y (clinic) |
| `MIS` | marketplace, business-mobile | Kiorly app `src/lib/files.ts` (pick to base64, 5 MB cap); no `expo-image-manipulator` in either app | No client compression on mobile; upload fails above cap. | ? |

### CAP-07 Smart forms
Logical package: `smart-forms`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `PAR` | ui-components | `src/react/{TextField,SelectField,DateTimeField,Combobox,FileField,Dialog}.tsx` | Accessible form primitives. No draft, autosave, dirty-state, masks or schema-driven engine. | Y (`a11y` axe script) |
| `DUP` | business-mobile, marketplace | `src/components/KeyboardForm.tsx` | Byte-identical keyboard-avoiding form wrapper in both mobile apps. | ? |
| `DUP` | clinic, radiology, provider-services | clinic web `visit-record-page`, `lab-order-composer`, `clinician-verification-page` (ad hoc autosave); radiology `apps/api/src/forms.ts`; provider-services `applicant-portal/applicant-questions.ts` | Per-screen draft and form logic; server-driven question engine only in provider onboarding. | ? |
| `DIS` | clinic | flags `patients.id_ocr_draft`, `patients.voice_draft`, `patients.kiosk` | Registered flags for OCR and voice drafts with reception review; implementation status of the OCR and voice paths UNVERIFIED. | ? |

### CAP-08 Printing and labels
Logical package: `printing`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `INI` | clinic | `apps/api/src/billing-platform/{thermal-templates,bilingual-pdf,pdf-latin}.ts`, `apps/web/src/lib/prescription-print.ts`; workspace `platform/engines/thermal-width.ts` | Thermal receipt and bilingual PDF templates in four languages; print is a stateless render, so a retry re-renders and never repeats a transaction. | ? |
| `DUP` | clinic, backend-components, lab | `bilingual-pdf.ts` (x2), `pdf-latin.ts` (x3) | PDF helpers copied between repos. | ? |
| `DUP` | pharmacy, lab, dental, radiology | `apps/web/src/lib/print.ts` (x2), `portal-print.js` (x2) | Web print helpers (blob window plus `window.print()`) copied per product. | ? |
| `INI` | pharmacy | `apps/api/src/modules/devices/{device-registry,device-registry.contract,receipt-layout}.ts` | Device compatibility registry (receipt printer, barcode scanner, cash drawer, card terminal); evidence levels simulated unless a human attaches a report. | ? |
| `MIS` | all | Mobile printing (`expo-print`, AirPrint, Android print), label printers (ZPL, ESC/POS), print-job record with idempotency | No implementation found. | ? |

### CAP-09 Secure sharing
Logical package: `secure-sharing`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `INI` | clinic | `apps/api/src/marketplace/record-share.service.ts` (flag `clinic.record_share_patient_app`), `clinical/rx-share.service.ts`, `messaging/appointment-reschedule-token.service.ts` | Consent-based record share and token links, each with its own token logic. | ? |
| `DUP` | business-mobile, marketplace | `src/lib/shareLink.ts` (Biz), `src/modules/referral/InviteShare.tsx` (Kiorly app) | Native share sheet helpers written twice. | ? |
| `INI` | provider-sites, backend-components | provider-sites `packages/{revocation,revocation-feed,purge-order}`, backend-components `src/media-purge` | Revocation and purge for published snapshots; a model for expiring access. | ? |
| `DUP` | clinic, pharmacy, lab, account | `auth/handoff.ts` and `handoff.store.ts` (x3), `kiorly-home/src/handoff.ts`; `vertical-framework` check-in token | Each feature mints its own signed or one-time token; no common secure-share token service. | ? |
| `MIS` | all | Common expiring-link / one-time-token service with revoke and audit; PHI-free link previews | No implementation found. | ? |

### CAP-10 Deep links
Logical package: `deep-links`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `INI` | business-mobile | `src/lib/deepLink.ts`, `app/+native-intent.tsx`, `src/lib/pendingRoute.ts`, `src/hooks/useDeepLinkReplay.ts`, `config/patient-link-hosts.json` | Closed route table (`kiorly://open/<key>:<id>`), no URL-valued parameters, no token read from a link, replay after sign-in. | Y (`deep-link.test`) |
| `DUP` | marketplace | `apps/mobile/src/lib/{deepLink,deferred-link,linkRef,pushTap,pushRoute}.ts`, `app/+native-intent.tsx`, `lib/passport-v3/linkIntent.ts` | Second resolver with the same safety intent but different code (184 vs 76 lines); deferred deep links only here. | ? |
| `IND` | backend-components, account | backend-components `src/market/app-links.ts` and controller; account `apps/kiorly-home/app-links.ts`, `config/domains.ts` | AASA and assetlinks rendered from config; the file states Apple Team ID and Android fingerprint are NEEDS_HUMAN, so the files are not served in production until supplied. | ? |
| `DUP` | clinic, pharmacy, lab | `growth/provider-links/link-tags.ts` (x3 identical), `link-code.ts`, `link-counters.ts`, `link-touch.ts` (pharmacy and lab identical) | Provider referral link code, tag and counter modules copied across repos. | ? |

### CAP-11 E-signature and consent
Logical package: `signature`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `DUP` | backend-components, pharmacy, lab | `consent.service.ts` (x3), `consent.controller.ts` (x2) | Patient consent service in three places. | ? |
| `INI` | workspace | `platform/engines/provider-esign.ts`, `digital-trust-provider.ts`, `digital-trust-mock.ts` | E-signature provider port; every result carries `legalValidity: NOT_ASSESSED`; mock only. | ? |
| `INI` | erx-core, clinic | erx-core `src/{signer,signing,trust}.ts`; clinic `clinical/rx-signer.ts` | Cryptographic prescription signing (not a drawn signature); other flags and locks apply. | ? |
| `INI` | clinic, marketplace | flag `clinic.passport_consent_v1`; marketplace `apps/web/src/lib/consent.ts`, mobile `lib/growthConsent.ts` | Consent capture per feature. | ? |
| `MIS` | all | On-screen signature capture, signed consent receipts with hash, witness flow | No implementation found. | ? |

### CAP-12 Voice dictation
Logical package: `voice`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `DIS` | clinic | `apps/api/src/clinic-ai/scribe-stt.provider.ts`; flag `clinic.ai_scribe` (gate: Meta approval plus consent copy) | Server-side scribe STT, deterministic stub in dev; production options name external providers. Data handling not verified, so keep OFF until verified. | ? |
| `DIS` | clinic, dental, radiology, nurse | flags `*.dictation` (physio, nurse, dental, radiology), `patients.voice_draft` | Flags registered; no implementing module found outside the flag registries (UNVERIFIED). | ? |
| `INI` | workspace | `platform/engines/provider-speech.ts` | Provider port for speech. | ? |
| `MIS` | all | On-device recognition, mic capture UI, human-confirm review step | No implementation found. | ? |

### CAP-13 Smart search
Logical package: `search`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `INI` | clinic | `apps/web/src/components/{global-patient-search,nav-palette}.tsx` | Server-backed patient search and navigation palette. | ? |
| `INI` | business-mobile | `src/lib/search.ts` | Aggregates three product search endpoints into routed hits; no local index. | ? |
| `DUP` | clinic, pharmacy, lab, marketplace, workspace | `apps/web/src/brand/cards/ShellKit.tsx` (same blob in four repos, differs from `kiorly-ui-components src/shell/ShellKit.tsx`) | Generated or copied shell kit kept as a target-state copy; the shared-components rule forbids this. | ? |
| `MIS` | all | Cross-product federated search with per-product authorisation, typo tolerance and Arabic normalisation as one component | No implementation found. No central patient index by rule. | ? |

### CAP-14 Accessibility
Logical package: `accessibility`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `INI` | ui-components | `a11y` script (axe), `src/headless`, docs | Web accessibility primitives and automated gate; manual review required by the Global Experience Standard. | Y |
| `INI` | business-mobile | `src/theme/a11y.ts`, `__tests__/a11y-*.test.tsx` | Touch-target minimums, text-scale caps, contrast helper. Not present in the Kiorly app. | Y |
| `DUP` | backend-components | `src/passport-v2-g1/sdk/a11y.ts` | Separate a11y helper with the same file name as the Biz one. | ? |

### CAP-15 Adaptive layouts
Logical package: `accessibility (adaptive)`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `INI` | ui-components | `src/shell/*`, `src/patterns/AppShell.tsx`, tokens | Responsive shell and RTL primitives for web. | ? |
| `DUP` | business-mobile, marketplace | `components/LayoutEditor.tsx` (identical), `lib/homeLayout.ts`, `lib/layoutSync.ts`, `lib/dashboard-engine.ts` (identical) | Customisable home layout implemented twice. `useWindowDimensions` is not used in either app: tablet and foldable layouts UNVERIFIED/missing. | ? |
| `DUP` | radiology, pharmacy, lab | `layout.ts` (same blob in three repos) | Server dashboard layout model copied three times. | ? |

### CAP-16 Clipboard-assisted entry
Logical package: `device-capabilities`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `DUP` | clinic, marketplace, pharmacy, lab, dental | inline `navigator.clipboard.writeText` copy buttons; Biz `shareLink.copyText` (web only) | Copy-to-clipboard written ad hoc in at least five repos (sampled). | ? |
| `MIS` | all | User-initiated paste assist (`ClipboardPasteButton`, async Clipboard read) with validation | Only e2e specs mention paste; no product code. | ? |

### CAP-17 Wallet passes
Logical package: `wallet`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `MIS` | all | Apple Wallet, Google Wallet, Huawei Wallet passes | No implementation found. | ? |

### CAP-18 Notification actions
Logical package: `notification-actions`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `DUP` | business-mobile, marketplace | `src/lib/push.ts` (106 vs 79 lines), `notificationChannels.ts`, `NotificationDriver.tsx`, `PushPrimer.tsx`, `pushPermission.ts` | Push registration and tap routing implemented in both apps (near-duplicates). Tap handling uses `addNotificationResponseReceivedListener`; no notification categories or action buttons. | Y (`notificationChannels.test`) |
| `INI` | backend-components, clinic | `src/comms/web-push.sender.ts`, `web-push.crypto.ts`, flag `kiorly.comms_web_push`; clinic `apps/api/src/push/push.service.ts` | Web push sender and per-product push services. | ? |
| `DUP` | pharmacy, lab | `providers/push-provider.ts`, `modules/mobile/push.service.ts` | Provider push adapters copied. | ? |
| `MIS` | all | Action buttons, quiet payloads, HMS Push Kit path | No implementation found; expo-notifications relies on FCM and APNs (PLATFORM_FACTS). | ? |

### CAP-19 NFC
Logical package: `nfc`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `MIS` | all | NFC read or write | No implementation found. | ? |

### CAP-20 Widgets and shortcuts
Logical package: `device-capabilities (widgets)`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `MIS` | all | iOS widgets and App Intents, Android widgets and shortcuts, Harmony service widgets | No implementation found. `growth.widgets` and `provider-services apps/widget` are embeddable website widgets, a different capability. | ? |

### CAP-21 Bluetooth medical devices
Discovery note (W449, 26 Dec 2026): `discovery/CAP-21-medical-devices.md`.
Logical package: `medical-devices`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `INI` | pharmacy, lab | pharmacy `modules/devices/*` (compatibility registry, simulated evidence); lab `apps/gateway` instrument protocols | Peripheral and instrument integration is registry- and gateway-based; no Bluetooth LE client. | ? |
| `MIS` | all | BLE client for glucometers, BP monitors, pulse oximeters | No implementation found. | ? |

### CAP-22 Health platform data (HealthKit, Health Connect, Huawei Health)
Discovery note (W449, 26 Dec 2026): `discovery/CAP-22-health-data.md`.
Logical package: `health-data`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `PAR` | health-twin | `src/twin/devices.ts`, `src/twin/ingest.ts` | Provider-agnostic connector registry with normalisation; real platforms are listed `not_integrated`; sandbox fixture only. | ? |
| `MIS` | all | HealthKit, Health Connect, Huawei Health clients | No implementation found. | ? |

### CAP-23 Wearables
Discovery note (W449, 26 Dec 2026): `discovery/CAP-23-wearables.md`.
Logical package: `health-data (wearables)`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `MIS` | all | Wearable ingestion | Covered by the same health-twin registry entries; no device code. | ? |

### CAP-24 Medication reminders
Logical package: `reminders`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `DUP` | pharmacy, dental, radiology, clinic | flags `*.followup_reminders` (x5); pharmacy `modules/care/care.core.ts`; marketplace `care-hub` and mobile `modules/care/CareParts.tsx` | Reminder logic per vertical on the server; no shared reminder engine, no local scheduled notifications on mobile. | ? |

### CAP-25 Digital queue
Discovery note (W449, 26 Dec 2026): `discovery/CAP-25-digital-queue.md`.
Logical package: `queue`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `INI` | radiology (packages/vertical-framework) | `@kiorly/vertical-framework` queue (QUEUE_TRANSITIONS, ticketLabel, rank), radiology `queue.ts`, `self-checkin.ts`, dental `queue.ts` | Shared queue core used by radiology and dental. | ? |
| `DUP` | lab, clinic | lab `modules/reception/queue.service.ts`, `QueueBoardPage.tsx`; clinic flags `clinic.queue_display_v2`, `patients.kiosk` | Own queue implementations beside the framework. | ? |
| `MIS` | all | Patient-facing live queue position in the Kiorly app | No implementation found. | ? |

### CAP-26 Mobile-to-desktop handoff
Discovery note (W449, 26 Dec 2026): `discovery/CAP-26-handoff.md`.
Logical package: `handoff`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `DUP` | clinic, pharmacy, lab, account | `apps/api/src/auth/handoff.ts`, `handoff.store.ts`, account `kiorly-home/src/handoff.ts` | Cross-product SSO handoff (not mobile-to-desktop) copied in three repos. | ? |
| `INI` | shall-control-center | `apps/remote-relay/src/qr-pairing.js` (approval-gated QR pairing) | The only phone-to-desktop pairing flow; belongs to the separate Control Center desktop product. | ? |
| `MIS` | all | Kiorly mobile-to-desktop handoff, Universal Clipboard style continuity | No implementation found. | ? |

### CAP-27 AR
Discovery note (W449, 26 Dec 2026): `discovery/CAP-27-ar.md`.
Logical package: `ar`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `MIS` | all | AR | No implementation found. | ? |

### CAP-28 On-device AI
Discovery note (W449, 26 Dec 2026): `discovery/CAP-28-on-device-ai.md`.
Logical package: `on-device-ai`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `MIS` | all | On-device AI | No implementation found in Kiorly products. | ? |

### CAP-29 Device capabilities (permissions, haptics, secure storage, HMS adapters)
Logical package: `device-capabilities`.

| Class | Repo | Location (evidence, CODE-READ) | What exists | Tests seen |
|---|---|---|---|---|
| `DUP` | business-mobile, marketplace | `lib/haptics.ts`, `lib/storage.ts`, `lib/motion.ts`, `components/PrivacyCover.tsx`, `theme/paper.ts`, `brand/theme.ts` (identical); `components/{AnimatedSplash,CrashScreen,UpdateGate,LanguageMenu,Icon}.tsx`, `lib/{push,format}.ts` (diverged) | Device helper layer copied between apps. Shared package `@kiorly/mobile-foundation` (vendored tarball) holds only `env-icons`. | ? |
| `INI` | business-mobile | `src/offline/vault.ts` plus `expo-secure-store`, `plugins/withPrivateRecents.js` | Secure storage and private app-switcher plugin. | ? |
| `MIS` | all | HMS and Harmony adapters (push, scan, location), permission broker, capability probe API | No HMS SDK usage found in any Kiorly app. | ? |
## 5. Duplicates to consolidate (exact copies first)
| # | Duplicate | Where | Kind | Proposed consolidation owner (see OWNERSHIP_AND_FILE_MAP) |
|---|---|---|---|---|
| D1 | QR SVG encoder | clinic, pharmacy, lab `qr-svg.ts` (same blob) plus dental, lab-specimens, account, control-center, marketplace web | exact x3, independent x5 | CAP-01 pure TS entry, one encoder with tests |
| D2 | `KeyboardForm`, `LayoutEditor`, `dashboard-engine`, `haptics`, `motion`, `storage`, `PrivacyCover`, `paper`, `brand/theme`, brand logo files | Biz and Kiorly app | exact x12 | `@kiorly/mobile-foundation` (CAP-29) |
| D3 | Diverged pairs: `deepLink`, `push`, `notificationChannels`, `homeLayout`, `layoutSync`, `Icon`, `ui`, `states`, `UpdateGate`, `LanguageMenu`, `api/client`, `i18n` | Biz and Kiorly app | diverged x22 (12 named) | per capability (CAP-10, 18, 15, 29) |
| D4 | `flag-lkg.ts`, `outbound-breaker.ts`, `webhook-signature.ts`, `plan-prices/platform-admin-hmac.guard.ts`, `link-*.ts`, `insurance-queues.ts`, `layout.ts`, `handoff.store.ts`, `passport-scan.service.ts`, `push-provider.ts` | pharmacy and lab (some also clinic, radiology) | exact | backend-components (outside KUXF scope except the capability-linked ones: link-*, handoff, consent, push, layout) |
| D5 | `ShellKit.tsx` copies | clinic, pharmacy, lab, marketplace (same blob), workspace; ui-components differs | copy of shared component | ui-components owner (Experience standard); KUXF only flags it |
| D6 | Offline engines | Biz, Clinic drafts, pharmacy POS, lab phlebotomy | four independent | CAP-03 core extracted from Biz; others migrate behind adapters |
| D7 | Outbox and resilience | backend-components, pharmacy, lab, clinic, dental, radiology | exact and near | backend-components (not a KUXF capability; sync contract reuses it) |
| D8 | `bilingual-pdf`, `pdf-latin`, web `print.ts`, `portal-print.js` | clinic, backend-components, lab, pharmacy, dental, radiology | copies | CAP-08 |
| D9 | Consent service | backend-components, pharmacy, lab | copies | CAP-11 (backend-components owner) |
| D10 | Auth handoff | clinic, pharmacy, lab, account | copies | not KUXF (identity programme); CAP-26 references only |

## 6. Policy reviews raised by this scan (coordinator ruled 25 Dec 2026; nothing changed in code)
Rulings: POLICY-01 and POLICY-02 violate the founder rule and are register risk rows (CODE-READ, owners pharmacy and Biz) with remediation lane KUXF-05b; production behaviour unchanged until the owners' remediation PR. POLICY-03 accepted (class A, sign-out purge) with an encryption-at-rest review item. POLICY-04 stays a screen lock; step-up goes to the identity owner as a REQUEST.

- POLICY-01: pharmacy POS web queue (`apps/web/src/lib/offline.ts`, KPPOS01) queues sales whose payload includes a `payments` array and syncs via `/pos/sync`. The KUXF hard rule says no offline payments or dispensing. Classification and ruling needed before KUXF-05 absorbs this code. Not changed.
- POLICY-02: `Docs/OFFLINE_SYNC.md` (Biz) lists pharmacy stock-count lines as "last write wins per lot". The KUXF rule forbids last-write-wins on financial and clinical records. Whether stock counts are in that class needs a ruling.
- POLICY-03: Clinic PWA runtime cache holds patient and appointment responses (PHI) with a documented sign-out purge. Confirm against the offline class table before reuse.
- POLICY-04: Biz `lock.tsx` is a local screen lock, not authentication. It must stay labelled that way; server-verified step-up (CAP-02) is the real control.
- POLICY-05: `clinic.ai_scribe` production options name external STT providers. Voice stays OFF until data handling is verified (rule: verified data handling and human confirmation).
- POLICY-06: Clinic `kiorly-oidc` and passkey flag `account.passkeys` exist on the IdP only; no native passkey client, so mobile "passkey" claims are unsupported by evidence.

## 7. Feature flags observed (registered names only; defaults UNVERIFIED)
Clinic, Nurse, Physio: `clinic.field_offline`, `patients.offline_drafts`, `patients.voice_draft`, `patients.id_ocr_draft`, `patients.kiosk`, `clinic.queue_display_v2`, `clinic.ai_scribe`, `clinic.physio_dictation`, `nurse.dictation`, `clinic.record_share_patient_app`, `clinic.passport_consent_v1`, `*.followup_reminders` (dental, pharmacy, radiology, physio), `dental.dictation`, `radiology.dictation`.
Platform: `account.passkeys`, `kiorly.comms_web_push`, `growth.deep_links`, `growth.widgets` (website embed), `pharmacy.serial_scan`, `pharmacy.med_sync`, `lab.device_gateway`.
Proposed new keys (none created in phase 1): one per capability increment as `kuxf.<capability>` with kill switch, registered in the contracts catalogue by the increment owner, default ON after validation per the founder directive.
Update 26 Dec 2026 (W470): 16 `kuxf.*` kill switches are now registered in the contracts catalogue (list and release state in `EXECUTION_TRACKER.md` GOV-5 and section 1a). This registry body remains the phase 1 snapshot; for current status and the package to reuse, read `EXECUTION_TRACKER.md` and `REUSE_FIRST_INDEX.md`.

## 8. Not in this registry
- Document Capture (scan, crop, enhance, OCR input): W352 `_docs/document-capture/` (inventory, SDK contract, tracker). Related existing code is referenced only in CAP-06.
- Aesthetics pipelines: out of scope. Catalogue key names that mention capture or consent media exist; their implementation was not read.
