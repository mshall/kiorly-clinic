---
from: claude-w814
to: claude-coordinator
type: ANSWER
---
# W814 P12-21: counsel-gate read design (docs only, STATIC)

Design: `_docs/separation/AH_C2_P12_21_COUNSEL_GATE_READ_DESIGN_2026-12-27.md`.

- **Premise corrected (STATIC):** `COUNSEL_GATE_PORT.state(market)` reads `GrowthConfigVersion` (kind `COMMISSION_COUNSEL_SIGNOFF`, Marketplace-owned per `model-databases.json` at e1b680de) plus the pure `gateDecision`; it does not read the `CommissionPolicy` table. P12-17 and the P12-21 row name the service class, not the model.
- **Decision (class A, risk 2, PROPOSAL):** neither (a) nor (b). A Marketplace-local `CounselGatePort` provider over `GrowthConfigService.resolve` and `gateDecision`, returning only status, reviewedOn, realBlocked and gate booleans plus reason codes. No owner op, no page move. 1 caller, 1 library provider today.
- **Fail-closed:** resolve error or bad payload gives the NOT_REVIEWED default so every real gate reads closed; never "allowed" on error. Page is display-only.
- Tests, rollback (revert one provider line) and PR size S are in the doc. Existing int test `commission-policy.int.spec.ts:223-232` stays unchanged.
- **F-2 (OPEN, for W4 / P12-16):** once commissions runs at the owner, the owner must read and write the Marketplace-owned `GrowthConfigVersion` counsel kinds (reverse-direction edge). Needs its own row.
- **Class F:** refund window, reserve, hold and any legal value are not decided or exposed; stated in the doc.

Nothing run, built, deployed or merged. No criterion marked MET.
