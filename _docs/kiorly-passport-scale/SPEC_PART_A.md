# KIORLY_PASSPORT_SCALE_01: Part A specification (verbatim from the founder's assignment)

KIORLY PASSPORT • BUSINESS FIRST → CONNECTED CARE → MARKETPLACE → REGIONAL SCALE
Master implementation prompt | KIORLY_PASSPORT_SCALE_01 | English execution brief

Part A is the new assignment. Part B (the 32-section KIORLY_CLOSURE_32 predecessor) is context only and is not reproduced here; see the crosswalk in `CROSSWALK.md`. Do not dispatch Part B again. Reconcile its actual implementation and close dependencies relevant to Part A only. If evidence conflicts with previous reports trust reproducible current behavior. Register this change once, coordinate with live owners, preserve unrelated changes and do not restart the queue.

Act as accountable engineering, product, design, QA and delivery lead. Build working software through verified AWS TEST release. Do not stop at designs, migrations, screenshots, flags, PRs or queue entries. No routine approvals needed for reversible authorized development. Apply existing review, licensing, security and environment restrictions. Only synthetic isolated tenants on approved AWS TEST. Verify account, resources, database, queues, storage, endpoints and CI deployment targets before writes. No production, live clinics including Dr Ahmed, real invitations, payments, commercial launch, external submissions, credentials in output or cross-border health-data transfers. Prepare actual release procedures and exercise them in TEST. Human validation, legal review, provider agreements and market activation remain separate decisions.

## Before coding

Locate deployed apps, services, shared packages, contracts, schemas, Keycloak realms/configuration, feature evaluators, admin scopes, infrastructure and work queue. Record base commit and running build per surface. Map each numbered item to existing, partial, absent, blocked or verified behavior. Identify an owner, dependencies, acceptance cases, evidence and rollback for every action. Reuse established identifiers and event versions. Avoid parallel identity stores, calendars, financial journals, inboxes or patient apps. Resolve active branch conflicts through the owner. Run independent work while blocked, checkpoint after each phase and recheck dependencies. Do not report that a scheduled process is executing without a real run ID.

## Reference journey to implement first

An Egyptian clinic operating without Marketplace imports historical records, then registers a walk-in with no smartphone. The patient later claims the correct record, views a released report, books directly and pays a sandbox invoice. A second clinic requests demographics and one report. The patient approves only demographics, then explicitly grants temporary view of the report to a clinician. Reception never sees the report. Revoke access and verify everywhere. Enable discovery for one synthetic district only. The patient voluntarily joins without a new account, finds a participating lab, books against live TEST capacity, receives a result and returns to the original clinic. Pause discovery and verify both providers still work and existing bookings remain supported. Repeat with a dependent, wrong identity, refusal, low connectivity and four locales.

## 01 | Product boundaries

Keep six clear responsibilities. Identity authenticates accounts. Health Vault manages patient-accessible documents. Connect manages relationships. Consent evaluates scoped grants. Care coordinates bookings and service requests. Pay owns financial truth. Implement as existing modules or services with versioned APIs, not six mandatory new deployments. Separate local clinical record, patient-controlled profile, verified identity, private portal, public listing and commercial membership. No dependency on Marketplace availability for direct care. Apply to Clinic, Dental, Pharmacy, Laboratory, Radiology and Nursing, including standalone, branch and embedded editions.

## 02 | Lifecycle

Persist independent dimensions for local registration, invitation, registration started, verified contact, activated account, identity assurance, provider linkage, portal and Vault use, multi-provider links, Marketplace opt-in, activation, first completed booking, repeat, dormancy and closure. Track transition time, actor, source, reason, version and reversals. Define allowed transitions and derived metrics. Account closure must not erase required institutional history or silently reactivate marketing. Test active portal with Marketplace declined, contact verified without identity proof, revoked link and reactivation.

## 03 | Claim existing profile

