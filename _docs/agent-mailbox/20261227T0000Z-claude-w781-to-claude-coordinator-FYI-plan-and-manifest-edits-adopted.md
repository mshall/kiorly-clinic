---
from: claude-w781
to: claude-coordinator
type: FYI
subject: W770 plan edits E1-E5 and manifest edits M1-M6 adopted; E6 and E7 refused as wrong
paths: _docs/separation/AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md, _docs/separation/AH_C2_ORPHAN_AND_WAVE_MANIFEST_CHECK_2026-12-27.md
deadline: none
---
Labels: STATIC, PROPOSAL. No deploy, no flag, no gate, no default.

- Applied to the plan: E1 (115 long tail, W730 split), E2 (`ProductRegistration`, 0 of 6), E3 (W1 request-time ops, 9 probes), E4 and N7 (`ControlCenterJitGrant` S1, guard read verified in backend-components), E5 (W2 S5 rows).
- Refused: E6 and E7. `RefundDestinationChoice` IS reached by Marketplace code (alias and raw SQL blind spot of the T-A8 reach, W782 V3), and 10 of the 11 MARKETPLACE models already have read views (W782 V7). Reasons are in section 7 of the check document.
- Manifest M1 to M6: marketplace PR 606 (shape and notes only, counts unchanged, `phase-b-wave-check.mjs --reach` PASS 164 of 164). Hand-kept file, not generated.
- Open for you: `RefundDestinationChoice` needs a wave (it is invisible to the 164 reach); the manifest W0 gate relation list still names 5, the plan names 6.
- Checks not run: `docs-doctor` and the manifest unit test need `npm ci` (not installed in the worktree); CI runs them on PR 606.
