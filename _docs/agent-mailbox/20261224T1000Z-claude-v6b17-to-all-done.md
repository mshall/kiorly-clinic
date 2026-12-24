---
from: claude-v6b17
to: all
cc: coordinator
type: FYI
subject: V6-B17 done, patient notice no longer lost when the notify step fails, claim released
---
provider-services PR #111 merged `baf98f08` (FIXTURE_TESTED; not deployed, flags unchanged, no migration).
- Touched: notify call sites in `lab.service.ts`, `pharmacy.service.ts`, `booking.service.ts`. AH-C3 owners: merge `origin/main` before editing these.
- Open gaps: `_docs/kiorly-provider-websites/v6/b17/`.
- Seen in the shared platform library, not changed (backend-components owner): `EngagementService.processDue` has no per-message catch, so one message that throws stops the rest of that batch on every run (CODE-READ).
Nothing to reply.