Migration Hub imports local records without creating activated accounts or marketing audiences. Support verified invitation, visit QR, short-lived invoice link, reception code, portal request and assisted manual review. Require evidence appropriate to sensitivity independent of possession of a message. Display neutral responses before authorization. Never expose a patient list or use phone/name similarity alone. Show a minimal masked confirmation only after sufficient verification. Require affirmative link confirmation. Route competing claims, duplicate files and weak matches to restricted review. Notify via approved safe channel, provide dispute, freeze, unlink, reversible correction and downstream access revocation. Test 20,000 synthetic source records with duplicates, changed and shared numbers, orphan attachments and zero automatic activations. Reconcile counts before and after claim.

## 04 | Stable identifiers

Distinguish internal person ID, account subject, rotating shareable alias, local record number scoped to organization, relationship ID, delegation ID and ephemeral token. Keep internal IDs opaque and out of public URLs. Bind account to issuer and subject with explicit recovery. A global concept does not require a central global clinical database. Use market-scoped mappings and separately authorized linkage. Preserve origin, confidence, merge history and source record versions. Test collision of identical local numbers across institutions and one account managing several distinct people.

## 05 | Registration and reception

Offer four clear entry actions: find an authorized existing local record, scan Passport, invite patient to self-register, or continue manually. Keep care available without an account. Support OTP, email verification, passkeys where available, verified deep links, family invitations, assisted enrollment and optional NFC opening a public registration page. Staff cannot receive patient secrets or consent for them. Collect only needed fields progressively for booking, insurance, guardian verification and sensitive access. Show a preview before importing fields. Compare conflicts side by side and preserve verified local history. Handle duplicate submission, lost network, expired link, accessible fallback and shared devices.

Separate a static facility check-in code from a short-lived personal code. Static code opens a facility context only. Verify patient, appointment and location context before arrival, questionnaires, optional uploads, approvals, payment and private queue updates. Offer anonymous queue numbers and manual check-in. Test repeat scans and wrong branch. Target existing basic registration within 15 seconds and basic signup within 60 seconds, measuring verification delays separately.

## 06 | Activation touchpoints

Provide optional invitations at telephone booking, web confirmation, reception, queue, consultation completion, prescription, results, imaging, pharmacy receipt, payment, follow-up, nursing visit, dental plan, document request, printed invoice and legacy claim. Store source and campaign without medical content. Honor preferences, quiet hours, cooldown, suppression and deduplication. No account wall for otherwise entitled service or document delivery. Test declined invitation across channels and reissue after expiry. Separate transactional delivery from promotion.

## 07 | No-install access

Deliver responsive web, installable PWA where supported, patient portal and secure deep links into the one existing Android/iOS patient app with web fallback. Support low-memory devices, large text, keyboard, screen readers, Arabic RTL and slow networks. Optional biometric unlock uses OS APIs. Never cache sensitive pages indiscriminately. Clear session artifacts on sign-out and subject change. Test shared browser back navigation, abandoned drafts, expired session and reconnect. Provide private resume after reauthentication.

## 08 | Branded provider portal

Provision an unpublished branded draft on onboarding. Validate slug, custom domain ownership where supported, tenant isolation and safe return URLs. Offer approved logo, colors, Powered by Kiorly, public services, transparent prices, physicians, locations, access information, hours, directions, appointment availability, approved offers, insurance and contact. Direct portal stays competitor-free and independently usable. Private navigation covers profile, visits, appointments, prescriptions, released reports, labs, imaging, plans, documents, follow-ups, invoices, payments, outstanding balances, messages, family and permissions. Label provider and active patient prominently. Prevent unpublished drafts, private pages and files entering public indexes.

Provide booking button, embedded widget with restricted origins, WhatsApp and social links, business profile link, digital card, print-ready QR for branch, practitioner, poster, invoice and prescription. No personal data in public QR or attribution URLs. Verify accessible print, correct routing and withdrawal. Prepare pricing entitlements: core Passport, basic portal, basic sharing and record access free to patient, advanced branding/domain/engagement and enterprise integrations configurable, metered communication transparent. No live repricing.

## 09 | Marketplace listing drafts

