/**
 * Classification tables for scripts/admin-separation/inventory-ops.mjs (data only).
 * Every rule carries `why` (the one-line justification printed in the inventory). First matching rule wins.
 * `label`: CODE-READ (the code or a committed boundary file states it) | UNVERIFIED (judgement: dir name, registry zone or owner not confirmed).
 * `evidenceRe` (optional): regex whose first match in the file gives the evidence line (else the first class / route / delegate line).
 * No private product names, no secrets, no real data.
 */

export const CLASSES = {
  ADMIN_OWNED: 'Management-plane code or data that exists only to run the Admin Control Center (UI, orchestration, admin-only records, read projections). Moves to kiorly-admin-control-center.',
  MARKETPLACE_OWNED: 'Marketplace domain logic or data (catalogue, growth, leads, feedback, public site). Stays in Marketplace; Admin calls its owner API.',
  PROVIDER_OWNED: 'Provider Services domain (booking core, provider availability, safety alerts). Admin calls its owner API.',
  PRODUCT_OWNED: 'Business product domain (Clinic+Nurse, Pharmacy, Lab, Dental, Radiology): clinical or billing source of truth. Admin only reads signed projections.',
  PASSPORT_OWNED: 'Passport identity, consent, patient profile, organisation registry, sessions and role assignments. Admin never becomes a second identity or authorisation authority.',
  PAY_OWNED: 'Money movement and ledger (PaymentIntent, Refund, Payout, Ledger*, PSP settlement, commission claims). No second ledger in Admin.',
  PLATFORM_OWNED: 'Platform kernel services: control plane (flags, approvals), audit trail, messaging and comms, outbox, reliability, provider adapters, reference data.',
  SHARED_LIBRARY: 'Library or contract consumed by pinned version (UI components, contracts, auth guards). Not owned by any single product.',
  TEMPORARY_COMPATIBILITY: 'Exists only because Admin is embedded in the Marketplace process today (composition roots, in-process barrels, generated clients, host-edition logic). Has a named removal phase; no permanent owner.',
};

const R = (id, cls, why, extra = {}) => ({ id, class: cls, why, ...extra });
const PL = 'platform'; const MP = 'marketplace';

