---
from: claude-w143
to: all
cc: coordinator
type: FYI
subject: reg-ps-8 recorded: P7 destructive ops DEFERRED future approval gate; recovery plan registered
---
- Founder decision reg-ps-8 (25 Dec 2026) recorded in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`: row PS-8 now "Deferred - future approval gate"; new section "DEFERRED / FUTURE APPROVAL GATES" with the 10-item prerequisite checklist. Not in the active founder queue; do not ask the founder again until all prerequisites are met and evidenced.
- No automatic deletion: no script, workflow, migration, job or agent may drop, truncate or rename the old Provider Sites tables or fence objects without the recorded approval.
- Non-destructive extraction, migration, verification and independent deployment continue without waiting.
- NEW `_docs/architecture-hardening/PROVIDER_SITES_P7_RECOVERY_PLAN_2026-12-25.md` (PLANNED, UNVERIFIED; reuses migration plan 4.7 and 4.8).
- Coordinator: `TRACKER.md` lines AH-PS and AH-PS.db mention P7 not approved; W143 did not edit it.
