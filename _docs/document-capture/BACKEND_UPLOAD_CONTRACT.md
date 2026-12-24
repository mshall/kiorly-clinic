# Document Capture backend upload contract (DC-07, W364)

Contract id `kiorly.document-capture.upload/1` (served by `GET /document-capture/modes`). Status labels: implementation BUILT and FIXTURE_TESTED (unit plus real-Postgres integration, synthetic files only); TEST deploy, LIVE deploy and activation are reported separately in the PR and the mailbox, never here.

## What it is

One additive API under `/document-capture`, in the Clinic API. It reuses the existing storage stack: the `UPLOAD_BLOB_STORAGE` port (so the malware scan in front of every write, tenant-first object keys and the S3-compatible adapter all apply unchanged), the `objectStore` sniffing and key helpers of `@kiorly/engines`, and the `MEDIA_ROUTE_LIMIT.DOCUMENT` size limit. No second store, no cross-product database access, no cloud-specific type in the contract, no Marketplace dependency. Existing upload endpoints are untouched.

**Document modes** (accepted here): `DOCUMENT_SCAN`, `PRESCRIPTION_SCAN`, `ID_DOCUMENT`, `INSURANCE_DOCUMENT`, `FINANCIAL_DOCUMENT`, `CONSENT_DOCUMENT`, `HISTORICAL_RECORD`, `GENERIC_FILE_IMPORT`. Bytes are stored exactly as received: the server never transforms, re-encodes or enqueues document processing.

**Original-fidelity modes** (refused here): `CLINICAL_ORIGINAL`, `AESTHETICS_ORIGINAL`, `CALIBRATED_3D_CAPTURE`, `DICOM_ORIGINAL` answer `422 CAPTURE_MODE_REQUIRES_ORIGINAL_ROUTE` with `originalRoute` (`CLINICAL_MEDIA`, `IMAGING_DICOM` or `OWNER_PIPELINE`). Nothing is stored and no row is created. An unknown mode is `422 CAPTURE_MODE_UNKNOWN`.

## The API the SDK upload preparation (DC-05 / W360) must call

All routes need the normal bearer token. `key` is the SDK idempotency key (`kdc1-<sha256 hex>`, 8 to 128 chars of `A-Za-z0-9_-`). Keys are scoped per organisation and per user.

| SDK `UploadTarget` call | HTTP | Notes |
|---|---|---|
| `status({idempotencyKey, partIndex})` | `GET /document-capture/uploads/by-key/{key}/parts/{partIndex}/status` | `{state: NONE\|OPEN\|COMPLETED, received: number[], chunkCount}`. Resume by sending only the missing indexes. |
| `putChunk({...})` | `PUT /document-capture/uploads/by-key/{key}/parts/{partIndex}/chunks/{chunkIndex}` | multipart: `file` (the chunk bytes) plus text fields `mode, partCount, role, mime, byteSize, sha256, chunkCount, chunkOffset, patientId?`. Same chunk twice is acknowledged (`replayed: true`); different bytes for the same index is `409 CHUNK_CONFLICT`. Chunk size 64 KiB to 8 MiB (the last chunk may be smaller), at most 1000 chunks per part. |
| `complete({...})` | `POST /document-capture/uploads/by-key/{key}/complete` (200) | JSON `{mode, patientId?, parts:[{mime, byteSize, sha256, role}], metadata}` where `metadata` is the SDK `ProcessingMetadata`. Repeating it returns the stored result with `replayed: true`. |
| single request (web, small files) | `POST /document-capture/uploads` | multipart `file` plus `mode, idempotencyKey, sha256?, patientId?, metadata?` (JSON text). Same idempotency rules. |

Roles: `DELIVERY_COPY` for the delivered file. `CONSENT_DOCUMENT` and `HISTORICAL_RECORD` also require a second part with role `ORIGINAL_AS_CAPTURED` (untouched original); other modes refuse that role (`PART_ROLE_NOT_ALLOWED`); the single-request route cannot carry two parts, so those modes must use the chunk routes.

Reads: `GET /document-capture/uploads` (filters `patientId`, `mode`), `GET /document-capture/uploads/{id}`, `GET /document-capture/uploads/{id}/parts/{partIndex}/content` (private, no-store, nosniff, generated download name), `POST /document-capture/uploads/{id}/access/revoke`, `DELETE /document-capture/uploads/{id}`, `GET /document-capture/modes`.

Result shape (`complete` and `uploadWhole`): `{id, status, replayed, mode, patientId, consentState, dataRegion, retentionClass, retainUntil, sidecar, parts:[{partIndex, role, mime, sizeBytes, sha256, pageCount, width, height}]}`. The client checks are hints only: the server recomputes size, SHA-256 and page or pixel counts and is the authority.

## Validation and limits (server side, per part)