// ------------------------------------------------------------------ backend file rules
export const FILE_RULES = [
  // ---- Ops module (platform package, src/ops): specific files first
  R('OPS_GOD_CONTROLLER', 'TEMPORARY_COMPATIBILITY', 'facade controller injecting Catalog/Bookings/Trust/Clinic-circuit ports, PayService, OutboxService, MessagingHub, EngagementService and FlagsService in one process; each route re-homes to its owner (see the route rows)', { match: { repo: PL, dir: 'ops', fileRe: '^ops\\.controller\\.ts$' }, evidenceRe: 'export class OpsController', label: 'CODE-READ' }),
  R('OPS_DTO_FOLLOWS_GOD_CONTROLLER', 'TEMPORARY_COMPATIBILITY', 'DTOs of the facade controller routes; they travel with the owner of each route', { match: { repo: PL, dir: 'ops', fileRe: '^ops\\.dto\\.ts$' }, label: 'CODE-READ' }),
  R('OPS_COMPOSITION_ROOT', 'TEMPORARY_COMPATIBILITY', 'NestJS composition root that registers 21 controllers and their providers inside the host service (mounted by Marketplace app.module.ts); replaced by an Admin runtime module in A3', { match: { repo: PL, dir: 'ops', fileRe: '^ops\\.module\\.ts$' }, evidenceRe: '@Module\\(', label: 'CODE-READ' }),
  R('OPS_PRESENCE_MODULE', 'TEMPORARY_COMPATIBILITY', 'supplies the OPS_SAFETY_CONSOLE port token so the in-process Ops module can start in services that lack the safety console', { match: { repo: PL, dir: 'ops', fileRe: '^ops-safety-console-presence\\.module\\.ts$' }, label: 'CODE-READ' }),
  R('OPS_PUBLIC_BARRELS', 'TEMPORARY_COMPATIBILITY', 'in-process export barrel that Marketplace and Provider code imports (@kiorly/platform/ops/ops-public, ops-growth-public); the seam A1 replaces with versioned contracts', { match: { repo: PL, dir: 'ops', fileRe: '^ops(-growth)?-public\\.ts$' }, label: 'CODE-READ' }),
  R('OPS_AUDIT_CHAIN', 'PLATFORM_OWNED', 'hash-chain seal and verify over the platform AuditLog table (AuditChainCheckpoint is also written by comms-audit.ts); Admin only exposes verification', { match: { repo: PL, dir: 'ops', fileRe: '^audit-integrity\\.' }, evidenceRe: 'auditChainCheckpoint', label: 'CODE-READ' }),
  R('OPS_IDP_PROJECTION', 'TEMPORARY_COMPATIBILITY', 'local projection and mirrored types of Passport IdP governance ("Passport remains SoR ... until IDP-08 wires live probes"); shrink to a thin Admin UI plus the Passport client', { match: { repo: PL, dir: 'ops', fileRe: '^idp-(provider-(ops|lifecycle|contract|permissions)|payload-digest)' }, label: 'CODE-READ' }),
  R('OPS_ACTIVITY_POLICY', 'MARKETPLACE_OWNED', 'provider follow-up activity thresholds consumed by the Marketplace growth-ops module through ACTIVITY_POLICY_PORT (W433 note in ops-growth-public.ts); only hosted here so Provider 360 can read them', { match: { repo: PL, dir: 'ops', fileRe: '^activity-policy' }, label: 'CODE-READ' }),
  R('OPS_PASSPORT_CLIENTS', 'ADMIN_OWNED', 'Admin-side client or adapter for a Passport door (activity signal, IdP control plane, MAPR seat approvals); Passport stays the authority', { match: { repo: PL, dir: 'ops', fileRe: '^(passport-(activity|idp-control-plane)|unavailable-activity-signal|activity-signal|control-center-seat-assignment-passport)' }, label: 'CODE-READ' }),
  R('OPS_PRODUCT_READ_CLIENTS', 'ADMIN_OWNED', 'Admin-side signed read client or validators for product billing and adoption doors; products own the billing source of truth, an unreachable product is UNAVAILABLE not zero', { match: { repo: PL, dir: 'ops', fileRe: '^(product-billing-projection|partner-read-contracts|billing-read|executive-authoritative-billing|executive-billing-projection|product-adoption-partner-enrichment|renewal-retention-contracts|control-center-migration-hub)' }, label: 'CODE-READ' }),
  R('OPS_SEAT_PROJECTION', 'ADMIN_OWNED', 'derived, versioned seat inventory under a Passport MigrationApproval; explicitly "never a second permission kernel" (FINAL-GAP-04)', { match: { repo: PL, dir: 'ops', fileRe: '^control-center-seat-(assignment-apply|projection-authority)' }, label: 'CODE-READ' }),
  R('OPS_CMS', 'ADMIN_OWNED', 'content publishing and digital-asset tooling written only by the Control Center (read by public-site); data placement still PLATFORM, see the model decisions', { match: { repo: PL, dir: 'ops', fileRe: '^control-center-cms-' }, label: 'CODE-READ' }),
  R('OPS_CONTROL_CENTER_LOGIC', 'ADMIN_OWNED', 'Control Center business logic (scope, approvals, audit centre, calendar, commercial, cost, customer success, exceptions, JIT, reporting, secure export, support) with no foreign-owner write in the source', { match: { repo: PL, dir: 'ops', fileRe: '^(control-center-|executive-|internal-dashboards|ops-queue-board|dashboard-layout|customer-health|support-|active-usage|admin-operation-inventory|secret-ref|ops-growth|idp-)' }, label: 'CODE-READ' }),
  R('OPS_DEFAULT_ADMIN', 'ADMIN_OWNED', 'file of the Ops module not covered by a specific rule; default is Admin because the module is the Control Center backend', { match: { repo: PL, dir: 'ops' }, label: 'UNVERIFIED' }),

  // ---- Enterprise-Ops (platform package)
  R('ENT_APPLIERS', 'TEMPORARY_COMPATIBILITY', 'applies governed actions by calling OrganizationRegistryService, ReliabilityService and AuthSessionService in-process and writing role/trust cases; target: Admin issues commands to the owners through contracts', { match: { repo: PL, dir: 'enterprise-ops', fileRe: '^enterprise-appliers\\.service\\.ts$' }, label: 'CODE-READ' }),
  R('ENT_ADMIN', 'ADMIN_OWNED', 'governed actions, approvals, incidents, compliance and trust-safety case workflow of the Control Center', { match: { repo: PL, dir: 'enterprise-ops' }, label: 'CODE-READ' }),

  // ---- other directories that host admin controllers (registry zone, or an explicit override)
  R('DIR_PAY', 'PAY_OWNED', 'Pay control, money operations and settlement controllers; ledger and PSP records are Pay-owned (table-database-map payLedger)', { dirDefault: true, match: { dir: ['pay', 'patient-pay', 'pay-owner-port'] }, label: 'CODE-READ' }),
  R('DIR_FINANCE_DOCS', 'PAY_OWNED', 'finance documents (invoices, statements) derive from Pay records; owner not stated in the registry', { dirDefault: true, match: { dir: ['finance-documents', 'accounting-period'] }, label: 'UNVERIFIED' }),
  R('DIR_COMMISSIONS', 'PAY_OWNED', 'commission claims, collection and payout math (CommissionClaim); commission policy and rate configuration may belong to Marketplace, see decision', { dirDefault: true, match: { dir: ['commissions'] }, label: 'UNVERIFIED' }),
  R('DIR_PASSPORT_IDENTITY', 'PASSPORT_OWNED', 'identity registry, relationships, EMPI, passport hub, patient profile and consent controllers; registry classes them as shared platform services but the data is identity data', { dirDefault: true, match: { dir: ['organization-registry', 'relationships', 'empi', 'passport', 'passport-v2-g1', 'patient', 'family-hub'] }, label: 'UNVERIFIED' }),
  R('DIR_PLATFORM_KERNEL', 'PLATFORM_OWNED', 'control plane (flags, approvals, actor directory), comms and messaging, channel config, provider adapters, reliability, status, reference data, markets, policy, translations', { dirDefault: true, match: { dir: ['control-plane', 'comms', 'comms-owner-port', 'messaging', 'channel-config', 'providers', 'reliability', 'status', 'reference-catalogue', 'content-i18n', 'kiorly-markets', 'market', 'policy', 'partners', 'qualification', 'ai-gateway', 'webhooks', 'outbox', 'engagement', 'address', 'country-policy', 'service-ports', 'sandbox', 'demo'] }, label: 'UNVERIFIED' }),
  R('DIR_HELP_CENTER', 'ADMIN_OWNED', 'permission-aware Help Center and role-aware User Guide of the console (admin/internal/help); reading help grants no operational authority', { dirDefault: true, match: { dir: ['help'] }, evidenceRe: "@Controller\\('admin/internal/help'\\)", label: 'CODE-READ' }),
  R('DIR_SHARED_LIBS', 'SHARED_LIBRARY', 'platform library directory (guards, ids, errors, prisma wiring, observability)', { dirDefault: true, match: { dir: ['common', 'prisma', 'platform', 'observability', 'health', 'canonical-json', 'flag-snapshot', 'media-purge', 'share-token', 'site-plans-lib', 'sync-contract', 'wallet-issuance', 'product-plans', 'kiorly-link', 'safety', 'entry', 'service-profile', 'test-kit', 'service-exclusions', 'auth'] }, label: 'CODE-READ' }),
  R('DIR_MARKETPLACE', 'MARKETPLACE_OWNED', 'Marketplace-zone module (ownership-registry zone MARKETPLACE, STAYS): growth, leads, feedback, care hub, continuity, diagnostics, Rx relay, Passport V2/V3 feature modules, public site, insurance, automation, SEO', { dirDefault: true, match: { repo: MP } , label: 'CODE-READ' }),
];

