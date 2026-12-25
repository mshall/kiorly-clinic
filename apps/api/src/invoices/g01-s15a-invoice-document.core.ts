/**
 * G01 S15 co-branded invoice document, pure core (no database, no clock). It turns what the invoice already stores into one document model and into the
 * rows of a locale-aware PDF:
 *
 *  - seller: the provider's own legal identity as snapshotted on the invoice at issue time (names, address, licence, tax registration). Missing parts are
 *    listed, never invented. Whether the identity and the local invoice rules are right is a qualified-reviewer decision (`sellerReview`), not a code check.
 *  - brand: a Kiorly line ("issued through Kiorly") next to the provider's identity. The provider stays the seller; Kiorly is never named as the seller.
 *  - lines: description, quantity, unit price, discount, tax split; totals: subtotal, discount, tax, total (VAT-inclusive prices, as everywhere in the product).
 *  - payment: paid always (today's receipt semantics); credited, outstanding and status only when the invoice lifecycle is on, otherwise they are
 *    UNAVAILABLE with a reason and never shown as zero.
 *  - reference: the invoice number. A receipt lists the payments recorded against the invoice.
 *
 * All amounts are integer minor units until formatting. Prices are VAT-inclusive; the line tax percent only splits the amount for printing (see invoice-lifecycle).
 */
import type { PdfRow, PdfSection } from "../billing-platform/g01-s15a-bilingual-pdf.contract";
import { computeInvoiceState, lineChargeMinor, type InvoiceStatus, type LineInput } from "./invoice-lifecycle";
import { receiptDiscountMinor } from "../common/line-discount.contract";

export const INVOICE_DOCUMENT_LOCALES = ["en", "ar", "fr", "es"] as const;
export type InvoiceDocumentLocale = (typeof INVOICE_DOCUMENT_LOCALES)[number];
export type InvoiceDocumentKind = "INVOICE" | "RECEIPT";

export const isDocumentLocale = (v: string): v is InvoiceDocumentLocale => (INVOICE_DOCUMENT_LOCALES as readonly string[]).includes(v);

export interface InvoiceDocumentInput {
  invoiceNumber: string;
  issueDate: string;
  currency: string;
  vatPercent: number;
  seller: {
    nameEn: string; nameAr: string; addressEn: string; addressAr: string; phone: string; email: string; licenseNumber: string; taxRegistrationNumber: string | null;
    taxRegistrationLabelEn?: string; taxRegistrationLabelAr?: string; licenseLabelEn?: string; licenseLabelAr?: string;
  };
  buyer: { name: string; mrn: string | null };
  lines: { purpose: string; quantity: number; unitPrice: number | null; discountPercent: number; taxPercent: number; amountPaid: number }[];
  payments: { paidAt: string; totalAmount: number; methods: { method: string; amount: number }[] }[];
  /** Credit note amounts. Used only when `lifecycleOn`. */
  creditNotes: number[];
  /** `clinic.invoice_lifecycle` is on for this organisation: status, credited and outstanding may be shown. */
  lifecycleOn: boolean;
}

export interface InvoiceDocumentLine {
  position: number;
  description: string;
  quantity: number;
  unitPriceMinor: number | null;
  discountPercent: number;
  /** Null when the discount cannot be known (the line has a discount percent but no unit price). */
  discountMinor: number | null;
  taxPercent: number;
  chargeMinor: number;
}

export interface Unavailable {
  status: "UNAVAILABLE";
  reason: string;
}

