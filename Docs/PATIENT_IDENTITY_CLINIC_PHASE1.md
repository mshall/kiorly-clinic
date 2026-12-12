# Patient identity, Clinic phase 1: Health Passport scan, kiosk, offline drafts, emergency patients (30 Nov 2026)

Builds on `Docs/PATIENT_IDENTITY_CLINIC.md` (engine `@kiorly/patient-identity` 0.1.1). Branch `feat/identity-onboarding-a`, not merged, not pushed, not deployed. Everything is a hint for a human: nothing is created, linked or merged without a staff decision, nothing is government verified. Code: `apps/api/src/patient-onboarding/`, web `apps/web/src/features/patients/onboarding/` and `apps/web/src/features/kiosk/`.

## 1. Provider-side Kiorly Health Passport scan

`KiorexPassportClient` (`kiorly-passport.client.ts`), `KIORLY_PASSPORT_MODE=mock|real`, default **mock**.
- **mock**: tokens `kxhp1.mock.<scenario>.<seed>[.<nonce>]`. Scenarios: `valid` (pending approval, approved on the second poll, data released once), `granted` (a grant exists: released at once), `partial` (only name and date of birth), `denied`, and refusals `expired`, `replayed`, `revoked`, `wrongscope`, `wrongpurpose`, `invalid`, `subject`, `grantrequired`, `ratelimited`. A token used twice is a replay. The per-provider reference differs per organisation, like the platform's.
- **real**: `POST /api/v1/partner/passport/redeem` and `GET /api/v1/partner/passport/approvals/:id` on `KIORLY_API_BASE_URL`, signed like the other Kiorly partner calls (`signEvidenceRequest`: client key, timestamp, nonce, HMAC over method, full path and body hash, `X-Kiorly-Org-Ref` = tenant). Secret: `KIORLY_STATEMENT_ORG_SECRET` if set, else `KIORLY_OUTBOX_WEBHOOK_SECRET`; client key `KIORLY_PASSPORT_CLIENT_KEY` (falls back to the evidence / marketplace key). The token is only in the request body; it is never logged, stored or put in an error. Not exercised against a live Kiorly (unit-tested with an injected fetch only).

| Endpoint | Notes |
|---|---|
| `POST /patients/passport/redeem` `{token, workflow: registration|check_in|lookup, clinicId?}` | 200 `RELEASED` (granted fields, `match` candidates, `draft`, `missingForCreate`, `autoActions: "NONE"`) or 200 `PENDING_PATIENT_APPROVAL` (`approvalRef`, `expiresAt`, `pollAfterSeconds`). Refusals carry the platform code (`PASSPORT_TOKEN_EXPIRED` 410, `..._REPLAYED` 409, `..._REVOKED`, `PASSPORT_WRONG_SCOPE` 403, ...). 20/min per user. |
| `GET /patients/passport/approvals/:id` | Poll. `approvalRef` is this Clinic's id (`PassportScan`), never the Kiorly one. |
| `POST /patients/passport/confirm` `{approvalRef, action: create|link, patientId?, overrides?}` | `create` = the normal `PatientsService.create` (all checks, MRN generated, missing fields via `overrides` or `PASSPORT_DRAFT_INCOMPLETE`); `link` = store the reference only. Refuses a second link of one reference (`PASSPORT_REF_ALREADY_LINKED`) and a second reference on one patient (`PATIENT_ALREADY_HAS_PASSPORT_LINK`). Scan is claimed atomically; a failed create puts it back. |

Matching: the engine ranks the tenant's patients (branch scoped) with the `kiorexPatientRef` as external id (system `kiorex-passport`). A stored reference is the only way to `VERIFIED_EXISTING`; name, date of birth and phone never verify. Candidates are masked. Released fields live in `PassportScan.payload` for at most 30 minutes and are scrubbed on confirm and expiry. Audit rows (`PASSPORT_SCAN_*`) hold ids, codes and field names only. The generic audit interceptor skips `patients/passport/`.
Web: "Scan Kiorly Health Passport" on the patients page and in the register wizard. Camera reading uses the browser `BarcodeDetector` (no QR-reading dependency exists in the workspace; `qrcode` only draws), with a paste-the-text fallback. Pending state with a countdown, then candidates and the released fields; create or link is a button press.

## 2. Self-service kiosk (`/kiosk`, flag `patients.kiosk`)