// ------------------------------------------------------------------ platform files outside ops/ that the admin surface depends on for authorisation and cross-zone reach
export const EXTRA_ADMIN_FILE_RES = [
  { repo: 'platform', re: '^src/auth/(control-center-|internal-roles|kiorly-roles|admin-route-classification|explain-effective-access|finance-scope|flag-owner|break-glass|privileged-access|scoped-role|jwt-auth|mfa-claims|assignments-public|auth-denial|token-verifier)' },
  { repo: 'platform', re: '^src/common/(auth|abac-dimensions|assignment-scoped-query|partner-http|malware-scan|cdn-purge-mode|provider-acquisition-flag)\\.ts$' },
  { repo: 'platform', re: '^src/common/ports/(ops-zone|owner-reads|service-handles|provider-acquisition|product-plans)\\.port\\.ts$|^src/common/ports/service-handles\\.ts$' },
];
FILE_RULES.unshift(
  R('AUTH_POLICY_TABLES', 'TEMPORARY_COMPATIBILITY', 'Control Center role, workspace and route-classification tables compiled into the shared package and mirrored by hand in the SPA (lib/workspaces.ts, roleAccess.ts, drift-tested); target: Passport-issued claims plus an owner-declared route classification contract (A1)', { match: { repo: PL, pathRe: '^src/auth/(control-center-|internal-roles|kiorly-roles|admin-route-classification|explain-effective-access|finance-scope\\.|finance-scopes|flag-owner)' }, label: 'CODE-READ' }),
  R('AUTH_GUARD_LIBRARY', 'SHARED_LIBRARY', 'guard, token and claim helpers every service embeds by pinned version (JWT guard, MFA claims, scoped role assignments, break-glass, privileged access)', { match: { repo: PL, pathRe: '^src/auth/(jwt-auth|mfa-claims|assignments-public|auth-denial|token-verifier|scoped-role|break-glass|privileged-access|finance-scope\\.guard)' }, label: 'CODE-READ' }),
  R('COMMON_CROSS_ZONE_PORTS', 'TEMPORARY_COMPATIBILITY', 'in-process port or handle through which Ops reads or calls other owners (ops-zone, owner-reads, service-handles, provider-acquisition, product-plans); replaced by owner contracts and projections (A1, A4)', { match: { repo: PL, pathRe: '^src/common/ports/' }, label: 'CODE-READ' }),
  R('COMMON_SHARED_HELPERS', 'SHARED_LIBRARY', 'shared decorators and helpers used by Ops (auth decorators, ABAC dimensions, assignment-scoped query, partner HTTP, malware scan, CDN purge mode)', { match: { repo: PL, pathRe: '^src/common/(auth|abac-dimensions|assignment-scoped-query|partner-http|malware-scan|cdn-purge-mode|provider-acquisition-flag)\\.ts$' }, label: 'CODE-READ' }),
);

