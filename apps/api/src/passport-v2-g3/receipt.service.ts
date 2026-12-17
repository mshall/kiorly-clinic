import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { QrService } from "./qr.service";
import { buildModel, computeTotals, paymentState, renderHtml, renderPdf, renderText, validateRefund, PdfFontRequired, type Paper, type ReceiptInput, type ReceiptKind, type ReceiptView } from "./receipt.core";
import type { V2Locale } from "./passport-v2-g3.constants";

const BILLING: UserRole[] = [UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR];
const id = (p: string): string => `${p}_${randomBytes(9).toString("base64url")}`;
const toMinor = (d: { toString(): string } | number | null | undefined): number => Math.round(Number((d ?? 0).toString()) * 100);

/**
 * P07. A receipt is built once from the posted invoice, payments and refunds and stored as a frozen snapshot. Rendering reads the snapshot: it cannot change an amount,
 * collect money or create access. A claim QR exists only at first issue or an explicit, audited re-issue.
 */
@Injectable()
export class ReceiptService {
  constructor(private readonly prisma: PrismaService, private readonly qr: QrService) {}
  private assertRole(u: JwtUser): void { if (!u.isTenantOwner && !hasAnyRole(u, BILLING)) throw new ForbiddenException("Not allowed"); }

  private async loadInput(tenantId: string, invoiceId: string, kind: ReceiptKind, refundId?: string): Promise<{ input: ReceiptInput; clinicId: string; sourceRef: string; invoiceNumber: string }> {
    const inv = await this.prisma.invoice.findFirst({ where: { id: invoiceId, tenantId }, include: { lines: { orderBy: { sortOrder: "asc" } }, billingPayments: { include: { allocations: true } }, clinic: true, patient: true } });
    if (!inv) throw new NotFoundException("Invoice not found");
    const payIds = inv.billingPayments.map((p) => p.id);
    const refunds = payIds.length ? await this.prisma.billingRefund.findMany({ where: { tenantId, paymentId: { in: payIds }, status: "COMPLETED" }, orderBy: { createdAt: "asc" } }) : [];
    let usedRefunds = refunds;
    let sourceRef = `invoice:${inv.id}:payment`;
    if (kind === "REFUND") {
      const r = refunds.find((x) => x.id === refundId);
      if (!r) throw new NotFoundException("Refund not found for this invoice");
      usedRefunds = refunds.filter((x) => x.createdAt <= r.createdAt);
      sourceRef = `refund:${r.id}`;
    }
    const c = inv.clinic;
    const input: ReceiptInput = {
      kind, receiptNumber: "", issuedAt: new Date().toISOString(), currency: inv.currency, vertical: "CLINIC",
      provider: { legalName: inv.clinicNameEn, legalNameAr: inv.clinicNameAr, brandName: c.nameEn, address: inv.clinicAddressEn, phone: inv.clinicPhone, email: inv.clinicEmail, licenseNumber: inv.clinicLicenseNumber, taxRegistrationNumber: inv.clinicTaxRegistrationNumber, branchId: c.id, branchName: c.nameEn, logoUrl: c.logoUrl },
      brandingPermitted: true, reference: inv.invoiceNumber,
      patient: { displayName: inv.patientName, mrn: inv.patientMrn },
      lines: inv.lines.map((l) => ({ description: l.purpose, quantity: Number(l.quantity), unitMinor: l.unitPrice ? toMinor(l.unitPrice) : toMinor(l.amountPaid) , discountMinor: 0, taxMinor: 0 })),
      payments: inv.billingPayments.flatMap((p) => p.allocations.map((a) => ({ method: a.method, amountMinor: toMinor(a.amount), at: p.createdAt.toISOString(), reference: p.id.slice(-6) }))),
      refunds: usedRefunds.map((r) => ({ amountMinor: toMinor(r.amount), at: r.createdAt.toISOString(), reference: r.id.slice(-6), reasonCode: "REFUND" })),
      supportPhone: inv.clinicPhone,
    };
    return { input, clinicId: c.id, sourceRef, invoiceNumber: inv.invoiceNumber };
  }

  /** Issue (or return the already issued) receipt. Idempotent on (invoice, kind, refund). The claim secret is returned once, here, and nowhere else. */
  async issue(tenantId: string, u: JwtUser, b: { invoiceId: string; kind?: ReceiptKind; refundId?: string }, now = new Date()) {
    this.assertRole(u);
    const kind = b.kind ?? "PAYMENT";
    if (kind === "REFUND" && !b.refundId) throw new BadRequestException({ code: "REFUND_ID_REQUIRED" });
    const { input, clinicId, sourceRef, invoiceNumber } = await this.loadInput(tenantId, b.invoiceId, kind, b.refundId);
    const existing = await this.prisma.passportV2Receipt.findFirst({ where: { tenantId, kind, sourceRef } });
    if (existing) return { receiptId: existing.id, receiptNumber: existing.receiptNumber, state: existing.state, created: false };
    const t = computeTotals(input);
    if (kind === "PAYMENT" && t.paidMinor <= 0) throw new ConflictException({ code: "NOTHING_PAID" });
    if (kind === "REFUND") {
      const before = computeTotals({ ...input, refunds: input.refunds.slice(0, -1) });
      const v = validateRefund(before, input.refunds[input.refunds.length - 1]!.amountMinor);
      if (!v.ok) throw new ConflictException({ code: `REFUND_${v.reason}` });
    }
    const count = await this.prisma.passportV2Receipt.count({ where: { tenantId, clinicId } });
    input.receiptNumber = `${kind === "REFUND" ? "RF" : "RC"}-${invoiceNumber}-${count + 1}`;
    input.issuedAt = now.toISOString();
    if (kind === "REFUND") input.originalReceiptNumber = (await this.prisma.passportV2Receipt.findFirst({ where: { tenantId, invoiceId: b.invoiceId, kind: "PAYMENT" } }))?.receiptNumber ?? null;
    const rid = id("rcp");
    let row;
    try {
      row = await this.prisma.passportV2Receipt.create({ data: { id: rid, tenantId, clinicId, invoiceId: b.invoiceId, kind, receiptNumber: input.receiptNumber, sourceRef, currency: input.currency, vertical: input.vertical, snapshot: input as never, totalMinor: t.totalMinor, paidMinor: t.paidMinor, refundedMinor: t.refundedMinor, state: paymentState(t), issuedBy: u.userId } });
    } catch (e) { if ((e as { code?: string }).code === "P2002") { const again = await this.prisma.passportV2Receipt.findFirst({ where: { tenantId, kind, sourceRef } }); if (again) return { receiptId: again.id, receiptNumber: again.receiptNumber, state: again.state, created: false }; } throw e; }
    const claim = kind === "PAYMENT" ? await this.qr.issue(tenantId, u, { type: "INVOICE", resourceRef: row.id, clinicId }, now) : null;
    return { receiptId: row.id, receiptNumber: row.receiptNumber, state: row.state, created: true, claim: claim ? { url: claim.url, expiresAt: claim.expiresAt } : null };
  }