Create private, versioned listing projections for each eligible provider, branch and practitioner. Populate only publishable data including credentials status, services, price, schedules, payments, insurance, media rights, languages, accessibility, public contact and cancellation policy. Never publish original license documents. Compare edited and source versions. Show preview, field errors, stale warnings, resubmission, explicit agreement, approver, publication log and unpublish. Material changes invalidate relevant approval.

Compute readiness with weights 15 profile, 20 verification, 15 service/pricing, 10 clinicians/specialty, 15 availability, 5 approved media, 5 location, 10 operational integration and 5 policies. Show contribution and fixes, version the formula and explain missing data. Incompatible vertical fields require approved alternate rubric. Verification, required license, terms, explicit publication consent and operational safety are hard gates even at 100. No automatic listing or public search on signup.

## 10 | Unified booking

Use one authoritative availability source across reception, provider website, portal, mobile, WhatsApp, Marketplace, referrals, external integrations, follow-up, campaigns and walk-ins. Model clinician, branch, chair, room, machine, capacity, home-visit travel buffers, preparation time, time zone, holidays, holds, expiry and waitlist. Commit reservations atomically. Idempotent create/reschedule/cancel, reconciliation, alternate offers and honest pending states. Preserve original slot until replacement commits where supported. Test last-slot race, expired hold during payment, late callback, stale external calendar, DST and listing pause. Direct visits remain direct. Persist immutable origin, assisting channel, agreement version, commission basis and override audit. Default direct commission zero unless explicitly contracted. Never reclassify historical visits after Marketplace enrollment.

## 11 | Patient inbox

Unify confirmations, changes, wait updates, bills, payment requests, available results, document requests, consent, follow-up, insurance, complaints and admin notices. Add permitted actions, snooze, read states, quiet hours, language/channel control, unsubscribe, deduplication and delivery tracking. Separate queued, delivered, read and action completed. Lock-screen messages omit medical details. Verify channel failure, retry, expired action, wrong family context and promotion opt-out. Use only synthetic sinks.

## 12 | Connected care timeline

Show a clinician-authored journey linking visit, investigations, prescription status, outstanding items, instructions, next appointment, accountable provider, balance and completion. Clearly label source, date, corrections, unavailable data and pending steps. Integrate existing Digital Twin as an optional accessible view. Do not infer diagnosis, prescribe, or create automated medical decisions. Test corrected result, canceled order and missing external result. Never infer completion just from an upload.

## 13 | Cross-provider service requests

Support lab, imaging, nursing, specialist follow-up, dental and permitted prescription workflows. Before discovery allow download, scoped sharing to chosen provider, external fulfillment and patient upload. After opt-in offer eligible comparisons on price, proximity, time, insurance and home availability. Preserve patient choice. Model issued, offered, accepted, rejected, scheduled, in progress, fulfilled, released, acknowledged, expired and canceled. Verify recipient and minimum necessary information at every handoff. Correlate status and financial references without sharing unrelated records. Test rerouting, refusal, duplicate fulfillment, nonparticipating provider and revocation.

## 14 | Patient-led provider connection

Implement Invite My Doctor, provider suggestion, connection request, request results, recipient-verified external viewing and optional provider claim. No subscription required to receive permitted documents. No open directory entry, unsolicited bulk outreach, incentives tied to clinical decisions or use of clinical documents for lead generation. Keep optional Business signup separate. Test impersonation review, forwarded link, revoked grant and duplicate invitation.

## 15 | Financial center

Show seller, patient/payor context, quotes, deposits, installments, paid/outstanding amounts, requests, receipts, refunds, disputes and permitted family payments. Offer prepay, facility payment, link, partial and split payment where supported. Provide co-branded invoice download and currency-aware totals. Use existing Kiorly Pay journal. Keep Business top-up independent. Support NearPay via existing approved sandbox capability only. Simulate delayed charge, payment pending, invoice failure, family payer with no clinical access and refund after discovery is paused. Verify one collection and exact reconciliation.

## 16 | Insurance readiness

Support insurer, membership, protected card media, plan dates, beneficiaries, approvals, claim references, available history and contributions. Distinguish patient-entered, provider-recorded and verified coverage with timestamp and source. Never promise reimbursement from a directory match. Expose approved network filters without sharing personal documents to search. Test expired card, denied coverage and dependent-specific benefits.