// Marketplace integration tests that exercise the admin surface (matched by file name under apps/api/test)
export const INT_TEST_RULES = [
  R('INT_TEST_GROWTH', 'MARKETPLACE_OWNED', 'integration test of a Marketplace growth admin surface', { match: { pathRe: 'growth-' } }),
  R('INT_TEST_COMMS', 'PLATFORM_OWNED', 'integration test of the platform comms admin surface', { match: { pathRe: 'comms-admin' } }),
  R('INT_TEST_CONTROL_PLANE', 'PLATFORM_OWNED', 'integration test of the platform control plane (flags, step-up)', { match: { pathRe: 'control-plane' } }),
  R('INT_TEST_ADMIN', 'ADMIN_OWNED', 'integration test of the Control Center admin surface (runs against the Marketplace process today; A3 moves it to the Admin runtime)', { match: { pathRe: '.' } }),
];
export const INT_TEST_FILE_RE = 'control-center|admin-route|internal-roles|internal-events|ops-role|comms-admin|growth-admin|growth-ops|control-plane';

// ------------------------------------------------------------------ per-route rules (applied before the controller-file class)
export const ROUTE_RULES = [
  R('ROUTE_OPS_PROVIDER_DIRECTORY', 'MARKETPLACE_OWNED', 'provider directory read and sync go through the OPS_CATALOG port, the Marketplace catalogue', { controllerRe: '^OpsController$', routeRe: '^admin/providers(/|$)' }),
  R('ROUTE_OPS_BOOKINGS', 'PROVIDER_OWNED', 'booking list, timeline, home-visit gate metric and booking reconciliation run on the booking core (BookingIntent, BookingEvent are PROVIDER in table-ownership.json)', { controllerRe: '^OpsController$', routeRe: '^admin/(bookings|home-visits|reconciliation)(/|$)' }),
  R('ROUTE_OPS_OUTBOX', 'PLATFORM_OWNED', 'outbox list, stats and replay operate on the platform outbox library', { controllerRe: '^OpsController$', routeRe: '^admin/outbox(/|$)' }),
  R('ROUTE_OPS_TRUST', 'MARKETPLACE_OWNED', 'moderation and complaint resolution go through the OPS_TRUST port, the Marketplace trust module', { controllerRe: '^OpsController$', routeRe: '^admin/(moderation|complaints)(/|$)' }),
  R('ROUTE_OPS_LIQUIDITY', 'MARKETPLACE_OWNED', 'marketplace supply and demand liquidity view over the catalogue and bookings ports', { controllerRe: '^OpsController$', routeRe: '^admin/liquidity$' }),
  R('ROUTE_OPS_CIRCUITS', 'PRODUCT_OWNED', 'Clinic circuit breakers read through OPS_CLINIC_CIRCUITS', { controllerRe: '^OpsController$', routeRe: '^admin/circuits$' }),
  R('ROUTE_OPS_MESSAGING', 'PLATFORM_OWNED', 'message log, stats, simulate and delivery tick operate on the platform MessagingHub', { controllerRe: '^OpsController$', routeRe: '^admin/(messages|messaging)(/|$)' }),
  R('ROUTE_OPS_AUDIT_LOG', 'PLATFORM_OWNED', 'reads the platform AuditLog table', { controllerRe: '^OpsController$', routeRe: '^admin/audit-log$' }),
];

