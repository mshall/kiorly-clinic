# AH-C2.b frontend, mobile and provider-site independence audit (24 Dec 2026)

Read-only audit by W82 (coordinator Claude). Extends `AH-C2_PRODUCT_DB_INDEPENDENCE_AUDIT_2026-12-23.md` (W78, the data and backend half); it does not repeat that document. Founder directive of 24 Dec 2026: **Full Product Independence** (frontend, backend, data, runtime, deployment, CI/CD). Kiorly for Business must run, be changed, be built and be deployed with the Marketplace absent, **including when the Marketplace has never been deployed**.

Docs only: no product code, no deploy, no AWS call. Public repo: no secrets, account ids, IPs or emails.

Evidence labels: **CODE-READ** (read on `origin/main`), **MEASURED** (taken now, read-only), **UNVERIFIED** (not seen). Nothing is VERIFIED ON TEST.

Repos read (origin/main short SHA, 23 Dec 2026): Marketplace `925dac24` (git archive of `apps/web`, `apps/ops`, `apps/mobile`, `apps/api/boundaries`, `platform`, `.github`), provider-services `9e5c373`, workspace `783fa39` (compose, Caddyfile, URL registry), business-mobile `13c8878`, Pharmacy `2a553b7`, Lab `3e3f15c`, Radiology `0e9ceb2`, Dental `80d222f`, ui-components `3f0249f`, Clinic (this repo). MEASURED: three unauthenticated GET requests to the public TEST host (section 3.4).

## 0. Headline

| # | Finding | Label |
|---|---|---|
| 1 | **There is no Kiorly for Business web application.** Every Business web screen (`/pro`, Calendar, Finance, Profile, Surgeon, Organisation, My Website, Website and Domains, provider application) is a route of the single Marketplace SPA `@kiorly/marketplace-web`: one build, one static bucket and CDN, deployed by the Marketplace workflow, calling `/api` on the same origin. | CODE-READ, MEASURED |
| 2 | **Every product UI sends the provider to the Marketplace web host to manage the website** (`VITE_MY_WEBSITE_URL` points at `/pro/my-website` on the TEST apex host in Pharmacy, Lab, Radiology and Dental deploys). Without the Marketplace web build there is no My Website editor, no domain management and no provider application form. | CODE-READ |
| 3 | **The standalone provider-site renderer exists, is independent by design, and is deployed nowhere.** It is `apps/web/src/provider-site` in the Marketplace repo (a `build:provider-site` script, one CommonJS server, `/healthz`). No Dockerfile, no CI step builds it, no compose service, no Caddy host rule, no service id, no edge signer. Header comment: "Not wired into any deployment yet". MEASURED: the page endpoint answers `403 FEATURE_DISABLED` on TEST. Provider public sites are therefore **not operational today, with or without the Marketplace**. | CODE-READ, MEASURED |
| 4 | **Direct-site booking is not independent of the Marketplace.** `BookingService.createIntent` and `confirmLocked` call the Marketplace `availability.assertBookingOpen` handle for every channel, including `CLINIC_LINK` (the direct-site channel). Marketplace down: typed 503 `MARKETPLACE_HANDLE_UNAVAILABLE`. This contradicts `PROVIDER_SITE_BOOKING_CONTRACT.md` ("Direct operation does not depend on Marketplace"). | CODE-READ |
| 5 | **The provider service cannot start without the Marketplace in compose**: `platform-provider` has `depends_on: platform-api (service_healthy)`, shares the `platform.env` secret file with the Marketplace, and on TEST every marketplace handle is switched remote. Its API is reachable only through the Marketplace service ids in Caddy. | CODE-READ |
| 6 | The Business **data** side is cleaner than the runtime side: all provider-site models are placed in the PROVIDER database, the renderer holds no database credential, and I found no Marketplace table read in the site, domain, My Website and entitlement modules. Open: vertical site backends read `IdentityMapping` and write `PatientProfile` in the PLATFORM database directly. | CODE-READ |

**P0 count: 4** (G1 to G4 in section 5). P1: 10. P2: 6.

## 1. Frontend ownership matrix

Target owners: **BUS** Kiorly for Business (management UX), **MKT** Marketplace (consumer discovery, marketplace profiles, patient booking), **PSV** Provider Services (provider domain data and logic, public site decision API), **SHR** shared contract (existing repos only: `kiorly-contracts`, `kiorly-ui-components`, `@kiorly/platform` in backend-components).

Dependency column: **H** hosted by the Marketplace SPA build and edge, **A** calls Marketplace-zone API or handle, **F** reads Marketplace control-plane flags, **-** none found. "Zone" of an API path is taken from the Caddy `@provider_split` regex (provider-services) versus the rest (Marketplace).

### 1.1 Marketplace web app (`apps/web`, package `@kiorly/marketplace-web`)

