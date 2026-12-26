/**
 * D-FIN-PERIOD-CLOSE-1 U2: ONE closed-period guard choke point for Kiorly Clinic.
 *
 * Every posted-money write path calls `assertPostingAllowed` inside its transaction before the write. The decision is
 * the engine's `decidePost` over the stored period (resolved on stored UTC instants, never a recomputed rule) and the
 * actor mapped by accounting-period-rbac. The guard itself owns no rules.
 *
 * Rollout (binding): effective mode ONLY from resolveAccountingGuardMode (contracts 2.24.0):
 *   OFF     -> no period read, no lock, no audit row, no refusal; today's behaviour byte for byte (A-21)
 *   SHADOW  -> never refuses a write; records a WOULD_REFUSE PeriodTransition row + guard event when the engine would refuse
 *   ENFORCE -> refuses with a typed 409, records a REFUSED PeriodTransition row, changes no row
 * ENFORCE requires the engine flag, the enforce flag AND an explicit tenant guardMode ENFORCE.
 */
import { ConflictException } from "@nestjs/common";
import type { Prisma, UserRole } from "@prisma/client";
import { accountingPeriod } from "@kiorly/engines";
import { mapClinicRoleToPeriodRole, periodActorForPrincipal, systemPeriodActor, type PeriodRole } from "./accounting-period-rbac";
import { resolveGuardModeFor } from "./accounting-period-flags";
import { GUARD_EVENT_REFUSAL_CODES, PERIOD_EVENT_TYPES, emitPeriodEvent, guardDecisionAuditedData, type GuardRefusalCode } from "./accounting-period-events";
import { appendPeriodTransition, lockPeriodLedger } from "./accounting-period-transition-store";
import { createPrismaClient } from "../../../prisma/create-prisma-client";

export type PostIntent = accountingPeriod.PostIntent;
export type PostDecision = accountingPeriod.PostDecision;
export type ReopenScope = accountingPeriod.ReopenScope;

export type PeriodGuardDb = Pick<
  Prisma.TransactionClient,
  "featureFlag" | "tenantFeatureFlag" | "accountingPolicy" | "clinic" | "accountingPeriod" | "periodReopenRequest" | "periodTransition" | "outboxEvent" | "user" | "$executeRaw"
>;

export type PeriodWriteIntent = PostIntent;

export type GuardInput = {
  tenantId: string;
  /** Clinic's legal-entity ledger id: the clinic id (periodLockKey extended to period:<ledgerId>). */
  ledgerId: string;
  /** The instant the entry is dated (postedAt/createdAt/incurredAt) or its local date YYYY-MM-DD. */
  occurredAt: Date | string;
  intent: PostIntent;
  /** Reviewed write-site id from the U3 inventory, e.g. revenue.amend, revenue.post, payment.create, expense.update, admin.revenue.delete. */
  writeSite: string;
  actorUserId?: string | null;
  actorRole?: UserRole | string | null;
  /** Explicit engine actor (tests / system jobs); when absent actorUserId is looked up, else SYSTEM:<systemJob>. */
  actor?: { id: string; role: PeriodRole };
  systemJob?: string;
  amountMinor?: number;
  entryRef?: string;
  adjustmentType?: string;
  account?: string;
  nowMs?: number;
  /** When true the caller already holds period:<ledgerId>; avoids a second lock round-trip (advisory locks are reentrant anyway). */
  locked?: boolean;
};

export type GuardOutcome = {
  allow: true;
  mode: "OFF" | "SHADOW" | "ENFORCE";
  engineMode?: string;
  wouldRefuse?: string;
  shadow?: boolean;
  auditId?: string;
} | {
  allow: false;
  mode: "ENFORCE";
  code: string;
  auditId?: string;
};

