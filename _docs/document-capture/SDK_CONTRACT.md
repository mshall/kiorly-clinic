# Kiorly Document Capture SDK contract v0.1.0 (canonical)

Status: BUILT, FIXTURE_TESTED locally (TypeScript types plus 238 jest assertions in the `@kiorly/document-capture` package, PR in `mshall/kiorly-business-mobile`). Not yet CI_VERIFIED, not integrated by any screen. The code is the contract; this document explains it. When they disagree, the tests win and this document is corrected.

Source: `packages/document-capture/src/*.ts` in `kiorly-business-mobile` (modes, errors, policy, quality, tempfiles, metadata, registry, i18n, strings, types).

## 1. Capture modes and the clinical-integrity rule

| Mode | Kind | Transformations | Native scanner | Raw camera | Import | Original kept beside copy |
|---|---|---|---|---|---|---|
| DOCUMENT_SCAN, PRESCRIPTION_SCAN, ID_DOCUMENT, INSURANCE_DOCUMENT, FINANCIAL_DOCUMENT | paper document | allowed | allowed | allowed | allowed | no |
| CONSENT_DOCUMENT, HISTORICAL_RECORD | paper document, legal or historical value | allowed | allowed | allowed | allowed | yes (proposed, DC-15 reviews) |
| CLINICAL_ORIGINAL | photograph or clinical file | HARD ERROR | refused | allowed | allowed | n/a |
| AESTHETICS_ORIGINAL | private pipeline input | HARD ERROR | refused | refused (owner captures) | allowed | n/a |
| CALIBRATED_3D_CAPTURE | calibrated input | HARD ERROR | refused | refused (owner captures) | refused | n/a |
| DICOM_ORIGINAL | imaging | HARD ERROR | refused | refused | allowed | n/a |
| GENERIC_FILE_IMPORT | any file | HARD ERROR (SDK never touches the bytes) | refused | refused | allowed | n/a |

Transformations are: CROP, PERSPECTIVE_CORRECT, ROTATE, DEWARP, ENHANCE_CONTRAST, BINARISE, DENOISE, SHADOW_REMOVE, RESIZE, RECOMPRESS, FORMAT_CONVERT, PDF_ASSEMBLE, METADATA_STRIP, REDACT. Passive operations (READ, HASH, COPY_BYTES, QUALITY_MEASURE, UPLOAD) are allowed everywhere.

Every SDK code path (core, adapters, optimiser, PDF builder) calls `assertOperationAllowed(mode, op)` before touching bytes. For a non-document mode it throws `CaptureError("TRANSFORMATION_FORBIDDEN")`; an unknown operation is also refused. There is no option, flag or environment variable that relaxes this. `assertEntryAllowed(mode, path)` does the same for NATIVE_SCANNER, RAW_CAMERA and IMPORT; modes owned by another pipeline (AESTHETICS_ORIGINAL, CALIBRATED_3D_CAPTURE, DICOM_ORIGINAL) accept only imported bytes (3D accepts none). Tests: 5 non-document modes x 14 transformations must all throw `TRANSFORMATION_FORBIDDEN`; 7 document modes x 14 must all pass; unknown operations throw in every mode.

Open decision DC-D1 (not a founder ask): EXIF and GPS stripping of a clinical original changes the bytes, so the original is stored unmodified and location data is removed from delivery copies server side. DC-11 and DC-06 confirm.

## 2. Capability detection
`CaptureAdapter.detect()` returns `CaptureCapabilities`: `nativeScanner` is `AVAILABLE`, `REQUIRES_COMPONENT_DOWNLOAD`, `UNAVAILABLE` or `UNVERIFIED` (the default until a device run proves otherwise), plus multi-page and page limit, gallery import, raw camera, file import, PDF output, `onDeviceProcessing: true` (a compile-time constant: an adapter that sends a document off the device cannot type-check), `needsNetworkForFirstUse` and an `unavailableReason` (NO_CAMERA, SIMULATOR, LOW_MEMORY, COMPONENT_MISSING, OS_TOO_OLD, NOT_IMPLEMENTED).