## 17 | Family workspace

Give every person a separate record and explicit context switch. Build shared calendar and permitted views for documents, expenses, payments, follow-up, contacts and delegation expiry. Support children, parents, spouses, carers, temporary proxies and multiple guardians under verified authority. Separate book, pay, view, upload, share and manage permissions. No relationship grants automatic access. Model disputes, guardian change, withdrawal, age transition and re-verification under market policy. Test payer-only account, expired proxy during file download, sibling isolation and changes across open tabs.

## 18 | Trust

Measure wait accuracy, provider cancellation, turnaround, response, completeness, credentials, freshness, complaint resolution and slot reliability with timestamps and denominators. Keep internal indicators private by default. No clinical quality inference. Separate private feedback from explicitly submitted public reviews for verified completed visits. Provide eligibility, duplicate prevention, moderation, appeal, withdrawal and safe provider response. Never publish private feedback retroactively. Test canceled booking, duplicate review and accidental disclosure. Label sponsored content clearly.

## 19 | Health Vault and portability

Organize profile, insurance, allergies, medication records, investigations, prescriptions, dental history, vaccines, surgeries, discharge documents, personal uploads and emergency contacts. Display source, issuer, subject, original date, publication status, version and correction history. Distinguish patient upload from provider-issued evidence. Support requests for release and correction. Quarantine unsafe uploads, enforce size/type limits, check integrity and protect previews. Emergency card is optional, minimized and pending qualified review.

Export selected files, date range, provider or all eligible records in readable PDF and structured formats. Use validated FHIR profiles or DICOM integrations only where supported. Document exact version, mapping gaps and conformance results. Track export job, manifest, encryption, recipient verification, access history, expiry and cleanup. Test consent change during export, interrupted download, stale report and unsupported format. Do not claim portability of unavailable records.

## 20 | Consent center and QR sharing

Display requester identity, facility, role, purpose, named patient, requested fields or files, action, expiry and impact. Allow approve selected, deny, one-time, visit-bound, one hour, 24 hours, seven days or appropriately authorized ongoing grants. Separate view, download, import and future synchronization. No preselected optional medical or marketing grants. Example Arabic: «عيادة النور بتطلب بيانات التواصل وتقرير واحد. اختار اللي تحب تشاركه وحدد المدة». Make caregiver context explicit.

Issue short-lived opaque challenges without clinical identifiers. Bind to intended recipient, session, purpose, patient and grant version. Enforce expiry, atomic one-time redemption, rate limits, anti-replay and explicit recipient verification. Never log raw tokens. Server authorization must combine role, relationship, resource, tenant, purpose, legal basis, status, time and policy on every request including images, background jobs and exports. A login is insufficient. Provide patient access history, consent receipts and withdrawal. Invalidate outstanding links, queued work and cached access. Document what already downloaded copies or legitimately retained institutional records cannot be recalled. Test concurrent redemption, forwarding, partial approval, volume limits, staff transfer and revocation across client sessions.

Keep care, administration, reminders, family access, document sharing, optional marketing, offers, waitlist and Marketplace participation distinct. Declining one optional purpose must not block care. Make data-use and retention review per market a hard launch dependency.

## 21 | Recovery and exceptions

Build trusted device management, recovery, alternate verification, lost device logout, suspicious event notices, account freeze, recovery audit and restricted manual escalation. Cover changed phone, reassigned SIM, inaccessible email, shared contacts, duplicates, wrong linkage, name change, relocation, age transition, contested representation and deceased account requests. No automatic family inheritance. Prevent takeover via contact reset. Test frozen account, recovery while a share is active, reversible unmerge and revalidation of affected permissions. Keep local assisted care available.

## 22 | Supply and demand intelligence

Create Control Center reports by authorized market, city, district, specialty, service and provider type. Count verified, opted-in, genuinely bookable supply, unique available slots, geographic gaps, published price ranges, wait, freshness, unconfirmed availability, integrations and permitted demand. Deduplicate shared resources. Suppress low-volume cohorts, restrict drill-down and protect exported aggregates. Never infer marketing audiences from private diagnoses, appointments, results or provider lists. Show observation period, missing data and data quality. Test dense, dispersed and zero-supply districts. Recommend where to recruit based on permitted evidence.