/** Typed refusal: HTTP 409 with the engine code and the reviewed write-site id. */
export class PeriodPostingRefusedException extends ConflictException {
  constructor(
    readonly code: string,
    readonly writeSite: string,
    readonly periodId: string | null,
  ) {
    super({ code, message: `This entry is dated in a period that does not allow this ${writeSite} write (${code})`, writeSite, ...(periodId ? { periodId } : {}) });
  }
}

async function resolveGuardActor(db: PeriodGuardDb, tenantId: string, input: GuardInput): Promise<{ id: string; role: PeriodRole; known: boolean }> {
  if (input.actor) return { id: input.actor.id, role: input.actor.role, known: input.actor.id.trim().length > 0 };
  if (input.actorUserId) {
    if (input.actorRole !== undefined && input.actorRole !== null) {
      const role = mapClinicRoleToPeriodRole(input.actorRole);
      return { id: input.actorUserId, role: role ?? "SUPPORT", known: role !== null };
    }
    const user = await db.user.findFirst({
      where: { id: input.actorUserId, tenantId },
      select: { id: true, role: true, additionalRoles: true, isTenantOwner: true },
    });
    if (!user) return { id: input.actorUserId, role: "SUPPORT", known: false };
    return periodActorForPrincipal({ userId: user.id, role: user.role, additionalRoles: user.additionalRoles, isTenantOwner: user.isTenantOwner });
  }
  return systemPeriodActor(input.systemJob ?? "period-write");
}

function reopenScopeOf(raw: unknown): ReopenScope | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as { kind?: unknown; entryRefs?: unknown; adjustmentTypes?: unknown; accounts?: unknown };
  if (s.kind === "WHOLE_PERIOD") return { kind: "WHOLE_PERIOD" };
  if (s.kind === "ENTRY_REFS" && Array.isArray(s.entryRefs) && s.entryRefs.every((x) => typeof x === "string")) return { kind: "ENTRY_REFS", entryRefs: s.entryRefs as string[] };
  if (s.kind === "ADJUSTMENT_TYPES" && Array.isArray(s.adjustmentTypes) && s.adjustmentTypes.every((x) => typeof x === "string")) return { kind: "ADJUSTMENT_TYPES", adjustmentTypes: s.adjustmentTypes as string[] };
  if (s.kind === "ACCOUNTS" && Array.isArray(s.accounts) && s.accounts.every((x) => typeof x === "string")) return { kind: "ACCOUNTS", accounts: s.accounts as string[] };
  return null;
}

/**
 * Decide and (in shadow/enforce) record one write decision. Does not write posted money. For ENFORCE refusals callers must not
 * catch-and-continue; `assertPostingAllowed` is the listed call used by every write site.
 */
