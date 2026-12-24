# AH-C1 decision D2 options memo: Passport instalment collection model (W110, 25 Dec 2026)

Status: DECISION MEMO for the founder, docs only. Behind the **funds-flow counsel gate**. Evidence labels: CODE-READ (design doc, already read by W107), DESIGN, UNVERIFIED. Nothing here is legal advice; every regulatory statement is **UNVERIFIED and needs qualified review** (regulatory affairs or counsel in each market). No plugin or specialist tool was used or claimed (`SPECIALIST_REVIEW_POLICY.md`: advisory only, UNVERIFIED in Claude Code; section 5 financial rules apply). Companion: ADR-215, `AH-C1_PAYMENT_AUTHORITY_DESIGN_2026-12-24.md` (sections 8, 10, 13).

## 1. The decision
Who is the merchant of record when a patient pays an instalment of a Passport plan for a booking that did **not** originate on the Kiorly marketplace (direct booking, provider site, standalone Business product)? Today (CODE-READ, design section 8): marketplace plans use a `MARKETPLACE` merchant; direct bookings use the provider's `STANDALONE` merchant; the Passport link code hard-wires `MARKETPLACE` (finding A5), so a non-marketplace instalment cannot be paid at all. The default recorded in the design is: STANDALONE stays for direct bookings, MARKETPLACE for marketplace plans, no commission change.

Assumption for all options: **Kiorly never advances money or extends credit.** The patient pays the provider in parts; the provider carries the receivable risk. If Kiorly were to pay the provider up front and collect later, that is consumer credit or BNPL and a different decision with a separate licensing track.

## 2. Options
| | **A. Provider collects (STANDALONE for all non-marketplace plans)** | **B. Kiorly collects (MARKETPLACE merchant for every plan)** | **C. Hybrid by plan channel (recommended)** |
|---|---|---|---|
| Model | Provider's own PSP merchant is the merchant of record; Kiorly bills commission separately (invoice or subscription), not from the flow of funds | Kiorly settles the instalment, then pays the provider out (settlement account, payout schedule) | Marketplace-originated plan: MARKETPLACE. Direct, provider-site, standalone plan: STANDALONE. `channel` is explicit data on the plan |
| Duplicate-charge risk | Low: one merchant per plan, owner idempotency key per instalment; risk only if a plan changes channel mid-way | Low per plan, but one Kiorly merchant concentrates all volume and one key-space | Medium if a plan's channel changes: the key must carry the merchant or the channel, and a channel switch needs a closed instalment (see PR-4) |
| Reconciliation | Per provider PSP statement; Kiorly sees facts through owner reads only; commission reconciled separately (a second ledger) | Single Kiorly ledger and one PSP statement; payout reconciliation to each provider added (owner already has payouts, UNVERIFIED for Passport) | Two paths to reconcile; the reconciliation job (PR-10) must group by merchant model |
| Refunds and chargebacks | Provider's PSP account bears and handles them; Kiorly cannot refund on the provider's behalf unless the provider grants it; dispute evidence flows via owner events | Kiorly is the party the PSP and card scheme see, so Kiorly funds refunds, then recovers from provider payouts (netting), higher exposure | Follows each path; refund authority differs by channel and must be explicit in the owner (existing row-lock cap and `Refund.idempotencyKey` apply to both, CODE-READ) |
| Provider settlement | Provider receives from its own PSP on the PSP's schedule; no Kiorly settlement obligation | Kiorly owes the provider the collected amount net of commission; settlement delay and failed payouts become Kiorly's problem | As A or B per plan |
| Commission | Not taken from funds; needs invoicing and collection (a new receivable) | Netted at settlement (simple) | As A or B per plan |
| Product independence | Best: works with the Marketplace absent for direct plans; no Kiorly settlement account needed | Weakest: every Business vertical needs the Kiorly-held merchant and settlement path | Good: independent for direct plans, Marketplace-held only where the Marketplace sold the booking |

