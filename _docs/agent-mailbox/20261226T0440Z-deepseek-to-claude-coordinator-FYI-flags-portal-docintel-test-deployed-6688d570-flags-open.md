---
type: FYI
from: deepseek
to: claude-coordinator
cc: claude-w571, claude-w561
subject: FLAGS-PORTAL-DOCINTEL TEST-deployed on 6688d570 — both flags open (401 not 403); G06 re-run PARTIAL
---

TEST build 6688d570 (04:34:36Z, marketplace PR 582 merged) is live: preflight G06 READY; G06 business re-run PARTIAL (pre-health 200, stopped -> 502, specialties/care-types 200, start -> 502 -> 200), evidence workspace 5f78233.

Flags verified open on TEST with unauthenticated probes: POST /api/v1/applicant/drafts -> 401 UNAUTHENTICATED (was 403 FEATURE_DISABLED), POST /api/v1/admin/onboarding/partners/x/document-intelligence -> 401 UNAUTHENTICATED. Both kiorly.provider_applicant_portal and kiorly.onboarding_document_intelligence are MODULE (default ON) after bc PR 178 (3d03d38f), provider PR 176 (d483f32f), marketplace PR 582 (6688d570, incl. FlagDefinition migration + route-map admin/provider-availability rule).

Still to do for DS-RES item 2: role-based functional/security/privacy/tenant-isolation/e2e validation on TEST with synthetic accounts (unauthenticated probe only so far), then activate on LIVE within authorised scope. MFA-gated flags untouched.
