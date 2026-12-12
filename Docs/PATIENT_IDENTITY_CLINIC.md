# Patient identity, Clinic stream (30 Nov 2026)

First consumer of `@kiorly/patient-identity` (vendored tarball, currently **0.2.0** — EMPI foundation: KUPID, assurance, linking gates, registration modes). Plan of record: workspace `_docs/empi-2026-12-08/` and `_docs/identity/PATIENT_IDENTITY.md`. Everything here is a **hint for a human**: nothing merges patients automatically, nothing is government verified. Match responses expose `resolutionState` / `mayAutoLink: false` / `clinicalAccessGranted: false`.

## What was built

1. **Safety fix, Kiorly booking intake** (`marketplace/marketplace-patient-intake.service.ts`). A phone is not an identity.
   - Same national id: reuse the chart unless the engine reports a conflict (sex or name clearly differ): `409 PATIENT_IDENTITY_CONFLICT`.
   - Phone only: reuse a chart on that phone ONLY when the given AND family name agree (Arabic normalisation, transliteration keys, cross-script skeleton only when no same-script pair exists) and the sexes do not conflict; a different national id on a name-agreeing chart is a different person. Otherwise a NEW patient is created on the shared phone and recorded for duplicate review (audit action `PATIENT_DUPLICATE_REVIEW_FLAGGED`, reason `KIOREX_INTAKE_SHARED_PHONE`, ids only). Mother then child on one phone = two patients; the same person re-booking = one; twins = two.
   - The whole resolution runs in one transaction under the same advisory lock as patient registration.
   - `marketplace/kiorex-import.service.ts` had the same phone + first name reuse: now the same rule (a row with no family name only matches a chart without one).
   - `patients/provisional-patient.service.ts` and `patients.service.ts` (create and phone change) keep `PHONE_IN_USE`, but staff may pass `sharedPhoneConfirmed: true` for a DIFFERENT person on a household phone. Refused when any chart on that phone has the same name (same person). Recorded as `STAFF_SHARED_PHONE_CONFIRMED`.
2. **National ID guard** (`patient-identity/national-id.guard.ts`, used by `PatientsService.create/update`). Tenant market EG only. Invalid format `400 NATIONAL_ID_INVALID`; birth date or sex differing from the number `400 NATIONAL_ID_DOB_MISMATCH` / `NATIONAL_ID_SEX_MISMATCH` unless `identityMismatchAcknowledged: true`. The decoded birth date is returned as `nationalIdDecoded` in the create/update response for the UI to OFFER and is never written. Update only checks a CHANGED number. No existing seed or test used an impossible id through this path (they write through Prisma).
3. **Match, completeness, drafts** (`patient-identity/`)
4. **QR / link self-registration** with a reception inbox.
5. **Web**: register wizard panel and helpers, registration requests inbox, branch links panel with QR, public page.

## Endpoints (all under `/api/v1`)

