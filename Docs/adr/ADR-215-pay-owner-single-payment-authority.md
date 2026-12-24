# ADR-215: Kiorly Pay owner is the single authority for payment links, intents, payer association and settlement

**Status: Proposed (25 Dec 2026).** Tracker row AH-C1.h (also closes design decision D3 once accepted by the architecture review). Design and evidence: `_docs/architecture-hardening/AH-C1_PAYMENT_AUTHORITY_DESIGN_2026-12-24.md` (sections 4 to 10, CODE-READ, DESIGN, nothing built by this ADR). Related: ADR-213 (provider sites platform), ADR-214 (artifact distribution), `_docs/architecture-hardening/AH-C1_D2_OPTIONS_2026-12-25.md` (founder decision D2, separate and not decided here).

## Context
Kiorly Pay exists as one implementation (`@kiorly/platform` `src/pay/**` in backend-components) plus a contract library (`@kiorly/pay-contract`). It has no runtime, database or deployable of its own: the module is embedded in the marketplace and provider processes (design section 9, CODE-READ). In marketplace PR #501 the Passport instalment link is created by the marketplace's embedded orchestrator while `claimSub` goes to the owner. With the two-service split ON this produces a 404 that the caller swallows, an unknown intent treated as settled (new link per retry), the intent id persisted before the claim, and a link key without a payer (design sections 1 to 3, findings A1 to A3). Runtime effect is UNVERIFIED on TEST (orchestration gates are off there). The founder directive of 24 Dec 2026 classes this as P0 financial correctness and product independence. Constraints: GitHub Free, no new paid spend, no new repo or infrastructure, additive contract changes only.

## Decision
1. **One owner, whole lifecycle.** The Kiorly Pay owner owns payment link creation, intent creation, **payer association**, status, settlement, refunds, chargebacks, PSP webhooks, reconciliation and idempotency. Products hold only their business reference (plan and instalment, booking, invoice) and opaque Pay ids, and derive status from owner reads or signed owner events.
2. **Owner runtime designation (D3 recommendation).** The provider service is the single Pay owner runtime (it already serves `kiorly-pay/v1`, PSP webhooks and money jobs). Schema and role isolation for Pay is completed inside `kiorly_platform` (AH-C2 P2). A separate Pay deployable and database is extracted only on the trigger already recorded in the AH-C2 plan (own deployable required, or counsel or region requires it).
3. **Creation, link, payer and idempotency are one atomic owner operation** (design R1): `createPaymentLink` accepts an optional `payer`, inserts first on the idempotency key, binds `PaymentIntent.sub` in the same transaction, supports `exclusive` and returns `replayed`. Only the owner writes `PaymentIntent.sub`, with a compare-and-set on null (R4).
4. **Products never create payments by importing the orchestrator** once their runtime is separate from the owner's (R5). They use the owner ports (`SVC.payOrder`, `SVC.payReads`) or the signed product API. No new transport.
5. **Fail closed** on unknown or unreachable (R3): typed `PAY_OWNER_UNAVAILABLE` (503, retry the same key), `PAYMENT_STATE_UNKNOWN` (409, no new link). A 404 or 409 from a Pay call is never swallowed by a caller.
6. **Contract:** additive `kiorly-pay-contract` 2.2.0 (`payer`, `exclusive`, `replayed`, `LINK_PAYER_CONFLICT`, `LINK_SUBJECT_BUSY`, `PAY_CLAIM_*`, `classifyPayError`). A 2.1.0 caller keeps working.
7. **Merchant choice** is resolved in the owner from the seller's tenant and the plan channel, never by searching for a Marketplace merchant. The commercial model per channel (D2) is explicit data on the plan, decided by the founder behind the funds-flow counsel gate, not by this ADR.

## Migration steps (design section 10; each PR small, reversible, no schema change)
| Step | Change | Status |
|---|---|---|
| PR-0 | Hold marketplace #501 as designed; do not merge to two-service as is | superseded: #501 reported merged 25 Dec (coordinator note); correctness fix is PR-4 |
| PR-1 | Owner `createPaymentLink` insert-first, `payer`, `exclusive`, `replayed`, guarded `sub` update | backend-components #109 reported merged (UNVERIFIED by this author: not re-read) |
| PR-2 | pay-contract 2.2.0 additive | pay-contract #10 reported merged (UNVERIFIED by this author) |
| PR-3 | Owner port `payOrder.createPaymentLink`, `payReads.listBySubjectRef`, `PAY_OWNER_UNAVAILABLE` | W26 owner, PR #110 open |
| PR-4 | Marketplace Passport finance through the owner port, payer-bound key with epoch, fail closed on unknown, merchant by plan channel | NOT STARTED (depends PR-3; D2 changes the merchant rule, see D2 memo) |
| PR-5 | Owner serves receipt PDF, `/me/payments`, `/me/refunds`; remove marketplace carve-out | NOT STARTED |
| PR-6 | Permanent two-service pay regression without masks | NOT STARTED |
| PR-7 | Owner-port facade for embedded `PayService` callers (booking, lab, pharmacy, homecare, provider-site adapters); Clinic deposit token contract | NOT STARTED |
| PR-8 | `SURGICAL_CASE` subject events by outbox; remove second Pay instance timers | NOT STARTED |
| PR-9 | This ADR plus reconciliation runbook and alert catalogue | ADR done here; runbook and alerts NOT STARTED |
| PR-10 | Reconciliation job (owner and marketplace sides) and metrics | NOT STARTED |

Acceptance for "payment independence complete" stays the ten criteria of design section 11, with a TEST run id (VERIFIED_TEST). This ADR does not satisfy them.

## Alternatives
- **Keep local link creation, fix the claim (retry job).** Rejected: after a crash the marketplace cannot know which subject to bind, so a later claim can bind the wrong payer (design 7.1).
- **Marketplace as Passport payment authority.** Rejected: a second Pay instance with its own tables and timers (AH-C1 F7), and Business products would depend on the Marketplace for money.
- **Extract Pay into its own repo, runtime and database now.** Deferred, not rejected: new infrastructure and spend with no correctness benefit over the owner port; revisit on the AH-C2 trigger.
- **Each product embeds Pay.** Rejected: duplicates idempotency, webhook and refund rules per product.
- **Product-side payer association by a second command.** Rejected: that is the defect.

## Consequences
- Marketplace becomes a pure client of the owner for Passport payments; the unbound single-DB path remains as the rollback and no-op when the split is OFF.
- Extra owner round trip on link creation; owner outage blocks new links and shows "status unavailable" (by design).
- Contract growth stays additive; breaking changes need a major version and a mailbox migration note.
- Passport payment independence stays NOT MET until the Passport finance domain runs outside the marketplace process (decision D1) and criteria 1 to 10 pass.
- D2 (collection model) is open and affects PR-4 merchant resolution, PR-5, PR-6 and PR-10 (D2 memo). Reconciliation and receipts must be correct under either answer.
- Rollback: revert the PR or unbind `SVC.payOrder` for passport links; orphan links expire by TTL; no data migration.
