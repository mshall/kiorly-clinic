/**
 * Instalment schedule and state machine. Integer minor units only (no floats). The patient pays the PROVIDER in parts:
 * the schedule has no interest, no fee and no surcharge, so the instalments always add up to exactly the plan total.
 * There is deliberately no state or event meaning "funded by Kiorly" or "advanced": an instalment becomes COLLECTED only
 * from a confirmed payment fact (`PAYMENT_CONFIRMED`), never from a due date.
 */

export const INSTALMENT_STATES = [
  "SCHEDULED", "DUE", "OVERDUE", "COLLECTION_PENDING", "COLLECTION_UNKNOWN", "COLLECTED", "FAILED", "CANCELLED", "WAIVED",
] as const;
export type InstalmentState = (typeof INSTALMENT_STATES)[number];

export const INSTALMENT_EVENTS = [
  "BECOME_DUE", "BECOME_OVERDUE", "COLLECTION_STARTED", "PAYMENT_CONFIRMED", "PAYMENT_FAILED", "STATUS_UNKNOWN", "RETRY", "CANCEL", "WAIVE",
] as const;
export type InstalmentEvent = (typeof INSTALMENT_EVENTS)[number];

export class InvalidTransitionError extends Error {
  constructor(public readonly from: InstalmentState, public readonly event: string) {
    super(`instalment transition ${from} --${event}--> is not allowed`);
    this.name = "InvalidTransitionError";
  }
}

const T: Readonly<Record<InstalmentState, Partial<Record<InstalmentEvent, InstalmentState>>>> = {
  SCHEDULED: { BECOME_DUE: "DUE", CANCEL: "CANCELLED", WAIVE: "WAIVED" },
  DUE: { BECOME_OVERDUE: "OVERDUE", COLLECTION_STARTED: "COLLECTION_PENDING", CANCEL: "CANCELLED", WAIVE: "WAIVED" },
  OVERDUE: { COLLECTION_STARTED: "COLLECTION_PENDING", CANCEL: "CANCELLED", WAIVE: "WAIVED" },
  COLLECTION_PENDING: { PAYMENT_CONFIRMED: "COLLECTED", PAYMENT_FAILED: "FAILED", STATUS_UNKNOWN: "COLLECTION_UNKNOWN" },
  // Fail closed: an unknown outcome blocks a new attempt until a reconcile turns it into a fact.
  COLLECTION_UNKNOWN: { PAYMENT_CONFIRMED: "COLLECTED", PAYMENT_FAILED: "FAILED" },
  FAILED: { RETRY: "DUE", BECOME_OVERDUE: "OVERDUE", CANCEL: "CANCELLED", WAIVE: "WAIVED" },
  COLLECTED: {},
  CANCELLED: {},
  WAIVED: {},
};

export function transition(from: InstalmentState, event: InstalmentEvent): InstalmentState {
  const to = T[from]?.[event];
  if (!to) throw new InvalidTransitionError(from, event);
  return to;
}

export const isFinalState = (s: InstalmentState): boolean => s === "COLLECTED" || s === "CANCELLED" || s === "WAIVED";
export const canStartCollection = (s: InstalmentState): boolean => s === "DUE" || s === "OVERDUE";

export type Instalment = Readonly<{ seq: number; amountMinor: number; currency: string; dueDate: string; state: InstalmentState }>;
export type PlanState = "ACTIVE" | "COMPLETED" | "CANCELLED";
export type InstalmentPlan = Readonly<{
  planId: string;
  channel: "MARKETPLACE" | "STANDALONE";
  country: string;
  totalMinor: number;
  currency: string;
  /** Opaque patient reference. The payer is bound by hash in collection keys; no clinical data lives here. */
  payerRef: string;
  /** Opaque provider tenant reference (the collection party on the STANDALONE channel). */
  sellerRef: string;
  instalments: readonly Instalment[];
}>;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_INSTALMENTS = 24;

function addMonthsUtc(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const idx = (y * 12 + (m - 1)) + months;
  const ny = Math.floor(idx / 12), nm = idx % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  const nd = Math.min(d, last);
  return `${String(ny).padStart(4, "0")}-${String(nm + 1).padStart(2, "0")}-${String(nd).padStart(2, "0")}`;
}

export type BuildScheduleInput = Readonly<{
  planId: string; channel: "MARKETPLACE" | "STANDALONE"; country: string; payerRef: string; sellerRef: string;
  totalMinor: number; currency: string; count: number; firstDueDate: string;
}>;

/** Equal instalments in whole minor units; the remainder goes on the first instalments (one unit each) so the sum is exact. */
export function buildSchedule(i: BuildScheduleInput): InstalmentPlan {
  if (!Number.isSafeInteger(i.totalMinor) || i.totalMinor <= 0) throw new RangeError("totalMinor must be a positive integer (minor units)");
  if (!Number.isInteger(i.count) || i.count < 1 || i.count > MAX_INSTALMENTS) throw new RangeError(`count must be 1..${MAX_INSTALMENTS}`);
  if (i.totalMinor < i.count) throw new RangeError("totalMinor must be at least the instalment count");
  if (!ISO_DATE.test(i.firstDueDate)) throw new RangeError("firstDueDate must be YYYY-MM-DD");
  if (!i.planId || !i.payerRef || !i.sellerRef || !i.currency) throw new RangeError("planId, payerRef, sellerRef and currency are required");
  const base = Math.floor(i.totalMinor / i.count), rem = i.totalMinor % i.count;
  const instalments: Instalment[] = Array.from({ length: i.count }, (_, k) => ({
    seq: k + 1,
    amountMinor: base + (k < rem ? 1 : 0),
    currency: i.currency,
    dueDate: addMonthsUtc(i.firstDueDate, k),
    state: "SCHEDULED" as const,
  }));
  return { planId: i.planId, channel: i.channel, country: i.country, totalMinor: i.totalMinor, currency: i.currency, payerRef: i.payerRef, sellerRef: i.sellerRef, instalments };
}

export function planState(p: InstalmentPlan): PlanState {
  const s = p.instalments.map((x) => x.state);
  if (s.every((x) => x === "COLLECTED" || x === "WAIVED") && s.some((x) => x === "COLLECTED" || x === "WAIVED")) return "COMPLETED";
  if (s.every((x) => x === "CANCELLED" || x === "COLLECTED" || x === "WAIVED") && s.some((x) => x === "CANCELLED")) return "CANCELLED";
  return "ACTIVE";
}

export function applyEvent(plan: InstalmentPlan, seq: number, event: InstalmentEvent): InstalmentPlan {
  const idx = plan.instalments.findIndex((x) => x.seq === seq);
  if (idx < 0) throw new RangeError(`instalment ${seq} does not exist`);
  const cur = plan.instalments[idx]!;
  const next: Instalment = { ...cur, state: transition(cur.state, event) };
  return { ...plan, instalments: plan.instalments.map((x, k) => (k === idx ? next : x)) };
}

/** Date-driven moves. `graceDays` is a due-date grace for the OVERDUE label only: no fee or interest is ever added. */
export function applyDueDates(plan: InstalmentPlan, today: string, graceDays = 7): InstalmentPlan {
  let p = plan;
  for (const ins of plan.instalments) {
    if (ins.state === "SCHEDULED" && ins.dueDate <= today) p = applyEvent(p, ins.seq, "BECOME_DUE");
  }
  for (const ins of p.instalments) {
    if ((ins.state === "DUE" || ins.state === "FAILED") && daysBetween(ins.dueDate, today) > graceDays) p = applyEvent(p, ins.seq, "BECOME_OVERDUE");
  }
  return p;
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