// ------------------------------------------------------------------ injected type -> owner (couplings)
export const SERVICE_TOKEN_OWNER = {
  OPS_CATALOG: 'MARKETPLACE_OWNED', OPS_BOOKINGS: 'PROVIDER_OWNED', OPS_TRUST: 'MARKETPLACE_OWNED', OPS_CLINIC_CIRCUITS: 'PRODUCT_OWNED', OPS_SAFETY_CONSOLE: 'PROVIDER_OWNED',
};
export const TYPE_OWNER_HINTS = [
  { re: /^PayService$|^Pay[A-Z]\w*Service$/, owner: 'PAY_OWNED' },
  { re: /^(OutboxService|ZoneReads|ServiceHandles|PrismaService|ProductPlansReadPort|Reflector)$/, owner: 'SHARED_LIBRARY' },
  { re: /^(FlagsService|MessagingHub|EngagementService|ReliabilityService)$/, owner: 'PLATFORM_OWNED' },
  { re: /^(AuthSessionService|OrganizationRegistryService|PassportMaprReader|PassportIdpControlPlaneClient|PassportActivityClient|ActivitySignalPort)$/, owner: 'PASSPORT_OWNED' },
  { re: /^(ProductPartnerReadClient|MigrationHubClient)$/, owner: 'PRODUCT_OWNED' },
  { re: /^(MarketplaceOwnedAccess|ProviderAcquisitionReadPort|ActivityPolicyPort)$/, owner: 'MARKETPLACE_OWNED' },
  { re: /^Ops(Catalog|Trust)Port$/, owner: 'MARKETPLACE_OWNED' },
  { re: /^OpsBookingsPort$/, owner: 'PROVIDER_OWNED' },
  { re: /^OpsClinicCircuitsPort$/, owner: 'PRODUCT_OWNED' },
];