export async function evaluatePostingGuard(tx: PeriodGuardDb, input: GuardInput): Promise<GuardOutcome> {
  // Unit tests and non-Prisma callers may pass a partial/in-memory client with no period tables: fail toward today's behaviour (OFF)
  // rather than throwing inside a write path. Real Prisma clients always carry these delegates after the additive migration.
  const probes = tx as unknown as {
    $executeRaw?: unknown;
    featureFlag?: { findMany?: unknown };
    tenantFeatureFlag?: { findMany?: unknown };
    accountingPolicy?: { findFirst?: unknown };
    accountingPeriod?: { findMany?: unknown };
  };
  if (
    typeof probes.$executeRaw !== "function" ||
    typeof probes.featureFlag?.findMany !== "function" ||
    typeof probes.tenantFeatureFlag?.findMany !== "function" ||
    typeof probes.accountingPolicy?.findFirst !== "function" ||
    typeof probes.accountingPeriod?.findMany !== "function"
  ) {
    return { allow: true, mode: "OFF" };
  }
  const resolved = await resolveGuardModeFor(tx, input.tenantId, input.ledgerId);
  const mode = resolved.mode;
  if (mode === "OFF") return { allow: true, mode: "OFF" };

  const nowMs = input.nowMs ?? Date.now();
  const at = new Date(nowMs);
  if (!input.locked) await lockPeriodLedger(tx, input.ledgerId);

  const clinic = await tx.clinic.findFirst({ where: { id: input.ledgerId, tenantId: input.tenantId }, select: { timezone: true } });
  const tz = clinic?.timezone || "UTC";

  const occurred = input.occurredAt;
  const instantMs = occurred instanceof Date ? occurred.getTime() : accountingPeriod.startOfLocalDayMs(occurred, tz);
  const entryDate = typeof occurred === "string" ? occurred : accountingPeriod.localDateOfInstant(instantMs, tz);

  // Resolve against the STORED half-open UTC instants (findPeriodForInstant), never a recomputed calendar rule.
  let periodRow: {
    id: string; kind: string; state: string; localStart: string; localEnd: string; startsAt: Date; endsAt: Date; version: number;
  } | null = null;
  try {
    const rows = await tx.accountingPeriod.findMany({
      where: {
        tenantId: input.tenantId,
        ledgerId: input.ledgerId,
        kind: "DAILY_OPERATIONAL",
        startsAt: { lt: new Date(instantMs + 1) },
        endsAt: { gt: new Date(instantMs) },
      },
      orderBy: { startsAt: "asc" },
      take: 8,
      select: { id: true, kind: true, state: true, localStart: true, localEnd: true, startsAt: true, endsAt: true, version: true },
    });
    const spans = rows.map((r) => ({
      kind: r.kind as accountingPeriod.PeriodKind,
      label: r.id,
      localStart: r.localStart,
      localEnd: r.localEnd,
      startsAtMs: r.startsAt.getTime(),
      endsAtMs: r.endsAt.getTime(),
      timeZone: tz,
      calendarVersion: null,
      parentLabel: null,
    }));
    const hit = accountingPeriod.findPeriodForInstant(spans, instantMs, "DAILY_OPERATIONAL");
    periodRow = hit ? rows.find((r) => r.id === hit.label) ?? null : null;
  } catch {
    periodRow = null;
  }

  const actor = await resolveGuardActor(tx, input.tenantId, input);
  const periodRef = periodRow
    ? { id: periodRow.id, kind: periodRow.kind as accountingPeriod.PeriodKind, state: periodRow.state as accountingPeriod.PeriodState, localStart: periodRow.localStart, localEnd: periodRow.localEnd }
    : null;

  let reopen: accountingPeriod.ReopenAuthorisation | null = null;
  if (periodRow && periodRow.state === "REOPENED") {
    const req = await tx.periodReopenRequest.findFirst({
      where: { tenantId: input.tenantId, ledgerId: input.ledgerId, periodId: periodRow.id, status: "APPROVED" },
      orderBy: { createdAt: "desc" },
      select: { id: true, scopeJson: true, windowStart: true, windowEnd: true },
    });
    const scope = req ? reopenScopeOf(req.scopeJson) : null;
    if (req && scope) reopen = { requestId: req.id, scope, windowStartMs: req.windowStart.getTime(), windowEndMs: req.windowEnd.getTime() };
  }

  const decision = accountingPeriod.decidePost({
    intent: input.intent,
    entryDate,
    period: periodRef,
    expectedKind: "DAILY_OPERATIONAL",
    actor: { id: actor.id, role: actor.role },
    nowMs,
    ...(input.amountMinor !== undefined ? { amountMinor: input.amountMinor } : {}),
    target: { ...(input.entryRef ? { entryRef: input.entryRef } : {}), ...(input.adjustmentType ? { adjustmentType: input.adjustmentType } : {}), ...(input.account ? { account: input.account } : {}) },
    reopen,
    enforcement: mode,
  });

  const refusalCode = !decision.allow ? decision.code : decision.shadow?.wouldRefuse;
  if (!refusalCode) {
    return { allow: true, mode, ...(decision.allow ? { engineMode: decision.mode } : {}) } as GuardOutcome;
  }

  // Record WOULD_REFUSE (shadow) or REFUSED (enforce): one chained PeriodTransition row.
  const shadow = decision.allow;
  const auditInput = {
    tenantId: input.tenantId,
    ledgerId: input.ledgerId,
    periodId: periodRow?.id ?? null,
    kind: periodRow?.kind ?? "DAILY_OPERATIONAL",
    event: input.intent,
    fromState: periodRow?.state ?? null,
    toState: null,
    decision: (shadow ? "WOULD_REFUSE" : "REFUSED") as "WOULD_REFUSE" | "REFUSED",
    code: refusalCode,
    actorId: actor.id,
    actorRole: actor.role,
    reason: refusalCode,
    idempotencyKey: null,
    requestFingerprint: null,
    version: periodRow?.version ?? 0,
    writeSite: input.writeSite,
    mode,
    at,
  };
  const eventData = (GUARD_EVENT_REFUSAL_CODES as readonly string[]).includes(refusalCode)
    ? guardDecisionAuditedData(
        {
          tenantId: input.tenantId,
          ledgerId: input.ledgerId,
          periodKind: (periodRow?.kind as accountingPeriod.PeriodKind) ?? "DAILY_OPERATIONAL",
          periodId: periodRow?.id ?? input.ledgerId,
          actorRole: actor.role,
          actorRef: actor.id,
        },
        {
          periodId: periodRow?.id ?? null,
          mode: shadow ? "SHADOW" : "ENFORCE",
          decision: shadow ? "WOULD_REFUSE" : "REFUSED",
          refusalCode: refusalCode as GuardRefusalCode,
          writeSite: input.writeSite,
          count: 1,
          windowStart: periodRow?.startsAt ?? at,
          windowEnd: periodRow?.endsAt ?? at,
          occurredAt: at,
        },
      )
    : null;

  if (shadow) {
    // SHADOW allows the write: the audit row and event commit in the caller's transaction with it.
    const audit = await appendPeriodTransition(tx, auditInput);
    if (eventData) {
      try {
        await emitPeriodEvent(tx, { tenantId: input.tenantId, type: PERIOD_EVENT_TYPES.guard_decision_audited, aggregateId: audit.id, data: eventData, at });
      } catch {
        // A guard audit counter must never change the write decision; the chained refusal row is already written.
      }
    }
    return { allow: true, mode: "SHADOW", shadow: true, wouldRefuse: refusalCode, auditId: audit.id };
  }

  // ENFORCE refusal: the caller's transaction MUST roll back the attempted write (assertPostingAllowed throws), so its audit
  // row would roll back with it. Persist the hash-chained REFUSED row and guard event on an autonomous connection first.
  // The caller's transaction still holds period:<ledgerId> while we do this, so no concurrent transition can allocate the next seq.
  let auditId: string | undefined;
  const auditClient = createPrismaClient();
  try {
    const audit = await appendPeriodTransition(auditClient, auditInput);
    auditId = audit.id;
    if (eventData) {
      try {
        await emitPeriodEvent(auditClient, { tenantId: input.tenantId, type: PERIOD_EVENT_TYPES.guard_decision_audited, aggregateId: audit.id, data: eventData, at });
      } catch {
        // the chained refusal row is already persisted
      }
    }
  } catch {
    // Never turn an audit write problem into a permitted write: the refusal still throws below.
  } finally {
    await auditClient.$disconnect().catch(() => undefined);
  }
  return { allow: false, mode: "ENFORCE", code: refusalCode, ...(auditId ? { auditId } : {}) };
}

/** The listed guard call. Returns the engine decision in OFF/SHADOW/ENFORCE-allow; throws a typed 409 in ENFORCE on refusal. */
export async function assertPostingAllowed(tx: PeriodGuardDb, input: GuardInput): Promise<GuardOutcome> {
  const outcome = await evaluatePostingGuard(tx, input);
  if (!outcome.allow) throw new PeriodPostingRefusedException(outcome.code, input.writeSite, null);
  return outcome;
}
