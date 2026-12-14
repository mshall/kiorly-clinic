/** Commercial Migration Hub flag — OFF by default until founder enables (contracts pending). */
export const MIGRATION_HUB_FLAG = "clinic.migration_hub_v1" as const;

export const MH_STAGES = [
  "REQUESTED",
  "AUTHORIZATION_PENDING",
  "SOURCE_DISCOVERY",
  "COMPATIBILITY_ASSESSMENT",
  "SCOPE_DEFINED",
  "EXTRACTION_PLANNING",
  "CUSTOMER_APPROVED",
  "SOURCE_EXTRACTION",
  "SECURE_STAGING",
  "DATA_PROFILING",
  "SCHEMA_MAPPING",
  "TRANSFORMATION",
  "QUALITY_VALIDATION",
  "EXCEPTION_RESOLUTION",
  "DRY_RUN",
  "RECONCILIATION",
  "PROVIDER_REVIEW",
  "CUTOVER_PLANNING",
  "INITIAL_IMPORT",
  "DELTA_EXTRACTION",
  "FINAL_RECONCILIATION",
  "CUTOVER_APPROVAL",
  "GO_LIVE",
  "POST_VERIFICATION",
  "COMPLETED",
  "ARCHIVED",
  "FAILED",
  "PAUSED",
  "CANCELLED",
  "ROLLED_BACK",
] as const;

export type MhStage = (typeof MH_STAGES)[number];

export const MH_JOB_LINK_KINDS = ["IMPORT_JOB", "OPS_MIGRATION_JOB", "SWITCH_PROJECT"] as const;
export type MhJobLinkKind = (typeof MH_JOB_LINK_KINDS)[number];

export const MH_CONNECTOR_STATUSES = [
  "DRAFT",
  "TESTING",
  "CERTIFIED",
  "PILOT",
  "PRODUCTION",
  "DEPRECATED",
  "DISABLED",
] as const;
export type MhConnectorStatus = (typeof MH_CONNECTOR_STATUSES)[number];
