/**
 * V5 FIN-05 wiring: per-clinic overpayment policy applied at payment recording (pure, no I/O).
 * Clinic choices map onto the FIN-05 core policies (`enterprise/overpayment.core.ts`):
 *   REJECT            -> PREVENT           refuse before anything is recorded (the legacy behaviour)
 *   CREDIT_ON_ACCOUNT -> UNAPPLIED_CREDIT  apply the balance, the excess becomes patient credit on account
 *   REFUND_PENDING    -> CAPTURED          money was received; the excess waits for an approved refund
 * Amounts are major units at the API edge and integer minor units inside the core (EGP and AED, 2 decimals).
 */
import { type OverpaymentPolicy, planPayment, type PaymentPlan } from "../enterprise/overpayment.core";

export const OVERPAYMENT_FLAG = "clinic.overpayment_policy_v1";

export const CLINIC_OVERPAYMENT_POLICIES = ["REJECT", "CREDIT_ON_ACCOUNT", "REFUND_PENDING"] as const;
export type ClinicOverpaymentPolicy = (typeof CLINIC_OVERPAYMENT_POLICIES)[number];

export const OVERPAYMENT_STATUS = { OPEN: "OPEN", RESOLVED: "RESOLVED" } as const;
export type OverpaymentResolutionAction = "APPLY" | "REFUND";

const CORE_POLICY: Record<ClinicOverpaymentPolicy, OverpaymentPolicy> = {
  REJECT: "PREVENT",
  CREDIT_ON_ACCOUNT: "UNAPPLIED_CREDIT",
  REFUND_PENDING: "CAPTURED",
};

export function parseOverpaymentPolicy(v: unknown): ClinicOverpaymentPolicy | null {
  const s = typeof v === "string" ? v.trim().toUpperCase() : "";
  return (CLINIC_OVERPAYMENT_POLICIES as readonly string[]).includes(s) ? (s as ClinicOverpaymentPolicy) : null;
}

/** With the flag OFF every clinic behaves as REJECT, whatever its stored choice. A stored unknown value also fails closed to REJECT. */
export function effectiveOverpaymentPolicy(flagOn: boolean, stored: unknown): ClinicOverpaymentPolicy {
  if (!flagOn) return "REJECT";
  return parseOverpaymentPolicy(stored) ?? "REJECT";
}

export const toMinor = (major: number): number => Math.round(major * 100);
export const fromMinor = (minor: number): number => minor / 100;

export type OverpaymentSplit =
  | { ok: true; excess: false; appliedAmount: number; excessAmount: 0 }
  | {
      ok: true;
      excess: true;
      policy: Exclude<ClinicOverpaymentPolicy, "REJECT">;
      appliedAmount: number;
      excessAmount: number;
      plan: PaymentPlan;
    }
  | { ok: false; code: "OVERPAYMENT_PREVENTED" | "OVERPAYMENT_CURRENCY_UNSUPPORTED" | "OVERPAYMENT_INVALID"; excessAmount: number };

/**
 * Splits `received` against `outstanding` for one currency under the effective policy.
 * No excess: nothing changes. Excess under REJECT: refused with an explicit code, nothing recorded.
 */
export function splitOverpayment(i: {
  currency: string;
  outstanding: number;
  received: number;
  paymentId: string;
  policy: ClinicOverpaymentPolicy;
  nowMs: number;
  owner: string;
}): OverpaymentSplit {
  const receivedMinor = toMinor(i.received);
  const outstandingMinor = toMinor(i.outstanding);
  if (receivedMinor <= outstandingMinor) return { ok: true, excess: false, appliedAmount: i.received, excessAmount: 0 };
  const excessAmount = fromMinor(receivedMinor - outstandingMinor);
  if (i.policy === "REJECT") return { ok: false, code: "OVERPAYMENT_PREVENTED", excessAmount };
  const plan = planPayment({
    currency: i.currency,
    outstandingMinor,
    receivedMinor,
    paymentId: i.paymentId,
    policy: CORE_POLICY[i.policy],
    nowMs: i.nowMs,
    owner: i.owner,
  });
  if (!plan.ok) {
    return { ok: false, code: plan.code === "CURRENCY_UNSUPPORTED" || plan.code === "CURRENCY_REQUIRED" ? "OVERPAYMENT_CURRENCY_UNSUPPORTED" : "OVERPAYMENT_INVALID", excessAmount };
  }
  return { ok: true, excess: true, policy: i.policy, appliedAmount: fromMinor(plan.appliedMinor), excessAmount: fromMinor(plan.excessMinor), plan };
}

/**
 * Revenue is posted only for the applied part of a payment; the excess is a liability, not revenue.
 * Walks the allocations in order and returns, per allocation, how much of it is revenue.
 */
export function revenuePerAllocation(allocationAmounts: readonly number[], appliedAmount: number): number[] {
  let left = toMinor(appliedAmount);
  return allocationAmounts.map((a) => {
    const take = Math.min(toMinor(a), left);
    left -= take;
    return fromMinor(take);
  });
}

export type ResolveInput = {
  row: { status: string; resolution: string | null; resolvedBy: string | null; owner: string };
  action: OverpaymentResolutionAction;
  approvedBy: string;
  approverCanApprove: boolean;
};
export type ResolveOutcome =
  | { ok: true; replay: boolean }
  | { ok: false; code: "APPROVER_NOT_AUTHORISED" | "DISTINCT_APPROVER_REQUIRED" | "ALREADY_RESOLVED_DIFFERENTLY" | "ACTION_INVALID" };

/** Same rules as the FIN-05 core `resolveExcess`: replay returns the original, a different action is refused, approver is not the owner. */
export function decideResolution(i: ResolveInput): ResolveOutcome {
  if (i.action !== "APPLY" && i.action !== "REFUND") return { ok: false, code: "ACTION_INVALID" };
  if (i.row.status === OVERPAYMENT_STATUS.RESOLVED) {
    return i.row.resolution === i.action ? { ok: true, replay: true } : { ok: false, code: "ALREADY_RESOLVED_DIFFERENTLY" };
  }
  if (!i.approverCanApprove) return { ok: false, code: "APPROVER_NOT_AUTHORISED" };
  if (!i.approvedBy || i.approvedBy === i.row.owner) return { ok: false, code: "DISTINCT_APPROVER_REQUIRED" };
  return { ok: true, replay: false };
}

export type OverpaymentSummary = Record<string, { creditOnAccount: number; refundPending: number; count: number }>;

/** Per-currency totals of OPEN overpayment rows. Currencies are never added together. */
export function summarizeOverpayments(
  rows: readonly { currency: string; policy: string; status: string; excessAmount: number }[],
): OverpaymentSummary {
  const out: OverpaymentSummary = {};
  for (const r of rows) {
    if (r.status !== OVERPAYMENT_STATUS.OPEN) continue;
    const cur = (out[r.currency] ??= { creditOnAccount: 0, refundPending: 0, count: 0 });
    const m = toMinor(r.excessAmount);
    if (r.policy === "CREDIT_ON_ACCOUNT") cur.creditOnAccount = fromMinor(toMinor(cur.creditOnAccount) + m);
    else if (r.policy === "REFUND_PENDING") cur.refundPending = fromMinor(toMinor(cur.refundPending) + m);
    cur.count += 1;
  }
  return out;
}
