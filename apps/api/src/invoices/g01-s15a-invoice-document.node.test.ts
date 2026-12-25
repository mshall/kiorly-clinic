/** G01 S15 invoice document, pure core: hand-computed expectations, no database. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  INVOICE_DOCUMENT_LOCALES,
  buildInvoiceDocument,
  formatMinor,
  invoiceDocumentRows,
  invoiceDocumentSections,
  isDocumentLocale,
  type InvoiceDocumentInput,
} from "./g01-s15a-invoice-document.core";

const input = (over: Partial<InvoiceDocumentInput> = {}): InvoiceDocumentInput => ({
  invoiceNumber: "INV-1", issueDate: "2027-02-12T10:00:00.000Z", currency: "EGP", vatPercent: 14,
  seller: { nameEn: "Synthetic Clinic", nameAr: "عيادة تجريبية", addressEn: "1 Test Street", addressAr: "١ شارع التجربة", phone: "+20100", email: "a@example.com", licenseNumber: "L-1", taxRegistrationNumber: "T-1" },
  buyer: { name: "Test Patient", mrn: "M-1" },
  lines: [{ purpose: "Visit", quantity: 1, unitPrice: 114, discountPercent: 0, taxPercent: 14, amountPaid: 114 }],
  payments: [], creditNotes: [], lifecycleOn: true, ...over,
});
const text = (rows: ReturnType<typeof invoiceDocumentRows>) => JSON.stringify(rows);

describe("G01 S15 invoice document core", () => {
  it("tax is split out of the VAT-inclusive total to the cent: 114.00 at 14% is 100.00 + 14.00", () => {
    const d = buildInvoiceDocument(input());
    assert.deepEqual(d.totals, { subtotalExTaxMinor: 10000, taxPercent: 14, taxMinor: 1400, discountMinor: 0, discountComplete: true, totalMinor: 11400 });
    const zero = buildInvoiceDocument(input({ vatPercent: 0 }));
    assert.deepEqual([zero.totals.subtotalExTaxMinor, zero.totals.taxMinor], [11400, 0]);
  });

  it("a status of an invoice with no payment record is derived from its receipt-style lines only when the lifecycle is on", () => {
    const on = buildInvoiceDocument(input({ lines: [{ purpose: "Visit", quantity: 1, unitPrice: null, discountPercent: 0, taxPercent: 0, amountPaid: 50 }] }));
    assert.deepEqual(on.payment, { paidMinor: 5000, paidSource: "RECEIPT_LINES", creditedMinor: 0, outstandingMinor: 0, status: "PAID" });
    const off = buildInvoiceDocument(input({ lifecycleOn: false }));
    assert.equal(typeof off.payment.status, "object");
    assert.equal(typeof off.payment.outstandingMinor, "object");
    assert.equal(off.payment.paidMinor, 11400);
  });

  it("an unpaid priced invoice shows the full balance; an overpayment shows a negative balance; a credit note reduces it", () => {
    const priced = { purpose: "Visit", quantity: 1, unitPrice: 200, discountPercent: 0, taxPercent: 0, amountPaid: 0 };
    assert.deepEqual(buildInvoiceDocument(input({ lines: [priced], payments: [] })).payment, { paidMinor: 0, paidSource: "RECEIPT_LINES", creditedMinor: 0, outstandingMinor: 20000, status: "ISSUED" });
    const paid = (n: number) => [{ paidAt: "2027-02-13T00:00:00.000Z", totalAmount: n, methods: [{ method: "CASH", amount: n }] }];
    assert.equal(buildInvoiceDocument(input({ lines: [priced], payments: paid(250) })).payment.outstandingMinor, -5000);
    const credited = buildInvoiceDocument(input({ lines: [priced], payments: paid(150), creditNotes: [50] })).payment;
    assert.deepEqual([credited.outstandingMinor, credited.creditedMinor, credited.status], [0, 5000, "CREDITED"]);
  });

  it("credit notes are ignored while the lifecycle is off", () => {
    const d = buildInvoiceDocument(input({ lifecycleOn: false, creditNotes: [10] }));
    assert.equal(typeof d.payment.creditedMinor, "object");
  });

  it("missing identity parts are listed, and the seller review is never claimed", () => {
    const d = buildInvoiceDocument(input({ seller: { ...input().seller, taxRegistrationNumber: "  ", licenseNumber: "", addressEn: "", addressAr: " " } }));
    assert.deepEqual(d.seller.missing, ["address", "licence number", "tax registration number"]);
    assert.equal(d.seller.taxRegistrationNumber, null);
    assert.equal(d.seller.sellerReview, "PENDING_QUALIFIED_REVIEW");
  });

  it("locales: four are supported and an unknown one is refused", () => {
    assert.deepEqual([...INVOICE_DOCUMENT_LOCALES], ["en", "ar", "fr", "es"]);
    assert.ok(isDocumentLocale("fr"));
    assert.ok(!isDocumentLocale("de"));
    assert.ok(!isDocumentLocale("EN"));
  });

  it("the Arabic section is right to left and uses the Arabic seller name and address; the others are left to right with the English ones", () => {
    const d = buildInvoiceDocument(input());
    assert.equal(invoiceDocumentSections(d, "ar")[0]!.direction, "rtl");
    for (const l of ["en", "fr", "es"] as const) assert.equal(invoiceDocumentSections(d, l)[0]!.direction, "ltr");
    assert.ok(text(invoiceDocumentRows(d, "ar")).includes("عيادة تجريبية"));
    assert.ok(!text(invoiceDocumentRows(d, "ar")).includes("Synthetic Clinic"));
    assert.ok(text(invoiceDocumentRows(d, "fr")).includes("Synthetic Clinic"));
  });

  it("every locale labels the Kiorly line, the reference and the outstanding amount; market labels override the licence and tax lines", () => {
    const d = buildInvoiceDocument(input({ lines: [{ purpose: "Visit", quantity: 1, unitPrice: 200, discountPercent: 0, taxPercent: 0, amountPaid: 0 }] }));
    const expects = { en: ["Issued through Kiorly", "Invoice INV-1", "Outstanding"], ar: ["صادرة عبر كيورلي", "فاتورة INV-1", "المتبقي"], fr: ["Émise via Kiorly", "Facture INV-1", "Reste à payer"], es: ["Emitida a través de Kiorly", "Factura INV-1", "Pendiente"] } as const;
    for (const l of INVOICE_DOCUMENT_LOCALES) for (const s of expects[l]) assert.ok(text(invoiceDocumentRows(d, l)).includes(s), `${l}: ${s}`);
    assert.ok(text(invoiceDocumentRows(d, "en", { license: "Licence (DHA)", taxReg: "TRN" })).includes("Licence (DHA)"));
  });

  it("amounts use Latin digits and two decimals in every locale", () => {
    assert.equal(formatMinor(123456, "EGP", "en"), "1,234.56 EGP");
    assert.equal(formatMinor(5, "EGP", "ar"), "0.05 EGP");
    assert.match(formatMinor(123456, "EUR", "fr"), /^1.234,56 EUR$/);
  });

  it("a discounted receipt line with net amountPaid derives its discount (FG-10) and keeps the total complete", () => {
    const d = buildInvoiceDocument(input({ lines: [{ purpose: "Visit", quantity: 1, unitPrice: null, discountPercent: 10, taxPercent: 0, amountPaid: 90 }] }));
    assert.equal(d.totals.discountComplete, true);
    assert.equal(d.lines[0]!.discountMinor, 1000);
    assert.equal(d.lines[0]!.unitPriceMinor, null, "unrecorded unit price is not fabricated on the line");
    assert.equal(d.totals.discountMinor, 1000);
    assert.ok(!text(invoiceDocumentRows(d, "en")).includes("not itemised"));
  });

  it("an un-derivable discount still makes the total partial and says so on the document", () => {
    const d = buildInvoiceDocument(input({ lines: [{ purpose: "Visit", quantity: 1, unitPrice: null, discountPercent: 100, taxPercent: 0, amountPaid: 0 }] }));
    assert.equal(d.totals.discountComplete, false);
    assert.equal(d.lines[0]!.discountMinor, null);
    assert.ok(text(invoiceDocumentRows(d, "en")).includes("not itemised"));
  });
});