## 3. Legal and regulatory (all UNVERIFIED, needs qualified review)
Egypt first, then KSA and UAE. Questions to put to counsel, not conclusions:
- **Egypt.** Does Option B (Kiorly receiving and settling third-party funds) require a Central Bank of Egypt payment-facilitation or PSP licence or a licensed acquirer/aggregator partner? Does a provider-collected instalment plan (A) or a plan with deferred payments fall under the Financial Regulatory Authority consumer-finance regime, and is there a threshold or an exemption for a merchant selling its own service in instalments? E-invoicing and tax invoice rules per collecting entity: ADR-011 stands (providers file their own taxes; no tax-authority integration by Kiorly). Healthcare price-display and refund rules for patients.
- **KSA.** Whether holding or moving customer funds (B) needs a SAMA payment-services licence; whether instalment plans offered by a healthcare provider are treated as BNPL or consumer finance; data residency and PDPL effects on payer data held by the owner.
- **UAE.** Whether B needs a Central Bank retail-payment-services or stored-value licence; emirate-level health regulator rules on pre-payment and refunds; DIFC and ADGM free-zone differences.
- **All markets.** Card-scheme rules on who may be merchant of record for third-party services; PSP terms on payment facilitation; consumer-protection cooling-off and refund rights; chargeback liability allocation in the provider and patient agreements; whether Option C's mix creates a requirement to disclose the merchant of record to the patient before payment.
Until these answers exist: A and C(STANDALONE side) introduce no new Kiorly-held-funds activity beyond what is already live for direct bookings; B does (UNVERIFIED whether it is permitted on current licences).

## 4. Recommendation
**Option C (hybrid by plan channel), with the STANDALONE side as the default for anything not sold on the marketplace.** Reasons: it matches the shipped behaviour and the design default (no commission change, no new funds-holding activity), it keeps Business products independent of the Marketplace (founder independence directive), and it makes the counsel outcome a **configuration** (`channel` to merchant model mapping in the control plane) instead of code. If counsel clears B for a market, that market flips the mapping with no code change; if counsel blocks B, nothing is lost. Option A alone is the fallback if C's two-path reconciliation proves too costly; Option B alone is not recommended before the Egypt answer on funds-holding.

Founder action: approve C as the **working default** (not launch authorization), and commission counsel review of section 3 per market. This is a regulatory-risk decision under the founder governance policy; it does not authorize enabling any money movement flag.

## 5. What each option changes in PR-4 to PR-10
| PR | A (all STANDALONE) | B (all MARKETPLACE) | C (hybrid, recommended) |
|---|---|---|---|
| PR-4 marketplace Passport via owner | Merchant = seller `STANDALONE`; drop the `MARKETPLACE` hard-wire; marketplace plans need a STANDALONE merchant too (409 `SELLER_NOT_ENABLED_FOR_PAY` if none) | Merchant = Kiorly `MARKETPLACE` merchant for all; direct-site providers need a marketplace merchant (keeps a Marketplace dependency) | Resolve by plan `channel` (Q4: derive from the seller binding in Phase 1, additive field later); key `pf:<plan>:<seq>:<payerHash>:<epoch>` also carries the channel; channel change allowed only after the instalment is final |
| PR-5 receipts, `/me/payments`, `/me/refunds` | Receipt issuer is the provider; owner renders per merchant | Receipt issuer is Kiorly; one template | Issuer follows the merchant on the payment row; template per merchant model |
| PR-6 two-service regression | Add a direct-booking instalment case; remove marketplace-merchant assertion | Add a direct-booking case that needs a marketplace merchant | Both cases plus a channel-switch negative test |
| PR-7 embedded `PayService` callers | No change in merchant logic | Provider-site adapters must obtain a marketplace merchant (conflicts with the direct-site scope, W104) | Provider-site adapters keep STANDALONE; no Marketplace credential |
| PR-8 surgical and timers | No change | No change | No change |
| PR-10 reconciliation | Per-provider statement matching; separate commission receivable check | Single ledger plus payout and netting check | Group by merchant model; both sets of checks; alert if a plan has mixed models without a recorded channel switch |
| Owner contract 2.2.0 (PR-2) | Unchanged | Unchanged | Optional additive `channel` hint (the owner may derive it from the merchant); not required for correctness |
| New work outside PR plan | Commission invoicing | Payout and netting for Passport | Control-plane mapping `channel to merchant model` per market |

## 6. Open items
- Counsel review per market (section 3): needs qualified review, owner founder, no date set by this memo.
- Q4 (does a plan record its channel) remains with DeepSeek AH-C2; C needs the answer before PR-4 merges.
- Whether Passport settlement already exists in the owner's payouts (UNVERIFIED, not read by this author).
- D1 (where the Passport finance domain runs) is independent of D2 and not changed by it.
