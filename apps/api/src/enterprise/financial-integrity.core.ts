/**
 * Enterprise Wave 1 — financial integrity helpers (pure, no I/O).
 * Invoice settlement uses the same outstanding rule as Kiorly Pay collections.
 */
import { outstandingMinor, type InvoiceForMatch } from "../billing/pay/pay-collections";
import { balanceDueMinor, monthlyImpactMinor, netRecovered, type RecoveryEvent } from "../ops-depth/recovery-queue.core";

export { balanceDueMinor, monthlyImpactMinor, netRecovered };

export type SyntheticInvoice = Pick<InvoiceForMatch, "lines" | "billingPayments">;

export function invoiceOutstandingMinor(invoice: SyntheticInvoice): number {
  return outstandingMinor(invoice);
}

export function invoiceFromParts(totalMajor: number, paymentMajors: readonly number[]): SyntheticInvoice {
  return {
    lines: [{ amountPaid: { toString: () => String(totalMajor) } }],
    billingPayments: paymentMajors.map((amount) => ({ totalAmount: { toString: () => String(amount) } })),
  };
}

/**
 * Sum of payment chunks is order-independent; outstanding hits zero only when sum equals invoice total.
 */
export function settleInvoiceOrderIndependent(
  totalMinor: number,
  paymentChunksMinor: readonly number[],
): { collectedMinor: number; outstandingMinor: number } {
  const collectedMinor = paymentChunksMinor.reduce((s, p) => s + p, 0);
  return { collectedMinor, outstandingMinor: Math.max(0, totalMinor - collectedMinor) };
}

export function recoveryNetAndDue(events: readonly RecoveryEvent[]): { netRecoveredMinor: number; openDueMinor: number } {
  const netRecoveredMinor = monthlyImpactMinor(events);
  const openDueMinor = [...new Map(events.map((e) => [e.transactionId, e])).values()].reduce(
    (s, e) => s + balanceDueMinor(e),
    0,
  );
  return { netRecoveredMinor, openDueMinor };
}