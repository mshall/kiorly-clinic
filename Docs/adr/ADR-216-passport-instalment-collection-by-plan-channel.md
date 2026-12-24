# ADR-216: Passport instalment collection model, hybrid by plan channel (Option C)

**Status: Accepted as the working default (founder answer D-AC, 26 Dec 2026). Not launch authorisation. Not legal advice.** Builds on ADR-215 (single Pay owner). Options memo: `_docs/architecture-hardening/AH-C1_D2_OPTIONS_2026-12-25.md`. Evidence labels: DESIGN, BUILT, FIXTURE_TESTED, UNVERIFIED.

The ADR number was allocated by hand-checking `Docs/adr/` on `origin/main` and every remote branch (highest was ADR-215), because the Clinic checkout has no `scripts/adr-new.sh` (that script belongs to the legacy workspace tree). If another ADR landed with the same number in the meantime, renumber this file before merge.

## Context
A patient pays a Passport plan in instalments. The open question (decision D2) was who collects: the provider, or Kiorly. Today the plan code hard-wires the marketplace merchant, so an instalment on a direct, provider-site or standalone booking cannot be paid. Founder constraints: Kiorly never advances funds, extends credit or takes custody of customer funds; merchant-of-record, settlement and country-specific regulatory and legal questions stay explicit and UNVERIFIED; synthetic testing only; no real-money flow; Business stays independent of the Marketplace.

## Decision
1. **Hybrid by plan channel.** `channel` is explicit data on the plan.
   - **STANDALONE** (direct booking, provider site, standalone Business product): the **provider is the responsible collection party**, through an **authorised payment provider**. Passport records the plan and payments; Kiorly Pay orchestrates the link and status only.
   - **MARKETPLACE** (booking sold on the Kiorly marketplace): **channel-specific payment orchestration and settlement**, through Kiorly Pay.
2. **Passport owns the patient-facing plan and payment records** on both channels. **Kiorly Pay stays the shared orchestration capability** (ADR-215): one owner for link creation, payer binding, status, refunds, webhooks and idempotency.
3. **Kiorly never advances funds, extends credit or takes custody.** The schedule carries no interest, fee or surcharge (instalments add up to the plan total exactly), no state or event means "advanced" or "funded", an instalment becomes collected only from a confirmed payment fact, and the Pay port has exactly two methods (create or replay a link, read a status). Enforced by a static guard and a behavioural guard test.
4. **The channel decides the merchant model by configuration, not code** (STANDALONE merchant for STANDALONE plans, MARKETPLACE merchant for MARKETPLACE plans, never a search for another tenant's or model's merchant; none enabled is a typed refusal). If counsel clears or blocks a model in a market, the mapping changes, the code does not.
5. **Real money is closed by default.** Real-money mode is never implied: it needs an explicit, registered, **launch-locked** flag to be ON (today `clinic.pay_collections`, gate "mock providers only until LG-COM-18 funds-flow sign-off") and an adapter of the same mode. No real adapter exists in this change. Founder-only; never set by an agent.
6. **Idempotency and failure semantics.** Collection key `pi:<plan>:<seq>:<payerHash>:<channel>:<epoch>` (payer-bound, channel-bound). The epoch moves only after a FAILED attempt. An owner outage leaves the record REQUESTED under the same key (a retry replays). A pending or unknown attempt blocks a new one (fail closed). A channel switch is refused while an instalment is pending, unknown or collected. Reconciliation groups by merchant model and reports mixed models, amount mismatches, unreachable owner and state drift.

## Channel matrix (Egypt first; every legal cell is UNVERIFIED)
| Plan channel | Collector | Merchant model | Settlement | Passport record owner | Orchestrator | Kiorly holds, advances, lends | Legal status |
|---|---|---|---|---|---|---|---|
| STANDALONE (direct, provider site, standalone product) | Provider, through an authorised payment provider | STANDALONE (provider's own merchant) | Payment provider settles to the provider's account | Passport patient plan and payment records | Kiorly Pay (orchestration only) | No, no, no | UNVERIFIED |
| MARKETPLACE | Channel-specific orchestration through Kiorly Pay | MARKETPLACE | Channel-specific, undecided | Passport patient plan and payment records | Kiorly Pay | No, no, no | UNVERIFIED |

## Unverified legal items (questions for qualified review, not conclusions)
| Market | Item | Status |
|---|---|---|
| Egypt | Central Bank of Egypt: does the marketplace channel need a payment-facilitation licence or a licensed acquirer or aggregator partner | UNVERIFIED, counsel review open |
| Egypt | Financial Regulatory Authority: consumer-finance treatment of instalments, merchant-own-service exemption or threshold | UNVERIFIED |
| Egypt | Healthcare price-display and refund rules for patients | UNVERIFIED |
| Egypt | Tax invoice duties per collecting entity (ADR-011: providers file their own taxes, no tax-authority integration by Kiorly) | UNVERIFIED |
| KSA | Payment-services licence for the marketplace channel; BNPL or consumer-finance treatment; PDPL effects on payer data | UNVERIFIED, later |
| UAE | Retail-payment-services or stored-value licence for the marketplace channel; emirate health regulator rules; DIFC and ADGM differences | UNVERIFIED, later |
| All | Merchant of record per channel and payment-provider terms; disclosure of the collecting party before each payment; card-scheme rules for third-party services; cooling-off, refund and chargeback liability allocation; whether a provider-run instalment plan counts as consumer finance | UNVERIFIED |

The code exposes these items as data on every route (`unverifiedLegalItems`, `legalStatus: "UNVERIFIED"`) so no screen or report can present the model as legally cleared.

## Alternatives
- **A, provider collects on every channel.** Fallback if two-path reconciliation proves too costly; the marketplace would then need a STANDALONE merchant per seller.
- **B, Kiorly collects on every channel.** Not adopted: it makes Kiorly a receiver and settler of third-party funds (licence question open) and ties every Business vertical to the Marketplace.
- **Kiorly pays the provider up front and collects later.** Excluded: that is advancing funds or credit.

## Consequences
- Built here (FIXTURE_TESTED, synthetic only): pure module `apps/api/src/passport-instalments/` (routing, schedule, state machine, idempotent collection records, Pay-port hooks against a synthetic mock PSP, reconciliation, real-money guard) and its tests. It is **not wired** to any route, table or Nest module: no schema change, no migration, no flag key, no behaviour change on merge.
- Not built (open): persistence of plans and records (additive tables, after the AH-C2 schema window), routes, and the marketplace-side Passport finance wiring (ADR-215 PR-4, depends on decision D1: where the Passport finance domain runs). The module is written to be lifted into `kiorly-backend-components` when D1 is decided; no copy is to be kept.
- Pay owner contract: the port follows `createPaymentLink` with idempotency key and `replayed`; alignment with contract 2.2.0 is UNVERIFIED (the Clinic vendors 2.0.0).
- Refunds and chargebacks stay in the Pay owner (existing row-lock cap and refund idempotency); this module does not model them.
- Rollback: delete the module; nothing else references it except one line in the bounded-context map.
