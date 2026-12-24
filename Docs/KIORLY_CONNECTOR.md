# Kiorly connector (GT-06 hub)

How Kiorly talks to the **Kiorly** patient marketplace (HMAC marketplace API, commissions, deposits, outbox).

| Area | Doc | Status |
|------|-----|--------|
| Marketplace listings & slots | [KIORLY_MARKETPLACE.md](./KIORLY_MARKETPLACE.md) | **Shipped** (KX-01+) |
| Booking attribution | [BOOKING_ATTRIBUTION.md](./BOOKING_ATTRIBUTION.md) | **Shipped** (CR-02) |
| Commission fees | [KIORLY_FEES.md](./KIORLY_FEES.md) | **Shipped** (CR-04) |
| Commission charges & disputes | [KIORLY_COMMISSION_CHARGES.md](./KIORLY_COMMISSION_CHARGES.md) | **Shipped** (CR-03/CR-08) |
| Impact reports | [REPORTS_KIORLY_IMPACT.md](./REPORTS_KIORLY_IMPACT.md) | **Shipped** (RP-03) |
| OpenAPI consumer contract | [QA_KIORLY_CONTRACT.md](./QA_KIORLY_CONTRACT.md) | **Shipped** (QA-04; NH-019 Kiorly CI) |
| Sales kit / free calculator | [SALES_KIT.md](./SALES_KIT.md) · [PLANS_AND_PRICING.md](./PLANS_AND_PRICING.md) | **Shipped** (GT-01/GT-05) |
| Consent-based record sharing | [KX11_RECORD_SHARE.md](./KX11_RECORD_SHARE.md) | **Shipped** (KX-11; Rx PDF link added) |
| Liquidity counts `GET /marketplace/v1/analytics/slot-capacity` | below | **Shipped** (contracts 1.1.0) |
| Kiorly waitlist (`POST/GET/DELETE /marketplace/v1/waitlist`, offers accept/decline, `WAITLIST_OFFER`) | below | **Shipped** (contracts 1.1.0) |
| e-Prescription / lab order hand-offs (`PrescriptionIssued`, `LabOrderPlaced`) | [FEATURE_FLAGS.md](./FEATURE_FLAGS.md) | **Shipped** (KCV203/204 Kiorly side; Pharmacy/Lab consumers: NH-026) |
| Mock providers and the dev inbox | [MOCK_PROVIDERS.md](./MOCK_PROVIDERS.md) | **Shipped** |

| Feature-flag control plane (snapshot client, `flag.changed` webhook, FEATURE_DISABLED) | [FEATURE_FLAGS.md](./FEATURE_FLAGS.md) | **Shipped** (FF01–FF06) |
| Sign in with Kiorly Passport (OIDC, account link, back-channel logout) | [AUTH_SESSIONS.md](./AUTH_SESSIONS.md) | **Shipped** (KCV-201) |
| Local integration seed (marketplace client, webhook target, 3 live doctors) | below | **Shipped** (KX-DEV) |

**Data residency:** marketplace traffic follows the market cell; EG production stays Path A Frankfurt unless counsel signs Path B — [DATA_RESIDENCY_DECISION.md](./DATA_RESIDENCY_DECISION.md).

## Local Kiorly integration (dev seed, KX-DEV)

`npm run db:seed -w api` (also run by `db:setup`) idempotently ensures, via `apps/api/prisma/kiorly-dev.seed.ts`:

| Item | Value |
|------|-------|
| Marketplace client (`PlatformIntegrationClient`, scope `MARKETPLACE`) | key `kx_dev_client`, secret `kx_dev_secret_change_me` (HMAC headers per `marketplace-hmac.ts`) |
| Kiorly → Kiorly webhook target | The Kiorly target is env-driven (`OutboxDeliveryService`), not a table: set `KIORLY_OUTBOX_WEBHOOK_URL=http://localhost:4000/api/v1/webhooks/kiorly` and `KIORLY_OUTBOX_WEBHOOK_SECRET=kx_dev_webhook_secret` (already in `.env.example` and the local `.env`). Tenant-level `IntegrationWebhook` rows are *not* created to avoid double delivery. |
| Tenant | "Kiorly Dev Marketplace Group" (EG market, PRO, ACTIVE) |
| Clinics | Nile Family Clinic — Zamalek (Cairo), Pyramids Heart & Care Center — Dokki (Giza), with geo + AR/EN address |
| LIVE verified doctors | Dr Mona Fahmy (paediatrics, Cairo), Dr Karim Adel (dermatology, Cairo), Dr Hesham Nabil (cardiology, Giza); logins `kxdev.*@kiorly.dev` / `demo` |
| Schedule | Sat–Thu 09:00–13:00 and 16:00–20:00 (Africa/Cairo); Consultation 30 min + Follow-up 15 min, both `marketplaceBookable` ⇒ slots for the next 14 days |

Verify: `GET http://localhost:3000/api/v1/marketplace/v1/clinics` (signed) lists the two clinics; `kx-dev-seed.integration.test.ts` asserts idempotency, LIVE eligibility via the real recompute, and ≥ 20 slots over 14 days per doctor.

## Liquidity counts (slots/day)

