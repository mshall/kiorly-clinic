/**
 * V5 FIN-05 — overpayment policy (pure, no I/O). Money is integer minor units.
 * EGP 600 received vs 500 outstanding:
 *  - PREVENT: refuse before capture.
 *  - UNAPPLIED_CREDIT: apply 500, post 100 as unapplied-credit liability.
 *  - CAPTURED: provider already moved 600; keep full movement, route 100 to a
 *    financial exception queue (owner, age, preview, approval, compensating entry).
 * Excess is applied or returned exactly once (idempotent replay, also after branch close).
 */
export type OverpaymentPolicy = "PREVENT" | "UNAPPLIED_CREDIT" | "CAPTURED";
const CURRENCIES = new Set(["EGP", "AED"]);

export type JournalLine = { side: "DR" | "CR"; account: string; minor: number };
export type ExceptionItem = {
  id: string;
  paymentId: string;
  currency: string;
  excessMinor: number;
  owner: string;
  openedAtMs: number;
  status: "OPEN" | "RESOLVED";
  requiresApproval: true;
  adjustmentPreview: { refundMinor: number; applyToNextInvoiceMinor: number };
  compensatingEntry: { account: string; debit: string; credit: string; minor: number };
};
export type PaymentPlan = {
  ok: true;
  paymentId: string;
  currency: string;
  policy: OverpaymentPolicy;
  capturedMinor: number;
  appliedMinor: number;
  excessMinor: number;
  journal: JournalLine[];
  receipt: { appliedMinor: number; excessMinor: number; totalMinor: number; currency: string };
  exception?: ExceptionItem;
};
export type PlanError = { ok: false; code: string };

const safePos = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
const safeNonNeg = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

export function planPayment(i: {
  currency: string;
  outstandingMinor: number;
  receivedMinor: number;
  paymentId: string;
  policy: OverpaymentPolicy;
  nowMs: number;
  owner: string;
}): PaymentPlan | PlanError {
  const currency = typeof i.currency === "string" ? i.currency.trim().toUpperCase() : "";
  if (!currency) return { ok: false, code: "CURRENCY_REQUIRED" };
  if (!CURRENCIES.has(currency)) return { ok: false, code: "CURRENCY_UNSUPPORTED" };
  if (!safePos(i.receivedMinor)) return { ok: false, code: "INVALID_RECEIVED_MINOR" };
  if (!safeNonNeg(i.outstandingMinor)) return { ok: false, code: "INVALID_OUTSTANDING_MINOR" };
  if (!safeNonNeg(i.nowMs)) return { ok: false, code: "INVALID_TIME" };
  const excess = Math.max(0, i.receivedMinor - i.outstandingMinor);
  if (excess > 0 && i.policy === "PREVENT") return { ok: false, code: "OVERPAYMENT_PREVENTED" };
  const applied = i.receivedMinor - excess;
  const journal: JournalLine[] = [{ side: "DR", account: "CASH_OR_PROVIDER_CLEARING", minor: i.receivedMinor }];
  if (applied > 0) journal.push({ side: "CR", account: "RECEIVABLE", minor: applied });
  let exception: ExceptionItem | undefined;
  if (excess > 0) {
    const account = i.policy === "UNAPPLIED_CREDIT" ? "UNAPPLIED_CREDIT_LIABILITY" : "SUSPENSE_EXCESS";
    journal.push({ side: "CR", account, minor: excess });
    if (i.policy === "CAPTURED") {
      exception = {
        id: `exc:${i.paymentId}`,
        paymentId: i.paymentId,
        currency,
        excessMinor: excess,
        owner: i.owner,
        openedAtMs: i.nowMs,
        status: "OPEN",
        requiresApproval: true,
        adjustmentPreview: { refundMinor: excess, applyToNextInvoiceMinor: excess },
        compensatingEntry: { account: "SUSPENSE_EXCESS", debit: "SUSPENSE_EXCESS", credit: "REFUND_PAYABLE_OR_RECEIVABLE", minor: excess },
      };
    }
  }
  return {
    ok: true,
    paymentId: i.paymentId,
    currency,
    policy: i.policy,
    capturedMinor: i.receivedMinor,
    appliedMinor: applied,
    excessMinor: excess,
    journal,
    receipt: { appliedMinor: applied, excessMinor: excess, totalMinor: i.receivedMinor, currency },
    exception,
  };
}

