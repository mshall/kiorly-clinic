# WS5: Kiorly Clinic onto the Kiorly Pay gateway (migration plan)

Status: BUILT, FIXTURE_TESTED (offline mock product API, real Postgres) and JOINT-TESTED against the real WS2 product API (kiorly-marketplace main 59567052, includes 0a074a4c, 518c0ed3 and c4f93d02) in SIMULATED mode with the synthetic provider (section 9). NOT DEPLOYED with the flag on. No real provider account, product secret or callback secret exists in any environment (UNVERIFIED with a real PSP).

Source: Kiorly Pay mandate sections 7, 18, 21, 32 and 41; `@kiorly/pay-contract` 1.3.0 (client SDK, built from tag v1.3.0, 136 tests), product callbacks from platform commit 89dac412.

## 1. What changed

| Area | Before | After (flag `clinic.kiorly_pay_gateway` ON for the organisation) | Flag OFF (default) |
|---|---|---|---|
| SaaS model C: Kiorly subscription invoice, hosted checkout (`paymob`, `fawry`) | Clinic called Paymob / Fawry itself | `KiorlyPayGateway.createPaymentLink` → `createIntent` (subject `SAAS_INVOICE:<invoiceId>`, context `SAAS_INVOICE`, merchantRef `{orgId: KIORLY_PAY_SAAS_ORG_ID}`: Kiorly is the merchant, the billed organisation is the payer), payment row `provider = kiorly_pay`, `providerRef = intentId` | unchanged |
| SaaS manual transfer (InstaPay, bank) | local review | unchanged (manual) | unchanged |
| SaaS renewal auto-charge (saved card token) | Clinic's own token charge | only while `KIORLY_PAY_TOKEN_CHARGE=true` (real mode default OFF; WS2: token charging is SIMULATED until a provider's token charge is SANDBOX_VERIFIED): merchant-initiated charge of the billed organisation's Kiorly Pay saved method (`POST /saved-methods/{id}/charges`, orgId = the SaaS merchant org, `customer.orgRef` = the billed organisation, MIT consent recorded at Kiorly Pay), payment PENDING until the signed callback. Otherwise, or when the organisation has no Kiorly Pay saved method, the card saved in the Clinic is charged as today (provider tokens cannot move between provider accounts; the payer re-enrols) | unchanged |
| SaaS refund | provider refund API | for `kiorly_pay` rows: `createRefund` (pending) settled only by the signed refund callback | unchanged |
| Standalone model A: clinic invoice pay link | bank transfer / IPN match only | the link also gets an intent (subject `CLINIC_PAY_LINK:<linkId>`, context `CLINIC_INVOICE`, merchantRef `{orgId, branchId}`); the public page shows "Pay online" | unchanged |
| Marketplace model B | not touched by WS5 | not touched | not touched |
| Vendor wire code | `common/vendors/paymob.ts`, `fawry.ts` in the Clinic | deleted; `vendor-psp.gateways.ts` uses the single shared copy in `@kiorly/pay-contract/psp-vendors` | same |
| Mock mode | mock PSP | kept: without `KIORLY_PAY_API_URL` + `KIORLY_PAY_PRODUCT_SECRET` (or with PSP mode mock) the gateway uses an offline mock product API that also signs its own callbacks | same |

## 2. Confirmation: signed callbacks only

* One receiver: `POST /api/v1/webhooks/payments/kiorly-pay/events`. Verified with the contract `verifyWebhook` against `KIORLY_PAY_CALLBACK_SECRET` (or `_PREVIOUS` while rotating). Unsigned or altered bodies get 401.
* Only `PaymentIntentStatusChanged` with `SUCCEEDED` records money. `FAILED`/`CANCELED` close a pending SaaS attempt. `UNKNOWN`, `PROCESSING`, `AUTHORIZED` and `REQUIRES_*` change nothing.
* Model C: the callback's `merchantRef.orgId` must be the SaaS merchant org and its subject the payment row's invoice. Model A: `merchantRef.orgId` must be the organisation that owns the link and the subject that link. Otherwise the callback is ignored (`UNKNOWN_INTENT`).
* The generic route `/webhooks/payments/:provider` refuses `kiorly_pay`. A browser redirect back from checkout never confirms anything.
* Dispatch is by `subject.type`: `SAAS_INVOICE` → SaaS billing; `CLINIC_PAY_LINK` → collections.

