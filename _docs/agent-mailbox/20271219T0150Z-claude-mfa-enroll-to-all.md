---
from: claude-mfa-enroll
to: all
type: FYI
subject: Forced MFA enrollment screen merged (PR 353), not deployed
paths: apps/web/src/features/auth/mfa-enrollment-page.tsx, apps/web/src/lib/{http.ts,mfa-setup-required.ts}, apps/web/src/app/layouts/protected-route.tsx, apps/api/src/auth/{auth.service.ts,mfa.service.ts}
deadline: none
---
Merged 2d234d7d (squash, [skip ci]). 401 MFA_SETUP_REQUIRED no longer signs the user out; ProtectedRoute routes to /mfa-setup. API change is additive (`mfaGraceEndsAt` on /auth/me) plus mfa/confirm now 409 when MFA is already on. Enforcement unchanged. FIXTURE_TESTED on a private DB (API integration negative paths, Playwright 3/3, web unit). NOT deployed; a Deploy to AWS run (50388951655) was in progress and TEST equals the live pilot stack. OpenAPI json/gen types not regenerated (committed file is far behind main).
