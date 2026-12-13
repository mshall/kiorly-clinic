# Patient identity, Clinic stream, phase 1B (30 Nov 2026)

Branch `feat/identity-onboarding-b` (not merged, not pushed, not deployed). Builds on `PATIENT_IDENTITY_CLINIC.md` and `@kiorly/patient-identity` 0.1.1. Migration `20270316090000_patient_onboarding_whatsapp_analytics` is additive (new enums and tables, nullable or defaulted columns on `ImportJob`, `PatientFamilyLink`, `Appointment`). Messaging stays on MOCK adapters.

## 1. Safe boot

A missing or unusable `PATIENT_REG_LINK_KEYS` no longer stops the API (`tryLoadRegistrationKeyring`). One warning without values is logged; link creation, showing, the public pages and invites answer `503 REGISTRATION_KEYS_NOT_CONFIGURED`; listing and revoking existing links still work. The dev default key remains only outside production. The env wiring generator (`_docs/registry/emit-clinic-config.mjs`) now emits the secret reference `PATIENT_REG_LINK_KEYS` (`/kx/test/clinic`) into `infra/config/kx-test.json` (reference only).

## 2. Registration invites (flag `patients.whatsapp_onboarding`)

| Endpoint | Notes |
|---|---|
| `POST /patients/registration/invites` | `{appointmentId? \| patientId? \| phone (+clinicId), email?, channel WHATSAPP\|SMS\|EMAIL, locale ar\|en, expiresInHours 1..168}`. Creates a SESSION `RegistrationLink` (single use, branch scoped, expiring) and a `RegistrationInvite`, queues ONE message in the existing messaging engine (`OutboundMessage`, consent checked, mock adapters, delivery receipts). Flag OFF: 403. 422 `NO_DELIVERABLE_CHANNEL` (nothing is created) when no channel has consent, an address or a configured template. 429 `INVITE_RATE_LIMITED` after 3 sends a day to one contact. |
| `GET /patients/registration/invites` | status list, masked contact. Always available. |
| `GET/PUT /patients/registration/invite-templates` | per organisation, per kind (invite, reminder, completed) and channel, AR and EN. Only `{{clinic}}` and `{{link}}` are allowed; medical, document and demographic wording is refused. Wording is `NEEDS_HUMAN`. |

- The message holds only the clinic name (brand name of the organisation, Arabic or English) and the link. Enforced when a template is saved, when it is rendered (`assertInviteMessageSafe`: no digit runs, emails or forbidden words) and a stored template that no longer passes is replaced by the default.
- The invite stores a masked contact and an HMAC blind index (key `PATIENT_INVITE_INDEX_KEY`, else derived from the registration link signing key, else no index); the phone sits only in the existing `OutboundMessage` row. After sending, the bearer link is redacted from that row.
- Fallback WhatsApp, then SMS, then email when delivery fails or a channel has no consent, address or approved template. The spare email is kept in the first message's metadata and scrubbed when the chain ends.
- Job (`RegistrationInvitesScheduler`, every minute, `PATIENT_INVITE_JOB=off` disables): mirrors delivery state QUEUED, SENT, DELIVERED, moves on after a failure, at most 2 reminders (interval `PATIENT_INVITE_REMINDER_HOURS`, default 24, never more than a third of the time left), expires invites (an opened one records ABANDONED), thank-you message with only the clinic name on completion. Reminders, fallbacks and thank-yous stop while the flag is OFF.
- The engine caps a signed token at 1 hour. For invites the token is issued for that cap and the link ROW's `expiresAt` is authoritative: `resolve` re-verifies the signature as of issue time and accepts it only when the link belongs to an invite. A normal session link keeps the engine expiry.
- Opening the public page moves the invite to OPENED (once); the submission completes it.
- Staff UI: "Send registration link" in the register wizard, the patient page and the appointment detail (EN/AR), only shown when the flag is ON.
- NOT built: the returning-patient "confirm your details" message and page. A public page that shows or checks existing patient data cannot avoid PHI disclosure to whoever holds the link (NH-PID-10).

## 3. Onboarding analytics (flag `patients.onboarding_analytics`)

`GET /patients/onboarding/analytics`, page `/patients/onboarding-analytics`, definitions in `PATIENT_ONBOARDING_METRICS.md`. Events are written by: the register wizard (`POST /patients/onboarding/events`, no personal data accepted), public QR page open and submit, invites, accept and reject of submissions (annotates the COMPLETED event with match outcome, correction, confirmed duplicate, created), the import commit and review decisions, and the Kiorly booking intake.

## 4. Bulk migration upgrade (`apps/api/src/onboarding/imports`)

Existing SKIP / MERGE behaviour and tests are unchanged and remain the API default. New dedupe mode `REVIEW` (the wizard default):

