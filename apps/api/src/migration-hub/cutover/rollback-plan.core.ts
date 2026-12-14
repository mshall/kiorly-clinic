/**
 * Rollback eligibility + ordered plan (data steps, never shell). Pure.
 * Soft-delete / undo inventory only — never hard-delete PHI or S3 upload objects.
 * Live worker path remains SCAFFOLD.
 */

import type { MhStage } from "../migration-hub.constants";
import { isMhStage } from "../orchestration/lifecycle.core";

/** How far materialisation / cutover has progressed. */
export type RollbackMode =
  | "NOT_ELIGIBLE"
  | "CANCEL_ONLY"
  | "SOFT_ROLLBACK"
  | "POST_CUTOVER_ROLLBACK";

export type SoftDeleteInventoryItem = {
  kind:
    | "IMPORT_JOB_UNDO_UNTOUCHED"
    | "OPS_MIGRATION_JOB_ROLLBACK"
    | "SOFT_DELETE_MIGRATED_ONLY_ROWS"
    | "PRESERVE_POST_CUTOVER_ACTIVITY"
    | "DOCUMENT_BLOBS_RETAIN";
  description: string;
  hardDeleteAllowed: false;
};

export type RollbackPlanInput = {
  stage: MhStage | string;
  /** Source system still available as system of record. */
  sourceSystemIntact?: boolean | null;
  /** Linked ImportJob / OpsMigrationJob external ids (metadata only — no PHI). */
  linkedJobIds?: readonly string[] | null;
  /** Counts of post-cutover activity categories (ids/timestamps only in ops; never PHI here). */
  postCutoverActivity?: {
    appointments?: number;
    encounters?: number;
    payments?: number;
    uploads?: number;
  } | null;
  /** Operator explicitly requested abort / integrity regression. */
  rollbackRequested?: boolean | null;
};

export type RollbackPlanResult = {
  eligible: boolean;
  mode: RollbackMode;
  blockers: string[];
  /** Ordered operational steps as data strings — never shell/CLI commands. */
  steps: string[];
  inventory: SoftDeleteInventoryItem[];
  prohibited: string[];
};

const CANCEL_ONLY_STAGES: ReadonlySet<MhStage> = new Set([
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
  "PAUSED",
]);

const SOFT_ROLLBACK_STAGES: ReadonlySet<MhStage> = new Set([
  "INITIAL_IMPORT",
  "DELTA_EXTRACTION",
  "FINAL_RECONCILIATION",
  "CUTOVER_APPROVAL",
]);

const POST_CUTOVER_STAGES: ReadonlySet<MhStage> = new Set([
  "GO_LIVE",
  "POST_VERIFICATION",
]);

const TERMINAL_NO_ROLLBACK: ReadonlySet<MhStage> = new Set([
  "COMPLETED",
  "ARCHIVED",
  "FAILED",
  "CANCELLED",
  "ROLLED_BACK",
]);

export const ROLLBACK_PROHIBITED: readonly string[] = [
  "hard_delete_patient_rows",
  "hard_delete_document_blobs",
  "aws_s3_rm_uploads",
  "destroy_source_system",
  "fabricate_balances_or_clinical_values",
  "auto_enable_marketplace",
  "shell_destructive_commands",
];

export function rollbackModeForStage(stage: MhStage | string): RollbackMode {
  if (!isMhStage(stage)) return "NOT_ELIGIBLE";
  if (TERMINAL_NO_ROLLBACK.has(stage)) return "NOT_ELIGIBLE";
  if (POST_CUTOVER_STAGES.has(stage)) return "POST_CUTOVER_ROLLBACK";
  if (SOFT_ROLLBACK_STAGES.has(stage)) return "SOFT_ROLLBACK";
  if (CANCEL_ONLY_STAGES.has(stage)) return "CANCEL_ONLY";
  return "NOT_ELIGIBLE";
}

