/**
 * Bounded contexts for the modular monolith.
 * Each top-level folder under `src/` belongs to exactly one context.
 * Cross-context imports must follow {@link isCrossContextImportAllowed}.
 */

export type BoundedContextId =
  | "kernel"
  | "organization"
  | "clinical"
  | "front-office"
  | "compliance-fiscal"
  | "insights"
  | "engagement"
  | "composition";

/** Folders that are not domain modules (composition root, scripts). */
export const COMPOSITION_FOLDERS = new Set(["platform", "main.ts"]);

export const TOP_LEVEL_FOLDER_TO_CONTEXT: Record<string, BoundedContextId> = {
  common: "kernel",
  config: "kernel", // env-driven host and URL defaults (ADR-059)
  prisma: "kernel",
  health: "kernel",
  auth: "kernel",
  audit: "kernel",
  storage: "kernel",
  "feature-flags": "kernel",
  "scope-of-practice": "kernel",
  staging: "kernel",
  observability: "kernel",
  signup: "kernel",
  onboarding: "kernel",
  "sales-reps": "kernel",
  /** Kiorly for Business: provider acquisition CRM, Switch, partners, CS (flag clinic.business_growth_v1). */
  "business-growth": "organization",
  /** Free Forever plan (clinic.free_forever_v1): entitlement overlay + limits as data; no money collected. */
  "free-forever": "organization",
  /** TEMPORARY_FACADE (ADR-211): Clinic Nest soft-links ImportJob / OpsMigrationJob / BgSwitchProject. Durable owner: mshall/kiorly-migration-hub (migration.hub.enabled); clinic.migration_hub_v1 is alias. */
  "migration-hub": "organization",
  legal: "kernel",

  clinics: "organization",
  "org-settings": "organization",
  users: "organization",
  admin: "organization",
  markets: "organization",
  plans: "organization",
  kiorly: "organization",
  marketplace: "organization",
  "direct-site": "organization", // W104 direct provider-site API; consumes marketplace services through their public surface
  "clinician-verification": "organization",
  credits: "organization",
  promotions: "organization", // GRW-P2-S provider-sponsored promotions (provider-owned asset, ADR-041)
  "billing-platform": "organization",
  subscriptions: "organization",
  entitlements: "organization",
  cohorts: "organization",
  usage: "organization",
  growth: "organization",
  "user-nav-tabs": "organization",
  "user-clinic-privilege-grants": "organization",
  "user-money-visibility": "organization",
  "enterprise-org": "organization",
  /** Enterprise MPI: merge lineage, review queue, controlled demographics-only unmerge (patient identity). */
  "enterprise-mpi": "clinical",
  /** Enterprise interop: synthetic HL7/DICOM previews and versioned partner webhook contracts (not partner-certified). */
  "enterprise-interop": "clinical",
  /** Wave 1 enterprise pure cores (FI, compensation, nursing visit bill) — org-scoped helpers, not a Nest module. */
  enterprise: "organization",

  patients: "clinical",
  continuity: "clinical",
  "workflow-automation": "clinical",
  fhir: "clinical",
  "provider-host": "compliance-fiscal",
  "comms-hub": "engagement",
  "patient-identity": "clinical",
  "patient-crm": "engagement",
  "passport-portal": "engagement",
  "passport-identity": "clinical",
  "passport-consent": "clinical",
  "passport-v2-g2": "clinical",
  "passport-v2-g3": "engagement",
  "passport-instalments": "engagement", // D-AC pure instalment routing and records (no Nest wiring yet)
  "patient-onboarding": "clinical",
  receptionist: "clinical",
  appointments: "clinical",
  "professional-calendar": "clinical",
  encounters: "clinical",
  clinical: "clinical",
  "health-twin": "clinical",
  "identity-adoption": "organization",
  scheduling: "clinical",
  operations: "clinical",
  "field-visit": "clinical",
  "home-visits": "clinical",
  telehealth: "clinical",
  dental: "clinical",
  nurse: "clinical",
  "document-capture": "clinical", // DC-07: capture upload contract over the shared storage; reads clinical-media limits

  "front-desk": "front-office",
  "agency-requests": "front-office",
  "ops-depth": "front-office", // Depth Master 12.2: worklist, inbox, reconciliation and close cores (pure)
  import: "front-office", // V5 CSV import core (flag OFF)
  billing: "front-office",
  revenue: "front-office",
  "revenue-share": "front-office",
  invoices: "front-office",
  expenses: "front-office",
  "supplier-payables": "front-office",
  payroll: "front-office",
  "payroll-expenses": "front-office",

  compliance: "compliance-fiscal",
  providers: "compliance-fiscal",
  integrations: "compliance-fiscal",
  exports: "compliance-fiscal",

  reports: "insights",
  dashboard: "insights",
  "financial-intelligence": "insights", // FD05 pure FI read-model over engines businessMetrics

  messaging: "engagement",
  "dev-inbox": "engagement",
  push: "engagement",
  mobile: "engagement",
  assistant: "engagement",
  "clinic-ai": "engagement",
  support: "engagement",
  hr: "engagement",

  platform: "composition",
};

/** Directed edges: source context may import from target context (in addition to kernel). */
export const ALLOWED_CROSS_CONTEXT_IMPORTS: ReadonlySet<string> = new Set([
  "organization->compliance-fiscal",
  "organization->clinical",
  "organization->front-office",
  "clinical->front-office",
  "clinical->compliance-fiscal",
  "clinical->organization",
  "clinical->engagement",
  "front-office->compliance-fiscal",
  "front-office->organization",
  "front-office->clinical",
  "front-office->engagement",
  "engagement->organization",
  "insights->organization",
  "insights->organization",
  "insights->clinical",
  "insights->front-office",
  "insights->compliance-fiscal",
  "engagement->organization",
  "engagement->clinical",
  "engagement->front-office",
  "engagement->compliance-fiscal",
  "engagement->insights",
  "compliance-fiscal->organization",
  "compliance-fiscal->clinical",
  "compliance-fiscal->engagement",
  "kernel->organization",
  "kernel->clinical",
  "kernel->compliance-fiscal",
  "kernel->front-office",
  "kernel->engagement",
  "organization->engagement",
  "organization->clinical",
  "composition->kernel",
  "composition->organization",
  "composition->clinical",
  "composition->front-office",
  "composition->compliance-fiscal",
  "composition->insights",
  "composition->engagement",
]);

export function contextForTopLevelFolder(folder: string): BoundedContextId | null {
  return TOP_LEVEL_FOLDER_TO_CONTEXT[folder] ?? null;
}

export function isCrossContextImportAllowed(from: BoundedContextId, to: BoundedContextId): boolean {
  if (from === to) return true;
  if (to === "kernel") return true;
  return ALLOWED_CROSS_CONTEXT_IMPORTS.has(`${from}->${to}`);
}