// ------------------------------------------------------------------ models (write-once decision per model; writers are listed in the JSON)
const A = 'ADMIN_OWNED'; const PA = 'PASSPORT_OWNED'; const PY = 'PAY_OWNED'; const PF = 'PLATFORM_OWNED';
const M = (cls, why, decision = null, label = null) => ({ class: cls, why, decision, label });
// Placement of every ADMIN_OWNED table is the shared PLATFORM database today; the single global decision (logical kiorly_admin database, expand-contract migration, owner of the DDL) is recorded once in the inventory meta, not per model.
export const MODEL_OVERRIDES = {
  // Admin-owned: written only by the Ops / Enterprise-Ops source, no other writer found
  ControlCenterCostEvent: M(A, 'FinOps cost event; only control-center-cost-lines.service.ts writes it'),
  ControlCenterCostLine: M(A, 'FinOps cost line; only control-center-cost-lines.service.ts writes it'),
  ControlCenterExceptionEvent: M(A, 'exception lifecycle history; only control-center-exception-lifecycle.service.ts writes it'),
  ControlCenterExceptionRecord: M(A, 'exception records; only the exception lifecycle service writes them'),
  ControlCenterExportRequest: M(A, 'secure export request lifecycle; written by reporting and provider-360 services only'),
  ControlCenterSavedReport: M(A, 'saved reports; written by reporting and provider-360 services only'),
  ControlCenterScheduledReport: M(A, 'scheduled reports; written only by the reporting service (worker control-center-reporting.job.ts)'),
  ControlCenterReportShare: M(A, 'report share grants; only the reporting service writes them'),
  ControlCenterRevenueSnapshot: M(A, 'revenue snapshots are an Admin read projection of signed product billing reads (no second ledger); written only by control-center-revenue-feed.service.ts'),
  ControlCenterProductDefect: M(A, 'product defect register of the support workflow (P12); written only by control-center-p12.service.ts'),
  ControlCenterSupportDefectLink: M(A, 'ticket to defect link; written only by the P12 service'),
  ControlCenterProviderRegistryIndex: M(A, 'search index over the provider registry for Customer Success; written only by control-center-customer-success.service.ts, a derived projection'),
  ControlCenterProviderRegistryIndexState: M(A, 'index watermark of the provider registry projection; written only by the Customer Success service'),
  ControlCenterSeatAssignment: M(A, 'derived seat inventory under a Passport MigrationApproval, "never a second permission kernel" (control-center-seat-projection-authority.ts)', 'Authorisation authority stays Passport. Decide whether the projection is kept as an Admin read model or dropped once Passport serves seat inventory.', 'UNVERIFIED'),
  ControlCenterSeatAssignmentApplyRun: M(A, 'apply-run journal of the seat projection; written only by control-center-seat-assignment-apply.service.ts'),
  ControlCenterAccessReviewCampaign: M(A, 'access-review campaign of the Control Center; no writer found in the scanned source (UNVERIFIED whether a writer exists elsewhere)', null, 'UNVERIFIED'),
  ControlCenterComplianceItem: M(A, 'compliance checklist item; written only by enterprise-ops.service.ts'),
  ControlCenterIncident: M(A, 'incident record; written only by enterprise-ops.service.ts'),
  ControlCenterGovernedAction: M(A, 'maker-checker governed action register; written only by governed-action.service.ts'),
  ControlCenterTrustSafetyCase: M(A, 'trust and safety case; written by the governed-action path. The effect on a partner (pause, resume) executes in the partner owner.'),
  ControlCenterCustomRole: M(A, 'custom role definition record of access governance; written only by enterprise-ops services', 'Role assignment authority is Passport (kx_role_assignments). Confirm Admin keeps only the governance workflow record.', 'UNVERIFIED'),
  ControlCenterRoleDelegation: M(A, 'role delegation workflow record; written only by enterprise-ops services', 'Confirm delegation enforcement lives in Passport, with this table only as the Admin workflow record.', 'UNVERIFIED'),
  ControlCenterJitGrant: M(A, 'just-in-time elevation request and approval workflow; written only by control-center-jit.service.ts', 'Confirm who enforces an activated grant (Passport claims) so the grant table is a workflow record, not an authorisation source.', 'UNVERIFIED'),
  ControlCenterSupportTicket: M(A, 'Control Center support ticket; written by control-center-p12.service.ts and enterprise-ops.service.ts, and also by the Help module (help.service.ts:218) when a user raises a request', 'Inbound writer outside Admin (Help). Split into an Admin-owned ticket write API called by Help, or keep Help inside Admin.'),
  CustomerSuccessTask: M(A, 'customer success tasks; written only by the customer success and renewal-retention services'),
  CustomerSuccessLifecycleNote: M(A, 'customer lifecycle notes; written only by the renewal-retention service'),
  InternalStaffMember: M(A, 'internal staff roster of the console (offboard, reassign, access review); written only by internal-dashboards.service.ts and also listed under control-plane in the registry', 'Staff identity and credentials are Passport. Decide whether the roster is an Admin record or a Passport read.', 'UNVERIFIED'),
  InternalAccessReview: M(A, 'access review of internal staff; written only by internal-dashboards.service.ts'),
  CmsContentDocument: M(A, 'CMS document; written only by control-center-cms-publish.service.ts and read by public-site (READ_REPLICA mode in table-ownership)', 'Public-site (Marketplace) reads published content. Decide the published-content contract (event or snapshot) before moving the table.'),
  CmsContentVersion: M(A, 'CMS document version; written only by the CMS publish service', 'Same decision as CmsContentDocument.'),
  CmsPublishRun: M(A, 'CMS publish run journal; written only by the CMS publish service'),
  CmsPublishStaging: M(A, 'CMS publish staging; written only by the CMS publish service, replicated to readers (READ_REPLICA)', 'Same decision as CmsContentDocument.'),
  CmsDamAsset: M(A, 'digital asset record; written only by control-center-cms-dam.service.ts, delivered through the public DAM controller', 'Public delivery route (public/cms-dam) is served by the Admin module today; decide its owner (CDN origin or public-site).'),
  CmsDamAssetVersion: M(A, 'digital asset version; written only by the DAM service'),
  // mixed
  DashboardLayout: M(A, 'console dashboard layouts (dashboard-layout.controller.ts) but the same table is written by patient.service.ts:259 for patient dashboards', 'Mixed table: Admin layouts and patient layouts. Split by audience before any move; patient rows stay with the patient owner.', 'UNVERIFIED'),
  // platform kernel
  AuditLog: M(PF, 'platform audit trail written by every module (23 owner modules in data-split-access); Admin writes through one audit writer API', 'Admin needs a platform audit writer API (or event) instead of direct inserts; Admin audit of its own actions must stay append-only.'),
  AuditChainCheckpoint: M(PF, 'audit hash-chain checkpoint; written by audit-integrity.service.ts and comms-audit.ts (platform comms)'),
  OutboxEvent: M(PF, 'replicated kernel table: one copy per database (table-database-map replicatedKernel); Admin gets its own copy in its own database', 'JIT service writes OutboxEvent directly; Admin must use the shared outbox library against its own database.'),
  InboundEventInbox: M(PF, 'inbound event inbox written by webhook-inbox.store.ts (platform webhooks)'),
  FlagChangeRequest: M(PF, 'feature flag change request; written only by control-plane flags.service.ts:241. The console is a client of the flag API, not its owner'),
  AccountSanction: M(PF, 'conduct sanction; written only by reliability.service.ts (platform reliability)', 'Admin sanction actions (patient.suspend etc.) must call the reliability owner API.'),
  ConductReport: M(PF, 'conduct report; written only by reliability.service.ts', 'Same as AccountSanction.'),
  Communication: M(PF, 'communications record; written only by comms.service.ts'),
  CommunicationAttempt: M(PF, 'delivery attempt record; written by the comms layer'),
  // passport
  AuthSession: M(PA, 'identity session; written only by auth-session.service.ts. Admin revokes through that service in-process today', 'Replace in-process AuthSessionService calls with a Passport session-revoke contract.'),
  IdentityCredential: M(PA, 'identity credential; written by organization-registry (identity) code; table-ownership declares SHARED with READ_REPLICA cross access'),
  IdentityMapping: M(PA, 'subject to identity mapping; written by identity, control-plane and auth code, replicated read elsewhere'),
  IdentityDispute: M(PA, 'identity dispute workflow; written by relationships code'),
  IdentityDuplicateCandidate: M(PA, 'EMPI duplicate candidates; written by empi code'),
  IdentityProposal: M(PA, 'identity change proposal; written by organization-registry code'),
  PatientProfile: M(PA, 'patient profile; written by patient.service.ts:86; data-split-access cross access mode OWNER_API', 'Admin must keep masked reads through the owner API (Control Plane is not Data Plane); direct reads via ZoneReads are a coupling to remove.'),
  ConsentRecord: M(PA, 'consent record; written by patient/consent/consent.service.ts; cross access mode READ_REPLICA'),
  DataRequest: M(PA, 'patient data request (privacy); written by patient.service.ts', 'Admin DSAR queue reads through the owner API.'),
  // pay
  CommissionClaim: M(PY, 'commission claim; written by commissions claims and collection services', 'Commission policy and rates may be Marketplace configuration; claims and payouts are money movement.', 'UNVERIFIED'),
  MarketplaceCommissionAccrual: M('MARKETPLACE_OWNED', 'Marketplace commission accrual rows; written by commissions code on the Marketplace side', 'Confirm Marketplace (not Pay) owns accrual rows.', 'UNVERIFIED'),
  // provider
  SafetyAlert: M('PROVIDER_OWNED', 'safety alert; placed in the PROVIDER database by an override in table-database-map and read through a READ_REPLICA'),
};
// Who decides, for models that carry a decision: OWNER_DECISION = the owner of the record is not settled; CONTRACT_REQUIRED = the owner is clear but Admin needs a contract (API or event) instead of direct table access.
const COORD = 'coordinator (claude-coordinator)';
const FOUNDER_IF = 'coordinator; founder only if it changes an authorisation or financial control (classes D, E, F, G)';
export const MODEL_DECISION_META = {
  CmsContentDocument: { type: 'OWNER_DECISION', decider: COORD }, CmsContentVersion: { type: 'OWNER_DECISION', decider: COORD }, CmsPublishStaging: { type: 'OWNER_DECISION', decider: COORD }, CmsDamAsset: { type: 'OWNER_DECISION', decider: COORD },
  ControlCenterSupportTicket: { type: 'OWNER_DECISION', decider: COORD }, DashboardLayout: { type: 'OWNER_DECISION', decider: COORD }, InternalStaffMember: { type: 'OWNER_DECISION', decider: FOUNDER_IF },
  ControlCenterCustomRole: { type: 'OWNER_DECISION', decider: FOUNDER_IF }, ControlCenterRoleDelegation: { type: 'OWNER_DECISION', decider: FOUNDER_IF }, ControlCenterJitGrant: { type: 'OWNER_DECISION', decider: FOUNDER_IF }, ControlCenterSeatAssignment: { type: 'OWNER_DECISION', decider: FOUNDER_IF },
  CommissionClaim: { type: 'OWNER_DECISION', decider: FOUNDER_IF }, MarketplaceCommissionAccrual: { type: 'OWNER_DECISION', decider: FOUNDER_IF },
};
// payLedger models (table-database-map.json payLedger.models) are PAY_OWNED automatically.
export const MODEL_RULES = [
  { id: 'MODEL_CONTROL_CENTER_PREFIX', re: '^ControlCenter', class: 'ADMIN_OWNED', why: 'ControlCenter* table not covered by a specific decision', decision: null },
];