## 3. Flows
1. Core validates the request (`mode`, `maxPages`, `allowGalleryImport`, `locale`, random `requestId`) and calls `assertEntryAllowed`.
2. Adapter returns a `CaptureOutcome`: `COMPLETED` (pages, quality reports, processing metadata), `CANCELLED`, or `FAILED` with a `CaptureError`.
3. Multi-page: pages are `CapturedPage` values; add, remove, reorder and retake are session operations; page limit comes from the adapter capability and the request.
4. Preview and review are SDK UI (RN and web), using the string keys below. Retake discards that page's temp file immediately.
5. Upload preparation builds `UploadPreparation`: generated file names (never the user's), mime, size, SHA-256, an idempotency key, sanitised metadata. The server pipeline (type sniff, malware scan, checksum, limits) stays the authority; `clientChecksAreHintsOnly` is a literal `true` in the type.

## 4. Quality validation
States: `ACCEPTABLE`, `WARNING`, `UNACCEPTABLE`, `UNSUPPORTED`. Checks: BLUR, GLARE, LOW_LIGHT, LOW_RESOLUTION, CROPPED_EDGES, SKEW, BLANK_PAGE, FILE_TOO_LARGE, MIME_NOT_ALLOWED. `combineQuality` takes the worst measured state; if nothing was measured the result is `UNSUPPORTED`, never `ACCEPTABLE`. `UNACCEPTABLE` blocks submit until retake (or a person override where the owner allows it); `WARNING` lets the person continue. Thresholds are set by the benchmark (DC-05), not invented here.

## 5. Optimisation and PDF
Only document modes may be optimised, through profiles `DOCUMENT_STANDARD` and `DOCUMENT_SMALL` (names only in v0.1.0; values come from the DC-05 benchmark on synthetic multilingual fixtures: Arabic, English, French, Spanish, mixed direction, stamps, handwriting-like strokes, low contrast). No size-saving or OCR-accuracy claim is made until that benchmark reports measured numbers. PDF assembly (`PDF_ASSEMBLE`) is also a transformation and follows the same gate.

## 6. Errors
`CaptureError` has `code`, `retryable`, `messageKey` (`documentCapture.error.<CODE>`; the translations are a DC-13 deliverable) and never carries content, names or paths. Codes: TRANSFORMATION_FORBIDDEN, SCANNER_NOT_ALLOWED_FOR_MODE, RAW_CAMERA_NOT_ALLOWED_FOR_MODE, IMPORT_NOT_ALLOWED_FOR_MODE, CAPTURE_DELEGATED_TO_OWNER, PERMISSION_DENIED, PERMISSION_BLOCKED, SCANNER_UNAVAILABLE, SCANNER_COMPONENT_DOWNLOAD_REQUIRED, DEVICE_UNSUPPORTED, ADAPTER_NOT_FOUND, ADAPTER_VENDOR_NOT_ALLOWED_IN_BUILD, CANCELLED_BY_USER, PAGE_LIMIT_EXCEEDED, FILE_TOO_LARGE, MIME_NOT_ALLOWED, QUALITY_UNACCEPTABLE, STORAGE_FULL, TEMP_FILE_MISSING, PDF_ASSEMBLY_FAILED, INTERNAL. The 15 UI string keys already exist in ar, en, fr, es; the error-code strings do not yet.

## 7. Temp-file lifecycle
Files live in app-private temporary storage only (never the photo gallery or shared storage). States CREATED, IN_USE, UPLOADED, DISCARDED, DELETED, forward only. Deleted on retake, cancel, successful upload, screen close, and after `TEMP_FILE_MAX_AGE_MS` (15 minutes) for files left by a backgrounded or crashed app. `planTempCleanup` is pure and tested. `adapter.release(requestId)` deletes everything an adapter created and is idempotent.

## 8. Processing metadata, logs and telemetry
`ProcessingMetadata` records what the SDK did (SDK version, adapter, mode, page count, the list of transformations and who applied them, whether the original was retained, sizes before and after, profile, duration, `onDevice: true`, optional content hash). `sanitiseProcessingMetadata` rebuilds it field by field so EXIF, GPS or device identifiers cannot ride along. Telemetry accepts only an allowlist of short tokens and numbers (`sanitiseTelemetry`), with size buckets instead of sizes. No document content, file name, OCR text or location is logged, ever. Fixtures are synthetic only.

## 9. Accessibility and i18n
Locales: ar, en, fr, es; Arabic is right to left (the layout mirrors, the document image never does). Requirements (`A11Y_REQUIREMENTS`): accessible name on every control, quality state never colour only, 44 pt touch targets, screen reader announces page count. UI string keys (15) are in `strings.ts` for all four locales and a test fails if any is missing. New UI follows `_docs/governance/KIORLY_GLOBAL_EXPERIENCE_STANDARD.md`.

## 10. Adapter interface and independence
`CaptureAdapter { manifest, detect, scan, captureRaw, importFiles, release }`, manifests for `ios-visionkit`, `android-mlkit`, `huawei-hms`, `harmony-docscan`, `web`. Rules, enforced by `AdapterRegistry` and the source-scan test:
- Lazy loading: `register` validates the manifest only; the native module is imported on the first `load`, once.
- Vendor per build flavour: `app-store` (apple), `play-gms` (google), `huawei-appgallery` and `harmony` (huawei), `web` (none). A flavour refuses an adapter of another vendor (`ADAPTER_VENDOR_NOT_ALLOWED_IN_BUILD`). No Google dependency in Huawei builds and none from Huawei in Google builds.
- The package has zero runtime dependencies and imports no React Native, Expo, Google, Huawei, AWS or Marketplace code (test).
- Capture UI is replaceable per platform; storage and upload targets are injected by the app, so no cloud-specific dependency enters the SDK (Huawei Cairo portability).

## 11. Versioning
Semver. Adding a mode or an error code is a minor; changing a mode policy toward more permissive is a major and needs the clinical review (DC-15); making it stricter is a minor with a migration note in the mailbox.
