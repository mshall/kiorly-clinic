import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { Prisma, UserRole } from "@prisma/client";
import { createHash } from "node:crypto";
import { DateTime } from "luxon";
import { canonical } from "../audit/audit-integrity";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { lockKey } from "../billing";
import { effectiveRoles } from "../common/effective-roles";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { normalizeIdempotencyKey } from "../patients/patient-create-idempotency.service";
import { PrismaService } from "../prisma/prisma.service";
import { dayAdjustmentView, planPeriodAdjustment, totalsByCurrency, type AdjustmentRow, type OriginalRefType } from "./period-adjustment.core";
import { AccountingPeriodService } from "../platform/adapters/accounting-period/accounting-period.service";
import { periodActorForPrincipal } from "../platform/adapters/accounting-period/accounting-period-rbac";

export const PERIOD_ADJUSTMENT_FLAG = "clinic.period_adjustments_v1";
/** Serializes adjustment posting with day close for one clinic (advisory lock inside a transaction). */
export const periodLockKey = (clinicId: string) => `period:${clinicId}`; // D-FIN-PERIOD-CLOSE-1 U2: per-ledger lock period:<ledgerId> (Clinic ledger = clinic)

const FINANCE_ROLES: readonly string[] = [UserRole.GROUP_ADMIN, UserRole.FINANCE_OFFICER, UserRole.CLINIC_ADMIN];

export type PostAdjustmentBody = {
  clinicId: string;
  originalDay: string;
  originalRef: { type: OriginalRefType; id: string };
  /** Signed major units: negative reduces the period, positive increases it. */
  amount: number;
  currency: string;
  kind: string;
  reason: string;
  /** Defaults to today in the clinic timezone. Must be an open day after the original day. */
  postingDay?: string;
};

type Row = {
  id: string;
  clinicId: string;
  currency: string;
  amount: Prisma.Decimal;
  kind: string;
  originalDay: string;
  originalCloseVersion: number;
  originalCloseFingerprint: string;
  originalRefType: string;
  originalRefId: string;
  postedDay: string;
  reason: string;
  createdBy: string;
  createdAt: Date;
};

const toMinor = (d: Prisma.Decimal | number) => Math.round(Number(d) * 100);

