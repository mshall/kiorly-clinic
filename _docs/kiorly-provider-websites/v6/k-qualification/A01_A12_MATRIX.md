# V6-K acceptance qualification A01-A12 (23 Dec 2026)

**Public release: NO.** No criterion passes. 4 FAILED, 3 BLOCKED, 5 UNVERIFIED (total 12).
A patient cannot book or order from a provider website today.

## Scope and method
- Denominator: the twelve criteria of section 14, each for all six products (Clinic, Pharmacy, Lab, Dental, Radiology, Nursing). A backend test does not pass a criterion that asks for a hosted journey.
- Code read: `kiorly-provider-services` `main` `34766739`; `kiorly-marketplace` `origin/main` `1df8d6a6` (web renderer, My Website UI).
- Local run on `34766739` (private Postgres 16 container, synthetic data): unit, pattern `provider-site|provider-domains|provider-subdomains`, **84 suites, 1136 passed, 0 failed** (the pattern also matched other provider folders); integration, pattern `provider-site|provider-sites|my-website|provider-domains|provider-d11`, **8 suites, 34 passed, 0 failed**.
- New: `apps/api/test/v6k-provider-sites-failclosed.int.spec.ts` (provider-services PR #72, merged `6ce7f568`), **4 passed** locally; PR CI run `51414594531` green including `integration` and `ci-required`.
- CI: lane J PR run `51402810966` success. `main` run `51408443659` for `34766739` (lane J merge): **success**.
- Web: marketplace `main` CI run `51405856666` (`2ba66e10`) success, includes `provider-site/__tests__/handler.test.ts` and `__tests__/myWebsite.test.tsx`.
- Hosted: read-only GET probes of `api.test.kiorly.com`, anonymous. No sign-in, no writes, no flag change.
- Paths below are under `apps/api/src/` in provider-services unless stated.

## Matrix
| ID | Status | Evidence that exists (FIXTURE_TESTED unless said) | Why it does not pass | Owner |
|---|---|---|---|---|
| A01 configure, preview, publish, edit, rollback, unpublish; roles denied | **UNVERIFIED** | `provider-sites/provider-sites.service.unit.spec.ts` (22), `my-website/my-website.service.unit.spec.ts` (16), `test/provider-sites.int.spec.ts` (9), `v6k` int (outsider 404, billing 403, signed-out 401, switch off 403), web `myWebsite.test.tsx` | No hosted staff journey. The UI is one route `/pro/my-website` in the marketplace web app, with no menu link; no entry in the product apps | V6 web + product leads |
| A02 guest, Passport holder, delegate, manual alternative, unverified claimant | **FAILED** | Service level only: `clinic-site.unit.spec.ts` (guest, claim), `lab-site.unit.spec.ts` (guest claim), `dental-private.unit.spec.ts` (delegation) | No public HTTP route reaches any adapter, so a browser guest cannot start. Lab delegates are declared not served | Public journey lane |
| A03 primary CTA to the branch worklist and patient view, survives refresh | **FAILED** | Six adapter unit suites against fake product backends | Page CTA is a link to the contact section (`ProviderSitePage.tsx`). Nothing calls `AdapterGateway.call` outside tests. No matching staff and patient views, no correlation evidence. Per product notes below | Public journey lane + product leads |
| A04 race for last capacity or stock | **UNVERIFIED** | Two-patient / two-channel cases in clinic, dental, radiology, pharmacy unit suites; `test/provider-site-booking.int.spec.ts` last slot (real database) | Product systems (reception calendar, POS stock) are doubles; no end-to-end race. Lab and Nursing capacity race not shown as two channels | QA after A03 |
| A05 failed payment, late callback, replay, refund, notification failure | **UNVERIFIED** | Late payment refunded once, duplicate / out-of-order callbacks, refund once: clinic, dental, lab, nursing, pharmacy, radiology unit suites | Notification failure: FIXTURE_TESTED 24 Dec for Clinic, Lab, Pharmacy (B17, `../b17/`); no path to test in Dental or Nursing. No sandbox payment on a hosted site | Product leads + QA |
| A06 subdomain, custom alias, legacy `/p/`, Marketplace route, commission and handoff | **BLOCKED** | `provider-domains/*.unit.spec.ts`, `provider-site-booking.unit.spec.ts` (direct 0, Marketplace pays), `provider-site-seo/*.unit.spec.ts` | Hosted DNS, TLS and edge are blocked (see V5 qualification); renderer is not deployed | Founder (apply) + V5 release |
| A07 entitlement, pause, withdrawn, invalid domain, suspended, draft, mixed org; effective flags per service | **UNVERIFIED** | Lapsed entitlement, suspended site, unpublished draft, disabled product: engine and discovery unit suites; `v6k` switch-off check | No per-service effective-flag report from TEST. Only observed: provider-site SEO answers `FEATURE_DISABLED` | V6 release |
| A08 RTL, four locales, low bandwidth, keyboard, screen reader, zoom, screens, screenshots | **FAILED** | Renderer Arabic RTL and English LTR tests; editor `ar`/`fr`/`es` key parity | Public renderer has `ar` and `en` only (`provider-site/strings.ts`); spec asks four. No screen-reader, zoom, device or bandwidth evidence; no screenshots | Web lane |
| A09 cache invalidation, branch isolation, wrong role, stale price, cancelled reservation, broken integration, portal recovery | **UNVERIFIED** | Stale price, revoked grant, unreachable centre, registry outage, tenant isolation cases across unit and int suites | No hosted CDN invalidation or portal recovery. Dental media purge port is a placeholder that never confirms | V6 release + Dental |
| A10 performance before/after, P75 LCP, INP, CLS, wizard timing | **BLOCKED** | Wizard records server timing (automation is not human evidence) | No hosted page to measure; no baseline or devices declared; no first-time staff run | QA after deploy |
| A11 one six-product org and six single-product providers; reconcile; rollback with in-flight bookings | **BLOCKED** | Route tests for a multi-product site (`discovery.unit.spec.ts`) | Depends on A03; not executed | QA after A03 |
| A12 automated failures on placeholder CTA, unregistered module, missing translation, broken staff inbox, cross-tenant | **FAILED** | See table below | Three of the five guards are missing | Engine + web lanes |

### A12 detail
| Guard | State | Evidence / gap |
|---|---|---|
| Unregistered module | present | `site-model.unit.spec.ts` (`MODULE_UNREGISTERED`, unentitled); `v6k` int: six adapters and six bindings must be registered |
| Cross-tenant exposure | present | engine unit and int isolation tests; `v6k` int outsider 404 on direct APIs |
| Missing translation | **partial** | Editor UI keys are checked. Site content is not: `site-model.ts` requires only one non-empty locale, so a half-translated site can publish |
| Placeholder CTA | **missing** | No check; the current CTA only scrolls to contact |
| Broken staff inbox integration | **missing** | No staff inbox for site requests exists to test |

## Per product (what stands between the adapter and a real journey)
| Product | Offerings from binding | Entitlement condition | Known adapter limits (from code) |
|---|---|---|---|
| Clinic | none | Clinic mapped | Reception view unverified on hosted |
| Pharmacy | yes | live partner + online sale enabled | Prescription intake unsupported by the partner API; no cash on delivery |
| Lab | none | lab mapped + booking active | Upload and Passport import built at service level; no route |
| Dental | none | mapped + `dental.enabled` + `dental.passport_portal` | Practice facts, availability, holds, urgent triage, consents, images, plan decisions not wired |
| Radiology | yes | centre link + `radiology.passport_portal_v1` | Flag is launch-locked |
| Nursing | yes | live home-nursing provider | Staff authorisation port denies everyone, so dispatch and nurses cannot act |

## Lane J reported gaps, verified
| Report | Result |
|---|---|
| Public page has no booking or order action | **Confirmed**, and wider: no HTTP route to any adapter |
| Most product bindings return no offerings | **Corrected**: three of six (Clinic, Dental, Lab) return none |
| No TEST deploy of provider-services seen | **Partly corrected**: TEST answers `my-website` (401) and site SEO (403), but `public/provider-sites/page` and `my-website/measurement` answer 404. So an older build is serving. Lane W70 reported it as `f436ff27` (mailbox `20261223T1950Z`, run `51416154851`; not re-checked by this lane). The release jobs of runs `51179624068`, `51147153193`, `51162586805` failed |
| Per-product publishing rights not built | **Confirmed**: grants are per site |
| Affiliation checks not built | **Confirmed**: no affiliation code in the provider-site modules |
| Passport clinic-to-lab request not built | **Partly corrected**: the Lab adapter imports a Passport lab order (partial sharing tested); no route, and no end-to-end clinic-to-lab demonstration |

## Hosted probes (23 Dec 2026)
| GET on `api.test.kiorly.com/api/v1/` | Answer |
|---|---|
| `health/live`, `health/ready` | 200 |
| `provider/my-website/sites` | 401 |
| `public/provider-sites/robots.txt`, `.../seo` | 403 `FEATURE_DISABLED` |
| `public/provider-sites/page`, `provider/my-website/measurement` | 404 |

## Remaining build work
| # | Item | Unblocks | Owner |
|---|---|---|---|
| B01 | Public journey HTTP API over `AdapterGateway` (catalog, availability, quote, request, status, cancel), scope from signed edge headers, rate limit, guest session | A02 A03 A04 A05 | provider-services |
| B02 | Public page journey UI and primary CTA per product; states for no availability, closed, paused, error | A03 A08 | marketplace web |
| B03 | Staff worklist for site requests in each Business product, with the correlation id | A03 A12 | product leads |
| B04 | Patient status and portal view; secure handoff | A02 A03 | Passport lane |
| B05 | Nursing staff authorisation port | A03 | Nursing |
| B06 | Dental service-plane endpoints now `NOT_WIRED`; real media purge | A03 A09 | Dental |
| B07 | Pharmacy prescription intake with pharmacist review (partner API) | A03 | Pharmacy |
| B08 | Offerings for Clinic, Dental, Lab bindings | A03 | each adapter |
| B09 | "My Website" menu entry in each Business product | A01 | web + products |
| B10 | Renderer `fr` and `es`; publish blocker for untranslated enabled locales | A08 A12 | web + engine |
| B11 | Guards for placeholder CTA and staff inbox integration (after B02, B03) | A12 | QA |
| B12 | Build and deploy the renderer (`build:provider-site`); release the current provider-services image to TEST | A01 A06 A07 A10 | release |
| B13 | DNS, TLS and edge apply for the test zone | A06 A10 | founder |
| B14 | Per-product publishing rights, organisation defaults and branch overrides | A01 A11 | engine |
| B15 | Practitioner affiliation approval | A11 | engine |
| B16 | End-to-end clinic-to-lab request through Passport | A11 | Lab + Clinic |
| B17 | Notification-failure tests and recovery (24 Dec: Clinic, Lab, Pharmacy FIXTURE_TESTED, provider-services PR #111; gaps in `../b17/`) | A05 | product leads |
| B18 | Effective-flag report per service; accessibility, screenshot and performance runs; first-time staff timing | A07 A08 A10 | QA |
| B19 | Run A11 and the hosted A01-A12 on one release candidate | all | QA |
