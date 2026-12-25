/**
 * G01 S15 (rows R024-R031, R033-R035): the co-branded invoice and receipt document on REAL Postgres rows, with every figure computed by hand.
 *
 * Invoice A (EGP, tax 5% included in prices):
 *   line 1  2 x 100.00, discount 10%  -> charge 180.00, discount 20.00
 *   line 2  1 x 33.33, discount 15%   -> charge 28.33, discount 5.00   (33.33 x 0.85 = 28.3305)
 *   line 3  receipt-style 80.00 with a 20% discount and no unit price -> charge 80.00, discount unknown (listed apart)
 *   total 288.33 = subtotal 274.60 + tax 13.73; payments 100.00 cash + 88.33 card = 188.33; credit note 10.00; outstanding 90.00; PART_PAID
 * Invoice B: one receipt-style line of 300.00 with no payment record: paid 300.00 from the lines, PAID, nothing outstanding.
 * Invoice C: no tax registration number on file: the document lists it as missing instead of inventing one.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PaymentMethod, PlanKey, Prisma } from "@prisma/client";
import { buildKit, buildWorld, cleanup, snapshotFor, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { InvoiceDocumentController } from "./g01-s15a-invoice-document.controller";
import { InvoiceDocumentService } from "./g01-s15a-invoice-document.service";
import { isUnavailable } from "./g01-s15a-invoice-document.core";
import { InvoicesService } from "./invoices.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const statusOf = (e: unknown): number => (e as { getStatus?: () => number; status?: number }).getStatus?.() ?? (e as { status?: number }).status ?? 0;

describe("G01 S15 co-branded invoice document (real invoice, payment and credit-note rows)", () => {
  let w: World;
  let other: World;
  let invA = "";
  let invB = "";
  let invC = "";
  let on: InvoiceDocumentService;
  let off: InvoiceDocumentService;

  const mkInvoice = async (n: number, lines: Prisma.InvoiceLineCreateWithoutInvoiceInput[], seller: { tax: string | null; license?: string } = { tax: "TRN-419-SYN" }) =>
    prisma.invoice.create({
      data: {
        tenantId: w.tenantId, clinicId: w.clinicId, patientId: w.patient.id, invoiceNumber: `W419-${suffix}-${n}`, issueDate: new Date("2027-02-12T10:00:00.000Z"), currency: "EGP", backgroundColor: "#ffffff",
        sectionsSnapshot: [], patientName: "Test Patient", patientMrn: `MRN-${suffix}`, clinicNameEn: "Synthetic Clinic", clinicNameAr: "عيادة تجريبية", clinicAddressEn: "1 Test Street", clinicAddressAr: "١ شارع التجربة",
        clinicPhone: "+201000000419", clinicEmail: "billing@example.com", clinicLicenseNumber: seller.license ?? "L-419-SYN", clinicTaxRegistrationNumber: seller.tax, vatPercentSnapshot: 5,
        lines: { create: lines },
      },
    });

  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}d1`, { plan: PlanKey.ENTERPRISE });
    other = await buildWorld(prisma, `${suffix}d2`, { plan: PlanKey.ENTERPRISE });
    await prisma.clinicAdminScope.create({ data: { tenantId: w.tenantId, userId: w.admin.row.id, clinicId: w.clinicId } });
    const a = await mkInvoice(1, [
      { purpose: "Consultation", quantity: 2, unitPrice: 100, discountPercent: 10, taxPercent: 5, amountPaid: 180, sortOrder: 0 },
      { purpose: "Lab panel", quantity: 1, unitPrice: 33.33, discountPercent: 15, taxPercent: 5, amountPaid: 28.33, sortOrder: 1 },
      { purpose: "Procedure", quantity: 1, unitPrice: null, discountPercent: 20, taxPercent: 5, amountPaid: 80, sortOrder: 2 },
    ]);
    invA = a.id;
    const pay = (total: number, method: PaymentMethod, at: string) =>
      prisma.billingPayment.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: w.patient.id, invoiceId: a.id, totalAmount: total, currency: "EGP", createdAt: new Date(at), allocations: { create: [{ method, amount: total }] } } });
    await pay(100, PaymentMethod.CASH, "2027-02-12T11:00:00.000Z");
    await pay(88.33, PaymentMethod.CARD, "2027-02-13T11:00:00.000Z");
    await prisma.creditNote.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: w.patient.id, invoiceId: a.id, amount: 10, currency: "EGP", reason: "synthetic" } });
    invB = (await mkInvoice(2, [{ purpose: "Visit", quantity: 1, unitPrice: null, discountPercent: 0, taxPercent: 5, amountPaid: 300, sortOrder: 0 }])).id;
    invC = (await mkInvoice(3, [{ purpose: "Visit", quantity: 1, unitPrice: null, discountPercent: 0, taxPercent: 5, amountPaid: 50, sortOrder: 0 }], { tax: null })).id;
    const invoices = new InvoicesService(p, {} as never);
    on = new InvoiceDocumentService(p, invoices, (await buildKit(prisma, snapshotFor({ gates: { "clinic.invoice_lifecycle": true } }))).flags);
    off = new InvoiceDocumentService(p, invoices, (await buildKit(prisma, snapshotFor({ off: ["clinic.invoice_lifecycle"] }))).flags);
  });

  after(async () => {
    await cleanup(prisma, w.tenantId);
    await cleanup(prisma, other.tenantId);
    await prisma.$disconnect();
  });

  it("seller identity is the provider's own snapshot; Kiorly is named as the channel, never as the seller; the seller review stays pending", async () => {
    const d = await on.document(w.tenantId, w.admin.jwt, invA);
    assert.equal(d.kind, "INVOICE");
    assert.equal(d.seller.nameEn, "Synthetic Clinic");
    assert.equal(d.seller.nameAr, "عيادة تجريبية");
    assert.equal(d.seller.addressEn, "1 Test Street");
    assert.equal(d.seller.licenseNumber, "L-419-SYN");
    assert.equal(d.seller.taxRegistrationNumber, "TRN-419-SYN");
    assert.deepEqual(d.seller.missing, []);
    assert.equal(d.seller.sellerReview, "PENDING_QUALIFIED_REVIEW");
    assert.deepEqual(d.brand, { name: "Kiorly", role: "ISSUED_THROUGH", logo: null });
    assert.notEqual(d.seller.nameEn, "Kiorly");
    assert.equal(d.reference, `W419-${suffix}-1`);
    assert.equal(d.buyer.name, "Test Patient");
    assert.equal(d.currency, "EGP");
    const c = await on.document(w.tenantId, w.admin.jwt, invC);
    assert.deepEqual(c.seller.missing, ["tax registration number"], "a missing identity part is listed, never invented");
    assert.equal(c.seller.taxRegistrationNumber, null);
  });

  it("itemization, discount, tax, total, paid, outstanding and status equal the hand totals (lifecycle on)", async () => {
    const d = await on.document(w.tenantId, w.admin.jwt, invA);
    assert.deepEqual(d.lines.map((l) => [l.position, l.description, l.quantity, l.unitPriceMinor, l.discountPercent, l.discountMinor, l.chargeMinor]), [
      [1, "Consultation", 2, 10000, 10, 2000, 18000],
      [2, "Lab panel", 1, 3333, 15, 500, 2833],
      [3, "Procedure", 1, null, 20, null, 8000],
    ]);
    assert.deepEqual(d.totals, { subtotalExTaxMinor: 27460, taxPercent: 5, taxMinor: 1373, discountMinor: 2500, discountComplete: false, totalMinor: 28833 });
    assert.equal(d.totals.subtotalExTaxMinor + d.totals.taxMinor, d.totals.totalMinor, "subtotal + tax = total to the cent");
    assert.equal(d.lines.reduce((s, l) => s + l.chargeMinor, 0), d.totals.totalMinor, "lines add up to the total to the cent");
    assert.deepEqual(d.payment, { paidMinor: 18833, paidSource: "PAYMENTS", creditedMinor: 1000, outstandingMinor: 9000, status: "PART_PAID" });
    assert.equal(d.totals.totalMinor - 18833 - 1000, 9000);
    assert.equal(d.notes.pricesIncludeTax, true);
    const b = await on.document(w.tenantId, w.admin.jwt, invB);
    assert.deepEqual(b.payment, { paidMinor: 30000, paidSource: "RECEIPT_LINES", creditedMinor: 0, outstandingMinor: 0, status: "PAID" });
    assert.deepEqual(b.totals.discountMinor, 0);
    assert.equal(b.totals.discountComplete, true);
  });

  it("with the lifecycle off, paid is still shown but status, credited and outstanding are UNAVAILABLE with a reason and never zero", async () => {
    const d = await off.document(w.tenantId, w.admin.jwt, invA);
    assert.equal(d.payment.paidMinor, 18833);
    for (const v of [d.payment.creditedMinor, d.payment.outstandingMinor, d.payment.status]) {
      assert.ok(isUnavailable(v));
      assert.match((v as { reason: string }).reason, /^FLAG_OFF: clinic\.invoice_lifecycle/);
    }
    assert.equal(d.totals.totalMinor, 28833, "the totals do not depend on the flag");
    const rows = JSON.stringify((await off.document(w.tenantId, w.admin.jwt, invB)).payment);
    assert.ok(!/"outstandingMinor":0/.test(rows), "unavailable is not 0");
  });

  it("receipt: lists the recorded payments with their methods and the amount received; a receipt-style invoice falls back to its lines", async () => {
    const r = await on.document(w.tenantId, w.admin.jwt, invA, "RECEIPT");
    assert.equal(r.kind, "RECEIPT");
    assert.deepEqual(r.receipts.map((x) => [x.paidAt.slice(0, 10), x.amountMinor, x.methods]), [
      ["2027-02-12", 10000, [{ method: "CASH", amountMinor: 10000 }]],
      ["2027-02-13", 8833, [{ method: "CARD", amountMinor: 8833 }]],
    ]);
    assert.equal(r.payment.paidMinor, 18833);
    assert.equal(r.reference, `W419-${suffix}-1`, "the receipt carries the invoice reference");
    const rb = await on.document(w.tenantId, w.admin.jwt, invB, "RECEIPT");
    assert.deepEqual(rb.receipts, []);
    assert.equal(rb.payment.paidMinor, 30000);
    assert.equal(rb.payment.paidSource, "RECEIPT_LINES");
  });

  it("PDF per locale: valid file, the right title and labels, Arabic is a right-to-left section with an embedded font, fr and es use their own words", async () => {
    const latin = (b: Buffer) => b.toString("latin1");
    const en = await on.pdf(w.tenantId, w.admin.jwt, invA, "en", "INVOICE");
    assert.ok(latin(en.pdf).startsWith("%PDF-") && latin(en.pdf).trimEnd().endsWith("%%EOF"));
    assert.equal(en.filename, `invoice-W419-${suffix}-1-en.pdf`);
    const enText = latin(en.pdf);
    for (const s of ["Invoice W419-", "Issued through Kiorly", "Synthetic Clinic", "L-419-SYN", "TRN-419-SYN", "Outstanding", "Partly paid", "90.00 EGP", "288.33 EGP", "13.73 EGP", "Prices include tax."]) assert.ok(enText.includes(s), `en PDF shows ${s}`);
    const fr = latin((await on.pdf(w.tenantId, w.admin.jwt, invA, "fr", "INVOICE")).pdf);
    for (const s of ["Facture W419-", "Reste", "Partiellement pay", "Les prix incluent"]) assert.ok(fr.includes(s), `fr PDF shows ${s}`);
    const es = latin((await on.pdf(w.tenantId, w.admin.jwt, invA, "es", "INVOICE")).pdf);
    for (const s of ["Factura W419-", "Pendiente", "Pago parcial", "Los precios incluyen"]) assert.ok(es.includes(s), `es PDF shows ${s}`);
    const ar = await on.pdf(w.tenantId, w.admin.jwt, invA, "ar", "INVOICE");
    assert.ok(latin(ar.pdf).includes("/FontFile2"), "the Arabic PDF embeds an Arabic font");
    assert.ok(!latin(ar.pdf).includes("Issued through Kiorly"), "the Arabic PDF carries Arabic labels, not the English ones");
    const rcpt = latin((await on.pdf(w.tenantId, w.admin.jwt, invA, "en", "RECEIPT")).pdf);
    for (const s of ["Receipt W419-", "Receipt for invoice", "Amount received", "188.33 EGP"]) assert.ok(rcpt.includes(s), `receipt PDF shows ${s}`);
    const off1 = latin((await off.pdf(w.tenantId, w.admin.jwt, invA, "en", "INVOICE")).pdf);
    assert.ok(off1.includes("Not available"), "an unavailable figure is worded, not shown as a number");
  });

  it("access: another organisation's invoice is 404, an unknown language or kind is 400, and the controller streams a PDF with a file name", async () => {
    await assert.rejects(on.document(other.tenantId, other.admin.jwt, invA), (e: unknown) => statusOf(e) === 404);
    await assert.rejects(on.document(w.tenantId, w.admin.jwt, "does-not-exist"), (e: unknown) => statusOf(e) === 404);
    assert.throws(() => InvoiceDocumentService.parseLocale("de"), (e: unknown) => statusOf(e) === 400);
    assert.throws(() => InvoiceDocumentService.parseKind("quote"), (e: unknown) => statusOf(e) === 400);
    assert.equal(InvoiceDocumentService.parseLocale(undefined), "en");
    const ctl = new InvoiceDocumentController(on);
    const body = await ctl.document(w.admin.jwt, invA, "receipt");
    assert.equal(body.kind, "RECEIPT");
    const file = await ctl.pdf(w.admin.jwt, invA, "ar", undefined);
    assert.equal(file.getHeaders().type, "application/pdf");
    assert.match(String(file.getHeaders().disposition), /invoice-W419-\d+-1-ar\.pdf/);
  });
});
