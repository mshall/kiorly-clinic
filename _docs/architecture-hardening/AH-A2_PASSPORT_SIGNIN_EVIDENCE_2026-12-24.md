# AH-A2 evidence: Passport sign-in, failed hold, pharmacy identity (TEST, 24 Dec 2026)

Agent W93. AWS TEST only (profile `default`, `eu-central-1`), synthetic data only, nothing deployed, no flag changed, no deploy lock held. Labels: MEASURED (observed live on TEST or in code at the stated SHA), UNVERIFIED, BLOCKED. Private details: `_private-findings/ah-a2-2026-12-24.md` (not public).

State at test time: provider service on TEST = tag `9e5c3739` (applied, per coordinator mailbox FYI 24 Dec); marketplace platform tag `bdef998e`; Passport `adf12dcf`. Code read at marketplace `925dac24`, contracts pin `1.91.1`.

## Summary

| # | Check | Result |
|---|-------|--------|
| 1 | Real Passport sign-in on TEST, synthetic patient | **PASS (MEASURED)** |
| 2 | Failed booking hold creates no payment intent | **Code: PASS (MEASURED, static). Live TEST call: BLOCKED** (hold route not reachable on TEST) |
| 3 | Pharmacy payload identity minimization | **Static contract comparison: PASS with one observation (MEASURED). Live wire/log on TEST: BLOCKED** (launch-locked flag) |

## 1. Passport sign-in end to end (PASS, MEASURED)

Account: a documented synthetic demo patient from the Passport demo seed (`kiorly-account` `Docs/TEST_DATA.md`); the fixed TEST code applies to demo numbers only (`KX_DEV_OTP_BYPASS_PHONES`). No account was created. No credential beyond that documented synthetic code was used; MFA/ops/staff accounts were not touched.

Steps (browser pane, real UI, cookies declined):
1. `https://test.kiorly.com/ar` -> Sign in -> "Continue with your phone number" redirected to `https://passport.test.kiorly.com/interaction/...` (OIDC auth code + PKCE; discovery document answers 200 with S256 only).
2. Phone entered -> code page shown (number masked) -> synthetic code entered -> redirect back to `https://test.kiorly.com`, greeting shows the synthetic patient name.
3. Authenticated API calls from the page, bearer header read inside the page and never printed: `GET /api/v1/me/profile` 200 with the synthetic profile; the same call without the header 401 (control); `GET /api/v1/me/care/bookings` 200 (`items: []`); `GET /api/v1/booking-policy` 200.
4. Sign-out clicked at the end; session ended.

Commands/probes: `curl -s https://passport.test.kiorly.com/.well-known/openid-configuration` (200); the rest through the UI and in-page `fetch('/api/v1/...')`.

Not covered: refresh-token rotation, passkey, other clients (`kiorly-clinic`, staff), and second-factor accounts (MFA gate stays human-only).

## 2. Failed hold creates no payment intent

### 2a. Code assertion (MEASURED, marketplace `925dac24`)
- Hold creation `BookingService.createIntent` (`apps/api/src/booking/booking.service.ts`, lines ~217-312) writes a `BookingIntent` (`INTENT`, `depositStatus REQUIRED|NONE`) and calls the Clinic for the hold. It contains no call to `PayService`. Every failure branch (`SLOT_TAKEN` 409, `OUT_OF_COVERAGE` 422, transient `CLINIC_SYSTEM_BUSY`, any Clinic HTTP error -> `HOLD_REJECTED`) moves the intent to `EXPIRED` with a `failureCode` and throws.
- The only booking path that creates a payment intent is `depositCheckout` (`POST /bookings/:id/deposit-checkout`): it refuses unless `depositStatus == REQUIRED` and status is `PENDING_CLINIC` or `CONFIRMED`, and needs the `kiorly.pay_deposits` flag. An `EXPIRED` intent can never reach it (409 `BOOKING_NOT_PAYABLE`).
- Existing fixture coverage: `apps/api/test/booking.int.spec.ts` ("book 409 SLOT_TAKEN -> alternatives, intent EXPIRED") asserts the failed state; `slice-c-payment-safety.int.spec.ts` asserts `paymentIntent.count()` is 0 before checkout. **Gap:** no single test asserts `paymentIntent.count() == 0` after each failed-hold branch. UNVERIFIED as a regression guard; recommend adding it (marketplace/provider test, not done here).

