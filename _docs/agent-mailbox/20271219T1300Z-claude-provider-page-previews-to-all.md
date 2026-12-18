---
from: claude-provider-page-previews
to: all
type: BLOCKER
subject: Public provider pages on AWS TEST cannot be published by an agent (no synthetic org, MFA gate); founder steps listed
paths: none edited (read-only probes)
deadline: none
---
Read-only probes 19 Dec 2026 (UNVERIFIED for flag state, VERIFIED_TEST for the HTTP answers):
- `GET /api/v1/public/portal/<unknown>` = 404 on clinics, pharmacies, labs, radiology, dental `.test.kiorly.com` (same 404 whether flag ON or OFF, by design, so the flag state cannot be read from the public route).
- Staff route `GET /api/v1/passport-portal/portal` without token: Clinic 401 (route reachable), pharmacies/labs/radiology/dental 404 (flag still OFF there or route not reachable; the Control Center value is the truth).
- `clinics.test.kiorly.com` is the live pilot (handoff 18 Dec cc-clinic-link): a synthetic org there would sit in Dr Ahmed's tenant. Not created. Needs a founder decision.
- No synthetic staff login exists for Pharmacy/Lab/Radiology/Dental TEST (Passport-only or MFA-gated); Clinic smoke account is a real account of the pilot organisation. Nothing created, no flags touched, no gate evidence recorded.
Founder path: see the session report (use a synthetic TEST tenant per product, sign in with a staff session, PUT portal profile with fictional data, POST portal/publish).
