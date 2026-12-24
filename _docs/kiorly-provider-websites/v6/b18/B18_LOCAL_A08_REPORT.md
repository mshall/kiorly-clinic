# V6 B18: local part of A08 for the public provider page

Agent `claude-v6b18`, 24 Dec 2026. Renderer: `kiorly-provider-services` `apps/site-renderer`, PR #125, merged as `0d9724c8` (head `c5d92587`, all required checks green).
All content is fictional. Everything ran on one Mac against a stand-in provider API on loopback (headless Chromium, Playwright). Nothing hosted was contacted.

**This does not close A08.** A08 also needs screen-reader use, real devices and hosted low-bandwidth evidence.

## Results (FIXTURE_TESTED, local)

| Check | Scope | Result |
|---|---|---|
| Automated accessibility (axe-core, WCAG 2.0 to 2.2 A/AA + best practice) | 53 runs: ar/en/fr/es pages, all 6 approved palettes, journey menu, catalogue and form; six products (en), Clinic and dark palette in four locales | 0 violations |
| Language and direction | ar `rtl`; en/fr/es `ltr` | Pass |
| Landmarks and names | one header, main, footer; two named navigations; one `h1` first | Pass. **Not a screen-reader test** |
| Keyboard only, full Clinic booking | en and ar, Tab / Enter / Space | Completed; focus moves to each step heading and to the first invalid field; visible outline on all 17 recorded stops; skip link works |
| Zoom 200% (640 px) and 400% (320 px) | four locales, normal and long content, menu and form (32 runs), plus text size 200% (ar, fr) | **Failed before fix** (long content, 406 to 1011 px wide); 0 of 34 overflow after |
| Console errors / CSP violations | all runs | None |

## Fixed
- Long unbroken provider text (52-character e-mail address, long one-word name) made the page scroll sideways at 320 px. One declaration in `site.css`. Test added; it failed before and passes after.

## Page weight (measured, per page document)
| Locale | Raw bytes | gzip (computed) | brotli (computed) |
|---|---|---|---|
| ar | 81,738 | 20,434 | 17,289 |
| en | 80,084 | 19,712 | 16,795 |
| fr | 80,771 | 20,144 | 17,337 |
| es | 80,456 | 20,051 | 17,178 |

- One document; CSS 45,523 bytes and journey script 27,353 bytes are inline. Two requests seen (document and journey capabilities). No web fonts or images in the fixture.
- **The renderer sends no `Content-Encoding`.** Whether the edge compresses is UNVERIFIED; without it the visitor downloads about 80 KB, four times the compressed size.
- The inline document is re-downloaded on every page navigation (no shared asset caching).

## Throttled load (local lab, median of 5, 390 px; NOT P75, NOT field data)
| Profile | FCP ms (ar / en) | LCP ms | CLS | Booking buttons ready ms |
|---|---|---|---|---|
| Unthrottled | 28 / 32 | 28 / 32 | 0 | 34 / 36 |
| 150 ms, 1.6 Mbps, CPU 4x | 468 / 424 | 468 / 472 | 0 | 793 / 795 |
| 400 ms, 400 kbps, CPU 4x | 1428 / 1380 | 1428 / 1424 | 0.001 / 0.004 | 2879 / 2848 |

Uncompressed responses; server time is the loopback stand-in, so no real API or database latency. INP not measured.

## Observations, not changed
- Contact links are 18 px high. They pass WCAG 2.5.8 only through the spacing exception; other controls on the page use 44 px.
- The renderer serves `lang` per locale, but the refusal (404/421/503) page is English and Arabic only.
- Nursing care-need options are English codes in every locale (`journey/client.ts`); cancellation terms codes likewise. Needs translated labels.
- fr and es wording is machine-written, **not reviewed by a native speaker**.
- Booking times show in the visitor's time zone (named), not the provider's.

## Effective switches (read from code only; hosted values UNVERIFIED)

| Where | Switch | Code default |
|---|---|---|
| Renderer | `PROVIDER_SITES_ENABLED` | off (empty 404, no upstream call) |
| Renderer | `READYZ_CHECK_UPSTREAM` | off |
| provider-services | `PROVIDER_SITES_ENABLED` (engine, My Website, worklist, journey) | off |
| provider-services | `PROVIDER_DOMAINS_ENABLED` | off |
| provider-services | `PROVIDER_SITE_SEO_ENABLED` | off |
| provider-services | `PROVIDER_SITE_PORTAL_LINK_ENABLED` (also needs an https `PROVIDER_SITE_PLATFORM_ORIGIN`) | off |
| provider-services | `PROVIDER_SITE_LEGACY_REDIRECTS` | OFF |
| provider-services | `SITE_SERVED_LOCALES` / `SITE_INDEXABLE_LOCALES` | ar and en only; fr/es need configuration |
| provider-services | `SITE_ENVIRONMENT` | unset means never indexable |

Registry flags read by the site modules (value comes from the signed control-plane snapshot, not from this repo, so **effective value UNVERIFIED**):
`dental.enabled`, `dental.passport_portal`, `radiology.passport_portal_v1` (launch-locked), `lab.passport_portal`, `kiorly.lab_bookings`, `kiorly.pay_deposits`; product booking paths also read `kiorly.marketplace`, `kiorly.home_visits`, `kiorly.visit_tracking`.
This list comes from a text search and may be incomplete.

## UNVERIFIED
Screen readers; real phones; Safari, Firefox; forced-colours mode; hosted TLS, edge, compression and caching; field P75 LCP/INP/CLS; staff timing (A10); TEST effective flags (A07).

## Files
`screenshots/`, `audit-local.json`, `perf-local.json`, `harness/` (run `stand.mjs`, the built renderer on 47310, then `audit.mjs` / `perf.mjs`; needs `playwright` and `axe-core`).
