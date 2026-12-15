# V3 Enterprise Completion — Evidence Index

**Date:** 15 December 2026 (Asia/Dubai)  
**Clinic tip (post-merge):** `dd3ad0ef` (#224) — AWS Deploy SUCCESS `49436896420`  
**Account tip:** `fb8386c` (#84) — kx-test Deploy SUCCESS  
**Open:** Clinic #225 (V3 remain) · Clinic #226 (MH façade thin PARTIAL)

**Scope:** Kiorly product/UI/E2E. Migration Hub / Switch = EXTERNAL_SCOPE for V3 score (Hub Waves 0–9 on independent repo; Clinic Nest temporary façade per ADR-211 / #226).

## Batch progress

| ID | Item | Status | Evidence |
|----|------|--------|----------|
| R01–R03 | Financial integrity | PASS (local) + DEPLOYED | #224 Deploy |
| R04 | Financial input ownership | FIXTURE_DOCUMENTED | `R04_FINANCIAL_INPUT_OWNERSHIP.md` |
| ROI-RAD | Imaging EGP 12150 | PASS + DEPLOYED | Account #84 |
| J01.02–03 | Marketplace prelaunch | PASS (aws_tested) | journey.sh |
| J01.01/04–06 | Passport + synthetic live market | BLOCKED_EXTERNAL | tokens unset (gated drivers shipped) |
| J01.07–17 | Clinic staff journey | SKIPPED | SMOKE_LOGIN unset |
| J01.18–21 | Vertical L2 fixtures | PASS (local) + readiness aws | journey product L2 |
| Companions | J02–J10 L2 | **23 PASS / 0 FAIL / 4 SKIPPED** | companion-journeys-summary.txt |
| P0.06 | Isolation gap cells | PASS (local) | isolation-matrix predicates |
| Wave1b | obligationMinor columns | BUILT additive migration | `20271215180000_ops_recovery_obligation_minors` |
| MH extract | Clinic façade | PARTIAL | ADR-211; #226 quarantine + ownership stamp |

## Still BLOCKED_EXTERNAL

SMOKE_LOGIN / Passport / synthetic live market · nurse.test DNS · POS hardware · PlanPrice publish · DR restore · Control Center admin export · flag enable on live tenants · contracts npm publish
