/**
 * D-FIN-PERIOD-CLOSE-1 U2: outbox events with the exact contracts 2.24.0 names and data shapes.
 * Payloads carry opaque ids, closed codes, times, fingerprints and per-currency integer minor-unit totals only:
 * no patient reference, no entry detail, no free text, no names, no statutory or country value.
 * The outbox row supplies the envelope (eventId = row id, type, aggregateType, aggregateId, target, occurredAt, data).
 */
import { Prisma } from "@prisma/client";
import type { accountingPeriod } from "@kiorly/engines";

export type PeriodRole = accountingPeriod.PeriodRole;
type PeriodKind = accountingPeriod.PeriodKind;
type PeriodEvent = accountingPeriod.PeriodEvent;

export const PERIOD_EVENT_TYPES = {
  state_changed: "accounting.period.state_changed.v1",
  close_requested: "accounting.period.close_requested.v1",
  close_approved: "accounting.period.close_approved.v1",
  reopen_requested: "accounting.period.reopen_requested.v1",
  reopen_approved: "accounting.period.reopen_approved.v1",
  readiness_evaluated: "accounting.period.readiness_evaluated.v1",
  adjustment_posted: "accounting.adjustment.posted.v1",
  guard_decision_audited: "accounting.guard.decision_audited.v1",
} as const;
export type PeriodEventType = (typeof PERIOD_EVENT_TYPES)[keyof typeof PERIOD_EVENT_TYPES];

export type EventActorRole = "OWNER" | "FINANCE_MANAGER" | "ACCOUNTANT" | "BRANCH_MANAGER" | "SYSTEM" | "SUPPORT" | "ADMIN";
/** Closed event enum (contracts actorRole). ACCOUNTANT_OF_RECORD reports as ACCOUNTANT; CASHIER is not a period approver and reports as ADMIN (non-finance). */
export function eventActorRole(role: PeriodRole | string): EventActorRole {
  switch (role) {
    case "OWNER": return "OWNER";
    case "FINANCE_MANAGER": return "FINANCE_MANAGER";
    case "ACCOUNTANT":
    case "ACCOUNTANT_OF_RECORD": return "ACCOUNTANT";
    case "BRANCH_MANAGER": return "BRANCH_MANAGER";
    case "SYSTEM": return "SYSTEM";
    case "CASHIER": return "ADMIN";
    case "SUPPORT":
    default: return "SUPPORT";
  }
}

export type EventBase = {
  tenantId: string;
  ledgerId: string;
  branchId?: string | null;
  periodKind: PeriodKind;
  periodId: string;
  actorRole: PeriodRole;
  actorRef: string;
  correlationId?: string;
};

function baseData(b: EventBase, correlationId: string): Record<string, unknown> {
  return {
    eventVersion: 1,
    tenantId: b.tenantId,
    ...(b.branchId ? { branchId: b.branchId } : {}),
    ledgerId: b.ledgerId,
    sourceProduct: "clinic",
    periodKind: b.periodKind,
    correlationId,
    actorRole: eventActorRole(b.actorRole),
    actorRef: b.actorRef,
  };
}

export function stateChangedData(b: EventBase, p: { periodId: string; fromState?: string | null; toState: string; transitionEvent: PeriodEvent; version: number; reopenCount: number; fingerprint?: string | null; reasonCode?: string | null; changedAt: Date }) {
  return {
    ...baseData(b, b.correlationId ?? `${b.periodId}:${p.transitionEvent}:${p.version}`),
    periodId: p.periodId,
    ...(p.fromState ? { fromState: p.fromState } : {}),
    toState: p.toState,
    transitionEvent: p.transitionEvent,
    version: p.version,
    reopenCount: p.reopenCount,
    ...(p.fingerprint ? { fingerprint: p.fingerprint } : {}),
    ...(p.reasonCode ? { reasonCode: p.reasonCode } : {}),
    changedAt: p.changedAt.toISOString(),
  };
}

export function closeRequestedData(b: EventBase, p: { periodId: string; closeRunId: string; readinessFingerprint: string; canFinalise: boolean; blockerCount: number; exceptionCount: number; requestedAt: Date }) {
  return { ...baseData(b, b.correlationId ?? `${p.periodId}:${p.closeRunId}:close_requested`), periodId: p.periodId, closeRunId: p.closeRunId, readinessFingerprint: p.readinessFingerprint, canFinalise: p.canFinalise, blockerCount: p.blockerCount, exceptionCount: p.exceptionCount, requestedAt: p.requestedAt.toISOString() };
}

export function closeApprovedData(b: EventBase, p: { periodId: string; closeRunId: string; resultingState: "HARD_CLOSED" | "RECLOSED"; fingerprint: string; totalsByCurrency: Array<{ currency: string; netMinor: number }>; exceptionCount: number; reopenCount: number; approvedAt: Date }) {
  return { ...baseData(b, b.correlationId ?? `${p.periodId}:${p.closeRunId}:close_approved`), periodId: p.periodId, closeRunId: p.closeRunId, resultingState: p.resultingState, fingerprint: p.fingerprint, totalsByCurrency: p.totalsByCurrency, exceptionCount: p.exceptionCount, reopenCount: p.reopenCount, approvedAt: p.approvedAt.toISOString() };
}

