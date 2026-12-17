// PASSPORT_SCALE_01 Part A: 30 sections split into atomic requirement rows (id = Pxx-Rnnn).
// Owner sessions: ps-01 manifest, ps-02 identity, ps-03 portal, ps-04 consent/vault, ps-05 marketplace, ps-06 finance, ps-07 launch/growth, ps-08 qualify.
export const SECTIONS = [
 { n: '01', title: 'Product boundaries', owner: 'ps-01', repo: 'kiorly-clinic:_docs/kiorly-passport-scale', predecessor: ['S20', 'S16'], rows: [
  'Six responsibilities stay separate: Identity, Health Vault, Connect, Consent, Care, Pay, delivered as modules or services with versioned APIs, not six new mandatory deployments',
  'Local clinical record, patient-controlled profile, verified identity, private portal, public listing and commercial membership are separate stores or projections',
  'No dependency on Marketplace availability for direct care',
  'Boundaries apply to Clinic, Dental, Pharmacy, Laboratory, Radiology and Nursing in standalone, branch and embedded editions' ] },
 { n: '02', title: 'Lifecycle', owner: 'ps-02', repo: 'kiorly-account', predecessor: ['S16', 'S24'], rows: [
  'Persist independent lifecycle dimensions: local registration, invitation, registration started, verified contact, activated account, identity assurance, provider linkage, portal and Vault use, multi-provider links, Marketplace opt-in, activation, first completed booking, repeat, dormancy, closure',
  'Track transition time, actor, source, reason, version and reversals for every dimension',
  'Define allowed transitions and derived metrics',
  'Account closure keeps required institutional history and never silently reactivates marketing',
  'Tests: active portal with Marketplace declined; contact verified without identity proof; revoked link; reactivation' ] },
 { n: '03', title: 'Claim existing profile', owner: 'ps-02', repo: 'kiorly-migration-hub + kiorly-account', predecessor: ['S13', 'S16'], rows: [
  'Migration Hub imports local records without creating activated accounts or marketing audiences',
  'Claim channels: verified invitation, visit QR, short-lived invoice link, reception code, portal request, assisted manual review',
  'Evidence appropriate to sensitivity, independent of possession of a message',
  'Neutral responses before authorization; no patient list exposure; no phone/name similarity alone',
  'Minimal masked confirmation only after sufficient verification; affirmative link confirmation',
  'Competing claims, duplicate files and weak matches go to restricted review',
  'Safe-channel notification, dispute, freeze, unlink, reversible correction, downstream access revocation',
  'Test: 20,000 synthetic source records with duplicates, changed and shared numbers, orphan attachments, zero automatic activations; reconcile counts before and after claim' ] },
 { n: '04', title: 'Stable identifiers', owner: 'ps-02', repo: 'kiorly-account', predecessor: ['S16'], rows: [
  'Distinct identifiers: internal person ID, account subject, rotating shareable alias, org-scoped local record number, relationship ID, delegation ID, ephemeral token',
  'Internal IDs opaque and absent from public URLs',
  'Account bound to issuer and subject with explicit recovery',
  'Market-scoped mappings and separately authorized linkage, no central global clinical database',
  'Preserve origin, confidence, merge history and source record versions',
  'Tests: identical local numbers across institutions; one account managing several distinct people' ] },
 { n: '05', title: 'Registration and reception', owner: 'ps-03', repo: 'kiorly-clinic', predecessor: ['S05'], rows: [
  'Four entry actions: find authorized existing local record, scan Passport, invite patient to self-register, continue manually; care available without an account',
  'OTP, email verification, passkeys where available, verified deep links, family invitations, assisted enrollment, optional NFC to public registration page',
  'Staff cannot receive patient secrets or consent for them',
  'Progressive collection of needed fields; preview before importing; side-by-side conflicts; preserve verified local history',
  'Handle duplicate submission, lost network, expired link, accessible fallback, shared devices',
  'Static facility check-in code (facility context only) separate from short-lived personal code',
  'Verify patient, appointment and location before arrival steps (questionnaires, uploads, approvals, payment, private queue updates); anonymous queue numbers; manual check-in',
  'Tests: repeat scans, wrong branch; targets existing basic registration under 15 s, basic signup under 60 s with verification delays measured separately' ] },
 { n: '06', title: 'Activation touchpoints', owner: 'ps-03', repo: 'kiorly-clinic + vertical repos', predecessor: ['S24'], rows: [
  'Optional invitations at phone booking, web confirmation, reception, queue, consultation completion, prescription, results, imaging, pharmacy receipt, payment, follow-up, nursing visit, dental plan, document request, printed invoice, legacy claim',
  'Store source and campaign without medical content',
  'Honor preferences, quiet hours, cooldown, suppression, deduplication',
  'No account wall for otherwise entitled service or document delivery',
  'Separate transactional delivery from promotion',
  'Tests: declined invitation across channels; reissue after expiry' ] },
 { n: '07', title: 'No-install access', owner: 'ps-03', repo: 'kiorly-clinic + patient web', predecessor: ['S04'], rows: [
  'Responsive web, installable PWA, patient portal, secure deep links into the one existing patient app with web fallback',
  'Low-memory devices, large text, keyboard, screen readers, Arabic RTL, slow networks',
  'Optional biometric unlock via OS APIs; no indiscriminate caching of sensitive pages; clear session artifacts on sign-out and subject change',
  'Tests: shared browser back navigation, abandoned drafts, expired session, reconnect; private resume after reauthentication' ] },
 { n: '08', title: 'Branded provider portal', owner: 'ps-03', repo: 'kiorly-clinic + kiorly-marketplace public site', predecessor: ['S03', 'S11'], rows: [
  'Unpublished branded draft on onboarding; slug, custom domain ownership, tenant isolation, safe return URLs validated',
  'Public content: approved branding, services, transparent prices, physicians, locations, hours, directions, availability, offers, insurance, contact; competitor-free and independently usable',
  'Private navigation: profile, visits, appointments, prescriptions, released reports, labs, imaging, plans, documents, follow-ups, invoices, payments, balances, messages, family, permissions; provider and active patient labelled',
  'Unpublished drafts, private pages and files never enter public indexes',
  'Booking button, embedded widget with restricted origins, WhatsApp/social links, digital card, print-ready QR (branch, practitioner, poster, invoice, prescription) with no personal data',
  'Pricing entitlements prepared: core Passport, basic portal, sharing and record access free to patient; advanced branding/domain/engagement and integrations configurable; metered communication transparent; no live repricing' ] },
 { n: '09', title: 'Marketplace listing drafts', owner: 'ps-05', repo: 'kiorly-marketplace', predecessor: ['S11', 'S12'], rows: [
  'Private versioned listing projections per eligible provider, branch, practitioner from publishable data only; never publish original license documents',
  'Preview, field errors, stale warnings, resubmission, explicit agreement, approver, publication log, unpublish; material changes invalidate approval',
  'Readiness weights: 15 profile, 20 verification, 15 service/pricing, 10 clinicians/specialty, 15 availability, 5 media, 5 location, 10 operational integration, 5 policies; versioned formula, contributions, fixes, alternate rubrics',
  'Hard gates even at 100: verification, required license, terms, explicit publication consent, operational safety',
  'No automatic listing or public search on signup' ] },
 { n: '10', title: 'Unified booking', owner: 'ps-05', repo: 'kiorly-marketplace + kiorly-clinic', predecessor: ['S05', 'S11'], rows: [
  'One authoritative availability source across reception, website, portal, mobile, WhatsApp, Marketplace, referrals, integrations, follow-up, campaigns, walk-ins',
  'Model clinician, branch, chair, room, machine, capacity, home-visit buffers, preparation, time zone, holidays, holds, expiry, waitlist',
  'Atomic commit; idempotent create/reschedule/cancel; reconciliation; alternate offers; honest pending states; keep original slot until replacement commits',
  'Tests: last-slot race, expired hold during payment, late callback, stale external calendar, DST, listing pause',
  'Immutable origin, assisting channel, agreement version, commission basis, override audit; default direct commission zero; no reclassification after Marketplace enrollment' ] },
 { n: '11', title: 'Patient inbox', owner: 'ps-03', repo: 'kiorly-clinic + notifications', predecessor: ['S25'], rows: [
  'Unify confirmations, changes, wait updates, bills, payment requests, results, document requests, consent, follow-up, insurance, complaints, admin notices',
  'Permitted actions, snooze, read states, quiet hours, language/channel control, unsubscribe, deduplication, delivery tracking (queued, delivered, read, action completed)',
  'Lock-screen messages omit medical details',
  'Tests: channel failure, retry, expired action, wrong family context, promotion opt-out, synthetic sinks only' ] },
 { n: '12', title: 'Connected care timeline', owner: 'ps-03', repo: 'kiorly-clinic', predecessor: ['S17'], rows: [
  'Clinician-authored journey linking visit, investigations, prescription status, outstanding items, instructions, next appointment, accountable provider, balance, completion',
  'Label source, date, corrections, unavailable data, pending steps; optional Digital Twin view; no inferred diagnosis or automated medical decisions',
  'Tests: corrected result, canceled order, missing external result; never infer completion from an upload' ] },
 { n: '13', title: 'Cross-provider service requests', owner: 'ps-05', repo: 'kiorly-marketplace + verticals', predecessor: ['S28'], rows: [
  'Lab, imaging, nursing, specialist follow-up, dental, permitted prescription workflows; pre-discovery download, scoped sharing, external fulfillment, patient upload',
  'Post opt-in comparison on price, proximity, time, insurance, home availability; patient choice preserved',
  'Lifecycle: issued, offered, accepted, rejected, scheduled, in progress, fulfilled, released, acknowledged, expired, canceled',
  'Minimum necessary information and recipient verification at every handoff; correlate status and financial references only',
  'Tests: rerouting, refusal, duplicate fulfillment, nonparticipating provider, revocation' ] },
 { n: '14', title: 'Patient-led provider connection', owner: 'ps-05', repo: 'kiorly-marketplace', predecessor: ['S12'], rows: [
  'Invite My Doctor, provider suggestion, connection request, request results, recipient-verified external viewing, optional provider claim',
  'No subscription needed to receive permitted documents; no open directory entry, bulk outreach, clinical-decision incentives or lead generation from clinical documents',
  'Business signup optional and separate',
  'Tests: impersonation review, forwarded link, revoked grant, duplicate invitation' ] },
 { n: '15', title: 'Financial center', owner: 'ps-06', repo: 'kiorly-marketplace (pay) + kiorly-clinic', predecessor: ['S14', 'S15'], rows: [
  'Show seller, payor context, quotes, deposits, installments, paid/outstanding, requests, receipts, refunds, disputes, permitted family payments',
  'Prepay, facility payment, link, partial and split payment; co-branded currency-aware invoice download on the existing Kiorly Pay journal; Business top-up independent',
  'NearPay only via the existing approved sandbox capability',
  'Tests: delayed charge, payment pending, invoice failure, family payer with no clinical access, refund after discovery pause; one collection and exact reconciliation' ] },
 { n: '16', title: 'Insurance readiness', owner: 'ps-06', repo: 'kiorly-marketplace + kiorly-clinic', predecessor: ['S15'], rows: [
  'Insurer, membership, protected card media, plan dates, beneficiaries, approvals, claim references, history, contributions',
  'Distinguish patient-entered, provider-recorded, verified coverage with timestamp and source; never promise reimbursement from a directory match',
  'Approved network filters without sharing personal documents to search',
  'Tests: expired card, denied coverage, dependent-specific benefits' ] },
 { n: '17', title: 'Family workspace', owner: 'ps-04', repo: 'kiorly-account + patient app', predecessor: ['S16'], rows: [
  'Separate record per person, explicit context switch, shared calendar, permitted views for documents, expenses, payments, follow-up, contacts, delegation expiry',
  'Children, parents, spouses, carers, temporary proxies, multiple guardians under verified authority; separate book/pay/view/upload/share/manage permissions; no automatic relationship access',
  'Disputes, guardian change, withdrawal, age transition, re-verification per market policy',
  'Tests: payer-only account, expired proxy during file download, sibling isolation, changes across open tabs' ] },
 { n: '18', title: 'Trust', owner: 'ps-05', repo: 'kiorly-marketplace', predecessor: ['S11'], rows: [
  'Measure wait accuracy, cancellation, turnaround, response, completeness, credentials, freshness, complaint resolution, slot reliability with timestamps and denominators; internal indicators private by default; no clinical quality inference',
  'Private feedback separate from explicit public reviews of verified completed visits; eligibility, duplicate prevention, moderation, appeal, withdrawal, safe provider response; no retroactive publication',
  'Sponsored content clearly labeled',
  'Tests: canceled booking, duplicate review, accidental disclosure' ] },
 { n: '19', title: 'Health Vault and portability', owner: 'ps-04', repo: 'kiorly-account + patient app', predecessor: ['S16'], rows: [
  'Organize profile, insurance, allergies, medications, investigations, prescriptions, dental history, vaccines, surgeries, discharge documents, uploads, emergency contacts with source, issuer, subject, date, status, version, corrections',
  'Patient upload distinguished from provider-issued evidence; release and correction requests; quarantine unsafe uploads; size/type limits; integrity checks; protected previews; emergency card optional, minimized, pending qualified review',
  'Export selected files, date range, provider or all eligible records in PDF and structured formats; validated FHIR/DICOM only where supported; documented version and mapping gaps',
  'Export job, manifest, encryption, recipient verification, access history, expiry, cleanup',
  'Tests: consent change during export, interrupted download, stale report, unsupported format; never claim portability of unavailable records' ] },
 { n: '20', title: 'Consent center and QR sharing', owner: 'ps-04', repo: 'kiorly-account', predecessor: ['S16', 'S22'], rows: [
  'Requester identity, facility, role, purpose, patient, fields/files, action, expiry, impact displayed; approve selected, deny, one-time, visit-bound, 1 h, 24 h, 7 days, ongoing where authorized; view/download/import/sync separate; no preselected optional grants; Arabic wording supported',
  'Short-lived opaque challenges without clinical identifiers bound to recipient, session, purpose, patient, grant version; expiry, atomic one-time redemption, rate limits, anti-replay, recipient verification; no raw tokens in logs',
  'Server authorization combines role, relationship, resource, tenant, purpose, legal basis, status, time and policy on every request including images, jobs, exports',
  'Access history, consent receipts, withdrawal; invalidate links, queued work, caches; document limits for downloaded or retained copies',
  'Care, administration, reminders, family access, sharing, marketing, offers, waitlist, Marketplace participation are distinct purposes; declining optional never blocks care; per-market data-use review is a hard launch dependency',
  'Tests: concurrent redemption, forwarding, partial approval, volume limits, staff transfer, revocation across client sessions' ] },
 { n: '21', title: 'Recovery and exceptions', owner: 'ps-02', repo: 'kiorly-account', predecessor: ['S16'], rows: [
  'Trusted device management, recovery, alternate verification, lost device logout, suspicious event notices, account freeze, recovery audit, restricted manual escalation',
  'Cases: changed phone, reassigned SIM, inaccessible email, shared contacts, duplicates, wrong linkage, name change, relocation, age transition, contested representation, deceased account requests; no automatic family inheritance',
  'Prevent takeover via contact reset; local assisted care stays available',
  'Tests: frozen account, recovery while a share is active, reversible unmerge, revalidation of affected permissions' ] },
 { n: '22', title: 'Supply and demand intelligence', owner: 'ps-07', repo: 'kiorly-marketplace (Control Center)', predecessor: ['S11', 'S18'], rows: [
  'Reports by market, city, district, specialty, service, provider type counting verified, opted-in, genuinely bookable supply, unique slots, gaps, price ranges, wait, freshness, integrations and permitted demand; deduplicate shared resources',
  'Suppress low-volume cohorts, restrict drill-down, protect exported aggregates; no audiences inferred from private health data',
  'Show observation period, missing data, quality; tests: dense, dispersed, zero-supply districts; recruitment recommendations from permitted evidence' ] },
 { n: '23', title: 'Launch readiness engine', owner: 'ps-07', repo: 'kiorly-marketplace', predecessor: ['S30'], rows: [
  'Market readiness index weights: 20 supply density, 20 availability, 15 coverage, 10 completeness/pricing, 10 authorized demand, 10 booking reliability, 5 support, 5 payment/refund readiness, 5 complaint handling; documented normalization, sample, lookback, freshness, owner, version; INSUFFICIENT_DATA when evidence missing; reasons and scenario preview; no automatic launch from score',
  'State machine NOT_READY, INTERNAL_TEST, INVITE_ONLY, LIMITED_PILOT, SOFT_LAUNCH, PUBLIC_LAUNCH, SCALE_READY and PAUSED from any active stage; scope by country, governorate, city, area, specialty, provider type, service; most restrictive gate wins',
  'Server enforcement, dry run, two-person review for live transitions, audit, effective time, targeted rollback, kill switch; simulate all stages only in isolated TEST',
  'Pause clears caches, indexes, widgets and preserves obligations, appointment recovery, direct operation, records, support, refunds; restart only after requalification' ] },
 { n: '24', title: 'Waitlist', owner: 'ps-07', repo: 'kiorly-marketplace', predecessor: ['S24'], rows: [
  'Voluntary signup with city, area, broad interests, channel, language; confirm purpose, timestamp, notice version; edit, unsubscribe, deletion',
  'Caps, duplicate handling, geographic targeting, suppression before delivery; no medical inference, automatic enrollment or live outreach',
  'Tests: opt-out after campaign scheduling, region move, repeated requests' ] },
 { n: '25', title: 'Activation without repeat registration', owner: 'ps-05', repo: 'kiorly-marketplace + kiorly-account', predecessor: ['S12', 'S24'], rows: [
  'Reuse verified Passport session and approved profile fields with explicit Marketplace terms and separate communication choices; request only missing information; later opt-out without deleting local care; revalidate delegations',
  'Providers review public projection, contract, commissions, schedule, prices, policies; preserve provider-originated, marketplace-originated and patient-initiated relationships per event',
  'Tests: prior customer booking via new channel, terms upgrade, declined terms, no unauthorized competitor promotion' ] },
 { n: '26', title: 'One patient application', owner: 'ps-08', repo: 'patient web + mobile', predecessor: ['S04', 'S18'], rows: [
  'Pre-launch surface: Home, My Providers, appointments, Vault, journey, payments, inbox, family, QR, privacy; after eligibility and choice progressively expose Discover, doctors, dental, labs, pharmacy, imaging, nursing, comparison, booking, reviews, approved offers; no second app or provider fork',
  'Localize web, mobile, messages, receipts, PDFs, help and errors in ar, en, fr, es; label translations needing human review',
  'Verify language switch, RTL, native builds, screen readers, text zoom, focus, contrast, reduced motion, weak connection, time zones, currency; synthetic screenshots and role task guides including recovery and denied states' ] },
 { n: '27', title: 'Growth measurement', owner: 'ps-07', repo: 'kiorly-marketplace', predecessor: ['S24', 'S31'], rows: [
  'Event dictionary: event ID, version, purpose, pseudonymous scope, timestamp, channel, synthetic marker, dedup; no raw contact, health text, document details or tokens; tests for replay, out-of-order, opt-out, exclusion of staff and synthetic traffic',
  'Metrics: distinct local records, linked persons, activated accounts, verified identities, portal MAU, multi-provider use, waitlist, opt-in, Marketplace MAU, first confirmed/completed bookings, repeats, direct rebooking, self check-in, consent withdrawals, sharing success, invitation source, conversion both directions; distinguish people, accounts, bookings, relationships',
  'Cost per incremental activation and first completed Marketplace patient with attribution windows and eligible cohort comparison; unlinked records never reported as unique patients',
  'Provisional hypotheses reported with raw counts, windows, confidence, immature cohorts: 40-60% invitation activation, >=85% registration completion, >=30% self check-in, >=35% return within 90 days, >=20% voluntary opt-in; zero false links and unauthorized disclosures required',
  'Editable sensitivity model reproducing 2,340 provider-months, 87,750 modeled activations, 17,550 potential opt-ins; onboarding lag, churn, repeat invitations, unverified contacts, booking conversion modeled separately; never presented as observed' ] },
 { n: '28', title: 'Must-have acceptance', owner: 'ps-08', repo: 'tools/qualify + e2e', predecessor: ['S27', 'S31'], rows: [
  '15 independent acceptance rows: P0 identity, branded portal, historic claim, QR registration/sharing, granular consent, provider relationships, shared booking, service catalog, listing drafts, Vault, financial history, recovery; P1 family, cross-provider requests, activation/readiness',
  'Prove each with positive, refused, revoked, wrong-branch, wrong-person, retry and interrupted cases; capture UI, API, persisted state, audit and downstream effects; missing device or private SDK is unverified, never pass' ] },
 { n: '29', title: 'Scope discipline', owner: 'ps-08', repo: 'kiorly-clinic:_docs', predecessor: ['S29'], rows: [
  'Excluded: social networking, procedure incentives, health-data sales, medical-history targeting, unrestricted wallets, blockchain identity, blanket sharing, per-clinic apps, insurer administration, speculative microservices, AI expansion',
  'Do not retire unrelated deployed features; optional commercial modules separately switchable; every addition needs owner, outcome, cost estimate, support path' ] },
 { n: '30', title: 'Launch and regional expansion', owner: 'ps-08', repo: 'tools/qualify + _docs', predecessor: ['S30', 'S21'], rows: [
  'Wave A Business First: registration, recovery, claim, portal, manual fallback, check-in, calendar, Vault, invoice, private delivery with discovery disabled; standalone independence in every vertical',
  'Wave B Connected Care: consent, family, inbox, referrals, reconciliation, readiness, private listings, nonparticipating providers; comprehension and support evidence before real pilot',
  'Wave C Marketplace: synthetic Egypt micro-market, invitation cohort, limited branches, one specialty, adjacent districts; slot truth, support, refunds, patient choice, provider agreement; rollback with in-flight bookings',
  'Wave D Scale: cohort comparisons, pre-registered thresholds, accountable go/no-go owner, conservative/expected/peak models, bounded capacity and restore drills with failover inside approved boundaries',
  'Wave E replication: country packs for Egypt (Huawei Cairo, plan only), UAE (AWS), Saudi (provider pending); policy separate from code; emulated market contexts on AWS TEST with synthetic data; DR, exit/export, staffing, cost, readiness plans; no foreign cloud deployment',
  'Hard stop signals: wrong-person link, unauthorized disclosure, cross-tenant access, double charge, unexplained money difference, critical record loss, unsafe availability; pause, protect continuity, preserve evidence, incident owner, independent retest, reapproval' ] },
];
export const DELIVERY = { owner: 'ps-08', rows: [
  'Expand-compatible schema changes with tested rollback; contract tests for claim, link, grant, revoke, release, view, import, booking, payment, publication, region gates',
  'CI fails if an active action lacks scoped authorization, tests or required localized guidance',
  'Component PRs on final revisions, eligible merges, deploy only via existing authorized AWS TEST workflows; verify build IDs, effective flags and hosted role journeys after final combination',
  'Deliverables: traceability matrix, crosswalk, diagrams, access matrices, per-locale evidence, reconciliation pack, launch simulator, market packs, runbooks, rollback drill, cohort model, owner decisions, Egyptian Arabic handover' ] };
