import type { EnterpriseApprovalKind } from "@prisma/client";

export type ApprovalThresholdRules = {
  discountPercentThreshold?: number;
  refundAmountMinor?: number;
  purchaseOrderAmountMinor?: number;
};

export function parseApprovalThresholdRules(raw: unknown): ApprovalThresholdRules | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const out: ApprovalThresholdRules = {};
  for (const key of ["discountPercentThreshold", "refundAmountMinor", "purchaseOrderAmountMinor"] as const) {
    const v = o[key];
    if (v === undefined || v === null) continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return null;
    out[key] = v;
  }
  return Object.keys(out).length ? out : {};
}

export function approvalExceedsThreshold(
  kind: EnterpriseApprovalKind,
  amountMinor: number | null | undefined,
  discountPercent: number | null | undefined,
  rules: ApprovalThresholdRules,
): boolean {
  if (kind === "DISCOUNT") {
    const t = rules.discountPercentThreshold;
    if (t == null || discountPercent == null) return false;
    return discountPercent > t;
  }
  const t =
    kind === "REFUND"
      ? rules.refundAmountMinor
      : kind === "PURCHASE_ORDER"
        ? rules.purchaseOrderAmountMinor
        : undefined;
  if (t == null || amountMinor == null) return false;
  return amountMinor > t;
}
