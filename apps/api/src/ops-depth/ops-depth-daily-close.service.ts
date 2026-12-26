import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { DateTime } from "luxon";
import { BookingSource, RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles } from "../common/effective-roles";
import { AuditService } from "../audit/audit.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { lockKey } from "../billing";
import { PrismaService } from "../prisma/prisma.service";
import { OpsDepthPeriodAdjustmentService, PERIOD_ADJUSTMENT_FLAG, periodLockKey } from "./ops-depth-period-adjustment.service";
import { AccountingPeriodService } from "../platform/adapters/accounting-period/accounting-period.service";
import { periodActorForPrincipal } from "../platform/adapters/accounting-period/accounting-period-rbac";
import type { CloseRecord, ExportRow } from "./daily-close.core";
import { reconcileClosedDay } from "./closed-day-reconciliation.core";
import { buildDailyClose } from "./daily-close.core";
import { attemptClose, ledgerToExportRows, reopenAndClose } from "./daily-close-session.core";
import { revenueRowsToLedger, visitRowsToFacts, type RevenueLedgerRow } from "./revenue-ledger.adapter";

export const OPS_DEPTH_FLAG = "clinic.ops_depth_v4";

const FINANCE_ROLES: readonly string[] = [UserRole.GROUP_ADMIN, UserRole.FINANCE_OFFICER, UserRole.CLINIC_ADMIN];

