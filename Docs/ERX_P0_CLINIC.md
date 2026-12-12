# eRx P0 in Kiorly Clinic: snapshot, revocation, prescriber gate, public verify (29 Nov 2026)

Scope: ERX backlog P0-1, P0-2, and the Clinic side of P0-4, plus the minimal first step of P1-4 (immutable snapshot). Not built here: cryptographic signing (P1-5), shared `ErxDocument` (P1-2), pharmacy-side items (P0-3, P0-5, P0-6), the Kiorly verify route.

## Prescription snapshot (E-02 first step)
- `PrescriptionSnapshot` is written in the same transaction as sign-off (`EncountersService.finalize`) whenever the visit has medications. It stores the canonical JSON (sorted keys, no whitespace) that was hashed and its SHA-256 (`digestSha256`). It is a digest only: there is no signature or key yet, and nothing labels it "verified".
- Versions: amend + re-sign writes version N+1 with `previousSnapshotId`, the previous digest inside the content, and marks N `SUPERSEDED`.
- Immutability: a database trigger rejects any change to `canonicalJson`, `digestSha256`, `version`, `encounterId`, `provenance`, `issuedAt`. Only status and cancel columns move.
- Print, PDF, QR, WhatsApp send, the verify route and the `PrescriptionIssued` hand-off all read the snapshot, never the live visit rows. The PDF footer prints version and the first 12 hex of the digest.
- Legacy: visits signed before this release have no snapshot. The first print/send/verify freezes the visit as `UNSIGNED_LEGACY` (digest of what the visit says now) with `prescriberVerification = LEGACY_NOT_CHECKED`. The public page and PDF say "Unsigned legacy record" and never show a verified label. The migration also revokes tokens whose visit was amended after the token was minted (the old QR used to show the new content).

## Token revocation (E-23, E-33)
`PrescriptionVerificationToken.revokedAt` / `revokeReason` are now written:
- amend: all tokens of the visit, reason `AMENDED` (public status `SUPERSEDED`); snapshot `SUPERSEDED`;
- cancel: `POST /encounters/:id/prescription/cancel {reason}` (scope `rx.prescribe`; the prescribing doctor, signer, or a group supervisor/admin/owner; reason 3 to 500 chars). Snapshot `CANCELLED`, tokens revoked with reason `CANCELLED` (public status `REVOKED`), audit `RX_CANCELLED`. Idempotent. Print/send/hand-off then fail with `RX_CANCELLED`; an amended visit fails with `RX_AMENDED_RESIGN_REQUIRED` until re-signed.
- Not done yet: telling Pharmacy/Kiorex about a cancellation (needs the contract event, P1-3).

## Prescriber gate (E-07): setting `erx.require_verified_prescriber`
`Tenant.erxRequireVerifiedPrescriber` = `OFF | WARN | ENFORCE`.
- Existing organisations (including Dr Ahmed Shall): `OFF` (migration default). Nothing is checked or recorded.
- New organisations (self sign-up, platform "create organization", Kiorly import): `ENFORCE`.
- `WARN`: signing and issuing proceed; audit `ERX_PRESCRIBER_NOT_VERIFIED_WARN` is recorded and the API returns `warnings: [{code: PRACTITIONER_NOT_VERIFIED, reason}]` (finalize, print, send); the web shows a non-blocking warning toast.
- `ENFORCE`: 403 `{errorCode: PRACTITIONER_NOT_VERIFIED, reason}` at sign-off (visit with medications) and at print/send/hand-off (re-checked against the signer).
- Eligible = `ClinicianVerification.status = VERIFIED`, `nextReverifyAt` not passed, `verifiedProfession` equals the current profession. Reasons: `NOT_VERIFIED`, `EXPIRED`, `PROFESSION_MISMATCH`. There is no SUSPENDED state yet (backlog P4-1); deactivating the seat (`billingSeatActive`) already blocks signing.
- Change it per organisation with `PATCH /admin/platform/tenants/:tenantId {erxRequireVerifiedPrescriber}` (platform admins only; audited as `ERX_PRESCRIBER_GATE_CHANGED`). Moving an existing organisation from OFF to WARN to ENFORCE is a deliberate release decision.
- Tests set the mode explicitly on the seeded tenant and restore it.

## Public verify route hardening (E-27, E-71 Clinic side)
- `GET /public/rx/verify/:token` and `/pdf`: guard `RxVerifyRateLimitGuard` (Postgres-backed shared limiter, per-instance fallback): 60 requests/min per IP, 20/min per token, and a miss budget of 15 not-found results per 10 minutes per IP after which the IP gets 429 (enumeration). 429 body `{errorCode: RATE_LIMITED, retryAfterSec}`.
- Uniform not found: unknown, malformed, oversized and (for the PDF) expired or revoked tokens all return 404 `{errorCode: RX_NOT_FOUND, message: "Prescription not found"}`. A valid token reports `VALID | EXPIRED | REVOKED | SUPERSEDED` (the holder of a 192-bit token learns only its state).
- Access log (structured, `rx_verify_access`): route, outcome, 10-hex hash of the token, 10-hex hash of the IP, timestamp. No token, IP, prescription or patient data. `viewCount` / `lastViewedAt` still update on VALID.
- Public output: clinic name, doctor name, patient initials, items, signed date (date only, no time), expiry date, version and short digest, `legacy` flag. No encounter id, MRN, phone, national id, DOB, diagnosis, notes. Headers: `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`.

