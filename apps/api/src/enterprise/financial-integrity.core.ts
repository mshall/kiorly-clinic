/**
 * Enterprise Wave 1 — financial integrity helpers (pure, no I/O).
 * Invoice settlement uses the same outstanding rule as Kiorly Pay collections.
 * R01–R04: one authoritative fold for collected + due; currency-aware; obligation-only receivables.
 * P0.03/P0.04: equal-version divergent deliveries quarantine; postable currency gate (EGP/AED).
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
  const collectedMinor = paymentChunksMinor.reduce((s, p) => {
    const next = s + p;
    if (!Number.isSafeInteger(next)) {
      throw Object.assign(new Error("UNSAFE_INTEGER_MINOR:collectedMinor"), {
        code: "UNSAFE_INTEGER_MINOR",
        field: "collectedMinor",
        value: next,
      });
    }
    return next;
  }, 0);
  return { collectedMinor, outstandingMinor: Math.max(0, totalMinor - collectedMinor) };
}

export type RecoveryNetAndDue = {
  /** Scalar only when a single currency (or none); null when mixed. */
  netRecoveredMinor: number | null;
  openDueMinor: number | null;
  netRecoveredByCurrency: MoneyByCurrency;
  openDueByCurrency: MoneyByCurrency;
  reconciliationStatus: ReconciliationStatus;
  finalized: boolean;
  conflictedTransactionIds: string[];
};

function scalarOrNull(by: MoneyByCurrency): number | null {
  const keys = Object.keys(by);
  if (keys.length > 1) return null;
  if (keys.length === 0) return 0;
  return by[keys[0]!]!;
}

/**
 * Collected + outstanding from the SAME authoritative fold (order-independent).
 * Never uses arrival-order Map last-write for due amounts.
 */
export function recoveryNetAndDue(events: readonly RecoveryEvent[]): RecoveryNetAndDue {
  const summary = summarizeRecovery(events);
  // Use confirmed when consistent; when conflicts exist still expose confirmed (safe) scalars/maps
  // and surface reconciliationStatus so callers do not treat provisional as final.
  const { netRecoveredByCurrency, openDueByCurrency } = summary.confirmed;
  return {
    netRecoveredMinor: scalarOrNull(netRecoveredByCurrency),
    openDueMinor: scalarOrNull(openDueByCurrency),
    netRecoveredByCurrency,
    openDueByCurrency,
    reconciliationStatus: summary.reconciliationStatus,
    finalized: summary.finalized,
    conflictedTransactionIds: summary.conflictedTransactionIds,
  };
}
