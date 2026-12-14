/**
 * Enterprise refund-threshold enforcement (pure). The organization's published `refundAmountMinor` policy
 * (resolved by `policy-resolution.core`) may only TIGHTEN the market-pack refund approval threshold, never loosen it:
 * the effective threshold is the lower of the two. Money in `BillingRefund` is in major units; policies are in minor units.
 */

const THREE_DECIMAL_CURRENCIES = new Set(["KWD", "BHD", "OMR", "JOD", "TND", "LYD", "IQD"]);
const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW", "VND", "CLP", "XAF", "XOF", "UGX"]);

/** Number of minor units in one major unit (100 for EGP/SAR/AED/USD, 1000 for KWD, 1 for JPY). */
export function minorUnitsPerMajor(currency: string | null | undefined): number {
  const c = (currency ?? "").trim().toUpperCase();
  if (THREE_DECIMAL_CURRENCIES.has(c)) return 1000;
  if (ZERO_DECIMAL_CURRENCIES.has(c)) return 1;
  return 100;
}

export type RefundThresholdSource = "market" | "enterprise_policy";

export type EffectiveRefundThreshold = {
  /** Major units: refunds strictly above this need an approver. */
  threshold: number;
  source: RefundThresholdSource;
  /** The enterprise policy value in major units when one applied (even if the market value was lower). */
  policyThreshold: number | null;
};

export function effectiveRefundThreshold(
  marketThresholdMajor: number,
  policyRefundAmountMinor: number | null | undefined,
  currency: string | null | undefined,
): EffectiveRefundThreshold {
  if (policyRefundAmountMinor == null || !Number.isFinite(policyRefundAmountMinor) || policyRefundAmountMinor < 0) {
    return { threshold: marketThresholdMajor, source: "market", policyThreshold: null };
  }
  const policyMajor = policyRefundAmountMinor / minorUnitsPerMajor(currency);
  if (policyMajor < marketThresholdMajor) {
    return { threshold: policyMajor, source: "enterprise_policy", policyThreshold: policyMajor };
  }
  return { threshold: marketThresholdMajor, source: "market", policyThreshold: policyMajor };
}
