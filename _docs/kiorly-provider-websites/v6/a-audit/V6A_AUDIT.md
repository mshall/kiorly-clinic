# V6-A audit: provider websites, booking and profile today (six products)

Lane V6-A, section 02 of `KIORLY_PROVIDER_WEBSITES_06`. Read-only code audit, 18 Dec 2026. No application code was changed.
Evidence labels: BUILT (code present in the read tree), FIXTURE_TESTED (a test exists in the tree; not re-run here), UNVERIFIED (not checked or not checkable from code), BLOCKED. Nothing here is DEPLOYED_TEST or VERIFIED_TEST: no hosted run was made in this lane.

Trees read: Clinic `origin/main` at `161d87c9`; Pharmacy `df7be42`, Lab `f547e20`, Dental `0f067a7`, Radiology `0d91719` (read-only snapshots dated 17 Dec 2026, so merges after that are not seen: re-check before building). The Domains 05 predecessor state was not checked in this lane (UNVERIFIED). Sensitive or operational findings are kept in the private findings folder and cited here by ID only (V6A-P01..).

## 1. What exists per product

| Product | Public page that shows information | Public action that starts something | Action that completes a transaction | Staff controls |
|---|---|---|---|---|
| Clinic | `/b/:slug` booking page (clinic header, doctors, directions, phone) via `public/booking-pages/:slug`; `/p/:slug` branded Passport page (services, prices, hours, optional booking button, widget origins) behind `clinic.passport_portal_v1` (launch-locked, OFF) | Book button on `/b/:slug` is a link to the Marketplace canonical URL or widget origin; booking button on `/p/:slug` is a registered-host link | Not on the Clinic site itself. Booking completes in the Marketplace booking flow, then lands as an appointment (FIXTURE_TESTED, `kx04-marketplace-booking`) | Booking slug edit and link/QR tools (Growth page, `public-profile-card`), portal draft/publish/unpublish API and page (`passport-portal`); no site builder, no preview/revision/rollback |
| Pharmacy | `/p/:slug` portal profile (flag `pharmacy.passport_portal`, launch-locked) | Public storefront `public/storefront/:branchId`: OTC catalogue (non-Rx, non-controlled, priced, in stock) and `POST orders` (flag `pharmacy.storefront`, launch-locked OFF, counsel gate) | Order is created as `NEW`, pay at counter at collection; staff `storefront/orders` queue moves NEW to READY to COLLECTED or CANCELLED. No online payment, no delivery, no Rx request, no stock reservation seen at order time | Orders queue page (`/storefront`). No storefront/site editor found in the web app |
| Lab | `/s/:slug` public storefront page (tests, specimen, fasting, prep, price) and `/p/:slug` portal (flag `lab.passport_portal`, launch-locked) | `POST public/storefront/:slug/bookings` (test codes, optional home collection, date), rate limited | Request is created `REQUESTED` with a reference and a public status endpoint; staff confirm creates a real order (source STOREFRONT, policy checks), or decline; unconfirmed requests expire. No online payment | Full storefront editor (`PUT storefront`: slug, name, colour, tests, terms, enabled, booking enabled) plus bookings inbox with confirm/decline. No preview, revisions or rollback |
| Dental | `/p/:slug` rendered HTML and `v1/public/portal/:slug` JSON (name, services with price, hours, directions, contact), flag `dental.passport_portal` launch-locked, only for an activated practice | QR sources, referrer links `/v1/public/referrals/...`, pre-arrival check-in `/v1/public/checkin/:org` | Public pay links `/v1/public/pay-links/:org/:token` (start payment). No public appointment request or booking found | Portal save/publish/unpublish/QR API (`/v1/passport-portal/*`); no staff web editor found by search (UNVERIFIED) |
| Radiology | `/p/:slug` portal and `public/portal/:slug` (flag `radiology.passport_portal_v1`, launch-locked OFF); public report verify and shared-report pages | Referrer public pages (`public/referrer` claim, sign-in, config), public check-in | Referrer flow and partner booking API exist (hold, create booking), but no patient-facing public booking from the site found. Report share opens by token | Portal API (`getPortal/upsertPortal/setPortalStatus`); web editor not found (UNVERIFIED) |
| Nursing | No dedicated public page. `public/nurse/edition`, `plans`, `signup/complete` serve the edition signup only | Care-plan request from Marketplace intake (`nurse.care_plans`, Contracts `CarePlanRequest`), with address, coverage and out-of-area exceptions handled server side | Request becomes a care plan / visit plan in the nurse inbox (`requests-inbox-page`); assignment, replacement, shifts exist (FIXTURE_TESTED `kn03`, `visit-plans`) | Nurse staff app pages (requests inbox, dispatch, services, availability zones). No public Nursing template, route or editor |

