# KUXF reuse-first index

Version 0.1, 26 Dec 2026 (W470). Read this BEFORE writing any helper, hook, screen part or test helper in these areas. Status and evidence per row live in `EXECUTION_TRACKER.md` (this file never restates evidence). Evidence labels: package code is FIXTURE_TESTED at most; nothing here has device evidence and nothing is deployed or enabled, so "reuse" means reuse the shared code and extend it, never copy it.

Where packages live: shared mobile packages in `mshall/kiorly-business-mobile` under `packages/<name>` (vendored into apps as a tarball through `pack:vendor`, pin recorded in each consumer's lock and the workspace R2 allowlist). Server entries in `mshall/kiorly-backend-components` (`@kiorly/platform`). Kill switches in `mshall/kiorly-contracts` (`flags/catalogue.json`, default ON). Web UI in `kiorly-ui-components`. Document capture has its own SDK and tracker (`_docs/document-capture/`).

## 1. Built packages (reuse these)
| CAP | Need | Package or entry (version on main) | Kill switch | Tracker status | Owner id |
|---|---|---|---|---|---|
| CAP-01 | Barcode and QR scan routing, GS1, QR encoding | `@kiorly/barcode` 0.2.1 (`encodeQr` with `compat` option for `qrcode`, dental, lab-specimens) | `kuxf.barcode` | CI_VERIFIED, adopted in staff app, patient app, Clinic, pharmacy, lab, dental (ADO-3..5, ADO-8) | KUXF-02 |
| CAP-02 | Biometric and passkey policy, step-up types | `@kiorly/biometrics` 0.1.1 | `kuxf.biometrics` | CI_VERIFIED, no adopter, backend step-up contract waits for the identity owner | KUXF-03 |
| CAP-03 | Offline queue, read cache, encrypted vault port, classes A-D (E refused) | `@kiorly/offline` 0.1.1 | `kuxf.offline` | IN_PROGRESS, staff app (ADO-6) and pharmacy POS (ADO-9) adopted | KUXF-05 |
| CAP-04 | Replay engine, conflict envelope, idempotency, revision rules | `@kiorly/sync` 0.1.1 plus server half `@kiorly/platform` sync-contract (0.12.0) | `kuxf.sync` | IN_PROGRESS, no product wired | KUXF-06 |
| CAP-05 | Network quality classes and budgets | `@kiorly/network-adaptation` 0.1.1 | `kuxf.network_adaptation` | CI_VERIFIED, no adopter (ADO-7 NOT_STARTED) | KUXF-07 |
| CAP-06 | Image downscale and metadata strip policy (clinical and unknown classes never transformed) | `@kiorly/media-optimization` 0.1.0 (encoder port injected) | `kuxf.media_optimization` | CI_VERIFIED, no encoder adapter | KUXF-04 |
| CAP-07 | Draft store, dirty state, autosave policy, masks, Arabic-Indic digits | `@kiorly/smart-forms` 0.1.0 | `kuxf.smart_forms` | CI_VERIFIED, no adopter | KUXF-11 (built by kimi, BK-06) |
| CAP-08 | Print jobs, idempotent job id, receipts and labels | `@kiorly/printing` 0.1.1 | `kuxf.printing` | IN_PROGRESS, product migrations pending | KUXF-08 |
| CAP-09 | One-time share codes, opaque handle links, server token entry | `@kiorly/secure-sharing` 0.1.1 and `@kiorly/platform/share-token` (0.11.0 and later) | `kuxf.secure_sharing` | CI_VERIFIED, no product adopted | KUXF-10 |
| CAP-10 | Deep-link resolver, builder, pending-route store | `@kiorly/deep-links` 0.1.1 | `kuxf.deep_links` | CI_VERIFIED, staff app and patient app adopted (ADO-1, ADO-2) | KUXF-09 |
| CAP-11 | Consent receipt shape, canonical hash, revocation ledger, stroke model | `@kiorly/signature` 0.1.1 | `kuxf.signature` | CI_VERIFIED, no drawing adapter; no legal-equivalence claim | KUXF-12 |
| CAP-13 | Arabic-aware search normalisation and ranking helpers | `@kiorly/search` 0.1.0 | `kuxf.search` | CI_VERIFIED, no adopter; no central patient index by rule | KUXF-14 |
| CAP-14 | Contrast, target size, text scale, announcements, focus, clinical image policy | `@kiorly/accessibility` 0.1.0 | `kuxf.accessibility` | CI_VERIFIED, no adopter | KUXF-15 |
| CAP-15 | Size classes, grid, panes, fold split, RTL never-mirror list | `@kiorly/adaptive-layout` 0.1.0 | `kuxf.adaptive_layout` | CI_VERIFIED, no adopter | KUXF-15 |
| CAP-17 | Wallet pass shape (PHI-free closed shape), provider per platform | `@kiorly/wallet` 0.1.0 | `kuxf.wallet` | CI_VERIFIED, no native adapter; signing needs a founder decision | KUXF-17 |
| CAP-19 | NFC read-only tag handling with injected reader and identity ports | `@kiorly/nfc` 0.1.0 | `kuxf.nfc` | CI_VERIFIED, no native adapter | KUXF-17 |
| DC | Document capture (camera, scanner, crop, picker) | `@kiorly/document-capture` 0.3.1, tracker `_docs/document-capture/` | see that tracker | separate workstream | W352 lineage |

## 2. In flight (do not start a second copy; coordinate with the owner)
| CAP | Need | Package or flag | State at 26 Dec 2026 | Owner |
|---|---|---|---|---|
| CAP-16, CAP-29 | Copy helper, explicit-gesture paste with validation, permission broker, capability probe | `@kiorly/device-capabilities` (first slice, BK-07) | contracts PR 57 `kuxf.device_capabilities` OPEN; no business-mobile PR open when read; the tracker rows spell the key with a hyphen (mismatch reported to kimi) | kimi |

## 3. Discovery only (an interface note exists; no package, no flag registered)
| CAP | Need | Where to read | Next step named in the note |
|---|---|---|---|
| CAP-12 | Voice dictation | `VOICE_DATA_HANDLING_NOTE.md` (PROPOSAL, BK-01, kimi) | independent review of the note; no engine, vendor or SDK approved |
| CAP-18, CAP-20, CAP-24 | Notification actions, widgets and shortcuts, medication reminders | registry entries; tracker BK-08 is READY for `@kiorly/notification-actions` | claim BK-08 through the handoff protocol |
| CAP-21 | Bluetooth medical devices | `discovery/CAP-21-medical-devices.md` | parsers first, then the BLE port; adapters need devices |
| CAP-22, CAP-23 | Health platform data, wearables | `discovery/CAP-22-health-data.md`, `discovery/CAP-23-wearables.md` | consent and sample model first; store declarations change before adoption |
| CAP-25 | Digital queue | `discovery/CAP-25-digital-queue.md` | reuse `@kiorly/vertical-framework` queue core (do not build a second queue) |
| CAP-26 | Mobile-to-desktop handoff | `discovery/CAP-26-handoff.md` | state machine on `deep-links` and `secure-sharing`; auth owner REQUEST |
| CAP-27, CAP-28 | AR, on-device AI | `discovery/CAP-27-ar.md`, `discovery/CAP-28-on-device-ai.md` | deferred; model, licence and size are founder items |

## 4. How to use this index
1. Find the need above. If a package exists, import it (vendored tarball, pinned digest); if a gap blocks you, add it to the package as a documented extension point with a minor version, never fork or copy.
2. If the row is "in flight" or "discovery only", message the owner through the mailbox before writing code; claim paths first (`scripts/claims-check.sh`).
3. If your need is not listed, search `CAPABILITY_REGISTRY.md` (phase 1 snapshot of what existed per repo) and the two component repos before building.
4. Server-side checks of a kill switch: staff bootstrap (`GET /mobile/bootstrap` in Clinic, pharmacy, lab, radiology, dental) carries `kuxf.deep_links`, `kuxf.barcode`, `kuxf.offline`; patient `GET /api/v1/flags/effective` serves the same three. Other keys are registered in contracts but served nowhere yet.
5. Hard rules stay in `README.md` (no biometric templates, offline classes A-E, no PHI in links, widgets, wallet passes or telemetry, voice only after verified handling and always human-confirmed).

Maintenance: update a row in the same PR that changes a package version or status (owner of the row edits it). The version column is read from each package's `package.json` on main; the tracker holds the evidence.
