# AH-PS: `kiorly-provider-sites` platform design (24 Dec 2026)

Status: **DESIGN, read-only.** Owner: claude (W86). Reviewer: deepseek, coordinator. ADR: `Docs/adr/ADR-213-provider-sites-platform.md` (Proposed).
Founder decision (24 Dec 2026): Provider Sites is an independent, first-class, reusable, multi-tenant, multi-region website platform for every Kiorly Business vertical.
Evidence labels: CODE-READ (read on `origin/main` of the named repo on 24 Dec 2026, not run), DESIGN (proposal, nothing built), UNVERIFIED. Nothing here is built, deployed or applied. Public repo: no secrets, ids, IPs or emails.
Builds on, does not repeat: W82 `AH-C2_FRONTEND_AND_PROVIDER_SITES_INDEPENDENCE_2026-12-24.md` (module-level matrix; was not on `origin/main` when this was written: reference it, reconcile on merge), W78 `AH-C2_PRODUCT_DB_INDEPENDENCE_AUDIT_2026-12-23.md`, `AH-C2-db-independence-plan.md`, `_docs/provider-domains/`, `_docs/kiorly-provider-websites/v6/`, and the contracts in `kiorly-provider-services/docs/` (`PROVIDER_SITES_ENGINE_CONTRACT`, `PROVIDER_DOMAINS_REGISTRY_CONTRACT`, `PROVIDER_SITE_PAGE_CONTRACT`, `PROVIDER_SITE_SEO_CONTRACT`, `PROVIDER_SUBDOMAIN_LIFECYCLE_CONTRACT`, `PROVIDER_SITE_BOOKING_CONTRACT`).

## 1. Decision summary

| # | Decision | Status |
|---|---|---|
| 1 | **Create `kiorly-provider-sites`.** No existing repo fulfils the scope; the code exists but is split across two repos and neither is a fit home (section 2). | Needs the coordinator's go (agents do not create GitHub repos) |
| 2 | Runtime split: **control plane** (editor/admin API, publisher, domain registry) and **data plane** (public renderer that reads only immutable published snapshots from object storage/CDN). | DESIGN |
| 3 | Own logical DB `kiorly_provider_sites` on the existing Postgres instance (a fourth logical DB next to the three AH-C2 databases), own roles, own migration ledger. Moved by expand then contract; no data loss. | DESIGN, sequenced after the AH-C2 provider DB split |
| 4 | Business products integrate only through versioned contracts and a published editor SDK (npm) with an iframe/embed option. Each product shows **My Website** in its own navigation. | DESIGN |
| 5 | Marketplace keeps consumer discovery and marketplace provider profiles only. Edge is one-directional: Marketplace links to published sites. Site serving has no Marketplace dependency. | DESIGN |
| 6 | Eight small reversible phases (P0 to P7), section 9. Zero new paid infrastructure. | DESIGN |

## 2. Repo audit and decision

Method: `gh repo list mshall` (all Kiorly repos), `git grep` and `gh api` trees on `origin/main`, read-only. Keywords: my-website, provider-site, website builder, renderer, custom domain, subdomain.