function buildInventory(mode: RollbackMode): SoftDeleteInventoryItem[] {
  if (mode === "NOT_ELIGIBLE" || mode === "CANCEL_ONLY") {
    return [
      {
        kind: "DOCUMENT_BLOBS_RETAIN",
        description: "Retain any staging or upload references; never expire live patients/encounters/operations objects",
        hardDeleteAllowed: false,
      },
    ];
  }

  const items: SoftDeleteInventoryItem[] = [
    {
      kind: "IMPORT_JOB_UNDO_UNTOUCHED",
      description: "Undo ImportJob rows that remain untouched by clinical or financial activity",
      hardDeleteAllowed: false,
    },
    {
      kind: "OPS_MIGRATION_JOB_ROLLBACK",
      description: "Invoke OpsMigrationJob rollback hooks for materialised rows where implemented",
      hardDeleteAllowed: false,
    },
    {
      kind: "SOFT_DELETE_MIGRATED_ONLY_ROWS",
      description: "Soft-delete migrated-only rows that conflict with returning source as system of record",
      hardDeleteAllowed: false,
    },
    {
      kind: "DOCUMENT_BLOBS_RETAIN",
      description: "Keep S3 patient/encounter/operation upload objects; prefer soft-delete document rows only",
      hardDeleteAllowed: false,
    },
  ];

  if (mode === "POST_CUTOVER_ROLLBACK") {
    items.unshift({
      kind: "PRESERVE_POST_CUTOVER_ACTIVITY",
      description: "Inventory and export post-cutover activity ids before soft-delete of migrated-only rows",
      hardDeleteAllowed: false,
    });
  }

  return items;
}

function buildSteps(mode: RollbackMode, input: RollbackPlanInput): string[] {
  if (mode === "CANCEL_ONLY") {
    return [
      "confirm_no_materialised_phi_rows",
      "cancel_hub_project",
      "move_stage_to_cancelled",
      "record_audit_migration_cancelled",
    ];
  }

  const steps: string[] = [
    "contain_tenant_writes",
    "pause_outbound_messaging_workers",
    "confirm_marketplace_remains_off",
  ];

  if (mode === "POST_CUTOVER_ROLLBACK") {
    const activity = input.postCutoverActivity ?? {};
    const total =
      (activity.appointments ?? 0) +
      (activity.encounters ?? 0) +
      (activity.payments ?? 0) +
      (activity.uploads ?? 0);
    steps.push("inventory_post_cutover_activity");
    steps.push(total > 0 ? "export_post_cutover_activity_metadata" : "confirm_no_post_cutover_activity");
    steps.push("agree_disposition_of_post_cutover_work");
  }

  if (input.linkedJobIds && input.linkedJobIds.length > 0) {
    steps.push("resolve_linked_import_and_ops_job_ids");
  }

  steps.push(
    "run_ops_migration_job_rollback_hooks",
    "undo_untouched_import_job_rows",
    "soft_delete_migrated_only_conflicts",
    "retain_document_blobs",
    "restore_source_as_system_of_record",
    "record_audit_migration_rollback",
    "move_stage_to_rolled_back",
    "schedule_root_cause_before_recutover",
  );

  return steps;
}

/**
 * Builds an ordered rollback plan. Steps are declarative data strings — never shell commands.
 * Fail closed when source is gone or stage is terminal / unknown.
 */
export function buildRollbackPlan(input: RollbackPlanInput): RollbackPlanResult {
  const mode = rollbackModeForStage(input.stage);
  const blockers: string[] = [];

  if (mode === "NOT_ELIGIBLE") {
    blockers.push("stage_not_eligible_for_rollback");
  }

  if (mode === "SOFT_ROLLBACK" || mode === "POST_CUTOVER_ROLLBACK") {
    if (input.sourceSystemIntact !== true) {
      blockers.push("source_system_not_intact");
    }
    if (input.rollbackRequested !== true && mode === "POST_CUTOVER_ROLLBACK") {
      blockers.push("rollback_not_explicitly_requested");
    }
  }

  const inventory = buildInventory(mode);
  const steps = blockers.length > 0 && mode !== "CANCEL_ONLY" ? [] : buildSteps(mode, input);

  // CANCEL_ONLY is always eligible as cancel (no source required).
  const eligible =
    mode === "CANCEL_ONLY"
      ? true
      : mode !== "NOT_ELIGIBLE" && blockers.length === 0;

  if (mode === "CANCEL_ONLY") {
    return {
      eligible: true,
      mode,
      blockers: [],
      steps: buildSteps(mode, input),
      inventory,
      prohibited: [...ROLLBACK_PROHIBITED],
    };
  }

  return {
    eligible,
    mode,
    blockers,
    steps: eligible ? steps : [],
    inventory,
    prohibited: [...ROLLBACK_PROHIBITED],
  };
}

/** Every inventory item must forbid hard-delete (PHI / blob safety invariant). */
export function assertNoHardDeleteInventory(inventory: SoftDeleteInventoryItem[]): boolean {
  return inventory.every((i) => i.hardDeleteAllowed === false);
}