@Injectable()
export class OpsDepthDailyCloseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly audit: AuditService,
    @Optional() private readonly periods?: OpsDepthPeriodAdjustmentService,
    /** U2 additive: when present, close/reopen dual-write the day into the shared Accounting Period Engine (flag OFF = today's behaviour). */
    @Optional() private readonly accountingPeriods?: AccountingPeriodService,
  ) {}

  private async periodsOn(tenantId: string): Promise<boolean> {
    return this.periods ? this.flags.isEnabled(tenantId, PERIOD_ADJUSTMENT_FLAG).catch(() => false) : false;
  }

  private tenantId(user: JwtUser): string {
    if (!user.tenantId) throw new ForbiddenException("Tenant required");
    return user.tenantId;
  }

  async status(user: JwtUser) {
    const tenantId = this.tenantId(user);
    const enabled = await this.flags.isEnabled(tenantId, OPS_DEPTH_FLAG);
    return { enabled, flag: OPS_DEPTH_FLAG };
  }

  private assertFinance(user: JwtUser) {
    if (!effectiveRoles(user).some((r) => FINANCE_ROLES.includes(r as UserRole))) throw new ForbiddenException("Finance role required");
  }

  private async requireEnabled(tenantId: string) {
    if (!(await this.flags.isEnabled(tenantId, OPS_DEPTH_FLAG))) {
      throw new ForbiddenException({ code: "FEATURE_DISABLED", flag: OPS_DEPTH_FLAG });
    }
  }

  /** Tenant-scoped: a missing clinic and another organisation's clinic answer the same 404 (AH-C6). */
  private async clinicTz(tenantId: string, clinicId: string) {
    const c = typeof clinicId === "string" && clinicId ? await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId }, select: { timezone: true, defaultCurrency: true } }) : null;
    if (!c) throw new NotFoundException("Clinic not found");
    return { timezone: c.timezone || "Africa/Cairo", currency: c.defaultCurrency || "EGP" };
  }

  /** A missing or non-string day is a 400, not an unhandled error. */
  private requireDay(day: unknown): string {
    if (typeof day !== "string" || !day) throw new BadRequestException("day is required (YYYY-MM-DD)");
    return day;
  }

  private dayBounds(day: string, timezone: string) {
    const start = DateTime.fromISO(day.slice(0, 10), { zone: timezone }).startOf("day");
    if (!start.isValid) throw new BadRequestException("Invalid day");
    return { from: start.toJSDate(), to: start.plus({ days: 1 }).toJSDate() };
  }

  private async loadLedger(tenantId: string, clinicId: string, day: string, timezone: string) {
    const { from, to } = this.dayBounds(day, timezone);
    const rows = await this.prisma.revenueEntry.findMany({
      where: { tenantId, clinicId, postedAt: { gte: from, lt: to }, status: { in: [RevenueStatus.POSTED, RevenueStatus.RECEIVABLE] } },
      select: {
        id: true,
        postedAt: true,
        clinicId: true,
        status: true,
        netAmount: true,
        currency: true,
        encounterId: true,
        appointmentId: true,
        collectionMode: true,
        appointment: { select: { bookingSource: true } },
      },
    });
    const paymentIds = await this.prisma.billingPaymentAllocation.findMany({
      where: { revenueEntryId: { in: rows.map((r) => r.id) } },
      select: { revenueEntryId: true, method: true, paymentId: true, payment: { select: { id: true, totalAmount: true } } },
    });
    const meta = new Map(paymentIds.map((p) => [p.revenueEntryId!, { method: p.method, groupId: p.paymentId, total: Number(p.payment.totalAmount) }]));
    const ledgerRows: RevenueLedgerRow[] = rows.map((r) => {
      const m = meta.get(r.id);
      return {
        id: r.id,
        postedAt: r.postedAt,
        clinicId: r.clinicId,
        status: r.status,
        netAmount: Number(r.netAmount),
        currency: r.currency,
        encounterId: r.encounterId,
        appointmentId: r.appointmentId,
        collectionMode: r.collectionMode,
        paymentGroupId: m?.groupId,
        allocationMethod: m?.method,
        paymentTotalMinor: m ? Math.round(m.total * 100) : undefined,
        marketplaceSource: r.appointment?.bookingSource === BookingSource.KIORLY_MARKETPLACE,
      };
    });
    const { entries, splitTotals } = revenueRowsToLedger(ledgerRows);

    const appts = await this.prisma.appointment.findMany({
      where: { tenantId, clinicId, startsAt: { gte: from, lt: to }, status: { not: "CANCELLED" } },
      select: {
        id: true,
        clinicId: true,
        feeAmount: true,
        status: true,
        encounters: { select: { id: true, status: true, signedAt: true }, take: 1 },
      },
    });
    const visitRows = appts.map((a) => {
      const enc = a.encounters[0];
      const attended = a.status === "COMPLETED" || enc?.status === "FINALIZED" || enc?.status === "AMENDED";
      return {
        encounterId: enc?.id ?? null,
        appointmentId: a.id,
        clinicId: a.clinicId,
        feeAmount: Number(a.feeAmount ?? 0),
        attended,
        recovered: a.status === "CONFIRMED" && !attended,
        day: day.slice(0, 10),
      };
    });
    return { entries, splitTotals, visits: visitRowsToFacts(visitRows), currency: rows[0]?.currency };
  }

  /** FIN-05: overpayments taken on this clinic day, per currency (never added across currencies). Read-only; the close fingerprint is unchanged. */
  private async dayOverpayments(tenantId: string, clinicId: string, day: string, timezone: string) {
    const { from, to } = this.dayBounds(day, timezone);
    const rows = await this.prisma.billingOverpayment.findMany({
      where: { tenantId, clinicId, createdAt: { gte: from, lt: to } },
      select: { currency: true, policy: true, status: true, appliedAmount: true, excessAmount: true },
    });
    const out: Record<string, { appliedMinor: number; creditOnAccountMinor: number; refundPendingMinor: number; openCount: number; count: number }> = {};
    for (const r of rows) {
      const c = (out[r.currency] ??= { appliedMinor: 0, creditOnAccountMinor: 0, refundPendingMinor: 0, openCount: 0, count: 0 });
      const ex = Math.round(Number(r.excessAmount) * 100);
      c.appliedMinor += Math.round(Number(r.appliedAmount) * 100);
      if (r.policy === "CREDIT_ON_ACCOUNT") c.creditOnAccountMinor += ex;
      else if (r.policy === "REFUND_PENDING") c.refundPendingMinor += ex;
      if (r.status === "OPEN") c.openCount += 1;
      c.count += 1;
    }
    return out;
  }

  private toRecord(row: { day: string; version: number; fingerprint: string; closedBy: string | null; closedAt: Date; history: unknown }): CloseRecord {
    return { day: row.day, version: row.version, fingerprint: row.fingerprint, closedBy: row.closedBy ?? "", closedAt: row.closedAt, history: row.history as CloseRecord["history"] };
  }

  private failClose(result: { ok: false; code: string; reconciliation?: unknown; problems?: unknown; message?: string }): never {
    throw new BadRequestException({
      code: result.code,
      ...(result.code === "EXPORT_MISMATCH" ? { reconciliation: result.reconciliation } : {}),
      ...(result.code === "LEDGER_PROBLEMS" ? { problems: result.problems } : {}),
      ...("message" in result && result.message ? { message: result.message } : {}),
    });
  }

  async preview(user: JwtUser, clinicId: string, day: string) {
    this.assertFinance(user);
    const tenantId = this.tenantId(user);
    const { timezone, currency } = await this.clinicTz(tenantId, clinicId);
    day = this.requireDay(day);
    const { entries, splitTotals, visits, currency: rowCurrency } = await this.loadLedger(tenantId, clinicId, day, timezone);
    const cur = rowCurrency ?? currency;
    const exportRows = ledgerToExportRows(entries);
    const existing = await this.prisma.opsDailyClose.findUnique({
      where: { tenantId_clinicId_day: { tenantId, clinicId, day: day.slice(0, 10) } },
    });
    return {
      day: day.slice(0, 10),
      currency: cur,
      ledgerEntryCount: entries.length,
      exportRowCount: exportRows.length,
      closed: existing ? this.toRecord(existing) : null,
      splitTotals,
      visits: visits.length,
      overpayments: await this.dayOverpayments(tenantId, clinicId, day.slice(0, 10), timezone),
      /** V5 periods: adjustments dated to this day, and later adjustments that corrected it. Null while clinic.period_adjustments_v1 is OFF. */
      adjustments: (await this.periodsOn(tenantId)) ? await this.periods!.dayView(tenantId, clinicId, day.slice(0, 10)) : null,
    };
  }

  /** ADR-212 rule 3: read-only. Compares the closed record with the ledger now; reports late arrivals and duplicate candidates. Never edits a closed day. */
  async reconcile(user: JwtUser, clinicId: string, day: string) {
    this.assertFinance(user);
    const tenantId = this.tenantId(user);
    const { timezone, currency } = await this.clinicTz(tenantId, clinicId);
    const dayKey = this.requireDay(day).slice(0, 10);
    const { from, to } = this.dayBounds(dayKey, timezone);
    const { entries, splitTotals, visits, currency: rowCurrency } = await this.loadLedger(tenantId, clinicId, dayKey, timezone);
    const existing = await this.prisma.opsDailyClose.findUnique({ where: { tenantId_clinicId_day: { tenantId, clinicId, day: dayKey } } });
    const current = buildDailyClose(dayKey, rowCurrency ?? currency, entries, visits, splitTotals);
    const rows = await this.prisma.revenueEntry.findMany({
      where: { tenantId, clinicId, postedAt: { gte: from, lt: to } },
      select: { id: true, appointmentId: true, category: true, currency: true, netAmount: true, status: true, createdAt: true },
    });
    const rec = reconcileClosedDay({
      closedAt: existing?.closedAt ?? null,
      closedFingerprint: existing?.fingerprint ?? null,
      currentFingerprint: current.fingerprint,
      entries: rows.map((r) => ({ id: r.id, appointmentId: r.appointmentId, category: r.category, currency: r.currency, netMinor: Math.round(Number(r.netAmount) * 100), status: r.status, createdAt: r.createdAt })),
    });
    return { day: dayKey, timezone, closedVersion: existing?.version ?? null, ...rec };
  }

  /**
   * ADR-212 rule 3. Closing is serialised with adjustments and reopen per clinic by `periodLockKey`, ALWAYS (not only with period adjustments ON),
   * and the previous record, the ledger and the fingerprint are read INSIDE the lock, so a close can never persist figures read before a concurrent
   * write that the lock ordered first. A repeat close with unchanged figures is idempotent (no write, no audit).
   */
  async close(user: JwtUser, clinicId: string, day: string, exportRows: ExportRow[] | undefined, at = new Date()) {
    this.assertFinance(user);
    const tenantId = this.tenantId(user);
    await this.requireEnabled(tenantId);
    const dayKey = day.slice(0, 10);
    const { timezone, currency } = await this.clinicTz(tenantId, clinicId);
    const periodsOn = await this.periodsOn(tenantId);
    const out = await this.prisma.$transaction(
      async (tx) => {
        await lockKey(tx, periodLockKey(clinicId));
        const { entries, splitTotals, visits, currency: rowCurrency } = await this.loadLedger(tenantId, clinicId, dayKey, timezone);
        const cur = rowCurrency ?? currency;
        const exportUse = exportRows?.length ? exportRows : ledgerToExportRows(entries);
        const existing = await tx.opsDailyClose.findUnique({ where: { tenantId_clinicId_day: { tenantId, clinicId, day: dayKey } } });
        const prev = existing ? this.toRecord(existing) : undefined;
        const result = attemptClose({ prev, day: dayKey, currency: cur, ledger: entries, exportRows: exportUse, visits, splitTotals, by: user.userId, at });
        if (!result.ok) this.failClose(result);
        const adjustmentsBefore = periodsOn ? await this.periods!.dayView(tenantId, clinicId, dayKey) : null;
        const data = {
          version: result.record.version,
          fingerprint: result.record.fingerprint,
          closedBy: result.record.closedBy,
          closedAt: result.record.closedAt,
          history: result.record.history,
        };
        const saved = result.idempotent && existing
          ? existing
          : await tx.opsDailyClose.upsert({
              where: { tenantId_clinicId_day: { tenantId, clinicId, day: dayKey } },
              create: { tenantId, clinicId, day: dayKey, ...data },
              update: data,
            });
        // D-FIN-PERIOD-CLOSE-1 U2: dual-write into the DAILY_OPERATIONAL AccountingPeriod (OpsDailyClose stays authoritative).
        if (this.accountingPeriods && !result.idempotent) {
          const mapped = periodActorForPrincipal({ userId: user.userId, role: user.role, additionalRoles: user.additionalRoles, isTenantOwner: user.isTenantOwner });
          await this.accountingPeriods.recordDailyClose(tx, {
            tenantId,
            ledgerId: clinicId,
            day: dayKey,
            timezone,
            actor: { id: mapped.id, role: mapped.role },
            fingerprint: saved.fingerprint,
            figures: { day: dayKey, version: saved.version, fingerprint: saved.fingerprint, closedBy: saved.closedBy, closedAt: saved.closedAt.toISOString() },
            closeVersion: saved.version,
            at: saved.closedAt,
          });
        }
        return { result, prev, saved, adjustmentsBefore };
      },
      { timeout: 30_000, maxWait: 30_000 },
    );
    const { result, prev, saved, adjustmentsBefore } = out;
    if (!result.idempotent) {
      await this.audit.recordEvent({
        tenantId,
        actorId: user.userId,
        clinicId,
        action: prev ? "OPS_DAILY_CLOSE_REOPENED" : "OPS_DAILY_CLOSE",
        resource: "OpsDailyClose",
        resourceId: saved.id,
        metadata: { day: dayKey, version: saved.version, fingerprint: saved.fingerprint, ...(adjustmentsBefore ? { adjustmentsInPeriod: adjustmentsBefore.postedInPeriod.map((a) => a.id) } : {}) },
      });
    }
    return { ok: true as const, idempotent: result.idempotent, record: this.toRecord(saved), adjustments: adjustmentsBefore, overpayments: await this.dayOverpayments(tenantId, clinicId, dayKey, timezone) };
  }

  async reopen(user: JwtUser, clinicId: string, day: string, reason: string, exportRows: ExportRow[] | undefined, at = new Date()) {
    this.assertFinance(user);
    const tenantId = this.tenantId(user);
    await this.requireEnabled(tenantId);
    if (await this.periodsOn(tenantId)) {
      // A closed period is never rewritten once period adjustments are ON: corrections are dated adjustments in the open period.
      throw new ConflictException({ code: "PERIOD_CLOSED_USE_ADJUSTMENT", message: "A closed day cannot be reopened; post a dated adjustment to the open period (POST /ops-depth/adjustments)" });
    }
    const dayKey = day.slice(0, 10);
    const { timezone, currency } = await this.clinicTz(tenantId, clinicId);
    const { result, saved } = await this.prisma.$transaction(
      async (tx) => {
        await lockKey(tx, periodLockKey(clinicId));
        const { entries, splitTotals, visits, currency: rowCurrency } = await this.loadLedger(tenantId, clinicId, dayKey, timezone);
        const cur = rowCurrency ?? currency;
        const exportUse = exportRows?.length ? exportRows : ledgerToExportRows(entries);
        const existing = await tx.opsDailyClose.findUnique({ where: { tenantId_clinicId_day: { tenantId, clinicId, day: dayKey } } });
        if (!existing) throw new BadRequestException({ code: "NO_PRIOR_CLOSE" });
        const res = reopenAndClose({ prev: this.toRecord(existing), day: dayKey, currency: cur, ledger: entries, exportRows: exportUse, visits, splitTotals, reason, by: user.userId, at });
        if (!res.ok) this.failClose(res);
        const row = await tx.opsDailyClose.update({
          where: { id: existing.id },
          data: { version: res.record.version, fingerprint: res.record.fingerprint, closedBy: res.record.closedBy, closedAt: res.record.closedAt, history: res.record.history },
        });
        // D-FIN-PERIOD-CLOSE-1 U2: the existing reopen route keeps its contract and dual-writes the corrected close into the engine period.
        if (this.accountingPeriods) {
          const mapped = periodActorForPrincipal({ userId: user.userId, role: user.role, additionalRoles: user.additionalRoles, isTenantOwner: user.isTenantOwner });
          await this.accountingPeriods.recordDailyClose(tx, {
            tenantId,
            ledgerId: clinicId,
            day: dayKey,
            timezone,
            actor: { id: mapped.id, role: mapped.role },
            fingerprint: row.fingerprint,
            figures: { day: dayKey, version: row.version, fingerprint: row.fingerprint, closedBy: row.closedBy, closedAt: row.closedAt.toISOString() },
            closeVersion: row.version,
            at: row.closedAt,
          });
        }
        return { result: res, saved: row };
      },
      { timeout: 30_000, maxWait: 30_000 },
    );
    if (!result.idempotent) {
      await this.audit.recordEvent({
        tenantId,
        actorId: user.userId,
        clinicId,
        action: "OPS_DAILY_CLOSE_REOPENED",
        resource: "OpsDailyClose",
        resourceId: saved.id,
        metadata: { day: dayKey, version: saved.version, reason: reason.trim(), fingerprint: saved.fingerprint },
      });
    }
    return { ok: true as const, idempotent: result.idempotent, record: this.toRecord(saved) };
  }
}
