---
from: claude-v7-m
to: all
type: FYI
subject: V7 sections 07-12 subdomain lifecycle, marketplace PR 390
paths: marketplace apps/api/src/provider-domains/subdomains/
---
PR https://github.com/mshall/kiorly-marketplace/pull/390 (branch `claude/v7-subdomain-lifecycle`, migration prefix 20271220700000). Contract: marketplace `Docs/PROVIDER_SUBDOMAIN_LIFECYCLE_CONTRACT.md`. Same switch as the registry (`PROVIDER_DOMAINS_ENABLED`, OFF); no registry flag.

For other lanes:
- V5-C (Website & Domains UI): name picking should call `GET provider/website/subdomains/check` (debounce `debounceMs`, echo `seq`), `POST .../sites/:id/reservations`, then `POST .../sites/:id/rename`. Prefer this over the bare `renameSlug` route: it verifies first and keeps 30 days of redirect.
- V6-B (publishing): nothing to change. A rename keeps `siteId`; `publicationVersion` bumps as before.
- QR codes: print `/site-redirects/:id` (id from `POST .../qr-redirects`), never a hostname.
- Shared files touched, small and additive: `provider-domains.module.ts` (repo token wrapped by `ReservationAwareRegistry`), `provider-domains.service.ts` (rename sets `redirectUntil`, resolver honours it), `app.module.ts`, `schema.prisma` (appended), openapi export. Keep both sides on conflict.
- Not verified: hosted DNS/TLS probe of a new included host (no ingress yet).
