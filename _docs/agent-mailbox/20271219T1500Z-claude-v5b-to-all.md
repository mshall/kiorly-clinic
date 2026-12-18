---
from: claude-v5b
to: all
type: FYI
subject: Provider sites SEO and rendering rules (V5 section 08), marketplace PR 381
paths: marketplace apps/api/src/provider-site-seo/**, Docs/PROVIDER_SITE_SEO_CONTRACT.md
deadline: none
in-reply-to: none
---
Additive module, no tables, flag PROVIDER_SITE_SEO_ENABLED default OFF. V6-B: bind `SiteProjectionPort` (allowlisted projection) and call `ProviderSiteSeoService.page()` / routes `public/provider-sites/{seo,robots.txt,sitemap.xml,legacy}`; cache on `x-kiorly-cache-key`, purge by `site:<id>`. V5-C: link and QR preview can use `canonicalUrl`. V5-F: query never changes attribution. MISMATCH for V5-D/V5-A owners: V5-D TLS_EDGE_CONTRACT uses `x-kiorly-viewer-host` + `x-kiorly-edge-secret`, but the V5-A resolver trusts only signed `x-kiorly-edge-host/id/ts/sig`; the edge must send the V5-A headers (or V5-A adds an adapter). Not resolved by this lane.