export function reopenRequestedData(b: EventBase, p: { periodId: string; reopenRequestId: string; reasonCode: string; scopeKind: "ENTRY_REFS" | "ADJUSTMENT_TYPES" | "ACCOUNTS" | "WHOLE_PERIOD"; windowStart: Date; windowEnd: Date; requestedAt: Date }) {
  return { ...baseData(b, b.correlationId ?? `${p.periodId}:${p.reopenRequestId}:reopen_requested`), periodId: p.periodId, reopenRequestId: p.reopenRequestId, reasonCode: p.reasonCode, scopeKind: p.scopeKind, windowStart: p.windowStart.toISOString(), windowEnd: p.windowEnd.toISOString(), requestedAt: p.requestedAt.toISOString() };
}

export function reopenApprovedData(b: EventBase, p: { periodId: string; reopenRequestId: string; approvalCount: number; windowStart: Date; windowEnd: Date; approvedAt: Date }) {
  return { ...baseData(b, b.correlationId ?? `${p.periodId}:${p.reopenRequestId}:reopen_approved`), periodId: p.periodId, reopenRequestId: p.reopenRequestId, approvalCount: p.approvalCount, stepUpVerified: true as const, windowStart: p.windowStart.toISOString(), windowEnd: p.windowEnd.toISOString(), approvedAt: p.approvedAt.toISOString() };
}

export function readinessEvaluatedData(b: EventBase, p: { periodId: string; closeRunId: string; inputFingerprint: string; canFinalise: boolean; checks: Array<{ checkId: string; severity: string; material: boolean; count: number }>; totalsByCurrency: Array<{ currency: string; netMinor: number }>; evaluatedAt: Date }) {
  return { ...baseData(b, b.correlationId ?? `${p.periodId}:${p.closeRunId}:readiness`), periodId: p.periodId, closeRunId: p.closeRunId, inputFingerprint: p.inputFingerprint, canFinalise: p.canFinalise, checks: p.checks, totalsByCurrency: p.totalsByCurrency, evaluatedAt: p.evaluatedAt.toISOString() };
}

export function adjustmentPostedData(b: EventBase, p: { periodId: string; adjustmentId: string; adjustmentKind: string; originalPeriodId: string; postedPeriodId: string; currency: string; signedMinor: number; postedAt: Date }) {
  return { ...baseData(b, b.correlationId ?? `${p.adjustmentId}:adjustment_posted`), periodId: p.periodId, adjustmentId: p.adjustmentId, adjustmentKind: p.adjustmentKind, originalPeriodId: p.originalPeriodId, postedPeriodId: p.postedPeriodId, currency: p.currency, signedMinor: p.signedMinor, postedAt: p.postedAt.toISOString() };
}

export type GuardRefusalCode = "POSTING_PERIOD_CLOSED" | "PERIOD_UNDER_REVIEW" | "PERIOD_NOT_DEFINED" | "OUTSIDE_REOPEN_SCOPE";
export const GUARD_EVENT_REFUSAL_CODES: readonly GuardRefusalCode[] = ["POSTING_PERIOD_CLOSED", "PERIOD_UNDER_REVIEW", "PERIOD_NOT_DEFINED", "OUTSIDE_REOPEN_SCOPE"];

export function guardDecisionAuditedData(b: EventBase, p: { periodId?: string | null; mode: "SHADOW" | "ENFORCE"; decision: "WOULD_REFUSE" | "REFUSED"; refusalCode: GuardRefusalCode; writeSite: string; count: number; windowStart: Date; windowEnd: Date; occurredAt: Date }) {
  return {
    ...baseData(b, b.correlationId ?? `guard:${p.writeSite}:${p.refusalCode}`),
    mode: p.mode,
    decision: p.decision,
    refusalCode: p.refusalCode,
    writeSite: p.writeSite,
    count: p.count,
    windowStart: p.windowStart.toISOString(),
    windowEnd: p.windowEnd.toISOString(),
  };
}

export type OutboxTx = Pick<Prisma.TransactionClient, "outboxEvent">;
export async function emitPeriodEvent(tx: OutboxTx, input: { tenantId: string; type: PeriodEventType; aggregateId: string; data: Record<string, unknown>; at: Date }): Promise<string> {
  const payload = { ...input.data, aggregateType: "AccountingPeriod", aggregateId: input.aggregateId } as Prisma.InputJsonValue;
  const row = await tx.outboxEvent.create({
    data: {
      tenantId: input.tenantId,
      type: input.type,
      aggregateType: "AccountingPeriod",
      aggregateId: input.aggregateId,
      payload,
      target: "KIORLY",
      status: "PENDING",
      attempts: 0,
      nextAttemptAt: input.at,
      createdAt: input.at,
    },
    select: { id: true },
  });
  return row.id;
}