| Method and path | Flag | Notes |
|---|---|---|
| `POST /patients/identity/match` | `patients.identity_match` | Candidates by indexed, tenant and branch scoped, bounded queries (nationalId in, mrn equality, phone variants equality plus tail match, first-name prefix), ranked with the engine. Top 5: outcome, score, reason attributes and results (never values), masked national id and phone, MRN, name, birth year. 60 per minute per user. Audited without the values (`PATIENT_IDENTITY_SEARCH`). `VERIFIED_EXISTING` only through an agreeing national id. |
| `GET /patients/:id/completeness?workflow=` | none | Engine `assessCompleteness` with the default clinic policy (`standard`, `emergency`, `walk_in_quick`). |
| `POST /patients/onboarding/draft/voice-text` | `patients.voice_draft` | `{transcript (4000 max), locale?}` to a draft plus a match run. Source `VOICE_TRANSCRIPT_UNCONFIRMED`. |
| `POST /patients/onboarding/draft/id-ocr` | `patients.id_ocr_draft` | `{lines (60 max), side}`. Source `OCR_UNCONFIRMED`. Nothing stored. |
| `POST /patients/onboarding/draft/insurance-ocr` | `patients.id_ocr_draft` | Source `SCANNED_NOT_VERIFIED`, `eligibilityChecked: false`. |
| `POST /registration/links`, `GET /registration/links`, `GET /registration/links/:id`, `POST /registration/links/:id/revoke` | `patients.self_registration` on create and show. Who: the patient registrars plus **RECEPTIONIST by default** (G-XP-04 = 5A); an admin revokes it per receptionist with View Access on the patients tab, or by removing the patients tab from that user or from the RECEPTIONIST role (`self-registration-access.ts`). Receptionists manage the QR codes from the registration requests page. | BRANCH_PERMANENT (no expiry) or SESSION (default 900 s, max 3600 s, single use). `show` re-signs a live link so the QR can be shown again; the token is never stored. |
| `GET /registration/submissions`, `POST /registration/submissions/:id/match`, `/accept`, `/reject` | flag on match and accept | `accept` mode `create` (normal create path with all its checks) or `link` (existing patient staff picked; nothing on it changes). Reject and accept delete the stored form. Pending requests expire after `PATIENT_REG_SUBMISSION_TTL_DAYS` (default 7) and lose their data. |
| `GET /public/registration/:token`, `POST /public/registration/:token` | `patients.self_registration` | No auth. Every bad token (unknown, tampered, expired, revoked, replayed, wrong key) is the same `404 REGISTRATION_LINK_UNAVAILABLE`. Submit never reads patients, so the answer is identical for a known and a new person; idempotent on `idempotencyKey` (namespaced per link); 12 per minute per IP and 20 per token; whitelisted fields only; consent required. |

Staff routes need the roles that may register patients (`PATIENT_MUTATE_ROLES` and the patients tab grants); match and completeness need any tenant staff and use the patients list branch scope.

The draft endpoints, the match search and `registration/submissions/*` are skipped by the generic audit interceptor (their bodies hold search values and form data); each handler records field names and counts only.

## Feature flags (ADR-023: ship ON, OFF answers `403 FEATURE_DISABLED`)

`patients.identity_match`, `patients.self_registration`, `patients.voice_draft`, `patients.id_ocr_draft` (class Module, scopes global/market/org). OFF gates only NEW actions: for self-registration, listing links, revoking and rejecting always work. Ordinary manual registration, search and the phone checks never depend on them. The four keys are in `PENDING_CONTRACT_FLAG_KEYS` until `kiorex-contracts` adds them (NH-PID-3).

### Marketplace acquisition (ADR-110, contracts 1.79 / engines 0.15)

`patients.marketplace_acquisition` is **Launch-locked OFF**. After local `PatientsService` create, `MarketplaceAcquisitionService.afterLocalRegistration` evaluates eligibility via `@kiorly/engines` `patientMarketplaceAcquisition` only when the flag is ON. `mintActivationClaimQuietly` can mint a PHI-free `kxpa1` claim for Kiorly `/activate/:token` when ON + eligible + `PATIENT_ACQUISITION_CLAIM_SECRET` is set — it still does **not** send WhatsApp/SMS. Staff permission workflow (`AcquisitionInviteService` + `/patients/:id/marketplace-invites`) creates durable `MarketplaceAcquisitionInvite` rows (PERMISSION_PENDING → AUTHORIZE/DECLINE → local mint-queue); `POST .../fixture-dispatch` records PHI-free MessagingHub fixture evidence (`marketplace.acquisition.fixture_dispatch`, jtiHash only) without setting `sentAt`; `POST .../send` always throws `INVITE_SEND_DISABLED`. Production mint-queue responses omit `activationToken` (non-prod may return it only with `ALLOW_ACTIVATION_TOKEN_RESPONSE=1`). UI card on patient notifications tab hides itself while the flag is OFF. While OFF: no invitations, no claims, no Kiorly accounts, no care-path blocking (fail-open). Distinct from `patients.whatsapp_onboarding` (clinic self-registration invites). Counsel + 18-provider pilot remain human gates before any production invite.

## Environment variables

