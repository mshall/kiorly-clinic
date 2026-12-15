/** TEMPORARY_FACADE (ADR-211): duplicate pure core retained for Nest until Hub package consume. Do not expand — land new logic in mshall/kiorly-migration-hub. */
import type { MhStage } from "../migration-hub.constants";
import { isTerminalStage } from "../orchestration/lifecycle.core";

/**
 * Completeness gate: COMPLETED requires verified evidence — not default-zero counters.
 * Zero counters without a validation run are UNKNOWN, not PASS.
 */

export type CompletenessGateInput = {
  stage: MhStage | string;
  criticalClinicalFailures: number;
  criticalFinancialFailures: number;
  criticalInventoryFailures: number;
  providerAccepted?: boolean;
  /** Server-stamped evidence that validation workers ran for this job. */
  validationEvidencePresent?: boolean;
  /** Reconciliation report promoted to VERIFIED (not caller DRAFT JSON). */
  reconciliationVerified?: boolean;
  /** Durable authorization record exists (MhAuthorization). */
  authorizationRecordPresent?: boolean;
};

export type CompletenessGateResult = {
  canComplete: boolean;
  blockers: string[];
};

export function evaluateCompletenessGate(input: CompletenessGateInput): CompletenessGateResult {
  const blockers: string[] = [];
  const clinical = Math.max(0, Math.trunc(input.criticalClinicalFailures || 0));
  const financial = Math.max(0, Math.trunc(input.criticalFinancialFailures || 0));
  const inventory = Math.max(0, Math.trunc(input.criticalInventoryFailures || 0));

  if (input.validationEvidencePresent !== true) blockers.push("validation_evidence_missing");
  if (input.reconciliationVerified !== true) blockers.push("reconciliation_not_verified");
  if (input.authorizationRecordPresent !== true) blockers.push("authorization_record_missing");
  if (input.providerAccepted !== true) blockers.push("provider_acceptance_required");

  if (clinical > 0) blockers.push(`critical_clinical_failures:${clinical}`);
  if (financial > 0) blockers.push(`critical_financial_failures:${financial}`);
  if (inventory > 0) blockers.push(`critical_inventory_failures:${inventory}`);

  if (input.stage === "COMPLETED" && blockers.length > 0) {
    return { canComplete: false, blockers };
  }

  const targetingComplete = input.stage === "POST_VERIFICATION" || input.stage === "COMPLETED";
  if (targetingComplete && blockers.length > 0) {
    return { canComplete: false, blockers };
  }

  if (isTerminalStage(input.stage as never) && input.stage !== "COMPLETED" && input.stage !== "ARCHIVED") {
    return { canComplete: false, blockers: [...blockers, "stage_not_completable"] };
  }

  return { canComplete: blockers.length === 0, blockers };
}

export function assertCanMarkCompleted(input: CompletenessGateInput): CompletenessGateResult {
  return evaluateCompletenessGate({ ...input, stage: "COMPLETED" });
}