Staff (`PATIENT_MUTATE_ROLES`, branch scoped): `POST /kiosk/sessions {clinicId, label?, hours?}` (flag gated; secret `kxk1_...` shown once, only its SHA-256 stored, URL `/kiosk#<secret>`), `GET /kiosk/sessions`, `POST /kiosk/sessions/:id/revoke` (always allowed), `GET /kiosk/pending` (badge: counts, queue numbers, intent). The patients page has a Kiosk dialog (QR of the URL, list, end session).
Public (header `X-Kiosk-Token`, no cookies; every bad secret is the same `404 KIOSK_SESSION_UNAVAILABLE`; flag off = `403 FEATURE_DISABLED`): `GET /public/kiosk/session`, `POST new-patient`, `POST check-in`, `POST appointment`, `POST passport/redeem`, `GET passport/approvals/:id`.
- New patient and passport scans land in the existing registration inbox (`RegistrationSubmission.channel = 'KIOSK'`, `linkId` null, `queueNumber`); a verified check-in lands as `intent: CHECK_IN` with `matchedPatientId`. Staff accept them with the existing inbox endpoints (which still need `patients.self_registration` ON).
- Identity step: two agreeing identifiers on the SAME chart (phone+DOB, phone+national id, national id+DOB, booking reference+DOB). One factor never identifies. The kiosk only ever says `FOUND` (queue number, "we found your booking") or the fixed `SEE_RECEPTION`; wrong factor, unknown person, ambiguous phone, and no booking today are the same answer. No name, candidate or count is ever returned. New-patient never reads patients.
- Throttles: new-patient 12/min per address and 30/min per session; lookups 10/min per address, 30/min per session, 5 per 15 min per identifier. Idempotent on `idempotencyKey` (namespaced per kiosk session).
- Queue number: per-branch daily counter (`KioskQueueCounter`, branch local day). The appointment queue is tied to appointments, so the kiosk has its own.
- Page: Arabic default, English toggle, large targets, 2 px high-contrast borders, keyboard operable, heading focus per screen. After 60 s without a touch (last 10 s counted down) or 20 s after a result the whole flow subtree is remounted, sessionStorage cleared (except the tablet secret), language back to Arabic. Nothing is written to localStorage by the flow.

## 3. Offline drafts (flag `patients.offline_drafts`)

Web only for storage: AES-GCM with a **non-extractable** key per signed-in user (IndexedDB, in memory when IndexedDB is missing), a fresh 96-bit nonce per write, only bookkeeping in the clear, 24 h expiry, wiped (drafts and keys) by `signOut`. Chip states: offline / pending N / syncing / conflict. The wizard keeps a draft when the device is offline or the request fails without an answer, using one Idempotency-Key per registration attempt (also sent on the online request).
`POST /patients/offline-drafts/sync` (header `Idempotency-Key` required, flag gated, registrars only, 120/min): replay -> `REPLAYED`; possible match (engine) or `PHONE_IN_USE`, `NATIONAL_ID_IN_USE`, `PATIENT_IDENTITY_CONFLICT`, `NATIONAL_ID_*` -> `200 NEEDS_REVIEW` with masked candidates and nothing written; otherwise the normal create path -> `CREATED`. "Register as new anyway" re-queues with `registerAsNew` (skips only the possible-match stop). `POST /patients` also accepts `Idempotency-Key` (table `PatientCreateIdempotency`, namespaced per tenant and user, stores the key hash and the patient id).
Registration needs none of the optional services.

## 4. Emergency patients (no flag: must never be switched off)

`POST /patients/emergency {gender?, approxAgeYears?, homeBranchId?}` (clinical and front-desk roles): placeholder names, no phone, no national id, `isEmergency=true`, `profileComplete=false`, `approxAgeYears` (never a date of birth). `assertPatientProfileComplete` lets emergency charts through check-in, encounters and completion. `GET /patients/emergency/reconciliation` and `POST /patients/emergency/:id/link {patientId}` (registrars; the existing staff merge into the full record, on that click only). `/patients/emergency-reconciliation` page.

## Flags, config, data

Flags `patients.kiosk`, `patients.offline_drafts` (Module, G M O, ship ON) in `PENDING_CONTRACT_FLAG_KEYS` until contracts 1.21.0. Env: `KIORLY_PASSPORT_MODE`, `KIORLY_PASSPORT_CLIENT_KEY` (above). Migration `20270315090000_patient_onboarding_kiosk_passport` (additive): `Patient.isEmergency`, `Patient.approxAgeYears`, `RegistrationSubmission.channel` (default `QR`; QR | KIOSK | WHATSAPP), `.kioskSessionId`, `.queueNumber`, `linkId` made nullable (the one relaxation), tables `PatientExternalRef`, `PassportScan`, `KioskSession`, `KioskQueueCounter`, `PatientCreateIdempotency`.

## Limits

- Real Passport mode not tested against a live Kiorly. Format checks only; nothing government verified.
- Kiosk passport scans keep the reference in the request payload but do not link it; linking happens through the staff scan. The kiosk inbox rows are not labelled by channel in the existing inbox page.
- Accepting kiosk requests needs `patients.self_registration` ON (existing accept endpoints).
- A forced sign-out on any 401 purges offline drafts (same code path as logout); the sync call itself never signs out.
- Attachments (documents, ID image) are not kept offline. Multi-tab: two tabs may both sync; the Idempotency-Key makes that safe.
- Kiosk consent text is the placeholder from the self-registration page (counsel). Arabic copy needs native review.
- No scheduler: expired scans and kiosk requests are scrubbed lazily.
