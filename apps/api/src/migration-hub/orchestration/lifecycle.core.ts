/** TEMPORARY_FACADE (ADR-211): duplicate pure core retained for Nest until Hub package consume. Do not expand — land new logic in mshall/kiorly-migration-hub. */
import { MH_STAGES, type MhStage } from "../migration-hub.constants";

const TERMINAL: ReadonlySet<MhStage> = new Set([
  "COMPLETED",
  "ARCHIVED",
  "FAILED",
  "CANCELLED",
  "ROLLED_BACK",
]);

/** Happy-path forward edges plus pause/fail/cancel escapes. */
const TRANSITIONS: ReadonlyMap<MhStage, readonly MhStage[]> = new Map([
  ["REQUESTED", ["AUTHORIZATION_PENDING", "CANCELLED", "FAILED"]],
  ["AUTHORIZATION_PENDING", ["SOURCE_DISCOVERY", "PAUSED", "CANCELLED", "FAILED"]],
  ["SOURCE_DISCOVERY", ["COMPATIBILITY_ASSESSMENT", "PAUSED", "CANCELLED", "FAILED"]],
  ["COMPATIBILITY_ASSESSMENT", ["SCOPE_DEFINED", "PAUSED", "CANCELLED", "FAILED"]],
  ["SCOPE_DEFINED", ["EXTRACTION_PLANNING", "PAUSED", "CANCELLED", "FAILED"]],
  ["EXTRACTION_PLANNING", ["CUSTOMER_APPROVED", "PAUSED", "CANCELLED", "FAILED"]],
  ["CUSTOMER_APPROVED", ["SOURCE_EXTRACTION", "PAUSED", "CANCELLED", "FAILED"]],
  ["SOURCE_EXTRACTION", ["SECURE_STAGING", "PAUSED", "CANCELLED", "FAILED"]],
  ["SECURE_STAGING", ["DATA_PROFILING", "PAUSED", "CANCELLED", "FAILED"]],
  ["DATA_PROFILING", ["SCHEMA_MAPPING", "PAUSED", "CANCELLED", "FAILED"]],
  ["SCHEMA_MAPPING", ["TRANSFORMATION", "PAUSED", "CANCELLED", "FAILED"]],
  ["TRANSFORMATION", ["QUALITY_VALIDATION", "PAUSED", "CANCELLED", "FAILED"]],
  ["QUALITY_VALIDATION", ["EXCEPTION_RESOLUTION", "DRY_RUN", "PAUSED", "CANCELLED", "FAILED"]],
  ["EXCEPTION_RESOLUTION", ["QUALITY_VALIDATION", "DRY_RUN", "PAUSED", "CANCELLED", "FAILED"]],
  ["DRY_RUN", ["RECONCILIATION", "PAUSED", "CANCELLED", "FAILED"]],
  ["RECONCILIATION", ["PROVIDER_REVIEW", "EXCEPTION_RESOLUTION", "PAUSED", "CANCELLED", "FAILED"]],
  ["PROVIDER_REVIEW", ["CUTOVER_PLANNING", "EXCEPTION_RESOLUTION", "PAUSED", "CANCELLED", "FAILED"]],
  ["CUTOVER_PLANNING", ["INITIAL_IMPORT", "PAUSED", "CANCELLED", "FAILED"]],
  ["INITIAL_IMPORT", ["DELTA_EXTRACTION", "FINAL_RECONCILIATION", "PAUSED", "CANCELLED", "FAILED", "ROLLED_BACK"]],
  ["DELTA_EXTRACTION", ["FINAL_RECONCILIATION", "PAUSED", "CANCELLED", "FAILED", "ROLLED_BACK"]],
  ["FINAL_RECONCILIATION", ["CUTOVER_APPROVAL", "EXCEPTION_RESOLUTION", "PAUSED", "CANCELLED", "FAILED", "ROLLED_BACK"]],
  ["CUTOVER_APPROVAL", ["GO_LIVE", "PAUSED", "CANCELLED", "FAILED", "ROLLED_BACK"]],
  ["GO_LIVE", ["POST_VERIFICATION", "FAILED", "ROLLED_BACK"]],
  ["POST_VERIFICATION", ["COMPLETED", "FAILED", "ROLLED_BACK"]],
  ["COMPLETED", ["ARCHIVED"]],
  ["PAUSED", ["AUTHORIZATION_PENDING", "SOURCE_DISCOVERY", "COMPATIBILITY_ASSESSMENT", "SCOPE_DEFINED", "EXTRACTION_PLANNING", "CUSTOMER_APPROVED", "SOURCE_EXTRACTION", "SECURE_STAGING", "DATA_PROFILING", "SCHEMA_MAPPING", "TRANSFORMATION", "QUALITY_VALIDATION", "EXCEPTION_RESOLUTION", "DRY_RUN", "RECONCILIATION", "PROVIDER_REVIEW", "CUTOVER_PLANNING", "INITIAL_IMPORT", "DELTA_EXTRACTION", "FINAL_RECONCILIATION", "CUTOVER_APPROVAL", "CANCELLED", "FAILED"]],
  ["ARCHIVED", []],
  ["FAILED", ["ARCHIVED"]],
  ["CANCELLED", ["ARCHIVED"]],
  ["ROLLED_BACK", ["ARCHIVED", "REQUESTED"]],
]);

export function isMhStage(value: string): value is MhStage {
  return (MH_STAGES as readonly string[]).includes(value);
}

export function isTerminalStage(stage: MhStage): boolean {
  return TERMINAL.has(stage);
}

export function allowedTransitions(from: MhStage): readonly MhStage[] {
  return TRANSITIONS.get(from) ?? [];
}

export function canAdvance(from: MhStage, to: MhStage): boolean {
  if (from === to) return false;
  return allowedTransitions(from).includes(to);
}

export type TransitionResult =
  | { ok: true; from: MhStage; to: MhStage }
  | { ok: false; reason: "UNKNOWN_STAGE" | "TERMINAL" | "INVALID_TRANSITION"; from: string; to: string };

export function validateTransition(from: string, to: string): TransitionResult {
  if (!isMhStage(from) || !isMhStage(to)) {
    return { ok: false, reason: "UNKNOWN_STAGE", from, to };
  }
  if (isTerminalStage(from) && from !== "COMPLETED" && from !== "FAILED" && from !== "CANCELLED" && from !== "ROLLED_BACK") {
    return { ok: false, reason: "TERMINAL", from, to };
  }
  if (!canAdvance(from, to)) {
    if (isTerminalStage(from) && !canAdvance(from, to)) {
      return { ok: false, reason: "TERMINAL", from, to };
    }
    return { ok: false, reason: "INVALID_TRANSITION", from, to };
  }
  return { ok: true, from, to };
}
