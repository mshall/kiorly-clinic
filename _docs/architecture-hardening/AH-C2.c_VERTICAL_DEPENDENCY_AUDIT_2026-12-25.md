# AH-C2.c: vertical dependency re-audit, `CLINIC_LINK` single-direction check, ranked gap list and PR plan (W122, 25 Dec 2026)

Read-only audit by W122 (Claude). Docs only: no product code, no deploy, no cloud call, no database or host contacted, no TEST measurement. Public repo: no secrets, ids, hosts or IPs; sensitive items are in `_private-findings` and cited by name only.

Founder decisions served (24 Dec 2026): **(5)** the Marketplace backend dependencies of Clinic and Nursing booking are P0 product-independence gaps, so audit every vertical for equivalent hidden dependencies in frontend, authentication, booking, payment, notification, rendering and data; **(6)** failure isolation proved by automated drills with E2E evidence.

This is a **delta audit** on top of W103 `PROVIDER_SITES_VERTICAL_DEPENDENCY_AUDIT_2026-12-24.md` (register D01..D22, matrix, drills FD-01..FD-10, first-PR plan). Not repeated here: its method, drill design and evidence format. What this document adds: (a) what changed since W103 and which D-items are closed, partial or open at today's heads; (b) the Clinic `CLINIC_LINK` single-direction rule checked line by line against the merged `DIRECT_SITE` API; (c) six new findings (N-1..N-6); (d) one ranked gap list with owners; (e) a PR plan in merge order.

Evidence labels: **CODE-READ** (file read at the head named, nothing executed), **UNVERIFIED** (not read or not provable from code). Nothing here is FIXTURE_TESTED, DEPLOYED or VERIFIED by W122. Priority: **P0** = real runtime, data, auth, deployment or critical-workflow dependency that stops standalone operation; **P1** = degrades or couples a module but the core flow stays up; **P2** = naming, option or later.

Heads read (read through `gh api` raw files and a read-only tarball export under the session scratchpad, deleted afterwards; no clone): Clinic `origin/main` `bd3bb2d5` (local worktree), provider-services `50821489`, backend-components `01370e46`, Marketplace `e4bec015` (only to confirm what is served; not audited), Pharmacy `2a553b7`, Lab `3e3f15c`, Radiology `0e9ceb2`, Dental `7cf6364`, business-mobile `1d8c3cc`, provider-sites `3c52973`.

## 0. Headline