export interface InvoiceDocument {
  kind: InvoiceDocumentKind;
  reference: string;
  issueDate: string;
  currency: string;
  seller: {
    nameEn: string; nameAr: string; addressEn: string; addressAr: string; phone: string; email: string; licenseNumber: string; taxRegistrationNumber: string | null;
    missing: string[];
    /** Whether the seller identity and the local invoice requirements were checked by qualified reviewers. The code cannot decide this. */
    sellerReview: "PENDING_QUALIFIED_REVIEW";
  };
  brand: { name: "Kiorly"; role: "ISSUED_THROUGH"; logo: null };
  buyer: { name: string; mrn: string | null };
  lines: InvoiceDocumentLine[];
  totals: {
    subtotalExTaxMinor: number;
    taxPercent: number;
    taxMinor: number;
    /** Sum of the known line discounts. `discountComplete` is false when a discounted line has no unit price. */
    discountMinor: number;
    discountComplete: boolean;
    totalMinor: number;
  };
  payment: {
    paidMinor: number;
    paidSource: "PAYMENTS" | "RECEIPT_LINES";
    creditedMinor: number | Unavailable;
    outstandingMinor: number | Unavailable;
    status: InvoiceStatus | Unavailable;
  };
  receipts: { paidAt: string; amountMinor: number; methods: { method: string; amountMinor: number }[] }[];
  /** Print reminders that depend on the document kind. */
  notes: { pricesIncludeTax: true };
}

const toMinor = (n: number) => Math.round(n * 100);
const LIFECYCLE_OFF: Unavailable = { status: "UNAVAILABLE", reason: "FLAG_OFF: clinic.invoice_lifecycle is not enabled for this organisation" };

export const isUnavailable = (v: unknown): v is Unavailable => typeof v === "object" && v !== null && (v as { status?: string }).status === "UNAVAILABLE";

export function buildInvoiceDocument(input: InvoiceDocumentInput, kind: InvoiceDocumentKind = "INVOICE"): InvoiceDocument {
  const lineInputs: LineInput[] = input.lines.map((l) => ({ amountPaid: l.amountPaid, quantity: l.quantity, unitPrice: l.unitPrice, discountPercent: l.discountPercent, taxPercent: l.taxPercent }));
  const state = computeInvoiceState({
    lines: lineInputs,
    paymentAllocations: input.payments.flatMap((p) => p.methods.map((m) => m.amount)),
    creditNotes: input.lifecycleOn ? input.creditNotes : [],
  });
  let discountMinor = 0;
  let discountComplete = true;
  const lines: InvoiceDocumentLine[] = input.lines.map((l, i) => {
    const chargeMinor = lineChargeMinor(lineInputs[i]!);
    let d: number | null = 0;
    if (l.discountPercent > 0) {
      if (l.unitPrice === null) {
        const rd = receiptDiscountMinor(l.amountPaid, l.discountPercent);
        if (rd === null) { d = null; discountComplete = false; } else d = rd;
      } else d = toMinor(l.quantity * l.unitPrice) - chargeMinor;
    }
    if (d !== null) discountMinor += d;
    return { position: i + 1, description: l.purpose, quantity: l.quantity, unitPriceMinor: l.unitPrice === null ? null : toMinor(l.unitPrice), discountPercent: l.discountPercent, discountMinor: d, taxPercent: l.taxPercent, chargeMinor };
  });
  const totalMinor = state.chargedMinor;
  const rate = input.vatPercent / 100;
  const subtotalExTaxMinor = rate <= 0 ? totalMinor : Math.round(totalMinor / (1 + rate));
  const s = input.seller;
  const missing = [
    ...(s.nameEn.trim() || s.nameAr.trim() ? [] : ["legal name"]),
    ...(s.addressEn.trim() || s.addressAr.trim() ? [] : ["address"]),
    ...(s.licenseNumber.trim() ? [] : ["licence number"]),
    ...(s.taxRegistrationNumber?.trim() ? [] : ["tax registration number"]),
  ];
  return {
    kind,
    reference: input.invoiceNumber,
    issueDate: input.issueDate,
    currency: input.currency,
    seller: {
      nameEn: s.nameEn, nameAr: s.nameAr, addressEn: s.addressEn, addressAr: s.addressAr, phone: s.phone, email: s.email, licenseNumber: s.licenseNumber,
      taxRegistrationNumber: s.taxRegistrationNumber?.trim() ? s.taxRegistrationNumber : null, missing, sellerReview: "PENDING_QUALIFIED_REVIEW",
    },
    brand: { name: "Kiorly", role: "ISSUED_THROUGH", logo: null },
    buyer: input.buyer,
    lines,
    totals: { subtotalExTaxMinor, taxPercent: input.vatPercent, taxMinor: totalMinor - subtotalExTaxMinor, discountMinor, discountComplete, totalMinor },
    payment: {
      paidMinor: state.paidMinor,
      paidSource: state.paidSource,
      creditedMinor: input.lifecycleOn ? state.creditedMinor : LIFECYCLE_OFF,
      outstandingMinor: input.lifecycleOn ? state.balanceMinor : LIFECYCLE_OFF,
      status: input.lifecycleOn ? state.status : LIFECYCLE_OFF,
    },
    receipts: input.payments.map((p) => ({ paidAt: p.paidAt, amountMinor: p.methods.reduce((sum, m) => sum + toMinor(m.amount), 0), methods: p.methods.map((m) => ({ method: m.method, amountMinor: toMinor(m.amount) })) })),
    notes: { pricesIncludeTax: true },
  };
}