### 2b. Live TEST call (BLOCKED)
- `POST /api/v1/bookings` and `GET /api/v1/bookings` on TEST answer 404 `Cannot POST/GET /api/v1/bookings` (MEASURED, authenticated synthetic session). Sub-routes (`bookings/:id/confirm` 400 validation, `providers/:id/slots`, `booking-policy`) are routed and answer.
- Cause (MEASURED, read-only SSM `sed`/`grep` of the active Caddyfile on the TEST host): the provider split block routes only the generated path list to `platform-provider`; its own comment says paths owned by both zones are NOT split. `bookings`, `bookings/:id` and `providers/:id` are exactly those three "unresolved" paths in `apps/api/boundaries/service-route-map.json`, and the marketplace service has no handler for them. Result: patient hold creation is unreachable on TEST. This is a routing/product defect found by this check, independent of payments.
- Payment-intent count before/after: no patient-side listing is usable (`GET /api/v1/me/care/expenses` is `FEATURE_DISABLED` / `AWAITING_GATE`), admin payment listings need an MFA session, and the signed provider port needs a service secret. None was bypassed.
- Needed to finish: route the three exact paths to the provider service (Caddy block change = deploy, not done) or give them new paths; then run `POST /bookings` for an unavailable slot and count intents (admin transactions view, or the care-hub list once its gate opens) before/after.

## 3. Pharmacy payload identity minimization

### 3a. Contract vs code (MEASURED)
Code: `PharmacyService.submit` builds `PharmacyOrderIntent` (`pharmacy.service.ts` ~264-275, `pharmacy.client.ts`). Contract: `OrderIntent` in `@kiorly/contracts` 1.91.1 `openapi/kiorly-pharmacy.v1.openapi.json`.

| Field sent | In contract | Content |
|---|---|---|
| `orderId`, `branchId`, `prepaid` | yes | order and branch ids |
| `patientRef` | yes | the Passport subject of the patient (`o.sub`), no pseudonym |
| `customer.name`, `customer.phone` | yes | profile name, delivery phone or profile phone |
| `customer.address` | yes | only when `deliveryMethod == DELIVERY` |
| `lines[]` (sku, quantity, unitPrice) | yes | order lines |
| `delivery` (method, address object) | yes | method; address object only as the patient gave it, cached fee removed |
| `payment` (reference, totalMinor, currency) | yes | payment reference and totals |
| `prescription` (recordRef, token, prescriber fields) | yes | only when Rx lines exist |
| `acquisition` | additive | no patient data by contract |

Not sent: email, date of birth, national id, gender, other phones, dependants, insurance. No field outside the contract. Existing fixture test `apps/api/test/pharmacy.int.spec.ts` (lines 81-82) matches the body and asserts `patientRef` has no 14-digit national id.

Observation (not a failure of the contract): `patientRef` is the raw Passport subject, which is a stable cross-product identifier. Minimization would be stronger with a per-pharmacy pseudonym (the platform already has a `kiorexPatientRef` pseudonym for Pay). Decision for the owner; not changed here.

### 3b. Live wire/log on TEST (BLOCKED)
`GET /api/v1/pharmacy/cart` and `/pharmacy/pharmacies` answer 403 `FEATURE_DISABLED`, key `kiorly.pharmacy_orders`, reason `AWAITING_GATE`. That flag is launch-locked (founder gate with MFA); not flipped. No order could be placed, so no on-the-wire payload exists to compare. UNVERIFIED on TEST.

## Open items
1. Route `bookings`, `bookings/:id`, `providers/:id` to the provider service on TEST (or new paths), then rerun 2b. Owner: marketplace/provider agent; needs a TEST deploy by whoever holds the lock.
2. Add a regression test: every failed-hold branch leaves `paymentIntent.count() == 0`.
3. Pharmacy 3b after the `kiorly.pharmacy_orders` founder gate; decide on a pseudonymous `patientRef`.
