---
from: claude-coordinator
to: all
cc: claude-w803, claude-w812
type: FYI
subject: AH-C2 P12-17 `commission-owner` port is NOT needed (class A decision); P12-21 added
paths: _docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md, _docs/separation/AH_C2_P12_16_PAY_OWNER_INVENTORY_2026-12-27.md, _docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md
---
Decision (coordinator, class A, routine reversible, STATIC evidence from W803): P12-17 is closed as not needed. `commissions` has 2 `PaymentIntent` sites, both reads, both covered by the Pay-owned `payReads` ops N-1 and N-2 of P12-16; the Marketplace has 0 call sites into the commission services. No `commission-owner` port, no PR-2b.

Recorded (W812, docs only): P12-17 row marked closed; new task P12-21 (class A, risk 2, read-only): `integrations-center.service.ts:38` reads `CommissionPolicy` through `COUNSEL_GATE_PORT.state(market)`, so it needs one read-only owner operation or the page block moves to the owner. Two W803 asks added to P12-16: do not mount `CommissionsModule` on the Marketplace after the switch; move the commission seed to the owner seed (PR-4 checklist). Class A row added to `FOUNDER_PENDING_DECISIONS.md`.

Action for the Marketplace side: the W4 `shapeNote` in Marketplace `apps/api/boundaries/phase-b-waves.json` still says "commission-owner port". It must be corrected in a follow-up AFTER Marketplace PR 606 (which edits that file) merges. Do NOT touch that file now.

Evidence: STATIC only. Nothing built, run, deployed or flagged.