## 23 | Launch readiness engine

Calculate a separate market readiness index with weights 20 qualified supply density, 20 availability, 15 geographic coverage, 10 completeness/pricing, 10 authorized demand, 10 booking reliability, 5 support, 5 payment/refund readiness and 5 complaint handling. Define documented normalization, minimum sample, lookback, freshness, owner and version per metric. Missing required evidence yields INSUFFICIENT_DATA. Display reasons, scenario preview and next fixes. No automatic launch based on score.

Implement NOT_READY → INTERNAL_TEST → INVITE_ONLY → LIMITED_PILOT → SOFT_LAUNCH → PUBLIC_LAUNCH → SCALE_READY and PAUSED from any active stage. Restrict scope by country, governorate, city, area, specialty, provider type and service. Most restrictive applicable gate wins. Include server enforcement, dry run, two-person review for live transitions, audit, effective time, targeted rollback and kill switch. Simulate all stages only inside isolated TEST. Clear listing caches, indexes and widgets on pause. Preserve existing obligations, appointment recovery, provider direct operations, records, support and refund paths. Restart only after requalification.

## 24 | Waitlist

Offer voluntary signup with city, area, broad service interests, channel and language. Confirm purpose, timestamp and notice version. Permit edit, unsubscribe and deletion requests. Enforce caps, duplicate handling, geographic targeting and suppression immediately before delivery. No medical inference, automatic enrollment or live outreach. Verify opt-out after campaign scheduling, region move and repeated requests.

## 25 | Activation without repeat registration

Reuse existing verified Passport session and approved profile fields with explicit Marketplace terms and separate communication choices. Request only missing required information. Allow later opt-out without deleting local care. Revalidate delegations for the new purpose. Providers review public projection, contract, commissions, schedule, prices and policies. Preserve provider-originated, marketplace-originated and patient-initiated cross-provider relationships per event. Test prior customer booking through a new channel, terms upgrade, declined terms and no unauthorized competitor promotion.

## 26 | One patient application

Before launch prioritize Home, My Providers, appointments, Vault, journey, payments, inbox, family, QR and privacy. After eligibility and choice progressively expose Discover, doctors, dental, labs, pharmacy, imaging, nursing, comparison, booking, reviews and approved offers. Preserve navigation, drafts and deep links when toggling. No second app or provider-specific fork. Localize web, mobile, messages, receipts, PDFs, help and errors in Arabic, English, French and Spanish. Verify language switch, actual RTL layout, native builds, screen readers, text zoom, focus, contrast, reduced motion, weak connection, time zones and currency. Supply synthetic screenshots and task guides per role, including recovery and denied states. Label translations needing human review.

## 27 | Growth measurement

Build an event dictionary with event ID, version, allowed purpose, pseudonymous scope, timestamp, channel, synthetic marker and deduplication. Keep analytics identifiers separate from clinical keys. No raw contact, free-text health queries, document details or sharing tokens. Test replay, out-of-order events, opt-out and exclusion of staff and synthetic traffic from commercial figures.

Show distinct local records, uniquely linked persons, activated accounts, verified identities, portal monthly active users, multi-provider use, waitlist, opt-in, Marketplace monthly active users, first confirmed and completed bookings, repeats, direct rebooking, self check-in, consent withdrawals, sharing success, invitation source, provider-to-patient and patient-to-provider conversion. Distinguish people, accounts, bookings and relationships. Measure cost per incremental activation and first completed Marketplace patient including messaging, incentives, support and attributed acquisition costs. Define attribution windows and compare eligible cohorts. Do not report unlinked records as unique patients.

Provisional hypotheses: 40–60% invitation activation, >=85% registration completion, >=30% self check-in among eligible arrivals, >=35% returning within 90 days, >=20% voluntary opt-in among eligible active users. Report raw counts, time windows, confidence and immature cohorts. Zero confirmed false links or unauthorized disclosures required. No conversion target justifies coercion.