@Injectable()
export class OpsDepthPeriodAdjustmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly audit: AuditService,
    /** U2 additive: when present and the engine flag is ON, the adjustment is linked to its periods and an accounting.adjustment.posted.v1 event is emitted. */
    @Optional() private readonly accountingPeriods?: AccountingPeriodService,
  ) {}

  private tenantId(user: JwtUser): string {
    if (!user.tenantId) throw new ForbiddenException("Tenant required");
    return user.tenantId;
  }

  private assertFinance(user: JwtUser) {
    if (!effectiveRoles(user).some((r) => FINANCE_ROLES.includes(r as UserRole))) throw new ForbiddenException({ message: "Finance role required", code: "FINANCE_ROLE_REQUIRED" });
  }

  private async requireEnabled(tenantId: string) {
    if (!(await this.flags.isEnabled(tenantId, PERIOD_ADJUSTMENT_FLAG))) throw new ForbiddenException({ code: "FEATURE_DISABLED", flag: PERIOD_ADJUSTMENT_FLAG });
  }

  private async clinicTimezone(tenantId: string, clinicId: string): Promise<string> {
    const c = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId }, select: { timezone: true } });
    if (!c) throw new NotFoundException({ message: "Clinic not found", code: "CLINIC_NOT_FOUND" });
    return c.timezone || "Africa/Cairo";
  }

  private mapRow(r: Row): AdjustmentRow & { closedAtAdjustment: { version: number; fingerprint: string }; createdAt: string } {
    return {
      id: r.id,
      currency: r.currency,
      amountMinor: toMinor(r.amount),
      kind: r.kind,
      originalDay: r.originalDay,
      postedDay: r.postedDay,
      originalRef: { type: r.originalRefType, id: r.originalRefId },
      reason: r.reason,
      createdBy: r.createdBy,
      closedAtAdjustment: { version: r.originalCloseVersion, fingerprint: r.originalCloseFingerprint },
      createdAt: r.createdAt.toISOString(),
    };
  }

  private async refusal(tenantId: string, user: JwtUser, clinicId: string, code: string, detail: Record<string, unknown>): Promise<never> {
    // The refusal itself is part of the audit trail; a failure to write it must not hide the refusal.
    await this.audit
      .recordEvent({ tenantId, actorId: user.userId, clinicId, action: "PERIOD_ADJUSTMENT_REFUSED", resource: "FinancialPeriodAdjustment", resourceId: null, metadata: { code, ...detail } })
      .catch(() => undefined);
    const status = code === "POSTING_PERIOD_CLOSED" || code === "ORIGINAL_PERIOD_NOT_CLOSED" ? ConflictException : BadRequestException;
    throw new status({ code, message: code });
  }

  private async findReplay(tenantId: string, keyHash: string, bodyHash: string) {
    const prior = await this.prisma.financialPeriodAdjustment.findUnique({ where: { tenantId_idempotencyKeyHash: { tenantId, idempotencyKeyHash: keyHash } } });
    if (!prior) return null;
    if (prior.idempotencyBodyHash !== bodyHash) throw new ConflictException({ code: "IDEMPOTENCY_KEY_REUSED", message: "This Idempotency-Key was already used for a different adjustment" });
    return { ...this.mapRow(prior), idempotentReplay: true as const };
  }

  /** Posts a dated adjustment to the OPEN period. The closed period is only read, never written. */
  async post(user: JwtUser, body: PostAdjustmentBody, idempotencyKey?: string | null) {
    this.assertFinance(user);
    const tenantId = this.tenantId(user);
    await this.requireEnabled(tenantId);
    const key = normalizeIdempotencyKey(idempotencyKey);
    if (!key) throw new BadRequestException({ code: "IDEMPOTENCY_KEY_REQUIRED", message: "Send an Idempotency-Key header" });
    const keyHash = createHash("sha256").update(`${tenantId}|${user.userId}|${key}`).digest("hex");
    const bodyHash = createHash("sha256").update(canonical({ c: body?.clinicId, d: body?.originalDay, r: body?.originalRef, a: body?.amount, u: body?.currency, k: body?.kind, w: body?.reason, p: body?.postingDay ?? null })).digest("hex");
    const replay = await this.findReplay(tenantId, keyHash, bodyHash);
    if (replay) return replay;
    try {
      return await this.postOnce(user, tenantId, body, keyHash, bodyHash);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const raced = await this.findReplay(tenantId, keyHash, bodyHash);
        if (raced) return raced;
      }
      throw e;
    }
  }

  private async postOnce(user: JwtUser, tenantId: string, body: PostAdjustmentBody, keyHash: string, bodyHash: string) {
    const clinicId = body?.clinicId;
    if (!clinicId) throw new BadRequestException({ code: "CLINIC_REQUIRED", message: "clinicId required" });
    const tz = await this.clinicTimezone(tenantId, clinicId);
    const today = DateTime.now().setZone(tz).toFormat("yyyy-MM-dd");
    const postingDay = body.postingDay ?? today;
    const amountMinor = typeof body.amount === "number" && Number.isFinite(body.amount) ? Math.round(body.amount * 100) : Number.NaN;
    const refType = body.originalRef?.type;
    const refId = body.originalRef?.id;

    // Original entry: must exist in this tenant and clinic, belong to the claimed closed day, and carry the same currency.
    let original: { day: string; currency: string; magnitudeMinor: number } | null = null;
    if (refType === "REVENUE_ENTRY" && typeof refId === "string" && refId) {
      const r = await this.prisma.revenueEntry.findFirst({ where: { id: refId, tenantId, clinicId }, select: { postedAt: true, currency: true, netAmount: true } });
      if (r) original = { day: DateTime.fromJSDate(r.postedAt).setZone(tz).toFormat("yyyy-MM-dd"), currency: r.currency, magnitudeMinor: Math.abs(toMinor(r.netAmount)) };
    } else if (refType === "BILLING_PAYMENT" && typeof refId === "string" && refId) {
      const p = await this.prisma.billingPayment.findFirst({ where: { id: refId, tenantId, clinicId }, select: { createdAt: true, currency: true, totalAmount: true } });
      if (p) original = { day: DateTime.fromJSDate(p.createdAt).setZone(tz).toFormat("yyyy-MM-dd"), currency: p.currency, magnitudeMinor: Math.abs(toMinor(p.totalAmount)) };
    }
    const refKnown = refType === "REVENUE_ENTRY" || refType === "BILLING_PAYMENT";
    if (refKnown && typeof refId === "string" && refId && !original) throw new NotFoundException({ code: "ORIGINAL_NOT_FOUND", message: "The original entry was not found in this clinic" });
    if (original && original.day !== body.originalDay) {
      return this.refusal(tenantId, user, clinicId, "ORIGINAL_DAY_MISMATCH", { originalRef: body.originalRef, claimedDay: body.originalDay, actualDay: original.day });
    }

    return this.prisma.$transaction(async (tx) => {
      await lockKey(tx, periodLockKey(clinicId));
      const closed = await tx.opsDailyClose.findMany({ where: { tenantId, clinicId, day: { in: [String(body.originalDay), postingDay] } }, select: { day: true, version: true, fingerprint: true } });
      const prior = refKnown && refId ? await tx.financialPeriodAdjustment.findMany({ where: { tenantId, originalRefType: refType, originalRefId: refId }, select: { amount: true } }) : [];
      const plan = planPeriodAdjustment({
        kind: body.kind,
        amountMinor,
        currency: body.currency,
        originalDay: body.originalDay,
        originalRef: body.originalRef,
        originalCurrency: original?.currency,
        originalMagnitudeMinor: original?.magnitudeMinor,
        priorAdjustedMinor: prior.reduce((s, p) => s + toMinor(p.amount), 0),
        postingDay,
        today,
        closedDays: closed,
        reason: body.reason,
      });
      if (!plan.ok) {
        // Audit outside the transaction would lose the row on rollback; record it after throwing via a marker.
        throw new RefusedPlan(plan.code, { originalDay: body.originalDay, postingDay, originalRef: body.originalRef, amountMinor: Number.isFinite(amountMinor) ? amountMinor : null, currency: body.currency });
      }
      const a = plan.adjustment;
      const row = await tx.financialPeriodAdjustment.create({
        data: {
          tenantId,
          clinicId,
          currency: a.currency,
          amount: new Prisma.Decimal(String(a.amountMinor / 100)),
          kind: a.kind,
          originalDay: a.originalDay,
          originalCloseVersion: a.originalCloseVersion,
          originalCloseFingerprint: a.originalCloseFingerprint,
          originalRefType: a.originalRef.type,
          originalRefId: a.originalRef.id,
          postedDay: a.postedDay,
          reason: a.reason,
          createdBy: user.userId,
          idempotencyKeyHash: keyHash,
          idempotencyBodyHash: bodyHash,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: user.userId,
          clinicId,
          action: "PERIOD_ADJUSTMENT_POSTED",
          resource: "FinancialPeriodAdjustment",
          resourceId: row.id,
          metadata: {
            kind: a.kind,
            currency: a.currency,
            amountMinor: a.amountMinor,
            originalDay: a.originalDay,
            originalCloseVersion: a.originalCloseVersion,
            originalCloseFingerprint: a.originalCloseFingerprint,
            originalRef: a.originalRef,
            postedDay: a.postedDay,
            reason: a.reason,
          } as Prisma.InputJsonValue,
        },
      });
      // D-FIN-PERIOD-CLOSE-1 U2 additive: tie the adjustment to the original's period and the open posting period (flag OFF => no-op).
      if (this.accountingPeriods) {
        const mapped = periodActorForPrincipal({ userId: user.userId, role: user.role, additionalRoles: user.additionalRoles, isTenantOwner: user.isTenantOwner });
        await this.accountingPeriods.recordAdjustment(tx, {
          tenantId,
          ledgerId: clinicId,
          adjustmentId: row.id,
          adjustmentKind: a.kind,
          originalRefType: a.originalRef.type,
          originalRefId: a.originalRef.id,
          originalDay: a.originalDay,
          postedDay: a.postedDay,
          currency: a.currency,
          signedMinor: a.amountMinor,
          postedAt: row.createdAt,
          actor: { id: mapped.id, role: mapped.role },
          timezone: tz,
        });
      }
      return { ...this.mapRow(row), idempotentReplay: false as const };
    }).catch(async (e: unknown) => {
      if (e instanceof RefusedPlan) return this.refusal(tenantId, user, clinicId, e.code, e.detail);
      throw e;
    });
  }

  async list(user: JwtUser, clinicId: string, filter: { postedDay?: string; originalDay?: string; from?: string; to?: string }) {
    this.assertFinance(user);
    const tenantId = this.tenantId(user);
    await this.clinicTimezone(tenantId, clinicId);
    const rows = await this.prisma.financialPeriodAdjustment.findMany({
      where: {
        tenantId,
        clinicId,
        ...(filter.postedDay ? { postedDay: filter.postedDay } : {}),
        ...(filter.originalDay ? { originalDay: filter.originalDay } : {}),
        ...(filter.from || filter.to ? { postedDay: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lte: filter.to } : {}) } } : {}),
      },
      orderBy: [{ postedDay: "asc" }, { createdAt: "asc" }],
      take: 1000,
    });
    const mapped = rows.map((r) => this.mapRow(r));
    return { items: mapped, totalsByCurrency: totalsByCurrency(mapped) };
  }

  /** Used by the daily close preview/close: what this day carries and which later adjustments corrected it. */
  async dayView(tenantId: string, clinicId: string, day: string) {
    const rows = await this.prisma.financialPeriodAdjustment.findMany({
      where: { tenantId, clinicId, OR: [{ postedDay: day }, { originalDay: day }] },
      orderBy: [{ postedDay: "asc" }, { createdAt: "asc" }],
      take: 1000,
    });
    return dayAdjustmentView(day, rows.map((r) => this.mapRow(r)));
  }

  /** Count of adjustments dated to a day, for the close-vs-post race check. */
  countPostedOn(tx: Prisma.TransactionClient, tenantId: string, clinicId: string, day: string): Promise<number> {
    return tx.financialPeriodAdjustment.count({ where: { tenantId, clinicId, postedDay: day } });
  }
}

class RefusedPlan extends Error {
  constructor(
    readonly code: string,
    readonly detail: Record<string, unknown>,
  ) {
    super(code);
  }
}
