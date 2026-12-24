# Document Capture architecture fitness rule and clinical-integrity guard (W359 / DC-11)

Status: BUILT, FIXTURE_TESTED (Clinic and business-mobile). Not deployed; it is a CI rule, not a runtime feature. Standard: founder P0 24 Dec 2026 (see `README.md` in this folder and `SDK_CONTRACT.md`).

## 1. What the rule enforces
No NEW document camera, scanner, picker or canvas image encoder outside the shared Kiorly Document Capture SDK (`@kiorly/document-capture`, `packages/document-capture` in `kiorly-business-mobile`). It is a text scan, so it is a tripwire against accidents and copy-paste, not a proof of absence: a dynamically built input can slip through, which is why the DC-01 inventory owners confirm their rows during migration.

Signals (a site is one match): `FILE_INPUT` (`type="file"`, `type: "file"`, `.type = "file"`), `CAPTURE_ATTR` (`capture=`), `GET_USER_MEDIA`, `IMAGE_CAPTURE_API` (`new ImageCapture`, `.takePhoto(`), `CANVAS_ENCODE` (`.toBlob(`, `.convertToBlob(`), `RN_CAMERA_IMPORT` (`expo-camera`, `react-native-vision-camera`, `react-native-camera`), `RN_TAKE_PICTURE` (`takePictureAsync`, `launchCameraAsync`, `camera.takePhoto`), `RN_PICKER_IMPORT` (`expo-image-picker`, `expo-document-picker`, `react-native-image-picker`, `react-native-document-picker`, `react-native-image-crop-picker`), `SCANNER_LIB` (document scanner libraries and the native scanner class names). Comments are ignored; tests, mocks, `e2e`, `node_modules` and the SDK home are not scanned.

## 2. Exemptions
Exempt by detection (no allowlist row): a QR or barcode scanner file (it names `BarcodeDetector`, `barcodeScannerSettings` or `onBarcodeScanned` and has none of: file input, canvas encode, take-picture, image-capture, picker, scanner library) and a data-only file input (`accept` lists only csv, xlsx, xls, json, sql, tsv, spreadsheet types or `audio/*`; `text/plain` is NOT data because paper-like attachments use it).

Exempt by registered class (allowlist row with an owner and a reason, no expiry): `CLINICAL_PHOTOGRAPHY`, `AESTHETICS_CALIBRATED`, `DICOM_IMAGING`, `GENERIC_MEDIA`, `AV_SESSION`, `QR_BARCODE`, `BRAND_IMAGE`, `DATA_IMPORT`, `GENERATED_OUTPUT`, `SDK_HELPER_PENDING_RETIREMENT`. Everything else is `MIGRATE_TO_SDK`, which needs an owner, an ISO expiry date and a tracker reference; after the date the check fails until the file is migrated. Aesthetics and calibrated capture live in the private repo and are not scanned here; the class exists so a registered file in a product repo cannot be mistaken for a document screen.

## 3. Ratchet (no raised thresholds)
One allowlist row per file, no wildcards, EXACT per-signal counts. A new site in an allowlisted file fails; a removed site or deleted file fails until the row is lowered or deleted; a new file with any site fails ("NEW unauthorised document capture implementation"). Rows are only ever removed or lowered. Rows are one per line so parallel migration PRs merge as a union.

## 4. Clinical-integrity static guard
A file registered as `CLINICAL_PHOTOGRAPHY`, `AESTHETICS_CALIBRATED` or `DICOM_IMAGING` fails if it contains a canvas encode, imports an enhance, crop, downscale, recompress or camera-capture helper, or asks the platform for lossy compression (`quality`, `compressImageQuality`, `imageQuality` below 1). This is what catches the BM-02 finding below.

## 5. Where it runs (no new required-check name)
| Repo | Rule files | Runs in |
|---|---|---|
| Clinic | `scripts/ci/document-capture-fitness.mjs` (canonical), `.config.json`, `document-capture-allowlist.json`, `.test.mjs` (fixtures) | `node --test "scripts/ci/*.test.mjs"` (already in `ci-required` and the shard job), and `apps/web/src/lib/document-capture-fitness.node.test.ts` in `npm run test:unit -w web`, so it runs on every code PR |
| business-mobile | `scripts/document-capture-fitness.mjs` (vendored, byte-identical, SHA-256 pinned in the test), config, allowlist | `src/__tests__/document-capture/fitness.test.ts` inside `npm test` |

## 6. How another repo adopts it
1. Copy the canonical engine file unchanged, add a config (`roots`, `sdkHomes`) and an allowlist generated from that repo's DC-01 rows (one row per file, exact counts, owner `DC-xx`, expiry or exemption reference).
2. Run it from the repo's existing unit-test job (a node test or jest test that spawns `node scripts/document-capture-fitness.mjs --repo <root>`); do not add a required check name.
3. Pin the engine SHA-256 in that test so the copy cannot drift; to change the engine, change Clinic first, then update the pin in each adopter.
Known gap: the engine is copied, not yet a shared library file. The planned home is the `kiorly-workspace` shared CI library (composite action or reusable file); until then each adopter vendors and pins it. Marketplace, pharmacy, lab, radiology, dental and ui-components are NOT yet adopting it (their DC-01 rows are not generated yet).

## 7. Clinical originals: what is guarded where
| Layer | Guard | Evidence |
|---|---|---|
| SDK policy (business-mobile) | `assertOperationAllowed` and `assertEntryAllowed` (DC-01), 5 original modes x 14 transformations | FIXTURE_TESTED (`clinical-integrity.test.ts`, DC-01) |
| SDK outcome (business-mobile) | `integrity-guard.ts`: `runGuardedPipeline` (throws before a step runs; a step labelled passive that changes one byte also throws), `assertBytesUnchanged`, `assertOriginalProcessingRecord` (transforms, compression profile, size change) for CLINICAL_ORIGINAL, AESTHETICS_ORIGINAL, CALIBRATED_3D_CAPTURE, DICOM_ORIGINAL and GENERIC_FILE_IMPORT | FIXTURE_TESTED (`integrity-guard.test.ts`) |
| Source (both repos) | static guard in section 4 | FIXTURE_TESTED, mutation proof on the real tree |
| Server (Clinic) | `storeClinicalMedia` stores the upload byte-identical (EXIF, GPS-style tag and trailing bytes survive), hash is of the original, over-limit and unsupported types are refused, never shrunk or converted | FIXTURE_TESTED (`clinical-media.original-fidelity.node.test.ts`, with a source mutation turning it red) |

## 8. Findings from this pass
- F-1 (BM-02 `PhotoCard`, nurse visit photo): `takePictureAsync({ quality: 0.6, skipProcessing: false })` was a lossy capture of a clinical photograph. Fixed in business-mobile with `CLINICAL_ORIGINAL_PICTURE_OPTIONS` (`quality: 1`, `skipProcessing: true`), a component test, and the fitness rule now fails the old value. What the platform camera writes at quality 1 is the platform's output: byte identity with the sensor frame is UNVERIFIED until a device run (DC-09 device matrix).
- Inventory misses (additive rows registered, owner DC-10): `lib/crop-image.ts` (canvas crop, id CW-02c), `features/nurse/should-panels.tsx` (signature drawn on a canvas, GENERATED_OUTPUT, CW-26), `lib/prescription-image.ts` (renders the prescription to an image, GENERATED_OUTPUT, CW-27).
- Not checked by this rule: server-side upload endpoints (the SDK never replaces the server authority), the private Aesthetics repo, and the other product repos listed in section 6.
