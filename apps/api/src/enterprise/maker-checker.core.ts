/**
 * P1.18 — maker-checker thresholds (pure). No self-approval; material edit invalidates approval.
 */

export type MoneyAction = "REFUND" | "WRITE_OFF" | "EXCEPTIONAL_DISCOUNT" | "STOCK_VARIANCE" | "PATIENT_MERGE" | "BULK_EXPORT";

export type ApprovalRequest = {
  id: string;
  action: MoneyAction;
  amountMinor: number;
  currency: string;
  branchId: string;
  makerUserId: string;
  payloadHash: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "INVALIDATED";
  checkerUserId?: string;
  reason?: string;
};

export type ThresholdPolicy = {
  currency: string;
  /** Amounts at or above require a different checker. */
  requireCheckerAtMinor: Partial<Record<MoneyAction, number>>;
};

export function requiresChecker(policy: ThresholdPolicy, action: MoneyAction, amountMinor: number, currency: string): boolean {
  if (currency !== policy.currency) return true; // unknown currency → fail closed to checker
  const threshold = policy.requireCheckerAtMinor[action];
  if (threshold == null) return true;
  return amountMinor >= threshold;
}

export function approve(req: ApprovalRequest, checkerUserId: string): ApprovalRequest {
  if (req.status !== "PENDING") {
    throw Object.assign(new Error("NOT_PENDING"), { code: "NOT_PENDING" });
  }
  if (checkerUserId === req.makerUserId) {
    throw Object.assign(new Error("SELF_APPROVAL_FORBIDDEN"), { code: "SELF_APPROVAL_FORBIDDEN" });
  }
  return { ...req, status: "APPROVED", checkerUserId };
}

export function invalidateOnMaterialEdit(req: ApprovalRequest, newPayloadHash: string): ApprovalRequest {
  if (newPayloadHash === req.payloadHash) return req;
  if (req.status === "APPROVED" || req.status === "PENDING") {
    return { ...req, status: "INVALIDATED", payloadHash: newPayloadHash, checkerUserId: undefined };
  }
  return { ...req, payloadHash: newPayloadHash };
}