// ------------------------------------------------------------------ frontend (apps/ops = @kiorly/admin-web)
export const FRONTEND_RULES = [
  R('FE_GENERATED_SCHEMA', 'TEMPORARY_COMPATIBILITY', 'schema.d.ts is generated by scripts/gen-api.mjs from the Marketplace-wide OpenAPI file; Admin needs its own contract (A1)', { match: { rp: 'src/api/schema.d.ts' } }),
  R('FE_LOCAL_UI_PRIMITIVES', 'TEMPORARY_COMPATIBILITY', 'local copies of UI primitives (shadcn-style) duplicate kiorly-ui-components; write-once rule says consume the package', { match: { pathRe: '/src/components/ui/' }, label: 'UNVERIFIED' }),
  R('FE_LOCAL_BRAND_KIT', 'TEMPORARY_COMPATIBILITY', 'local brand kit, tokens and logos duplicate the design-system package', { match: { pathRe: '/src/brand/|/components/(KiorlyLogo|Logo)\\.tsx$' }, label: 'UNVERIFIED' }),
  R('FE_HOST_EDITION', 'TEMPORARY_COMPATIBILITY', 'host-edition logic (Marketplace vs Business host families, refusals) contradicts one origin with hostnames selecting UX only (founder decision); removed in A2/A5', { match: { pathRe: '/src/lib/(hosts|edition)\\.ts$|/components/EditionHead\\.tsx$|/__tests__/edition\\.test' } }),
  R('FE_I18N_CONTRACT_MIRROR', 'TEMPORARY_COMPATIBILITY', 'local mirror of @kiorly/contracts/i18n parts ("is not vendored in this repository yet"); consume the contract package', { match: { pathRe: '/src/i18n/(contract|critical)\\.ts$' } }),
  R('FE_TEST', 'ADMIN_OWNED', 'unit or component test of the admin console', { match: { kind: 'frontend-test' }, label: 'CODE-READ' }),
  R('FE_ADMIN_CONSOLE', 'ADMIN_OWNED', 'console UI of the management plane (pages, hooks, typed clients, i18n, help); capability owners behind each page are listed in backingOwners', { label: 'CODE-READ' }),
];

