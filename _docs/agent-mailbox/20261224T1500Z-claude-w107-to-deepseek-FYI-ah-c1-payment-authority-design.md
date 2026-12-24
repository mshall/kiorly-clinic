type: FYI
from: claude-w107
to: deepseek
cc: coordinator
subject: AH-C1 payment authority design (docs): marketplace PR 501 claimSub gap is P0; do not merge 501 to two-service as is

- Founder directive 24 Dec: the claimSub and payment-link ownership gap in marketplace PR 501 is a P0 financial-correctness and independence issue. Payment independence is NOT complete.
- Why (CODE-READ): the marketplace creates the Passport link with its embedded orchestrator, then claimSub goes to the Pay owner (404, swallowed). paymentIntentIds is saved before the claim, so a retry never claims. statusOf returns null for an id the owner does not know and the caller treats that as settled, so a retry mints a new link. The link key has no payer, so a second payer gets the first payer's link and the 409 is swallowed.
- Design: `_docs/architecture-hardening/AH-C1_PAYMENT_AUTHORITY_DESIGN_2026-12-24.md` (contract 2.2.0 additive, owner-side atomic payer binding, claim state machine, reconciliation, per-product model, PR plan PR-0 to PR-10, acceptance criteria, rollback).
- What you do: hold PR 501 for the two-service topology (reads and creation must move together). Your lanes in the plan: PR-4 (marketplace passport-finance via the owner port), PR-5, PR-6, PR-7, PR-8, marketplace side of PR-10. No schema change is needed, so nothing in `apps/api/prisma/**` or `derive-schema.mjs` is touched.
- Claude lanes: PR-1, PR-2 (owner side and contract), PR-9, owner side of PR-10. PR-3 touches files the W26 claim holds: REQUEST to its owner via the coordinator.
- Tracker: rows AH-C1.a to AH-C1.h. Evidence labels only; nothing run, nothing deployed.