| Repo | Site-related code found (CODE-READ) | Verdict |
|---|---|---|
| `kiorly-provider-services` | Backend of everything: `apps/api/src/provider-sites` (36 files: site model, revisions, publish, rollback, roles, previews), `provider-domains` (33: registry, resolver, ingress contract, subdomain lifecycle, slug policy), `provider-site-page`, `provider-site-seo`, `provider-site-discovery`, `provider-site-booking`, six `provider-site-<vertical>` adapters (clinic, pharmacy, lab, dental, radiology, nursing), `site-plans`. About 146 non-test source files in 13 modules, plus 12 site tables in the provider schema and 11 contract docs. | **Source of the code, not the home.** It is Provider Services (onboarding, partners, provisioning, entitlements, catalogue, vertical APIs). Its derived schema holds 288 models, 168 not provider-owned (W78). Provider Sites must integrate with Provider Services, not live inside it. |
| `kiorly-marketplace` | `apps/web/src/provider-site` (8 files, standalone SSR renderer, own vite build `build:provider-site`, calls `PROVIDER_API_ORIGIN`), `features/my-website` (6), `features/website-domains` (5), `api/myWebsite.ts`, `api/websiteDomains.ts`, tests; marketplace API `public-site/` (about 60 files) is the **Marketplace's own consumer SEO site, not provider sites** (keep). Caddy routes `provider/my-website`, `provider/website`, `public/provider-sites`, `admin/provider-domains`, `admin/provider-subdomains` to the provider service. | **Move out.** The renderer and the My Website UI sit in the Marketplace web app, so provider websites build and ship with the Marketplace today. |
| `kiorly-workspace` | Reusable workflows, `_templates/kiorly-repo-template`, Caddy/compose for kx-test; no site code. | Reuse for CI template and edge pattern. |
| `kiorly-ui-components` | None (checked tree). | Consume: tokens, primitives, RTL. |
| `kiorly-premium-components` (private) | None for sites (only unrelated hand and cell effects). | Optional peer dependency for marketing effects. |
| `kiorly-contracts` | `types/provider-domain.schema.json` only. | Home for the **published contract schemas** (section 6.3). |
| `kiorly-backend-components`, `kiorly-pay-contract`, `kiorly-account`, `kiorly-business-mobile`, `kiorly-migration-hub`, `shall-control-center` | No site code (account only has Kiorly's own zone IaC; Control Center only a help renderer). | Consumers or integration targets. |
| `kiorly-clinic` | Passport portal pages `/p/:slug`, `/b/:slug`, `/s/:slug` per product (informational, launch-locked); no site builder (V6-A audit). | Consumer; portal pages become a vertical adapter surface. |
| Other repos (`kiorly-legacy-web` and personal repos) | Not part of the platform. | Out of scope. |

**Decision: CREATE `kiorly-provider-sites`; reuse nothing as a host.** Evidence: (1) no repo is dedicated to sites: the nearest, Provider Services, mixes 13 site modules with 30+ unrelated provider modules and shares one derived schema; (2) the renderer is physically inside the Marketplace web build, which contradicts "sites run with Marketplace completely unavailable"; (3) the founder requirement of independent DB ledger, credentials, CI/CD, rollback and failure isolation cannot be met inside either repo without the same extraction work, so reusing a host only delays it; (4) the code is already contract-shaped (engine, registry, adapter and ingress contracts at v1), so extraction is mostly moving, not rewriting. Alternative considered: keep in Provider Services behind a module boundary. Rejected: one deploy unit, one DB, one failure domain, and the duplicate-guard keeps flagging the shared migration copies. Recommended repo name as given; GitHub Free, public visibility like the other product repos (no secrets, no real data).

## 3. Ownership matrix

Target owners: **PS** = `kiorly-provider-sites`, **PRV** = Provider Services, **BIZ** = each Business product, **MKT** = Marketplace, **CON** = `kiorly-contracts`, **PLT** = platform or shared repo (named).

| Capability | Current location(s) | Target owner | Contract needed |
|---|---|---|---|
| Website Builder (draft, sections, theme, templates) | provider `provider-sites` model and engine; marketplace `my-website` UI | PS (`packages/site-model`, `apps/editor-api`) | `provider-sites-admin` OpenAPI v1, site model JSON Schema |
| Reusable Business Editor | marketplace `features/my-website` (not reusable) | PS (`packages/editor-sdk`, embed app) | SDK API, embed handshake |
| Public website renderer | marketplace `apps/web/src/provider-site` | PS (`apps/renderer`) | published snapshot schema, host-map schema |
| Site content and configuration | provider tables `ProviderSiteRevision/Live/Setting` | PS DB | site model v1 |
| Template orchestration | theme/template ids in model; template files in marketplace web | PS (`packages/templates`); design tokens from kiorly-ui-components | template manifest schema |
| Custom domains and subdomains | provider `provider-domains`; marketplace `website-domains` UI | PS (registry, resolver, lifecycle) | registry contract v1 (exists), `domain.*` events |
| Domain reservation, release, rename | provider `provider-domains/subdomains`, `ProviderSlugQuarantine` | PS | subdomain lifecycle contract v1 (exists) |
| SSL certificate lifecycle integration | `infra/tofu/modules/aws/provider-site-edge` (marketplace repo), TLS_EDGE_CONTRACT | PS owns the state machine and cert status feed; PLT/infra owns the edge IaC | TLS edge contract v1 (exists), `certificate.*` events |
| Draft, preview, publish, rollback | provider `provider-sites` | PS | admin API, `site.published` / `site.rolled_back` |
| Website versioning | `ProviderSiteRevision`, `publicationVersion` | PS | snapshot manifest `publicationVersion` |
| Multilingual content | model locales ar,en,fr,es; renderer strings in marketplace | PS (model, renderer) | locale rules in site model |
| Technical SEO foundation | provider `provider-site-seo`; marketplace renderer head | PS (`packages/seo`, renderer) | SEO contract v1 (exists) |
| Website analytics | none beyond measurement notes (G10) | PS (privacy-safe rollups, no medical detail) | `analytics.rollup` event, read API |
| Website-specific permissions | `ProviderSiteRoleGrant`, `AccessPort` | PS (roles OWNER, AUTHOR, REVIEWER, PUBLISHER, BRANCH_MANAGER, BILLING); identity from IdP | access-port contract, token claims |
| Vertical extension contracts and adapters | provider `provider-site-<vertical>` (call Marketplace backends today) | contract and gateway: PS; implementations: BIZ (target) | adapter contract v1 (exists, 11 operations) |
| Website APIs and SDKs | provider controllers, marketplace `api/*.ts` | PS (OpenAPI, generated client, editor SDK) | OpenAPI published to CON |
| Provider profile, verification, onboarding | provider | PRV | profile.verified event (inbound) |
| Entitlements and plans | provider `provider-entitlements`, `site-plans` (to classify in P0) | PRV (commercial truth); PS reads a view | entitlement view contract, `entitlement.changed` event |
| Booking | provider `booking`, `provider-site-booking` (attribution, origin policy, handoff) | Booking Engine; PS issues the signed handoff token only | handoff token contract |
| Payments | Kiorly Pay | Pay | PS never handles money; payment reference only |
| Messaging (domain-verified, publish notices) | MessagingHub | Messaging Hub | PS emits events, Hub sends |
| Media (images, consent) | consent refs in model; no public media URL yet | Media Platform | media ref + consent event |
| Consumer discovery, marketplace provider profile | provider `provider-site-discovery`, marketplace | MKT | PS publishes `site.published` (url, locales); MKT stores a link |
| Passport pages `/p/:slug` per product | each product | BIZ (reserved path list owned by PS) | reserved paths in site model |
| Control Center visibility | none | Control Center reads PS ops endpoints (read-only) | ops read API |
| Feature flags, entitlement keys | env `PROVIDER_SITES_ENABLED` and catalogue | PS declares keys; flag service owns values | key catalogue (section 6.5) |
| Growth hooks | none | future Kiorly Growth (not built) | stub contract (section 6.6) |

Open classification for P0: `site-plans` module and `SitePlanSetting` (appears to be Kiorly plan pricing, not site content: **UNVERIFIED**, default PRV), `ProviderSiteHandoff` (booking-side data: default PRV or Booking Engine, PS keeps token issuing).

## 4. Dependency graph

```mermaid
flowchart LR
  subgraph PS[kiorly-provider-sites]
    ED[Editor and admin API]
    PUB[Publisher job]
    REG[Domain registry and resolver]
    SNAP[(Snapshot store<br/>object storage + CDN)]
    REN[Public renderer]
    DB[(kiorly_provider_sites DB)]
  end
  BIZ[Business products<br/>Clinic Dental Pharmacy Lab Radiology Nursing]
  IDP[Identity / Account]
  PRV[Provider Services]
  BOOK[Booking Engine]
  PAY[Kiorly Pay]
  MSG[Messaging Hub]
  MED[Media Platform]
  DS[Design System + Premium]
  CC[Control Center]
  FLG[Flags and entitlements]
  MKT[Marketplace]
  EDGE[Edge / CDN / TLS]
  VIS((Visitor))

  BIZ -- "SDK mount or embed, sync, UI hides on failure" --> ED
  ED -- "token verify, sync, cached JWKS" --> IDP
  ED -- "entitlement view, sync read with last-good cache" --> FLG
  PRV -. "entitlement.changed, profile.verified: async events" .-> ED
  ED --> DB
  ED -- "publish: transactional outbox" --> PUB
  PUB -- "write immutable snapshot + host map" --> SNAP
  PUB -. "site.published, domain.*: async events" .-> MKT
  PUB -. "async events" .-> MSG
  VIS --> EDGE --> REN
  REN -- "read only, cached, stale-while-revalidate" --> SNAP
  REN -. "interactive modules: browser calls, not renderer" .-> BIZ
  VIS -. "CTA: browser call" .-> BOOK
  BOOK -. "payment redirect" .-> PAY
  ED -- "media ref + consent check at publish, sync with fail-closed publish" --> MED
  DS -- "build-time package" --> ED
  DS -- "build-time package" --> REN
  CC -- "read-only pull of ops metadata" --> ED
  MKT -- "links to published URL (one-directional)" --> REN
  REG -- "cert status, DNS proof: scheduled async" --> EDGE
```

| Edge | Sync or async | If the dependency is down |
|---|---|---|
| Business UI to editor API | Sync, user initiated | My Website page shows "temporarily unavailable"; every other Business screen works; nothing in the Business app blocks on it at startup or in the background. |
| Editor API to IdP | Sync (JWKS cached with last-good) | Valid cached keys keep editing working; with no cache editing pauses, public sites unaffected. |
| Editor API to entitlements/flags | Sync read with last-good snapshot (pattern of `PROVIDER_FLAG_SNAPSHOT_LKG`) | Editing continues on last good; **publish fails closed** if the entitlement view is older than a configured age. |
| Provider Services to editor | Async events via signed port plus outbox/inbox | Events queue; entitlement lapse applies on arrival; renderer serves the last snapshot until then (bounded by snapshot `validUntil`). |
| Publisher to snapshot store | Sync write inside the publish job, retried | Revision stays committed, site keeps the previous snapshot, `reconcile` finishes it (same rule as today's `registryApplied`). |
| Renderer to snapshot store/CDN | Sync read, in-memory plus CDN cache, stale-while-revalidate | Serves last cached copy up to the stale limit, then a generic 503 page; never a default tenant. |
| Renderer to everything else | **None at request time** | Renderer needs no DB, no IdP, no Provider Services, no Marketplace. |
| Interactive modules (booking, storefront, request) | Browser calls product public APIs | A module shows its static fallback (phone, address, hours from the snapshot); the rest of the page renders. |
| Booking Engine | Browser call; PS only signs a handoff token | Visitor sees contact fallback; no site outage. |
| Pay | Reached only through Booking/product flows | Not on the site serving path. |
| Messaging Hub, Media Platform | Async events; media ref checked at publish | Notices delayed; publish with media blocked if consent cannot be verified, text-only publish still allowed. |
| Control Center | One-way read | Control Center down: nothing changes. PS down: Control Center shows UNKNOWN. |
| Marketplace | PS emits `site.published`; Marketplace links to the site URL | Either side down: the other is unaffected. No call from renderer to Marketplace in either direction. |
| Edge/TLS provider | Cert status polled by registry job | Existing certificates keep serving; new custom hosts wait in `TLS_PENDING`. |

## 5. Architecture

### 5.1 Runtime split

| Plane | Components | Scales by | Availability goal |
|---|---|---|---|
| Control plane | `apps/editor-api` (admin and editor API, roles, drafts, previews), `apps/publisher` (jobs: snapshot build, reconcile, cert and DNS checks, analytics rollup), registry | Provider count, editor concurrency | Best effort; may be down without affecting visitors |
| Data plane | `apps/renderer` (stateless SSR from snapshots), edge/CDN | Visitor traffic, per region | Highest; depends only on snapshot store and edge |

### 5.2 Published snapshots and cache

- On publish, the publisher builds the **public projection** (the existing `projectPublic` allowlist: no ids, refs, consent refs, draft or author data) per locale and writes an immutable object `sites/<siteId>/v<publicationVersion>/<locale>.json`, plus `manifest.json` (hash, locales, `validUntil`, module fallbacks). A small host map object `hosts/<canonicalHost>.json` holds `siteId`, `publicationVersion`, `state`, `indexable`, `canonicalHost`, `aliasAction`. The registry rewrites the host map on every binding or publication change and tags the CDN.
- Renderer resolution: edge signs the host (ingress contract v1, unchanged) -> renderer verifies -> reads the host map -> reads the snapshot. Cache key = canonical host + site + `publicationVersion` + locale + path (already the V5-A rule). Purge by tags `site:<id>` and `host:<h>`.
- Stale-while-revalidate: fresh window short (about 60 s), stale window bounded (about 24 h) for host map and snapshot; tombstone object `state: SUSPENDED|UNPUBLISHED|LAPSED` overrides stale. Values are config, UNVERIFIED until measured.
- Behaviour change to record: today the projection re-evaluates entitlement and media consent at render time. In the snapshot model, `entitlement.changed` and `media.consent.revoked` trigger an immediate re-projection and tombstone (target: seconds to minutes, to be measured), and `validUntil` bounds the worst case. This is the one deliberate trade-off for failure isolation; it needs reviewer sign-off in P4.
- Down-dependency matrix for the renderer: object store down -> stale cache, then 503; CDN down -> region fails over by DNS on Kiorly-owned names; renderer down -> edge serves last cached page for the stale window; registry/publisher down -> sites keep serving, publishes queue.

### 5.3 Tenancy and regions

- Tenant key `organizationId` (+ optional `branchId`); one site per organisation or per branch (existing identity rule). Roles are per site; Marketplace is not an authority.
- Region model: each site has a `market` (existing column) and a home region for control-plane data; snapshots are public content only and may be replicated to every region's object store and CDN. Authenticated, health, payment and session traffic never goes through the site edge (existing privacy rule in `TLS_EDGE_CONTRACT`).
- Edge pattern reused as is: CloudFront SaaS Manager + ACM on AWS TEST (IaC already written, apply is founder-side); portable ACME ingress contract for Huawei Cairo (contract only); UAE/Saudi configurable. The IaC module moves from the marketplace repo to `kiorly-provider-sites/infra` in P3/P4 (additive; the old path stays until the new apply is verified).

### 5.4 Domain and slug state machine (existing, reused)

```mermaid
stateDiagram-v2
  [*] --> RESERVED: provisionSite (included subdomain)
  RESERVED --> ACTIVE: first publish
  ACTIVE --> RENAMED: owner renames slug
  RENAMED --> QUARANTINED: old slug held 90 days, 302 to current
  QUARANTINED --> AVAILABLE: quarantine ends
  ACTIVE --> RELEASED: site deleted or detached
  RELEASED --> QUARANTINED
  state "Custom host binding" as C {
    [*] --> REQUESTED
    REQUESTED --> PENDING_PROOF
    PENDING_PROOF --> PENDING_ROUTING: TXT proof
    PENDING_ROUTING --> TLS_PENDING
    TLS_PENDING --> READY
    READY --> HOST_ACTIVE: activate checks
    HOST_ACTIVE --> DEGRADED: DNS drift
    HOST_ACTIVE --> SUSPENDED
    HOST_ACTIVE --> DETACHED: releases hostname
  }
```

Slug states are the existing `ProviderSlugQuarantine` rules; binding states are the existing `TRANSITIONS` table. They move unchanged; new work is only the host-map writer and the `domain.*` / `slug.*` events.

### 5.5 Data model ownership

- Target DB: `kiorly_provider_sites` on the existing Postgres instance (no new server). Roles per AH-C2 section 2 (owner, separate migrator, app, snapshot-reader for jobs); own credentials in their own secret, never in the shared bag; no cross-database joins, only ports and events.
- Tables that move (from the provider schema, CODE-READ in the marketplace Prisma models): `ProviderSite`, `ProviderDomainBinding`, `ProviderDomainAudit`, `ProviderSlugQuarantine`, `ProviderSiteRevision`, `ProviderSiteLive`, `ProviderSiteEvent`, `ProviderSiteRoleGrant`, `ProviderSiteSetting`, `ProviderSiteLaunchRun`, `ProviderSiteRedirect`; decide in P0: `ProviderSiteHandoff`, `SitePlanSetting`. Replicated kernel tables (`OutboxEvent`, `InboxEvent`, `KvState`) get their own copy in the new DB (same pattern as every product; no sharing).
- Migration ledger: new repo-owned `prisma/migrations` with one **baseline** migration generated from the current site models. The old migrations (`provider_site_models`, `provider_site_dental_models`, `provider_domains_v5a`, `provider_subdomain_lifecycle_v7`, `my_website_v6c`) stay untouched as history in their ledgers (no edit, no allowlist), which also removes them from the AH-C2 duplicate-migration set once the provider DB stops carrying them.
- Expand then contract: (1) **expand**: create DB and baseline, backfill by logical copy per table with row counts and content hashes compared, old tables untouched; (2) **shadow**: new service reads, compares with old, no writes; (3) **cutover**: per-environment writer switch (one config flip, reversible), old tables become read-only; (4) **contract**: remove old tables and modules only after a retention window and with the founder's approval (irreversible deletion is a founder-gated action per governance); a `pg_dump` of the old tables is the rollback artefact. No step deletes data before the next is verified.

## 6. Contracts

### 6.1 APIs (OpenAPI, semver, published to `kiorly-contracts`)

| Contract | Consumer | Notes |
|---|---|---|
| `provider-sites-admin` v1 | editor SDK, ops | generated from the current controllers (`provider/my-website`, `provider/website`, domains, subdomains); bearer token with product and org claims |
| `provider-sites-public` v1 | renderer, SEO tools | snapshot, manifest, host map schemas (not an HTTP API; object contracts) |
| `host-resolution` v1 | edge, renderer | the existing signed ingress contract, unchanged |
| `provider-sites-ops-read` v1 | Control Center | read-only health and counts; no site content |
| `adapter` v1 | verticals | 11 operations (`PUBLIC_CATALOG` to `PORTAL_HANDOFF`), each declared SUPPORTED, UNSUPPORTED or NOT_YET |
| `entitlement-view` v1 | PRV to PS | read view of site entitlements per org |

Breaking change = major version plus a migration note in the mailbox.

### 6.2 Events (signed port, transactional outbox, inbox dedupe; same machinery as the other services)

Emitted: `site.provisioned`, `site.published`, `site.unpublished`, `site.rolled_back`, `site.suspended`, `site.snapshot.failed`, `domain.requested`, `domain.verified`, `domain.activated`, `domain.degraded`, `domain.detached`, `slug.reserved`, `slug.renamed`, `slug.released`, `certificate.issued`, `certificate.expiring`, `site.analytics.rollup`. Payloads carry ids and URLs only (no content, no patient data).
Consumed: `entitlement.changed`, `provider.profile.verified`, `organization.suspended`, `media.consent.revoked`, `vertical.catalog.changed`, `flag.snapshot.changed`.

### 6.3 Editor SDK and embed

- npm package `@kiorly/provider-sites-editor` (distribution like `kiorly-ui-components`: pinned version or SHA, GitHub Free): a headless core (typed client, state, validation from `site-model`) plus React views `<MyWebsite />`, `<DomainsPanel />`, `<PublishPanel />`. The host app supplies a `SiteSession` adapter (token provider, locale, role mapping, navigation). Styling uses Design System tokens; Premium Components stay an optional peer.
- Embed option: an independently deployed editor app at a PS-owned origin, mounted in an iframe (or the mobile webview of Business mobile) with a short-lived signed embed token and an exact `frame-ancestors` allow-list, `postMessage` handshake for locale, theme and navigation. Same API underneath, so one editor, two delivery modes.
- Each Business product adds a **My Website** nav entry (behind a flag, hidden when the SDK health probe fails). The product owns only the entry, the session adapter and its vertical adapter; it owns no site logic.

### 6.4 Vertical extension contract

- PS owns the adapter contract, gateway and conformance test kit (`packages/adapter-sdk`). Each Business product owns its **implementation** as a small public module in its own repo (target), so a vertical ships its site integration without touching PS.
- Today's `provider-site-<vertical>` modules live in Provider Services and reach Clinic, Lab and Nursing through Marketplace backends (`marketplace-*-backend.ts`, CODE-READ). That violates "Marketplace completely unavailable". Interim: move them into PS as **shim adapters** labelled temporary; target: product-owned adapters (V6-A gap G03 Clinic standalone booking is a prerequisite for Clinic and Nursing).

### 6.5 Flags and entitlements (names proposed; registered in the flag catalogue and Control Center per the flag policy, no brand word)

| Kind | Key | Purpose |
|---|---|---|
| Flag | `provider_sites.enabled` | platform on/off (replaces env `PROVIDER_SITES_ENABLED` in time) |
| Flag | `provider_sites.editor`, `.custom_domains`, `.scheduled_publish`, `.analytics`, `.embed` | capability switches |
| Entitlement | `site.basic`, `site.custom_domain`, `site.multilingual`, `site.analytics`, `site.extra_pages` | what a subscription grants |
| SKU hook | `sku.provider_sites.standalone` | future standalone commercial subscription |
| Entitlement source | `business_management`, `standalone`, `bundle` | the entitlement view reports **where** a grant came from, so Sites can be sold without a Business management subscription and the reverse |

PS reads entitlements only; billing and plan truth stay in Provider Services and Kiorly Pay. Existing launch-locked and MFA-gated flag rules are unchanged.

### 6.6 Kiorly Growth integration stubs (documented only, nothing implemented)

Outbound events `site.visit.rollup` (daily, aggregate), `site.cta.clicked` (CTA id and module only), `site.lead.created` (reference id only; the lead record belongs to the product). Read API shape `GET /v1/growth/site-signals`. Extension point: a `growth.landing` page type registered through the template manifest. Rules for later: no medical detail in tracking, consent-gated, host-only cookies (existing rules).

## 7. Failure isolation (Business keeps running if Provider Sites is down)

1. Business products never call PS on their request path; the only touch is the My Website screen (user initiated) and async events.
2. Entry point guard: the nav item reads a cached health value; failure hides or disables only that item.
3. Visitors never depend on the control plane (section 5.2).
4. No synchronous chain across verticals: PS never calls product A to answer a product B request; adapters are called by the visitor's browser per product.
5. Independent scaling (renderer is stateless and horizontally scaled; publisher is a queue consumer).
6. Acceptance test (owned by W84, "Business independence"): stop the PS control plane, then stop the renderer, then stop the Marketplace; each Business product's operational journeys pass, and published sites still serve with the control plane and Marketplace stopped.

## 8. CI/CD, observability, rollback

- Own pipeline from the first commit, from `kiorly-workspace/_templates/kiorly-repo-template` and the reusable workflow library (founder CI speed rule): composite setup, caches, change detection, build once, sharded tests, `ci-required` aggregate, GHA only, no paid runners.
- Contract tests: PS publishes its OpenAPI, event and snapshot schemas; consumers (editor SDK, each Business adapter, Marketplace link consumer) run consumer-driven tests against pinned versions; PS runs provider verification against every pinned consumer version. A breaking schema change fails PS CI.
- Gates carried over: naming gate, duplicate-guard (no copy of moved code remains in provider-services or marketplace), route-classification lint, gitleaks.
- Deploy: independent images and a separate compose/service entry; one deploy at a time rule; every release has a one-step rollback (previous image tag; snapshots are immutable and versioned, so the data plane rolls back by republishing the previous `publicationVersion` pointer).
- Observability: own logs and metrics namespace, per-host serve/error/latency, snapshot age, publish success and `registryApplied` backlog, cert days-to-expiry (30/14/7), DNS drift, queue depth; Control Center reads them read-only.
- Reused infrastructure (no new paid items): the existing Postgres instance (new logical DB), existing object storage and CDN account used by the edge IaC, existing CloudFront SaaS Manager and ACM wildcard design, the existing compose/Caddy host pattern on TEST, existing GHA minutes, existing flag and signed-port machinery. New paid infrastructure: **none**. Any later cost item (tenant counts above the free tier of the edge, per `COST_SHEET`) is a founder decision.

## 9. Migration plan (small, reversible phases)

Owners: **C** = Claude agents, **D** = DeepSeek. Each phase ends with evidence labels and a mailbox FYI.

| Phase | Steps (PR level) | Owner | Acceptance | Rollback |
|---|---|---|---|---|
| **P0 Decision and scaffold** | Coordinator go; create repo from the template; claims row; classify `site-plans` and `ProviderSiteHandoff`; ownership manifest value `PROVIDER_SITES`; ADR-213 accepted | C (design), coordinator (repo) | Repo exists with green empty CI, naming and secret scans; classification recorded | Delete empty repo; nothing else touched |
| **P1 Contracts first** | PR1 generate `provider-sites-admin` OpenAPI from current provider controllers; PR2 JSON Schemas for site model, snapshot, host map, events; PR3 publish to `kiorly-contracts`; PR4 contract tests in provider-services (producer) and marketplace web (consumer) | C (authoring), D (test harness, inventory) | Contracts versioned and pinned; producer and consumer tests green with no behaviour change | Remove pins; no runtime change |
| **P2 Extract libraries and renderer code** | PR1 `site-model`, `adapter-sdk`, `seo` packages move to PS (provider-services consumes a pinned package, old files deleted in the same PR so the duplicate-guard stays green); PR2 renderer moves from marketplace `provider-site` to PS `apps/renderer` with identical output (golden-file test); PR3 My Website and Website Domains UI moved into `editor-sdk` | C | Golden outputs identical; marketplace build no longer contains provider-site code; existing TEST behaviour unchanged | Revert the consuming PR; old package version pinned back |
| **P3 Own DB and service shell** (after AH-C2 provider DB split passes its gate) | PR1 `kiorly_provider_sites` DB, roles, baseline migration, no tables used; PR2 backfill and hash compare; PR3 new editor-api in **shadow** (read compare); PR4 per-environment writer cutover and Caddy route flip for the five route families; PR5 old tables read-only | C (service), D (copy and verification) | Row counts and hashes equal; shadow diff zero for N days on TEST; journeys A01 to A12 subset pass | Flip writer back; routes back; old tables still intact |
| **P4 Snapshot data plane** | PR1 publisher builds snapshots and host map; PR2 renderer reads snapshots only; PR3 re-projection on entitlement and consent events with measured latency; PR4 stale and tombstone behaviour; PR5 failure drills (object store, publisher, control plane, Marketplace) | C, D (drills) | Sites serve with control plane and Marketplace stopped; measured propagation of lapse; cache isolation tests | Renderer feature switch back to API-read mode (kept for one phase) |
| **P5 Editor SDK and Business navigation** | PR1 publish `@kiorly/provider-sites-editor`; PR2 embed app and handshake; PR3 session adapter per product; PR4 My Website nav in Clinic, then Lab, Pharmacy, Dental, Radiology, Nursing (flag off by default, then on per flag policy); PR5 delete marketplace copies | C (SDK, Clinic), per-product agents | Each product shows My Website; hidden cleanly when PS down; W84 independence test green | Flag off per product; marketplace copy kept until PR5 |
| **P6 Verticals, domains, entitlements** | PR1 product-owned adapters (Clinic standalone booking first, V6-A G03); PR2 domain and slug lifecycle events and cert status feed on TEST; PR3 multilingual and analytics rollups; PR4 entitlement view with `standalone` source and SKU hook; PR5 Growth stub docs | C and D split by vertical | Conformance kit green per adapter; custom domain end-to-end on TEST (hosted apply is founder-side) | Per-adapter NOT_YET declaration; flags off |
| **P7 Contract and regional** | Remove old tables and provider/marketplace modules after retention window, founder approval; second region snapshot replica contract; Huawei Cairo ingress documented as contract | C, founder gate | No remaining copies; duplicate-guard zero; retention dump verified | Restore from the retention dump |

Sequencing against other work:
- **AH-C2:** P0 to P2 need no DB change and run in parallel. P3 starts only after the provider DB split passes its gate, so site tables are moved once (provider DB, then `kiorly_provider_sites`) with the ownership manifest entry set in P0 so the AH-C2 copy knows these tables will leave.
- **Freeze rule (effective when P1 lands):** new My Website, domain and renderer features target PS packages; bug fixes only in `kiorly-marketplace` `apps/web/src/provider-site`, `features/my-website`, `features/website-domains`, and in `kiorly-provider-services` `provider-sites`, `provider-domains`, `provider-site-*`. In flight at time of writing: provider PR 75 (`provider-sites` public patient journey API, flag OFF): finish and merge it before P2 so the extraction moves one tree; ask owners of any other open PR on those paths through the mailbox. No open marketplace PR on these paths was found by title match (UNVERIFIED by path).
- **Not touched:** Aesthetics, Growth implementation, Dr Ahmed's live data, any deployment; every deploy and Caddy flip stays coordinator-authorised.

## 10. Risks

| # | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| R1 | Renderer today re-checks entitlement and consent per request; snapshots delay a lapse | Medium / High (compliance) | Event-driven re-projection plus tombstone, `validUntil`, measured propagation in P4, reviewer sign-off before the switch |
| R2 | Double migration of site tables if P3 overlaps the AH-C2 provider split | Medium / Medium | Sequence P3 after the AH-C2 gate; ownership manifest value in P0 |
| R3 | Clinic and Nursing adapters depend on Marketplace backends, so "Marketplace unavailable" fails for those verticals until G03 | High / High | Shim adapters labelled temporary; G03 is a P6 prerequisite; capability declared NOT_YET rather than faked |
| R4 | Extraction churn collides with agents editing the same files | Medium / Medium | Freeze rule, claims row, move-and-delete in one PR, golden-file tests |
| R5 | Editor SDK versioning drift across six products | Medium / Medium | Semver, consumer-driven contract tests, one session adapter interface, embed option as fallback |
| R6 | Cert and domain lifecycle depends on edge apply that is founder-side and unverified hosted | High / Medium | Contract tested with fakes; hosted apply listed as NEEDS_HUMAN; labels stay FIXTURE_TESTED until applied |
| R7 | Shared Postgres instance remains a shared failure domain even with separate logical DBs | Medium / Medium | Accepted at this stage (AH-C2 principle); snapshots mean visitors survive a DB outage; separate instance is a later cost decision |

## 11. Open founder decisions (recommendations first)

1. **Create `kiorly-provider-sites` (public, GitHub Free)?** Recommend yes (coordinator's go is enough; no spend).
2. Accept the **snapshot trade-off** (entitlement lapse and consent revocation propagate in seconds to minutes instead of per request)? Recommend yes with the P4 measurement as the gate.
3. At P7, approve removal of the old site tables after the retention window (irreversible deletion, founder-gated by policy). Not needed before P7.
4. Whether the standalone Sites subscription SKU is priced in this programme or later (hook only now). Recommend later; hook only.

No decision blocks P0 to P2 except item 1 (coordinator).

## 12. Addendum (24 Dec 2026): reconciliation with W82 (`AH-C2_FRONTEND_AND_PROVIDER_SITES_INDEPENDENCE_2026-12-24.md`)

### 12.1 Mapping
| W82 | Meaning | This design |
|---|---|---|
| G1, S5 | No Business web app; My Website, Domains, application, /pro live in the Marketplace SPA | My Website and Domains: editor SDK + embed (P2 move, P5 nav in every product). Provider application and workspace: a `business-web` host (stays Provider Services scope). S5 splits accordingly |
| G2, S3, S4 | Renderer deployed nowhere | P2 (move renderer, image, CI) then P4 (snapshot read); S4 ingress is the P4 edge step |
| G3, S1 | CLINIC_LINK booking calls the Marketplace availability handle | Adapter contract in P6, but S1 is repo independent and starts now |
| G4, S2 | Compose couples provider to platform-api | Pre-phase, workspace; also the `business-only` profile feeds the W84 test |
| S6, S7 | Flags and typed clients from provider | P1 (contracts, generated client) |
| S8 to S10 | Mobile origin, identity port, one image owner | Outside Sites scope; S9 aligns with AH-C2 and P3 |
| S11 | Marketplace-stopped scenarios | P4 drills and P5 acceptance (W84) |

### 12.2 Agreement and disagreement
Agree: G1 to G4 and their evidence; reuse the existing renderer rather than rebuild; additive steps with TEST-only scope; S1, S2, S6 to S11 are unaffected by repo choice.
Disagree on placement only. The founder rule is reuse an existing **dedicated** repo if it fits. Provider Services is not dedicated to sites: the site modules are 13 of about 45 provider modules (CODE-READ tree of `kiorly-provider-services`), the repo also runs onboarding, partners, catalogue and vertical APIs, its derived schema has 168 models it does not own (W78), and sites must keep running when Provider Services is down. Putting renderer and `business-web` there ties their deploy, DB and failure domain to it, which is exactly G4 again.

### 12.3 One final repo decision, plus bootstrap
**Decision: create `kiorly-provider-sites`** (coordinator go). **Bootstrap without the repo:** start now inside `kiorly-provider-services` as self-contained workspaces: `apps/site-renderer` (own package.json, lockfile entry, Dockerfile, CI job, healthz/readyz) and `packages/site-model`; no imports from other provider modules except through the contract package; claimed paths listed in the claims table. When the repo exists, move them with `git filter-repo` (history kept) and delete the originals in the same PR (duplicate-guard). `business-web` for the application flow follows the same rule.

### 12.4 First three PRs (start now, independent of the repo decision)
1. **Renderer image + CI build + TEST ingress route, behind `PROVIDER_SITES_ENABLED` off** (W82 S3a + S2 + S4 route; founder gate only for DNS/TLS apply). Owner: DeepSeek (image), Claude (workspace compose/Caddy).
2. **Business-owned My Website entry**: Clinic sets the My Website URL and nav item (G15) pointing at the editor; first slice of S5, hides when unavailable. Owner: Claude.
3. **CLINIC_LINK availability served by provider data** (S1): provider-local market-state decision with last-known-good cache; test with a fake Marketplace down. Owner: DeepSeek.

## 13. Addendum (24 Dec 2026, W100): bootstrap state and renderer migration sequence

Evidence labels: BUILT, FIXTURE_TESTED (repo `mshall/kiorly-provider-sites`, CI green; nothing deployed).

**State.** #1 merged (fast pipeline, workspaces). #2 (P0 contracts: snapshot v1, revocation events, `decideServe`, standalone SKU capability contract) and #3 (P1 `apps/snapshot-server` skeleton, Dockerfile) are open and green. Contracts are local to the repo; publication to `kiorly-contracts` stays P1 PR3.

**Two renderers, one direction.** W98's `apps/site-renderer` (provider-services #77) is the API-read renderer (design 6.1 `provider-sites-public` today): it renders the existing React page from the provider API. `apps/snapshot-server` is the snapshot data plane (P4 target) built on P0 contracts. They are not duplicates; the end state is one renderer here that reads snapshots.

**Migration sequence (copy-then-delete, no history rewrite).** Each step is its own PR, reversible, and keeps the duplicate-guard green (the copy and the delete never coexist in a merged state for more than one step, and the no-copies ratchet in the new repo stays 0 because the new repo only ever receives the move):
1. W98 #77 merges in provider-services (flag off, nothing deployed).
2. New repo: add `apps/site-renderer-api` as a copy of #77's `apps/site-renderer` at a recorded SHA, with its test and golden fixture, unchanged output (record the source SHA in the PR). CI here runs its tests.
3. Provider-services: delete `apps/site-renderer` and its workflow in one PR that points the runtime doc and `deploy-kx-test-sites.yml` to the image built from this repo (the image owner moves; one deploy-owner at a time).
4. Marketplace copy removal (W82 S3) follows #77 as already planned.
5. P4: switch the renderer from API-read to snapshot read inside this repo (feature switch kept one phase); `apps/site-renderer-api` is deleted after the switch is proven on TEST.
Shared files rule: nobody edits `apps/site-renderer` in provider-services between steps 2 and 3 (freeze noted in the mailbox).

**Pinned behaviours (tests):** propagation targets 60 s / 10 s as `propagationCompliant`; a revocation always wins over the 24 h stale window; no previous tenant content after domain reassignment (host, binding epoch); fail closed on unknown authorization, consent, binding or clock.
**Open for P4 (R1):** what to serve when the revocation source itself is unreachable. The skeleton answers 503 (fail closed); node-local retention of received revocations plus a measured bound is the alternative that keeps visitors served during a control-plane outage.
