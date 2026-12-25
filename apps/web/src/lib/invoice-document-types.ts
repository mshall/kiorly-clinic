/**
 * Mirror of the read model returned by `GET /invoices/:id/document` (API `g01-s15a-invoice-document.core.ts`, G01 S15). Amounts are integer minor
 * units. The web formats these figures and never recomputes them. `UNAVAILABLE` means the API refused to state a figure (with a reason): it is shown
 * as "not available", never as zero.
 */
export type InvoiceDocumentStatus = "ISSUED" | "PART_PAID" | "PAID" | "OVERPAID" | "CREDITED";

export interface InvoiceDocumentUnavailable {
  status: "UNAVAILABLE";
  reason: string;
}

export interface InvoiceDocumentDto {
  kind: "INVOICE" | "RECEIPT";
  reference: string;
  issueDate: string;
  currency: string;
  seller: {
    missing: string[];
    sellerReview: "PENDING_QUALIFIED_REVIEW";
  };
  brand: { name: "Kiorly"; role: "ISSUED_THROUGH"; logo: null };
  lines: {
    position: number;
    description: string;
    quantity: number;
    unitPriceMinor: number | null;
    discountPercent: number;
    discountMinor: number | null;
    taxPercent: number;
    chargeMinor: number;
  }[];
  totals: {
    subtotalExTaxMinor: number;
    taxPercent: number;
    taxMinor: number;
    discountMinor: number;
    discountComplete: boolean;
    totalMinor: number;
  };
  payment: {
    paidMinor: number;
    paidSource: "PAYMENTS" | "RECEIPT_LINES";
    creditedMinor: number | InvoiceDocumentUnavailable;
    outstandingMinor: number | InvoiceDocumentUnavailable;
    status: InvoiceDocumentStatus | InvoiceDocumentUnavailable;
  };
}
