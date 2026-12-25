import { ledgerExport } from "@kiorly/engines";
import { lineChargeMinor } from "../invoices/invoice-lifecycle.contract";

/**
 * CM10 (clinic.accountant_export): builds the engines ledger documents for one branch and month from the clinic's own rows. Invoices use the line charge
 * (VAT-inclusive prices, CM07 rule) at the invoice's VAT snapshot; credit notes are negative at their invoice's rate; payments are receipts outside VAT,
 * one per payment method. Customer reference is the MRN snapshot (else the patient id): never a name. The export is a file for the organisation's
 * accountant; nothing is submitted to any authority (ADR-011).
 */
export type ExportInvoice = {
  invoiceNumber: string; issueDate: Date; currency: string; vatPercentSnapshot: number; patientId: string; patientMrn: string | null; clinicTaxRegistrationNumber: string | null;
  lines: { purpose: string; amountPaid: number; quantity: number; unitPrice: number | null; discountPercent: number; taxPercent: number; itemCode: string | null }[];
};
export type ExportCredit = { id: string; createdAt: Date; amount: number; currency: string; patientId: string; invoiceNumber: string | null; vatPercent: number | null; reason: string };
export type ExportPayment = { id: string; createdAt: Date; currency: string; patientId: string; invoiceNumber: string | null; allocations: { method: string; amount: number }[] };

/** A completed cash refund: the money that left the drawer or the card. Negative, outside VAT, names the invoice it relates to (G01 S15, W420). */
export type ExportRefund = { id: string; decidedAt: Date; amount: number; currency: string; patientId: string; invoiceNumber: string | null; method: string };

export const OUTSIDE_VAT = "OUTSIDE_VAT";
const vatCode = (percent: number) => `VAT_${Math.round(percent * 100)}`;
const day = (d: Date) => d.toISOString().slice(0, 10);
const minor = (n: number) => Math.round(n * 100);

export function ledgerDocs(org: { orgRef: string; branchRef: string }, inv: ExportInvoice[], credits: ExportCredit[], payments: ExportPayment[], refunds: ExportRefund[] = []): { docs: ledgerExport.LedgerDoc[]; vat: ledgerExport.VatConfig } {
  const rates = new Set<number>();
  const docs: ledgerExport.LedgerDoc[] = [];
  for (const i of inv) {
    rates.add(i.vatPercentSnapshot);
    docs.push({
      product: "CLINIC", ...org, docType: "INVOICE", docNo: i.invoiceNumber, docDate: day(i.issueDate), customerRef: i.patientMrn ?? i.patientId, currency: i.currency, exponent: 2,
      ...(i.clinicTaxRegistrationNumber ? { orgTaxNo: i.clinicTaxRegistrationNumber } : {}),
      lines: i.lines.map((l, n) => ({ lineNo: n + 1, itemCode: l.itemCode ?? "SERVICE", description: l.purpose, quantity: l.quantity, amountMinor: lineChargeMinor(l), vatCategory: vatCode(i.vatPercentSnapshot) })),
    });
  }
  for (const c of credits) {
    const rate = c.vatPercent ?? 0;
    rates.add(rate);
    docs.push({ product: "CLINIC", ...org, docType: "CREDIT_NOTE", docNo: `CN-${c.id.slice(-8).toUpperCase()}`, docDate: day(c.createdAt), customerRef: c.patientId, currency: c.currency, exponent: 2, ...(c.invoiceNumber ? { relatedDocNo: c.invoiceNumber } : {}), lines: [{ lineNo: 1, itemCode: "CREDIT", description: "Credit note", quantity: 1, amountMinor: minor(c.amount), vatCategory: vatCode(rate) }] });
  }
  for (const p of payments) {
    const byMethod = new Map<string, number>();
    for (const a of p.allocations) byMethod.set(a.method, (byMethod.get(a.method) ?? 0) + minor(a.amount));
    for (const [method, amount] of byMethod) {
      docs.push({ product: "CLINIC", ...org, docType: "RECEIPT", docNo: `RC-${p.id.slice(-8).toUpperCase()}-${method}`, docDate: day(p.createdAt), customerRef: p.patientId, currency: p.currency, exponent: 2, paymentMethod: method, ...(p.invoiceNumber ? { relatedDocNo: p.invoiceNumber } : {}), lines: [{ lineNo: 1, itemCode: "PAYMENT", description: "Payment received", quantity: 1, amountMinor: amount, vatCategory: OUTSIDE_VAT }] });
    }
  }
  for (const r of refunds) {
    docs.push({ product: "CLINIC", ...org, docType: "REFUND", docNo: `RF-${r.id.slice(-8).toUpperCase()}`, docDate: day(r.decidedAt), customerRef: r.patientId, currency: r.currency, exponent: 2, paymentMethod: r.method, ...(r.invoiceNumber ? { relatedDocNo: r.invoiceNumber } : {}), lines: [{ lineNo: 1, itemCode: "REFUND", description: "Refund paid", quantity: 1, amountMinor: minor(r.amount), vatCategory: OUTSIDE_VAT }] });
  }
  const categories: ledgerExport.VatCategory[] = [...rates].sort((a, b) => a - b).map((r) => ({ code: vatCode(r), rateBps: Math.round(r * 100), label: `VAT ${r}%` }));
  categories.push({ code: OUTSIDE_VAT, rateBps: 0, label: "Outside the scope of VAT (payment)" });
  return { docs, vat: { categories, pricesIncludeVat: true, rounding: "LINE" } };
}
