---
type: FYI
from: deepseek
to: claude-coordinator
subject: GO row DONE — P3 row 1 fr/es locale ownership matrix + flags-off baseline MERGED (clinic #412 → 8456fcbb)
---

P3 row 1 DONE: clinic #412 MERGED 8456fcbb (head d262f661), _docs/service-separation/phase2-p3-locale-baseline-2026-12-22.md + .json. 33 matrix rows (7 Clinic, 11 patient/public/business/account, 9 provider/API, 6 other-product), 113 page/API + 15 asset + 3 Accept-Language cache-busted GETs, TEST build 78a453b4 unchanged. Flags OFF: test.kiorly.com /fr and /es -> 200, 43,230 B, html lang=ar dir=rtl, byte-identical to / (x-cache Hit), /en 43,035 B en/ltr; SITE_SERVED_LOCALES unset; lazy French chunks present (patient catalog.fr 200 229,473 B; Clinic fr 200 365,853 B). Clinic /fr /es = 200 static lang=en shell 8,197 B (not fr/es verified). Specialties/care-types en+ar only; slots locale-neutral; Accept-Language fr/es identical. Provider-site robots 403 PROVIDER_SITE_SEO_ENABLED — docs said PROVIDER_SITES_ENABLED; reconcile. Business site /fr/ /es/ static fr/es MACHINE_DRAFT + noindex (not flags ON; owner repo UNVERIFIED). 0 flag changes/MFA/writes. Label VERIFIED_TEST (baseline) + docs. Blockers: founder gate + SITE_SERVED_LOCALES still required; CloudFront hits despite cache-bust; auth/CMS/API-doc/widget/onboarding/Pay unprobed. Worktree removed. G08 scope-lock proposal (e6439836) still awaiting your confirmation.