- Accepted types: JPEG, PNG, WebP, PDF (HEIC is not accepted on this route; convert on device). The file signature must match the declared MIME (`UPLOAD_TYPE_NOT_ALLOWED` 415, `UPLOAD_TYPE_MISMATCH` 415).
- Size: at most `MEDIA_ROUTE_LIMIT.DOCUMENT` (10 MiB) per part, 100 parts, 100 MiB per upload (`UPLOAD_TOO_LARGE` 413, `UPLOAD_TOTAL_TOO_LARGE`). Environment variables may only tighten: `DOCUMENT_CAPTURE_MAX_PART_BYTES`, `_MAX_TOTAL_BYTES`, `_MAX_PDF_PAGES`, `_MAX_PIXELS`.
- Images: header-only decode, at most 80 million pixels and 20000 px per side (`IMAGE_TOO_LARGE_DIMENSIONS`, `IMAGE_UNREADABLE`). This is the decompression-bomb guard.
- PDF: structure check, at most 100 pages (`PDF_TOO_MANY_PAGES`), truncated files refused (`PDF_MALFORMED`), active content refused (`PDF_ACTIVE_CONTENT`: JavaScript, Launch, embedded files, rich media, form submit).
- Checksum mismatch at completion: `422 CHECKSUM_MISMATCH`, the part's chunks are discarded so the client resends.
- Malware scan: every chunk and every assembled file goes through the existing scanning wrapper. A match or a scanner failure is `422 UPLOAD_QUARANTINED` (fail closed); nothing reaches final storage and the upload returns to `OPEN`, so it is retryable. A signature split across chunk boundaries is caught by the scan of the assembled file.

## Metadata sidecar

The SDK `ProcessingMetadata` is rebuilt from an allowlist (`sdkVersion, adapterId, mode, pageCount, transforms[{op,by}], originalRetained, byteSizeBefore, byteSizeAfter, compressionProfile, durationMs, onDevice, contentSha256, qualityState`). Unknown fields are dropped (counted, never stored). `onDevice` must be true, the mode must match, and `GENERIC_FILE_IMPORT` cannot report transforms. No names, no geo, no free text.

## Storage, region, lifecycle

- Final object key: `<tenantId>/DOCUMENT/<yyyy>/<mm>/<id>` (tenant first, no file name). Temporary chunk objects live under `<tenantId>/capture-chunks/<uploadId>/...` and are deleted at completion or expiry. Storage kind `document-capture`.
- Region: recorded from the organisation market `dataRegion` (`unassigned` when the organisation has no market). The region is a recorded property; placement follows the storage adapter configuration.
- Lifecycle: open uploads expire after 24 hours and are swept (chunks removed, tombstone kept). A retention hook (`CAPTURE_RETENTION_POLICY`, default none) can set `retainUntil`; `CONSENT_DOCUMENT` and `HISTORICAL_RECORD` are `LEGAL_OR_HISTORICAL`, user delete is `409 RETENTION_ACTIVE` until the date. The 15-minute sweeper removes past-retention captures.
- Secure delete: objects first, then the row becomes a tombstone without hash, size, type, key or sidecar. A deleted key cannot be reused (`410 UPLOAD_DELETED`).

## Access, consent, audit

- Writers by mode (`GET /document-capture/modes` lists them). Readers: the creator, managers (clinic admin, group admin, branch manager, owner), and care or front-desk roles for patient-bound captures. Not found and not allowed both answer 404.
- Patient binding: `patientId` must belong to the caller's organisation (`404 PATIENT_NOT_FOUND`). A patient-bound capture starts `ACCESS_ALLOWED`; `revoke` is one way (`ACCESS_REVOKED`) and blocks every read with `403 CONSENT_REVOKED`, even for the owner; delete stays possible. A patient-level `PatientConsent` with purpose `document_capture` and `granted=false` blocks reads with `403 CONSENT_WITHDRAWN`.
- Audit actions `document_capture.completed|rejected|read|read_denied|access_revoked|deleted` carry ids, counts and codes only; no file name, content or hash. Note: the global audit interceptor also records request bodies, which for these routes are the SHA-256 and the sanitised sidecar fields only.
- Kill switch: `DOCUMENT_CAPTURE_UPLOADS=false` answers `503 FEATURE_DISABLED` on every route. Default is ON.

## Passport vault compatibility

The Marketplace vault (`me/vault/uploads`) and the chunked organiser are not touched. Field compatibility is by design: `mime`, `sizeBytes`, `sha256`, idempotency key, `mode` and the sidecar use the same names, so a later Passport hand-off can copy the record without translation.

## Known gaps

No contracts catalogue flag yet (env kill switch only; a flag such as `clinic.document_capture_uploads` is a cross-repo follow-up). Tenant document export and organisation backup do not yet include the `document-capture` kind. Chunks are scanned individually (cost). PDF inspection is token-based, so tokens hidden inside compressed object streams are not seen; the malware scan stays in force. The W346 document-intelligence engine is not wired. Original-fidelity routes are pointed to, not changed.