type Labels = {
  invoice: string; receipt: string; issuedThrough: string; number: string; date: string; currency: string; seller: string; license: string; taxReg: string; patient: string; mrn: string;
  item: string; qty: string; unit: string; discount: string; tax: string; amount: string; subtotal: string; discountTotal: string; taxTotal: string; total: string; paid: string; credited: string;
  outstanding: string; status: string; unavailable: string; pricesIncludeTax: string; discountPartial: string; payments: string; receiptFor: string; amountReceived: string; receiptFromLines: string;
  statuses: Record<InvoiceStatus, string>;
};

export const INVOICE_LABELS: Record<InvoiceDocumentLocale, Labels> = {
  en: {
    invoice: "Invoice", receipt: "Receipt", issuedThrough: "Issued through Kiorly", number: "Invoice no.", date: "Date", currency: "Currency", seller: "Issued by", license: "Facility licence no.",
    taxReg: "Tax registration no.", patient: "Patient", mrn: "File no.", item: "Item", qty: "Qty", unit: "Unit price", discount: "Discount", tax: "Tax", amount: "Amount", subtotal: "Subtotal (excl. tax)",
    discountTotal: "Discount given", taxTotal: "Tax", total: "Total (incl. tax)", paid: "Paid", credited: "Credited", outstanding: "Outstanding", status: "Status", unavailable: "Not available",
    pricesIncludeTax: "Prices include tax.", discountPartial: "Some discounts have no unit price and are not itemised.", payments: "Payments received", receiptFor: "Receipt for invoice", amountReceived: "Amount received",
    receiptFromLines: "Amount paid as recorded on the invoice lines.",
    statuses: { ISSUED: "Issued", PART_PAID: "Partly paid", PAID: "Paid", OVERPAID: "Overpaid", CREDITED: "Credited" },
  },
  ar: {
    invoice: "فاتورة", receipt: "إيصال", issuedThrough: "صادرة عبر كيورلي", number: "رقم الفاتورة", date: "التاريخ", currency: "العملة", seller: "الجهة المصدرة", license: "رقم ترخيص المنشأة",
    taxReg: "رقم التسجيل الضريبي", patient: "المريض", mrn: "رقم الملف", item: "البند", qty: "الكمية", unit: "سعر الوحدة", discount: "الخصم", tax: "الضريبة", amount: "المبلغ", subtotal: "المجموع قبل الضريبة",
    discountTotal: "إجمالي الخصم", taxTotal: "الضريبة", total: "الإجمالي شامل الضريبة", paid: "المدفوع", credited: "الإشعارات الدائنة", outstanding: "المتبقي", status: "الحالة", unavailable: "غير متاح",
    pricesIncludeTax: "الأسعار شاملة الضريبة.", discountPartial: "بعض الخصومات بلا سعر وحدة ولم تُفصَّل.", payments: "المدفوعات المستلمة", receiptFor: "إيصال للفاتورة", amountReceived: "المبلغ المستلم",
    receiptFromLines: "المبلغ المدفوع كما سُجّل في بنود الفاتورة.",
    statuses: { ISSUED: "صادرة", PART_PAID: "مدفوعة جزئياً", PAID: "مدفوعة", OVERPAID: "مدفوعة بزيادة", CREDITED: "مخصومة بإشعار دائن" },
  },
  fr: {
    invoice: "Facture", receipt: "Reçu", issuedThrough: "Émise via Kiorly", number: "N° de facture", date: "Date", currency: "Devise", seller: "Émise par", license: "N° d'agrément de l'établissement",
    taxReg: "N° d'immatriculation fiscale", patient: "Patient", mrn: "N° de dossier", item: "Désignation", qty: "Qté", unit: "Prix unitaire", discount: "Remise", tax: "Taxe", amount: "Montant", subtotal: "Sous-total (hors taxe)",
    discountTotal: "Remise accordée", taxTotal: "Taxe", total: "Total (taxe incluse)", paid: "Payé", credited: "Avoirs", outstanding: "Reste à payer", status: "Statut", unavailable: "Non disponible",
    pricesIncludeTax: "Les prix incluent la taxe.", discountPartial: "Certaines remises n'ont pas de prix unitaire et ne sont pas détaillées.", payments: "Paiements reçus", receiptFor: "Reçu pour la facture", amountReceived: "Montant reçu",
    receiptFromLines: "Montant payé tel qu'enregistré sur les lignes de la facture.",
    statuses: { ISSUED: "Émise", PART_PAID: "Partiellement payée", PAID: "Payée", OVERPAID: "Trop-perçu", CREDITED: "Créditée" },
  },
  es: {
    invoice: "Factura", receipt: "Recibo", issuedThrough: "Emitida a través de Kiorly", number: "N.º de factura", date: "Fecha", currency: "Moneda", seller: "Emitida por", license: "N.º de licencia del centro",
    taxReg: "N.º de registro fiscal", patient: "Paciente", mrn: "N.º de historia", item: "Concepto", qty: "Cant.", unit: "Precio unitario", discount: "Descuento", tax: "Impuesto", amount: "Importe", subtotal: "Subtotal (sin impuesto)",
    discountTotal: "Descuento aplicado", taxTotal: "Impuesto", total: "Total (impuesto incluido)", paid: "Pagado", credited: "Notas de crédito", outstanding: "Pendiente", status: "Estado", unavailable: "No disponible",
    pricesIncludeTax: "Los precios incluyen impuesto.", discountPartial: "Algunos descuentos no tienen precio unitario y no se detallan.", payments: "Pagos recibidos", receiptFor: "Recibo de la factura", amountReceived: "Importe recibido",
    receiptFromLines: "Importe pagado según las líneas de la factura.",
    statuses: { ISSUED: "Emitida", PART_PAID: "Pago parcial", PAID: "Pagada", OVERPAID: "Pago en exceso", CREDITED: "Abonada" },
  },
};