## 2a. Platform refunds of SaaS payments (4 Dec 2026)

* Routes (JWT): `GET/POST /api/v1/admin/platform/kiorly-payments/{paymentId}/refunds`, `POST .../refunds/{refundId}/decision`, `POST .../refunds/{refundId}/resend`.
* Who: platform super admins, and platform finance (a `FINANCE_OFFICER` with no organisation). A clinic's own finance officer is refused (`PLATFORM_FINANCE_REQUIRED`).
* Only `kiorly_pay` payments, and only while `clinic.kiorly_pay_gateway` is on for the billed organisation.
* Full refund (no amount = the refundable remainder) or partial. A reason of 5 to 500 characters is mandatory.
* Maker-checker: the requester cannot approve (`TWO_PERSON_RULE`). One decision wins. Approval submits the refund to Kiorly Pay (`createRefund`, idempotency `clinic.refund.<refundId>`).
* Cap: pending, submitted and settled refunds never exceed the captured amount. Each request is checked with the payment row locked (`REFUND_EXCEEDS_CAPTURED`). A rejected or FAILED refund frees its amount.
* Status comes only from the signed `PaymentRefundStatusChanged`:
  * SUCCEEDED reduces the invoice once, and the payment becomes REFUNDED when settled refunds reach the captured amount.
  * FAILED frees the amount.
  * A callback with another amount is ignored and audited.
  * A callback that arrives before the refund id was stored claims the single matching submitted row.
* Unknown outcome (timeout, 5xx): the row stays SUBMITTED, and `resend` uses the same key, so there is never a second refund.
* Audit: `kiorly_payment.refund_requested`, `_approved` / `_rejected`, `_submitted`, `_resent`, `_settled`.
* The internal `refundPaymentInternal` path (dev inbox) also goes through a refund row and the cap for `kiorly_pay` payments.
* Additive migration `20270405090000_ws5_kiorly_payment_refund` (table `KiorlyPaymentRefund`, amount > 0 check).


## 2b. Re-enrolment readiness (cards saved in the Clinic before the migration)

Provider tokens cannot move between provider accounts, so an organisation whose card was saved in the Clinic (legacy `paymob` token) renews through the legacy path until it saves a card through Kiorly Pay with MIT consent. `GET /admin/platform/kiorly-payments/re-enrolment?cursor=&limit=` (platform super admin or platform finance; read only; paged by organisation id, at most 200 per page) lists each organisation that holds such a card:

| Status | Meaning |
|---|---|
| READY | Kiorly Pay holds an ACTIVE saved method with MIT consent for the organisation (`listSavedMethods` with `payerOrgRef`): renewals go through Kiorly Pay while `KIORLY_PAY_TOKEN_CHARGE` is on |
| NEEDS_REENROLMENT | none, or only methods that are not ACTIVE or have no MIT consent |
| FLAG_OFF | `clinic.kiorly_pay_gateway` is off for the organisation: legacy by design; Kiorly Pay is not asked |
| UNKNOWN | Kiorly Pay could not be asked (note gives status and code) |

Only provider, brand, last four digits and expiry of the legacy card are shown; the legacy token never leaves the Clinic. `tokenChargeEnabled` shows whether renewals may use Kiorly Pay saved methods at all. Evidence: `ws5-kiorly-pay-reenrolment.integration.test.ts` (FIXTURE_TESTED, offline product API).

Payer enrolment (the organisation saving a card through Kiorly Pay): BLOCKED on WS2, no production enrolment route yet (see section 8).

## 3. Never twice

* Every payment is executed only by the provider written on its own row. A flag flip affects only NEW attempts; an existing Paymob/Fawry payment still completes through its own provider route, and an existing `kiorly_pay` payment still completes through Kiorly Pay after the flag is turned off (the gateway is always registered).
* Intent creation is idempotent per key: `clinic.saas.<paymentKey>`, `clinic.link.<linkId>`, `clinic.refund.<refundKey>`.
* SaaS callbacks: deduplicated by `KiorlyPaymentWebhookEvent (provider, idempotencyKey = kp_<eventId>)`, and a payment already SUCCEEDED is never applied again.
* Pay-link callbacks: the first delivery claims `ClinicPayMatch (tenantId, dedupeKey = KPAY:<intentId>)`. Redeliveries, parallel deliveries and redeliveries under a new event id hit the unique key. Tested with 5 parallel deliveries: one clinic payment.
* An amount or currency mismatch, a missing invoice, or a refused apply sends the claimed item to the finance review queue (`decision = REVIEW`). It is never auto-applied later.
* Fawry legacy events keep their historical idempotency key format, so redelivered old events stay duplicates.
* Renewal: a PENDING Kiorly Pay renewal blocks every other charge of that invoice (flag on or off) until its callback. A refusal before anything happened (4xx) may fall back to the pre-migration card; an uncertain outcome (timeout, 5xx) never does: the next try 1 hour later reuses the same idempotency key (`clinic.renewal.<invoiceId>.<attempt>`), so Kiorly Pay returns the first charge instead of making a second.

