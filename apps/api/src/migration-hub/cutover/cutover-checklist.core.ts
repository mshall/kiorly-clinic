/**
 * Cutover checklist gates before GO_LIVE. Pure; fail closed on missing evidence.
 * Live worker / Nest wiring remains SCAFFOLD — this core is fixture-tested only.
 */

import type { MhStage } from "../migration-hub.constants";
import { canAdvance } from "../orchestration/lifecycle.core";

export type EvidenceStatus = "NONE" | "DRAFT" | "VERIFIED";

export type CutoverChecklistInput = {
  /** Current Hub stage; GO_LIVE is allowed only from CUTOVER_APPROVAL (lifecycle). */
  currentStage: MhStage | string;
  /** MhAuthorization / job auth must be VERIFIED — DRAFT or missing fails closed. */
  authorizationStatus?: EvidenceStatus | string | null;
  /** Reconciliation must be VERIFIED — caller DRAFT JSON is not enough. */
  reconciliationStatus?: EvidenceStatus | string | null;
  providerAccepted?: boolean | null;
  validationEvidencePresent?: boolean | null;
  /** Agreed freeze / read-only window with the provider is active. */
  freezeWindowActive?: boolean | null;
};

export type CutoverGateName =
  | "stage_allows_go_live"
  | "authorization_verified"
  | "reconciliation_verified"
  | "provider_accepted"
  | "validation_evidence"
  | "freeze_window";

export type CutoverGateResult = {
  name: CutoverGateName;
  ok: boolean;
  detail: string;
};

export type CutoverChecklistResult = {
  canGoLive: boolean;
  blockers: string[];
  gates: CutoverGateResult[];
};

function isVerified(status: string | null | undefined): boolean {
  return (status || "").toUpperCase() === "VERIFIED";
}

/**
 * Evaluates required GO_LIVE gates. Any missing/false input is a blocker (fail closed).
 */
export function evaluateCutoverChecklist(input: CutoverChecklistInput): CutoverChecklistResult {
  const gates: CutoverGateResult[] = [];
  const blockers: string[] = [];

  const stage = String(input.currentStage || "");
  const stageOk = stage === "CUTOVER_APPROVAL" && canAdvance("CUTOVER_APPROVAL", "GO_LIVE");
  gates.push({
    name: "stage_allows_go_live",
    ok: stageOk,
    detail: stageOk ? "CUTOVER_APPROVAL→GO_LIVE" : `stage_not_ready:${stage || "missing"}`,
  });
  if (!stageOk) blockers.push("stage_not_ready_for_go_live");

  const authOk = isVerified(input.authorizationStatus ?? undefined);
  gates.push({
    name: "authorization_verified",
    ok: authOk,
    detail: authOk ? "VERIFIED" : `authorization_status:${input.authorizationStatus ?? "missing"}`,
  });
  if (!authOk) blockers.push("authorization_not_verified");

  const reconOk = isVerified(input.reconciliationStatus ?? undefined);
  gates.push({
    name: "reconciliation_verified",
    ok: reconOk,
    detail: reconOk ? "VERIFIED" : `reconciliation_status:${input.reconciliationStatus ?? "missing"}`,
  });
  if (!reconOk) blockers.push("reconciliation_not_verified");

  const providerOk = input.providerAccepted === true;
  gates.push({
    name: "provider_accepted",
    ok: providerOk,
    detail: providerOk ? "accepted" : "provider_acceptance_required",
  });
  if (!providerOk) blockers.push("provider_acceptance_required");

  const evidenceOk = input.validationEvidencePresent === true;
  gates.push({
    name: "validation_evidence",
    ok: evidenceOk,
    detail: evidenceOk ? "present" : "validation_evidence_missing",
  });
  if (!evidenceOk) blockers.push("validation_evidence_missing");

  const freezeOk = input.freezeWindowActive === true;
  gates.push({
    name: "freeze_window",
    ok: freezeOk,
    detail: freezeOk ? "active" : "freeze_window_required",
  });
  if (!freezeOk) blockers.push("freeze_window_required");

  return {
    canGoLive: blockers.length === 0,
    blockers,
    gates,
  };
}

/** Convenience: assert GO_LIVE from CUTOVER_APPROVAL with the given evidence. */
export function assertCanGoLive(input: Omit<CutoverChecklistInput, "currentStage">): CutoverChecklistResult {
  return evaluateCutoverChecklist({ ...input, currentStage: "CUTOVER_APPROVAL" });
}
