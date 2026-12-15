import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { DateTime } from "luxon";
import { BookingSource, RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles } from "../common/effective-roles";
import { AuditService } from "../audit/audit.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import type { CloseRecord, ExportRow } from "./daily-close.core";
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
  ) {}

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

  private async clinicTz(clinicId: string) {
    const c = await this.prisma.clinic.findUniqueOrThrow({ where: { id: clinicId }, select: { timezone: true, defaultCurrency: true } });
    return { timezone: c.timezone || "Africa/Cairo", currency: c.defaultCurrency || "EGP" };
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
        marketplaceSource: r.appointment?.bookingSource === BookingSource.KIOREX_MARKETPLACE,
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
    const { timezone, currency } = await this.clinicTz(clinicId);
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
    };
  }

  async close(user: JwtUser, clinicId: string, day: string, exportRows: ExportRow[] | undefined, at = new Date()) {
    this.assertFinance(user);
    const tenantId = this.tenantId(user);
    await this.requireEnabled(tenantId);
    const dayKey = day.slice(0, 10);
    const { timezone, currency } = await this.clinicTz(clinicId);
    const { entries, splitTotals, visits, currency: rowCurrency } = await this.loadLedger(tenantId, clinicId, dayKey, timezone);
    const cur = rowCurrency ?? currency;
    const exportUse = exportRows?.length ? exportRows : ledgerToExportRows(entries);
    const existing = await this.prisma.opsDailyClose.findUnique({
      where: { tenantId_clinicId_day: { tenantId, clinicId, day: dayKey } },
    });
    const prev = existing ? this.toRecord(existing) : undefined;
    const result = attemptClose({
      prev,
      day: dayKey,
      currency: cur,
      ledger: entries,
      exportRows: exportUse,
      visits,
      splitTotals,
      by: user.userId,
      at,
    });
    if (!result.ok) this.failClose(result);
    const saved = await this.prisma.opsDailyClose.upsert({
      where: { tenantId_clinicId_day: { tenantId, clinicId, day: dayKey } },
      create: {
        tenantId,
        clinicId,
        day: dayKey,
        version: result.record.version,
        fingerprint: result.record.fingerprint,
        closedBy: result.record.closedBy,
        closedAt: result.record.closedAt,
        history: result.record.history,
      },
      update: {
        version: result.record.version,
        fingerprint: result.record.fingerprint,
        closedBy: result.record.closedBy,
        closedAt: result.record.closedAt,
        history: result.record.history,
      },
    });
    if (!result.idempotent) {
      await this.audit.recordEvent({
        tenantId,
        actorId: user.userId,
        clinicId,
        action: prev ? "OPS_DAILY_CLOSE_REOPENED" : "OPS_DAILY_CLOSE",
        resource: "OpsDailyClose",
        resourceId: saved.id,
        metadata: { day: dayKey, version: saved.version, fingerprint: saved.fingerprint },
      });
    }
    return { ok: true as const, idempotent: result.idempotent, record: this.toRecord(saved), overpayments: await this.dayOverpayments(tenantId, clinicId, dayKey, timezone) };
  }

  async reopen(user: JwtUser, clinicId: string, day: string, reason: string, exportRows: ExportRow[] | undefined, at = new Date()) {
    this.assertFinance(user);
    const tenantId = this.tenantId(user);
    await this.requireEnabled(tenantId);
    const dayKey = day.slice(0, 10);
    const { timezone, currency } = await this.clinicTz(clinicId);
    const { entries, splitTotals, visits, currency: rowCurrency } = await this.loadLedger(tenantId, clinicId, dayKey, timezone);
    const cur = rowCurrency ?? currency;
    const exportUse = exportRows?.length ? exportRows : ledgerToExportRows(entries);
    const existing = await this.prisma.opsDailyClose.findUnique({
      where: { tenantId_clinicId_day: { tenantId, clinicId, day: dayKey } },
    });
    if (!existing) throw new BadRequestException({ code: "NO_PRIOR_CLOSE" });
    const result = reopenAndClose({
      prev: this.toRecord(existing),
      day: dayKey,
      currency: cur,
      ledger: entries,
      exportRows: exportUse,
      visits,
      splitTotals,
      reason,
      by: user.userId,
      at,
    });
    if (!result.ok) this.failClose(result);
    const saved = await this.prisma.opsDailyClose.update({
      where: { id: existing.id },
      data: {
        version: result.record.version,
        fingerprint: result.record.fingerprint,
        closedBy: result.record.closedBy,
        closedAt: result.record.closedAt,
        history: result.record.history,
      },
    });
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