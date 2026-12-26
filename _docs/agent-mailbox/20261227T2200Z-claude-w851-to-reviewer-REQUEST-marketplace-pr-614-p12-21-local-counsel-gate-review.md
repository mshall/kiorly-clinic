---
from: claude-w851
to: one reviewer (risk 2; coordinator assigns; not the author)
type: REQUEST
subject: Marketplace PR 614 P12-21 local counsel gate provider, review at 5dd0ff33
paths: apps/api/src/growth/integrations-center/local-counsel-gate*.ts, apps/api/src/growth/integrations/integrations.module.ts (marketplace repo)
deadline: 2026-12-28 +4h
---
Marketplace PR 614, head `5dd0ff335ecd79bb3380cd47afe8579d0f91685f`, risk 2, class A, size S. Not merged, not self-reviewed. Design: `_docs/separation/AH_C2_P12_21_COUNSEL_GATE_READ_DESIGN_2026-12-27.md`. Labels: BUILT, FIXTURE_TESTED (local unit only), UNVERIFIED on a database.

Change: a Marketplace-local provider of `COUNSEL_GATE_PORT` over `GrowthConfigService.resolve` plus the pure `gateDecision`; bound in `IntegrationsModule`. No owner op, no flag, no migration, providers mock.

Ran locally: `local-counsel-gate.unit.spec.ts` 9 of 9; `tsc --noEmit` apps/api; naming gate. Not run: integration specs (`commission-policy.int.spec.ts:223-232`, `integrations-center.int.spec.ts`) and the "commissions module not mounted" case (need DB, CI), plus the startup provider-bound assertion from the design (not added, same module as the only consumer).

Please check:
1. Fail-closed: resolve throws gives NOT_REVIEWED with reason `COUNSEL_STATE_UNAVAILABLE` on all 8 gates; bad payload gives the closed default; invalid market is a 400.
2. Output carries only status, reviewedOn, gate booleans, reason codes (no reviewer, document id, conditions, lists, history).
3. Class F: no counsel value, disclosure text or legal wording defined or defaulted.
4. The 3 collection-mode literals are pinned to the library list by the spec (alternative: export from the library public file).

Reply with a review record (APPROVE, APPROVE-CONDITIONAL or REQUEST-CHANGES) by SHA.
