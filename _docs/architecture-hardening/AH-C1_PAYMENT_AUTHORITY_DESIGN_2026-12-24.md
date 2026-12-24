# AH-C1 payment authority design: single Pay owner, claim semantics, partial-failure recovery (W107, 24 Dec 2026)

Status: DESIGN, docs only. Founder directive 24 Dec 2026: the marketplace PR #501 `claimSub` / payment-link ownership gap is a **P0 financial-correctness and product-independence issue**. **Payment independence (AH-C1 / AH-C2 "Pay patient routes") is NOT complete and must not be marked complete** until the acceptance criteria in section 11 pass on TEST.
Evidence labels: CODE-READ (read at the cited path and line on `origin/main` of the named repo, or on PR #501 head), UNVERIFIED (no run or no access), DESIGN (proposal, nothing built). No code ran for this document. Nothing was deployed or changed outside this repo's docs.
Repos read (short refs): marketplace `origin/main` 86b8c72b and PR #501 head (`claude/p1-passport-finance`); backend-components (`@kiorly/platform`) 706977c; `kiorly-pay-contract` 3faad36 (package 2.1.0); provider-services 4ed2e57; Clinic 3e6f8969; Pharmacy 2a553b7; Lab 3e3f15c; Radiology 0e9ceb2; Dental 80d222f. Builds on `audits/AH-C1.md` (F1 to F8), `AH-C2_PRODUCT_DB_INDEPENDENCE_AUDIT_2026-12-23.md` (W78), `AH-C2_FRONTEND_AND_PROVIDER_SITES_INDEPENDENCE_2026-12-24.md` (W82), `PROVIDER_SITES_VERTICAL_DEPENDENCY_AUDIT_2026-12-24.md` (W103), `AH-C2-db-independence-plan.md`, `AH-C1_DEFECT24_TEST_VERIFICATION_2026-12-24.md` (W105). Not repeated here.

## 1. Verdict in six lines

1. In `PassportFinanceIssueService.payLink` the payment link is created by the **marketplace's embedded** `PayOrchestratorService`, then `claimSub` is sent to the Pay owner over `SVC.payReads`. With the provider split ON (payment lives where it was created, AH-C1 premise) the owner does not hold that payment, so `claimSub` answers 404 and the caller swallows it. The payer is never associated, **and** the new `getByIds` reads (PR #501) cannot see the payment either.
2. `statusOf(id)` returns `null` for an id the owner does not know (`passport-finance.service.ts` `payable`, PR #501 head line 77 to 78); `payLink` counts `null !== 'CREATED'` as "settled" (`passport-finance-issue.service.ts:97`), so every retry mints a **new link and a new intent** (key `pf-<plan>-<seq>-<settled>-<remaining>`, line 101). A paid instalment can show unpaid and be charged again. CODE-READ; runtime effect UNVERIFIED (needs the two-service topology with orchestration on).
3. `paymentIntentIds` is persisted (line 103) **before** `claimPayer` (line 104). Any transient failure of the claim leaves the id bound, and the next call sees `bound.includes(link.intentId)` (line 102) and skips the claim forever. No recovery exists.
4. The link idempotency key contains no payer. Patient and named payer therefore get the **same** link and intent; the first claim wins and the second gets 409, which is swallowed (line 63). The second payer pays a payment that belongs to someone else's subject: receipts, refund rights and the "mine" filter (`passport-finance.service.ts:65`) go to the wrong person.
5. Merchant choice is hard-wired to `operatingModel === 'MARKETPLACE'` (line 99): a Passport instalment for a standalone or direct-site provider cannot be paid, and the whole path lives in the marketplace runtime.
6. Kiorly Pay has **no** independent runtime, deployable or database today (section 9). It is a module embedded in two processes. Everything below is built on the existing ports and contract; no new repo or infrastructure is proposed.

**PR #501 recommendation:** do not merge or deploy it to the two-service topology as is. It moves the reads to the Pay owner while link creation stays local, which is internally inconsistent (before #501 reads and creation both used the marketplace database). Rebase it behind PR-4 of section 10, or gate the new reads to the single-database topology only.

## 2. Current-state map (CODE-READ)

Single implementation of Pay: `@kiorly/platform` `src/pay/**` in backend-components. Consumers embed `PayModule` (marketplace `app.module.ts:58,92`; provider `app.module.ts:46`).

| # | Flow | Where it runs today | Evidence |
|---|---|---|---|
| M1 | Passport instalment payment link | **Marketplace** embedded orchestrator, then `claimSub` to owner | marketplace PR #501 `passport-finance-issue.service.ts:21,89-106`; `passport-finance.module.ts:12` |
| M2 | Passport plan totals, receipts, refunds, disputes | Marketplace reads owner via `SVC.payReads.getByIds` (PR #501); creation stays local | `passport-finance.service.ts:26,33-36,65` |
| M3 | RA surgical fee | `SVC.payOrder` to owner when bound; local `PayService` when unbound | marketplace `ra-finance.service.ts:20-21,34-38,64,162-190` |
| M4 | Surgical case subject events | Marketplace `onSubjectEvent('SURGICAL_CASE')`; payments created through the product API are owner rows (F6) | `surgical-care.service.ts:23,88,96` |
| M5 | Care hub, continuity, referral, payment signals reads | `SVC.payReads` (merged, #498 and earlier P1) | `care-hub.service.ts:26-29,104`; `continuity.service.ts:25-28,110`; `payment-signals.service.ts:33` |
| P1 | Booking deposits, lab and pharmacy orders, homecare safety | Provider embedded `PayService` (the owner side) | provider `booking.service.ts:20,69`; `lab.service.ts:14,38`; `pharmacy.service.ts:16,40`; `homecare/safety.service.ts:9` |
| P2 | Provider-site deposits and refunds (Clinic, Nursing, Pharmacy) | Provider embedded `PayService`; Radiology uses `MockPaymentReference` | `provider-site-clinic/marketplace-clinic-backend.ts:8`; `provider-site-nursing/...:6,90`; `provider-site-pharmacy/...:3,119` (W103 D05) |
| O1 | Product API (intents, confirm, capture, cancel, refunds, links) | Owner, `@Controller('kiorly-pay/v1')`, `Idempotency-Key` mandatory on every POST | `pay-orchestrator` `pay-product-api.controller.ts:61,95-170` |
| O2 | `createPaymentLink` | Owner service: idempotency lookup, then link create, then update, then intent create | `pay-orchestrator.service.ts:319-332` |
| O3 | Payer opens link | Owner `payLink()` creates or finds the intent, then an unguarded `if (sub && !p.sub) update` | `pay-orchestrator.service.ts:347-351` |
| O4 | `claimSub` | Owner `PayReadsHandle`: guarded `updateMany(sub: null)`; same payer returns `{claimed:false, already:true}`; other payer 409 `PAY_CLAIM_CONFLICT`; unknown 404 `PAY_CLAIM_NOT_FOUND`; bad input 400 | `pay-reads.handle.ts:78-87`; catalogue `owner-port-catalogue.ts:259-264` (business key `pay-claim-sub:<sub>:<booking|->:<intent>`) |
| O5 | PSP webhooks, refunds, chargebacks, reconciliation, payouts | Owner (provider service route rule `pay`); first-claim `WebhookReceipt`, `Refund.idempotencyKey`, row-lock cap | `audits/AH-C1.md` F8, section 3 rows 6, 9, 13; `pay.service.ts:354,507,1082` |
| B1 | Pharmacy, Lab pay links | Local `PayLink` row (unique `orgId+idempotencyKey`) **then** product API call through `PspAdapter`; status only by signed callback | Pharmacy `paylinks.service.ts:47-56`, `psp.adapter.ts:19-24`; Lab `paylinks.service.ts:49-57`, `psp.adapter.ts:25-29` |
| B2 | Radiology, Dental online payments | `payClientOf` from `@kiorly/vertical-framework` (signed product API); STANDALONE merchant; state moves only on signed callback; Marketplace model refused | Radiology `online-payments.ts:13-20`; Dental `online-payments.ts:14-21`, `paylinks.ts:11-15` |
| B3 | Clinic deposit link | Clinic **mints its own token** and composes a hosted URL on `KIORLY_PAY_LINK_BASE_URL`; reports back by idempotent `paymentRef` | `deposit-link.service.ts:47-54,171-175,179-197`; `billing/kiorly-deposits.service.ts:135` |

Contract surface (CODE-READ): `@kiorly/pay-contract` 2.1.0 `src/client/http.ts:67-69` (`createPaymentLink`, `getPaymentLink`, `cancelPaymentLink`), `src/client/types.ts:90-92,101-102` (error code catalogue: 404 `FEATURE_DISABLED|PAYMENT_NOT_FOUND|LINK_NOT_FOUND...`, 409 `IDEMPOTENCY_KEY_REUSED|NOT_AUTHORIZED...`). There is **no payer field** on `CreatePaymentLinkRequest` and `PAY_CLAIM_*` codes are not in the contract at all (they exist only in the platform handle).

## 3. Local-orchestration audit result

Search: every `PayOrchestratorService`, `PayService`, `createPaymentLink`, `claimSub`, `PaymentIntent`/`Refund` table access and direct PSP use in the nine product repos above plus provider-sites (no payment code found at its `origin/main`; not searched in `apps/web`). Limits: no execution; "none found" is for the paths searched.

| ID | Finding | Pri | Product | Why | Fix (section 10) |
|---|---|---|---|---|---|
| A1 | Passport links created by the marketplace's embedded orchestrator, claim sent to the owner | **P0** | Marketplace, Passport | Payment and association live in two places; 404 swallowed; duplicate-charge exposure (section 1 items 1 to 4) | PR-1, PR-3, PR-4 |
| A2 | Link idempotency key has no payer; link locked to the first claimant only by accident | **P0** | Passport | Wrong subject receives receipts and refund rights | PR-1, PR-4 |
| A3 | `statusOf` unknown treated as settled; new link on every retry | **P0** | Passport | Duplicate financial effect | PR-4 |
| A4 | `createPaymentLink` idempotency is read-then-write (`findUnique` at line 324, create at 328, unique write at 329) | P1 | Pay owner | Two concurrent identical requests: both miss `prior`, second hits the unique key after an orphan `PayLinkIssue` row already exists; 500 and an orphan | PR-1 |
| A5 | `payLink()` attaches `sub` with an unguarded `update` after a read (line 350) | P1 | Pay owner | Concurrent payers can overwrite each other's subject; `claimSub` itself is atomic, this path is not | PR-1 |
| A6 | Embedded `PayModule` and `PayService` in marketplace (RA unbound path, surgical subject events, passport link) | P1 | Marketplace | A second Pay instance with its own tables and timers (AH-C1 F7) | PR-3, PR-7, PR-8 |
| A7 | Embedded `PayService` in provider booking, lab, pharmacy, homecare and provider-site adapters | P1 | Provider services | This is the owner side today, but products reach it by import, not by contract; extraction later breaks all of them (W103 D05) | PR-7 (owner port facade, AH-C2 lane) |
| A8 | Clinic mints deposit link tokens locally and composes a Pay-hosted URL | P1 | Clinic | Link lifecycle (expiry, revoke, single use) split between Clinic and Pay; how Pay resolves a Clinic token is UNVERIFIED | Q3, PR-7 |
| A9 | Pharmacy and Lab write a local `PayLink` row before the Pay call; a crash between leaves a row without `providerRef` | P2 | Pharmacy, Lab | Recoverable by replay of the unique key; replay behaviour not read | PR-7 test only |
| A10 | `createPaymentLink` returns 404 `FEATURE_DISABLED` when orchestration is off (line 320) | P2 | Pay owner | Same status as "not found"; callers that map 404 to "owner does not hold it" misclassify | PR-1 (code discriminates), PR-2 |
| A11 | Radiology and Dental use the signed product API with STANDALONE merchants, callbacks only | none | Radiology, Dental | Meets the model; Marketplace merchant refused until FD-R05 | none |
| A12 | `apps/api` of Account, Migration Hub, business-mobile: no payment orchestration found | none | Passport sign-in, Migration Hub, mobile | Mobile calls product APIs | none |

No product writes `PaymentIntent` or `Refund` through its own database except the embedded Pay module itself (marketplace `ownership-registry.json` lists the models for the embedded module only). Direct PSP calls: none found outside the Pay module and the Pay contract's `psp-vendors`.

## 4. Single payment authority: principle and ownership

**One owner, whole lifecycle.** The Kiorly Pay owner owns: intent creation, payment links, **payer association**, status, settlement, refunds, chargebacks, webhook processing, reconciliation and idempotency. A product holds only its **business reference** (plan and instalment, booking, invoice) and the opaque Pay ids, and derives status by reading owner facts or receiving the owner's signed events. No product creates a payment by importing the orchestrator once its runtime is separate from the owner's.

**Rule set (DESIGN):**
- R1 Creation, link, payer and idempotency are **one owner-side atomic operation**. The product never performs a second command to finish the association of something it just created.
- R2 Reads and commands use the existing owner ports (`SVC.payReads`, `SVC.payOrder`) or the signed product API. No new transport, no new repo.
- R3 Unknown or unreachable means **fail closed**: no usable link, no new payment, typed 503 with a retry hint.
- R4 The owner is the only writer of `PaymentIntent.sub`, with a guarded update (compare-and-set on null).
- R5 Marketplace-created payments are owner-created payments. After PR-3 there is no code path where the marketplace creates a payment row by itself when the split is ON.

Operations that exist today and are reused unchanged: `listBySubject`, `getByIds`, `countRefundedByBooking`, `claimSub` (kept for back-compat and for the owner's own flows), `payOrder.createOrderIntent|getIntent|postFeeReceived|reverseFeeLedger`, product API `payment-intents*`, `refunds`, `payment-links*`.

## 5. Versioned Pay contract (additive, `kiorly-pay/v1`, contract 2.2.0, platform minor)

All changes are additive and optional so a 2.1.0 caller keeps working. Breaking nothing: field names and codes below are new.

### 5.1 `POST /kiorly-pay/v1/payment-links` (and port command `payOrder.createPaymentLink`)

Request (additions in bold): `merchantRef`, `subject {type,id}`, `amount`, `method?`, `expiresInSec?`, **`payer?: { sub: string }`**, **`exclusive?: boolean`** (default false).
- `Idempotency-Key` stays mandatory (8 to 120 chars). **Key rule for callers that bind a payer: the key MUST include a stable hash of `payer.sub`**; the owner additionally stores `payerSub` with the link and refuses a replay whose `payer.sub` differs from the stored one (409 `IDEMPOTENCY_KEY_REUSED`, existing code).
- `payer.sub` present: the owner writes `PayLinkIssue.payerSub` and, in the same transaction that creates the intent, `PaymentIntent.sub` (value, never overwritten). The link is **locked** to that payer: opening it as another authenticated subject is refused (403 `NOT_AUTHORIZED`, existing code). An anonymous opener (guest checkout) is allowed only when the issuing product marks the link `payerOpen: true` (future, out of scope).
- `exclusive: true`: the owner refuses (409 `LINK_SUBJECT_BUSY`) when another link or intent for the same `(product, tenantRef, subject.type, subject.id)` is non-final (ACTIVE link, or intent not in a final state), unless the request replays the same idempotency key. This protects against key drift (`remaining` or `settled` changing between retries).

Response (additions in bold): `id`, `url`, `qr`, `expiresAt`, `status`, `amount`, `subject`, `intentId` (**always present on success; never null**), `paymentId`, **`payer: { sub, state: 'BOUND' } | null`**, **`replayed: boolean`**.

Errors (existing codes unchanged; new ones marked):

| HTTP | Code | Meaning | Caller action |
|---|---|---|---|
| 400 | `INVALID_AMOUNT`, `UNSUPPORTED_CURRENCY`, `IDEMPOTENCY_KEY_REQUIRED` | existing | fix request |
| 403 | `NOT_AUTHORIZED` | payer mismatch on open, or product not allowed for the merchant | stop, no retry |
| 404 | `FEATURE_DISABLED` | orchestration off | fail closed, 503 to the user; **not** a missing payment |
| 404 | `LINK_NOT_FOUND`, `PAYMENT_NOT_FOUND` | link or payment unknown **to this owner** | section 6 table |
| 409 | `IDEMPOTENCY_KEY_REUSED` | same key, different body or different payer | bug in caller; stop |
| 409 | **`LINK_PAYER_CONFLICT`** | a link for this key or subject is bound to another payer | return 409 to the user; no link; never overwrite |
| 409 | **`LINK_SUBJECT_BUSY`** | `exclusive` and another open payment exists for the subject | return the existing state, no new link |
| 503 | **`PAY_OWNER_UNAVAILABLE`** (port error, retryable) | owner unreachable or timed out | retry with the **same** key; user sees "try again" |

### 5.2 `claimSub` (existing, semantics made explicit and added to the contract)

`claimSub({ intentId, sub, bookingId? })`: 200 `{claimed:true}` first writer; 200 `{claimed:false, already:true}` same payer replay (this is the idempotent case and is **not** a 409); 409 `PAY_CLAIM_CONFLICT` different payer or booking (never overwritten); 404 `PAY_CLAIM_NOT_FOUND` the owner does not hold the payment; 400 `PAY_CLAIM_BAD_INPUT`. After PR-1 `claimSub` stays for owner flows and for the recovery job; **the marketplace link path no longer calls it** (R1).

### 5.3 Reads, status and recovery helpers (additive)

- `payReads.getByIds` result adds `payerSub` visibility only to the owning product scope (already `sub` today) and a **`known` set**: ids the owner holds. A caller can then tell "unknown id" from "not final" without guessing.
- `payReads.listBySubjectRef({ type, id, product, tenantRef })`: payments and links for one business reference (an instalment `planId:seq`). Bounded (at most 50), facts only. Used by the reconciliation job (section 7.4) and by the double-charge guard.
- Error mapping helper in `@kiorly/pay-contract` `client`: `classifyPayError(status, code) -> 'FAIL_CLOSED' | 'RETRY_SAME_KEY' | 'CONFLICT' | 'STOP'` so no product re-implements status handling (this is the missing piece that produced `status !== 409 && status !== 404`).

## 6. Claim semantics (404 and 409)

| Signal | Today (PR #501) | Required |
|---|---|---|
| 409 `PAY_CLAIM_CONFLICT` | swallowed | Never swallowed. Different payer: the call returns 409 `LINK_PAYER_CONFLICT` to the user and **no link is returned**. Same payer is not a 409 at all (owner returns `already:true`). Log an audit row with both subjects hashed. |
| 404 `PAY_CLAIM_NOT_FOUND` | swallowed, link returned | **Investigate, never ignore.** Under R1 it should be impossible after PR-3 (creation and claim are one owner operation). If it happens: (1) do not return the link; (2) record `CLAIM_ORPHAN` (metric `pay_claim_orphan_total`, alert on any non-zero, owner team paged); (3) `getByIds` on the owner to see whether the intent exists (replication or routing lag: retry the same key up to 3 times with backoff 1 s, 3 s, 9 s); (4) still missing: the payment was created on a non-owner runtime (A1 class defect); the reconciliation job (7.4) reports it with the subject reference and the instalment stays **blocked** (409 `PAYMENT_STATE_UNKNOWN`) until a human or the migration tool resolves it. |
| `FEATURE_DISABLED` 404 | indistinguishable from not found | Distinguished by `code`; fail closed 503. |
| Transport timeout or 5xx | thrown after the id was persisted | Retry the identical operation with the identical key (section 7). Never create a second link by changing the key. |
| Unknown intent in `getByIds` | `statusOf -> null`, counted as settled | Unknown means `UNKNOWN`: **no new link**; 409 `PAYMENT_STATE_UNKNOWN` plus the reconciliation entry. |

## 7. Partial failure: durable claim state machine and recovery

### 7.1 Why not a "claim later" retry job

After a crash between "link exists at the owner" and "payer bound" the marketplace cannot know whether the patient or the named payer was the caller, so a recovery job cannot safely call `claimSub` later (it could bind the wrong subject). The only safe design makes the binding **part of creation** (R1). Recovery then reduces to **idempotent replay**, which needs no new marketplace table.

### 7.2 State machine (logical; states are derived from owner facts, not stored locally)

```
NONE
 | payLink(sub, plan, seq)   [owner call, key K = pf:<plan>:<seq>:<payerHash>:<epoch>, exclusive]
 v
LINK_BOUND            (owner: link + intent + payerSub in one transaction)
 | marketplace writes intentId into installment.paymentIntentIds   [idempotent: add if absent]
 v
RECORDED   --> owner events / reads --> PENDING --> SETTLED | FAILED | EXPIRED | CANCELLED
                                                  SETTLED --> PARTIALLY_REFUNDED | REFUNDED | DISPUTED
```

`epoch` increments only when the previous charge for the instalment reached a **final failed state confirmed by the owner** (`FAILED`, `EXPIRED`, `CANCELLED`, `REFUNDED`), never on `unknown`. This replaces `settled` in today's key.

| Failure point | Effect | Recovery |
|---|---|---|
| Owner call times out or 5xx | unknown whether the link exists | Retry the **same K**. Owner returns the existing link (`replayed: true`) or creates it once (unique key, insert-first, PR-1). |
| Owner 409 `LINK_PAYER_CONFLICT` / `LINK_SUBJECT_BUSY` | another payer or another open payment | 409 to the user with the existing state; no link; no retry. |
| Owner 404 `FEATURE_DISABLED` | orchestration off | 503; no link. |
| Owner 404 not found on an id the marketplace holds | routing, replication or wrong runtime | Section 6; instalment blocked; reconciliation entry. |
| Marketplace crashes or DB write fails after `LINK_BOUND` | link exists at the owner, id not recorded | Next call replays K, receives the same link, records it. A link never recorded is harmless: it expires (TTL 7 days default). |
| Duplicate request from the UI (double click) | two concurrent calls | Same K: one owner transaction wins, the loser reads the winner (PR-1). Marketplace `update` of `paymentIntentIds` uses add-if-absent inside a row-locked transaction. |
| Late or duplicate webhook | owner processes once (`WebhookReceipt`, F8); a late success after a failure is delivered as `SUCCEEDED` with `previousState FAILED` | Marketplace derives status by **pull** (`getByIds`) so a late event only delays display; no marketplace consumer mutates money. A **new** link is blocked while any bound intent is non-final or `UNKNOWN`. A late success on an expired link triggers the owner's existing refund-or-hold decision, not a product action. |
| Owner outage during read | status unknown | Plans page degrades to "payment status unavailable"; no new link; no error that suggests unpaid. |

### 7.3 Concurrency and idempotency protections (owner side, PR-1)

1. `createPaymentLink`: insert the `PayLinkIssue` with the final idempotency key and `payerSub` **first** (unique key), then create the intent keyed `link:<id>`; on `P2002` read and return the winner. Removes the read-then-write window of A4 and the orphan row.
2. `payLink()` (payer opens a link): replace the unguarded update by `updateMany({ id, sub: null }, { sub })`, and compare when `count = 0` (same pattern as `claimSub`).
3. Replay with a different `payer.sub` or body hash returns 409 `IDEMPOTENCY_KEY_REUSED`.
4. `exclusive` subject guard (5.1) is enforced under a transaction-scoped advisory lock on the subject reference.

### 7.4 Reconciliation job (no schema change)

Runs on the **Pay owner** role only (boot-check by role, AH-C1 F7), every 10 minutes, flag `pay.link_reconcile_v1` (default on, report only):
- Owner side: links older than TTL with `payerSub` set but no intent, intents with subject type `PASSPORT_INSTALLMENT` and `sub` null older than 5 minutes (legacy rows), and orphan links never read by the product (`GET /payment-links/:id` shows `ACTIVE` with no `replayed`) older than 1 hour. Output: counts per product, an audit row, metric and alert; **no automatic mutation** except cancelling an orphan link older than twice its TTL.
- Marketplace side (`passport-finance-reconcile`): for each instalment with bound ids, `getByIds`; unknown id, or `sub` different from the plan payer set, produces a `CLAIM_ORPHAN` or `PAYER_MISMATCH` report row and blocks the instalment (409). Uses `listBySubjectRef` to find owner payments for `planId:seq` that the marketplace does not list (missed record), and re-records them add-if-absent.
- Money check (existing AH-C1 test 13): owner ledger sum per plan equals the sum of captured minus refunded facts the marketplace shows; mismatch is a P0 alert.

## 8. Per-product operating model

The Pay control plane already models merchants with `operatingModel` (`MARKETPLACE` or `STANDALONE`) and `status`. The rule for every product: the **merchant is chosen by the product's own tenant and channel, in the owner**, never by looking for a Marketplace merchant.

| Product | Who initiates | Pay endpoint | Merchant rule | With Marketplace down | Gap |
|---|---|---|---|---|---|
| Marketplace (bookings, RA fee, surgical) | Marketplace via `SVC.payOrder` and product API | Pay owner | `MARKETPLACE` merchant of the provider tenant | n/a (it is the Marketplace) | A6, F6 |
| **Passport** (patient plans, instalments) | Today the marketplace process; target: the Passport finance domain calls the owner through the port | Pay owner | Resolve by the **plan's channel**: marketplace-originated plan uses the seller's `MARKETPLACE` merchant; direct or provider-site plan uses the seller's `STANDALONE` merchant; the seller's tenant only, never another tenant; none active: 409 `SELLER_NOT_ENABLED_FOR_PAY` | **Not met today**: the module and its tables are hosted by the marketplace (A1). Met only when the Passport finance domain runs outside the marketplace process (decision D1) | A1 to A3, Q1, Q4 |
| Clinic, Nursing, Physio | Clinic API (deposit links, invoice payments) | Pay owner through product API; Clinic mints its own token today | `STANDALONE` merchant of the clinic org; `MARKETPLACE` only for Kiorly-channel bookings | Works if `KIORLY_PAY_LINK_BASE_URL` and the callback target the owner, not the marketplace host (UNVERIFIED on TEST) | A8, Q3 |
| Pharmacy | Pharmacy API (`PspAdapter`, behind `pharmacy.kiorly_pay`) | Pay owner product API | `STANDALONE` (own merchant) | Works if `KIORLY_PAY_URL` targets the owner | A9 |
| Lab | Lab API (`PspAdapter`, behind `lab.kiorly_pay`) | Pay owner product API | `STANDALONE` | as Pharmacy | A9 |
| Radiology | RIS (`online-payments.ts`, behind `radiology.kiorly_pay`) | Pay owner product API | `STANDALONE`; `MARKETPLACE` refused until FD-R05 | Works if `KIORLY_PAY_URL` targets the owner | none |
| Dental | Dental API (`online-payments.ts`, `paylinks.ts`, behind `dental.kiorly_pay`) | Pay owner product API | `STANDALONE`; `MARKETPLACE` not offered | as Radiology | none |
| **Provider Sites** | Site renderer calls the vertical adapter; deposits and refunds today via provider embedded `PayService` (W103 D05); Radiology mock | Pay owner (provider service) through an owner-port facade | Merchant of the **site's provider org**, `STANDALONE` unless the booking channel is Kiorly marketplace; the direct-site scope (W104) carries no Marketplace credential | Works today for provider-embedded flows (the owner is the provider service); the only Marketplace dependency is the rewards port on deposits (AH-C1 F5) | A7, F5 |
| Business app (web, mobile) | Calls product APIs; finance page reads | Pay owner | n/a | Receipt and `/me/payments` carve-out still points at the marketplace (AH-C1 F2, F3) until PR-5 | F2, F3 |

Tenant and merchant authorization is **not weakened**: the owner still checks product key, `tenantRef`, `merchantRef` ownership and subject scope on every call (`pay-product-api.controller.ts` scope on `req.product`; `linkView` refuses another tenant's link, `pay-orchestrator.service.ts:336`). The change is only that the caller no longer filters merchants to `MARKETPLACE`.

**Funds-flow caution:** whether a Passport instalment on a non-marketplace booking is collected by the provider (STANDALONE, no Kiorly commission) or through Kiorly (MARKETPLACE) changes commission and settlement and sits behind the funds-flow counsel gate. The design makes the model **explicit data** on the plan (`channel`, additive) so the gate decision is a configuration, not code. Decision D2.

## 9. Pay repository, runtime, database and deployment independence

| Boundary | Today | Evidence | Independent? |
|---|---|---|---|
| Repository | Contract and client SDK: own repo `kiorly-pay-contract` 2.1.0 (library, no runtime). Implementation: `src/pay/**`, `src/patient-pay/**`, `src/entry/pay.ts` inside backend-components next to Messaging, flags, identity | repo listing; `package.json` of the contract; W78 section 3 (about 6,260 plus 4,518 lines in `@kiorly/platform`) | **Partly** (contract yes, implementation no) |
| Runtime | No own process. `PayModule` is embedded in the marketplace and provider processes; each runs its own timers (F7) | marketplace `app.module.ts:58,92`; provider `app.module.ts:46`; AH-C1 F7 | **No** |
| Database | Models declared in the PLATFORM database by `data-split.json`; in the two-service topology a payment "lives where it was created" so rows can sit in the marketplace database; one shared `platform` role; no Pay schema or role yet | W78 item 3 and Pay row; AH-C1 premise and F1; AH-C2 plan P2 (schemas and grants for Pay) | **No** |
| Deployment | No Pay deployable, image or release train; ships inside the two service images | W78 Pay row; `libs.lock.json` pin of `@kiorly/platform` | **No** |
| Ownership of the API | Product API `kiorly-pay/v1` served by the provider service (route rule `kiorly-pay`) | AH-C1 section 3 row 4 | **De facto** (provider), not documented as the owner |

Remaining dependency gaps (all CODE-READ unless stated): G1 marketplace embeds a second Pay instance (A1, A6); G2 payment rows possibly in the marketplace DB; G3 no Pay schema or role (AH-C2 P2 not started for Pay); G4 receipt and `/me/payments` carve-out to the marketplace (F2, F3); G5 products import `PayService` instead of calling a port (A7); G6 Pay timers run on both roles (F7); G7 subject events (`SURGICAL_CASE`) delivered only in the marketplace process (F6); G8 the only transport between owner and callers for creation is in-process import or the HTTP product API, without a documented contract version for the owner port (this document supplies it, 5).

**No new repo or infrastructure proposed.** Recommendation for the architecture review (decision D3): keep Pay as the `@kiorly/platform` module and **designate the provider service as the single Pay owner runtime** (it already serves `kiorly-pay`, the PSP webhooks and the money jobs), complete the schema and role isolation in `kiorly_platform` (AH-C2 P2), and extract a separate Pay deployable and database only on the trigger already recorded in the AH-C2 plan (own deployable required, or counsel or region requires it). Marketplace becomes a pure client of the owner. This needs the founder's input only for the counsel-gated part; the rest is routine engineering inside approved architecture.

## 10. PR plan (small, reversible; no schema change; no `apps/api/prisma/**`, no `derive-schema.mjs`)

| PR | Repo | Change | Owner | Depends | Files |
|---|---|---|---|---|---|
| PR-0 | marketplace | Review comment on #501: do not merge to two-service as is; reasons A1 to A3 | coordinator | none | none |
| PR-1 | backend-components | Owner `createPaymentLink` insert-first idempotency, `payer`, `exclusive`, `replayed`; guarded `sub` update in `payLink()`; `LINK_PAYER_CONFLICT`, `LINK_SUBJECT_BUSY`; unit and real-Postgres tests (concurrency, replay, conflicting payer) | Claude (W26 lane successor) | none | `src/pay/orchestration/pay-orchestrator.service.ts`, `pay-product-api.controller.ts`, tests (not in the W26 claim, which excludes `src/pay/orchestration/**`) |
| PR-2 | kiorly-pay-contract | 2.2.0 additive: `payer`, `exclusive`, `replayed`, `PAY_CLAIM_*` and new codes, `classifyPayError`, `api/surface.json` | Claude | PR-1 shape | `src/client/*`, `api/surface.json`, `CHANGELOG.md` |
| PR-3 | backend-components + provider-services | Owner port: extend `payOrder` with `createPaymentLink|getPaymentLink|cancelPaymentLink` (wire business key `pay-link:<product>:<tenant>:<key>`), typed `PAY_OWNER_UNAVAILABLE`, `payReads.listBySubjectRef`, `known` set; provider binds it | **W26 owner** (claims `owner-port-catalogue.ts`, `service-handles.ts`, `provider-owned-handles.module.ts`): REQUEST, not edited here | PR-1, PR-2 | as claimed by W26 |
| PR-4 | marketplace | `PassportFinanceIssueService.payLink` through the owner port when bound (local orchestrator only when unbound/single DB); key `pf:<plan>:<seq>:<payerHash>:<epoch>`; remove `claimPayer` swallow; `statusOf` unknown = `UNKNOWN` fail closed; merchant resolution by plan channel; tests: concurrent, timeout replay, 409 payer conflict, 404 fail closed, unknown id blocks new link. **Rebase #501 onto this.** | DeepSeek (W26 marketplace lane) with a Claude review | PR-3 | `passport-finance-issue.service.ts`, `passport-finance.service.ts`, module, tests |
| PR-5 | provider-services + marketplace | Owner serves receipt PDF and `/me/payments`, `/me/refunds`; delete the marketplace carve-out | DeepSeek | PR-3 | route-map, pay controllers (AH-C1 F2, F3) |
| PR-6 | marketplace `test-two-service` | Remove `pay-owner-lookup`, `READ_FALLBACK`, `READ_MERGE`, `PROVIDER_ROW_OWNED` masks for pay; permanent route regression with the assertions of `audits/AH-C1.md` section 4 plus the new ones of section 11 | DeepSeek | PR-4 | `apps/api/test-two-service/**` |
| PR-7 | provider-services, Clinic | Owner-port facade for the embedded `PayService` callers (booking, lab, pharmacy, homecare, provider-site adapters); Clinic deposit token resolution contract (Q3); Pharmacy and Lab crash-replay test (A9) | DeepSeek (AH-C2 lane), Claude for the Clinic contract doc | PR-3 | outside the AH-C2-claimed schema files |
| PR-8 | marketplace + backend-components | Deliver `SURGICAL_CASE` subject events to the subject owner by outbox (F6); remove the second Pay instance's timers (F7) | DeepSeek | PR-3 | surgical-care, pay jobs role gate |
| PR-9 | Clinic (docs) | ADR: Pay owner designation (D3), reconciliation runbook, alert catalogue | Claude | founder input on D2 | `Docs/adr/**` |
| PR-10 | backend-components + marketplace | Reconciliation job 7.4 (owner side report, marketplace side `passport-finance-reconcile`) and metrics | Claude (owner side), DeepSeek (marketplace side) | PR-1, PR-4 | new files only |

Optional later (after the AH-C2 prisma window, not now): a marketplace table `PassportInstallmentCharge` for audit and per-instalment locking. Not needed for correctness because the owner holds the lock and the replay.

Ordering: PR-0 now; PR-1 and PR-2 in parallel; PR-3; PR-4 and PR-5; PR-6; PR-10; PR-7 to PR-9. Every PR is behind the existing single-DB fallback (unbound handle) so it is a no-op when the split is OFF.

## 11. Acceptance criteria (all must pass before "payment independence" is marked complete)

1. **Single creation authority:** with the split ON, one `PaymentIntent` and one `PayLinkIssue` exist for an instalment link, in the owner's database; marketplace `PaymentIntent`/`Refund`/`LedgerEntry` row counts do not change (AH-C1 assertion 1).
2. **Payer:** after `payLink`, `PaymentIntent.sub` equals the caller; a second payer on the same instalment gets 409 `LINK_PAYER_CONFLICT` and **no URL**; the first payer's subject never changes (concurrent test with 8 parallel callers, 2 subjects).
3. **No swallow:** 404 `PAY_CLAIM_NOT_FOUND` produces a `CLAIM_ORPHAN` metric and a 409 `PAYMENT_STATE_UNKNOWN`, never a link; `grep` of the marketplace `src` finds no `status !== 409 && status !== 404` style catch around a Pay call (fitness rule).
4. **Partial failure:** fault-injected owner timeout after creation, marketplace DB failure after creation, duplicate submit, and delayed webhook each end with exactly one intent and one captured charge for the instalment, and the instalment shows the correct state after one retry.
5. **No duplicate on unknown:** an unknown bound id blocks new link creation; a paid instalment never shows unpaid in a two-service test.
6. **Idempotency at the owner:** 50 concurrent identical creates return one link; different payer with the same key returns 409 `IDEMPOTENCY_KEY_REUSED`.
7. **Marketplace-down matrix:** with the marketplace stopped, Passport, each Business vertical and Provider Sites (direct scope) create, confirm, read and refund a payment on TEST with mock PSP; receipt PDF and `/me/payments` work (closes AH-C1 F2, F3).
8. **Merchant model:** a STANDALONE seller and a MARKETPLACE seller both pass; a seller with no active merchant gets 409 `SELLER_NOT_ENABLED_FOR_PAY`; a merchant of another tenant is never selected.
9. **Reconciliation:** the job reports a seeded orphan (link with no record, intent with null `sub`) within 10 minutes and the money check balances.
10. Required CI checks stay as they are; no gate weakened; evidence labels used; a TEST run id recorded in the tracker (VERIFIED_TEST) before any "complete" claim.

## 12. Rollback

- Contract and owner changes are additive and optional: revert the PR; old callers are unaffected.
- Marketplace PR-4 keeps the unbound path (local orchestrator, single DB) behind the same handle check; flip by unbinding `SVC.payOrder` for passport links (config), or revert.
- No data migration. Orphan links expire by TTL; reconciliation never mutates money.
- A wrong merchant resolution is a configuration rollback (control-plane document), not a deploy.
- If PR-4 is reverted after being live, the PR-0 hold on #501 applies again: reads and creation must move together.

## 13. Decisions and open questions

| ID | Question | Owner | Default if no answer |
|---|---|---|---|
| D1 | Where does the Passport finance domain run once independent of the marketplace process (account service, provider service, or its own)? | coordinator with AH-C2 WS9 owner | Keep in marketplace, mark Passport payment independence NOT MET; PR-4 still removes the correctness defect |
| D2 | Collection model of a Passport instalment on a non-marketplace booking (STANDALONE or Kiorly) | **founder** (funds-flow counsel gate) | STANDALONE merchants stay as they are for direct bookings; marketplace plans stay MARKETPLACE; no change to commission |
| D3 | Designate the provider service as the single Pay owner runtime, schema isolation now (AH-C2 P2), extraction on trigger | architecture review | As recommended in section 9 |
| Q1 | Is `passport-finance` part of the AH-C2 WS9 Passport DB roadmap, and who owns its target runtime? | DeepSeek AH-C2 | see D1 |
| Q2 | Is `KX_PAY_ORCHESTRATION` on in the marketplace process on TEST or any live environment, and does the marketplace have `JOBS_ENABLED`? (decides whether the A1 duplicate path is live today) | DeepSeek | Treat as live; hold #501 |
| Q3 | How does the Pay-hosted `/deposit/<token>` page resolve a Clinic-minted token, and who validates expiry and single use? | DeepSeek (Clinic lane) | Treat as P1 until read |
| Q4 | Does a plan record its origin channel (marketplace or direct)? If not, which additive field, and is it inside the AH-C2 prisma claim? | DeepSeek | Add it through the owner request, not in `apps/api/prisma/**` now; Phase 1 derives the channel from the plan's seller binding |
| Q5 | Which agent owns PR-3 (W26 claim on `owner-port-catalogue.ts`)? | coordinator | W26 owner |

Mailbox: FYI and REQUEST sent to DeepSeek on 24 Dec 2026 (files `*w107*`, REQUEST deadline 4 hours). Tracker rows AH-C1.a to AH-C1.h added; AH-C1 stays IN PROGRESS and **payment independence is not complete**.
