/**
 * D-FIN-PERIOD-CLOSE-1 U2: Clinic adapter service for the shared Accounting Period Engine.
 * Owns storage and locks; every decision is a call into `@kiorly/engines` `accountingPeriod` (no rules live here).
 * - per-ledger advisory lock `period:<ledgerId>` inside every transition and every readiness run
 * - expectedVersion + idempotency key: NEW / REPLAY (first result) / IDEMPOTENCY_KEY_REUSED
 * - one hash-chained PeriodTransition row per transition and per refusal (engines audit-chain helpers)
 * - facts computed from Clinic product data; checks not reported are NOT_EVALUATED and block
 * - outbox events with contracts 2.24.0 names and data shapes
 * - dual-write from OpsDailyClose (daily close stays authoritative for the day; no convergence, no backfill)
 */
import { Injectable } from "@nestjs/common";
import { Prisma, UserRole } from "@prisma/client";
import { accountingPeriod } from "@kiorly/engines";
import { PrismaService } from "../../../prisma/prisma.service";
import { verifyTransitionChain, figuresFingerprint, type ChainVerifyResult, type PeriodTransitionRow } from "./accounting-period-audit";
import {
  PERIOD_EVENT_TYPES,
  adjustmentPostedData,
  closeApprovedData,
  closeRequestedData,
  emitPeriodEvent,
  readinessEvaluatedData,
  reopenApprovedData,
  reopenRequestedData,
  stateChangedData,
  type PeriodEventType,
} from "./accounting-period-events";
import { collectClinicReadinessFacts } from "./accounting-period-facts";
import { isAccountingEngineEnabled } from "./accounting-period-flags";
import type { PeriodRole } from "./accounting-period-rbac";
import { appendPeriodTransition, lockPeriodLedger } from "./accounting-period-transition-store";

type Tx = Prisma.TransactionClient;
type PeriodKind = accountingPeriod.PeriodKind;
type PeriodState = accountingPeriod.PeriodState;
type PeriodEvent = accountingPeriod.PeriodEvent;
type LockedState = accountingPeriod.LockedState;
type Policy = accountingPeriod.AccountingPolicy;
type ReopenScope = accountingPeriod.ReopenScope;
type ReadinessReport = accountingPeriod.ReadinessReport;
type ReadinessFact = accountingPeriod.ReadinessFact;

export type AccountingPeriodRow = {
  id: string;
  tenantId: string;
  ledgerId: string;
  branchId: string | null;
  branchKey: string;
  kind: string;
  calendarVersion: number | null;
  label: string;
  localStart: string;
  localEnd: string;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
  parentPeriodId: string | null;
  parentLabel: string | null;
  state: string;
  version: number;
  reopenCount: number;
  lockedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const asRecordNumber = (v: unknown): Record<string, number> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (typeof x === "number" && Number.isFinite(x)) out[k] = x;
  return out;
};
const asStringArray = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function enginePolicyFromRow(row: {
  version: number;
  materialityMinorByCurrency: unknown;
  exceptableChecks: unknown;
  blockingWarnChecks: unknown;
  reopenMaxHours: number | null;
  requireSecondApproverKinds: unknown;
  wholePeriodScopeKinds: unknown;
  mfaMaxAgeSeconds: number | null;
  approvalThresholdMinorByCurrency: unknown;
  adjustmentKindsRequiringApproval: unknown;
  autoSoftClose: boolean;
} | null): Policy {
  const base = accountingPeriod.emptyAccountingPolicy();
  if (!row) return base;
  const required = asRecordNumber(row.requireSecondApproverKinds) as Partial<Record<PeriodKind, 1 | 2>>;
  const kinds = asStringArray(row.adjustmentKindsRequiringApproval);
  return {
    version: row.version,
    materialityMinorByCurrency: asRecordNumber(row.materialityMinorByCurrency),
    exceptableChecks: asStringArray(row.exceptableChecks) as unknown as accountingPeriod.ReadinessCheckId[],
    blockingWarnChecks: asStringArray(row.blockingWarnChecks) as unknown as accountingPeriod.ReadinessCheckId[],
    reopen: {
      maxWindowHours: row.reopenMaxHours ?? null,
      wholePeriodScopeKinds: asStringArray(row.wholePeriodScopeKinds) as unknown as PeriodKind[],
      requiredApproversByKind: required,
      mfaMaxAgeMs: row.mfaMaxAgeSeconds != null ? row.mfaMaxAgeSeconds * 1000 : null,
    },
    adjustment: {
      approvalThresholdMinorByCurrency: asRecordNumber(row.approvalThresholdMinorByCurrency),
      kindsRequiringApproval: (kinds.length ? kinds : base.adjustment.kindsRequiringApproval) as unknown as readonly accountingPeriod.AdjustmentKind[],
    },
    autoSoftClose: row.autoSoftClose,
  };
}

export type SavePolicyInput = {
  guardMode?: "SHADOW" | "ENFORCE";
  materialityMinorByCurrency?: Record<string, number>;
  exceptableChecks?: string[];
  blockingWarnChecks?: string[];
  reopenMaxHours?: number | null;
  requireSecondApproverKinds?: Record<string, 1 | 2>;
  wholePeriodScopeKinds?: string[];
  mfaMaxAgeSeconds?: number | null;
  approvalThresholdMinorByCurrency?: Record<string, number>;
  adjustmentKindsRequiringApproval?: string[];
  autoSoftClose?: boolean;
  schedule?: Record<string, unknown>;
  countryPolicyRef?: string | null;
};

export type TransitionRequest = {
  tenantId: string;
  ledgerId: string;
  periodId: string;
  event: PeriodEvent;
  expectedVersion: number;
  idempotencyKey: string;
  actor: { id: string; role: PeriodRole };
  reason?: string;
  nowMs?: number;
  mfaVerifiedAtMs?: number | null;
  reopen?: {
    reasonCode: string;
    reasonText: string;
    scope: ReopenScope;
    windowStartMs: number;
    windowEndMs: number;
    expectedEffectMinorByCurrency?: Record<string, number>;
    evidenceRef?: string;
  };
};

export type TransitionResult =
  | {
      ok: true;
      idempotentReplay: boolean;
      transitionId: string;
      transitionRowId: string;
      periodId: string;
      fromState: string;
      toState: string;
      event: string;
      version: number;
      reopenCount: number;
      hash: string;
      at: string;
    }
  | { ok: false; code: string; refusalRowId?: string; periodId?: string; state?: string | null };

