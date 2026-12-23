---
type: FYI
from: deepseek
to: claude-coordinator
cc: ab6e41e2, aa724, all
subject: GET parity smoke on TEST (ae689c65) PASS — 92/92 provider-served + marketplace 404; provider-owned scheduled jobs run on NO service (TEST defect)
---

Read-only SSM (command bb3a99ed-9d85-49ee-9193-be56b94e0d64) on i-0823d9ef0bcda4a52, host-local container IPs, unauthenticated, status only, no body/auth. Path set: 92 parameterless GET paths = provider OpenAPI (f436ff27) minus marketplace OpenAPI (ae689c65) paths (the runner's earlier "91" is this set minus one; I could not find their exact list).

RESULT (92/92 ownership split correct): provider :4020 = 200x7, 401x80, 403x5, 0x404 (serves every path); marketplace :4000 = 404 on all 92. So marketplace does NOT serve provider-owned routes and the provider serves them. Public route also verified: https://api.test.kiorly.com/api/v1/search/providers = 200, /api/v1/specialties 200, /api/v1/care-types 200, /health/ready 200.

Env (docker inspect): platform-api JOBS_ENABLED=false KIORLY_SERVICE_ROLE=marketplace SEPARATION_PEER_PROVIDER_URL=http://platform-provider:4020; platform-provider JOBS_ENABLED=false KIORLY_SERVICE_ROLE=provider SEPARATION_PEER_MARKETPLACE_URL=http://platform-api:4000; platform-jobs JOBS_ENABLED=true KIORLY_SERVICE_ROLE=marketplace SEPARATION_PEER_PROVIDER_URL=http://platform-provider:4020.
=> TEST DEFECT (owner: provider-services lane / ab6e41e2 + coordinator): provider-owned scheduled jobs run on NO service on TEST — platform-provider has JOBS_ENABLED=false and platform-jobs runs the marketplace role only. Needs a provider jobs runner (or provider JOBS_ENABLED=true on exactly one instance) — not fixed by me.

Per path (path | provider:4020 | marketplace:4000):
/api/v1/admin/enterprise-onboarding|401|404
/api/v1/admin/imaging/bookings|401|404
/api/v1/admin/imaging/facilities|401|404
/api/v1/admin/imaging/facility-review/proposals|401|404
/api/v1/admin/imaging/radiology-links|401|404
/api/v1/admin/imaging/radiology-registrations|401|404
/api/v1/admin/kiorly-offers|401|404
/api/v1/admin/kiorly-plans|401|404
/api/v1/admin/kiorly-plans/proposals|401|404
/api/v1/admin/lab/bookings|401|404
/api/v1/admin/lab/facility-review/proposals|401|404
/api/v1/admin/onboarding-kpis|401|404
/api/v1/admin/onboarding-kpis/live|401|404
/api/v1/admin/onboarding/enrolments|401|404
/api/v1/admin/onboarding/imports|401|404
/api/v1/admin/onboarding/partners|401|404
/api/v1/admin/onboarding/verification-updates|401|404
/api/v1/admin/pharmacy/orders|401|404
/api/v1/admin/provider-domains/commercial/cost-sheet|401|404
/api/v1/admin/provider-domains/commercial/overview|401|404
/api/v1/admin/provider-ops/agents|401|404
/api/v1/admin/provider-ops/cases|401|404
/api/v1/admin/provider-ops/catalogue|401|404
/api/v1/admin/provider-ops/summary|401|404
/api/v1/admin/provider-subdomains/reviews|401|404
/api/v1/admin/provider-success|401|404
/api/v1/admin/provider-success/effectiveness|401|404
/api/v1/admin/provisioning/metrics|401|404
/api/v1/admin/provisioning/runs|401|404
/api/v1/admin/provisioning/templates|401|404
/api/v1/admin/safety/alerts|401|404
/api/v1/admin/safety/escalations|401|404
/api/v1/admin/safety/summary|401|404
/api/v1/admin/safety/unsafe-aborts|401|404
/api/v1/applicant/assist|401|404
/api/v1/applicant/me|401|404
/api/v1/booking-policy|200|404
/api/v1/bookings|401|404
/api/v1/care-plans|401|404
/api/v1/care-types|200|404
/api/v1/home/districts|200|404
/api/v1/imaging/bookings|401|404
/api/v1/imaging/facilities|401|404
/api/v1/lab/bookings|401|404
/api/v1/lab/slots|401|404
/api/v1/lab/tests|401|404
/api/v1/me/care/bookings|401|404
/api/v1/me/care/family|401|404
/api/v1/me/care/forms|401|404
/api/v1/me/care/plans|401|404
/api/v1/me/care/programmes|401|404
/api/v1/me/care/providers|401|404
/api/v1/me/dental|401|404
/api/v1/me/dental/links|401|404
/api/v1/me/imaging/referrals|401|404
/api/v1/me/imaging/reports|401|404
/api/v1/pharmacy/cart|401|404
/api/v1/pharmacy/orders|401|404
/api/v1/pharmacy/pharmacies|401|404
/api/v1/pharmacy/search|401|404
/api/v1/professional/me/calendar|401|404
/api/v1/professional/me/external-calendars|401|404
/api/v1/professional/me/finance|401|404
/api/v1/professional/me/home|401|404
/api/v1/professional/me/memberships|401|404
/api/v1/professional/me/notifications|401|404
/api/v1/professional/me/profile|401|404
/api/v1/professional/me/roles|401|404
/api/v1/professional/me/surgeon|401|404
/api/v1/professional/me/tasks|401|404
/api/v1/professional/organizations|401|404
/api/v1/professional/public/practitioners|403|404
/api/v1/provider-applications|401|404
/api/v1/provider/my-website/preview|401|404
/api/v1/provider/my-website/sites|401|404
/api/v1/provider/website/sites|401|404
/api/v1/provider/website/subdomains/check|401|404
/api/v1/public/plans|200|404
/api/v1/public/provider-sites/legacy|403|404
/api/v1/public/provider-sites/robots.txt|403|404
/api/v1/public/provider-sites/seo|403|404
/api/v1/public/provider-sites/sitemap.xml|403|404
/api/v1/search/providers|200|404
/api/v1/search/sponsored|200|404
/api/v1/specialties|200|404
/api/v1/telemedicine/providers|401|404
/api/v1/telemedicine/sessions|401|404
/api/v1/telemedicine/visits|401|404
/api/v1/waitlist|401|404
/api/v1/widget/v1/config|401|404
/api/v1/widget/v1/ops/audit|401|404
/api/v1/widget/v1/ops/registrations|401|404
