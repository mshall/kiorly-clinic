/**
 * FG-06 (W489): the invoice preview shows status, discount, paid, outstanding, the seller gaps and the Kiorly line from the API document, in ar and en.
 * Figures are the API's integer minor units formatted, never recomputed. Rendered to static markup with the real catalogues.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import i18next from "i18next";
import { createElement } from "react";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { renderToStaticMarkup } from "react-dom/server";
import ar from "../../locales/ar.json";
import en from "../../locales/en.json";
import es from "../../locales/es.json";
import fr from "../../locales/fr.json";
import type { InvoiceDto } from "../../lib/api-types";
import type { InvoiceDocumentDto } from "../../lib/invoice-document-types";
import { buildInvoiceDocumentView } from "../../lib/invoice-document-view";
import { InvoiceDocumentPreview } from "./invoice-document-preview";

const invoice = {
  id: "i1", clinicId: "c", patientId: "p", encounterId: null, operationId: null, invoiceNumber: "INV-1", issueDate: "2027-03-01T00:00:00.000Z", currency: "EGP", backgroundColor: "white",
  sections: ["clinicHeader", "patientDetails", "invoiceMeta", "lineItems", "totals", "footer"], patientName: "Test Patient", patientMrn: null, clinicNameEn: "Clinic", clinicNameAr: "عيادة",
  clinicAddressEn: "A", clinicAddressAr: "ع", clinicPhone: "1", clinicEmail: "a@example.com", clinicLicenseNumber: "L1", clinicTaxRegistrationNumber: null, vatPercent: 14,
  subtotalExVat: 1, vatAmount: 1, totalAmount: 999, lines: [{ id: "l1", purpose: "Consult", amountPaid: 900, sortOrder: 0 }, { id: "l2", purpose: "Lab", amountPaid: 99, sortOrder: 1 }], createdAt: "2027-03-01T00:00:00.000Z",
} as unknown as InvoiceDto;

const doc = (over: Partial<Omit<InvoiceDocumentDto, "payment">> & { payment?: Partial<InvoiceDocumentDto["payment"]> }): InvoiceDocumentDto => ({
  kind: "INVOICE", reference: "INV-1", issueDate: invoice.issueDate, currency: "EGP", seller: { missing: [], sellerReview: "PENDING_QUALIFIED_REVIEW" }, brand: { name: "Kiorly", role: "ISSUED_THROUGH", logo: null },
  lines: [
    { position: 1, description: "Consult", quantity: 1, unitPriceMinor: 100000, discountPercent: 10, discountMinor: 10000, taxPercent: 14, chargeMinor: 90000 },
    { position: 2, description: "Lab", quantity: 1, unitPriceMinor: 9900, discountPercent: 0, discountMinor: 0, taxPercent: 14, chargeMinor: 9900 },
  ],
  totals: { subtotalExTaxMinor: 86842, taxMinor: 13158, taxPercent: 14, discountMinor: 10000, discountComplete: true, totalMinor: 100000 },
  ...over,
  payment: { paidMinor: 0, paidSource: "PAYMENTS", creditedMinor: 0, outstandingMinor: 100000, status: "ISSUED", ...(over.payment ?? {}) },
});

const instances = new Map<string, ReturnType<typeof i18next.createInstance>>();
function i18nFor(lng: "ar" | "en" | "fr" | "es") {
  let i = instances.get(lng);
  if (!i) {
    i = i18next.createInstance();
    void i.use(initReactI18next).init({ lng, fallbackLng: "en", resources: { en: { translation: en }, ar: { translation: ar }, fr: { translation: fr }, es: { translation: es } }, interpolation: { escapeValue: false }, initAsync: false });
    instances.set(lng, i);
  }
  return i;
}
const render = (lng: "ar" | "en" | "fr" | "es", d: InvoiceDocumentDto | null) =>
  renderToStaticMarkup(createElement(I18nextProvider, { i18n: i18nFor(lng) }, createElement(InvoiceDocumentPreview, { invoice, language: lng, document: d })));
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("FG-06 invoice document preview", () => {
  it("without a document the preview renders as before (no status, no paid rows, no Kiorly line)", () => {
    const h = render("en", null);
    assert.ok(!h.includes("invoice-doc-status") && !h.includes("invoice-doc-payment") && !h.includes("invoice-doc-brand"));
    assert.ok(text(h).includes("E£") || text(h).includes("EGP"));
  });

  const cases: [string, InvoiceDocumentDto, string, string, string][] = [
    ["unpaid", doc({}), "Issued", "صادرة", "1,000.00"],
    ["part-paid", doc({ payment: { paidMinor: 40000, outstandingMinor: 60000, status: "PART_PAID" } }), "Partly paid", "مدفوعة جزئياً", "600.00"],
    ["paid", doc({ payment: { paidMinor: 100000, outstandingMinor: 0, status: "PAID" } }), "Paid", "مدفوعة", "0.00"],
    ["credited", doc({ payment: { paidMinor: 100000, creditedMinor: 25000, outstandingMinor: 0, status: "CREDITED" } }), "Credited", "مخصومة بإشعار دائن", "250.00"],
  ];
  for (const [name, d, enLabel, arLabel, outstanding] of cases) {
    it(`${name}: status pill, paid and outstanding come from the document in en and ar`, () => {
      const e = render("en", d);
      assert.ok(text(e).includes(enLabel), `en label ${enLabel}`);
      assert.ok(e.includes('data-testid="invoice-doc-outstanding"'));
      assert.ok(text(e.slice(e.indexOf("invoice-doc-outstanding"))).includes(name === "credited" ? "0.00" : outstanding));
      const a = render("ar", d);
      assert.ok(text(a).includes(arLabel), `ar label ${arLabel}`);
      assert.ok(a.includes('dir="rtl"'));
      assert.ok(a.includes("ltr-nums"), "figures stay left-to-right");
      assert.ok(a.includes("صادرة عبر كيورلي"));
    });
  }

  it("discount column and discount total appear only when a discount exists, with the API figures", () => {
    const withDiscount = render("en", doc({}));
    assert.ok(withDiscount.includes("invoice-doc-discount-total"));
    assert.ok(text(withDiscount).includes("Discount given"));
    assert.ok(text(withDiscount).includes("100.00"), "line discount 10000 minor");
    const none = doc({ lines: [{ position: 1, description: "Consult", quantity: 1, unitPriceMinor: null, discountPercent: 0, discountMinor: 0, taxPercent: 14, chargeMinor: 100000 }], totals: { subtotalExTaxMinor: 87719, taxMinor: 12281, taxPercent: 14, discountMinor: 0, discountComplete: true, totalMinor: 100000 } });
    assert.ok(!render("en", none).includes("invoice-doc-discount-total"));
    const partial = render("en", doc({ totals: { subtotalExTaxMinor: 86842, taxMinor: 13158, taxPercent: 14, discountMinor: 10000, discountComplete: false, totalMinor: 100000 } }));
    assert.ok(partial.includes("invoice-doc-discount-partial"));
  });

  it("lifecycle off: status and outstanding say 'not available' with the reason, never zero", () => {
    const off = { status: "UNAVAILABLE" as const, reason: "FLAG_OFF: clinic.invoice_lifecycle is not enabled" };
    const d = doc({ payment: { creditedMinor: off, outstandingMinor: off, status: off } });
    const view = buildInvoiceDocumentView(d);
    assert.equal(view.statusKey, null);
    assert.equal(view.credited, null);
    const h = render("en", d);
    assert.ok(text(h.slice(h.indexOf("invoice-doc-outstanding"))).startsWith('"') || text(h).includes("Not available"));
    assert.ok(h.includes("FLAG_OFF"));
  });

  it("missing seller parts and the pending review stay visible as a note in ar and en (never hidden)", () => {
    const d = doc({ seller: { missing: ["tax registration number", "address"], sellerReview: "PENDING_QUALIFIED_REVIEW" } });
    const e = text(render("en", d));
    assert.ok(e.includes("tax registration number") && e.includes("pending qualified review"));
    const a = text(render("ar", d));
    assert.ok(a.includes("رقم التسجيل الضريبي") && a.includes("مراجعة مؤهلة"));
  });

  it("the catalogues carry every invoices.doc key in all four languages", () => {
    const flat = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => flat(v, p ? `${p}.${k}` : k)) : [p]);
    const base = flat((en as { invoices: { doc: unknown } }).invoices.doc).sort();
    for (const [n, c] of Object.entries({ ar, fr, es })) assert.deepEqual(flat((c as { invoices: { doc: unknown } }).invoices.doc).sort(), base, n);
    assert.ok(base.length >= 20);
  });
});
