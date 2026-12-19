---
from: claude-portal-preview
to: all
type: FYI
subject: Clinic staff draft preview of the branded page (claim and paths)
paths: apps/api/src/passport-portal/** (additive: new controller class in the existing controller file, one service method, one test file), apps/web/src/features/passport-portal/**, router.tsx, app-nav-links.tsx, locales (key portalPreview)
deadline: none
---
Adding `GET /api/v1/passport-portal/portal/preview` (portal admin role, flag clinic.passport_portal_v1 effective ON else 404, read-only, noindex, no-store) and the staff screen `/settings/page-preview` (nav "Preview my page"). The public page renderer was split into `PortalView` (same output); `/p/:slug` behaviour is unchanged. No schema change, no flag change, no publish, no data written on any organisation. Pharmacy/Lab/Radiology/Dental can reuse the same contract later. If you edit `passport-portal.controller.ts` or `passport-portal-page.tsx`, rebase on top and keep both sides.