export type Resolution = { exceptionId: string; action: "APPLY" | "REFUND"; approvedBy: string; atMs: number; minor: number };
export type ExcessLedger = {
  open(e: ExceptionItem): void;
  get(id: string): ExceptionItem | undefined;
  resolution(id: string): Resolution | undefined;
  record(r: Resolution): void;
  entries(): Resolution[];
  openItems(): ExceptionItem[];
};

export function newExcessLedger(): ExcessLedger {
  const items = new Map<string, ExceptionItem>();
  const res = new Map<string, Resolution>();
  return {
    open: (e) => void (items.has(e.id) || items.set(e.id, e)),
    get: (id) => items.get(id),
    resolution: (id) => res.get(id),
    record: (r) => {
      res.set(r.exceptionId, r);
      const it = items.get(r.exceptionId);
      if (it) it.status = "RESOLVED";
    },
    entries: () => [...res.values()],
    openItems: () => [...items.values()].filter((e) => e.status === "OPEN"),
  };
}

export function resolveExcess(
  ledger: ExcessLedger,
  i: { exceptionId: string; action: "APPLY" | "REFUND"; approvedBy: string; nowMs: number; branchClosed: boolean },
): { ok: true; replay: boolean; resolution: Resolution } | PlanError {
  const item = ledger.get(i.exceptionId);
  if (!item) return { ok: false, code: "EXCEPTION_NOT_FOUND" };
  const prior = ledger.resolution(i.exceptionId);
  if (prior) {
    // Replay (including after branch close) returns the original entry; never posts twice.
    return prior.action === i.action ? { ok: true, replay: true, resolution: prior } : { ok: false, code: "ALREADY_RESOLVED_DIFFERENTLY" };
  }
  if (!i.approvedBy || i.approvedBy === item.owner) return { ok: false, code: "DISTINCT_APPROVER_REQUIRED" };
  const r: Resolution = { exceptionId: i.exceptionId, action: i.action, approvedBy: i.approvedBy, atMs: i.nowMs, minor: item.excessMinor };
  ledger.record(r);
  return { ok: true, replay: false, resolution: r };
}

export type CurrencySplit = { confirmedRevenueMinor: number; unappliedCreditMinor: number; suspenseExcessMinor: number };

/**
 * Day-close split. Amounts are NEVER added across currencies: `byCurrency` carries the per-currency split and the
 * scalar fields are only present (non-null) when exactly one currency (or none) is involved.
 * A replayed plan (same paymentId) is counted once; a replay whose currency/amounts differ is reported in
 * `conflicts` and not counted (the first posting stands), so a retry can never post twice.
 */
export function dayCloseSplit(plans: readonly (PaymentPlan | PlanError)[], ledger: ExcessLedger) {
  const byCurrency: Record<string, CurrencySplit> = {};
  const slot = (c: string) => (byCurrency[c] ??= { confirmedRevenueMinor: 0, unappliedCreditMinor: 0, suspenseExcessMinor: 0 });
  const seen = new Map<string, PaymentPlan>();
  const replays: string[] = [];
  const conflicts: string[] = [];
  for (const p of plans) {
    if (!p.ok) continue;
    const prior = seen.get(p.paymentId);
    if (prior) {
      const same = prior.currency === p.currency && prior.appliedMinor === p.appliedMinor && prior.excessMinor === p.excessMinor && prior.policy === p.policy;
      (same ? replays : conflicts).push(p.paymentId);
      continue;
    }
    seen.set(p.paymentId, p);
    const s = slot(p.currency);
    s.confirmedRevenueMinor += p.appliedMinor;
    if (p.policy === "UNAPPLIED_CREDIT") s.unappliedCreditMinor += p.excessMinor;
  }
  for (const e of ledger.openItems()) slot(e.currency).suspenseExcessMinor += e.excessMinor;
  const currencies = Object.keys(byCurrency).sort();
  const single = currencies.length <= 1 ? (byCurrency[currencies[0] ?? ""] ?? { confirmedRevenueMinor: 0, unappliedCreditMinor: 0, suspenseExcessMinor: 0 }) : null;
  return {
    byCurrency,
    confirmedRevenueMinor: single ? single.confirmedRevenueMinor : null,
    unappliedCreditMinor: single ? single.unappliedCreditMinor : null,
    suspenseExcessMinor: single ? single.suspenseExcessMinor : null,
    replays,
    conflicts,
  };
}

const cairoFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" });
/** Business day key in Africa/Cairo, independent of process TZ. */
export function cairoDayKey(ms: number): string {
  if (!Number.isSafeInteger(ms) || ms < 0) throw new Error("INVALID_TIME");
  return cairoFmt.format(new Date(ms));
}