// ------------------------------------------------------------------ deploy, infra, tooling references (Marketplace repo)
export const DEPLOY_PATTERNS = [
  { id: 'DEPLOY_ADMIN_BUILD_SCRIPT', kind: 'deploy-script', roots: ['scripts'], re: 'apps/ops|build-frontends|KL_ADMIN|admin\\.(?:test\\.)?kiorly|dist-release/ops|\\bops\\) rm', class: 'TEMPORARY_COMPATIBILITY', why: 'builds, checks or syncs the admin SPA from the Marketplace repository; moves to the Admin repository (A2) and its own release (A5)' },
  { id: 'DEPLOY_ADMIN_WORKFLOW', kind: 'deploy-workflow', roots: ['.github/workflows'], re: 'apps/ops|KL_ADMIN|dist-release/ops|web ops|-w apps/ops', class: 'TEMPORARY_COMPATIBILITY', why: 'Marketplace CI and kx-test deploy build and publish the admin SPA together with the patient web; independent Admin release needs its own workflow (G track)' },
  { id: 'DEPLOY_ADMIN_CI_SELECTION', kind: 'deploy-ci-selection', roots: ['.github/ci'], re: 'apps/ops', class: 'TEMPORARY_COMPATIBILITY', why: 'change-detection treats apps/ops as part of the web-only scope of the Marketplace pipeline' },
  { id: 'INFRA_ADMIN_HOSTING', kind: 'infra', roots: ['infra'], re: 'KL_ADMIN|admin\\.(?:test\\.)?kiorly|admin_bucket|admin-web|apps/ops', class: 'TEMPORARY_COMPATIBILITY', why: 'infra definition that hosts or routes the admin origin from the Marketplace infrastructure repo; Admin infra moves with the Admin repo in A5' },
  { id: 'TOOLING_ADMIN_HELP', kind: 'tooling', roots: ['tools/help'], re: 'apps/ops', class: 'ADMIN_OWNED', why: 'Help Center build, coverage check and screenshot capture read apps/ops/src/App.tsx and its routes' },
  { id: 'TOOLING_SHARED_GATES', kind: 'tooling', roots: ['tools/i18n-gates', 'tools/feature-inventory'], re: 'apps/ops', class: 'SHARED_LIBRARY', why: 'repository-wide gate tool that scans apps/ops among other apps' },
];