Findings in one line each:
- The only complete public-to-staff chain on the provider's own site today is Lab (request, staff confirm, order). Pharmacy has the chain for OTC collection only, flag off. Everything else hands off to Marketplace or to the Passport page, which is informational.
- No product has "My Website": no preview, change comparison, revision history, rollback, scheduled publish, template choice, page/section editing, or domain management inside the product. Portal draft/publish/unpublish exists in Clinic, Dental, Radiology (API) and Lab (portal controller).
- Clinic `/b/:slug` fails the "useful when Marketplace is disabled" rule: its Book action has no standalone path.
- Nursing is a Clinic edition; its patient entry is Marketplace-only.
- Every portal page is launch-locked OFF. Actual effective flag state per hosted service is UNVERIFIED.
- `/p/:slug` is the Passport page in all five product apps; the Clinic web router also reserves `/b/:slug`, `/s/:slug` (Lab), `/q/:code`, `/r/:token`, `/pay/:token`, `/f/:token` etc. Namespace plan for multi-product sites must respect these.

## 2. Required matrix rows (section 02)

| Row | Status today |
|---|---|
| Standalone operation | Lab storefront, Pharmacy OTC storefront, Dental pay link, Radiology report share work without Marketplace; Clinic and Nursing booking need Marketplace (BUILT) |
| Connected operation | Clinic and Nursing via Marketplace booking and care-plan intake; Passport sign-in redeem in Dental/Radiology (BUILT) |
| Branch variants | Pharmacy storefront is per branch id; Lab storefront is per organisation; Clinic page is per clinic; portal profiles are per organisation. No per-branch site model (gap) |
| Department vs independent radiology | Radiology app is a separate product with its own portal; the Clinic has radiology referrals pages only. No department-branded site, no effective-branding resolution (gap) |
| Public vs authenticated routes | Public: `/b`, `/p`, `/s`, token pages (`/r /f /pay /check-in /form /rx /lab-order`). Authenticated patient area is separate (Passport portal pages); `/patient` path not present (gap) |
| Multi-product sites | None. Host-to-site mapping, shared site model and cross-product navigation absent (gap, domain capability) |

## 3. Acceptance A01-A12 mapped to evidence (current state)

Legend per cell: Y = capability exists in code, P = partial, N = absent. All are BUILT/UNVERIFIED at most; none is hosted-verified.