| # | Finding | Label |
|---|---|---|
| 1 | **The Clinic direct path is still gated by a Marketplace listing (P0, N-1).** W104's merged `/direct/v1` API forces the source to `CLINIC_LINK` and has its own credential, allowlist and flag, but it calls the unchanged `MarketplaceApiService.listSlots`, `SlotHoldService.createHold` and `MarketplaceBookingService.createBooking`. Those call `resolveTenantForMarketplaceClinic` (needs a LIVE or PAUSED `MarketplaceListing`) and `assertListingBookable` (needs LIVE). A clinic that never listed on the Marketplace, or paused its listing, gets 403 `MARKETPLACE_LISTING_REQUIRED` or `MARKETPLACE_LISTING_PAUSED` on its own site. W104's integration test creates a LIVE listing first, so the test does not exercise the gap. W103 requirement C-1 is therefore **not met**. | CODE-READ |
| 2 | **D01 is closed in provider-services.** `BookingService` skips `availability.assertBookingOpen` when the channel is `CLINIC_LINK` in both `createIntent` and `confirmLocked` (`PS:booking/booking.service.ts:241`, `:369`). **D12 is partly closed**: `/professional/me/roles` now tolerates missing Marketplace reads (PR #81, `PS:professional/inbox.service.ts:45-50`). | CODE-READ |
| 3 | **Everything else in the W103 P0 set is unchanged**: the partner registry still reads and writes the Marketplace-owned `partnerRegistration` table (D10, blocks Pharmacy, Lab, Radiology and Nurse-lab), the Business UI and site rendering are still not hosted independently (D15..D17), and the control-plane snapshot is still served by Marketplace-zone code (AH-C4). | CODE-READ |
| 4 | **The `CLINIC_LINK` single-direction rule holds in five of seven checks and fails in two** (section 3): the Clinic never calls a provider site, never charges commission for the channel, and only reports to the Marketplace asynchronously through the outbox; it still requires a Marketplace listing (N-1) and offers direct sites only the slots opened to the Marketplace channel (N-2). | CODE-READ |
| 5 | **Verticals do not depend on each other directly.** No Business product holds a client, URL or import for another product (Clinic has no Lab, Pharmacy or Radiology client; the one optional Lab to Clinic callback is flag-gated, section 4.4). All inter-vertical traffic is hub-and-spoke through Kiorly (outbox, signed inbound, partner registry), so the hub is the dependency, not the peer. | CODE-READ |
| 6 | **The five standalone-capable verticals are confirmed standalone at the product level.** Pharmacy and Lab have a per-tenant `STANDALONE` mode that refuses integration routes and contacts no external service (`RequiresIntegrationGuard`); the workspace gate never blocks on a slow or failing service; Radiology and Dental pay models are `STANDALONE` or `MARKETPLACE`. The coupling is in provider-services, the bridge, the hosting of the Business UI, and the control plane. | CODE-READ |
| 7 | Ranked gap list: **4 P0, 8 P1, 4 P2** (section 6). The first three PRs are additive, reversible and need no founder gate. | CODE-READ |

## 1. Method and limits

1. Re-read at current heads every file W103 cited for D01, D02, D03, D07, D08, D09, D10, D12, D13, D14 and the Business app entry; read the merged `direct-site` module (`CL:direct-site/*`) and what it delegates to; read the Clinic marketplace guard families, the outbox target logic and slot channel logic; grepped Pharmacy, Lab, Radiology, Dental and business-mobile sources for Marketplace, platform, identity, workspace, pay and sibling-product coupling and read the files that matched on the auth, booking, payment, notification and data paths.
2. `CL:` = Clinic `apps/api/src/`, `PS:` = provider-services `apps/api/src/`, `BC:` = backend-components `src/`.
3. Not done: no execution, no browser, no live or TEST call, no database access. Where a result depends on whether a TEST port is remote (notify, Pay, owner reads) it stays UNVERIFIED (W84 B8 still open). Cells marked "none found" mean none found in the paths listed in section 1.1, not a proof of absence. Physiotherapy and the Nursing staff UI were read at code level only. Pharmacy payment internals and the Radiology outbound partner client were not opened.

## 2. W103 register: status at today's heads

| ID | W103 item | W103 pri | Status now | Evidence |
|---|---|---|---|---|
| D01 | `CLINIC_LINK` still calls Marketplace `availability.assertBookingOpen` | P0 | **CLOSED** (code); behaviour with the Marketplace stopped is UNVERIFIED until FD-03 runs | `PS:booking/booking.service.ts:241`, `:369` |
| D02 | Clinic listing gate on slots, holds, bookings, reschedule | P0 | **OPEN** and now sharper: it also covers the new `/direct/v1` routes (N-1) | `CL:marketplace/marketplace-access.service.ts:10-37`, called from `marketplace-api.service.ts:45,70,117-118`, `slot-hold.service.ts:41-42`, `marketplace-booking.service.ts:150-151`, `:604` |
| D03 | Clinic client scope only `MARKETPLACE` | P1 | **PARTLY CLOSED**: `DIRECT_SITE` scope, allowlist, `/direct/v1` built and merged, flag `clinic.direct_site_api_v1` launch-locked OFF; **no consumer yet** on the provider side (N-3) | `CL:direct-site/*`, `_docs/flags/FLAG_INVENTORY.md:42` |
| D04 | `IdentityMapping` and `PatientProfile` in the PLATFORM database from site backends | P1 | OPEN (unchanged) | `PS:provider-site-clinic/marketplace-clinic-backend.ts:29-30`, `:93`, `:148` |
| D05 | In-process Pay on the PLATFORM database | P1 | OPEN, tracked by AH-C1 (ADR-215 proposed: provider service is the single Pay owner; PR-7 facade not started) | `PS:provider-site-clinic/marketplace-clinic-backend.ts:134`; ADR-215 |
| D06 | Notification path (embedded or remote notify) | P1 | OPEN, UNVERIFIED (W84 B8) | not provable from code |
| D07 | `trust` handle hard-injected in home care | P1 | OPEN | `PS:homecare/homecare.controller.ts:60`, `:100`; handle `deny` in `marketplace-handles.ts` |
| D08 | `feedback` handle hard-injected in reviews guard | P1 | OPEN | `PS:professional/review-guard.service.ts:10` |
| D09 | Lab report relay and Clinic released documents read `sharedRecord` | P1 | OPEN | `PS:provider-site-clinic/marketplace-clinic-backend.ts:142` |
| D10 | Partner registry in the Marketplace-owned `partnerRegistration` table | **P0** | **OPEN** | `BC:partners/partners.service.ts:42-70` (`conn`, `webhookAuth`, `webhookTarget`, `list`, `upsert` all go through `marketplaceAccess.partnerRegistration()`; the refusing stub answers before the env default is reached) |
| D11 | `verticalBooking` is Marketplace-channel state | P1/P2 | by design, unchanged | `PS:verticals/*` |
| D12 | Workspace role discovery fails as a whole | **P0** | **PARTLY CLOSED**: roles answer with `[]` for Surgical and Travel when the Marketplace is down; the facility scope helpers still read `surgicalActorScope`, `travelAgencyMember`, `travelAgreement` unguarded (P2 now, N-6) | `PS:professional/inbox.service.ts:45-51`; `PS:professional/organization.service.ts:53`, `:113`, `:122`; `access.service.ts:21` |
| D13 | Dental site reads Marketplace `review` rows | P1 | OPEN | `PS:provider-site-dental/marketplace-dental-backend.ts:45` |
| D14 | Widget policy reads Marketplace `growthConfigVersion` | P1 | OPEN | `PS:widget/widget-policy.service.ts:35` |
| D15 | Business web is a route set of the Marketplace SPA; product UIs deep-link to it | **P0** | **OPEN**: Pharmacy, Lab, Radiology and Dental web builds still take `VITE_MY_WEBSITE_URL` as a build argument; Clinic web still has no entry | each product `apps/web*/Dockerfile`, `deploy-kx-test.yml` |
| D16 | Public sites not deployed | **P0** | **PARTLY ADVANCED**: provider-services has a deployable renderer and patient journey page (V6 B12R, switches OFF) and provider-sites has `snapshot-server`; nothing proves a hosted deployment | provider-services commits `c426dddd`, `50821489`; provider-sites `apps/snapshot-server` |
| D17 | Compose couples the provider service to the Marketplace API | **P0** | UNVERIFIED unchanged (not re-read) | W82 G4, W84 B7 |
| D18 | UI flags from Marketplace `/flags/effective` | P1 | UNVERIFIED unchanged | W82 W15 |
| D19 | Clinic outbox target by environment | P2 | confirmed fail-safe: undelivered events wait, bounded retries (section 3, check 5) | `CL:messaging/outbox-delivery.service.ts:64-72`, `outbox-event-types.ts:101-109` |
| D20 | Passport sign-in own IdP; guests on sites use PLATFORM profile | P2 | unchanged | W82 W14 |
| D21 | Physiotherapy has no site adapter | P2 | unchanged; physio is a Clinic pack so it inherits N-1, N-2 | `CL:clinical/clinical-default-form-templates.ts` |
| D22 | Names: `marketplace-*` classes and routes | P2 | unchanged; widened (N-5) | various |

## 3. `CLINIC_LINK` single-direction rule, checked

**Rule as audited.** A booking on the clinic's own channel flows one way: provider site to Clinic. The Clinic is the single source of truth for schedule, capacity and the booking record. The Marketplace may *observe* a `CLINIC_LINK` booking afterwards (asynchronous event) but must never gate it, price it, or be called synchronously on its path, and the Clinic must never call back into a provider site.

| # | Check | Verdict | Evidence (CODE-READ) |
|---|---|---|---|
| R1 | The Clinic never calls a provider site or provider-services | **HOLDS** | No provider-services or site URL, client or env in `apps/api/src` outside the inbound `direct-site` module (grep) |
| R2 | The source is forced server-side to `CLINIC_LINK`, whatever the body says | **HOLDS** | `CL:direct-site/direct-site.service.ts` `confirmBooking` drops `channel`, `acquisition`, `lt`, `sponsoredDiscount`, `attribution` and sets `DIRECT_SITE_CHANNEL` |
| R3 | The channel is never commissioned | **HOLDS** | `CL:appointments/booking-attribution.ts:27`; `CL:kiorly/commission-decision.ts:48`; evidence calls to the Marketplace happen only in the commission-dispute path (`CL:kiorly/commission-dispute.service.ts:201`), not in booking |
| R4 | No synchronous Marketplace call on the booking path | **HOLDS** | Booking path: slot engine, hold, appointment create, outbox enqueue, best-effort web push to the clinician (`.catch(() => undefined)`). Marketplace-bound calls elsewhere go through `breakerFetch` with timeouts (`CL:marketplace/marketplace-circuit.ts`) |
| R5 | The Marketplace observes asynchronously and a down Marketplace never fails the booking | **HOLDS, with one privacy note** | Appointment events are enqueued with the default target `KIORLY` (`CL:messaging/outbox-event.service.ts:36`), delivered by the dispatcher with `OUTBOX_DISPATCH_MAX_ATTEMPTS = 8`; with no URL configured identity events wait PENDING. Note: the payload carries `bookingSource` and ids, and direct-site bookings are reported to the Marketplace webhook like any other booking (N-4) |
| R6 | The Clinic does not require the Marketplace to authorise the booking | **FAILS** | N-1: `assertListingBookable` and `resolveTenantForMarketplaceClinic` on every direct route |
| R7 | The Clinic offers a direct site the clinic's own schedule | **FAILS (partly)** | N-2: direct slots are computed with `SLOT_CHANNEL.MARKETPLACE` (`CL:marketplace/marketplace-api.service.ts:78`), so only `marketplaceBookable` appointment types, the Marketplace notice and horizon rules (`CL:scheduling/slot-engine.ts:138-148`) and the Marketplace daily cap (default 20, `CL:scheduling/slot.service.ts:111`) apply. The cap counts only Marketplace-sourced bookings (`slot.service.ts:376`), so direct bookings do not consume it, but a clinic that closed a type to the Marketplace also closes it to its own site |

**Verdict:** the rule is respected for ownership, source and money; it is not yet respected for authorisation (R6) and schedule (R7). Both are in the Clinic repo and both are one additive change (G-01, G-05).

## 4. New findings

### 4.1 N-1 Direct API reuses the Marketplace listing gate (P0, Clinic, Nursing, Physio)
Delegated services (`CL:direct-site/direct-site.service.ts` calls `api.listSlots`, `holds.createHold`, `bookings.createBooking`) all start with the listing checks of `MarketplaceAccessService`. The direct service authorises first (allowlist, flag) and then falls into the Marketplace code. `CL:direct-site/w104-direct-site.integration.test.ts:99` creates a LIVE `MarketplaceListing` for the fixture clinic, so the suite passes while the standalone case (no listing) is untested. Cancel, reschedule and read-back are not in `/direct/v1` at all (four routes: slots, hold, release hold, booking), so C-4 of W103 is also open; the provider-side `KiorlyClient` has cancel and read on `/marketplace/v1` only.

### 4.2 N-2 Direct slots use the Marketplace slot channel (P1, Clinic, Nursing, Physio)
`SLOT_CHANNEL` has two values, `INTERNAL` and `MARKETPLACE` (`CL:scheduling/slot-channel.ts`). The Clinic's own booking page and the direct API need a third meaning ("own channel"): the clinic's own working hours and types, the clinic's own notice and horizon, no Marketplace cap.

### 4.3 N-3 `DIRECT_SITE` has no consumer (P1, provider-services and backend-components)
`BC:kiorly-link/kiorly.client.ts` signs and sends only to the `/marketplace/v1` path family (slots, holds, bookings, cancel, waitlist, care plan, staff phone match). No `/direct/v1` method, no second credential, no base path switch. `PS:provider-site-clinic/marketplace-clinic-backend.ts` therefore cannot use the new API even when the flag is on. The Clinic flag is launch-locked and stays OFF by design; the consumer must be built behind its own switch so both can ship dark.

### 4.4 N-4 Hub-and-spoke is the only inter-vertical path, and its credential family is `MARKETPLACE` (P1)
- Clinic has no Lab, Pharmacy or Radiology client. Clinical orders leave through the outbox (`LabOrderIssued` and others) to the `KIORLY` target and are relayed by provider-services, which finds the vertical host and key in the partner registry (D10).
- Inbound product flows to the Clinic (lab results and critical escalation, eRx, imports, referral links, billing subscriptions, plans, markets, provider verification, Nurse `vertical/v1`) sit behind `MarketplaceAuthGuard`, which requires scope `MARKETPLACE` (`CL:marketplace/marketplace-lab-events.controller.ts:11-13` and the controller list in the Clinic). Lab can post events straight to the ordering Clinic only when `LAB_CLINIC_EVENTS=on` and the clinic issued a callback (Lab `outbox.service.ts`, `admin.service.ts:255-275`); even then it signs as a `MARKETPLACE` client to a `/marketplace/v1/lab-order-documents/events` path.
- Consequence: the **hub** (Kiorly relay plus partner registry) and a **credential family named after one product** carry safety-relevant traffic such as `LabCriticalEscalated`. With the Marketplace stopped, results reach the Clinic only through the optional direct callback. This is not a defect of the peers, it is a missing neutral hub contract. Clinical-safety review is needed before any change (healthcare plugin advisory only, UNVERIFIED, per the Specialist Review Policy).

### 4.5 N-5 Marketplace naming on non-Marketplace flows (P2)
Routes `marketplace/v1/*`, guard `MarketplaceAuthGuard`, classes `MarketplaceClinicBackend`, `MarketplaceLabEventsController`, `MarketplaceLabOrderSync`, `PLATFORM_API` documented as "Kiorly marketplace backend" in business-mobile. One legacy-brand env alias exists in business-mobile (exact name in the private note). Rename only after G-01..G-03 land, with additive aliases (rename ledger).

### 4.6 N-6 Facility scope helpers still read Marketplace-owned tables (P2)
After the D12 fix the remaining unguarded reads are in hospital and travel features (`facilitiesOf`, `assertFacility`, `maySchedule`, `mayAnswer`, `travelAgreement`). They are not on any Business vertical's core path, so they fall to P2, but they still answer 503 `ZONE_READ_UNAVAILABLE` instead of a clean "section unavailable".

## 5. Matrix: vertical by path (status at today's heads)

Cell = priority and register ids. "none" = none found. Differences from W103 are in **bold**.

| Vertical | Frontend | Auth | Booking / availability | Payment | Notification | Rendering | Data |
|---|---|---|---|---|---|---|---|
| **Clinic** | P0 D15 (no Business entry) | P2 D20 | **P0 N-1** (listing gate), P1 N-2, **D01 closed**, P1 N-3 | P1 D05 | P1 D06; outbox async confirmed (R5) | P0 D16 (code advanced, not hosted) | P1 D04; schedule owned by Clinic: none |
| **Nursing** | P0 D15 | P2 D20 | site availability from provider-owned data: none; home visits through Clinic Nurse inherit **P0 N-1**, P1 N-2; P1 D07 | P1 D05 | P1 D06 | P0 D16 | P1 D04; P1 N-4 (`vertical/v1` is `MARKETPLACE` scope) |
| **Pharmacy** | P0 D15 (`VITE_MY_WEBSITE_URL`) | none: own sign-in, `STANDALONE` tenant mode, workspace gate never blocks | **P0 D10** (partner host and key from the Marketplace table) | P1 D05 (Kiorly Pay is the only real provider; `mock` otherwise) | none found in adapter; Rx recheck is limited to Marketplace-origin orders by design (P2) | P0 D16 | P0 via D10; P1 N-4 (eRx relay) |
| **Lab** | P0 D15 | P2 (default method asks own DB whether a tenant is linked) | **P0 D10**; P1 D09 | P1 D05 (Pay mirror tables) | P1 D06 | P0 D16 | P1 D04, D09; **P1 N-4** (critical escalation path) |
| **Dental** | P0 D15 | none: Passport issuer and own JWKS | none: reaches the product by environment; P1 D13 | none in adapter; product model `STANDALONE` or `MARKETPLACE` | none | P0 D16 | P1 D04, D13; plans and billing doors are inbound only (P2) |
| **Radiology** | P0 D15 | none | **P0 D10** | none: site uses `MockPaymentReference`; product model `STANDALONE` or `MARKETPLACE` | none | P0 D16; P2 D22 | P0 via D10 |
| **Physiotherapy** | P2 D21 | inherits P2 D20 | inherits **P0 N-1**, P1 N-2 | inherits P1 D05 | inherits P1 D06 | P2 D21 | inherits P1 D04 |
| **Business app** (web and mobile) | P0 D15; P1 D18 | P2 D20 | **D12 now P1/P2**: roles answer partially; P1 D08 | P1 (finance page carries AH-C1 gap) | none | P0 D16 | P1 D04; P2 D11 |

Reading: the number of P0 cells fell where D01 and D12 landed; Clinic, Nursing and Physiotherapy stay P0 on booking because of N-1, and Pharmacy, Lab and Radiology stay P0 on booking because of D10. Dental remains the cleanest vertical.

## 6. Ranked gap list

Owner key: **DS** = DeepSeek (code lane), **CL** = Claude (design, review, contract, workspace config), **W104** = Clinic direct-site author (follow-up), **F** = founder gate. Every Clinic code PR carries `[skip ci]` in the squash title and ships only through the deploy workflow with coordinator authorisation.

| Rank | Gap | Pri | Verticals | Owner | Smallest reversible PR | Closes drills |
|---|---|---|---|---|---|---|
| 1 | **G-01** (N-1, D02) Direct API requires a Marketplace listing | P0 | Clinic, Nursing, Physio | DS code, CL review (W104 follow-up) | Clinic: `MarketplaceAccessService.resolveTenantForDirectClinic(clinicId, clinicianId)` and `assertDirectBookable(clinicId, clinicianId)` (clinician active, clinic active, booking page slug resolves when sent); an optional `access: 'MARKETPLACE' \| 'DIRECT'` argument on `MarketplaceApiService.listSlots`, `SlotHoldService.createHold`, `MarketplaceBookingService.createBooking` (default `MARKETPLACE`, so `/marketplace/v1` is byte-identical); `DirectSiteService` passes `DIRECT`. Test: the W104 integration suite with **no** `MarketplaceListing` row, plus a paused-listing clinic that still takes direct bookings | FD-03 booking half |
| 2 | **G-02** (D10) Partner registry in a Marketplace-owned table | P0 | Pharmacy, Lab, Radiology, Nurse-lab | DS, CL (placement decision with WS9 owner) | backend-components: `PartnerRegistry` reads a provider-owned `PartnerRegistration` first and falls back to the Marketplace view; idempotent backfill; admin writes go to the provider table; the registry env default stays for local dev | FD-03, FD-07 |
| 3 | **G-03** (D15, D16, D17) Hosting of Business UI, renderer and compose coupling | P0 | all | DS (code), CL (ingress, Passport client, pipeline) | W82 S5 PR 1 (new `business-web` app beside the old route), renderer hosting under AH-PS P2, compose profile `business-only` (W82 S2); no removal | FD-01, FD-02, FD-05 |
| 4 | **G-04** (AH-C4) Control plane served from the Marketplace process | P0 (bounded 24 h; launch-locked flags, including `clinic.direct_site_api_v1`, close) | all | DS (#500, #501 in review), CL (hosting decision) | Merge AH-C4 G9 and G6 PRs (#500, #501); host the snapshot origin outside the Marketplace role (AH-C4 G1) | FD-05, FD-06 |
| 5 | **G-05** (N-2) No own-channel slot semantics | P1 | Clinic, Nursing, Physio | DS | Clinic: third `SLOT_CHANNEL.OWN`; engine applies the clinic's own working hours and types without the Marketplace cap, notice and `marketplaceBookable`; `DirectSiteService` and the clinic booking page use it | none (behaviour test) |
| 6 | **G-06** (N-3, W103 C-3..C-6) Provider-side direct consumer and the missing read, cancel, reschedule and capability routes | P1 | Clinic, Nursing, Physio | DS, W104 | backend-components `KiorlyClient.direct*` methods and a second credential, behind a new switch (default OFF); Clinic `GET`, cancel, reschedule and `availability-status` on `/direct/v1`; documented error codes `DIRECT_BOOKING_DISABLED`, `CLINIC_PAUSED` | FD-08 |
| 7 | **G-07** (D07, D08, D09, D13, D14) Optional modules hard-wired to Marketplace handles and tables | P1 | Nursing, Business app, Lab, Clinic, Dental | DS | one-file `@Optional()` and `degraded()` PRs: homecare `trust`, review guard `feedback`, `sharedRecord` reads, Dental reviews, widget policy fallback to a provider-owned registration | FD-07, FD-08 |
| 8 | **G-08** (N-4) Neutral hub contract and credential family for inter-vertical traffic, including critical results | P1 | Clinic, Lab, Pharmacy, Nursing | CL (design), DS (build), clinical review before change | design: a product-neutral signed scope name accepted beside `MARKETPLACE` on the inbound families; Lab critical escalation direct to Clinic as a documented standalone path; drill that a critical result still arrives with the Marketplace stopped. No behaviour change in the first PR | FD-03 (new assertion) |
| 9 | **G-09** (D05, D06) Pay and notification owner ports | P1 | Clinic, Nursing, Pharmacy, Lab, Radiology | DS (W26 lane, AH-C1 PR-7), CL (W84 B8 proof) | consume the owner port facade; add the messaging-sink-down drill (FD-10) so a sink outage queues and delivers once | FD-08, FD-10 |
| 10 | **G-10** (D04) Identity and profile rows in the PLATFORM database | P1 | Clinic, Nursing, Lab, Dental | DS | one `SiteIdentityPort` with the current Prisma implementation behind it (no behaviour change) | none |
| 11 | **G-11** (D18) UI flags fail-open from the Marketplace | P1 | all | DS | W82 S6 provider flag snapshot consumer | FD-05 |
| 12 | **G-12** (N-4 note, R5) Direct bookings reported to the Marketplace webhook by default | P1 (privacy) | Clinic, Nursing, Physio | CL (policy), DS | decide data minimisation: for `DIRECT_SITE` origin send a reduced event or none; privacy review needed (GDPR plugin advisory only, UNVERIFIED) | none |
| 13 | **G-13** (N-6, D12 rest) Facility scope reads | P2 | Business app (hospital, travel) | DS | wrap the helpers; typed "section unavailable" | none |
| 14 | **G-14** (N-5, D22) Marketplace names on non-Marketplace flows, one legacy env alias | P2 | all | DS | additive aliases after ranks 1 to 3 | none |
| 15 | **G-15** (D21) Physiotherapy site product decision | P2 | Physio | CL (decision), F if scope grows | none | none |
| 16 | **G-16** Plan, billing and market administration through Marketplace-signed doors | P2 | all | CL | runtime unaffected (local views); record in the ownership matrix so a standalone operator knows plans are set by Kiorly admin | none |

## 7. Failure-isolation drills: status

| Item | Status | Evidence |
|---|---|---|
| `faultproxy.mjs` (pass, status, slow, blackhole, control endpoint) | **BUILT, merged** in provider-services (#86, `f22ef10d`) | `scripts/faultproxy.mjs`, `scripts/faultproxy.test.mjs` (CODE-READ) |
| Isolation smoke, Marketplace unreachable (W84 phase 1 skeleton) | draft PR #76, not merged | provider-services PR list |
| FD-01..FD-10 files under `tools/independence/drills/` | **NOT STARTED** (no such path at `50821489`) | tree read |
| Expected result of FD-03 today | **FAIL by design** until G-01 and G-02 land (W84 B1 rule: the failure is the evidence) | sections 2, 6 |
| Expected result of FD-07 today | FAIL for Pharmacy, Lab, Radiology until G-02; Dental and Clinic pass partner-resolution | section 5 |

## 8. PR plan (merge order, all additive, none needs a founder gate)

| Order | PR | Repo | Owner | Unblocks | Rollback |
|---|---|---|---|---|---|
| 1 | G-01 channel-aware access (default `MARKETPLACE`), `DIRECT` for `/direct/v1`, test without listing | Clinic (`[skip ci]`) | DS (W104 follow-up), CL review | direct booking for unlisted clinics | revert; argument absent = old behaviour |
| 2 | G-02 provider-owned partner registry first, Marketplace fallback, backfill | backend-components, provider-services | DS, CL (placement) | Pharmacy, Lab, Radiology without Marketplace | fallback keeps old path |
| 3 | Drill harness: FD-03 and FD-08 first on `faultproxy.mjs` with a `fake-clinic` plane; mutation checks tied to G-01, G-02 | provider-services (extends #76) | DS harness, CL plan owner | evidence for decisions 5 and 6 | workflow not required |
| 4 | G-05 own-channel slots | Clinic | DS | direct sites see the clinic's own schedule | revert |
| 5 | G-06 provider-side direct consumer behind a new switch, plus Clinic read, cancel, reschedule, capability routes | backend-components, provider-services, Clinic | DS, W104 | provider site on the direct API | switch OFF |
| 6 | G-07 one-file `degraded()` PRs | provider-services | DS | P1 closure | revert each |
| 7 | G-03 and G-04 hosting and control plane (W82 S2, S5, AH-C4 G1; #500, #501) | provider-services, Provider Sites, workspace, marketplace | DS, CL | UI and rendering independence, 24 h bound | per owner PRs |
| 8 | G-08 hub contract design; G-12 privacy decision | Clinic `_docs`, then code | CL | critical-result path, data minimisation | docs first |
| 9 | FD-01, FD-02, FD-05, FD-06, FD-07, FD-09, FD-10 | provider-services, provider-sites | DS | full decision 6 evidence | non-required workflows |

Founder gates: none for items 1 to 6. Enabling `clinic.direct_site_api_v1` (launch-locked, MFA step-up), DNS, TLS, any deploy, and any change to who may issue a `DIRECT_SITE` credential stay with the coordinator and founder.

## 9. Open points for the coordinator

1. Confirm that G-01 is a follow-up to W104's merged module (small, same files) and not a new lane; W104's integration test must gain the no-listing case.
2. Confirm the placement decision for the partner registry (G-02) with the AH-C2 WS9 owner before PR 2: it touches backend-components and the Marketplace partner-registration screens.
3. G-08 and G-12 involve patient safety (critical results) and patient data (direct bookings reported to the Marketplace); both need clinical or privacy review by a human before code. Specialist plugins are advisory only and UNVERIFIED in Claude Code.
4. W84 B8 (is the notify and Pay port embedded or remote on the provider service) still decides whether D05 and D06 are P1 or P0.
5. Limits: nothing executed; D17 and D18 were not re-read; the Marketplace repo was not audited, only used to confirm what it serves.