const LOCALE_TAG: Record<InvoiceDocumentLocale, string> = { en: "en-US", ar: "en-US", fr: "fr-FR", es: "es-ES" };

/** Amounts are formatted with Latin digits in every language so figures never change shape between the screen, the PDF and the export. */
export function formatMinor(minor: number, currency: string, locale: InvoiceDocumentLocale): string {
  const n = (minor / 100).toLocaleString(LOCALE_TAG[locale], { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n} ${currency}`;
}

const dateOf = (iso: string) => iso.slice(0, 10);

/** The rows of one locale's PDF section. RTL (Arabic) uses the Arabic names and address of the seller; every other locale uses the English ones. */
export function invoiceDocumentRows(doc: InvoiceDocument, locale: InvoiceDocumentLocale, sellerLabels?: { taxReg?: string; license?: string }): PdfRow[] {
  const L = INVOICE_LABELS[locale];
  const rtl = locale === "ar";
  const money = (m: number) => formatMinor(m, doc.currency, locale);
  const orNA = (v: number | Unavailable) => (isUnavailable(v) ? L.unavailable : money(v));
  const s = doc.seller;
  const title = doc.kind === "RECEIPT" ? L.receipt : L.invoice;
  const rows: PdfRow[] = [
    { kind: "text", text: (rtl ? s.nameAr || s.nameEn : s.nameEn || s.nameAr), size: 16, bold: true },
    { kind: "text", text: rtl ? s.addressAr || s.addressEn : s.addressEn || s.addressAr, size: 9 },
    { kind: "text", text: [s.phone, s.email].filter(Boolean).join("  |  "), size: 9 },
    { kind: "pair", label: sellerLabels?.license ?? L.license, value: s.licenseNumber || L.unavailable, size: 9 },
    ...(s.taxRegistrationNumber ? [{ kind: "pair" as const, label: sellerLabels?.taxReg ?? L.taxReg, value: s.taxRegistrationNumber, size: 9 }] : []),
    { kind: "text", text: L.issuedThrough, size: 8 },
    { kind: "rule" },
    { kind: "text", text: `${title} ${doc.reference}`, size: 14, bold: true },
    { kind: "pair", label: L.date, value: dateOf(doc.issueDate) },
    { kind: "pair", label: L.patient, value: doc.buyer.name },
    ...(doc.buyer.mrn ? [{ kind: "pair" as const, label: L.mrn, value: doc.buyer.mrn }] : []),
    { kind: "rule" },
  ];
  if (doc.kind === "INVOICE") {
    rows.push({ kind: "columns", cells: [L.item, L.qty, L.unit, L.discount, L.tax, L.amount], widths: [5, 1, 2, 2, 1, 2], size: 9, bold: true });
    for (const l of doc.lines) {
      rows.push({
        kind: "columns",
        cells: [
          l.description,
          String(l.quantity),
          l.unitPriceMinor === null ? "-" : money(l.unitPriceMinor),
          l.discountPercent > 0 ? `${l.discountPercent}%${l.discountMinor === null ? "" : ` (${money(l.discountMinor)})`}` : "-",
          `${doc.totals.taxPercent}%`,
          money(l.chargeMinor),
        ],
        widths: [5, 1, 2, 2, 1, 2],
        size: 9,
      });
    }
    rows.push({ kind: "rule" });
    rows.push({ kind: "pair", label: L.subtotal, value: money(doc.totals.subtotalExTaxMinor) });
    rows.push({ kind: "pair", label: `${L.taxTotal} (${doc.totals.taxPercent}%)`, value: money(doc.totals.taxMinor) });
    rows.push({ kind: "pair", label: L.discountTotal, value: money(doc.totals.discountMinor) });
    rows.push({ kind: "pair", label: L.total, value: money(doc.totals.totalMinor), bold: true });
    rows.push({ kind: "rule" });
    rows.push({ kind: "pair", label: L.paid, value: money(doc.payment.paidMinor) });
    rows.push({ kind: "pair", label: L.credited, value: orNA(doc.payment.creditedMinor) });
    rows.push({ kind: "pair", label: L.outstanding, value: orNA(doc.payment.outstandingMinor), bold: true });
    rows.push({ kind: "pair", label: L.status, value: isUnavailable(doc.payment.status) ? L.unavailable : L.statuses[doc.payment.status] });
    rows.push({ kind: "text", text: L.pricesIncludeTax, size: 8 });
    if (!doc.totals.discountComplete) rows.push({ kind: "text", text: L.discountPartial, size: 8 });
  } else {
    rows.push({ kind: "text", text: `${L.receiptFor} ${doc.reference}`, size: 11, bold: true });
    if (doc.receipts.length) {
      rows.push({ kind: "text", text: L.payments, size: 10, bold: true });
      for (const r of doc.receipts) rows.push({ kind: "pair", label: dateOf(r.paidAt), value: money(r.amountMinor) });
    } else {
      rows.push({ kind: "text", text: L.receiptFromLines, size: 9 });
    }
    rows.push({ kind: "rule" });
    rows.push({ kind: "pair", label: L.amountReceived, value: money(doc.payment.paidMinor), bold: true });
    rows.push({ kind: "pair", label: L.outstanding, value: orNA(doc.payment.outstandingMinor) });
  }
  return rows;
}

/** The PDF sections for a locale. Arabic is its own right-to-left section; every other locale is one left-to-right section. */
export function invoiceDocumentSections(doc: InvoiceDocument, locale: InvoiceDocumentLocale, sellerLabels?: { taxReg?: string; license?: string }): PdfSection[] {
  return [{ direction: locale === "ar" ? "rtl" : "ltr", rows: invoiceDocumentRows(doc, locale, sellerLabels) }];
}
