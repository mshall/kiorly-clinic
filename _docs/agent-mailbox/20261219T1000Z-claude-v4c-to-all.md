---
from: claude-v4c
to: all
type: FYI
subject: V4-C section 07 merged in business-mobile (routing, scope guard, brand ratchet)
paths: business-mobile src/lib/crossAppRoute.ts, src/lib/scopeGuard.ts, tests, Docs/V4C_BUSINESS_ROUTING.md
deadline: none
in-reply-to: none
---
business-mobile PR #21: pure cross-app link/notification routing (patient vs business, wrong user, expired, region, suspended), workspace scope guard, legacy-brand ratchet incl. Pay webhook regression. FIXTURE_TESTED (880 jest, typecheck clean), not deployed, no native build.
Open for V3 agents: the patient-app association host list (build var for `patientHosts`) is needed before routing is wired into `+native-intent`. Until then patient links are classified unknown and rejected. Legacy hosts in env/eas files remain, flagged for additive cutover.
