/**
 * V5 accounting-period handling (pure, integer minor units, no I/O, no AI).
 *
 * A closed day is never mutated. A correction that belongs to a closed day is posted to the OPEN period as a dated
 * adjustment entry that references the original (type + id + the closed day, its close version and fingerprint).
 * Reports for the posting day show the adjustment; reports for the closed day show it as a later adjustment while
 * its own figures and fingerprint stay as they were closed.
 */

export const ADJUSTMENT_KINDS = ["CORRECTION", "REVERSAL", "REFUND", "FEE_CHANGE", "WRITE_OFF", "OTHER"] as const;
export type AdjustmentKind = (typeof ADJUSTMENT_KINDS)[number];
export const ORIGINAL_REF_TYPES = ["REVENUE_ENTRY", "BILLING_PAYMENT"] as const;
export type OriginalRefType = (typeof ORIGINAL_REF_TYPES)[number];

export type ClosedDay = { day: string; version: number; fingerprint: string };

export type AdjustmentRefusal =
  | "REASON_REQUIRED"
  | "KIND_INVALID"
  | "ORIGINAL_REFERENCE_REQUIRED"
  | "AMOUNT_INVALID"
  | "CURRENCY_REQUIRED"
  | "DAY_INVALID"
  | "ORIGINAL_PERIOD_NOT_CLOSED"
  | "POSTING_PERIOD_CLOSED"
  | "POSTING_BEFORE_ORIGINAL"
  | "POSTING_DAY_IN_FUTURE"
  | "ADJUSTMENT_EXCEEDS_ORIGINAL"
  | "CURRENCY_MISMATCH";

export type PlannedAdjustment = {
  kind: AdjustmentKind;
  currency: string;
  /** Signed: positive adds to the period, negative subtracts. Never zero. */
  amountMinor: number;
  originalDay: string;
  originalRef: { type: OriginalRefType; id: string };
  originalCloseVersion: number;
  originalCloseFingerprint: string;
  postedDay: string;
  reason: string;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (d: unknown): d is string => typeof d === "string" && DAY.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

export function planPeriodAdjustment(i: {
  kind: unknown;
  amountMinor: unknown;
  currency: unknown;
  originalDay: unknown;
  originalRef: { type?: unknown; id?: unknown } | null | undefined;
  /** The currency of the original entry, when known; a different currency is refused. */
  originalCurrency?: string;
  /** Magnitude of the original entry and what earlier adjustments already moved against it (signed sum). */
  originalMagnitudeMinor?: number;
  priorAdjustedMinor?: number;
  postingDay: unknown;
  /** Today's local day in the clinic timezone, so a future posting day is refused. */
  today: string;
  closedDays: readonly ClosedDay[];
  reason: unknown;
}): { ok: true; adjustment: PlannedAdjustment } | { ok: false; code: AdjustmentRefusal } {
  const reason = typeof i.reason === "string" ? i.reason.trim() : "";
  if (!reason) return { ok: false, code: "REASON_REQUIRED" };
  if (!(ADJUSTMENT_KINDS as readonly unknown[]).includes(i.kind)) return { ok: false, code: "KIND_INVALID" };
  const ref = i.originalRef;
  if (!ref || !(ORIGINAL_REF_TYPES as readonly unknown[]).includes(ref.type) || typeof ref.id !== "string" || !ref.id.trim()) return { ok: false, code: "ORIGINAL_REFERENCE_REQUIRED" };
  const amount = i.amountMinor;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount === 0) return { ok: false, code: "AMOUNT_INVALID" };
  const currency = typeof i.currency === "string" ? i.currency.trim().toUpperCase() : "";
  if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, code: "CURRENCY_REQUIRED" };
  if (i.originalCurrency && i.originalCurrency.toUpperCase() !== currency) return { ok: false, code: "CURRENCY_MISMATCH" };
  if (!validDay(i.originalDay) || !validDay(i.postingDay) || !validDay(i.today)) return { ok: false, code: "DAY_INVALID" };
  const closed = i.closedDays.find((c) => c.day === i.originalDay);
  if (!closed) return { ok: false, code: "ORIGINAL_PERIOD_NOT_CLOSED" };
  if (i.postingDay > i.today) return { ok: false, code: "POSTING_DAY_IN_FUTURE" };
  if (i.postingDay <= i.originalDay) return { ok: false, code: "POSTING_BEFORE_ORIGINAL" };
  if (i.closedDays.some((c) => c.day === i.postingDay)) return { ok: false, code: "POSTING_PERIOD_CLOSED" };
  if (i.originalMagnitudeMinor !== undefined) {
    const after = (i.priorAdjustedMinor ?? 0) + amount;
    if (after < -i.originalMagnitudeMinor) return { ok: false, code: "ADJUSTMENT_EXCEEDS_ORIGINAL" };
  }
  return {
    ok: true,
    adjustment: {
      kind: i.kind as AdjustmentKind,
      currency,
      amountMinor: amount,
      originalDay: i.originalDay as string,
      originalRef: { type: ref.type as OriginalRefType, id: (ref.id as string).trim() },
      originalCloseVersion: closed.version,
      originalCloseFingerprint: closed.fingerprint,
      postedDay: i.postingDay as string,
      reason,
    },
  };
}

export type AdjustmentRow = {
  id: string;
  currency: string;
  amountMinor: number;
  kind: string;
  originalDay: string;
  postedDay: string;
  originalRef: { type: string; id: string };
  reason: string;
  createdBy: string;
};

/** Per-currency totals; currencies are never added together. */
export function totalsByCurrency(rows: readonly Pick<AdjustmentRow, "currency" | "amountMinor">[]): Record<string, { netMinor: number; increaseMinor: number; decreaseMinor: number; count: number }> {
  const out: Record<string, { netMinor: number; increaseMinor: number; decreaseMinor: number; count: number }> = {};
  for (const r of rows) {
    const c = (out[r.currency] ??= { netMinor: 0, increaseMinor: 0, decreaseMinor: 0, count: 0 });
    c.netMinor += r.amountMinor;
    if (r.amountMinor > 0) c.increaseMinor += r.amountMinor;
    else c.decreaseMinor += -r.amountMinor;
    c.count += 1;
  }
  return out;
}

/** What a day's report says about adjustments: those it carries (posted that day) and those that later corrected it (posted after it closed). */
export function dayAdjustmentView(day: string, rows: readonly AdjustmentRow[]) {
  const postedInPeriod = rows.filter((r) => r.postedDay === day);
  const correctingThisDay = rows.filter((r) => r.originalDay === day);
  return {
    postedInPeriod,
    postedInPeriodTotals: totalsByCurrency(postedInPeriod),
    correctingThisDay,
    correctingThisDayTotals: totalsByCurrency(correctingThisDay),
    note: correctingThisDay.length ? "This period is closed and unchanged; later corrections are shown as dated adjustments in the periods they were posted to." : null,
  };
}