## Events to Pharmacy and Kiorly (P0-5 Clinic half, contracts 1.15.0)
Vendored schemas: `apps/api/openapi/events/{PrescriptionIssued,PRESCRIPTION_SHARED,envelope}.schema.json` copied from `kiorex-contracts` tag `v1.15.0`; `rx-contract-1150.node.test.ts` validates the real builders against them.
- Source: the immutable snapshot (schema `kiorly.rx.snapshot/2`; `/1` snapshots still read). Builders: `prescriptionIssuedData`, `sharedRxItems`, `sharedPrescriberAndValidity` in `rx-snapshot.ts`.
- `prescriber {id, name, licenceNo, licenceVerified, profession, specialty, facility{id,name,nameAr}}`: licence = `ClinicianVerification.syndicateNumber` (else the first `ProfessionalRegistration`), `licenceVerified` = eligible at sign time (VERIFIED, not expired, same profession). No Arabic personal name is held for users yet, so `prescriber.nameAr` is not sent.
- Quantity, unit and refills are now stored on `EncounterMedication` (optional, API only: `POST /encounters/:id/medications {quantity, quantityUnit, refills}`; no web form field yet, that is backlog P1-7). A doctor-entered quantity travels as `quantitySource: PRESCRIBER`. Where none was entered: `PRESCRIPTION_SHARED` omits `quantity` (quantitySource UNSPECIFIED); `PrescriptionIssued` must carry a number by contract, so it carries the legacy placeholder 1 explicitly labelled `quantitySource: UNSPECIFIED` (the pharmacist confirms). Nothing is derived (DERIVED is never emitted).
- Validity: `validUntil` / `validityDays` only when the market pack sets `clinicalConfig.rxValidityDays` (1 to 3650); otherwise absent and Pharmacy applies its own market policy. The QR token TTL (`rxVerification.tokenTtlDays`) is not the Rx validity. The Clinic never had a hardcoded 30-day validity; that default lives in Pharmacy (`DEFAULT_RX_VALIDITY_DAYS`, backlog E-34).
- Hand-off is idempotent per snapshot version: v1 keeps `prescriptionId = encounterId`; after amend + re-sign the new version is emitted as `prescriptionId = <encounterId>:v<N>` (aggregateId the same), so Pharmacy sees a new event. Pharmacy must treat the `:vN` id as a replacement of the earlier version of the same encounter; a contract field for "supersedes" is part of P1-3. Hand-off of a cancelled or amended-not-re-signed Rx is refused.
- `PRESCRIPTION_SHARED` items and prescriber/validity are also built from the snapshot.

## Playwright on a private stack
`scripts/e2e-private-stack.sh` starts a private database (`kiorly_e2e_erx`), API :3041, web :5241 and :5285 and the flag fixture :4141, so the shared dev DB and ports 3010/5174 are never used. Specs run with `PLAYWRIGHT_NO_SERVER=1`. The earlier "web server timed out" was the default `webServer` (`npm run dev` with a 180 s wait) racing a cold build; the private stack avoids it. Specs that use Prisma fixtures need the same `DATABASE_URL` in the Playwright shell.

## Tests
- Unit: `src/clinical/rx-snapshot.node.test.ts`, `cl03-rx-print.node.test.ts`.
- Integration: `src/clinical/erx-p0.integration.test.ts` (gate OFF/WARN/ENFORCE, expiry, snapshot immutability, amend/re-sign versions, live-row drift, cancel, legacy, uniform 404, throttling and log hygiene), `cl03-rx-share.integration.test.ts`.
- Unit: `rx-contract-1150.node.test.ts` (contract 1.15.0 validation). Integration also covers hand-off versioning.
- E2E: `apps/web/e2e/cl03-rx-verify.spec.ts` (cancel, then the old QR page is invalid), `apps/web/e2e/erx-prescriber-gate.spec.ts` (new org is ENFORCE, unverified doctor gets 403, verified doctor signs and prints v1).

## Remaining (see ERX_BACKLOG.md)
Cryptographic signature and KMS (P1-5), `ErxDocument`/lifecycle states (P1-1..P1-4), cancel/supersede events to Pharmacy and Kiorly (P1-3), SUSPENDED/REVOKED verification states (P4-1), Kiorly-side verify hardening (P0-4 Kiorly part), a Clinic UI for the gate setting (platform API only for now). Turning the gate on for the live organisation is the lead's decision.
