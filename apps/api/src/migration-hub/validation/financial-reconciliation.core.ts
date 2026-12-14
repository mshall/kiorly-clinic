/**
 * Invoice / payment totals reconciliation. Never fabricates amounts.
 */

export type MoneyBucket = { currency: string; amountMinor: number };

export type FinancialSide = {
  invoices: MoneyBucket[];
  payments: MoneyBucket[];
};

export type FinancialReconcileCheck = {
  name: string;
  ok: boolean;
  expected: unknown;
  actual: unknown;
};

export type FinancialReconcileResult = {
  ok: boolean;
  checks: FinancialReconcileCheck[];
  /** Critical failures that block completion. */
  criticalFailures: number;
};

function sumByCurrency(items: MoneyBucket[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    if (!item.currency || !Number.isFinite(item.amountMinor)) {
      throw new Error("financial_amounts_must_be_provided");
    }
    out[item.currency] = (out[item.currency] ?? 0) + Math.trunc(item.amountMinor);
  }
  return out;
}

function norm(r: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v !== 0).sort());
}

/**
 * Compares source vs target invoice/payment totals. Missing sides fail closed — never invent zeros to pass.
 */
export function reconcileFinancials(source: FinancialSide, target: FinancialSide): FinancialReconcileResult {
  const checks: FinancialReconcileCheck[] = [];
  let criticalFailures = 0;

  try {
    const srcInv = norm(sumByCurrency(source.invoices));
    const tgtInv = norm(sumByCurrency(target.invoices));
    const invOk = JSON.stringify(srcInv) === JSON.stringify(tgtInv);
    checks.push({ name: "invoice_totals", ok: invOk, expected: srcInv, actual: tgtInv });
    if (!invOk) criticalFailures += 1;

    const srcPay = norm(sumByCurrency(source.payments));
    const tgtPay = norm(sumByCurrency(target.payments));
    const payOk = JSON.stringify(srcPay) === JSON.stringify(tgtPay);
    checks.push({ name: "payment_totals", ok: payOk, expected: srcPay, actual: tgtPay });
    if (!payOk) criticalFailures += 1;
  } catch (e) {
    checks.push({
      name: "financial_input_integrity",
      ok: false,
      expected: "finite_currency_amounts",
      actual: e instanceof Error ? e.message : "invalid",
    });
    criticalFailures += 1;
  }

  return { ok: criticalFailures === 0, checks, criticalFailures };
}
