/**
 * Migration exception queue: classify BLOCKER/WARN/INFO, group by entity, resolve transitions.
 * Pure core — DEMO-* fixture ids only.
 */

export type ExceptionSeverity = "BLOCKER" | "WARN" | "INFO";
export type ExceptionStatus = "OPEN" | "RESOLVED" | "DISMISSED" | "DEFERRED";

export type ExceptionItem = {
  id: string;
  entity: string;
  code: string;
  severity: ExceptionSeverity;
  status: ExceptionStatus;
  message?: string;
};

export type ExceptionQueue = {
  items: ExceptionItem[];
};

export type ResolveTransition = "RESOLVE" | "DISMISS" | "DEFER" | "REOPEN";

const ALLOWED_TRANSITIONS: Record<ExceptionStatus, ReadonlySet<ResolveTransition>> = {
  OPEN: new Set(["RESOLVE", "DISMISS", "DEFER"]),
  RESOLVED: new Set(["REOPEN"]),
  DISMISSED: new Set(["REOPEN"]),
  DEFERRED: new Set(["RESOLVE", "DISMISS", "REOPEN"]),
};

const CODE_SEVERITY: ReadonlyMap<string, ExceptionSeverity> = new Map([
  ["UNMAPPED_CRITICAL_CLINICAL", "BLOCKER"],
  ["UNMAPPED_CRITICAL_FINANCIAL", "BLOCKER"],
  ["UNMAPPED_CRITICAL_IDENTITY", "BLOCKER"],
  ["REFERENTIAL_BROKEN", "BLOCKER"],
  ["FINANCIAL_MISMATCH", "BLOCKER"],
  ["INVENTORY_MISMATCH", "BLOCKER"],
  ["DOSAGE_INVENTED", "BLOCKER"],
  ["MISSING_REQUIRED", "BLOCKER"],
  ["LOW_CONFIDENCE", "WARN"],
  ["UNUSED_SOURCE", "INFO"],
  ["EMPTY_OPTIONAL", "INFO"],
  ["TYPE_COERCE_SKIPPED", "WARN"],
  ["DUPLICATE_CANDIDATE", "WARN"],
]);

function assertDemoSafeId(id: string): void {
  if (!id.startsWith("DEMO-")) {
    throw new Error("exception_id_must_be_demo_prefixed");
  }
}

export function classifyExceptionSeverity(code: string, hint?: ExceptionSeverity): ExceptionSeverity {
  if (hint) return hint;
  return CODE_SEVERITY.get(code) ?? "WARN";
}

export function createExceptionItem(input: {
  id: string;
  entity: string;
  code: string;
  severity?: ExceptionSeverity;
  message?: string;
}): ExceptionItem {
  assertDemoSafeId(input.id);
  return {
    id: input.id,
    entity: input.entity,
    code: input.code,
    severity: classifyExceptionSeverity(input.code, input.severity),
    status: "OPEN",
    message: input.message,
  };
}

export function groupExceptionsByEntity(items: ExceptionItem[]): Record<string, ExceptionItem[]> {
  const out: Record<string, ExceptionItem[]> = {};
  for (const item of items) {
    const list = out[item.entity] ?? [];
    list.push(item);
    out[item.entity] = list;
  }
  for (const key of Object.keys(out)) {
    out[key] = out[key].slice().sort((a, b) => a.id.localeCompare(b.id));
  }
  return out;
}

export function countOpenBySeverity(items: ExceptionItem[]): Record<ExceptionSeverity, number> {
  const out: Record<ExceptionSeverity, number> = { BLOCKER: 0, WARN: 0, INFO: 0 };
  for (const item of items) {
    if (item.status !== "OPEN" && item.status !== "DEFERRED") continue;
    out[item.severity] += 1;
  }
  return out;
}

export function hasOpenBlockers(items: ExceptionItem[]): boolean {
  return items.some(
    (i) => i.severity === "BLOCKER" && (i.status === "OPEN" || i.status === "DEFERRED"),
  );
}

function applyTransition(status: ExceptionStatus, transition: ResolveTransition): ExceptionStatus {
  switch (transition) {
    case "RESOLVE":
      return "RESOLVED";
    case "DISMISS":
      return "DISMISSED";
    case "DEFER":
      return "DEFERRED";
    case "REOPEN":
      return "OPEN";
    default:
      throw new Error(`unknown_transition:${transition}`);
  }
}

export function resolveException(
  item: ExceptionItem,
  transition: ResolveTransition,
): ExceptionItem {
  const allowed = ALLOWED_TRANSITIONS[item.status];
  if (!allowed.has(transition)) {
    throw new Error(`invalid_exception_transition:${item.status}->${transition}`);
  }
  return { ...item, status: applyTransition(item.status, transition) };
}

export function resolveExceptionInQueue(
  queue: ExceptionQueue,
  exceptionId: string,
  transition: ResolveTransition,
): ExceptionQueue {
  const idx = queue.items.findIndex((i) => i.id === exceptionId);
  if (idx < 0) throw new Error(`exception_not_found:${exceptionId}`);
  const next = queue.items.slice();
  next[idx] = resolveException(next[idx], transition);
  return { items: next };
}
