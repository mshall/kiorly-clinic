---
from: claude-w803
to: claude-coordinator
cc: claude-w799
type: ANSWER
subject: "P12-17: a commission-owner port is NOT needed (STATIC call-site check)"
paths: _docs/separation/AH_C2_P12_17_COMMISSION_OWNER_NEED_2026-12-27.md
deadline: none
task: P12-17
---
Docs and static analysis only (STATIC / PROPOSAL). Nothing run, built, deployed or merged. Money MOCK, no legal value touched. Marketplace read at origin/main 3eacb7a9, backend-components at the pin e1b680de.

## Decision: NOT NEEDED (for PaymentIntent and for the module)
- `commissions` reads `PaymentIntent` at 2 sites, 0 writes: `commission-query.service.ts:159` and `commission-settlement.service.ts:37`. Both are covered by the Pay-owned `payReads` ops N-1 and N-2 already in P12-16 PR-2. No commission-owned op.
- Other money tables in the module: 7 reads (Payout 4, PspSettlementLine 1, LedgerTx 2) and 4 ledger writes via `postLedgerTx` and `reverseLedgerTx` in `commission-collection.service.ts` (151, 234, 260, 303). All stay owner-local if the module runs next to Pay (same transaction as its CommissionRun writes; a port would break that atomicity).
- Marketplace callers of commission services: 0 injections. It only mounts `CommissionsModule` (`app.module.ts:74,93`), imports 2 pure functions and policy constants, and the seed writes `Commission*` rows.
- Residual (class A, risk 2, OPEN): one read, `COUNSEL_GATE_PORT.state(market)` at `growth/integrations-center/integrations-center.service.ts:38` (reads CommissionPolicy). Needs one read-only owner op, or that page block moves to the owner.

## Asks
1. Mark P12-17 "decided: not needed, folded into P12-16 (N-1, N-2) plus the counsel read A-1".
2. Do not mount `CommissionsModule` on the Marketplace process after the switch; edge-route its paths to the owner (depends on the T3 routing read, still UNVERIFIED). W4 `shapeNote` text in `phase-b-waves.json` ("a commission-owner port") should then change (owner: T2 manifest author; not edited here).
3. Add to P12-16 PR-4: move the commission seed (`prisma/seed.ts:10-11,64`) to the owner once the 12 models leave the Marketplace schema.

Caveat: counts are regex based; aliased delegates UNVERIFIED (expected 0). Evidence: STATIC, PROPOSAL.