| Variable | Meaning |
|---|---|
| `PATIENT_REG_LINK_KEYS` | JSON array `[{"kid":"k2","secret":"..."},{"kid":"k1","secret":"..."}]`; first signs, all verify; secrets at least 16 bytes. Dev default only when `NODE_ENV` is not `production`. Production without it (or with an unusable one) does NOT stop the API from starting (phase 1B): it logs one warning without values and the registration-link actions answer `503 REGISTRATION_KEYS_NOT_CONFIGURED`. |
| `PATIENT_REG_LINK_REVOKED_KIDS` | Optional comma list of key ids that no longer verify or sign. |
| `PATIENT_REG_SUBMISSION_TTL_DAYS` | Retention of pending requests (1 to 90, default 7). |
| `PATIENT_DOC_TEXT_MODE` | `mock` (default) or `real`. `real` without `PATIENT_DOC_TEXT_URL` answers 501 `DOC_TEXT_PROVIDER_NOT_CONFIGURED`. |
| `PATIENT_DOC_TEXT_URL` | Base URL of the OCR and speech sidecar (used only when mode is `real`). |
| `PATIENT_DOC_TEXT_KEY` | Optional shared key sent as `x-sidecar-key`. |
| `PATIENT_UPLOAD_SCAN` | `none` (default) or `clamd`; with `clamd` set `PATIENT_UPLOAD_SCAN_HOST` (default 127.0.0.1) and `PATIENT_UPLOAD_SCAN_PORT` (default 3310). |
| `PATIENT_UPLOAD_IMAGE_MAX_BYTES` / `PATIENT_UPLOAD_AUDIO_MAX_BYTES` | Optional size caps (defaults 8 MB and 12 MB). |
| `APP_WEB_URL` | Existing; the public link is `<APP_WEB_URL>/register/<token>`. |

## Photo and voice upload (staff)

`POST /patients/onboarding/draft/voice-upload` (fields `file`, `locale`), `.../id-upload` (`file`, `side`) and `.../insurance-upload` (`file`), multipart, same flags (`patients.voice_draft`, `patients.id_ocr_draft`), registrar check and a tighter limit (10 per minute per user) as the text endpoints. Flow: payload guard, optional scan, recogniser, then the SAME extraction as the text endpoints, so the output is still `*_UNCONFIRMED`, `reviewRequired: true`, plus `recogniser: { provider, status, reason?, quality? }`.

- **Accepted**: photos JPEG, PNG, WEBP (max 8 MB); audio WAV, OGG, WEBM, MP3, M4A (max 12 MB). The type comes from the file's magic bytes; the client mimetype and filename are ignored, and a declared mimetype that contradicts the bytes is refused (415). Empty 400, too large 413.
- **Recogniser status**: `retake` (photo or recording judged unusable) and `unavailable` (timeout, error, circuit open) answer 200 with an EMPTY draft so staff continue manually. `real` mode without a URL answers 501. Mock mode accepts a valid synthetic upload and returns the mock sample text.
- **What is scanned, and what is not**: by default (`PATIENT_UPLOAD_SCAN=none`) NOTHING is scanned for malware; only type, size and magic bytes are checked, which proves a file starts like an image or audio clip, not that it is harmless. With `clamd` every upload is streamed to clamd (INSTREAM) first and the endpoint FAILS CLOSED: unreachable or unreadable reply 503 `UPLOAD_SCAN_UNAVAILABLE`, virus found 422 `UPLOAD_REJECTED`. Production should run clamd.
- **Retention**: nothing is stored. The bytes stay in memory for the request, are sent to the sidecar and dropped; they are never written to disk, the database, logs or audit metadata (audit keeps the kind and field names only).
- **Sidecar**: the OCR and speech sidecar must be hosted in Egypt (patient data residency). It was evaluated on SYNTHETIC data only; accuracy on real cards and real voices is not established, which is why every value stays unconfirmed. The client never throws and has a circuit breaker (3 infrastructure failures open it for 30 s).
- **Web**: the "Fill from text" dialog has an optional upload button for the ID card (front or back) and for a voice recording, with a retake hint. There is no insurance card screen in the wizard yet; the endpoint and `postInsuranceUpload` exist.

## Database

Migration `20270314090000_patient_identity_registration` (additive): enums `RegistrationLinkKind`, `RegistrationSubmissionStatus`; tables `RegistrationLink`, `RegistrationSubmission`; indexes `Patient(tenantId, firstNameEn)` and `Patient(tenantId, firstNameAr)`. No existing column is altered or dropped.

