# Electronic radiology referrals in Kiorly Clinic (Radiology programme, Clinic half, 30 Nov 2026)

Programme docs: `_docs/radiology` in the kiorly-v2 workspace. Contracts 1.19.0 (`RadiologyReferralIssued / Cancelled / Superseded`; schemas and examples copied to `apps/api/openapi/events/`). Pattern: the electronic lab order (`Docs/LAB_ORDERS_CLINIC.md`) and the eRx snapshot. Nothing deployed. Code: `apps/api/src/clinical/radiology-referral*.ts`, `radiology-referrals.*`; UI `apps/web/src/features/radiology-referrals/`.

## Lifecycle
`POST /clinical/radiology-referrals` creates a DRAFT: one `modality` from the contract's closed list (XR, US, CT, MR, MG, DX, NM, PT, FL, BMD, OPG, CBCT, CEPH, OTHER), `priority`, 1 to 20 requested examinations (name, optional code, body region, laterality, contrast), clinical question (max 500), optional preferred imaging centre. `POST /:id/issue` runs, in this order: prescriber gate (403 `PRACTITIONER_NOT_VERIFIED`), patient consent (409 `RADIOLOGY_REFERRAL_NO_CONSENT`), duplicate check (409 `RADIOLOGY_REFERRAL_DUPLICATE` unless `acknowledgeDuplicates`). Then in one row-locked transaction: immutable `RadiologyReferralSnapshot` v1 (canonical JSON, SHA-256, `issuedAt`, `validUntil`, referrer identity and licence, `trustLevel PLATFORM_ATTESTED`), the opaque reference (token, hash only stored), referral state, `RadiologyReferralIssued` on the outbox and an audit row. Issuing twice returns the same version and writes nothing new.
- Amend `POST /:id/amend`: version N+1 linked to N, N `SUPERSEDED`, its reference revoked, `RadiologyReferralSuperseded` + `RadiologyReferralIssued` (`referralId = <id>:vN`). Needs the referring doctor or a supervisor and a verified amender. Reason code `AMENDED | MODALITY_CHANGED | CORRECTED | OTHER` (inferred when omitted: `MODALITY_CHANGED` if the modality differs).
- Cancel `POST /:id/cancel {reasonCode, reason}`: closed `reasonCode` (`ISSUED_IN_ERROR | CLINICAL_CHANGE | PATIENT_REQUEST | DUPLICATE | OTHER`) and a free-text note of 3 to 500 characters that stays in the Clinic. Snapshot `CANCELLED`, reference revoked, `RadiologyReferralCancelled`. Idempotent. Cancelling a never-issued draft sends nothing.
- Public check `GET /public/radiology-referrals/verify/:token` (no auth, shared Rx throttle, uniform 404): `VALID | EXPIRED | CANCELLED | SUPERSEDED`, clinic, referrer, initials, modality, examination names. A tampered snapshot is never shown as valid.

## What is in an event, and what is not
Issued carries ids, `version`, `modality`, `priority`, `issuedAt`, `validUntil`, `digestSha256`, `trustLevel` and `consentToken` only. It carries no examination text, no clinical information, no names, and never the opaque reference (nor its hash): the reference is returned once in the `issue`/`amend` response (`verifyUrl`) for the Clinic to give to the patient. Cancelled and Superseded carry ids, version and the closed reason code. Tests assert all of this against the 1.19.0 schemas.

## Settings and defaults (fail-safe)
| Setting | Default | Where |
|---|---|---|
| Referral prescriber gate | **ENFORCE** for every organisation (OFF / WARN / ENFORCE; platform change, no UI) | `Tenant.radiologyReferralRequireVerifiedPrescriber` |
| Validity | 30 days; STAT 2, URGENT 7; market `clinicalConfig.radiologyReferralValidityDays` 1..365 | `radiology-referral-snapshot.ts` |
| Patient consent | scope `RADIOLOGY_REFERRALS` (new `RecordShareScope` value, shown on the patient consent card). A LAB_RESULTS consent does not cover it | `record-share.scopes.ts` |
| Feature flag | `clinic.radiology_referral_handoff` guards issue and amend; launch behind it | `feature-flag-keys.ts` |
| Trust level | `PLATFORM_ATTESTED`, never a legal signature | snapshot |

## Data model (additive migration `20270315090000_radiology_referrals_clinic`)
`RadiologyReferral` (working copy), `RadiologyReferralSnapshot` (immutable content, DB trigger; only state columns may change), `RadiologyReferralVerificationToken` (hash only), enums `RadiologyReferralStatus`, `RadiologyReferralDocStatus`, one `RecordShareScope` value, one defaulted `Tenant` column. It does not touch `ClinicalOrder`; the existing generic `IMAGING` order kind and its screens are unchanged.

## Web (EN/AR, RTL via logical classes, existing design system)
Panel in the encounter orders panel behind `clinic.radiology_referral_handoff`: composer (modality, priority, examinations, question, centre), list with status, version and expiry, amend (new version), two-step cancel with the closed reason picker, and the one-time patient reference. Strings in `radiology-referrals-strings.ts` (key-parity test).

## Not built (follow-ups)
- Printable referral PDF with QR and the public web page `/radiology-referral/:token` (the API route exists; the lab equivalents are `lab-order-pdf.ts` and `public-lab-order-verify-page.tsx`).
- Telemedicine referrals, restricted-examination policy list, imaging-centre directory (the centre is free text for now), the staff app, and any inbound radiology events (report released, critical finding).
- A real-browser/axe pass on the new panel and an e2e spec (only typecheck, lint and string tests ran on the UI).

## Tests (30 Nov 2026, synthetic data, local dev Postgres, own tenants removed afterwards)
- `radiology-referrals.integration.test.ts`: 14 tests, real database (gate ENFORCE/WARN/OFF, consent, snapshot, hashed reference, event contents against the schemas, idempotency, trigger immutability, public check, duplicates, amend, cancel, tenant isolation, sample patient).
- `radiology-referral-contract-1190.node.test.ts`: 9 tests (schemas, closed code lists, no-leak, ids, validity, duplicates, route guards).
- `radiology-referrals-strings.node.test.ts` (web): 4 tests.
