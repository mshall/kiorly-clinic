import type { MigrationComplexity, SwitchStage } from "../business-growth.constants";

export type SwitchAssessmentInput = {
  existingSoftware: string;
  deploymentType: "ON_PREM" | "DESKTOP" | "CLOUD" | "HYBRID" | "PAPER" | "UNKNOWN";
  databaseTechnology: string;
  exportAvailable: boolean;
  estimatedRecordCount: number;
  branchCount: number;
  activeUsers: number;
  criticalWorkflows: number;
  hasOfficialApi: boolean;
  proprietaryLocked: boolean;
  authorizedAccessConfirmed: boolean;
};

export type SwitchAssessmentResult = {
  complexity: MigrationComplexity;
  recommendedStage: SwitchStage;
  blockers: string[];
  freeStandardEligible: boolean;
  estimatedBusinessDays: { min: number; max: number } | null;
  notes: string[];
};

export function assessMigration(input: SwitchAssessmentInput): SwitchAssessmentResult {
  const blockers: string[] = [];
  const notes: string[] = [];

  if (!input.authorizedAccessConfirmed) {
    blockers.push("provider_authorization_required");
  }
  if (input.proprietaryLocked && !input.exportAvailable && !input.hasOfficialApi) {
    blockers.push("no_lawful_export_path");
    notes.push("connector_development_assessment_required");
  }
  if (input.estimatedRecordCount < 0 || input.branchCount < 0 || input.activeUsers < 0) {
    blockers.push("invalid_volume_inputs");
  }

  if (blockers.length > 0) {
    return {
      complexity: "BLOCKED",
      recommendedStage: "BLOCKED",
      blockers,
      freeStandardEligible: false,
      estimatedBusinessDays: null,
      notes,
    };
  }

  let score = 0;
  if (input.deploymentType === "PAPER" || input.deploymentType === "DESKTOP") score += 1;
  if (input.exportAvailable || input.hasOfficialApi) score += 1;
  if (input.estimatedRecordCount <= 5_000) score += 2;
  else if (input.estimatedRecordCount <= 50_000) score += 1;
  else score -= 1;
  if (input.branchCount <= 1) score += 1;
  else if (input.branchCount >= 5) score -= 1;
  if (input.activeUsers <= 10) score += 1;
  else if (input.activeUsers >= 50) score -= 1;
  if (input.criticalWorkflows >= 8) score -= 1;

  let complexity: MigrationComplexity;
  let days: { min: number; max: number };
  if (score >= 5) {
    complexity = "STANDARD";
    days = { min: 2, max: 7 };
  } else if (score >= 3) {
    complexity = "ADVANCED";
    days = { min: 5, max: 15 };
  } else if (score >= 1) {
    complexity = "COMPLEX";
    days = { min: 10, max: 30 };
  } else {
    complexity = "ENTERPRISE";
    days = { min: 20, max: 60 };
  }

  const freeStandardEligible = complexity === "STANDARD" && input.exportAvailable;
  if (freeStandardEligible) notes.push("free_standard_migration_template_eligible");
  notes.push(`software:${input.existingSoftware || "unspecified"}`);

  return {
    complexity,
    recommendedStage: "PLANNING",
    blockers,
    freeStandardEligible,
    estimatedBusinessDays: days,
    notes,
  };
}

export function canMarkMigrationSuccessful(args: {
  stage: SwitchStage;
  criticalValidationFailures: number;
  providerAccepted: boolean;
  /** Server-side validation must have run; default-zero counters alone are not PASS. */
  validationEvidencePresent?: boolean;
  /** Durable authorization (not a client boolean) must exist. */
  authorizedAccessRecordPresent?: boolean;
}): { ok: boolean; reason?: string } {
  if (args.validationEvidencePresent !== true) {
    return { ok: false, reason: "validation_evidence_missing" };
  }
  if (args.authorizedAccessRecordPresent !== true) {
    return { ok: false, reason: "authorization_record_missing" };
  }
  if (args.criticalValidationFailures > 0) {
    return { ok: false, reason: "critical_data_integrity_failures" };
  }
  if (!args.providerAccepted) {
    return { ok: false, reason: "provider_acceptance_required" };
  }
  if (args.stage !== "HYPERCARE" && args.stage !== "COMPLETE" && args.stage !== "CUTOVER") {
    return { ok: false, reason: "stage_not_ready" };
  }
  return { ok: true };
}
