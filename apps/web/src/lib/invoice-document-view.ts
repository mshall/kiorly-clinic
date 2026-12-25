/**
 * FG-06 (W489): pure view model of the invoice document preview. It decides WHICH blocks the preview shows and with which i18n keys; every figure is
 * taken from the API document as is (integer minor units), never recomputed. Node-testable, no React.
 */
import type { InvoiceDocumentDto, InvoiceDocumentStatus, InvoiceDocumentUnavailable } from "@/lib/invoice-document-types";

export type MoneyCell = { kind: "money"; minor: number } | { kind: "unavailable"; reason: string };

export interface InvoiceDocumentView {
  /** i18n key suffix under `invoices.doc.status.*`, or null when the API could not state a status (lifecycle off). */
  statusKey: InvoiceDocumentStatus | null;
  statusUnavailable: boolean;
  /** The discount column and the discount total row appear only when some line carries a discount. */
  showDiscount: boolean;
  /** False when a discounted line has no unit price: the preview says so instead of hiding the gap. */
  discountComplete: boolean;
  lineDiscounts: (number | null)[];
  totals: { subtotalExTax: MoneyCell; tax: MoneyCell; discount: MoneyCell | null; total: MoneyCell; taxPercent: number };
  paid: MoneyCell;
  credited: MoneyCell | null;
  outstanding: MoneyCell;
  /** Legal gaps stay visible (R036 is human-held): the missing seller parts and the pending review note. */
  sellerMissing: string[];
  sellerReviewPending: boolean;
  /** Receipt-style invoices: the paid figure comes from the invoice lines, not from recorded payments. */
  paidFromLines: boolean;
}

const isUnavailable = (v: unknown): v is InvoiceDocumentUnavailable => typeof v === "object" && v !== null && (v as { status?: string }).status === "UNAVAILABLE";
const cell = (v: number | InvoiceDocumentUnavailable): MoneyCell => (isUnavailable(v) ? { kind: "unavailable", reason: v.reason } : { kind: "money", minor: v });
const money = (minor: number): MoneyCell => ({ kind: "money", minor });

export function buildInvoiceDocumentView(doc: InvoiceDocumentDto): InvoiceDocumentView {
  const showDiscount = doc.totals.discountMinor > 0 || doc.lines.some((l) => l.discountPercent > 0);
  const credited = cell(doc.payment.creditedMinor);
  return {
    statusKey: isUnavailable(doc.payment.status) ? null : doc.payment.status,
    statusUnavailable: isUnavailable(doc.payment.status),
    showDiscount,
    discountComplete: doc.totals.discountComplete,
    lineDiscounts: doc.lines.map((l) => l.discountMinor),
    totals: {
      subtotalExTax: money(doc.totals.subtotalExTaxMinor),
      tax: money(doc.totals.taxMinor),
      discount: showDiscount ? money(doc.totals.discountMinor) : null,
      total: money(doc.totals.totalMinor),
      taxPercent: doc.totals.taxPercent,
    },
    paid: money(doc.payment.paidMinor),
    // Credit notes show only when there are some; when the lifecycle is off the outstanding row carries the "not available" explanation.
    credited: credited.kind === "money" && credited.minor > 0 ? credited : null,
    outstanding: cell(doc.payment.outstandingMinor),
    sellerMissing: doc.seller.missing,
    sellerReviewPending: doc.seller.sellerReview === "PENDING_QUALIFIED_REVIEW",
    paidFromLines: doc.payment.paidSource === "RECEIPT_LINES",
  };
}

/** The API names missing seller parts in English; they map to catalogue keys, an unknown part is shown as is. */
export const SELLER_MISSING_KEYS: Record<string, string> = {
  "legal name": "invoices.doc.missing.legalName",
  address: "invoices.doc.missing.address",
  "licence number": "invoices.doc.missing.licence",
  "tax registration number": "invoices.doc.missing.taxRegistration",
};
