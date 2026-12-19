import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { FinancialVisibilityOverride, Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { resolveReportingRange, formatLocalYmd, reportingZone } from "../common/reporting-range";
import {
  DEFAULT_MONEY_VISIBILITY_OVERRIDES,
  loadUserMoneyVisibilityOverrides,
  operationSummaryFinancialsVisibleForViewer,
} from "../common/user-money-visibility";
import {
  normaliseReportExportFormat,
  redactReportExportRows,
  redactedReportExportFields,
  REPORT_EXPORT_AUDIT_ACTION,
  RP02_REPORT_EXPORT_TYPE,
} from "./export-control-matrix";
import { PrismaService } from "../prisma/prisma.service";
import {
  buildReportPdf,
  buildSpreadsheetMl,
  flattenObjectRows,
  isReportExportKey,
  MONEY_REPORT_KEYS,
  type ExportRow,
  type ReportExportKey,
} from "./report-export-format";
import { ReportsService } from "./reports.service";

export type ReportExportResult = {
  key: ReportExportKey;
  format: "xlsx" | "pdf";
  filename: string;
  contentType: string;
  body: Buffer;
  rowCount: number;
  /** Patient-identifier columns dropped from this export for the viewer (D-51 field-level authorization). */
  redactedFields: string[];
};

const EXPORT_ROW_LIMIT = 10_000;

@Injectable()
export class ReportsExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reports: ReportsService,
    private readonly audit: AuditService,
  ) {}

  async assertMoneyVisible(tenantId: string, viewer: JwtUser, key: ReportExportKey): Promise<void> {
    if (!MONEY_REPORT_KEYS.has(key)) return;
    const overrides = await loadUserMoneyVisibilityOverrides(this.prisma, tenantId, viewer.userId);
    if (!operationSummaryFinancialsVisibleForViewer(viewer, overrides)) {
      throw new ForbiddenException({
        message: "Money fields are hidden for your account",
        code: "MONEY_VISIBILITY_DENIED",
      });
    }
  }

  /** Pure helper for unit tests — same gate without DB. */
  static moneyVisibleForOverrides(
    viewer: JwtUser | undefined,
    overrides: typeof DEFAULT_MONEY_VISIBILITY_OVERRIDES,
  ): boolean {
    return operationSummaryFinancialsVisibleForViewer(viewer, overrides);
  }

  async buildRows(
    tenantId: string,
    key: ReportExportKey,
    from?: string,
    to?: string,
    clinicId?: string,
    viewer?: JwtUser,
  ): Promise<ExportRow[]> {
    switch (key) {
      case "profit-loss": {
        const data = await this.reports.profitLoss(tenantId, from, to, clinicId, viewer);
        return [
          ...flattenObjectRows("summary", {
            revenue: data.revenue,
            expenses: data.expenses,
            netProfit: data.netProfit,
            baseCurrency: data.baseCurrency,
            from: data.period.from,
            to: data.period.to,
          }),
          ...flattenObjectRows("byCurrency", data.byCurrency),
        ];
      }
      case "performance": {
        const data = await this.reports.performanceSummary(tenantId, from, to, clinicId, viewer);
        return flattenObjectRows("performance", {
          visits: data.visits,
          newPatients: data.newPatients,
          appointmentsCompleted: data.appointmentsCompleted,
          baseCurrency: data.baseCurrency,
          byCurrency: data.byCurrency,
          from: data.period.from,
          to: data.period.to,
        });
      }
      case "operations": {
        const data = await this.reports.operationsReport(tenantId, from, to, clinicId, viewer);
        return [
          ...flattenObjectRows("noShow", data.noShow),
          ...flattenObjectRows("utilisation", data.utilisation),
          ...flattenObjectRows("revenuePerDoctorHour", { value: data.revenuePerDoctorHour }),
          ...flattenObjectRows("newVsReturning", data.newVsReturning),
          ...flattenObjectRows("bookingSources", data.bookingSources),
        ];
      }
      case "clinic-breakdown": {
        const data = await this.reports.clinicBreakdown(tenantId, from, to, viewer);
        return flattenObjectRows("clinic", data.items);
      }
      case "monthly-series": {
        const data = await this.reports.monthlySeries(tenantId, from, to, clinicId, viewer);
        return flattenObjectRows("month", data.items);
      }
      case "patient-acquisition": {
        const data = await this.reports.patientAcquisitionBreakdown(tenantId, from, to, viewer);
        return flattenObjectRows("channel", data.items);
      }
      case "operation-acquisition": {
        const data = await this.reports.operationAcquisitionRevenue(
          tenantId,
          from,
          to,
          clinicId,
          undefined,
          viewer,
        );
        return data.items.flatMap((item) =>
          (item.byCurrency.length ? item.byCurrency : [{ currency: "", totalCost: 0, paidAmount: 0 }]).map(
            (money) => ({
              channel: item.channel,
              operationCount: item.operationCount,
              contractCount: item.contractCount,
              currency: money.currency,
              totalCost: money.totalCost,
              paidAmount: money.paidAmount,
            }),
          ),
        );
      }
      case "encounter-acquisition": {
        const data = await this.reports.encounterAcquisitionRevenue(
          tenantId,
          from,
          to,
          clinicId,
          viewer,
        );
        return data.items.flatMap((item) =>
          (item.byCurrency.length ? item.byCurrency : [{ currency: "", totalCost: 0, paidAmount: 0 }]).map(
            (money) => ({
              channel: item.channel,
              encounterCount: item.encounterCount,
              currency: money.currency,
              totalCost: money.totalCost,
              paidAmount: money.paidAmount,
            }),
          ),
        );
      }
      case "payments":
        return this.paymentsRows(tenantId, from, to, clinicId, viewer);
      default:
        throw new NotFoundException({ message: `Unknown report key`, code: "REPORT_KEY_UNKNOWN" });
    }
  }

  private async paymentsRows(
    tenantId: string,
    fromStr?: string,
    toStr?: string,
    clinicIdStr?: string,
    viewer?: JwtUser,
  ): Promise<ExportRow[]> {
    const zone = await reportingZone(this.prisma, tenantId);
    const { start, end, to: periodTo } = resolveReportingRange(fromStr, toStr, zone);
    const clinicId = clinicIdStr?.trim() || null;
    const scopeClinicIds = viewer ? await fetchClinicScopeIds(this.prisma, tenantId, viewer) : null;
    if (clinicId) this.reports.assertClinicInScope(clinicId, scopeClinicIds);
    const where: Prisma.BillingPaymentWhereInput = {
      tenantId,
      createdAt: { gte: start, lte: end },
      ...(clinicId ? { clinicId } : scopeClinicIds != null ? { clinicId: { in: scopeClinicIds } } : {}),
      patient: { isSample: false },
    };
    const payments = await this.prisma.billingPayment.findMany({
      where,
      orderBy: { createdAt: "asc" },
      take: EXPORT_ROW_LIMIT + 1,
      select: {
        id: true,
        createdAt: true,
        totalAmount: true,
        currency: true,
        clinicId: true,
        patient: {
          select: { mrn: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true },
        },
        allocations: {
          select: { method: true, amount: true, revenueEntryId: true },
        },
      },
    });
    // An export is a complete record of its period or it is refused: never a silent first slice.
    if (payments.length > EXPORT_ROW_LIMIT) {
      throw new BadRequestException({ code: "EXPORT_TOO_LARGE", message: `This period has more than ${EXPORT_ROW_LIMIT} payments: export a shorter period` });
    }
    const revenueIds = payments.flatMap((p) =>
      p.allocations.map((a) => a.revenueEntryId).filter((id): id is string => Boolean(id)),
    );
    const revenueRows =
      revenueIds.length === 0
        ? []
        : await this.prisma.revenueEntry.findMany({
            where: { id: { in: revenueIds } },
            select: {
              id: true,
              category: true,
              description: true,
              transferReference: true,
              transferChannel: true,
            },
          });
    const revenueById = new Map(revenueRows.map((r) => [r.id, r]));
    const rows: ExportRow[] = [];
    for (const p of payments) {
      const patientName =
        `${p.patient.firstNameEn} ${p.patient.lastNameEn}`.trim() ||
        `${p.patient.firstNameAr ?? ""} ${p.patient.lastNameAr ?? ""}`.trim();
      if (p.allocations.length === 0) {
        rows.push({
          date: formatLocalYmd(p.createdAt, zone),
          patient: patientName,
          mrn: p.patient.mrn,
          service: "",
          amount: Number(p.totalAmount),
          currency: p.currency,
          method: "",
          reference: "",
          paymentId: p.id,
          clinicId: p.clinicId,
        });
        continue;
      }
      for (const a of p.allocations) {
        const rev = a.revenueEntryId ? revenueById.get(a.revenueEntryId) : undefined;
        rows.push({
          date: formatLocalYmd(p.createdAt, zone),
          patient: patientName,
          mrn: p.patient.mrn,
          service: rev?.description || rev?.category || "",
          amount: Number(a.amount),
          currency: p.currency,
          method: a.method,
          reference: rev?.transferReference || rev?.transferChannel || "",
          paymentId: p.id,
          clinicId: p.clinicId,
        });
      }
    }
    return rows;
  }

  async export(
    tenantId: string,
    keyRaw: string,
    formatRaw: string | undefined,
    from?: string,
    to?: string,
    clinicId?: string,
    viewer?: JwtUser,
  ): Promise<ReportExportResult> {
    if (!isReportExportKey(keyRaw)) {
      throw new NotFoundException({ message: `Unknown report key: ${keyRaw}`, code: "REPORT_KEY_UNKNOWN" });
    }
    // D-51 / D-44: fail closed. An export without an authenticated principal is refused instead of
    // silently skipping the money-visibility and field-authorization gates below.
    if (!viewer) {
      throw new ForbiddenException({
        message: "An authenticated principal is required to export a report",
        code: "EXPORT_PRINCIPAL_REQUIRED",
      });
    }
    // D-51: only the encodings on the matrix allowlist are produced; an unsupported format is refused,
    // never silently coerced to xlsx.
    const format = normaliseReportExportFormat(formatRaw);
    if (!format) {
      throw new BadRequestException({
        message: `Unsupported report export format: ${formatRaw}`,
        code: "EXPORT_FORMAT_UNSUPPORTED",
      });
    }
    await this.assertMoneyVisible(tenantId, viewer, keyRaw);
    // D-51 field-level authorization: patient identifiers (patient name, MRN) are dropped from the
    // rows unless the viewer is the owner or holds a role that may view patient records. Redaction
    // happens before rendering so neither the xlsx nor the PDF can carry the dropped values.
    const redactedFields = redactedReportExportFields(viewer, keyRaw);
    const rows = redactReportExportRows(
      await this.buildRows(tenantId, keyRaw, from, to, clinicId, viewer),
      redactedFields,
    );
    const stamp = formatLocalYmd(new Date(), await reportingZone(this.prisma, tenantId));
    const workbook: ReportExportResult =
      format === "pdf"
        ? {
            key: keyRaw,
            format,
            filename: `kiorly-${keyRaw}-${stamp}.pdf`,
            contentType: "application/pdf",
            body: buildReportPdf(`Kiorly report: ${keyRaw}`, rows),
            rowCount: rows.length,
            redactedFields,
          }
        : {
            key: keyRaw,
            format: "xlsx",
            filename: `kiorly-${keyRaw}-${stamp}.xls`,
            contentType: "application/vnd.ms-excel",
            body: buildSpreadsheetMl(keyRaw, rows),
            rowCount: rows.length,
            redactedFields,
          };
    const requestedClinicId = clinicId?.trim() || null;
    // AuditLog.clinicId is a Clinic foreign key: only attach the filter when it names a clinic of this tenant.
    const auditClinicId = requestedClinicId
      ? ((await this.prisma.clinic.findFirst({
          where: { id: requestedClinicId, tenantId },
          select: { id: true },
        }))?.id ?? null)
      : null;
    // S12 G9 / D-51: every successful RP-02 export leaves an audit row whose wording is the matrix
    // constant; only export envelope fields (plus the matrix exportType and the names of any dropped
    // identifier columns), never patient rows.
    await this.audit.recordEvent({
      tenantId,
      actorId: viewer.userId,
      clinicId: auditClinicId,
      action: REPORT_EXPORT_AUDIT_ACTION,
      resource: "Report",
      resourceId: keyRaw,
      metadata: {
        exportType: RP02_REPORT_EXPORT_TYPE,
        key: keyRaw,
        format: workbook.format,
        from: from?.trim() || null,
        to: to?.trim() || null,
        clinicId: requestedClinicId,
        rowCount: workbook.rowCount,
        fileName: workbook.filename,
        redactedFields,
      },
    });
    return workbook;
  }

  async getSchedule(tenantId: string) {
    const row = await this.prisma.tenantReportSchedule.findUnique({ where: { tenantId } });
    return (
      row ?? {
        tenantId,
        enabled: true,
        format: "xlsx",
        reportKeys: ["payments", "operations"],
        channelEmail: true,
        channelWhatsApp: true,
        dayOfWeek: 1,
        hourLocal: 9,
      }
    );
  }

  async putSchedule(
    tenantId: string,
    body: {
      enabled?: boolean;
      format?: string;
      reportKeys?: string[];
      channelEmail?: boolean;
      channelWhatsApp?: boolean;
      dayOfWeek?: number;
      hourLocal?: number;
    },
  ) {
    const keys = (body.reportKeys ?? ["payments", "operations"]).filter(isReportExportKey);
    const data = {
      enabled: body.enabled !== false,
      format: body.format === "pdf" ? "pdf" : "xlsx",
      reportKeys: keys as unknown as Prisma.InputJsonValue,
      channelEmail: body.channelEmail !== false,
      channelWhatsApp: body.channelWhatsApp !== false,
      dayOfWeek: clampDow(body.dayOfWeek ?? 1),
      hourLocal: clampHour(body.hourLocal ?? 9),
    };
    return this.prisma.tenantReportSchedule.upsert({
      where: { tenantId },
      create: { tenantId, ...data },
      update: data,
    });
  }
}

function clampDow(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.min(7, Math.max(1, Math.trunc(n)));
}

function clampHour(n: number): number {
  if (!Number.isFinite(n)) return 9;
  return Math.min(23, Math.max(0, Math.trunc(n)));
}

/** Test helper: HIDE override blocks money exports. */
export function moneyExportBlockedByHideOverride(): boolean {
  const viewer = {
    userId: "u1",
    tenantId: "t1",
    email: "a@b.c",
    role: "FINANCE_OFFICER",
    roles: ["FINANCE_OFFICER"],
  } as JwtUser;
  const overrides = {
    ...DEFAULT_MONEY_VISIBILITY_OVERRIDES,
    operations: FinancialVisibilityOverride.HIDE_VISIBILITY_AND_EDIT,
  };
  return !ReportsExportService.moneyVisibleForOverrides(viewer, overrides);
}