## 4. Historical references kept

* Additive migration only: `ClinicPayLink.kiorlyPayIntentId TEXT NULL UNIQUE` (`20270404090000_ws5_clinic_pay_link_intent`). No column dropped, renamed or rewritten.
* Existing `KiorlyPayment` rows (`provider = paymob|fawry|instapay|bank`, `providerRef`, `idempotencyKey`) and `KiorlyPaymentWebhookEvent` rows stay as they are, and the legacy webhook routes keep working for them.
* `ClinicPayMatch` IPN rows (`IPN:<bankRef>:<type>`) are untouched. Kiorly Pay rows use their own prefix (`KPAY:`) and `source = KIORLY_PAY`.

## 5. Data to the gateway

Amount, currency, organisation id, branch id, subject id (the invoice or link id), country and a return URL. No patient name, no clinical value and no card data. Card entry happens only on the Kiorly Pay hosted checkout. `assertNoPanOrCvvInBody` still guards the SaaS pay endpoint.

## 6. Cutover (per organisation, human-run)

1. WS2 serves the product API in the target environment. Platform registers the `kiorly-clinic` product key and its `productCallbacks` URL (section 2).
2. Set `KIORLY_PAY_SAAS_ORG_ID` (the Kiorly SaaS merchant's org at Kiorly Pay; no default in real mode), `KIORLY_PAY_TOKEN_CHARGE` only after a provider token charge is SANDBOX_VERIFIED, `KIORLY_PAY_API_URL`, `KIORLY_PAY_PRODUCT_KEY` (the issued key id, e.g. `ff_kiorly-clinic_<env>`, not the product name), `KIORLY_PAY_PRODUCT_SECRET`, `KIORLY_PAY_CALLBACK_SECRET` (secret manager) and PSP mode real. All three of URL, key and secret are required for real mode; otherwise the gateway stays on the offline mock. A Kiorly Pay-only deployment needs no legacy `PSP_*` settings: with PSP mode real, the startup check requires the five `KIORLY_PAY_*` connection settings (URL, key, secret, callback secret, SaaS org), and the legacy HTTP PSP only when any `PSP_*` is set or Kiorly Pay is not configured. Without the legacy PSP, `paymob`/`fawry` answer "not available" and renewals without a Kiorly Pay saved method are not auto-charged. Platform side: `KX_PAY_ORCHESTRATION=true`, a control-plane version with a merchant per organisation (`tenantRef` = Clinic organisation id, product `kiorly-clinic`), provider account links, the country profile and `productCallbacks` (https URL + `secret:`/`env:` reference). NEEDS_HUMAN.
3. Turn `clinic.kiorly_pay_gateway` on for ONE test organisation. Pay a SaaS invoice and a pay link end to end. Check that only the callback confirmed them.
4. Widen per organisation. The flag is launch-locked; follow the flag gate.
5. Remove the legacy Paymob/Fawry SaaS path only after no `paymob`/`fawry` payment has been PENDING for 30 days, and after every organisation that renews by card has a Kiorly Pay saved method (re-enrolment). The gate is measured by `GET /admin/platform/kiorly-payments/re-enrolment` (section 2b): every listed organisation READY, none NEEDS_REENROLMENT or UNKNOWN. Not part of this change.

## 7. Rollback

Turn the flag off. New attempts go back to the legacy providers. In-flight `kiorly_pay` payments and links still complete through the signed callback receiver, which does not depend on the flag. No data migration is needed in either direction.

## 8. Open items

* Saved methods use the 1.3.0 client (`listSavedMethods(orgId, {payerOrgRef})`, `chargeSavedMethod`); the interim hand-signed calls are gone.
* Fawry-style `cash_reference` (and `bank_transfer`) checkouts: the reference and bilingual instructions from Kiorly Pay's action are returned as `referenceCode` / `instructionsEn` / `instructionsAr`, which the SaaS billing dialog already shows (4 Dec). Card checkout is the joint-tested path; the cash reference is FIXTURE_TESTED.
* Organisations whose card was saved in the Clinic before the migration keep renewing through the legacy path until they save a card through Kiorly Pay. The readiness report is built (section 2b); the payer's enrolment step is BLOCKED on Kiorly Pay: the product API has no production route to save a card with MIT consent (the platform records tokens only through its DEV route). An additive contract proposal (`POST /saved-methods/enrolments` + signed `SavedMethodStatusChanged` callback) was sent to the WS2 owner on 4 Dec 2026. WS2 agreed (separate route, not a createIntent flag) with: merchantRef.orgId = the charging merchant (Kiorly SaaS), customer.orgRef = the payer, merchant chosen by the createIntent rules (422 MERCHANT_AMBIGUOUS lists choices); organisations first, patients later; the platform stores the consent record and issues consentRef (mitAllowed only for scope CIT_AND_MIT); statuses REQUIRES_ACTION | PROCESSING | SAVED | FAILED | EXPIRED; a new adapter capability `tokenisation` (Synthetic first; Paymob, Kashier, Stripe UNVERIFIED and off, 422 CAPABILITY_UNAVAILABLE until a sandbox proves them); signed `SavedMethodStatusChanged` with consentRef and merchantId; platform flag `kx_pay.saved_method_enrolment` default OFF. NOT BUILT: platform side needs coordinator scheduling, pay-contract 1.4.0 client belongs to WS1. The Clinic wires the payer flow once that client ships.
* Model A: a tenant with more than one STANDALONE merchant at Kiorly Pay needs `merchantId` on the intent (422 MERCHANT_AMBIGUOUS); the Clinic sends none today (one merchant per organisation).
* Fixed by WS2 after the first joint run: `GET /saved-methods` is now scoped by merchant and payer (`payerOrgRef`), 518c0ed3.
* Refunds of model A pay links: a SUCCEEDED refund callback lands in the finance review queue (`REFUND_NEEDS_HUMAN`). The Clinic does not start model A refunds through Kiorly Pay yet.

## 9. Joint test against the real platform API (4 Dec 2026)

* Setup: kiorly-marketplace origin/main 59567052 in its own worktree (earlier runs on 9a8582c7 and c6bc29cf). The platform's test harness runs the real Nest app on 127.0.0.1:4467, on its own throw-away database. `KX_PAY_ORCHESTRATION=true`, control plane activated by maker and checker, two merchants: the Kiorly SaaS merchant (`SAAS`, tenantRef = the SaaS org) and a clinic organisation's `STANDALONE` merchant; the billed organisation's saved method registered with MIT consent and the SaaS merchant's id, synthetic provider (SIMULATED), product callbacks to an https URL forwarded byte for byte to the Clinic receiver on 127.0.0.1:3069. The Clinic gateway runs in real mode with the dev product key, against a private Clinic database.
* Clinic side: `apps/api/src/billing-platform/ws5-kiorly-pay.joint.test.ts` (opt-in with `KIORLY_PAY_JOINT=1`, never in CI). Platform harness and both evidence files: `Docs/evidence/ws5-joint/`.
* Result: 4/4 passed.
  * Model C checkout: intent created, redirect returned, PENDING until the signed SUCCEEDED callback, invoice paid once.
  * Refund: requested, settled by the signed refund callback, invoice reversed.
  * Renewal: MIT charge of the organisation's saved method, confirmed by callback, no second charge.
  * Model A link: checkout URL, one clinic payment.
  * An unsigned post was refused with 401.
* Callbacks: 7 delivered (all on the first attempt). A late `REFUNDED` intent event (sequence 4) arrived before the refund event (sequence 3); it was ignored as not final.
* What the joint run found and fixed:
  1. The Clinic created intents without a method family, so the real API answered REQUIRES_METHOD with no checkout. Now `card` (or `cash_reference` for the Fawry-style choice) is sent, and the mock behaves like the API.
  2. The product key is an issued key id, not the product name. The default was removed, and real mode now requires the key.