- Formats: CSV, Excel (.xlsx, built-in reader), JSON (array or `{ "rows": [...] }`).
- `POST /imports/suggest-mapping` returns the engine's column suggestions (AR/EN headers, plus email), sample rows and unsupported targets (passport, file number, age: never stored). The upload takes the confirmed `mapping`; a file whose headers already match the template is untouched; a file that does not and has a recognisable mobile column is mapped with the suggestions at 70 % or more. Full names are split at the first space; nothing is invented.
- Egyptian aware checks after the template validation: Arabic digits, E.164 phones, national id structure (century, real birth date, governorate), agreement with date of birth and sex (`NATIONAL_ID_INVALID`, `DOB_NID_MISMATCH`, `SEX_NID_MISMATCH`). Nothing is repaired or filled in; the check digit is not verified.
- Dry run (background job, status VALIDATING then READY): every valid row is classified by the engine planner as CREATE, SKIP_DUPLICATE_IN_FILE, SKIP_ALREADY_EXISTS, POSSIBLE_MATCH_REVIEW, CONFLICT (INVALID rows are the validation errors; a phone repeated in the file is already an error in the original validator). Existing patients are fetched with tenant scoped indexed lookups (national id, phone, first name, chunks of 500). Rows are planned per group of rows that share blocking keys; a group above 400 rows is planned up to the limit and the rest goes to review (`LARGE_NAME_GROUP`), which bounds the planner's quadratic cost.
- Commit writes ONLY CREATE rows, in one transaction per 1,000 rows together with a ledger row (`ImportRowOutcome`, row idempotency key). Progress is stored (`progressDone`). A failure part way keeps what was written (status FAILED, `PARTIAL:n/total`), `POST /imports/:id/retry` carries on without creating anything twice. Existing patients are never updated in REVIEW mode.
- Review list: `GET /imports/:id/review` (masked), `POST /imports/:id/review/:rowId/resolve` {CREATE | LINK | SKIP; a CONFLICT needs `acknowledgeConflict`}, `POST /imports/:id/review/discard`. The stored row is deleted on every decision.
- Rollback (`undo`, 24 h): removes only patients created by that batch (including review rows created later) that are unedited and have no appointment, encounter, invoice, document, payment, operation, allergy, letter, problem, photo, order, package, lab order, family link or similar. Others stay and are reported (`undoReport.keptPatientIds`). Allowed also after a partial failure.
- Audit: IMPORT_UPLOADED, IMPORT_PLANNED, IMPORT_COMMITTED, IMPORT_PARTIAL_FAILURE, IMPORT_REVIEW_RESOLVED, IMPORT_REVIEW_DISCARDED, IMPORT_UNDONE. Analytics: batch events on the IMPORT channel.
- Wizard (EN/AR): mapping step, REVIEW mode, dry run summary, progress, retry, review list, "kept" report.

## 5. Relationships and guardians

Delegated access on `PatientFamilyLink` (`fromPatient` acts for `toPatient`): `roles` (engine relationship types), explicit `grantsJson` scopes with optional expiry, `startsAt`, `endsAt`, revoke. `GET/POST /patients/:id/relationships`, `POST .../relationships/:linkId/revoke`, `POST .../relationships/can-act`. Rules (`relationship-policy.ts`, engine `canActFor`, `isMinorForCountry`, `dependentTransitionDue`, Egypt 18): guardian roles need a minor with a known date of birth, the acting person must not be a minor, grants are required, a past expiry is refused, both people must be patients of the same tenant. The list flags `guardianReviewDue` when the age of majority is reached. `Appointment.bookedByPatientId` and `bookedByRelation` (optional `bookedByPatientId` on create) record who booked; the patient stays `patientId`; a booker needs an active BOOK_APPOINTMENTS grant. A shared household phone never merges identities and never grants anything (tests). Prescription collection has no existing record in the Clinic: `can-act` with `COLLECT_PRESCRIPTION` is the check to call; no payer column was added (the Clinic has no payer on appointments or invoices). UI: card on the patient page, notifications tab (EN/AR).

## Environment variables (new)

`PATIENT_INVITE_INDEX_KEY` (optional, 16 bytes or more), `PATIENT_INVITE_REMINDER_HOURS` (1 to 72, default 24), `PATIENT_INVITE_JOB=off`.

## Limits

Real providers are not wired (PG-16). The email channel of invites rides the generic outbound path whose real branch is not implemented. The worker processes the oldest 25 queued messages and one throwing row (for example a tenant without a launched market) stops the batch: a pre-existing behaviour, seen while testing. A guardian must exist as a patient chart. Thresholds of the matcher are uncalibrated (NH-PID-5). Format validation only for national ids.
