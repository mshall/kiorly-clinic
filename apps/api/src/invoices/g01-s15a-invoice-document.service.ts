/**
 * G01 S15 co-branded invoice document: reads one invoice the viewer may already open (InvoicesService.getOne decides who may, including branch scope and
 * money visibility), adds the stored line detail, payments and credit notes, and answers the document model or a locale-aware PDF.
 * Read-only: nothing is stored, nothing is posted (an invoice is a printout, ADR-011).
 */
import { BadRequestException, Injectable, Optional } from "@nestjs/common";
import type { JwtUser } from "../auth/jwt-user";
import { buildBilingualPdf } from "../billing-platform/g01-s15a-bilingual-pdf.contract";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import {
  buildInvoiceDocument,
  invoiceDocumentSections,
  isDocumentLocale,
  type InvoiceDocument,
  type InvoiceDocumentKind,
  type InvoiceDocumentLocale,
} from "./g01-s15a-invoice-document.core";
import { INVOICE_LIFECYCLE_FLAG } from "./invoice-statement.service";
import { InvoicesService } from "./invoices.service";

@Injectable()
export class InvoiceDocumentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invoices: InvoicesService,
    @Optional() private readonly flags?: FeatureFlagsService,
  ) {}

  static parseLocale(v: string | undefined): InvoiceDocumentLocale {
    const x = (v ?? "en").trim().toLowerCase();
    if (!isDocumentLocale(x)) throw new BadRequestException("lang must be one of en, ar, fr, es");
    return x;
  }

  static parseKind(v: string | undefined): InvoiceDocumentKind {
    const x = (v ?? "invoice").trim().toLowerCase();
    if (x === "invoice") return "INVOICE";
    if (x === "receipt") return "RECEIPT";
    throw new BadRequestException("kind must be invoice or receipt");
  }

  async document(tenantId: string, viewer: JwtUser, invoiceId: string, kind: InvoiceDocumentKind = "INVOICE"): Promise<InvoiceDocument> {
    const dto = await this.invoices.getOne(tenantId, invoiceId, viewer);
    const row = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, tenantId },
      select: {
        vatPercentSnapshot: true,
        lines: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { purpose: true, quantity: true, unitPrice: true, discountPercent: true, taxPercent: true, amountPaid: true } },
        billingPayments: { orderBy: { createdAt: "asc" }, select: { createdAt: true, totalAmount: true, allocations: { select: { method: true, amount: true } } } },
      },
    });
    if (!row) throw new BadRequestException("Invoice not found");
    const credits = await this.prisma.creditNote.findMany({ where: { tenantId, invoiceId }, select: { amount: true } });
    const lifecycleOn = await this.lifecycleOn(tenantId);
    return buildInvoiceDocument(
      {
        invoiceNumber: dto.invoiceNumber,
        issueDate: dto.issueDate,
        currency: dto.currency,
        vatPercent: Number(row.vatPercentSnapshot ?? dto.vatPercent),
        seller: {
          nameEn: dto.clinicNameEn, nameAr: dto.clinicNameAr, addressEn: dto.clinicAddressEn, addressAr: dto.clinicAddressAr, phone: dto.clinicPhone, email: dto.clinicEmail,
          licenseNumber: dto.clinicLicenseNumber, taxRegistrationNumber: dto.clinicTaxRegistrationNumber,
          taxRegistrationLabelEn: dto.clinicTaxRegistrationLabelEn, taxRegistrationLabelAr: dto.clinicTaxRegistrationLabelAr, licenseLabelEn: dto.clinicLicenseLabelEn, licenseLabelAr: dto.clinicLicenseLabelAr,
        },
        buyer: { name: dto.patientName, mrn: dto.patientMrn },
        lines: row.lines.map((l) => ({ purpose: l.purpose, quantity: Number(l.quantity), unitPrice: l.unitPrice === null ? null : Number(l.unitPrice), discountPercent: Number(l.discountPercent), taxPercent: Number(l.taxPercent), amountPaid: Number(l.amountPaid) })),
        payments: row.billingPayments.map((p) => ({ paidAt: p.createdAt.toISOString(), totalAmount: Number(p.totalAmount), methods: p.allocations.map((a) => ({ method: String(a.method), amount: Number(a.amount) })) })),
        creditNotes: credits.map((c) => Number(c.amount)),
        lifecycleOn,
      },
      kind,
    );
  }

  async pdf(tenantId: string, viewer: JwtUser, invoiceId: string, locale: InvoiceDocumentLocale, kind: InvoiceDocumentKind): Promise<{ pdf: Buffer; filename: string }> {
    const doc = await this.document(tenantId, viewer, invoiceId, kind);
    const dto = await this.invoices.getOne(tenantId, invoiceId, viewer);
    const labels = locale === "ar"
      ? { taxReg: dto.clinicTaxRegistrationLabelAr, license: dto.clinicLicenseLabelAr }
      : { taxReg: dto.clinicTaxRegistrationLabelEn, license: dto.clinicLicenseLabelEn };
    const safe = doc.reference.replace(/[^A-Za-z0-9._-]/g, "_");
    return { pdf: buildBilingualPdf(invoiceDocumentSections(doc, locale, locale === "ar" || locale === "en" ? labels : undefined)), filename: `${kind === "RECEIPT" ? "receipt" : "invoice"}-${safe}-${locale}.pdf` };
  }

  private async lifecycleOn(tenantId: string): Promise<boolean> {
    if (!this.flags) return true;
    const res = await this.flags.evaluate(tenantId, INVOICE_LIFECYCLE_FLAG);
    return res.effective || res.source === "plan";
  }
}
