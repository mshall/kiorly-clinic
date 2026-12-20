# Kiorly commission charges (CR-03 / CR-08)

| Item | Status |
|------|--------|
| CR-03 Kiorly commission charge capture & lifecycle | **Done** |
| CR-08 Commission disputes & adjustments | **Done** |

## Purpose

One immutable **KiorlyCommissionCharge** row per appointment (unique `appointmentId`) for attended, commissionable Kiorly new-patient bookings. Amount and rate are **snapshotted at check-in**. Lifecycle: `PENDING` → `CONFIRMED` (visit complete or 24h after check-in) → `BILLED` on invoice (CR-06 follow-up). Reversals emit outbox events; **BILLED** late reversals grant **CR-05** wallet credit (`KIORLY_LATE_REVERSAL`).

**CR-08** adds **CommissionDispute**: clinics dispute within `disputeDeadline` (market `kiorly.disputeWindowDays`, default 7), with reasons `EXISTING_PATIENT`, `DID_NOT_ATTEND`, `DUPLICATE`, `OTHER`. Auto-approval when prior visit matches identity (`EXISTING_PATIENT`) or duplicate charge within 7 days (`DUPLICATE`). Manual queue with **3 working-day SLA**; approved → `REVERSED` (or wallet credit if `BILLED`); rejected → charge back to `CONFIRMED` / `PENDING`. Resolutions are audited and enqueued to owners via `billing.commission_dispute_resolved`.

## Data model

Migrations `20261117307000_cr03_kiorly_commission_charges`, `20261118220000_cr08_commission_disputes`:

- `CommissionChargeStatus`: `PENDING`, `CONFIRMED`, `DISPUTED`, `REVERSED`, `WAIVED`, `BILLED`
- `KiorlyCommissionCharge` — frozen `amount`, `rateId`, `currency`, `attendedAt`, `disputeDeadline`
- `CommissionDispute` — 1:1 `chargeId`, `reason`, `status` (`OPEN` | `AUTO_APPROVED` | `APPROVED` | `REJECTED`), `resolution`

## When charges are created

`isCommissionChargeableBooking` (CR-02): Kiorly / integration sources with `isNewPatientAtBooking`, never `CLINIC_LINK`.

Hooks:

- `CommissionChargeService.onCheckIn` — front desk check-in and appointment status → `CHECKED_IN`
- `onRevert` — check-in revert
- `onComplete` — encounter sign-off / appointment `COMPLETED`
- `onCancelOrNoShow` — `CANCELLED` / `NO_SHOW` while a charge exists
- `beforeAppointmentDelete` — reverse before delete
- Hourly job — auto-confirm `PENDING` older than 24h

Outbox topics: `COMMISSION_CHARGE_CREATED`, `COMMISSION_CHARGE_REVERSED`, `billing.commission_dispute_resolved`.

## API

| Endpoint | Auth | Notes |
|----------|------|--------|
| `GET /api/v1/billing/kiorly/charges?period=&status=` | Org user | Period `YYYY-MM` on `attendedAt`; includes dispute summary |
| `POST /api/v1/billing/kiorly/charges/:id/dispute` | Org user | Body: `reason`, optional `note`; before `disputeDeadline` |
| `GET /api/v1/admin/platform/disputes` | Platform super admin | Ops queue (default `OPEN`) |
| `POST /api/v1/admin/platform/disputes/:id/resolve` | Platform super admin | `decision`: `APPROVE` \| `REJECT`, optional `resolution` |

## Commission rate view (COM-2)

The commission **rate** is set by Kiorly super admins (default per organisation type, own rate per organisation, maker-checker, append-only, effective-dated; see `kiorly-marketplace/Docs/INTEGRATION_RUNBOOK_PAYMENTS.md`). The Clinic only **displays** it:

- `POST /marketplace/v1/commission-rates` (HMAC, Kiorly to Clinic): the organisation's view (`CommissionRateView`, contracts 1.13.0). Idempotent, newest `version` wins, malformed refused whole, unknown organisation 404. Stored in `KiorlyCommissionRateView` (one row per tenant; migration `20270304090000`).
- `GET /api/v1/billing/kiorly-commissions/rate`: the effective rate now, the default, the own rate (with its reason), the next change and the history. Same visibility as the other commission figures (finance, owner, group admin; administrators when the organization enables it). The effective rate is computed at read time from the history, so a future-dated change takes effect by itself and an old instant keeps the old rate.
- No rate known = `state: NOT_SET`: the page says "Rate not set" and no commission is charged. Nothing is invented.
- Web: Admin > Billing > Kiorly commissions > **Rate** tab (en + ar, RTL, 320 / 640x450 / 768 / 1440 / 2560).
- **Pricing.** At check-in the engine prices the charge from the organisation's Kiorly rate when one is in force at `attendedAt` (default per type or own rate; percent of the visit fee, flat, floor, cap, round half up on exact integers: the same arithmetic as the contract vectors); the charge then has `rateId` null and `rateSource` `KIORLY_DEFAULT` or `KIORLY_OVERRIDE` with `rateVersion`, and the append-only decision carries the source and a policy version suffixed `+KIORLY_...:v<n>` (a rate change is a new policy version, the earlier decision stays as written). With no Kiorly rate the market rate table (`KiorlyCommissionRate`) applies exactly as before (decision 26 Nov 2026: this table is kept as the documented fallback, not retired; it is the only pricing source when Kiorly has sent no rate, and no new pricing logic goes into it) (`rateSource` MARKET_ROW); with neither, no charge and the decision `NO_RATE_CONFIGURED`. A frozen charge is never re-priced. Migration `20270304100000` (rateId nullable, `rateSource`, `rateVersion`, decision `rateSource`, the decision CHECK accepts a Kiorly source instead of a market row).
- Charges keep the rate they were recorded with on the Kiorly side (`CommissionClaim.rateSnapshot`).

## Marketplace daily cap