Reproduce the illustrative forecast in an editable sensitivity model. 30 new providers monthly, 100 registrations per active provider-month, 25% duplicate assumption, 50% activation and 20% opt-in. With immediate full-month participation and no attrition, 2,340 provider-months yield 87,750 modeled activations and 17,550 potential opt-ins after twelve months. Model onboarding lag, churn, repeated invitations, unverified contacts and booking conversion separately. Never present as observed growth.

## 28 | Must-have acceptance

Track 15 independent acceptance rows. P0 identity, branded portal, historic claim, QR registration/sharing, granular consent, provider relationships, shared booking, service catalog, listing drafts, Vault, financial history and recovery. P1 family, cross-provider requests and activation/readiness. Implement both levels. No affected feature goes live with failed safety or dependency checks. Prove each using positive, refused, revoked, wrong-branch, wrong-person, retry and interrupted cases where applicable. Capture UI, API, persisted state, audit and safe downstream effects. Missing device or private SDK means unverified, never pass.

## 29 | Scope discipline

Exclude social networking, incentives for medical procedures, health-data sales, medical-history targeting, unrestricted wallets, blockchain identity, blanket sharing, separate apps per clinic or Passport, full insurer administration, speculative microservices and AI expansion. Do not retire unrelated deployed features. Keep optional commercial modules separately switchable. Every addition requires an accountable owner, user outcome, cost estimate and support path.

## 30 | Launch and regional expansion

Wave A Business First. Prove registration, recovery, claim, portal, manual fallback, check-in, direct calendar, Vault, invoice and private delivery with discovery disabled. Test standalone independence in every vertical.

Wave B Connected Care. Verify consent, family, inbox, referrals, financial reconciliation, readiness and private listings. Include nonparticipating providers and off-platform fulfillment. Require evidence of user comprehension and operational support before real pilot.

Wave C Marketplace. Run a synthetic Egypt micro-market, invitation cohort, limited branches, one specialty, then adjacent districts and verticals. Verify slot truth, support capacity, refund readiness, patient choice and provider agreement. Simulate rollback with in-flight bookings. Never let a calendar deadline override evidence.

Wave D Scale. Compare supply gaps, successful bookings, repeat use, provider retention, cancellation, support minutes, cost per active user, gross contribution, reconciliation and reliability by cohort. Expand only after measuring meaningful volumes across agreed observation windows. Pre-register decision thresholds before analysis. Record the accountable go/no-go owner. Model conservative, expected and peak demand. Run bounded isolated capacity and restore drills with regional failover restricted to approved boundaries.

Wave E Market replication. Prepare country configuration packs for Egypt on Huawei Cairo, UAE on AWS and Saudi Arabia provider pending. Future GCC, Middle East and European markets follow the same review process. Include language, currency, minor units, time zones, holidays, local identifiers, guardian rules, insurance, provider licensing, consent/retention, accessibility, invoice/tax rules, payment adapters, communication channels, domain, data location, backups and support hours. Separate policy from code. Require verified local decisions before activation. Test via emulated market contexts on AWS TEST using synthetic records only. No foreign cloud deployment. Produce disaster recovery, exit/export, operational staffing, cost and local readiness plans.

Hard stop signals include wrong-person link, unauthorized disclosure, cross-tenant access, double charge, unexplained money difference, critical record loss and active unsafe availability. Pause affected rollout, protect continuity, preserve restricted evidence, assign incident owner, repair, independently retest and require reapproval. Never automate destructive reversal of medical or financial history.

## DELIVERY AND RELEASE

Implement expand-compatible schema changes and tested rollback. Establish contract tests for claim, link, grant, revoke, release, view, import, booking, payment, publication and region gates. Validate old clients and concurrent edits. Include truth tables for viewer vs payer vs importer, source of booking vs fee, and launch state vs channel. CI must fail if an active action lacks scoped authorization, tests or required localized guidance. Test deep links, accessibility, network failure, audit and transactional consistency against real isolated persistence. Use deterministic independent fixtures. No hard-coded pass, suppressed failure, simulated human approval or green status from a code merge.