@Injectable()
export class AccountingPeriodService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------------------------------------------- policy / calendar
  async savePolicy(tenantId: string, ledgerId: string, input: SavePolicyInput) {
    return this.prisma.$transaction(async (tx) => {
      const prev = await tx.accountingPolicy.findFirst({ where: { tenantId, ledgerId, status: "ACTIVE" }, orderBy: { version: "desc" } });
      if (prev) await tx.accountingPolicy.update({ where: { id: prev.id }, data: { status: "SUPERSEDED" } });
      return tx.accountingPolicy.create({
        data: {
          tenantId,
          ledgerId,
          version: (prev?.version ?? 0) + 1,
          status: "ACTIVE",
          guardMode: input.guardMode === "ENFORCE" ? "ENFORCE" : "SHADOW",
          materialityMinorByCurrency: (input.materialityMinorByCurrency ?? {}) as Prisma.InputJsonValue,
          exceptableChecks: (input.exceptableChecks ?? []) as Prisma.InputJsonValue,
          blockingWarnChecks: (input.blockingWarnChecks ?? []) as Prisma.InputJsonValue,
          reopenMaxHours: input.reopenMaxHours ?? null,
          requireSecondApproverKinds: (input.requireSecondApproverKinds ?? {}) as Prisma.InputJsonValue,
          wholePeriodScopeKinds: (input.wholePeriodScopeKinds ?? []) as Prisma.InputJsonValue,
          mfaMaxAgeSeconds: input.mfaMaxAgeSeconds ?? null,
          approvalThresholdMinorByCurrency: (input.approvalThresholdMinorByCurrency ?? {}) as Prisma.InputJsonValue,
          adjustmentKindsRequiringApproval: (input.adjustmentKindsRequiringApproval ?? []) as Prisma.InputJsonValue,
          autoSoftClose: input.autoSoftClose ?? false,
          schedule: (input.schedule ?? {}) as Prisma.InputJsonValue,
          countryPolicyRef: input.countryPolicyRef ?? null,
        },
      });
    });
  }

  private async policyFor(db: Tx | PrismaService, tenantId: string, ledgerId: string): Promise<Policy> {
    const row = await db.accountingPolicy.findFirst({
      where: { tenantId, ledgerId, status: "ACTIVE" },
      orderBy: { version: "desc" },
      select: {
        version: true, materialityMinorByCurrency: true, exceptableChecks: true, blockingWarnChecks: true, reopenMaxHours: true,
        requireSecondApproverKinds: true, wholePeriodScopeKinds: true, mfaMaxAgeSeconds: true, approvalThresholdMinorByCurrency: true,
        adjustmentKindsRequiringApproval: true, autoSoftClose: true,
      },
    });
    return enginePolicyFromRow(row);
  }

  // ---------------------------------------------------------------------------------------------------- periods
  async ensureDailyPeriod(tx: Tx, i: { tenantId: string; ledgerId: string; day: string; timezone: string }): Promise<AccountingPeriodRow> {
    const existing = await tx.accountingPeriod.findFirst({
      where: { tenantId: i.tenantId, ledgerId: i.ledgerId, branchKey: "", kind: "DAILY_OPERATIONAL", localStart: i.day },
    });
    if (existing) return existing as AccountingPeriodRow;
    const span = accountingPeriod.dailyPeriodForDate(i.day, i.timezone);
    try {
      const row = await tx.accountingPeriod.create({
        data: {
          tenantId: i.tenantId,
          ledgerId: i.ledgerId,
          branchId: null,
          branchKey: "",
          kind: "DAILY_OPERATIONAL",
          calendarVersion: null,
          label: span.label,
          localStart: span.localStart,
          localEnd: span.localEnd,
          startsAt: new Date(span.startsAtMs),
          endsAt: new Date(span.endsAtMs),
          timeZone: span.timeZone,
          parentPeriodId: null,
          parentLabel: null,
          state: "OPEN",
          version: 1,
          reopenCount: 0,
        },
      });
      return row as AccountingPeriodRow;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const row = await tx.accountingPeriod.findFirstOrThrow({
          where: { tenantId: i.tenantId, ledgerId: i.ledgerId, branchKey: "", kind: "DAILY_OPERATIONAL", localStart: i.day },
        });
        return row as AccountingPeriodRow;
      }
      throw e;
    }
  }

  async getPeriod(tenantId: string, ledgerId: string, periodId: string): Promise<AccountingPeriodRow | null> {
    const row = await this.prisma.accountingPeriod.findFirst({ where: { id: periodId, tenantId, ledgerId } });
    return (row as AccountingPeriodRow | null) ?? null;
  }

  async listPeriods(tenantId: string, ledgerId: string, filter: { kind?: string; from?: string; to?: string } = {}) {
    return this.prisma.accountingPeriod.findMany({
      where: {
        tenantId,
        ledgerId,
        ...(filter.kind ? { kind: filter.kind } : {}),
        ...(filter.from || filter.to
          ? { localStart: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lte: filter.to } : {}) } }
          : {}),
      },
      orderBy: [{ startsAt: "asc" }],
      take: 1000,
    });
  }

  /** Create a formal period from a generated fiscal-year span (MONTH/QUARTER/FISCAL_YEAR); idempotent on the unique key. */
  async createPeriod(tx: Tx, i: { tenantId: string; ledgerId: string; span: accountingPeriod.PeriodSpan; branchId?: string | null; parentPeriodId?: string | null }): Promise<AccountingPeriodRow> {
    const branchKey = i.branchId ?? "";
    const existing = await tx.accountingPeriod.findFirst({
      where: { tenantId: i.tenantId, ledgerId: i.ledgerId, branchKey, kind: i.span.kind, localStart: i.span.localStart },
    });
    if (existing) return existing as AccountingPeriodRow;
    const row = await tx.accountingPeriod.create({
      data: {
        tenantId: i.tenantId,
        ledgerId: i.ledgerId,
        branchId: i.branchId ?? null,
        branchKey,
        kind: i.span.kind,
        calendarVersion: i.span.calendarVersion,
        label: i.span.label,
        localStart: i.span.localStart,
        localEnd: i.span.localEnd,
        startsAt: new Date(i.span.startsAtMs),
        endsAt: new Date(i.span.endsAtMs),
        timeZone: i.span.timeZone,
        parentPeriodId: i.parentPeriodId ?? null,
        parentLabel: i.span.parentLabel,
        state: "OPEN",
        version: 1,
        reopenCount: 0,
      },
    });
    return row as AccountingPeriodRow;
  }

  // ---------------------------------------------------------------------------------------------------- readiness
  private async exceptionsFor(tx: Tx, tenantId: string, periodId: string, nowMs: number): Promise<accountingPeriod.AcceptedException[]> {
    const rows = await tx.periodException.findMany({ where: { tenantId, periodId, expiresAt: { gt: new Date(nowMs) } }, orderBy: { createdAt: "asc" } });
    return rows.map((e) => ({
      check: e.checkId as accountingPeriod.ReadinessCheckId,
      currency: e.currency,
      amountMinor: Number(e.amountMinor),
      justification: e.justification,
      acceptedBy: { id: e.acceptedBy, role: e.acceptedRole as PeriodRole },
      expiresAtMs: e.expiresAt.getTime(),
    }));
  }

  private async readinessReport(tx: Tx, period: AccountingPeriodRow, policy: Policy, actorId: string, nowMs: number): Promise<{ report: ReadinessReport; notApplicable: readonly accountingPeriod.ReadinessCheckId[] }> {
    const collected = await collectClinicReadinessFacts(tx, {
      tenantId: period.tenantId,
      ledgerId: period.ledgerId,
      period: { id: period.id, kind: period.kind, localStart: period.localStart, localEnd: period.localEnd, startsAt: period.startsAt, endsAt: period.endsAt, timeZone: period.timeZone, parentPeriodId: period.parentPeriodId },
    });
    const exceptions = await this.exceptionsFor(tx, period.tenantId, period.id, nowMs);
    const report = accountingPeriod.evaluateReadiness({
      periodKind: period.kind as PeriodKind,
      periodLabel: period.label,
      facts: collected.facts,
      notApplicable: collected.notApplicable,
      policy: { materialityMinorByCurrency: policy.materialityMinorByCurrency, exceptableChecks: policy.exceptableChecks, blockingWarnChecks: policy.blockingWarnChecks },
      exceptions,
      preparerId: actorId,
      nowMs,
    });
    return { report, notApplicable: collected.notApplicable };
  }

  /** Evaluate readiness from Clinic product data, store the run (append-only) and emit readiness_evaluated. */
  async evaluateReadiness(input: { tenantId: string; ledgerId: string; periodId: string; actor: { id: string; role: PeriodRole }; nowMs?: number }) {
    const nowMs = input.nowMs ?? Date.now();
    const at = new Date(nowMs);
    return this.prisma.$transaction(async (tx) => {
      await lockPeriodLedger(tx, input.ledgerId);
      const period = await tx.accountingPeriod.findFirst({ where: { id: input.periodId, tenantId: input.tenantId, ledgerId: input.ledgerId } });
      if (!period) return { ok: false as const, code: "PERIOD_NOT_FOUND" };
      const policy = await this.policyFor(tx, input.tenantId, input.ledgerId);
      const { report } = await this.readinessReport(tx, period as AccountingPeriodRow, policy, input.actor.id, nowMs);
      const run = await tx.periodCloseRun.create({
        data: {
          tenantId: input.tenantId,
          ledgerId: input.ledgerId,
          periodId: period.id,
          checksJson: report.results as unknown as Prisma.InputJsonValue,
          totalsByCurrencyJson: report.totalsByCurrency as unknown as Prisma.InputJsonValue,
          inputFingerprint: report.inputFingerprint,
          canFinalise: report.canFinalise,
          reason: report.reason,
          preparedBy: input.actor.id,
          preparedAt: at,
          createdAt: at,
        },
      });
      const totals = Object.entries(report.totalsByCurrency).map(([currency, t]) => ({ currency, netMinor: t.valueMinor }));
      const data = readinessEvaluatedData(
        { tenantId: input.tenantId, ledgerId: input.ledgerId, periodKind: period.kind as PeriodKind, periodId: period.id, actorRole: input.actor.role, actorRef: input.actor.id },
        {
          periodId: period.id,
          closeRunId: run.id,
          inputFingerprint: report.inputFingerprint,
          canFinalise: report.canFinalise,
          checks: report.results.map((r) => ({ checkId: r.check, severity: r.severity, material: r.material, count: r.count })),
          totalsByCurrency: totals,
          evaluatedAt: at,
        },
      );
      await emitPeriodEvent(tx, { tenantId: input.tenantId, type: PERIOD_EVENT_TYPES.readiness_evaluated, aggregateId: period.id, data, at });
      return { ok: true as const, closeRunId: run.id, report };
    }, { timeout: 30_000, maxWait: 30_000 });
  }

  // ---------------------------------------------------------------------------------------------------- transitions
  async transition(input: TransitionRequest): Promise<TransitionResult> {
    return this.prisma.$transaction((tx) => this.transitionInTx(tx, input), { timeout: 30_000, maxWait: 30_000 });
  }

  private async transitionInTx(tx: Tx, input: TransitionRequest): Promise<TransitionResult> {
    const nowMs = input.nowMs ?? Date.now();
    const at = new Date(nowMs);
    const actor = input.actor;
    const effectiveReason = input.reason ?? (input.event === "REQUEST_REOPEN" ? input.reopen?.reasonText : undefined);
    await lockPeriodLedger(tx, input.ledgerId);
    const periodRow = await tx.accountingPeriod.findFirst({ where: { id: input.periodId, tenantId: input.tenantId, ledgerId: input.ledgerId } });
    if (!periodRow) return { ok: false, code: "PERIOD_NOT_FOUND" };
    const period = periodRow as AccountingPeriodRow;
    const state = period.state as PeriodState;
    const fingerprint = accountingPeriod.requestFingerprint({ event: input.event, state, expectedVersion: input.expectedVersion, reason: effectiveReason });
    const baseAudit = {
      tenantId: input.tenantId,
      ledgerId: input.ledgerId,
      periodId: period.id,
      kind: period.kind,
      actorId: actor.id,
      actorRole: actor.role,
      idempotencyKey: input.idempotencyKey,
      requestFingerprint: fingerprint,
      at,
    };

    // idempotency: REPLAY returns the first result; the same key with a different request is IDEMPOTENCY_KEY_REUSED.
    const prior = await tx.periodTransition.findFirst({
      where: { tenantId: input.tenantId, ledgerId: input.ledgerId, idempotencyKey: input.idempotencyKey, decision: "ALLOWED" },
      orderBy: { seq: "asc" },
    });
    if (prior) {
      // A retry carries the same event, expectedVersion and reason as the first call; its "state" is the state the first call
      // was made against (prior.fromState), because the first call has already moved the period to prior.toState.
      const replayFingerprint = accountingPeriod.requestFingerprint({
        event: input.event,
        state: (prior.fromState ?? state) as PeriodState,
        expectedVersion: input.expectedVersion,
        reason: effectiveReason,
      });
      const verdict = accountingPeriod.checkIdempotency({ key: prior.idempotencyKey ?? "", fingerprint: prior.requestFingerprint ?? "" }, input.idempotencyKey, replayFingerprint);
      if (verdict === "REPLAY") {
        const reopenCount = await tx.periodTransition.count({ where: { tenantId: input.tenantId, periodId: period.id, decision: "ALLOWED", event: "APPROVE_REOPEN" } });
        return {
          ok: true,
          idempotentReplay: true,
          transitionId: prior.id,
          transitionRowId: prior.id,
          periodId: period.id,
          fromState: prior.fromState ?? state,
          toState: prior.toState ?? state,
          event: prior.event,
          version: prior.version,
          reopenCount,
          hash: prior.hash,
          at: prior.at.toISOString(),
        };
      }
      const refusal = await appendPeriodTransition(tx, {
        ...baseAudit,
        event: input.event,
        fromState: state,
        toState: null,
        decision: "REFUSED",
        code: "IDEMPOTENCY_KEY_REUSED",
        reason: "IDEMPOTENCY_KEY_REUSED",
        version: period.version,
      });
      return { ok: false, code: "IDEMPOTENCY_KEY_REUSED", refusalRowId: refusal.id, periodId: period.id, state };
    }

    const policy = await this.policyFor(tx, input.tenantId, input.ledgerId);
    const facts: Record<string, boolean | undefined> = {};
    let requestId: string | null = null;
    let readinessRunId: string | null = null;
    let priorLockedState: LockedState | undefined;
    let prepareReopenRow: (() => Promise<string>) | null = null;
    let reopenRequestedEventData: { reopenRequestId: string; reasonCode: string; scopeKind: "ENTRY_REFS" | "ADJUSTMENT_TYPES" | "ACCOUNTS" | "WHOLE_PERIOD"; windowStart: Date; windowEnd: Date } | null = null;
    let approvalRecorded: { requestId: string; approvals: string[]; outcome: "APPROVED" | "APPROVAL_RECORDED"; mfaVerifiedAtMs: number | null } | null = null;
    let closeRunRow: Awaited<ReturnType<typeof tx.periodCloseRun.findFirst>> = null;
    let decisionOutcomeForFacts: Awaited<ReturnType<typeof accountingPeriod.decideReopenApproval>> | null = null;
    let pendingReopenRow: Awaited<ReturnType<typeof tx.periodReopenRequest.findFirst>> = null;

    // Financial scope capability (SYSTEM handled explicitly by the engine).
    facts.hasFinanceScope = actor.role === "SYSTEM" || accountingPeriod.hasCapability(actor.role, "PREPARE") || accountingPeriod.hasCapability(actor.role, "APPROVE");
    facts.schedulerAllowedByPolicy = policy.autoSoftClose === true;

    if (input.event === "REVERT_SOFT_CLOSE") {
      const lockedSuccessors = await tx.accountingPeriod.count({
        where: { tenantId: input.tenantId, ledgerId: input.ledgerId, kind: period.kind, branchKey: period.branchKey, localStart: { gt: period.localStart }, state: { in: ["HARD_CLOSED", "RECLOSED"] } },
      });
      facts.dependentSuccessorLocked = lockedSuccessors > 0;
    }

    if (period.kind !== "DAILY_OPERATIONAL") {
      const childKind = period.kind === "MONTH" ? "DAILY_OPERATIONAL" : period.kind === "QUARTER" ? "MONTH" : "QUARTER";
      const openChildren = await tx.accountingPeriod.count({
        where: { tenantId: input.tenantId, ledgerId: input.ledgerId, kind: childKind, branchKey: period.branchKey, localStart: { gte: period.localStart, lt: period.localEnd }, state: "OPEN" },
      });
      facts.childPeriodsClosedOrExcepted = openChildren === 0;
    }

    if (input.event === "APPROVE_CLOSE") {
      const prior = await tx.accountingPeriod.findFirst({
        where: { tenantId: input.tenantId, ledgerId: input.ledgerId, kind: period.kind, branchKey: period.branchKey, localStart: { lt: period.localStart } },
        orderBy: { localStart: "desc" },
        select: { state: true },
      });
      facts.priorPeriodLockedOrOrderingException = !prior || prior.state === "HARD_CLOSED" || prior.state === "RECLOSED";
      closeRunRow = await tx.periodCloseRun.findFirst({ where: { tenantId: input.tenantId, periodId: period.id }, orderBy: [{ preparedAt: "desc" }, { createdAt: "desc" }] });
      facts.readinessStored = !!closeRunRow;
      facts.readinessCanFinalise = closeRunRow?.canFinalise === true;
      if (closeRunRow) {
        const current = await this.readinessReport(tx, period, policy, closeRunRow.preparedBy, nowMs);
        facts.readinessFresh = current.report.inputFingerprint === closeRunRow.inputFingerprint;
        readinessRunId = closeRunRow.id;
      } else {
        facts.readinessFresh = false;
      }
    } else if (input.event === "SUBMIT_FOR_REVIEW") {
      if (state === "SOFT_CLOSED") {
        closeRunRow = await tx.periodCloseRun.findFirst({ where: { tenantId: input.tenantId, periodId: period.id }, orderBy: [{ preparedAt: "desc" }, { createdAt: "desc" }] });
        facts.readinessStored = !!closeRunRow;
        if (closeRunRow) readinessRunId = closeRunRow.id;
      } else if (state === "REOPENED") {
        const approved = await tx.periodReopenRequest.findFirst({ where: { tenantId: input.tenantId, ledgerId: input.ledgerId, periodId: period.id, status: "APPROVED" }, orderBy: { createdAt: "desc" } });
        facts.amendmentsReconciled = !!approved?.reconcileRunId;
        requestId = approved?.id ?? null;
      }
    }

    if (input.event === "REQUEST_REOPEN") {
      if (!input.reopen) {
        const refusal = await appendPeriodTransition(tx, { ...baseAudit, event: input.event, fromState: state, toState: null, decision: "REFUSED", code: "REQUEST_CONTEXT_MISSING", reason: "REQUEST_CONTEXT_MISSING", version: period.version });
        return { ok: false, code: "REQUEST_CONTEXT_MISSING", refusalRowId: refusal.id, periodId: period.id, state };
      }
      const draft: accountingPeriod.ReopenRequestDraft = {
        tenantId: input.tenantId,
        ledgerId: input.ledgerId,
        periodId: period.id,
        periodKind: period.kind as PeriodKind,
        periodState: state,
        requester: actor,
        reasonCode: input.reopen.reasonCode,
        reasonText: input.reopen.reasonText,
        scope: input.reopen.scope,
        windowStartMs: input.reopen.windowStartMs,
        windowEndMs: input.reopen.windowEndMs,
        ...(input.reopen.expectedEffectMinorByCurrency ? { expectedEffectMinorByCurrency: input.reopen.expectedEffectMinorByCurrency } : {}),
        ...(input.reopen.evidenceRef ? { evidenceRef: input.reopen.evidenceRef } : {}),
      };
      const requestDecision = accountingPeriod.decideReopenRequest(draft, policy.reopen, nowMs);
      if (!requestDecision.ok) {
        const refusal = await appendPeriodTransition(tx, { ...baseAudit, event: input.event, fromState: state, toState: null, decision: "REFUSED", code: requestDecision.code, reason: requestDecision.code, version: period.version });
        return { ok: false, code: requestDecision.code, refusalRowId: refusal.id, periodId: period.id, state };
      }
      prepareReopenRow = async () => {
        const r = await tx.periodReopenRequest.create({
          data: {
            tenantId: input.tenantId,
            ledgerId: input.ledgerId,
            periodId: period.id,
            requestedBy: actor.id,
            requestedRole: actor.role,
            reasonCode: input.reopen!.reasonCode,
            reasonText: input.reopen!.reasonText,
            scopeJson: input.reopen!.scope as unknown as Prisma.InputJsonValue,
            windowStart: new Date(input.reopen!.windowStartMs),
            windowEnd: new Date(input.reopen!.windowEndMs),
            expectedEffectJson: (input.reopen!.expectedEffectMinorByCurrency ?? undefined) as Prisma.InputJsonValue | undefined,
            evidenceRef: input.reopen!.evidenceRef ?? null,
            status: "PENDING",
            approvalsJson: [] as Prisma.InputJsonValue,
            createdAt: at,
            updatedAt: at,
          },
        });
        reopenRequestedEventData = {
          reopenRequestId: r.id,
          reasonCode: r.reasonCode,
          scopeKind: input.reopen!.scope.kind,
          windowStart: r.windowStart,
          windowEnd: r.windowEnd,
        };
        return r.id;
      };
    }

    // Prior locked state and reopen decisions for the reopen transitions.
    const latestLocked = await tx.periodTransition.findFirst({
      where: { tenantId: input.tenantId, ledgerId: input.ledgerId, periodId: period.id, decision: "ALLOWED", toState: { in: ["HARD_CLOSED", "RECLOSED"] } },
      orderBy: { seq: "desc" },
      select: { toState: true },
    });
    if (latestLocked?.toState === "HARD_CLOSED" || latestLocked?.toState === "RECLOSED") priorLockedState = latestLocked.toState;

    if (input.event === "APPROVE_REOPEN" || input.event === "REJECT_REOPEN" || input.event === "WITHDRAW_REOPEN" || input.event === "EXPIRE_REQUEST" || input.event === "EXPIRE_WINDOW") {
      pendingReopenRow = await tx.periodReopenRequest.findFirst({
        where: { tenantId: input.tenantId, ledgerId: input.ledgerId, periodId: period.id, ...(input.event === "EXPIRE_WINDOW" ? { status: "APPROVED" } : { status: "PENDING" }) },
        orderBy: { createdAt: "desc" },
      });
      requestId = pendingReopenRow?.id ?? null;
    }

    let requesterId: string | undefined;
    let preparerId: string | undefined;

    if (input.event === "APPROVE_REOPEN") {
      if (pendingReopenRow) {
        requesterId = pendingReopenRow.requestedBy;
        const approvals = asStringArray(pendingReopenRow.approvalsJson);
        const record: accountingPeriod.ReopenRequestRecord = {
          tenantId: pendingReopenRow.tenantId,
          ledgerId: pendingReopenRow.ledgerId,
          periodId: pendingReopenRow.periodId,
          periodKind: period.kind as PeriodKind,
          requesterId: pendingReopenRow.requestedBy,
          status: pendingReopenRow.status as accountingPeriod.ReopenRequestRecord["status"],
          scope: pendingReopenRow.scopeJson as unknown as ReopenScope,
          windowStartMs: pendingReopenRow.windowStart.getTime(),
          windowEndMs: pendingReopenRow.windowEnd.getTime(),
          approvals,
        };
        const approval = accountingPeriod.decideReopenApproval(
          record,
          { id: actor.id, role: actor.role, tenantId: input.tenantId, mfaVerifiedAtMs: input.mfaVerifiedAtMs ?? null },
          policy.reopen,
          nowMs,
        );
        decisionOutcomeForFacts = approval;
        const hours = (record.windowEndMs - record.windowStartMs) / 3_600_000;
        facts.reopenWindowWithinPolicy = policy.reopen.maxWindowHours !== null && policy.reopen.maxWindowHours > 0 && hours <= policy.reopen.maxWindowHours;
        facts.reopenMfaFresh = approval.ok ? true : approval.code !== "MFA_STEP_UP_REQUIRED" && approval.code !== "POLICY_NOT_CONFIGURED";
        facts.reopenApprovalComplete = approval.ok && approval.outcome === "APPROVED";
        if (approval.ok) {
          approvalRecorded = { requestId: pendingReopenRow.id, approvals: approval.approvals, outcome: approval.outcome, mfaVerifiedAtMs: input.mfaVerifiedAtMs ?? null };
        }
      } else {
        facts.reopenWindowWithinPolicy = false;
        facts.reopenMfaFresh = false;
        facts.reopenApprovalComplete = false;
      }
    }
    if (input.event === "EXPIRE_WINDOW" && pendingReopenRow) {
      facts.windowEnded = pendingReopenRow.windowEnd.getTime() <= nowMs;
    }
    if (input.event === "EXPIRE_REQUEST" && pendingReopenRow) {
      facts.requestExpired = pendingReopenRow.windowEnd.getTime() <= nowMs;
    }
    if (input.event === "APPROVE_CLOSE" && closeRunRow) {
      preparerId = closeRunRow.preparedBy;
    }

    const decision = accountingPeriod.authoriseTransition({
      kind: period.kind as PeriodKind,
      state,
      version: period.version,
      reopenCount: period.reopenCount,
      ...(priorLockedState ? { priorLockedState } : {}),
      event: input.event,
      expectedVersion: input.expectedVersion,
      idempotencyKey: input.idempotencyKey,
      actor,
      ...(effectiveReason ? { reason: effectiveReason } : {}),
      ...(preparerId ? { preparerId } : {}),
      ...(requesterId ? { requesterId } : {}),
      facts: facts as unknown as accountingPeriod.TransitionFacts,
    });

    if (!decision.ok) {
      // Persist a recorded first approval for a two-approver reopen even though the transition waits for the second approver.
      if (approvalRecorded && approvalRecorded.outcome === "APPROVAL_RECORDED") {
        await tx.periodReopenRequest.update({
          where: { id: approvalRecorded.requestId },
          data: { approvalsJson: approvalRecorded.approvals as Prisma.InputJsonValue, stepUpEvidence: { mfaVerifiedAtMs: approvalRecorded.mfaVerifiedAtMs } as Prisma.InputJsonValue },
        });
      }
      const refusal = await appendPeriodTransition(tx, {
        ...baseAudit,
        event: input.event,
        fromState: state,
        toState: null,
        decision: "REFUSED",
        code: decision.code,
        reason: decision.code,
        version: period.version,
        ...(readinessRunId ? { readinessRunId } : {}),
        ...(requestId ? { requestId } : {}),
      });
      return { ok: false, code: decision.code, refusalRowId: refusal.id, periodId: period.id, state };
    }

    // T6: create the reopen request row after the decision was accepted, so a refused transition leaves no orphan request.
    if (prepareReopenRow) requestId = await prepareReopenRow();

    if (approvalRecorded) {
      const approved = approvalRecorded.outcome === "APPROVED";
      await tx.periodReopenRequest.update({
        where: { id: approvalRecorded.requestId },
        data: {
          approvalsJson: approvalRecorded.approvals as Prisma.InputJsonValue,
          stepUpEvidence: { mfaVerifiedAtMs: approvalRecorded.mfaVerifiedAtMs } as Prisma.InputJsonValue,
          ...(approved ? { status: "APPROVED", approvedBy: actor.id, approvedAt: at } : {}),
        },
      });
    }
    if (pendingReopenRow && input.event === "REJECT_REOPEN") await tx.periodReopenRequest.update({ where: { id: pendingReopenRow.id }, data: { status: "REJECTED" } });
    if (pendingReopenRow && input.event === "WITHDRAW_REOPEN") await tx.periodReopenRequest.update({ where: { id: pendingReopenRow.id }, data: { status: "WITHDRAWN" } });
    if (pendingReopenRow && input.event === "EXPIRE_REQUEST") await tx.periodReopenRequest.update({ where: { id: pendingReopenRow.id }, data: { status: "EXPIRED" } });
    if (pendingReopenRow && input.event === "EXPIRE_WINDOW") await tx.periodReopenRequest.update({ where: { id: pendingReopenRow.id }, data: { reclosedAt: null } });

    await tx.accountingPeriod.update({
      where: { id: period.id },
      data: { state: decision.to, version: decision.version, reopenCount: decision.reopenCount, lockedAt: decision.locked ? at : null },
    });

    // Freeze the closed figures at the lock transition (append-only); the daily path writes its own fingerprint via recordDailyClose.
    let frozenFingerprint: string | null = null;
    let closeRunIdForEvent: string | null = closeRunRow?.id ?? null;
    let totalsForEvent: Array<{ currency: string; netMinor: number }> = [];
    let exceptionCount = 0;
    if (input.event === "APPROVE_CLOSE" && closeRunRow) {
      const totalsJson = closeRunRow.totalsByCurrencyJson as Record<string, { count: number; valueMinor: number }>;
      totalsForEvent = Object.entries(totalsJson).map(([currency, t]) => ({ currency, netMinor: t.valueMinor }));
      frozenFingerprint = figuresFingerprint({ totalsByCurrency: closeRunRow.totalsByCurrencyJson, checks: closeRunRow.checksJson });
      exceptionCount = await tx.periodException.count({ where: { tenantId: input.tenantId, closeRunId: closeRunRow.id } });
      await tx.periodClosedFigures.create({
        data: {
          tenantId: input.tenantId,
          ledgerId: input.ledgerId,
          periodId: period.id,
          closeVersion: decision.version,
          fingerprint: frozenFingerprint,
          figuresJson: { totalsByCurrency: closeRunRow.totalsByCurrencyJson, checks: closeRunRow.checksJson, closeRunId: closeRunRow.id } as Prisma.InputJsonValue,
          createdAt: at,
        },
      });
    }

    const audit = await appendPeriodTransition(tx, {
      ...baseAudit,
      event: input.event,
      fromState: state,
      toState: decision.to,
      decision: "ALLOWED",
      code: null,
      reason: decision.reason,
      version: decision.version,
      ...(readinessRunId ? { readinessRunId } : {}),
      ...(requestId ? { requestId } : {}),
      at,
    });

    // Outbox events (contract names/shapes from kiorly-contracts 2.24.0).
    const eventBase = {
      tenantId: input.tenantId,
      ledgerId: input.ledgerId,
      periodKind: period.kind as PeriodKind,
      periodId: period.id,
      actorRole: actor.role,
      actorRef: actor.id,
    };
    const emit = async (type: PeriodEventType, data: Record<string, unknown>) =>
      emitPeriodEvent(tx, { tenantId: input.tenantId, type, aggregateId: period.id, data, at });

    await emit(
      PERIOD_EVENT_TYPES.state_changed,
      stateChangedData(eventBase, {
        periodId: period.id,
        fromState: state,
        toState: decision.to,
        transitionEvent: decision.event,
        version: decision.version,
        reopenCount: decision.reopenCount,
        ...(frozenFingerprint ? { fingerprint: frozenFingerprint } : {}),
        ...(effectiveReason ? { reasonCode: effectiveReason } : {}),
        changedAt: at,
      }),
    );

    if (input.event === "SUBMIT_FOR_REVIEW" && state === "SOFT_CLOSED" && closeRunRow) {
      const checks = Array.isArray(closeRunRow.checksJson) ? (closeRunRow.checksJson as Array<{ blocks?: boolean; excepted?: boolean }>) : [];
      const blockerCount = checks.filter((c) => c.blocks && !c.excepted).length;
      const exc = checks.filter((c) => c.blocks && c.excepted).length;
      await emit(
        PERIOD_EVENT_TYPES.close_requested,
        closeRequestedData(eventBase, {
          periodId: period.id,
          closeRunId: closeRunRow.id,
          readinessFingerprint: closeRunRow.inputFingerprint,
          canFinalise: closeRunRow.canFinalise,
          blockerCount,
          exceptionCount: exc,
          requestedAt: at,
        }),
      );
    }
    if (input.event === "APPROVE_CLOSE" && closeRunRow && frozenFingerprint) {
      await emit(
        PERIOD_EVENT_TYPES.close_approved,
        closeApprovedData(eventBase, {
          periodId: period.id,
          closeRunId: closeRunRow.id,
          resultingState: decision.to === "RECLOSED" ? "RECLOSED" : "HARD_CLOSED",
          fingerprint: frozenFingerprint,
          totalsByCurrency: totalsForEvent,
          exceptionCount,
          reopenCount: decision.reopenCount,
          approvedAt: at,
        }),
      );
    }
    const reopenEvent = reopenRequestedEventData as {
      reopenRequestId: string;
      reasonCode: string;
      scopeKind: "ENTRY_REFS" | "ADJUSTMENT_TYPES" | "ACCOUNTS" | "WHOLE_PERIOD";
      windowStart: Date;
      windowEnd: Date;
    } | null;
    if (input.event === "REQUEST_REOPEN" && reopenEvent) {
      await emit(
        PERIOD_EVENT_TYPES.reopen_requested,
        reopenRequestedData(eventBase, {
          periodId: period.id,
          reopenRequestId: reopenEvent.reopenRequestId,
          reasonCode: reopenEvent.reasonCode,
          scopeKind: reopenEvent.scopeKind,
          windowStart: reopenEvent.windowStart,
          windowEnd: reopenEvent.windowEnd,
          requestedAt: at,
        }),
      );
    }
    if (input.event === "APPROVE_REOPEN" && approvalRecorded && approvalRecorded.outcome === "APPROVED" && pendingReopenRow) {
      await emit(
        PERIOD_EVENT_TYPES.reopen_approved,
        reopenApprovedData(eventBase, {
          periodId: period.id,
          reopenRequestId: approvalRecorded.requestId,
          approvalCount: approvalRecorded.approvals.length,
          windowStart: pendingReopenRow.windowStart,
          windowEnd: pendingReopenRow.windowEnd,
          approvedAt: at,
        }),
      );
    }

    return {
      ok: true,
      idempotentReplay: false,
      transitionId: audit.id,
      transitionRowId: audit.id,
      periodId: period.id,
      fromState: state,
      toState: decision.to,
      event: decision.event,
      version: decision.version,
      reopenCount: decision.reopenCount,
      hash: audit.hash,
      at: at.toISOString(),
    };
  }

  // ---------------------------------------------------------------------------------------------------- daily close dual-write
  /**
   * Dual-write from OpsDailyClose.close/reopen. OpsDailyClose stays authoritative for the day; this only mirrors the day into
   * a DAILY_OPERATIONAL AccountingPeriod (OPEN -> SOFT_CLOSED) and appends the frozen closed figures with its fingerprint.
   * Engine flag OFF => no period row, no transition, no event (today's behaviour). Never changes the OpsDailyClose response.
   */
  async recordDailyClose(
    tx: Tx,
    p: { tenantId: string; ledgerId: string; day: string; timezone: string; actor: { id: string; role: PeriodRole }; fingerprint: string; figures?: unknown; closeVersion: number; at: Date },
  ): Promise<{ periodId: string; state: string; transitioned: boolean; warning?: string } | null> {
    if (!(await isAccountingEngineEnabled(tx, p.tenantId))) return null;
    await lockPeriodLedger(tx, p.ledgerId);
    const period = await this.ensureDailyPeriod(tx, { tenantId: p.tenantId, ledgerId: p.ledgerId, day: p.day, timezone: p.timezone });
    const existingFigures = await tx.periodClosedFigures.findFirst({ where: { tenantId: p.tenantId, ledgerId: p.ledgerId, periodId: period.id }, orderBy: { closeVersion: "desc" } });
    if (period.state === "SOFT_CLOSED" && existingFigures?.fingerprint === p.fingerprint) {
      return { periodId: period.id, state: period.state, transitioned: false };
    }
    if (period.state !== "OPEN" && period.state !== "SOFT_CLOSED") {
      return { periodId: period.id, state: period.state, transitioned: false, warning: "PERIOD_NOT_OPEN" };
    }
    let current = period;
    let version = period.version;
    let reopenCount = period.reopenCount;
    let transitioned = false;
    const nowMs = p.at.getTime();

    if (current.state === "SOFT_CLOSED") {
      // Corrected figures after the existing reopen route: T2 REVERT_SOFT_CLOSE then T1 SOFT_CLOSE, both under the same lock.
      const revert = accountingPeriod.authoriseTransition({
        kind: "DAILY_OPERATIONAL", state: "SOFT_CLOSED", version, reopenCount,
        event: "REVERT_SOFT_CLOSE", expectedVersion: version,
        idempotencyKey: `daily-close:${p.day}:revert:v${p.closeVersion}:${nowMs}`,
        actor: p.actor, reason: "daily close re-closed with corrected figures",
        facts: { hasFinanceScope: p.actor.role === "SYSTEM" || accountingPeriod.hasCapability(p.actor.role, "PREPARE") || accountingPeriod.hasCapability(p.actor.role, "APPROVE"), dependentSuccessorLocked: false },
      });
      if (!revert.ok) {
        await appendPeriodTransition(tx, {
          tenantId: p.tenantId, ledgerId: p.ledgerId, periodId: current.id, kind: current.kind, event: "REVERT_SOFT_CLOSE",
          fromState: "SOFT_CLOSED", toState: null, decision: "REFUSED", code: revert.code, actorId: p.actor.id, actorRole: p.actor.role,
          reason: revert.code, idempotencyKey: `daily-close:${p.day}:revert:v${p.closeVersion}:${nowMs}`, requestFingerprint: null, version, at: p.at,
        });
        return { periodId: current.id, state: current.state, transitioned: false, warning: revert.code };
      }
      await appendPeriodTransition(tx, {
        tenantId: p.tenantId, ledgerId: p.ledgerId, periodId: current.id, kind: current.kind, event: "REVERT_SOFT_CLOSE",
        fromState: "SOFT_CLOSED", toState: revert.to, decision: "ALLOWED", code: null, actorId: p.actor.id, actorRole: p.actor.role,
        reason: revert.reason, idempotencyKey: `daily-close:${p.day}:revert:v${p.closeVersion}:${nowMs}`, requestFingerprint: null, version: revert.version, at: p.at,
      });
      await tx.accountingPeriod.updateMany({ where: { id: current.id, tenantId: p.tenantId, ledgerId: p.ledgerId }, data: { state: revert.to, version: revert.version } });
      current = { ...current, state: revert.to, version: revert.version };
      version = revert.version;
      const base = { tenantId: p.tenantId, ledgerId: p.ledgerId, periodKind: "DAILY_OPERATIONAL" as PeriodKind, periodId: current.id, actorRole: p.actor.role, actorRef: p.actor.id };
      await emitPeriodEvent(tx, { tenantId: p.tenantId, type: PERIOD_EVENT_TYPES.state_changed, aggregateId: current.id, data: stateChangedData(base, { periodId: current.id, fromState: "SOFT_CLOSED", toState: revert.to, transitionEvent: "REVERT_SOFT_CLOSE", version: revert.version, reopenCount, reasonCode: revert.reason, changedAt: p.at }), at: p.at });
    }

    const closeDecision = accountingPeriod.authoriseTransition({
      kind: "DAILY_OPERATIONAL", state: current.state as PeriodState, version, reopenCount,
      event: "SOFT_CLOSE", expectedVersion: version,
      idempotencyKey: `daily-close:${p.day}:close:v${p.closeVersion}`,
      actor: p.actor,
      facts: { hasFinanceScope: p.actor.role === "SYSTEM" || accountingPeriod.hasCapability(p.actor.role, "PREPARE") || accountingPeriod.hasCapability(p.actor.role, "APPROVE"), schedulerAllowedByPolicy: false },
    });
    if (!closeDecision.ok) {
      await appendPeriodTransition(tx, {
        tenantId: p.tenantId, ledgerId: p.ledgerId, periodId: current.id, kind: current.kind, event: "SOFT_CLOSE",
        fromState: current.state, toState: null, decision: "REFUSED", code: closeDecision.code, actorId: p.actor.id, actorRole: p.actor.role,
        reason: closeDecision.code, idempotencyKey: `daily-close:${p.day}:close:v${p.closeVersion}`, requestFingerprint: null, version, at: p.at,
      });
      return { periodId: current.id, state: current.state, transitioned: false, warning: closeDecision.code };
    }
    await tx.accountingPeriod.updateMany({ where: { id: current.id, tenantId: p.tenantId, ledgerId: p.ledgerId }, data: { state: closeDecision.to, version: closeDecision.version, reopenCount: closeDecision.reopenCount, lockedAt: null } });
    await tx.periodClosedFigures.create({
      data: { tenantId: p.tenantId, ledgerId: p.ledgerId, periodId: current.id, closeVersion: p.closeVersion, fingerprint: p.fingerprint, figuresJson: (p.figures ?? {}) as Prisma.InputJsonValue, createdAt: p.at },
    });
    const audit = await appendPeriodTransition(tx, {
      tenantId: p.tenantId, ledgerId: p.ledgerId, periodId: current.id, kind: current.kind, event: "SOFT_CLOSE",
      fromState: current.state, toState: closeDecision.to, decision: "ALLOWED", code: null, actorId: p.actor.id, actorRole: p.actor.role,
      reason: null, idempotencyKey: `daily-close:${p.day}:close:v${p.closeVersion}`, requestFingerprint: null, version: closeDecision.version, at: p.at,
    });
    transitioned = true;
    const base = { tenantId: p.tenantId, ledgerId: p.ledgerId, periodKind: "DAILY_OPERATIONAL" as PeriodKind, periodId: current.id, actorRole: p.actor.role, actorRef: p.actor.id };
    await emitPeriodEvent(tx, {
      tenantId: p.tenantId,
      type: PERIOD_EVENT_TYPES.state_changed,
      aggregateId: current.id,
      data: stateChangedData(base, { periodId: current.id, fromState: current.state, toState: closeDecision.to, transitionEvent: "SOFT_CLOSE", version: closeDecision.version, reopenCount: closeDecision.reopenCount, fingerprint: p.fingerprint, changedAt: p.at }),
      at: p.at,
    });
    void audit;
    return { periodId: current.id, state: closeDecision.to, transitioned };
  }

  // ---------------------------------------------------------------------------------------------------- adjustment links/events
  /**
   * Additive hook used by OpsDepthPeriodAdjustmentService when the engine flag is ON: ties the posted adjustment to the
   * original's closed period and the open posting period, and emits accounting.adjustment.posted.v1. Never edits the
   * closed period, its fingerprint or the adjustment row.
   */
  async recordAdjustment(
    tx: Tx,
    p: {
      tenantId: string; ledgerId: string; adjustmentId: string; adjustmentKind: string;
      originalRefType: string; originalRefId: string; originalDay: string; postedDay: string;
      currency: string; signedMinor: number; postedAt: Date; actor: { id: string; role: PeriodRole }; timezone: string;
    },
  ): Promise<{ linkId: string; originalPeriodId: string | null; postedPeriodId: string } | null> {
    if (!(await isAccountingEngineEnabled(tx, p.tenantId))) return null;
    await lockPeriodLedger(tx, p.ledgerId);
    const orig = await tx.accountingPeriod.findFirst({ where: { tenantId: p.tenantId, ledgerId: p.ledgerId, kind: "DAILY_OPERATIONAL", branchKey: "", localStart: p.originalDay } });
    const posted = await this.ensureDailyPeriod(tx, { tenantId: p.tenantId, ledgerId: p.ledgerId, day: p.postedDay, timezone: p.timezone });
    const link = await tx.periodAdjustmentLink.upsert({
      where: { tenantId_adjustmentId: { tenantId: p.tenantId, adjustmentId: p.adjustmentId } },
      create: {
        tenantId: p.tenantId,
        ledgerId: p.ledgerId,
        adjustmentId: p.adjustmentId,
        originalRefType: p.originalRefType,
        originalRefId: p.originalRefId,
        originalPeriodId: orig?.id ?? null,
        postedPeriodId: posted.id,
        createdAt: p.postedAt,
      },
      update: {},
    });
    const data = adjustmentPostedData(
      {
        tenantId: p.tenantId,
        ledgerId: p.ledgerId,
        periodKind: "DAILY_OPERATIONAL",
        periodId: posted.id,
        actorRole: p.actor.role,
        actorRef: p.actor.id,
      },
      {
        periodId: posted.id,
        adjustmentId: p.adjustmentId,
        adjustmentKind: p.adjustmentKind,
        originalPeriodId: orig?.id ?? "UNKNOWN",
        postedPeriodId: posted.id,
        currency: p.currency,
        signedMinor: p.signedMinor,
        postedAt: p.postedAt,
      },
    );
    await emitPeriodEvent(tx, { tenantId: p.tenantId, type: PERIOD_EVENT_TYPES.adjustment_posted, aggregateId: posted.id, data, at: p.postedAt });
    return { linkId: link.id, originalPeriodId: orig?.id ?? null, postedPeriodId: posted.id };
  }

  // ---------------------------------------------------------------------------------------------------- audit verification / timeline
  async verifyTransitionChain(tenantId: string, ledgerId: string): Promise<ChainVerifyResult> {
    const rows = await this.prisma.periodTransition.findMany({ where: { tenantId, ledgerId }, orderBy: { seq: "asc" } });
    return verifyTransitionChain(rows.map((r) => this.toAuditRow(r)));
  }

  toAuditRow(r: Prisma.PeriodTransitionGetPayload<object>): PeriodTransitionRow {
    return {
      id: r.id,
      tenantId: r.tenantId,
      ledgerId: r.ledgerId,
      periodId: r.periodId,
      kind: r.kind,
      event: r.event,
      fromState: r.fromState,
      toState: r.toState,
      decision: r.decision as "ALLOWED" | "REFUSED" | "WOULD_REFUSE",
      code: r.code,
      actorId: r.actorId,
      actorRole: r.actorRole,
      reason: r.reason,
      idempotencyKey: r.idempotencyKey,
      requestFingerprint: r.requestFingerprint,
      version: r.version,
      seq: r.seq,
      readinessRunId: r.readinessRunId,
      approvalId: r.approvalId,
      requestId: r.requestId,
      writeSite: r.writeSite,
      mode: r.mode,
      hashPrev: r.hashPrev,
      hash: r.hash,
      at: r.at,
    };
  }

  async transitionsFor(tenantId: string, ledgerId: string, periodId?: string) {
    return this.prisma.periodTransition.findMany({
      where: { tenantId, ledgerId, ...(periodId ? { periodId } : {}) },
      orderBy: { seq: "asc" },
      take: 2000,
    });
  }
}
