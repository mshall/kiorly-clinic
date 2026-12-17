// KIORLY_PASSPORT_NETWORK_02 (V2): 28 sections split into atomic requirement rows. Row id = Pnn-V2-Rmmm.
// Parent = KIORLY_PASSPORT_SCALE_01 Part A rows (Pnn in ../../tools/sections.mjs). V2 names a work package; no breaking API change.
// Owner groups: g1 SDK/certification/messaging, g2 patient360/registration/guest/relationships/sync, g3 receipts/QR/cards/packages,
// g4 catalog/provider identity/personas/transitions, g5 referrals/resources/anonymous/shadow, g6 geography/search,
// g7 connectivity/ops console/economics/growth, g8 qualification + handover.
// priority: P0 alongside parent, P1 before Marketplace, P2 conditional (boundaries only), META = coordination section.
export const SECTIONS = [
 { n: '01', title: 'Universal Passport Integration SDK', owner: 'g1', priority: 'P0', parent: ['P01', 'P05', 'P20', 'P26'], existing: 'ps-04 adopters, patient-identity engine 0.6.0, contracts package', rows: [
  'Versioned internal contracts and shared web, mobile and backend libraries in the existing stack (no new stack)',
  'SDK operations: authorized local patient lookup, registration, QR scanning, linking, invitation, consent and document request, document release, verification, family context, arrival, payment request, portal launch, identity conflict resolution',
  'REST definitions, typed errors, idempotency keys, pagination, signed webhooks, retry guidance, event schemas',
  'Accessibility primitives, developer examples, sandbox fixtures, certification runner',
  'Previous consumers keep working (backward compatibility test)',
  'Server derives trusted actor, organization, branch, persona and subject; SDK visibility never grants access (negative test)',
  'Reuse proven with Pharmacy and Lab first, then all six products',
  'Disposable seventh product adapter without production deployment, schema fork or copied authentication logic; common library does not force unsupported features' ] },
 { n: '02', title: 'Patient 360 workspace', owner: 'g2', priority: 'P0', parent: ['P05', 'P11', 'P12', 'P19'], existing: 'ps-03 portal/check-in, ps-04 vault, ps-02 identity', rows: [
  'Role-aware local overview: subject, provider, branch, verification and link status, visits, bookings, allowed documents, effective grants, balances, service requests, follow-ups, source, last update',
  'Contextual actions: booking, arrival, document request, consent, payment link, report publishing, follow-up, invitation, linking, secure message',
  'Facts are labelled self-reported, imported or clinician-issued',
  'Cashier settles without seeing diagnoses; technician cannot authorize a result outside role',
  'Other facilities and relationships hidden unless independently authorized',
  'Direct APIs, exports, print, thumbnails and navigation re-verified after switching role' ] },
 { n: '03', title: 'Registration by context', owner: 'g2', priority: 'P0', parent: ['P05', 'P06', 'P25'], existing: 'ps-03 reception registration', rows: [
  'Configurable minimum fields by market, service, channel and assurance level',
  'Per-product minimum registration: Pharmacy anonymous sale where allowed, Clinic minimal visit, Dental plan fields at proper stage, Lab/Radiology specimen or study identifiers, Nursing service location and contact, Marketplace booking prerequisites only',
  'Approved fields reused after preview; manual and assisted routes without smartphone or mandatory Passport; staff never collect patient authentication secrets',
  'P50/P90 timing from first action to confirmed registration with separate active time; targets 10-15 s existing patient, seconds for receipt linking; blockers reported without weakening verification',
  'Tests per product: first visit, returning patient, refusal, duplicate submission, family selection' ] },
 { n: '04', title: 'Guest conversion', owner: 'g2', priority: 'P0', parent: ['P03', 'P06', 'P25'], existing: 'ps-02 claims engine (ClaimEngine), ps-03 receipt link', rows: [
  'Later claim of eligible guest receipts, appointments, reports, lab results, treatment plans, payments and orders with minimal source-bound references and sensitivity-specific proof',
  'Photographed receipt, shared phone, token or invoice number alone never unlocks medical data',
  'Claim states: issued, challenged, verified, pending review, claimed, expired, canceled, disputed, reversed',
  'Ownership and release status rechecked atomically; double claims and identity enumeration prevented',
  'Tests: simultaneous claimants, recycled numbers, late refund, revoked release, mistaken link correction, claim after account creation; no automatic Marketplace activation or marketing' ] },
 { n: '05', title: 'Patient relationships', owner: 'g2', priority: 'P0', parent: ['P04', 'P17', 'P03'], existing: 'ps-02 identifier registry, relationships and delegation', rows: [
  'Relationship model: id, parties, local record, market, type, origin, purpose, scope, grant references, effective dates, status, last permitted interaction, revocation history',
  'Multiple facilities and family links without transitive permission; a relationship is not consent; local record numbers unique per namespace',
  'Test: one patient with 50 local records; two facilities registering simultaneously',
  'Reversible merge and unmerge reconciling caches, events, grants and derived indexes; no silent record copying' ] },
 { n: '06', title: 'Selective synchronization', owner: 'g2', priority: 'P0', parent: ['P19', 'P20', 'P02'], existing: 'ps-04 vault, consent center', rows: [
  'Patient change center: field-level comparison, destination selection, explicit authorization, source of truth, revision, delivery disposition, rejection reason, conflict queue, history',
  'Verification rules: phone/email reverified, identity-name change reviewed, address and insurance confirmed, clinical assertions (allergies) need professional review',
  'Documents versioned without overwriting history; concurrent changes resolved against base revision; loops prevented; consent rechecked before each delivery',
  'Test: eight linked providers, three selected, one offline, one conflicting revision, revoked grant before retry; each outcome reported separately' ] },
 { n: '07', title: 'Universal receipts', owner: 'g3', priority: 'P0', parent: ['P06', 'P15'], existing: 'ps-03 guest receipt, ps-06 finance', rows: [
  'Receipt content: provider legal details, permitted branding and Powered by Kiorly, reference, itemization, currency, payment state, safe claim QR, support, optional rebooking, for every vertical incl. installments and refunds',
  'Formats: A4, thermal 58/80 mm, PDF, phone, secure link; patient and payer views separate; minimized sensitive print; original posted amounts preserved',
  'Reprint cannot collect again or silently grant renewed access',
  'Verified RTL wrapping, scan quality, partial refund, interrupted print, correct branch; physical vs emulated results reported' ] },
 { n: '08', title: 'QR policy registry', owner: 'g3', priority: 'P0', parent: ['P20', 'P07'], existing: 'ps-03 visit QR, ps-04 QR sharing', rows: [
  'Separate handlers: patient sharing, provider, branch, doctor, check-in, invoice, payment, report, prescription, referral, queue, feedback, registration, document upload',
  'Each handler declares audience, purpose, TTL, verification, scope, reuse policy, redirect allowlist, cancellation, audit',
  'Public codes identify public context only; private challenges are opaque, unpredictable and recipient-bound',
  'No raw secrets or medical identifiers in analytics, access logs or referrers; link-preview crawlers cannot redeem; explicit authorized action before redemption, upload or payment',
  'Tests: repeated scan, wrong tenant, expiry, forwarding, wrong QR type, revoked access, simultaneous redemption' ] },
 { n: '09', title: 'Master service catalog', owner: 'g4', priority: 'P0', parent: ['P09', 'P10', 'P13'], existing: 'ps-05 passport-care listings', rows: [
  'Provider-local names and ids mapped to stable concept ids with category, specialty, four-language names, synonyms, definition, inclusions, exclusions, documents, duration, booking rules, home eligibility, approved preparation, pricing basis, mapping source, confidence, reviewer, version',
  'Unmapped services preserved; approved coding standards supported where applicable',
  'Changes reviewed; split/merge reversible; reindex without altering old bookings',
  'CBC / Complete Blood Count / صورة دم كاملة / Full Blood Count / C.B.C. are candidate matches; no clinical equivalence from text; no price comparison across different panels, units, specimens, modalities or inclusions without validated equivalence' ] },
 { n: '10', title: 'Global provider identity', owner: 'g4', priority: 'P0', parent: ['P08', 'P09', 'P18'], existing: 'ps-05 provider trust', rows: [
  'Separate practitioner, organization, facility, branch, credentials, specialty, affiliation, jurisdictional registration, role, availability, verification',
  'Professional in several organizations, branches and markets; affiliation, publication consent and credentials verified per jurisdiction',
  'Distinct fees and calendars; overlapping commitments prevented without exposing another facility appointment detail; duplicates reconciled through review',
  'Tests: expired credential at one site, disputed affiliation, clinician owning one practice while working in two others' ] },
 { n: '11', title: 'Multiple personas', owner: 'g4', priority: 'P0', parent: ['P02', 'P17', 'P21'], existing: 'Global Identity, ps-02 lifecycle, privileged MFA pool', rows: [
  'Reuse Global Identity and configured authentication (Keycloak where deployed); separate personal, professional, business owner, staff, family delegate, privileged admin contexts',
  'Audience, fresh authorization and step-up for privileged transitions; current acting person and destination shown',
  'Caches, search history, push delivery, deep links and drafts partitioned by context',
  'Tests: doctor receiving private care, family payer without clinical rights, admin sign-out in parallel tabs; employment never unlocks private patient data' ] },
 { n: '12', title: 'Provider transitions', owner: 'g4', priority: 'P0', parent: ['P21', 'P14'], existing: 'ps-02 recovery, ps-05 provider connection', rows: [
  'Dated offboarding with immediate removal of former access, preserved authorship, historical statements, assignment review, patient choice, replacement or cancellation, outstanding refunds; no automatic patient-list movement',
  'Branch or institution closure: custody, retention, record request, export, support and continuity plans with accountable review',
  'Test: practitioner departure with future appointments and unfinished reports; no former access; no unauthorized solicitation' ] },
 { n: '13', title: 'Closed-loop referrals', owner: 'g5', priority: 'P1', parent: ['P13', 'P14'], existing: 'ps-05 cross-provider service requests', rows: [
  'States: created, issued, shared, viewed, accepted, scheduled, in progress, completed, result available, delivered, acknowledged, closed, expired, canceled, rejected, reassigned; permitted actors and guards per transition',
  'History, accountable owner, timeout and recovery preserved; delivery receipt separate from professional acknowledgement',
  'Patient-selected external fulfillment, authorized result return, corrections, follow-up',
  'Tests: refusal, re-routing, duplicate callback, correction after acknowledgement, consent withdrawal; no duplicate orders, hidden steering or double billing' ] },
 { n: '14', title: 'Cards and documents', owner: 'g3', priority: 'P1', parent: ['P19', 'P15', 'P16'], existing: 'ps-04 vault', rows: [
  'Accessible cards in existing Vault: Passport, insurance, memberships, appointments, receipts, documents, packages, sessions, plans, permitted payment references; distinct from stored monetary value',
  'Cards show issuer, subject, status, expiry, last refresh, details; shared-device and stale-copy protection',
  'Apple/Google Wallet P2 specification (eligibility, redaction, revocation, reissue); no external pass distribution now' ] },
 { n: '15', title: 'Packages and entitlements', owner: 'g3', priority: 'P1', parent: ['P15', 'P10'], existing: 'ps-06 finance, Pay contract', rows: [
  'Package kinds: follow-up, dental, lab, home visits, memberships, recurring, multi-session, corporate, authorized family; versioned services, branches, validity, price, activation, usage, expiry, freeze/resume, transfer, partial refund, publication consent; local sale independent of Marketplace',
  'Auditable entitlement ledger (reservation, redemption, release, reversal) separate from cash',
  'Test: ten sessions, three redeemed, two held: five available, seven unused including holds',
  'Race of two branches for the last session: exactly one success; refunds reconciled with Pay without wrongly reopening redeemed units' ] },
 { n: '16', title: 'Resource availability', owner: 'g5', priority: 'P1', parent: ['P10'], existing: 'single booking engine, ps-05 unified booking', rows: [
  'Resources per product: Clinic clinician+room, Dental chair/equipment, Lab collection and home routes, Radiology modality+technician, Nursing skill+area+travel, Pharmacy permitted inventory reservation and preparation estimate',
  'Capacity, atomic multi-resource holds, expiry, buffers, holidays, time zones, variable durations, same-day and earliest search, waitlists, cancellation recovery, stale suppression, reconnection',
  'Tests: direct vs Marketplace competition for last capacity, partial resource failure, travel conflict, DST, payment after hold expiry; no stranded reservation or duplicate sale' ] },
 { n: '17', title: 'Anonymous journey', owner: 'g5', priority: 'P1', parent: ['P25', 'P10'], existing: 'ps-03 no-install access, ps-05 booking', rows: [
  'Preserve selection, locale and permitted quote through sign-in, guest checkout, cross-device secure resume; rotate session ids, bind only after confirmation; no sensitive browser storage',
  'Revalidate price, availability, plan and patient before commitment; alternatives if expired',
  'Tests: browser back, language change, interrupted verification, different returning user, stale quote; never restore one patient form into another profile' ] },
 { n: '18', title: 'Marketplace Shadow Mode', owner: 'g5', priority: 'P1', parent: ['P23', 'P22', 'P30'], existing: 'ps-07 launch readiness and states', rows: [
  'Modes DISABLED, SHADOW, INTERNAL, INVITE_ONLY, CLOSED_BETA, SOFT_LAUNCH, PUBLIC, PAUSED mapped on existing launch states via one authoritative transition table; readiness score separate from operational mode; most restrictive scope wins',
  'SHADOW uses isolated synthetic schedules, ledger, search index, messaging sink, reviews, analytics, counters; zero live mutation, external delivery, public indexing, commercial metric contamination',
  'Exercise discovery, ranking, filtering, comparison, booking, sandbox pay, cancellation, refund, feedback, area coverage, bounded load; PUBLIC simulated only in restricted TEST',
  'Pause stops new acquisition without disabling direct care, prior bookings, results, support or refunds; rollback and requalification exercised' ] },
 { n: '19', title: 'Geography', owner: 'g6', priority: 'P1', parent: ['P22', 'P23', 'P30'], existing: 'ps-07 coverage/supply', rows: [
  'Versioned country, governorate, city, district, neighborhood, postal code, permitted coordinates, polygons, radius, travel time, branch coverage, home-visit zones; approximate/manual location, minimum retention, boundary handling, market fees',
  'Tests: nearest eligible facility, unsupported address, overlapping polygons, lab collection, nurse travel, boundary change after booking; no exact private location in dashboards, no sensitive demand inference' ] },
 { n: '20', title: 'Search readiness', owner: 'g6', priority: 'P1', parent: ['P09', 'P18', 'P22'], existing: 'ps-05 public listing projections', rows: [
  'Index only approved public projections; Arabic variants and colloquial phrases, English, French, Spanish, diacritics, typos, abbreviations, synonyms, clinician/facility/specialty/service/location/comparable price/insurance/earliest availability/home service/accessibility',
  'Reviewed fixtures: دكتور سنان, طبيب أسنان, Dentist, Dental clinic; ambiguous terms, missing data, zero-result alternatives; transparent deterministic ranking, sponsorship labelled',
  'Tests: stale prices, unpublished listings, credential withdrawal, cache/index invalidation; report relevance on labelled queries, empty-result rate, latency by locale; no new AI dependency' ] },
 { n: '21', title: 'Messaging Hub', owner: 'g1', priority: 'P1', parent: ['P11', 'P06', 'P24'], existing: 'platform MessagingHub (single sender), ps-03 inbox', rows: [
  'Canonical events or aliases: patient.invited, passport.activated, patient.link.requested, patient.link.confirmed, consent.requested, consent.revoked, document.available, appointment.confirmed, payment.received, referral.completed, result.released, followup.due, marketplace.invitation.available, each with producer, schema version, minimal payload, purpose, dedupe key, correlation, consumer, failure policy',
  'Existing channel adapters into test sinks only; durable publication, retry limits, dead-letter review, replay safety, consent recheck, quiet hours, locale, preferences, frequency caps, cost attribution; transactional vs promotional',
  'Tests: duplicated cross-product events, out-of-order correction, revoked recipient, shared phone, provider outage; no clinical detail on lock screens' ] },
 { n: '22', title: 'Connectivity', owner: 'g7', priority: 'P1', parent: ['P05', 'P07'], existing: 'PWA offline shell', rows: [
  'Basic low-bandwidth operation; narrowly scoped encrypted drafts and queued safe actions; visible pending/sync/conflict states, local expiry, session lock, identity-bound resume, deduplication, foreground recovery',
  'Never assume offline grant, verification, payment, slot or final redemption succeeded; authority reevaluated on reconnect',
  'Tests: connection loss during reception and home nursing, repeated upload, logout, expired assignment, permission change; broad offline replication deferred' ] },
 { n: '23', title: 'Passport operations console', owner: 'g7', priority: 'P0', parent: ['P21', 'P11'], existing: 'Control Center, ps-02 recovery queues', rows: [
  'Permission-scoped queues: claims, duplicates, identity conflicts, recovery, correction, withdrawal, export, suspected unauthorized access, guardianship, sync, invitation failures, market relocation, document sharing',
  'Safe summaries, priority, owner, SLA, evidence, next step, escalation, resolution, reopen; no routine clinical access; exceptional access by purpose, expiry, review, audit',
  'Tests: wrong-branch staff, two operators concurrently, disputed merge, recovery fraud concern, escalation without opening a clinical document' ] },
 { n: '24', title: 'Acquisition economics', owner: 'g7', priority: 'P1', parent: ['P27', 'P24'], existing: 'ps-07 growth measurement, cohort model', rows: [
  'Track by product, facility, branch, channel, cohort: invitations, unique eligible recipients, activated, verified, active, first completed marketplace booking; dedupe only via permitted verified mappings; first-touch, assist, conversion separated',
  'Unit costs for invitation, activation, active patient, first booking incl. messaging, support, attributable opex; retention and multi-product use without individual trails; windows, lag, attribution, missing denominators documented',
  'Fixture: Clinic 10000/5500, Pharmacy 30000/6000, Lab 8000/5600, Dental 4000/2400, Radiology 3000/2100, Nursing 2000/1300 giving 55, 20, 70, 60, 70, 65 percent; overlapping identities show the sum is not unique growth; synthetic excluded from business reporting' ] },
 { n: '25', title: 'Provider growth toolkit', owner: 'g7', priority: 'P1', parent: ['P27', 'P08', 'P06'], existing: 'ps-03 branded portal, ps-07 growth', rows: [
  'Tenant-scoped linked patient counts, self check-in, profile completeness, direct bookings, digital invoices and deliveries, follow-ups, communication cost, private satisfaction, registration friction; time savings measured or estimated with formula and baseline',
  'Approved QR posters, reception display, print cards, invitations, staff training, illustrated onboarding, branded signup; tests of QR routing, language, branch, print dimensions',
  'No public patient names, coerced activation or incentives tied to sensitive sharing' ] },
 { n: '26', title: 'Product integration certification', owner: 'g1', priority: 'P0', parent: ['P26', 'P28'], existing: 'ps-08 check-actions CI gate', rows: [
  'Starter adapter, integration guide, runnable example, test kit, CI compatibility report enforcing Global Identity, registration, local linking, consent, portal, messaging, service catalog, Marketplace readiness, audit, tenant isolation, four languages, guides, end-to-end certification; documents and payments conditional; each exclusion has reason, evidence, review',
  'Run against each existing product and a disposable future vertical; removing a required capability in a fixture makes certification fail',
  'Versioned support and migration instructions; external partner developer portal specification only, no private interface exposed' ] },
 { n: '27', title: 'Qualification, scale and integrity', owner: 'g8', priority: 'P1', parent: ['P28', 'P30'], existing: 'ps-08 tools/passport-qualify, drills, cohort model', rows: [
  'Deterministic datasets 10k/100 providers, 100k/1k, 1m/10k, 10m/100k from a seeded generator with content digests',
  'Preflight limits for runtime, concurrency, spend, storage and memory with automatic abort; start small; disk rule enforced',
  'Honest labels generated, loaded, queried, sustained, modeled kept separate; an extrapolation is never a passed test',
  'Measures P50/P95/P99, failure rate, queue lag, index freshness, database contention, duplicate counts, access violations, storage, cost; before/after at equal workload',
  'Backup restore tested in isolation; links, permissions and revocations reconciled before access reopens (fail closed)',
  'Synthetic suite A: guest pharmacy receipt to activation to lab registration, released result, clinician-only sharing, revocation, voluntary Marketplace enrollment; reception cannot see report',
  'Synthetic suite B: two sites concurrent, shared family number, 50 local files, disputed claim, incorrect match, unmerge, verified recovery; no residual access',
  'Synthetic suite C: two guardians, changed authority, payer without medical access, lost device, new phone; independent valid access preserved',
  'Synthetic suite D: withdrawal during viewing, expired QR, amended result, queued delivery, offline resume; future retrieval stops, no claim to recall downloads',
  'Synthetic suite E: clinician departure, facility closure, market move; custody and history kept without unauthorized transfer',
  'Synthetic suite F: duplicate payment, repeated refund notification, final entitlement race, outage during registration, language switch while linking, Marketplace pause with outstanding appointments',
  'Synthetic suite G: restore from backup predating a withdrawal; reconcile latest revocations or fail closed',
  'Six entry points run separately for first registration, existing reuse, guest/manual, refusal, authorized release, isolation; posted evidence distinguished from local and simulator',
  'Stop rule: verified wrong-person link, unauthorized disclosure, duplicate charge or unexplained balance drift stops affected promotion and triggers correction and retest' ] },
 { n: '28', title: 'Priorities, release and completion', owner: 'g8', priority: 'META', parent: ['P28', 'P29', 'P30'], existing: 'ps-08 release manifest and handover, ps-01 manifest tools', rows: [
  'V2 manifest of all 28 sections with atomic rows, aggregated read-only from PROGRESS_g*.md',
  'Parent crosswalk V2 to SCALE_01 Part A and Part B',
  'Six-product entry matrix',
  'Index of SDK docs, permission policies, QR policies, event contracts, service mapping report, search fixtures, mode transitions',
  'Support runbook and cost dashboard pointers; capacity results; sanitized screenshot index',
  'Reproducible verification commands',
  'PR, merge SHA, workflow and deployed-version table; release gate checklist (typecheck, lint, build, contract, unit, persistence, integration, authorization, visual, localization, accessibility, e2e)',
  'Egyptian Arabic handover distinguishing built, fixture-tested, merged, deployed, hosted verified, review pending, blocked, deferred; exact unmet requirements, owners, next commands; no implied commercial approval from TEST',
  'P2 boundary specifications: advanced digital passes, Apple/Google Wallet, extended regional portability, broader offline, external developer portal, external partner certification, each with acceptance tests, cost/benefit, demand trigger, decision owner',
  'Scope freeze statement and real-use research preparation (activation, retention, safety, task speed) without recruiting or contacting anyone' ] },
];
export const GROUPS = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8'];
export const LABELS = ['PLANNED', 'RUNNING', 'BUILT', 'FIXTURE_TESTED', 'MERGED', 'DEPLOYED_TEST', 'VERIFIED_TEST', 'REVIEW_PENDING', 'BLOCKED', 'DEFERRED', 'UNVERIFIED'];
export const NEEDS_EVIDENCE = new Set(['MERGED', 'DEPLOYED_TEST', 'VERIFIED_TEST']);
export const DONE = new Set(['MERGED', 'DEPLOYED_TEST', 'VERIFIED_TEST']);
export const rowId = (n, i) => `P${n}-V2-R${String(i + 1).padStart(3, '0')}`;
