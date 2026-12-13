/**
 * Final Product Depth Wave 1 (FD05): Clinic Financial Intelligence read-model.
 * Pure mapping over already-authoritative invoice/payment facts + @kiorly/engines businessMetrics.
 * Not a ledger. Not statutory accounts. Not net profit. HTTP/UI stays behind a future Launch-locked flag.
 */
import { businessMetrics } from "@kiorly/engines";

const toMinor = (n: number | { toString(): string }): number => Math.round(Number(n.toString()) * 100);

export type FiInvoiceInput = {
  currency: string;
  /** Sum of line amountPaid (major units) — VAT-inclusive clinic convention. */
  totalMajor: number;
  issueDate: Date;
};

export type FiPaymentInput = {
  currency: string;
  totalAmountMajor: number;
  createdAt: Date;
};

export type FiOpenBalanceInput = {
  currency: string;
  /** Remaining patient/payer balance in major units (>0). */
  balanceMajor: number;
  dueDate: Date;
  payerClass?: string;
};

export type ClinicFiSnapshotInput = {
  orgRef: string;
  branchRef?: string;
  currency: string;
  asOf: Date;
  /** Current comparable period invoice totals (major). */
  currentPeriodInvoices: FiInvoiceInput[];
  /** Prior comparable period invoice totals (major). */
  priorPeriodInvoices: FiInvoiceInput[];
  /** Settled collections in the current period (major). */
  currentPeriodPayments: FiPaymentInput[];
  /** Open AR items still outstanding as of asOf. */
  openBalances: FiOpenBalanceInput[];
  /** Optional direct cost for gross margin; null → incomplete. */
  directCostMajor?: number | null;
  /** 0..10000 known cost completeness. */
  costCompletenessBps?: number;
  /** Decline threshold in bps (default 10%). */
  declineThresholdBps?: number;
};

export type ClinicFiSnapshot = {
  orgRef: string;
  branchRef?: string;
  currency: string;
  asOf: string;
  disclaimer: "not_statutory_financial_statements";
  bookedVersusCash: businessMetrics.BookedVsCash;
  arAgeing: businessMetrics.ArAgeing;
  grossMargin: businessMetrics.GrossMarginResult;
  revenueDecline: businessMetrics.PeriodCompare;
  issues: businessMetrics.DetectedIssue[];
  metricIds: typeof businessMetrics.METRIC_IDS;
};

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function filterCurrency<T extends { currency: string }>(rows: T[], currency: string): T[] {
  return rows.filter((r) => r.currency === currency);
}

/**
 * Build an explainable FI snapshot. Throws on currency mix within a caller's filtered set.
 * Platform SaaS rows must never be passed in (caller responsibility; use businessMetrics.excludePlatformRevenue upstream).
 */
export function buildClinicFiSnapshot(input: ClinicFiSnapshotInput): ClinicFiSnapshot {
  const currency = input.currency;
  const asOf = isoDay(input.asOf);
  const detectedAt = input.asOf.toISOString();
  const currentInv = filterCurrency(input.currentPeriodInvoices, currency);
  const priorInv = filterCurrency(input.priorPeriodInvoices, currency);
  const payments = filterCurrency(input.currentPeriodPayments, currency);
  const open = filterCurrency(input.openBalances, currency);

  const bookedVersusCash = businessMetrics.bookedVersusCash({
    bookedInvoiceTotalsMinor: currentInv.map((i) => toMinor(i.totalMajor)),
    settledPaymentsMinor: payments.map((p) => toMinor(p.totalAmountMajor)),
    currency,
  });

  const arAgeing = businessMetrics.ageReceivables(
    open.map((o) => ({
      balanceMinor: toMinor(o.balanceMajor),
      currency,
      dueDate: isoDay(o.dueDate),
      payerClass: o.payerClass,
    })),
    asOf,
    currency,
  );

  const bookedMinor = bookedVersusCash.bookedRevenueMinor;
  const costCompletenessBps = input.costCompletenessBps ?? (input.directCostMajor == null ? 0 : 10_000);
  const grossMargin = businessMetrics.grossMargin({
    revenueMinor: bookedMinor,
    directCostMinor: input.directCostMajor == null ? null : toMinor(input.directCostMajor),
    costCompletenessBps,
    currency,
  });

  const priorBookedMinor = priorInv.map((i) => toMinor(i.totalMajor)).reduce((a, b) => a + b, 0);
  const revenueDecline = businessMetrics.revenueDecline({
    currentBookedMinor: bookedMinor,
    priorBookedMinor,
    currency,
    thresholdBps: input.declineThresholdBps,
  });

  const issues: businessMetrics.DetectedIssue[] = [];
  if (revenueDecline.breached) {
    issues.push(
      businessMetrics.detectIssue({
        issueId: `fi_rev_decline_${input.orgRef}_${asOf}`,
        category: "financial",
        severity: "P0",
        ruleId: "BP.FIN.REV_DECLINE",
        orgRef: input.orgRef,
        branchRef: input.branchRef,
        detectedAt,
        metricId: businessMetrics.METRIC_IDS.REV_BOOKED,
        currentValue: revenueDecline.currentMinor,
        expectedOrThreshold: revenueDecline.priorMinor,
        evidence: [
          `currentBookedMinor=${revenueDecline.currentMinor}`,
          `priorBookedMinor=${revenueDecline.priorMinor}`,
          `declineBps=${revenueDecline.declineBps}`,
        ],
        estimatedImpactMinor: Math.max(0, -revenueDecline.deltaMinor),
        currency,
        requiresApproval: true,
      }),
    );
  }
  if (arAgeing.buckets["90_PLUS"] > 0) {
    issues.push(
      businessMetrics.detectIssue({
        issueId: `fi_ar_90_${input.orgRef}_${asOf}`,
        category: "financial",
        severity: "P0",
        ruleId: "BP.FIN.AR_GROWTH",
        orgRef: input.orgRef,
        branchRef: input.branchRef,
        detectedAt,
        metricId: businessMetrics.METRIC_IDS.AR_OUTSTANDING,
        currentValue: arAgeing.buckets["90_PLUS"],
        evidence: [
          `ar_0_30=${arAgeing.buckets["0_30"]}`,
          `ar_31_60=${arAgeing.buckets["31_60"]}`,
          `ar_61_90=${arAgeing.buckets["61_90"]}`,
          `ar_90_plus=${arAgeing.buckets["90_PLUS"]}`,
        ],
        estimatedImpactMinor: arAgeing.buckets["90_PLUS"],
        currency,
        requiresApproval: true,
      }),
    );
  }

  return {
    orgRef: input.orgRef,
    branchRef: input.branchRef,
    currency,
    asOf,
    disclaimer: "not_statutory_financial_statements",
    bookedVersusCash,
    arAgeing,
    grossMargin,
    revenueDecline,
    issues,
    metricIds: businessMetrics.METRIC_IDS,
  };
}

export { toMinor as fiMajorToMinor };
