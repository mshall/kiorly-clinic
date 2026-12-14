/** Commercial ecosystem flag — OFF by default until founder enables (contracts pending). */
export const BUSINESS_GROWTH_FLAG = "clinic.business_growth_v1" as const;

export const LEAD_STATUSES = [
  "IDENTIFIED",
  "CONTACTED",
  "QUALIFIED",
  "DISCOVERY",
  "DEMO_SCHEDULED",
  "DEMO_COMPLETED",
  "TRIAL",
  "PROPOSAL",
  "NEGOTIATION",
  "CONTRACT_SIGNED",
  "VERIFICATION",
  "MIGRATION",
  "TRAINING",
  "ACTIVATION",
  "PAID_CUSTOMER",
  "RETENTION",
  "EXPANSION",
  "UNQUALIFIED",
  "DUPLICATE",
  "CONTACT_RESTRICTED",
  "LOST",
  "DEFERRED",
  "MIGRATION_BLOCKED",
  "VERIFICATION_PENDING",
  "AWAITING_DECISION",
  "CHURN_RISK",
  "REACTIVATION_CANDIDATE",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const HEALTHCARE_VERTICALS = [
  "CLINIC",
  "DOCTOR",
  "PHARMACY",
  "LAB",
  "RADIOLOGY",
  "DENTAL",
  "NURSING",
  "MEDICAL_CENTER",
  "MULTI_BRANCH",
] as const;

export type HealthcareVertical = (typeof HEALTHCARE_VERTICALS)[number];

export const ACQUISITION_PRIORITIES = ["P1", "P2", "P3"] as const;
export type AcquisitionPriority = (typeof ACQUISITION_PRIORITIES)[number];

export const SWITCH_STAGES = [
  "ASSESSMENT",
  "PLANNING",
  "EXTRACTION",
  "TEST_MIGRATION",
  "RECONCILIATION",
  "UAT_TRAINING",
  "PARALLEL",
  "CUTOVER",
  "ROLLBACK_READY",
  "HYPERCARE",
  "COMPLETE",
  "BLOCKED",
] as const;

export type SwitchStage = (typeof SWITCH_STAGES)[number];

export const MIGRATION_COMPLEXITIES = ["STANDARD", "ADVANCED", "COMPLEX", "ENTERPRISE", "BLOCKED"] as const;
export type MigrationComplexity = (typeof MIGRATION_COMPLEXITIES)[number];

export const CS_HEALTH_BANDS = ["HEALTHY", "GROWING", "NEEDS_ATTENTION", "AT_RISK", "CRITICAL"] as const;
export type CsHealthBand = (typeof CS_HEALTH_BANDS)[number];

export const PARTNER_TIERS = ["REGISTERED", "CERTIFIED", "SILVER", "GOLD", "PLATINUM", "STRATEGIC"] as const;
export type PartnerTier = (typeof PARTNER_TIERS)[number];

/** Default commission release portions of the approved total commission (not of revenue). */
export const DEFAULT_COMMISSION_MILESTONES = [
  { key: "FIRST_PAYMENT", portionPercent: 20 },
  { key: "ACTIVATION", portionPercent: 40 },
  { key: "DAY_90_RETAINED", portionPercent: 40 },
] as const;

/** Illustrative B2B software referral reward tiers (subscription months). Not patient referrals. */
export const DEFAULT_REFERRAL_REWARD_TIERS = [
  { activatedCount: 1, freeMonths: 1 },
  { activatedCount: 3, freeMonths: 3 },
  { activatedCount: 5, freeMonths: 6 },
  { activatedCount: 10, freeMonths: 12 },
] as const;