| # | Module (current location) | What it does | Should be owned by | Runtime dependency on Marketplace | Label | Pri | Agent | Reversible migration step |
|---|---|---|---|---|---|---|---|---|
| W1 | Pro shell and nav: `features/professional/shared.tsx`, `App.tsx` routes `pro/*`, flags `kiorly.professional_workspace`, `kiorly.professional_profiles` | Navigation, loading and role states for all `/pro` pages | BUS (UI), PSV (API) | **H** (route of the Marketplace SPA); **F** (`useFlags` calls Marketplace `/api/v1/flags/effective`, fails open) | CODE-READ | P0 (via G1) | DeepSeek (code), Claude (host) | Section 6 steps S5 then S6: new `apps/business-web` in provider-services beside the old route; old route redirects; removal exit: consumer inventory 0 plus 0 hits on the old route in a synthetic replay |
| W2 | `ProHomePage` | Workspace home, tasks | BUS | H, F; API `professional/me/home` is provider-zone | CODE-READ | P0 (via G1) | DeepSeek | as W1 |
| W3 | `ProCalendarPage`, `SchedulingRules` | Practitioner calendar, external calendars, rules | BUS (UI), PSV (data) | H, F. API `professional/me/calendar*` provider-zone. Provider side registers the schedule through the local-only `surgicalCare` handle (no network) | CODE-READ | P1 | DeepSeek | as W1 |
| W4 | `ProFinancePage` | Earnings and payouts view | BUS (UI), PSV (data), Pay via `@kiorly/platform` | H, F. Pay patient routes carry the AH-C1 gap (W78 item 11) | CODE-READ | P1 | DeepSeek | as W1; Pay owner per AH-C1 |
| W5 | `ProProfilePage` | Practitioner profile editing | BUS (editing UI), PSV (profile data), MKT (public presentation) | H, F | CODE-READ | P1 | DeepSeek | as W1 |
| W6 | `ProSurgeonPage` (`/pro/surgeon`) | Surgeon workspace, schedule | BUS (workspace), MKT only for Surgical Care patient flows (out of the active programme track) | H, F. API `professional/me/surgeon` provider-zone | CODE-READ | P1 | DeepSeek | as W1; patient Surgical Care pages (`surgical-care/*`) stay with MKT |
| W7 | `ProOrganizationPage` (`/pro/organizations/:ref`), `ProLegalPage` (`organizations/legal/:id`) | Organisation management, legal registrations | BUS (UI), PSV (organisation data: `MasterOrganization` is in the PROVIDER database) | H, F | CODE-READ | P1 | DeepSeek | as W1 |
| W8 | `ProAgencyReviewsPage`, `ProviderReviews` | Reviews received (feedback) and travel-agency reviews | MKT (reviews and medical travel) with a BUS read view | **A**: `feedback.receivedFor` and `replyFor` are Marketplace handles (503 when down); agencies belong to Medical Travel (Marketplace) | CODE-READ | P1 (degrade, do not block the workspace) | DeepSeek | Render the section only when the handle answers; keep the rest of the workspace usable (AH-C3 handle list) |
| W9 | `features/my-website/*` (`/pro/my-website`) | **B** My Website editor: sections, per-language editing, publish, links, measurement | BUS (UI), PSV (API `provider/my-website`, engine `provider-sites`) | H (host for the editor), F. API provider-zone. No Marketplace API call in the feature files | CODE-READ | **P0** (G1; every product UI links here) | DeepSeek | S5 |
| W10 | `features/website-domains/*` (`/pro/website`) | **B** Included address, rename, custom domain connect wizard, publication state | BUS (UI), PSV (registry `provider-domains`) | H, F. API `provider/website` provider-zone | CODE-READ | **P0** (G1) | DeepSeek | S5 |
| W11 | `features/provider-application/*` (`/apply`, `/apply/assist`) and `api.ts` | Provider self-service application and assisted onboarding | BUS (UI), PSV (`applicant-portal`, `provider-applications`) | H. API `applicant/*` provider-zone. No Marketplace call | CODE-READ | **P0** (G1; first step of every provider) | DeepSeek | S5 |
| W12 | `src/provider-site/*` (`ProviderSitePage`, `document`, `handler`, `server`, `contract`, `strings`, `site.css`) | **C** Standalone public site renderer, server-only build | PSV (contract owner is provider-services `PROVIDER_SITE_PAGE_CONTRACT.md`) | None at runtime (calls only `PROVIDER_API_ORIGIN`). **Placement**: Marketplace repo, Marketplace CI, Marketplace pinned UI tarball | CODE-READ | **P0** (G2, not deployed) then P1 (placement) | DeepSeek (move), Claude (ingress) | S3: copy-then-remove across the two repos (duplicate guard forbids byte-identical files, so the order is add in provider-services, then delete in Marketplace) |
| W13 | `api/professional.ts`, `api/myWebsite.ts`, `api/websiteDomains.ts`, `provider-application/api.ts` | Business API clients | SHR (generated from the provider OpenAPI) | **A (contract)**: written with the untyped `raw` client; the Marketplace OpenAPI that generates `api/schema.d.ts` contains none of these paths (MEASURED by search: 0 of 5 paths) | CODE-READ | P1 | DeepSeek | S7 |
| W14 | `auth/*` (`oidc.ts`, `AuthProvider`, `RequireAuth`) | Passport sign-in, `client_id=kiorly-web`, `redirect_uri=<origin>/auth/callback`, tokens in `sessionStorage`, roles from `kx_roles` | Passport (issuer), BUS (its own client) | **-** on the IdP (Passport is separate). Shares the client id with the patient web; no cookies, no cross-subdomain session | CODE-READ | P1 | Claude (Passport client config), DeepSeek (app) | S5 registers a separate Business client in Passport (config PR in `kiorly-account`) |
| W15 | `hooks/useFeature.tsx`, `api/hooks.ts` `useFlags` | UI feature gating | SHR (control plane snapshot) | **F/A**: `/api/v1/flags/effective` is served by the Marketplace process. Down: UI fails open and shows features the provider API may refuse | CODE-READ | P1 | DeepSeek | S6 |
| W16 | i18n: `i18n/pro.*.json`, `myWebsite.*.json`, `sd.*.json` (+ manifests) | ar, en, fr, es text | BUS | **H** (bundled in the Marketplace build; the PR #496 example) | CODE-READ | P1 | DeepSeek | moves with S5 |
| W17 | Build and deploy: `package.json build`, `scripts/build-kx-test-web.sh`, `scripts/sync-static-site.sh`, `deploy-kx-test.yml`, `deploy.yml`, `.github/ci/changed-zones.mjs` (`web` zone), e2e `apps/web/e2e` | One static site for patient and Business | BUS (own pipeline) | **H**: a Business change rebuilds, prerenders, audits (`siteAudit`) and deploys the patient web | CODE-READ | P1 (P0 for the host part, G1) | Claude (pipeline), DeepSeek | S5 |
| W18 | Public directory and profile (**A**): `ProfessionalsPage` (`/professionals`), `DoctorProfilePage`, search, `ProviderReviewsPage` | Marketplace provider discovery profiles | MKT (presentation, ranking, eligibility), PSV (profile data) | A by design (Marketplace feature). Data: search and `providers/:id/view` are provider-zone paths, with the Marketplace `availability` handle | CODE-READ | n/a | none | none: stays |
| W19 | `pages/Surgical*`, `medical-travel/*`, `RevenuePartnerPage` | Surgical Care and Medical Travel (flags OFF) | MKT | A by design; out of the active programme track | CODE-READ | n/a | none | none: stays |

### 1.2 Staff console and mobile

| # | Module | Should be owned by | Runtime dependency on Marketplace | Label | Pri | Agent | Step |
|---|---|---|---|---|---|---|---|
| O1 | Marketplace `apps/ops` provider pages: `provider-ops/*` (inbox, case, enterprise, provisioning), onboarding, onboarding KPIs, `ControlCenterProvider360Page`, `ControlCenterProviderRegistryPage` | Control Center and PSV (Kiorly staff, not Business) | H: built and served with the Marketplace ops console; calls provider-zone admin paths | CODE-READ | P1 | Claude (decision), DeepSeek | S10: record owner in the Control Center plan; no move now |
| M1 | Marketplace `apps/mobile` (`com.kiorly.app`, scheme `kiorly-patient`; routes `claim`, `invite`, `l`, `r`, `rate`, `review`, `visit-status`, `telemedicine`, `checkout`) | MKT (patient app) | Patient only. I found no `/pro`, My Website or provider route | CODE-READ | none | none | none |
| M2 | `kiorly-business-mobile` (`com.kiorly.business`, scheme `kiorly`): modules clinic, pharmacy, lab, radiology, dental, pro (calendar), onboarding, field, partner growth/commission, pay; `workspace/*` | BUS | Products: own APIs (`EXPO_PUBLIC_{CLINIC,PHARMACY,LAB}_API`). Passport direct (`EXPO_PUBLIC_PASSPORT_ISSUER`). **One `EXPO_PUBLIC_PLATFORM_API` origin** serves workspace discovery (`/professional/me/roles` and `/professional/organizations`: provider-zone; `/medical-travel/agencies`: **Marketplace**) and the practitioner calendar. `EXPO_PUBLIC_KIORLY_API` (onboarding) calls `/me/provider-applications/{id}/activation-gates`: **no controller with that path exists in provider-services or the Marketplace source I read** | CODE-READ | P1 | Claude (config), DeepSeek (path audit) | S8 |
| M3 | Deep links: `src/lib/crossAppRoute.ts`, `deepLink`, `EXPO_PUBLIC_LINK_HOSTS`; patient `app.config.ts` associated domains | BUS (own association) | Designed so each app opens only its own links; patient links hand off to the patient app or the web. No Business link depends on a Marketplace route | CODE-READ | P2 | none | none |

### 1.3 Healthcare verticals

| Vertical | Business UI | Site adapter (provider-services) | Management entry | Marketplace dependency found | Pri |
|---|---|---|---|---|---|
| Clinic (+ Nurse edition) | `apps/web` (this repo) | `provider-site-clinic` (uses `BookingService`, `CatalogService`, `PayService`, `IdentityMapping`) | `app-nav-links.tsx` shows My Website only if `VITE_MY_WEBSITE_URL` is set; **no Clinic workflow sets it**, so Clinic has no entry today | `availability.assertBookingOpen` on the booking path (G3) | P0 (G3), P2 (entry) |
| Pharmacy | `apps/web` | `provider-site-pharmacy` | nav link to Marketplace host `/pro/my-website` | none in the adapter | P0 (G1 via link) |
| Laboratory | `apps/web` | `provider-site-lab` | same link | none | P0 (G1 via link) |
| Radiology | `apps/web` (static `ris-ui.js`) | `provider-site-radiology` | build arg `MY_WEBSITE_URL` to the same host | none | P0 (G1 via link) |
| Dental | `apps/dental-web` (static) | `provider-site-dental` | same | none | P0 (G1 via link) |
| Nursing | inside Clinic (Nurse edition) | `provider-site-nursing` | none | V21 separation is queued | P2 |
| Physiotherapy | inside Clinic (`pack_physio`) | **none** (no adapter directory) | none | n/a | P2 (decide whether a Physio site product is wanted) |

### 1.4 The PR #496 / `bdef998e` worked example

The commit changed 19 files, **all under `apps/web/src`** (plus manifests): My Website editor translation awareness, the My Website menu entry in `features/professional/shared.tsx`, fr and es renderer strings in `provider-site/strings.ts`, five i18n bundles. It touched no provider API, no provider-services file and no Business repo. What it shows:

1. Business UX and the standalone renderer are **changed through the Marketplace repo, reviewed under the Marketplace CODEOWNERS (`* @mshall`) and built and deployed by the Marketplace pipeline** (a change under `apps/web` falls in the `web` zone of `changed-zones.mjs`, which also triggers `siteAudit`).
2. The renderer got new languages in a repo that does not own its content contract (the contract lives in provider-services). The two can drift; only a runtime check (`parseAnswer`) guards it.
3. The new menu entry was added to the **patient web's** professional navigation, since there is no other Business web shell.
4. Its own commit message says the fr and es serving "stays an upstream switch": the renderer change could not take effect without the (undeployed) renderer.

## 2. Provider websites: four layers

| Layer | Meaning | Today: UI | Today: API and data | Owner it should have | Independent of the Marketplace? |
|---|---|---|---|---|---|
| **A** Marketplace discovery profiles | Public provider pages and search inside the Marketplace app, ranking, eligibility, marketplace channel | Marketplace web (W18) | Provider-zone read paths (`search`, `providers/:id/view`) over provider data, plus the Marketplace `availability` handle; eligibility is one column on `ProviderSite` (`marketplace`) that never touches routing | MKT (presentation, decision), PSV (data) | Not required to be: this is the Marketplace |
| **B** Business My Website management | Editing, publishing, domains, links, measurement | `/pro/my-website`, `/pro/website` inside the Marketplace SPA (W9, W10) | provider-services `provider-sites/my-website`, `provider-domains`, `provider-entitlements`; models in the PROVIDER database | BUS (UI), PSV (API, data) | **API yes, UI no** (G1) |
| **C** Standalone public site rendering | A visitor on a custom domain or Kiorly subdomain gets the site | `provider-site` renderer in the Marketplace repo (W12) | provider-services `public/provider-sites/page` plus SEO and sitemap endpoints; host-to-site decision in `provider-domains` | PSV (decision and contract), BUS (visual layer) | **Design yes, deployment none** (G2) |
| **D** Shared booking and engines | Site engine, vertical adapters, booking attribution, widget, Pay, identity | provider-services `provider-sites`, six `provider-site-*` adapters, `provider-site-booking`, `apps/widget`; `@kiorly/platform` in-process (Pay, relationships, commissions) | Booking via `BookingService` | PSV; Pay and identity per AH-C1 | **No** for booking (G3) |

Separation that already exists and should be kept: `ProviderSite` keeps domain state, publication, entitlement and Marketplace eligibility as independent columns that never edit each other (registry contract section 1); channel and commission come only from how the request entered (booking contract), and a paused Marketplace listing blocks only the `MARKETPLACE` entry.

### 2.1 The existing standalone renderer (reuse, do not rebuild)

`apps/web/src/provider-site` (Marketplace repo). Verified behaviour (CODE-READ, unit tests `provider-site/__tests__`):

- One pure handler `handleProviderSite`, one server entry (`server.ts`, port from `PORT`, default 4310, `/healthz`), `PROVIDER_SITES_ENABLED` and `PROVIDER_API_ORIGIN` from environment.
- It holds **no signing key and never reads `Host` or `X-Forwarded-Host`**. It forwards only the four signed `x-kiorly-edge-*` headers to provider-services, which verifies them and chooses the tenant. Missing headers: 421. Switch off or no origin: 404. Upstream error or unexpected shape: 503 and an uncached empty page. `PRIVATE` answers are never served.
- Output is one self-contained HTML document with a content-security policy per page, JSON-LD, canonical and hreflang from the upstream SEO decision, and palette tokens validated as hex.
- Build: `vite build --config vite.provider-site.config.ts` produces `dist-provider-site/server.cjs` (server-side only, all dependencies bundled). It imports `@kiorly/ui-components` tokens and styles (vendored tarball).

Where it falls short of "independent": placement, build, image, deployment and ingress (section 3). **Recommendation: move it to provider-services as `apps/site-renderer`** (that repo already contains a front-end app, `apps/widget`, so this needs no new repo and matches the contract owner), and add a Dockerfile target `site`.

## 3. Verification of the provider-site path

Question: do provider sites (custom domains and Kiorly subdomains) stay up when the Marketplace is absent or has never been deployed?

| # | Dimension | Finding | Label | Verdict |
|---|---|---|---|---|
| 3.1 | **Build** | `build:provider-site` is defined only in `apps/web/package.json`. No workflow, script or doc runs it (git grep over `.github`, `scripts`, `Docs`: 0 uses). It builds inside the Marketplace monorepo package with the Marketplace lockfile and vendor tarballs | CODE-READ | Coupled to the Marketplace repo; **never built in CI** |
| 3.2 | **Deployment** | No Dockerfile or image. Not in the workspace compose (`docker-compose.yml`, `test`, `pilot`, `prod` overrides), not in the tofu deploy module, not in the URL registry (no service id for provider sites, for the provider API or for a Business web app; `kiorly.business` is the static marketing site). `PROVIDER_SITES_ENABLED` defaults off | CODE-READ | **Not deployed** |
| 3.3 | **Ingress and API routing** | The ingress contract is implemented only on the verifying side (`provider-domains` resolver, 120 s skew, secret list `PROVIDER_SITE_INGRESS_SECRETS`, conformance spec). **No signer exists**: Caddy routes only by the CDN-set `X-Kx-Service` header to known service ids and answers 404 otherwise; there is no host-based rule and no wildcard or custom-domain handling. The SEO contract states the hosted DNS, TLS and browser paths are BLOCKED until the V5-D test zone and edge exist. The provider API itself is reachable only for service ids `kiorex.api`, `kiorex.marketplace`, `kiorex.admin` (Marketplace hosts) | CODE-READ | **No ingress**; provider API behind Marketplace service ids |
| 3.4 | **TEST measurement** (3 unauthenticated GETs to the public TEST host, read-only) | `GET /pro/my-website`: `200`, `server: AmazonS3` via CloudFront (the Business editor is a static file of the Marketplace web site). `GET /api/v1/public/provider-sites/page?path=/`: `403`, body `{"code":"FEATURE_DISABLED", "key":"PROVIDER_SITES_ENABLED"}`, via Caddy (provider-zone path, switch off). `GET /api/v1/health/ready`: `200` via Caddy | **MEASURED** | Confirms 3.2: editor on the Marketplace web bucket, public site switch off. I did not inspect containers: no AWS or host access was used, and none is needed because code shows no container serves provider hostnames |
| 3.5 | **Authentication** | Public site: no user session, no cookie, no Passport call; trust is the HMAC edge signature only. Editor and Business API: Passport tokens (`kiorly-web` client, sessionStorage), verified by `@kiorly/platform` auth inside provider-services. Issuer, JWKS and client registration are Passport, not the Marketplace. Nothing in either path needs a Marketplace session | CODE-READ | Independent |
| 3.6 | **Observability** | Renderer: `/healthz` returns `ok` without touching upstream (so it cannot show provider-API loss); no metrics, no structured log, no synthetic probe. `public-sites-uptime.yml` probes the marketing sites only and is off until `PUBLIC_SITES_LIVE`. Provider side has health endpoints and a flag-snapshot meta, and `CachePurger` is an injected interface (CDN purge implementation UNVERIFIED) | CODE-READ | Gap (G9) |
| 3.7 | **Rollback** | Renderer: `PROVIDER_SITES_ENABLED=false` returns an empty 404 without upstream calls, a clean kill switch. Image rollback: none yet (no image). Provider routing: `KX_PROVIDER_SPLIT=off` returns routing to the Marketplace but the provider routes no longer exist there (Caddy comment), so rollback of the split is not a rollback of the site path. A rollback drill spec exists (`provider-d11-rollback-drill.int.spec.ts`, FIXTURE_TESTED) | CODE-READ | Partial |
| 3.8 | **What the site path needs at runtime** | Renderer: provider-services only. Provider page, SEO, domains: provider database tables, no Marketplace handle (no `SVC.*`, `MARKETPLACE_OWNED_*` or marketplace-bridge import in `provider-site-page`, `provider-site-seo`, `provider-domains`, `provider-sites`, `provider-site-discovery`, `provider-entitlements`). **Booking from the site** needs `BookingService`, which needs the Marketplace `availability` handle (G3). Deposits need Pay (in-process `@kiorly/platform`) | CODE-READ | Page rendering independent; booking not |

**Verdict:** if the missing parts (G2) are built as designed, the page-serving path already meets the directive, because the renderer and the decision API need no Marketplace. Today nothing serves provider hostnames at all.

## 4. Data independence cross-check (with W78, AH-C2, AH-C1)

| Check | Provider-site and Business path | Label |
|---|---|---|
| Model ownership | Registry, bindings, revisions, live copies, events, settings, slot claims, booking attribution, vertical site models and `MasterOrganization` are placed in the **PROVIDER** database by `boundaries/data-split.json` `overrides` (zone stays SHARED; placement is a hand-edited override, so it is the one list to protect) | CODE-READ |
| Provider-owned writes | `docs/DATA_OWNERSHIP.json` lists 4 accepted exceptions: `AuditLog` (per-service copy), `CareFamilyGrant`, `PartnerIntakeNonce` (owner MARKETPLACE) and **`PatientProfile`** (owner PLATFORM, written by the Clinic, Lab and Nursing site backends; status OPEN, removal: write through the identity owner port). Runtime negative tests are not written | CODE-READ |
| Reads across the boundary | Five vertical site backends and `organization.service` read **`IdentityMapping`** (PLATFORM database) through the shared Prisma client. Works today (one `platform` database); after the AH-C2 split it needs a port or replica (`data-split.json` resolves `PatientProfile` to `OWNER_API`, `IdentityMapping` has no resolution) | CODE-READ |
| Hidden Marketplace table read | None found in the site, domain, My Website, entitlement and applicant modules. The `marketplace-*-backend.ts` class names are historic: they wrap provider-owned `BookingService` and `CatalogService` | CODE-READ |
| Credential isolation | Renderer: none, HTTP only. Provider service: shares the `platform` database role and the `platform.env` secret file with the Marketplace on TEST (W78 gap c). Business web: no secret; static | CODE-READ (W78, workspace compose) |
| Migration ownership | Provider-services owns `prisma/migrations` and the `split/provider` ledger (AH-B3). The Business UI owns no schema | CODE-READ |
| Cross-DB writes at the UI level | None: the UI only calls HTTP | CODE-READ |
| Pay | Deposit on a direct-site booking runs in-process `PayService` against the PLATFORM database; the patient receipt and `/me/payments` routes carry the AH-C1 gap (W78 item 11) | CODE-READ |

No new data finding contradicts W78. The additional point is that the **site booking path** is the only place where provider-owned code still reads PLATFORM tables directly; it belongs with AH-C2 WS9 and AH-C3.

## 5. Gaps, ranked

P0 = a real runtime, data, auth, deployment or critical-workflow dependency that prevents standalone Business operation. P1 = source ownership, repo placement, build isolation, unnecessary CI coupling, or a dependency that degrades without blocking. P2 = optimisation and future.

| ID | Pri | Gap | Evidence | Owner (agent) |
|---|---|---|---|---|
| **G1** | P0 | Business web UI (My Website, Website and Domains, provider application, workspace) exists only inside the Marketplace SPA: one build, one bucket and CDN, same-origin API through Marketplace service ids; every product links there | W1 to W11, W17; section 0 items 1 and 2; MEASURED 3.4 | Claude (host, pipeline, Passport client) and DeepSeek (code) |
| **G2** | P0 | Provider public sites are not deployed: no image, no CI build, no compose service, no host routing, no edge signer, no service id; switch off | W12; section 3.1 to 3.4 | DeepSeek (move, Dockerfile), Claude (ingress, signer decision V5-D) |
| **G3** | P0 | Direct-site (`CLINIC_LINK`) booking calls the Marketplace `availability` handle: booking and hold confirmation fail with 503 when the Marketplace is down; public search too | `booking.service.ts` `createIntent` and `confirmLocked`; contradicts the booking contract | DeepSeek (AH-C3) |
| **G4** | P0 | Deployment coupling of the provider service: compose `depends_on platform-api healthy`; shared `platform.env`; provider API only behind Marketplace service ids; default provider image is the monolith-derived platform image (the independent image is an optional input of a Marketplace workflow) | workspace `docker-compose.yml`, `Caddyfile`, `deploy-kx-test-services.yml` | Claude |
| G5 | P1 | Business UI source, i18n and tests live in the Marketplace repo and ride its CODEOWNERS, CI zones and deploy (PR #496 shows it) | W1 to W16, section 1.4 | DeepSeek |
| G6 | P1 | Renderer built in the Marketplace package with the Marketplace lockfile and vendor; never built in CI | 3.1 | DeepSeek |
| G7 | P1 | UI flags come from the Marketplace `/flags/effective`; down means the UI fails open while the provider API enforces its own flags (LKG consumer built but not deployed) | W15; `PROVIDER_FLAG_SNAPSHOT_LKG.md` | DeepSeek |
| G8 | P1 | Business API clients are untyped and hand-written; the Marketplace OpenAPI that types the web no longer contains provider routes; `business-mobile` calls `/me/provider-applications/...` and I found no server route with that path | W13, M2 | DeepSeek (client), Claude (path audit) |
| G9 | P1 | No site-specific observability: `/healthz` is static, no uptime probe for provider hosts, no metrics, CDN purge implementation unverified | 3.6 | Claude |
| G10 | P1 | `business-mobile` single `PLATFORM_API` origin mixes provider and Marketplace calls (`/medical-travel/agencies`) in workspace discovery; the name hides that it points at the Marketplace gateway on TEST | M2 | Claude |
| G11 | P1 | Vertical site backends read `IdentityMapping` and write `PatientProfile` (PLATFORM database) directly; `DATA_OWNERSHIP` exception OPEN | section 4 | DeepSeek (with AH-C2 WS9) |
| G12 | P1 | Two workflows can release the provider image (provider repo and Marketplace `deploy-kx-test-services.yml`); one must be the owner | section 0 item 5 | Claude |
| G13 | P1 | Provider and onboarding staff pages (`provider-ops/*`, onboarding, Provider360, registry) are built in the Marketplace ops console | O1 | Claude (decide with the Control Center plan) |
| G14 | P1 | Reviews and agencies sections of the Business workspace need Marketplace handles; no graceful degrade seen | W8 | DeepSeek |
| G15 | P2 | Clinic does not set `VITE_MY_WEBSITE_URL`: no Business site entry in the Clinic UI | 1.3 | Claude |
| G16 | P2 | Physiotherapy has no site adapter; Nursing separation (V21) is queued | 1.3 | Claude (decision) |
| G17 | P2 | Adapter class names `marketplace-*-backend` and Caddy service ids still carry old names; naming ledgers cover them | section 4; Caddyfile | DeepSeek |
| G18 | P2 | Later option: serve the Business web from the `business-mobile` web export instead of a second web app, to remove duplicated screens (calendar, onboarding) | M2 | Claude (decision) |
| G19 | P2 | Widget host (`book.*` service id) is in the URL registry but not in compose: where it is served is UNVERIFIED | `WIDGET.md`, registry | Claude |
| G20 | P2 | No Marketplace-never-deployed profile in compose (`business-only`) as a standing check | W78 section 4 | Claude |

## 6. Architectural ownership statement and migration plan

### 6.1 Statement (proposed for coordinator and founder confirmation)

1. **Business** owns management: every screen in which a provider or staff member configures their practice and their website. Target home: a `business-web` app and the existing `business-mobile`.
2. **Marketplace** owns consumer discovery: marketplace profiles, search, ranking, eligibility decision, patient booking through the marketplace channel, reviews and Surgical Care. It may read provider data through published contracts. It owns no Business screen and no provider-site runtime.
3. **Provider Services** owns provider domain data and logic: organisations, practitioners, availability inputs, site model, domains registry, entitlements, public site decision API, booking coordination and vertical adapters, and the standalone renderer's contract.
4. **Shared capabilities** (Pay, identity, flags, comms, UI kit, contracts) stay in the existing shared repos and are consumed by pinned version through explicit contracts: `@kiorly/platform` (backend-components), `kiorly-contracts`, `kiorly-ui-components`, pay-contract. No product copies them.
5. **No new repo and no new central bottleneck.** The renderer and the Business web move into **kiorly-provider-services** (it already holds an independent Nest API and a Vite app, `apps/widget`; the page contract, SEO contract and registry already live there). The Marketplace stops owning them. The provider OpenAPI (`kiorly-provider.v1.openapi.json`, already exported) becomes the source of the Business client types. The Business web talks to provider-services over its own API origin and to Passport; it never calls the Marketplace.

### 6.2 Small reversible PRs

Every step is additive first, the old path stays until the new one is proved on TEST, removal is a separate PR. Docs-only commits carry `[skip ci]`; code PRs follow each repo's CI. TEST only; no pilot or prod change; `PROVIDER_SITES_ENABLED` and launch-locked flags stay as they are until the founder gate.

| Step | Repo | PR content | Owner | Acceptance criteria | Rollback |
|---|---|---|---|---|---|
| **S1** (G3) | provider-services | In `BookingService`, for channel `CLINIC_LINK` replace the Marketplace `availability.assertBookingOpen` by a provider-local market-state decision (the flag snapshot with its last-known-good cache, fail closed on COLD for launch-locked state). Marketplace channel unchanged. Add the integration test with the fake Marketplace down | DeepSeek | Hold, confirm, cancel, reschedule on `CLINIC_LINK` return 2xx with the fake Marketplace refusing every handle; `MARKETPLACE` channel still returns 503; MD-11 booking part passes | Revert the PR; behaviour returns to today |
| **S2** (G4) | workspace | Compose: remove `depends_on platform-api` from `platform-provider`; add an optional provider env file (`provider.env`) that falls back to `platform.env`; add compose profile `business-only` (Passport, provider, renderer, products; no Marketplace images) | Claude | `docker compose config` valid for both profiles; `business-only` starts and reports ready with no Marketplace container (TEST window); existing profiles unchanged | Revert; defaults identical |
| **S3** (G2, G6) | provider-services then Marketplace | (a) Add `apps/site-renderer` (copy of `provider-site` with its tests, own `package.json`, `/healthz` plus `/readyz` that checks the provider page endpoint), Dockerfile target `site`, CI job. (b) Marketplace PR: delete `apps/web/src/provider-site` and `vite.provider-site.config.ts` after (a) is merged (the no-copies guard forbids both at once) | DeepSeek | Image builds from provider-services only; renderer unit and contract tests pass against the provider page contract; Marketplace repo has no renderer file; CI runs the renderer build | Keep the Marketplace copy until (b); (b) is its own PR |
| **S4** (G2, G9) | workspace (+ founder gate) | V5-D ingress for TEST: host-matched Caddy block (or edge function) that signs the four `x-kiorly-edge-*` headers and forwards to the renderer; renderer service in compose profile `business-only`; URL registry rows for the renderer and the provider API (new `kiorly.*` ids); structured log, readiness and an hourly synthetic probe for a TEST site host. Needs the founder apply for DNS and TLS | Claude (design, compose, probe), founder gate (DNS, TLS apply) | With `platform-api` and `platform-jobs` stopped and the Marketplace web bucket untouched, a synthetic TEST site host returns the rendered page (200), an unknown host 404, an unsigned request 421; `PROVIDER_SITES_ENABLED` can be switched off to return 404 without upstream calls | Switch off; remove the Caddy block |
| **S5** (G1, G5, G14) | provider-services, kiorly-account, workspace | `apps/business-web`: move `features/professional`, `my-website`, `website-domains`, `provider-application`, their i18n and tests; own OIDC client id `kiorly-business-web` (Passport client config PR, no secret in repo); API origin from environment (`VITE_PROVIDER_API_ORIGIN`); own static bucket path and CDN behaviour under a new service id (`kiorly.business-app`, host chosen by the registry owner); deploy workflow in provider-services. W8 sections degrade instead of failing. Then PR 2: product UIs point `VITE_MY_WEBSITE_URL` to the new host (Pharmacy, Lab, Radiology, Dental, Clinic). PR 3: Marketplace routes `pro/*`, `apply*` redirect to the new host. PR 4 (after the removal criterion): delete the Marketplace copies — exit: consumer inventory 0 plus 0 hits on the old route in a synthetic replay | DeepSeek (code), Claude (Passport client, host, workflow, link updates) | Business web builds and deploys without any Marketplace file or workflow; with the Marketplace web bucket and API stopped, sign-in, `/pro`, My Website edit and publish, domain connect, application submit all work (MD-11 extended); no request from the app goes to a Marketplace service id (network log) | Old Marketplace routes remain until PR 4; PRs 2 and 3 are revertable links |
| **S6** (G7) | provider-services | Business web reads effective flags from the provider flag-snapshot consumer (add `GET provider/flags/effective` or reuse the existing evaluate endpoint), not from the Marketplace | DeepSeek | Marketplace stopped: UI shows the same gating as the provider API (a launch-locked flag off hides its feature) | Revert; UI uses old hook |
| **S7** (G8) | provider-services, contracts | Generate Business client types from `kiorly-provider.v1.openapi.json` (published through the existing contracts or the provider repo, one place); CI drift check; audit every `business-mobile` path against the provider and Marketplace OpenAPI, fix or file `/me/provider-applications/...` | DeepSeek | `raw` untyped calls for Business paths: 0; the audit lists each mobile path with its serving zone | Revert |
| **S8** (G10) | business-mobile | Add `EXPO_PUBLIC_PROVIDER_API`; route `/professional/*` there; keep `PLATFORM_API` for Marketplace-only calls; treat `/medical-travel/agencies` as optional so workspace discovery never fails on it; update the profile tests | Claude | With the Marketplace gateway unreachable the app lists workspaces and opens the calendar; env profile tests updated | Revert |
| **S9** (G11) | provider-services (+ AH-C2 WS9) | Read `IdentityMapping` and write `PatientProfile` through the identity owner port or a replicated table, per the `data-split.json` resolution | DeepSeek | `DATA_OWNERSHIP.json` exception for `PatientProfile` closed; adapters pass with the PLATFORM database credential removed from the provider test role | Revert |
| **S10** (G12, G13) | workspace, Marketplace | One owner workflow for the provider image (provider repo); the Marketplace `provider_svc` input removed after a release from the new workflow; record the owner of provider staff pages in the Control Center plan | Claude | One workflow can release the provider image; the registry lists one owner | Re-add the input |
| **S11** (all) | workspace + Clinic mailbox | Extend W78 scenario MD-11 with: site render on a synthetic host, direct booking, My Website edit and publish, domain connect, application submit, Business web sign-in, with the Marketplace containers stopped and with the Marketplace never deployed (`business-only`) | Claude | All pass; negative control: Marketplace database CONNECT revoked shows no attempt | n/a |

Order: S1, S2 and S3(a) in parallel (disjoint repos); S5 after S3(a) and S6; S4 after S3(a) and S2; S7 and S8 any time; S11 after S1 to S5. Founder gates are limited to the DNS and TLS apply in S4 and anything that enables a launch-locked flag.

### 6.3 Decisions

For the coordinator (no founder needed): approve placing the renderer and the Business web in provider-services; approve a new service id for the Business web and the provider API; assign S1 to S3 to DeepSeek and S2, S4, S8, S10, S11 to Claude agents.

For the founder (recommendation first): (1) confirm the ownership statement in 6.1, especially that the Business web leaves the Marketplace repo; (2) DNS and TLS apply for the TEST site zone (V5-D); (3) later, whether Physiotherapy gets a site product (G16).

## 7. Limits

- No AWS access, no container inspection and no database query. The only live contact is three unauthenticated GETs to the public TEST host (3.4). Which container answers provider hostnames on TEST is therefore answered from code (none can, since no route or service exists), not from the host.
- Pilot and prod were not looked at. Never touched Dr Ahmed's live data.
- The Marketplace route list is read from `App.tsx` and `Caddyfile` regex, not exercised in a browser. API-path zone is derived from the Caddy provider regex.
- Whether `/me/provider-applications/*` is served by Passport or another route is UNVERIFIED; no controller was found in the two API sources.
- `markets.assertLive` and the `trust` handle on direct-site booking completion were not traced; G3 lists only the handle call that I read.
- Mobile and web were not run. Patient mobile deep links were checked at config level only.
