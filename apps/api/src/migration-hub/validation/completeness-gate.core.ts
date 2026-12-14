import type { MhStage } from "../migration-hub.constants";
import { isTerminalStage } from "../orchestration/lifecycle.core";

/**
 * Completeness gate: cannot mark COMPLETED while any critical*Failures > 0.
 */

export type CompletenessGateInput = {
  stage: MhStage | string;
  criticalClinicalFailures: number;
  criticalFinancialFailures: number;
  criticalInventoryFailures: number;
  providerAccepted?: boolean;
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

  if (clinical > 0) blockers.push(`critical_clinical_failures:${clinical}`);
  if (financial > 0) blockers.push(`critical_financial_failures:${financial}`);
  if (inventory > 0) blockers.push(`critical_inventory_failures:${inventory}`);
  if (input.providerAccepted === false) blockers.push("provider_acceptance_required");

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
  const result = evaluateCompletenessGate({ ...input, stage: "COMPLETED" });
  return result;
}