| A | Requirement | Clinic | Pharmacy | Lab | Dental | Radiology | Nursing | Gap type |
|---|---|---|---|---|---|---|---|---|
| A01 | Configure, preview, publish, edit, roll back, unpublish; roles denied via API | P (publish/unpublish, roles on API; no preview/rollback) | N | P (editor, enabled flag; no preview/rollback) | P (API only) | P (API only) | N | Missing domain capability (shared engine) |
| A02 | Guest, Passport holder, delegate, manual alternative, unverified claimant | P (Marketplace flow) | P (guest name + phone only) | P (guest request) | N | N | P (Marketplace) | Per product plus shared handoff |
| A03 | CTA completes correct journey into branch worklist and patient view | P (via Marketplace) | P (OTC collect only; no patient status view) | Y request to order; status by reference | N | N | P | Wire existing flows |
| A04 | Race for last capacity or stock | P (slot holds in Marketplace) | N (no reservation at order, no proof vs POS) | N | N | P (booking holds exist) | N | Missing capability |
| A05 | Failed payment, late callback, replay, refund | N on site | N (no online payment) | N | P (pay links) | P (Pay flag off) | N | Missing capability |
| A06 | Subdomain, custom alias, legacy `/p/`, Marketplace route, attribution | P (slug page, Passport page, link attribution `s=`/signed touch) | P | P | P | P | N | Depends on Domains 05 (UNVERIFIED) |
| A07 | Entitlement, flag, suspended product, unpublished draft, mixed org, effective flags report | P (drafts return the same 404 as unknown slug) | P | P | P | P | N | Needs hosted flag report |
| A08 | RTL, four locales, a11y, guides | P (ar/en strings in portal, locale switch; fr/es UNVERIFIED) | UNVERIFIED | UNVERIFIED | P (locale pick) | P (i18n folder) | N | Needs test pass |
| A09 | Cache invalidation, isolation, stale price, broken integration | P (public page cacheable 60 s, tracked visits no-store) | P (live price lookup at order) | P (no-store) | P | P | N | Needs engine-level invalidation |
| A10 | Performance P75 targets | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | N | Needs measurement |
| A11 | One six-product org and six single-product providers; reconcile | N | N | N | N | N | N | Missing domain capability |
| A12 | Automated guards: placeholder CTA, unregistered module, translation, inbox integration, cross-tenant | P (tenant isolation tests exist, none for sites) | N | N | N | N | N | New checks required |

## 4. Gap list for the build lanes (owner, repo, path, test, rollback)

Owner column is the lane that should take it; rollback for every item is "flag stays OFF / additive migration only".

| ID | Gap | Repo and path to start | Owner lane | Acceptance test to add | Risk |
|---|---|---|---|---|---|
| G01 | Shared site model, publish/revision/rollback engine, host-to-site map | new shared package (not forced into one product) | V6 engine | A01, A06, A12 | High (cross-product contract) |
| G02 | "My Website" nav entry and editor in each product | each product web app | V6 per product | A01 | Medium |
| G03 | Clinic standalone booking (no Marketplace dependency) | Clinic `apps/api/src/marketplace/clinic-booking-page.service.ts`, `apps/web/src/features/kiorly/public-booking-page.tsx` | V6 Clinic | A03, A04 | High |
| G04 | Pharmacy: reservation, Rx request path, delivery, payment states, receipt | Pharmacy `apps/api/src/modules/storefront/` | V6 Pharmacy | A03, A04, A05 | High (regulatory gate NH-PH-004) |
| G05 | Lab: payment, patient status page, branch variants | Lab `apps/api/src/modules/storefront/` | V6 Lab | A03, A05 | Medium |
| G06 | Dental: public appointment request, plan/consent views | Dental `apps/dental-api/src/` | V6 Dental | A03 | Medium |
| G07 | Radiology: public request with referral/insurance upload, department vs center branding | Radiology `apps/api/src/passport-portal/`, referrals | V6 Radiology | A03 | High |
| G08 | Nursing template, route, editor, visit request | Clinic `apps/api/src/nurse/`, `apps/web/src/features/nurse/` | V6 Nursing | A03 | Medium |
| G09 | Multi-product org site and route namespace | new engine plus all products | V6 engine | A11 | High |
| G10 | Measurement without medical detail in tracking | Clinic `growth/provider-links` as base | V6 engine | A12 | Medium |
| G11 | Hosted verification of effective flags and builds per service | AWS TEST workflows | V6 release | A07, A10 | Low |

Sensitive or operational notes for these gaps are in the private folder (V6A-P01..). Matrix rows in this document use only generic capability statements.

## 5. Not covered / next checks
- Hosted TEST state of any flag, build id, or Domains 05 dependency: UNVERIFIED.
- Pharmacy, Lab, Dental, Radiology staff web editors for portals: only API controllers confirmed; a web search found none for Dental, Radiology, Pharmacy (UNVERIFIED, may sit in framework or newer commits).
- Snapshots are from 17 Dec 2026; re-diff before any build starts.
