// KIORLY_ONE_PATIENT_APP_03 (V3): 13 sections split into atomic requirement rows. Row id = Pnn-V3-Rmmm (nn = V3 section, mmm = 1-based).
// Owners (V3 common brief, 18 Dec 2026): g1 audit/ADR/shell (01,03,04), g2 navigation + coming soon (05,06), g3 control center + marketplace activation (07,08),
// g4 links + notifications (09), g5 localization/store/growth (10,11), g6 release rehearsal + delivery gates + handover (12,13). Section 02 is the product outcome
// every group must preserve; its rows are owned by g1 (consolidation decision) and checked by g6 (T01-T12).
// priority: P0 required for the TEST rehearsal, P1 required for handover completeness.
export const SECTIONS = [
 { n: '01', title: 'Sequence, authority and dependency', owner: 'g1', priority: 'P0', rows: [
  'Verify the V2 predecessor handover (commits, build ids, deployed TEST state) and record the truthful execution status',
  'Single-owner lease on start and revalidated base revision',
  'Safety envelope recorded: AWS TEST only, synthetic users, no production, no live clinic, no store upload, no live DNS' ] },
 { n: '02', title: 'One patient-facing Kiorly app (product outcome)', owner: 'g1', priority: 'P0', rows: [
  'One patient app per platform (com.kiorly.app); Passport first, Marketplace a capability of the same app; Kiorly for Business stays separate',
  'No separate Passport, Marketplace, Pay or per-clinic patient apps; web, PWA and branded portals preserved',
  'Entitled care and records never require app installation, Marketplace membership or marketing consent' ] },
 { n: '03', title: 'Audit and consolidation decision', owner: 'g1', priority: 'P0', rows: [
  'Inventory of mobile repos, identifiers, flavors, build numbers, signing ownership, entitlements, update channels, associated domains, push, OAuth redirects, storage, drafts, accessibility, analytics',
  'Feature-to-destination map and duplicate routes/libraries list',
  'Architecture decision record choosing path A, B, C or D with evidence',
  'Storage schema upgrade, rollback compatibility, key changes, in-flight bookings, uploads and unsynced drafts tested',
  'Devices without a supported update accounted for; irreversible listing decisions flagged for owner approval' ] },
 { n: '04', title: 'Mobile architecture', owner: 'g1', priority: 'P0', rows: [
  'Thin shared shell: auth, scoped session, API client, tokens, localization, accessibility, navigation, deep links, notifications, consent-aware analytics, secure storage, validated config',
  'Passport, My Care, My Providers, family, Pay and Discover behind explicit module interfaces; no duplicate booking database, payment journal or identity',
  'Discovery loaded on demand with error boundary, timeout, cancellation, backoff; app start and Passport never await discovery',
  'No permission prompt at startup; baseline measured before and after with a regression budget' ] },
 { n: '05', title: 'Navigation and UX by stage', owner: 'g2', priority: 'P0', rows: [
  'Pre-launch four tabs Home, Appointments, Passport, Profile; dismissible frequency-limited Discover card; configurable fifth tab; never more than five',
  'Stable route ids, semantics, back behavior, scroll position and selected subject when a tab appears or disappears',
  'Home prioritizes next meaningful action; explicit active-person and provider indicators; relevant quick actions only',
  'States: new independent, invited, returning, no provider, pending claim, multiple providers, guardian, revoked, offline, slow, downtime' ] },
 { n: '06', title: 'Coming soon and early access', owner: 'g2', priority: 'P0', rows: [
  'Accurate per-area availability copy; no fake supply, false deadlines, unavailable booking buttons, forced update or misleading success',
  'Notify Me and Join Early Access with area, optional broad interests, learn more, user-controlled family invitation',
  'One waitlist record per eligible scope; states joined, pending verification, invited, unavailable, withdrawn, eligible; edit and unsubscribe',
  'Duplicate, multi-region, withdrawal and suppression checked immediately before test notification; no interest inference, no contact upload; test sinks only' ] },
 { n: '07', title: 'Control Center and remote activation', owner: 'g3', priority: 'P0', rows: [
  'Per-module visibility model HIDDEN..PAUSED mapped to V2 market modes by one documented decision table',
  'Scope by environment, country, governorate, city, district, vertical, service, platform, minimum build, cohort and deterministic rollout; most restrictive wins; cross-market denied',
  'Preview with synthetic persona, impacted audience, version diff, owner, reason, effective time, approval, audit, expiry, kill switch, rollback',
  'Validated versioned config with bounded cache age and safe defaults; missing, corrupt, expired, conflicting, out-of-order tested',
  'Server eligibility rechecked on every sensitive action including links; no downloaded executable behavior' ] },
 { n: '08', title: 'Marketplace activation and continuity', owner: 'g3', priority: 'P0', rows: [
  'Region and service launched independently; Egyptian TEST overlay (doctors, dental active, lab invite-only, imaging/pharmacy/nursing coming soon, second district off); UAE and Saudi hidden',
  'Reuse verified identity; user reviews terms and opts in; never auto-enroll; direct appointments continue after refusal',
  'Booking race, mid-checkout price or eligibility change, delayed payment callback, provider suspension and rollback validated',
  'Obligations (appointments, statements, refunds, results, complaints) preserved when discovery is paused' ] },
 { n: '09', title: 'Universal links and notifications', owner: 'g4', priority: 'P0', rows: [
  'One route registry for Universal Links, App Links, internal routes, web/PWA fallbacks, QR and push; domain association verified per flavor',
  'Link kinds mapped: receipt, lab result, imaging report, clinic appointment, dental plan, nursing visit, sharing, payment, arrival, provider invitation, Marketplace invitation',
  'Opaque expiring intents; signed-out, interrupted, wrong subject, delegated, expired, revoked, redeemed, unsupported build handled; opening never executes payment, grant or check-in',
  'One-time claims protected from previews; sensitive navigation and push bindings cleared on logout or persona change; no fingerprinting',
  'Notifications deduplicated, quiet hours honored, no health detail on lock screens' ] },
 { n: '10', title: 'Design, localization and store readiness', owner: 'g5', priority: 'P1', rows: [
  'Preview-only store metadata under Kiorly / كيورلي in ar, en, fr, es with separate prelaunch and launch copy; no submission',
  'RTL, French/Spanish expansion, long names, text scaling, contrast, screen readers, reduced motion, keyboard, touch, low-memory Android verified with coverage class stated',
  'Annotated real synthetic captures per stage; no fabricated screenshots' ] },
 { n: '11', title: 'Growth and privacy', owner: 'g5', priority: 'P1', rows: [
  'Safe event set from web landing to repeat use; accounts, people, devices, installations and cohorts kept separate; store click is not an install',
  'Patient App & Marketplace Growth view with denominators, cohort dates, exclusions, attribution confidence, small-cell suppression',
  'No clinical details, document names, raw searches, private links or exact location in marketing analytics; dashboard totals tested against independent counts' ] },
 { n: '12', title: 'Mandatory release rehearsal T01-T12', owner: 'g6', priority: 'P0', rows: [
  'Synthetic fixture and immutable expected records; before/after captures with assertions on screen, API, stored state, events, permissions and no unintended writes',
  'T01 upgrade of a prior supported install', 'T02 registration from six products and independently; context isolation',
  'T03 direct care with Marketplace disabled and discovery down', 'T04 hidden to active on one compatible binary',
  'T05 decline Marketplace and marketing; withdraw before dispatch', 'T06 area, vertical, cohort, platform, old build agree across UI, links and server',
  'T07 pause and recover with orders, held slots, payments, refunds', 'T08 every link state installed/uninstalled, auth, wrong dependent, expired, replayed, revoked',
  'T09 corrupt config, offline start, stale cache, module crash, interrupted sync', 'T10 four locales, RTL, assistive, low-end, browser fallback, lifecycle',
  'T11 metrics and communication suppression; no real send, payment or analytics contamination', 'T12 rollback of app/config and older clients; minimum version and irreversibility' ] },
 { n: '13', title: 'Delivery gates and handover', owner: 'g6', priority: 'P0', rows: [
  'Release-blocking conditions (wrong patient access, duplicated identity, double booking, duplicate payment, lost history, exposed private records, core broken by marketplace outage, unenforced eligibility) evaluated from rehearsal evidence',
  'CI evidence on final revisions: typecheck, build, unit, contracts, migration, native, web, accessibility, localization, security, cross-product journeys',
  'AWS TEST deploy via existing workflows; deployed SHA, app build, config version, association files and smoke verified; AWS deploy never proves a native app',
  'Safe AWS TEST defaults restored after rehearsals',
  'Egyptian Arabic handover with every required chapter and status ladder (implemented, merged, TEST deployed, native built, device verified, pilot eligible, publicly released)',
  'Final status stays UNRELEASED' ] },
];
export const LABELS = ['PLANNED', 'RUNNING', 'BUILT', 'FIXTURE_TESTED', 'MERGED', 'DEPLOYED_TEST', 'VERIFIED_TEST', 'REVIEW_PENDING', 'BLOCKED', 'DEFERRED', 'UNVERIFIED'];
export const NEEDS_EVIDENCE = new Set(['FIXTURE_TESTED', 'MERGED', 'DEPLOYED_TEST', 'VERIFIED_TEST']);
export const DONE = new Set(['MERGED', 'DEPLOYED_TEST', 'VERIFIED_TEST']);
export const rowId = (n, i) => `P${n}-V3-R${String(i + 1).padStart(3, '0')}`;
