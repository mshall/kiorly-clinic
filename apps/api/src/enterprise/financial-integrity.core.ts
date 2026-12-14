/**
 * Enterprise Wave 1 — financial integrity helpers (pure, no I/O).
 * Invoice settlement uses the same outstanding rule as Kiorly Pay collections.
 */
import { outstandingMinor, type InvoiceForMatch } from "../billing/pay/pay-collections";
import {
  balanceDueMinor,
  monthlyImpactByCurrency,
  monthlyImpactMinor,
  netRecovered,
  summarizeRecovery,
  type MoneyByCurrency,
  type ReconciliationStatus,
  type RecoveryEvent,
  type RecoverySummary,
} from "../ops-depth/recovery-queue.core";

export { balanceDueMinor, monthlyImpactByCurrency, monthlyImpactMinor, netRecovered, summarizeRecovery };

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

export type RecoveryNetAndDue = {
  /** Confirmed totals per currency (conflicted transactions excluded). Never summed across currencies. */
  netRecoveredByCurrency: MoneyByCurrency;
  openDueByCurrency: MoneyByCurrency;
  /** Single-currency convenience; null when more than one currency is present. */
  netRecoveredMinor: number | null;
  openDueMinor: number | null;
  reconciliationStatus: ReconciliationStatus;
  /** False while any conflict / pending reconciliation exists. */
  finalized: boolean;
  summary: RecoverySummary;
};

function singleCurrency(m: MoneyByCurrency, other: MoneyByCurrency): number | null {
  const keys = new Set([...Object.keys(m), ...Object.keys(other)]);
  if (keys.size > 1) return null;
  const k = [...keys][0];
  return k === undefined ? 0 : (m[k] ?? 0);
}

/**
 * Collected AND outstanding both come from the same authoritative fold (summarizeRecovery),
 * so arrival order cannot make them disagree.
 */
export function recoveryNetAndDue(events: readonly RecoveryEvent[]): RecoveryNetAndDue {
  const summary = summarizeRecovery(events);
  const { netRecoveredByCurrency, openDueByCurrency } = summary.confirmed;
  return {
    netRecoveredByCurrency,
    openDueByCurrency,
    netRecoveredMinor: singleCurrency(netRecoveredByCurrency, openDueByCurrency),
    openDueMinor: singleCurrency(openDueByCurrency, netRecoveredByCurrency),
    reconciliationStatus: summary.reconciliationStatus,
    finalized: summary.finalized,
    summary,
  };
}
