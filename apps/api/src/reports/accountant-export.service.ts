import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { ledgerExport, xlsxWriter } from "@kiorly/engines";
import { UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { hasAnyRole } from "../common/effective-roles";
import { FeatureFlagsService, requireFeature } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import { ledgerDocs } from "./accountant-export";

export const ACCOUNTANT_EXPORT_FLAG = "clinic.accountant_export";

/**
 * CM10 (founder-approved, flag clinic.accountant_export, launch-locked OFF): one accountant file per branch and month (CSV or XLSX) with the shared
 * engines ledger columns: invoices, credit notes, payments, VAT lines and tax numbers. Owner, managers and finance only; branch scope as today.
 * Read only. No submission to any tax authority (ADR-011): providers file their own taxes.
 */
@Injectable()
export class AccountantExportService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, @Optional() private readonly flags?: FeatureFlagsService) {}

  async export(tenantId: string, user: JwtUser, q: { clinicId: string; month: string; format?: string }) {
    if (this.flags) await requireFeature(this.flags, tenantId, ACCOUNTANT_EXPORT_FLAG);
    if (!(user.isTenantOwner || hasAnyRole(user, [UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.FINANCE_OFFICER]))) {
      throw new ForbiddenException({ code: "FINANCE_ROLE_REQUIRED", message: "Only the owner, a manager or finance export the accounts" });
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(q.month ?? "")) throw new BadRequestException("month is YYYY-MM");
    const format = (q.format ?? "csv").toLowerCase();
    if (format !== "csv" && format !== "xlsx") throw new BadRequestException("format is csv or xlsx");
    const clinic = await this.prisma.clinic.findFirst({ where: { id: q.clinicId, tenantId }, select: { id: true } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    const scope = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scope !== null && !scope.includes(clinic.id)) throw new ForbiddenException("This branch is outside your assigned clinics");

    const from = new Date(`${q.month}-01T00:00:00Z`);
    const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
    const where = { tenantId, clinicId: clinic.id };
    const [invoices, credits, payments] = await Promise.all([
      this.prisma.invoice.findMany({
        where: { ...where, issueDate: { gte: from, lt: to } }, orderBy: [{ issueDate: "asc" }, { invoiceNumber: "asc" }],
        select: { invoiceNumber: true, issueDate: true, currency: true, vatPercentSnapshot: true, patientId: true, patientMrn: true, clinicTaxRegistrationNumber: true, lines: { orderBy: { sortOrder: "asc" }, select: { purpose: true, amountPaid: true, quantity: true, unitPrice: true, discountPercent: true, taxPercent: true, serviceCatalogItem: { select: { code: true } } } } },
      }),
      this.prisma.creditNote.findMany({ where: { ...where, createdAt: { gte: from, lt: to } }, orderBy: { createdAt: "asc" }, select: { id: true, createdAt: true, amount: true, currency: true, patientId: true, invoiceId: true, reason: true } }),
      this.prisma.billingPayment.findMany({ where: { ...where, createdAt: { gte: from, lt: to } }, orderBy: { createdAt: "asc" }, select: { id: true, createdAt: true, currency: true, patientId: true, invoice: { select: { invoiceNumber: true } }, allocations: { select: { method: true, amount: true } } } }),
    ]);
    // G01 S15 (W420): the money that left through a completed refund belongs on the cash side of the file (decided in the month, else requested in it).
    const refunds = await this.prisma.billingRefund.findMany({
      where: { tenantId, clinicId: clinic.id, status: "COMPLETED", OR: [{ decidedAt: { gte: from, lt: to } }, { decidedAt: null, createdAt: { gte: from, lt: to } }] },
      orderBy: { createdAt: "asc" }, select: { id: true, createdAt: true, decidedAt: true, amount: true, currency: true, patientId: true, method: true, creditNoteId: true },
    });
    const refundNotes = await this.prisma.creditNote.findMany({ where: { tenantId, id: { in: refunds.map((r) => r.creditNoteId).filter((x): x is string => Boolean(x)) } }, select: { id: true, invoiceId: true } });
    const refundInvoices = await this.prisma.invoice.findMany({ where: { tenantId, id: { in: refundNotes.map((n) => n.invoiceId).filter((x): x is string => Boolean(x)) } }, select: { id: true, invoiceNumber: true } });
    const creditInvoices = await this.prisma.invoice.findMany({ where: { tenantId, id: { in: credits.map((c) => c.invoiceId).filter((x): x is string => Boolean(x)) } }, select: { id: true, invoiceNumber: true, vatPercentSnapshot: true } });
    const { docs, vat } = ledgerDocs(
      { orgRef: tenantId, branchRef: clinic.id },
      invoices.map((i) => ({ ...i, vatPercentSnapshot: Number(i.vatPercentSnapshot), lines: i.lines.map((l) => ({ purpose: l.purpose, amountPaid: Number(l.amountPaid), quantity: Number(l.quantity), unitPrice: l.unitPrice == null ? null : Number(l.unitPrice), discountPercent: Number(l.discountPercent), taxPercent: Number(l.taxPercent), itemCode: l.serviceCatalogItem?.code ?? null })) })),
      credits.map((c) => { const ci = creditInvoices.find((x) => x.id === c.invoiceId); return { id: c.id, createdAt: c.createdAt, amount: Number(c.amount), currency: c.currency, patientId: c.patientId, invoiceNumber: ci?.invoiceNumber ?? null, vatPercent: ci ? Number(ci.vatPercentSnapshot) : null, reason: c.reason }; }),
      payments.map((p) => ({ id: p.id, createdAt: p.createdAt, currency: p.currency, patientId: p.patientId, invoiceNumber: p.invoice?.invoiceNumber ?? null, allocations: p.allocations.map((a) => ({ method: a.method, amount: Number(a.amount) })) })),
      refunds.map((r) => { const note = refundNotes.find((n) => n.id === r.creditNoteId); const inv = refundInvoices.find((x) => x.id === note?.invoiceId); return { id: r.id, decidedAt: r.decidedAt ?? r.createdAt, amount: Number(r.amount), currency: r.currency, patientId: r.patientId, invoiceNumber: inv?.invoiceNumber ?? null, method: r.method }; }),
    );
    const result = ledgerExport.buildExport(docs, { orgRef: tenantId, branchRef: clinic.id, month: q.month }, vat);
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: clinic.id, action: "accounts.export_downloaded", resource: "Clinic", resourceId: clinic.id, metadata: { month: q.month, format, rows: result.rows.length, problems: result.problems.length } });
    const base = `accounts-${q.month}-${clinic.id.slice(-6)}`;
    if (format === "csv") return { body: Buffer.from(result.csv, "utf8") /* the engine CSV starts with its own BOM */, contentType: "text/csv; charset=utf-8", filename: `${base}.csv`, rows: result.rows.length, problems: result.problems, totals: result.totals };
    const money = new Set(["net_amount", "vat_amount", "gross_amount"]);
    const columns: xlsxWriter.XlsxColumn[] = ledgerExport.LEDGER_EXPORT_COLUMNS.map((c) => ({ header: c, kind: money.has(c) ? "number" : c === "doc_date" ? "date" : "text" }));
    const rows = result.rows.map((r) => ledgerExport.LEDGER_EXPORT_COLUMNS.map((c) => (money.has(c) ? Number(r[c]) : r[c])));
    const totals = Object.entries(result.totals).map(([k, t]) => [k, t.netMinor / 100, t.vatMinor / 100, t.grossMinor / 100]);
    const body = xlsxWriter.xlsxWorkbook([
      { name: "Ledger", columns, rows, freezeHeader: true, autoFilter: true },
      { name: "Totals", columns: [{ header: "currency / VAT category" }, { header: "net", kind: "number" }, { header: "vat", kind: "number" }, { header: "gross", kind: "number" }], rows: totals },
      ...(result.problems.length ? [{ name: "Problems", columns: [{ header: "problem" }], rows: result.problems.map((p) => [p]) }] : []),
    ], { title: `Accounts ${q.month}` });
    return { body, contentType: xlsxWriter.XLSX_MIME, filename: `${base}.xlsx`, rows: result.rows.length, problems: result.problems, totals: result.totals };
  }
}