  async get(tenantId: string, u: JwtUser, receiptId: string) {
    this.assertRole(u);
    const r = await this.prisma.passportV2Receipt.findFirst({ where: { id: receiptId, tenantId } });
    if (!r) throw new NotFoundException("Receipt not found");
    return { id: r.id, kind: r.kind, receiptNumber: r.receiptNumber, state: r.state, totalMinor: r.totalMinor, paidMinor: r.paidMinor, refundedMinor: r.refundedMinor, currency: r.currency, issuedAt: r.issuedAt, clinicId: r.clinicId };
  }

  /** Render from the stored snapshot. A print record is written first (STARTED); the same jobKey is a retry and does not count as a new copy. */
  async render(tenantId: string, u: JwtUser, receiptId: string, o: { format: "html" | "text" | "pdf"; paper: Paper; locale: V2Locale; view: ReceiptView; jobKey: string; reissueClaim?: boolean }, now = new Date()) {
    this.assertRole(u);
    const r = await this.prisma.passportV2Receipt.findFirst({ where: { id: receiptId, tenantId } });
    if (!r) throw new NotFoundException("Receipt not found");
    if (o.reissueClaim && r.kind !== "PAYMENT") throw new BadRequestException({ code: "CLAIM_ONLY_FOR_PAYMENT_RECEIPT" });
    if (o.format === "pdf" && o.paper !== "A4") throw new BadRequestException({ code: "PDF_IS_A4" });
    let print = await this.prisma.passportV2ReceiptPrint.findFirst({ where: { tenantId, jobKey: o.jobKey } });
    if (print && print.receiptId !== receiptId) throw new ConflictException({ code: "JOB_KEY_REUSED" });
    if (!print) {
      const copies = await this.prisma.passportV2ReceiptPrint.count({ where: { tenantId, receiptId } });
      try { print = await this.prisma.passportV2ReceiptPrint.create({ data: { id: id("prt"), tenantId, receiptId, paper: o.paper, channel: o.format, locale: o.locale, copyNumber: copies, status: "STARTED", jobKey: o.jobKey, claimReissued: !!o.reissueClaim, actorId: u.userId } }); }
      catch (e) { if ((e as { code?: string }).code === "P2002") print = await this.prisma.passportV2ReceiptPrint.findFirstOrThrow({ where: { tenantId, jobKey: o.jobKey } }); else throw e; }
    }
    const input = structuredClone(r.snapshot) as unknown as ReceiptInput;
    input.claimUrl = null;
    let qrSvg: string | null = null;
    if (o.reissueClaim) {
      const c = await this.qr.reissueForResource(tenantId, u, "INVOICE", r.id, r.clinicId, now);
      input.claimUrl = c.url;
      qrSvg = await QRCode.toString(c.url, { type: "svg", errorCorrectionLevel: "M", margin: 4 });
    }
    const model = buildModel(input, o.view, print.copyNumber);
    let body: string | Buffer;
    let contentType: string;
    if (o.format === "html") { body = renderHtml(model, o.locale, o.paper, qrSvg); contentType = "text/html; charset=utf-8"; }
    else if (o.format === "text") { body = renderText(model, o.locale, o.paper); contentType = "text/plain; charset=utf-8"; }
    else {
      try { body = renderPdf(model, o.locale); contentType = "application/pdf"; }
      catch (e) { if (e instanceof PdfFontRequired) throw new BadRequestException({ code: "PDF_FONT_REQUIRED", message: "Arabic PDF needs an embedded font; use the print HTML" }); throw e; }
    }
    return { body, contentType, printId: print.id, copyNumber: print.copyNumber };
  }

  async printOutcome(tenantId: string, u: JwtUser, printId: string, outcome: "COMPLETED" | "INTERRUPTED") {
    this.assertRole(u);
    const r = await this.prisma.passportV2ReceiptPrint.updateMany({ where: { id: printId, tenantId, status: "STARTED" }, data: { status: outcome, completedAt: outcome === "COMPLETED" ? new Date() : null } });
    if (r.count !== 1) throw new ConflictException({ code: "PRINT_NOT_OPEN" });
    return { printId, status: outcome };
  }
}