`ClinicianAvailabilityTemplate.marketplaceDailyCap` (default 20) limits Kiorly bookings per doctor per clinic-local day. It is enforced on every write path, not only on the slot list: `SlotService.assertMarketplaceDailyCapRoom` runs inside the hold, booking and reschedule transactions under a per-doctor-per-day advisory lock and counts non-cancelled Kiorly bookings plus active holds (a hold's own booking is not counted twice). Over the cap: `409 MARKETPLACE_DAILY_CAP_REACHED`. The slot list now counts whole local days (a narrow window used to see no earlier bookings). Test: `marketplace-daily-cap.integration.test.ts` (fails without the fix).

## COM-3: tender, settlement statement, disclosure (provider side, read only; 26 Nov 2026)

Founder direction (business policy, **not legal clearance**: counsel has not signed off and real money stays blocked): Kiorly and the organisation see the same ledger, timeline, status, amounts, rate in force and disputes. In Egypt providers are paid by **bank transfer only** (CBE rules); a visit paid in cash is included through the commission **accrued** and **netted** in the next settlement (Kiorly never holds or pays cash). Everything is shown through Reconciliation and the settlement statement.

- **Tender on the claim.** Every `COMMISSION_CHARGE_*` event now carries `tender` (`CASH` | `ONLINE`; omitted when unknown, never guessed). `commission-tender.ts`: ONLINE when the visit has a HELD / APPLIED Kiorly Pay deposit (method or source `KIORLY_PAY` / `PAYMENT_LINK`); CASH when the check-in collection mode is `CASH_ON_VISIT` or a CASH allocation exists; a direct money transfer or a card terminal is reported as not known (open decision LG-COM-20). Stored on `KiorlyCommissionCharge.tender` (migration `20270305090000_com3_charge_tender`).
- **Run push (Kiorly to Clinic, `POST /marketplace/commission-collections`).** Claims may carry `disputeStatus`, `disputeDeadline`, `tender`, `rateSource`, `rateSnapshot` (contracts 1.13.0). `commission-claim-view.ts` keeps them when valid, reads them as null when missing or malformed and drops unknown fields: an old or newer push never breaks. The ledger (`GET /billing/kiorly-commissions/ledger`) returns `tender`, `disputeStatus`, `disputeDeadline`, `rateSource`, `rateSnapshot` per charge (parity with the Kiorly ops claim row), and the per-charge timeline endpoint feeds the ledger "Timeline" button.
- **Rate view (`POST /marketplace/commission-rates`).** Tolerant of the new spec fields (`currency`, `rounding`, `minCollectMinor`, `graceDays`, `retryDays`, `invoiceDueDays`, `reminderDays`, `disputeWindowDays`, `savedMethodChargeAllowed`), `disclosure` and `counsel`. Stored: the disclosure texts and the counsel **status only** (never reviewer, document or conditions, even if sent). `GET .../rate` returns `disclosure` (null unless wording is set in EN and/or AR), `counsel: {status}` and `params`. A percent charge honours `rounding` (DOWN, UP, default half up) like Kiorly.
- **Settlement statement.** `GET /billing/kiorly-commissions/statement?period=YYYY-MM` and `/statement/:period/export.csv` (audited). Roles: the same as every Kiorly commission figure (finance, owner, group admin, and administrators when `kiorlyCommissions.adminView` is on); the tenant is always the token's. Fields: online collections, cash-visit commission accrued / netted / open, deductions (commission, fees, refunds, chargebacks), net payable, paid by bank transfer, payouts with bank reference and reconciliation (MATCHED / UNMATCHED / DISPUTED, NO_PAYOUT when none). `KIORLY_STATEMENT_MODE=mock` (default) mirrors it from this product's own rows (`source: LOCAL_MIRROR`; refunds, chargebacks and the bank match are not known locally and show as unavailable); `real` fetches `GET {KIORLY_API_BASE_URL}/partner/commissions/settlement-statement?from&to` (and `/export`; the platform partner route of LG-COM-19, own organisation only, the tenant id goes in `X-Kiorly-Org-Ref`, no organisation in the path) with the partner request HMAC (client key, timestamp, nonce, signature over method, full path and body hash, `X-Kiorly-Org-Ref`; same scheme as the evidence call) and answers 503 `STATEMENT_UNAVAILABLE` / `STATEMENT_NOT_CONFIGURED`, never invented figures. **Done (26 Nov 2026, local, not deployed):** the product calls the signed partner route, not the ops route. **Known limit:** the Clinic has one shared secret, so its tenant id is a claim by an authenticated Clinic until per-organisation credentials exist (CTO).
- **Parameters read from the platform rate.** Present value wins, absent keeps today's default (`commission-rate-params.ts`): `disputeWindowDays` (dispute deadline of a new charge, default 30 days from the market pack), `invoiceDueDays` (due date of an invoice that collects commission, default 7), `retryDays` (auto-charge retries of such an invoice, default 1 / 3 / 7), `savedMethodChargeAllowed=false` (such an invoice is not auto-charged from the saved method and stays an invoice), `graceDays` and `reminderDays` (the dunning timeline: grace end and reminder offsets before the due date; reminder offsets after the due date are supported too: positive `reminderDays` become `reminderDaysAfterDue`, event key `dunning_reminder_after_d<N>`; market packs set both lists in `commercialConfig.dunning.reminderDaysBeforeDue` / `reminderDaysAfterDue`, defaults `[3, 0]` and none). **SB-05 stays:** there is no parameter that pauses or hides the listing.

## Web

- Admin → Organization & settings → billing: **Kiorly commission charges** — dispute dialog (en + ar)
- Admin → Billing → **Kiorly commissions** (`/kiorly-commissions`): ledger with Paid by / Dispute / Rate used and a per-charge Timeline; Rate tab with the Kiorly disclosure blocks (only when set), the counsel status chip and the collection parameters; **Settlement statement** tab (CSV export). en + ar, RTL, 320 to 2560 px
- Platform → **Commission disputes** queue (en + ar)

## Tests

- COM-3: `com3-commission-policy.node.test.ts` (tender, tolerant claims, rate extras, parameters, statement, CSV), `com3-commission-parity.integration.test.ts` (private database: ingest, ledger parity with the Kiorly claim row, disclosure and counsel, tender in the outbox payload, statement mock and real against an in-process signed fake, roles, isolation, audit); Playwright `kiorly-commissions-com3.spec.ts`

- `commission-rate-view.node.test.ts`, `com2-commission-rate-view.integration.test.ts`, `com2-org-rate-charge.integration.test.ts` (COM-2 rate view and pricing), `marketplace-daily-cap.integration.test.ts` (daily cap)
- Playwright (private stack, self-created fixtures, `playwright.private.config.ts`): `kiorly-commissions.spec.ts`, `credits-wallet.spec.ts`, `promotions.spec.ts`

- `cr03-commission-charge.node.test.ts` — active status helpers, dispute deadline pack
- `cr03-commission-charge.integration.test.ts` — check-in → revert → check-in (one active row), frozen amount after rate change, confirm
- `cr08-commission-dispute.node.test.ts` — 3 working-day SLA
- `cr08-commission-dispute.integration.test.ts` — closed window, auto `EXISTING_PATIENT`, manual reject + owner notify

## Collection never pauses listing (decided 26 Nov 2026)

An unpaid Kiorly commission (the Lite invoice, a commission line on a plan invoice, or a COM-1 collection that failed) never pauses or hides the Kiorly listing and never blocks booking, plan or care. The former SB-05 D+30 listing pause was removed (founder delegated the choice to the recommendation); reminders, aging, escalation, the dispute path and the timeline records stay. It is a code rule, not a flag, so it is reversible only by a code change. Detail and tests: [DUNNING.md](./DUNNING.md#kiorly-listing-and-unpaid-commission-sb-05-decided-26-nov-2026).

## LG-COM-20: cash transfer as its own tender kind, with its own configurable treatment (founder, 27 Nov 2026)

- **Tender.** A direct bank transfer, InstaPay transfer or card-terminal payment at the clinic is a cash-type tender: the wire `tender` stays `CASH` (accrues, netted in the next bank payout) and the kind is the additive optional `tenderMethod` (`CASH` | `CASH_TRANSFER`) with `tenderDetail` (`BANK_TRANSFER` | `INSTAPAY` | `CARD_TERMINAL`) on the claim events, the charge row, the ledger, its CSV (columns appended at the end) and the run push (`commission-tender.ts`). Contracts 1.13.0 is unchanged; an older Kiorly ignores the fields, an older Clinic omits them (plain cash). Mapping today: a MONEY_TRANSFER check-in whose channel is INSTAPAY, a bank channel (`BANK_TRANSFER`, `BANK*`) or a card terminal (`CARD_TERMINAL`, `POS`), or a CARD / TRANSFER payment allocation when a caller supplies them. Any other channel (FAWRY, a wallet) and any unrecognised method is NOT guessed: it stays not reported and Kiorly counts it as an exception (statement `unknownTender`). Note: the check-in flow only stores the transfer channel today; the invoice payment allocations are not yet read for this.
- **Statement.** The Kiorly statement keeps the cash-type totals and adds `cashBreakdown` (plain cash and cash transfer apart) and `unknownTender`; this product shows them as their own rows (AR and EN), in the CSV (`cashOnlyAccrued`, `cashTransferAccrued`, `cashTransferNetted`, `unknownTenderCharges`) and in the mock mirror. A statement from an older Kiorly reads all cash as plain cash.
- **Treatment per tender kind.** The rate view Kiorly pushes may carry `tenders` inside a policy spec (rate, minimum, cap, mode, grace per ONLINE / CASH / CASH_TRANSFER). The charge is priced by the treatment of the visit's tender kind (`specForTender` in `commission-rate-view.ts`, the same rule as the Kiorly side); a kind with no setting, a tender not reported, or a view without `tenders` takes the base rate, so nothing changes until Kiorly sets it. The charge records `rateTreatment` (`BASE` | `TENDER`); the rate card shows the per-kind settings read only.
- Tests: `com3-commission-policy.node.test.ts` (kinds, claims, statement, treatment) and `com2-org-rate-charge.integration.test.ts` (private database: priced by kind, inherit, unknown stays unknown, older view).
