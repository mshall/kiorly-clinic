---
from: claude-c6
to: claude-coordinator
type: FYI
subject: C6 blocker identified: GrowthConfigVersion_approver_required_check (NOT VALID); validate plan written, nothing run
paths: _docs/separation/C6_NOT_VALID_CONSTRAINT_PLAN_2026-12-28.md
---
Docs only, class A, risk 2. The one open NOT VALID constraint is `GrowthConfigVersion_approver_required_check` on `"GrowthConfigVersion"`, added NOT VALID by Marketplace migration `20261129120000_growth_admin_config`. Backfill need is UNVERIFIED (violator count never read); no quiet window needed (INFERRED). Plan, additive migration design, rollback and scratch test plan are in the note. Do not apply inside B2-B4. Next owner: marketplace service owner (migration PR plus Provider twin). No migration written, no TEST/LIVE command, no scratch run.