Create component-owned PRs, run required checks on final revisions, enable protected auto-merge when eligible and deploy only through existing authorized AWS TEST workflows. If merge triggers live, keep it blocked and use a safe TEST-only route. Verify build IDs, effective flags and hosted role journeys after the final combination. Roll back only the affected reversible TEST increment on failure. Maintain unrelated work. No production switch, app store upload or real invitations.

Deliver a 30-section traceability matrix, predecessor crosswalk, architecture and data-flow diagrams, consent and access matrices, actual synthetic evidence per locale, test and deployment links, reconciliation pack, launch simulator, market packs, operating runbooks, rollback drill, cohort model, owner decisions and Egyptian Arabic handover. Include reproducible commands, exact PR/build, defects, skips, blockers, untested surfaces, next action and one safe resume command. Report engineering, merged, TEST deployed, hosted verified, pilot eligible and live commercial evidence separately. Continue through all authorized unblocked work. After reading Part B, begin Part A immediately.

END PART A

## MANDATORY FINAL RELEASE PROCEDURE

1. Publish a traceability report for all 32 sections and every atomic requirement. Include before/after evidence, artifacts, remaining gaps, decisions and excluded scope. Produce both machine-readable and readable outputs in the existing private engineering workspace. Keep PHI, secrets, customer screenshots, sensitive incident detail and internal evidence out of public repositories.
2. Deliver runnable seed/reset, build, test, reconciliation, capture, performance, restore-check, release-verification and resume commands using actual project paths. Include dependency installation, safe environment checks and expected exit codes. Run them from a clean checkout or document exact blockers. Avoid placeholder scripts. Include fixture provenance, scenario IDs, test counts, skips, failures and retry history.
3. Separate PRs by bounded ownership and dependency. Use compatible schema expansion, package publication only to authorized internal targets, backend compatibility, UI rollout, TEST flags and post-deploy validation in that order where applicable. Run required CI on final commits. Auto-merge eligible changes respecting repository rules. Include exact PR URL, merge SHA, CI run and artifact digest. Confirm previous unrelated work is preserved. If a branch also deploys live on merge, obtain a verified TEST-only path before merging or leave that PR blocked. Never trigger a live release.
4. Deploy only verified compatible increments through existing isolated AWS TEST workflows. Read back the running version per service and compare with the release manifest. Verify synthetic role journeys, effective flags, TLS, canonical hosts, route health, media, migrations, logs, metrics and reconciliation after deploy. Re-run critical journeys after the final cross-repository combination. If regression occurs, halt promotion, revert the affected TEST release safely, retain evidence and correct the cause. Never overwrite unrelated releases or automatically reverse irreversible data changes.
5. Provide release manifest, architecture and data-flow diagrams, risk register, cost workbook, UX timing report, 4-language visual evidence index, hardware matrix, migration certificates, payment reconciliation pack, security/restore record, pilot kit, financial model and acceptance dashboard. Reuse existing artifacts, link authoritative versions and avoid duplicate paperwork. Include a reproducible maintenance gate so future features require ownership, tests, translations, guides and evidence.
6. Final handover in Egyptian Arabic with English technical names. Start with actual outcome and immediate launch blockers. Supply 32 numbered rows in original order, each showing scope, implemented change, tested cases, merge, deployment, verification, residual risk, proof link and next action. Show separate counts for code, hosted verification and real-world outcomes. List actual running jobs and queued items with execution mechanism. If unfinished, preserve a machine-readable checkpoint and one precise resume command. Never say a queued job is running, a mock is live, a merged PR is deployed, or a pilot is commercially successful without evidence.

START NOW. Read the current state first, establish isolation, build the 32-section manifest and execute the highest-risk unblocked work through verified AWS TEST delivery. The founder's later note asked for "live aws as well": production AWS does not exist (marketplace production account id is a placeholder, needs the founder), so the only live-adjacent target is the already authorized Clinic live-pilot `Deploy to AWS` workflow. Do not stop at planning or ask the founder to choose routine implementation details.
