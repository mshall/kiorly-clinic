/**
 * TEMPORARY_FACADE (ADR-211).
 * Durable orchestration ownership: mshall/kiorly-migration-hub.
 * Fail-closed: do not expand Clinic MH cores — new jobs/engines land in Hub after cutover.
 * Clinic flag remains the gate for this Nest façade; platform flag is the canonical name.
 */

/** Temporary Clinic alias — gates Nest façade routes until Hub consumers cut over. */
export const MIGRATION_HUB_FLAG = "clinic.migration_hub_v1" as const;

/** Canonical independent-service flag (Hub). Not enabled in Clinic production by this façade. */
export const MIGRATION_HUB_PLATFORM_FLAG = "migration.hub.enabled" as const;

/**
 * Hub handover step 2 (Q-332): when ON, createJob delegates to the Hub (`POST /jobs`, Idempotency-Key = Clinic job id)
 * and Clinic stores only the Hub job id. Proposed launch-locked default OFF; OFF keeps the legacy façade path unchanged.
 * NOT registered in the flag catalogue yet: Q-332 flag-default REQUEST (launch-locked default OFF vs 26 Dec default ON)
 * is pending the coordinator's answer. Until then the real FeatureFlagsService evaluates it as not effective (OFF).
 */
export const MIGRATION_HUB_DELEGATE_FLAG = "migration.hub.delegate" as const;

export const MH_DURABLE_OWNER_REPO = "mshall/kiorly-migration-hub" as const;
export const MH_FACADE_ROLE = "temporary_facade" as const;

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