`GET /marketplace/v1/analytics/slot-capacity?from=YYYY-MM-DD&to=YYYY-MM-DD[&clinicId][&clinicianId]` (HMAC, max 30 days, clinic-local
days, inclusive). For every **LIVE** listing it returns the open marketplace slots per day, computed by the same slot engine that serves
`/slots` (holds, bookings, daily cap, leave and blocked periods already excluded). Because types overlap in time, the count uses the
clinician's shortest marketplace-bookable type (`typeId`, `slotMinutes` are returned). Response: `{ from, to, items[{clinicId, clinicianId,
date, typeId, slotMinutes, openSlots}], totals[{date, openSlots}] }`. Counts only: no patient data.

## Waitlist (Kiorly patients)

| Call | Behaviour |
|------|-----------|
| `POST /marketplace/v1/waitlist` `{ externalRef, clinicId, clinicianId?, typeId?, preferredFrom?, preferredTo?, patient }` | Joins; **idempotent on `externalRef`**; needs a LIVE listing; creates/matches the patient and records marketplace consent |
| `GET /marketplace/v1/waitlist/:externalRef` | Entry state `WAITING \| OFFERED \| BOOKED \| CANCELLED` |
| `DELETE /marketplace/v1/waitlist/:externalRef` | Leaves; idempotent; withdraws a pending offer |
| `POST /marketplace/v1/waitlist/offers/:offerId/accept` / `decline` | Patient answers a `WAITLIST_OFFER`. Accept books the slot as a `KIORLY_MARKETPLACE` appointment, `externalReference` = the waitlist ref, status CONFIRMED (so commission, events and cancellation policy apply as for any Kiorly booking) |

FS-03 auto-fill (`clinic.waitlist_autofill`) treats Kiorly-sourced entries like any other, in order, but delivers the offer as the
**`WAITLIST_OFFER` outbox event** `{ offerId, waitlistRef, clinicId, clinicianId, typeId?, startsAt, endsAt?, expiresAt, feeAmount }`
instead of WhatsApp, so a clinic-side phone is not required. Offers expire after the market's hold window (default 15 min); a late
accept returns `UNAVAILABLE` and never double-books. Migration `20261120010000_kxw_kiorly_waitlist` (additive columns `source`,
`externalRef`, `platformIntegrationClientId`).

## Contract version

`@kiorly/contracts` **1.1.0** (additive minor; `npm run pack:local` in kiorly-contracts): the endpoints above, events `WAITLIST_OFFER` and
`LabOrderPlaced`, `PrescriptionIssued` now emitted, `PRESCRIPTION_SHARED.pdf`. The OpenAPI file here and in kiorly-contracts are kept identical
(drift test).

## Rev 2.3 additions (KX-09 v2.3, kiorly-contracts 1.5.0) - Kiorly side

`apps/api/openapi/marketplace.openapi.json` is the 1.2.0 spec from contracts 1.5.0 (byte-identical; the drift test is back to equality). Both editions (Clinic and Nurse) use the same client and endpoints.

| Contract | Kiorly behaviour |
|---|---|
| `GET /providers` | adds `profession`, `edition`, `serviceLocations[]`, `coverageDistricts[]`, `verification.register`, `assignsClinician` (agencies); HOME is published only while `clinic.home_visits` is effective and the clinician takes home visits; fees carry `serviceLocation` and a separate `homeSurcharge` (never part of `amount`, BR56) |
| `GET /clinics/:id/slots` | optional `serviceLocation`, `district`, `lat`, `lng`; HOME needs `district` (400 `DISTRICT_REQUIRED`); slots carry `serviceLocation` + `district`; **422 `OUT_OF_COVERAGE`**; OFF flag = 403 `FEATURE_DISABLED` |
| `POST /holds` | `visitAddress` required for HOME types (422 `VISIT_ADDRESS_REQUIRED`), coverage checked, stored encrypted, never echoed |
| `POST /bookings` | address carried from the hold (or sent again); every HOME rule re-checked; zone changed after the hold => 422 `OUT_OF_COVERAGE` and the hold is released (KX-09 §08); response has `serviceLocation` |
| Events | `HOME_VISIT_ASSIGNED` (name, badge, profession; no phone/photo yet), `HOME_VISIT_EN_ROUTE`, `HOME_VISIT_ABORTED_UNSAFE` (`noShow:false`, `HOLD_FOR_REVIEW`), `SAFETY_ALERT_RAISED` (Kiorly bookings; `SafetyAlert` aggregate), `CARE_PLAN_CONFIRMED/_ENDED` (plans with a `requestRef`), `ReferralIssued` / `MedicationOrderShared` builders; `CHECKED_IN`/`COMPLETED` of HOME visits add `serviceLocation: "HOME"` (+ `arrivedAt`); in-clinic payloads are unchanged. Builders are validated against the vendored contract schemas (`apps/api/openapi/events/`) |

| `POST /lab-orders/:orderId/status` (contracts 1.6.0, KNLAB01) | Kiorly relays the lab status + sanitized custody (+ report id and secure link on release) of a Nurse-edition `LabOrderPlaced` hand-off; idempotent, headline status monotonic (stale push = 200 `applied:false`), no results, no PHI. `LabOrderPlaced` additionally carries the optional Nurse fields (`originEdition`, `prescriberName`, `identifiersChecked`, `patient`, `nurseCollection`) |

Not implemented: `POST /care-plan-requests` (P3 draft). Docs: [HOME_VISITS.md](./HOME_VISITS.md), [NURSE_EDITION.md](./NURSE_EDITION.md).

## Telehealth additions (ADR-039, proposed contract 1.9.0: `Docs/contracts/telehealth-contract-change.md`)
`ServiceLocation` gains `VIDEO` (derived `visitType: TELEHEALTH`); booking responses and `APPOINTMENT_CONFIRMED` / `RESCHEDULED` / cancel / `CHECKED_IN` events carry an additive `telehealth` block (`sessionId`, `joinUrl`, `opensAt`, `closesAt`, `status`, `linkVersion`); new events `telehealth.session.created | started | ended | missed`. The join link is unchanged by reschedule; the join window is computed from the appointment's current time. Kiorly must show `joinUrl` for TELEHEALTH bookings and stop creating Daily rooms for them.

## Direct channel `/direct/v1` (W104, W137, W154, W172; flag `clinic.direct_site_api_v1`, OFF and launch-locked)

A provider's OWN website books on the clinic's own channel (source `CLINIC_LINK`, commission-free under the existing commercial model; nothing here changes a commission rule). It signs with its own `DIRECT_SITE` credential (same HMAC headers as `/marketplace/v1`), needs no Marketplace listing or account, and can act only on its allowlisted clinics. Shared client: `KiorlyClient.direct*` in `@kiorly/platform` `kiorly-link` (`directSlots`, `directCreateHold`, `directReleaseHold`, `directConfirmBooking`, `directGetBooking`, `directCancelBooking`, `directRescheduleBooking`; `directErrorKind(e)` classifies a failure).

**One inventory.** A clinician and a time exist once. A hold or appointment from any channel (direct site, Marketplace, reception, staff) blocks that time for every channel; there is no per-channel pool. Only the Marketplace daily cap is per source: a hold carries `source` (`MARKETPLACE` | `DIRECT`, default `MARKETPLACE`) and the cap counts Marketplace bookings and `MARKETPLACE` holds only. A direct hold or booking never consumes the Marketplace cap and the direct channel has no cap. A booking or reschedule without a live hold must land on a slot the direct channel offers (working hours, blocked periods, notice, horizon, no overlapping hold), else 409 `SLOT_TAKEN`.

| Call | Notes |
|---|---|
| `GET /direct/v1/clinics/:clinicId/slots` | channel `DIRECT`: visit-type notice and horizon apply; Marketplace bookable flag and cap do not |
| `POST /direct/v1/holds` | `Idempotency-Key` required; same key and slot returns the same hold |
| `DELETE /direct/v1/holds/:id` | only a hold this client created |
| `POST /direct/v1/bookings` | `Idempotency-Key` required; a retry after a timeout with the same key returns the committed booking |
| `GET /direct/v1/bookings/:externalRef` | own bookings only (the key it was confirmed with); another client's or a Marketplace booking is 404 |
| `POST /direct/v1/bookings/:externalRef/cancel` | clinic policy applies; idempotent; open while the clinic is paused |
| `POST /direct/v1/bookings/:externalRef/reschedule` | clinic policy applies; needs a free offered slot |

**Error codes**

| HTTP | Code | Meaning and what the site does |
|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | send an `Idempotency-Key` (max 120 characters) |
| 409 | `IDEMPOTENCY_KEY_REUSED` | the key was used for a different slot: use a new key for a new request |
| 409 | `SLOT_TAKEN` | the time is not free (held, booked, outside the hours, blocked); `alternatives` lists the 3 nearest free slots |
| 403 | `FEATURE_DISABLED` | the organisation's flag is off: definitive |
| 403 | `DIRECT_SITE_CLINIC_NOT_ALLOWED` | clinic not on this client's allowlist: definitive |
| 403 | `DIRECT_CLINIC_UNAVAILABLE`, `DIRECT_CLINICIAN_UNAVAILABLE` | clinic or clinician not available for direct booking (clinician needs an active billing seat in the clinic's organisation): definitive |
| 400 | `MIN_NOTICE`, `BEYOND_HORIZON` | reschedule target inside the notice window or past the horizon |
| 422 | `OUT_OF_COVERAGE`, `VISIT_ADDRESS_REQUIRED` | home visits: address outside coverage or missing (HOME types only) |
| 422 | `CANCELLATION_WINDOW_CLOSED`, `RESCHEDULE_WINDOW_CLOSED`, `RESCHEDULE_LIMIT_REACHED`, `BOOKING_NOT_CHANGEABLE` | clinic policy refuses: definitive, show the clinic's contact |
| 503 | `CLINIC_PAUSED` | the clinic is switched off (`recordStatus` not ACTIVE or `disabledAt` set); `Retry-After: 60`, `retryAfterSeconds` in the body; slots, hold, confirm and reschedule refuse, read and cancel stay open |
| 503 | `CLINIC_SYSTEM_BUSY` | transient clinic-side failure; `Retry-After: 2`; repeat with the SAME `Idempotency-Key` |

Timeouts and network errors: outcome unknown, repeat with the SAME `Idempotency-Key`; the clinic returns the committed booking and never creates a second one. `CLINIC_PAUSED` and `CLINIC_SYSTEM_BUSY` do not open the client's circuit breaker. Executable matrix: `apps/api/src/direct-site/w172-direct-s07-matrix.integration.test.ts`.