## Events

All events go through `IdentityEventsService.emit` (package builders, `assertNoPii`, ids and closed codes only, never throws into the caller). The audit-trail copy (`PATIENT_IDENTITY_EVENT`, `metadata.event`) is always written; the transactional outbox row is added unless `PATIENT_IDENTITY_EVENTS_OUTBOX=off`: **on by default in every environment** (founder decision G-XP-03 = 4A, 3 Dec 2026). Where the Kiorly target is not configured (`KIORLY_OUTBOX_WEBHOOK_URL` or `KIORLY_OUTBOX_WEBHOOK_SECRET` missing) every `Patient*` row waits PENDING: never marked SENT without a send, never claimed, no attempt counted, no log per row, not counted as outbox lag, and it never takes a batch slot from other traffic. A manual retry does not release it. The rows leave on the first dispatch after the target is configured (`g-xp-03-identity-outbox-unconfigured.integration.test.ts`).

| Event | Emitted at | Payload |
|---|---|---|
| `PatientRegistrationStarted` | QR link opened (`registration-links.service`) | registration id, branch, channel |
| `PatientRegistrationCompleted` / `PatientRegistrationFailed` | staff accept / reject (`registration-submissions.service`) | registration id, patient id or `REJECTED_BY_STAFF` |
| `PatientIdentityCreated` | accept in create mode | patient id, level |
| `PatientIdentityMatched` | accept: each VERIFIED_EXISTING or POSSIBLE_MATCH candidate, one per patient and candidate pair, never the patient itself | patient id, candidate id, outcome, score rounded to 2 decimals |
| `PatientIdentityConflictDetected` | accept: each CONFLICT candidate | patient id, other id, closed codes (`NATIONAL_ID_DISAGREE`, `PASSPORT_DISAGREE`, `EXTERNAL_ID_DISAGREE`, `MRN_DISAGREE`, `NAME_DOB_AGREE_NO_STRONG_IDENTIFIER`) |
| `PatientIdentityMerged` | `Patient360Service.mergePatients` (manual and safe-duplicate merges) | survivor id, merged id, merge id (the `patient.merge` audit row) |
| `PatientProfileUpdated` | `PatientsService.update`, only when a stored value changed | patient id, field NAMES only |
| `PatientRelationshipCreated` | `PatientRelationshipsService.create`, one per role | patient id, related person id, role |
| `PatientConsentGranted` | accept in create mode, when the public form recorded the registration notice acceptance (aggregate `PatientConsent`, consent id = registration id) | patient id, consent id, `REGISTRATION_NOTICE`, `REGISTRATION` |

Not emitted: `PatientConsentRevoked` (the identity flow has no revocation), messaging consents (separate service, not identity), and match events from draft/OCR/voice searches or the review screen (no patient exists yet to be the subject).

## Limitations (read before relying on this)

- Format validation only: no government check, the 14th digit of a National ID is not verified. Matcher thresholds are uncalibrated.
- Clinic patients have no passport column: `passportNo` is accepted and reported in `ignoredFields`.
- Phone tail retrieval (`endsWith`) is not index backed (bounded by tenant and `take 50`); the name prefix search is case sensitive with common casings tried.
- Branch scoped staff only match charts in their scope, like the patients list; a duplicate in another branch is not visible to them.
- Two different people with the same given and family name on one phone cannot be told apart without more data (a junior with his father): treated as the same person. Different spellings of one person across scripts can create a duplicate that staff merge later.
- "Same person" on a shared phone with the staff override checks all charts on that phone; the plain PHONE_IN_USE check still reports only the first.
- Real OCR and speech are not wired (`DocumentTextProvider` is mock; PG-14, PG-15). Pasted text is treated as unverified (confidence 0.65), so every extracted field is highlighted for review.
- Registration link delivery by WhatsApp, SMS or email: see `PATIENT_IDENTITY_CLINIC_PHASE1B.md` (mock adapters). Reception is not push notified: the patients page shows the pending count.
- Pending request expiry runs when the inbox is listed, not on a scheduler.
- Consent wording on the public page is a placeholder (NH-PID-1).
- Not covered by Playwright specs yet.
