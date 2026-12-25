import { receiptDiscountMinor } from "../common/line-discount.contract";
/**
 * G01 S15 (owner finance summary), pure core. No database, no clock: the service feeds it numbers and it builds the figure envelope.
 *
 * Every figure the owner sees carries the same envelope: a definition, the source it was read from, what the figure covers (rows, period, scope, what was
 * left out and why), when the newest source row changed, and where to drill down. Four rules are enforced here so no caller can break them:
 *  1. A figure that cannot be computed is UNAVAILABLE with a reason and `value: null`. It is never shown as 0 (`unavailable()` has no value argument).
 *  2. Money is held in integer minor units and converted once, so the totals the owner sees add up to the cent.
 *  3. Revenue, cash, profit and estimates are different kinds. They are returned in separate groups and are never added together by this module.
 *  4. An estimate is labelled ESTIMATE and is never part of a revenue, cash or profit figure.
 */

export const FIGURE_KINDS = ["REVENUE", "CASH", "RECEIVABLE", "LIABILITY", "EXPENSE", "PROFIT", "ESTIMATE", "CONTROL"] as const;
export type FigureKind = (typeof FIGURE_KINDS)[number];

/** What each kind means, shipped with the response so the screen and the ledger cannot drift apart. */
export const FIGURE_KIND_DEFINITIONS: Readonly<Record<FigureKind, string>> = {
  REVENUE: "Charges raised in the period (billed). Not money received.",
  CASH: "Money recorded as received or paid out. Not a bank or till balance.",
  RECEIVABLE: "Money owed to the organisation by patients.",
  LIABILITY: "Money the organisation owes to someone else.",
  EXPENSE: "Approved costs recorded in the period.",
  PROFIT: "A recorded cash-basis result (collected less refunds less approved expenses). Not accounting profit and not a tax figure.",
  ESTIMATE: "A forecast from schedules (for example instalments due). Never added to revenue, cash or profit.",
  CONTROL: "A count or amount that helps find errors (mismatches, voids, discounts, overdue items).",
};

export type FigureUnit = "MONEY" | "COUNT";
export type FigureStatus = "AVAILABLE" | "UNAVAILABLE";

export interface FigureCoverage {
  /** Source rows that went into the figure (after the scope and period filters). */
  rows: number;
  from: string | null;
  to: string | null;
  scope: "ORGANISATION" | "BRANCH" | "ASSIGNED_BRANCHES" | "NONE";
  clinicId: string | null;
  /** Rows deliberately left out, each with the reason (other currency, pending approval, no unit price, ...). */
  excluded: { reason: string; rows: number }[];
  /** False when the source cannot show every case the label suggests; `note` says which. */
  complete: boolean;
  note: string | null;
}

export interface Figure {
  key: string;
  label: string;
  kind: FigureKind;
  unit: FigureUnit;
  status: FigureStatus;
  /** Major units for MONEY (two decimals), a whole number for COUNT, null exactly when status is UNAVAILABLE. */
  value: number | null;
  currency: string | null;
  definition: string;
  source: { name: string; filter: string };
  coverage: FigureCoverage;
  /** ISO time of the newest change among the source rows that went into the figure; null when there are none. */
  lastUpdated: string | null;
  drillDown: { route: string; query: Record<string, string> } | null;
  unavailableReason: string | null;
  /** Named parts of the figure (for example the kinds of mismatch), integers or major-unit money. */
  breakdown: Record<string, number> | null;
}

export interface FigureSpec {
  key: string;
  label: string;
  kind: FigureKind;
  unit: FigureUnit;
  currency: string | null;
  definition: string;
  source: { name: string; filter: string };
  coverage: FigureCoverage;
  lastUpdated: Date | string | null;
  drillDown?: { route: string; query?: Record<string, string> } | null;
  breakdown?: Record<string, number> | null;
}

/** Minor units from a Decimal-like or number, rounded half away from zero. */
export function toMinor(v: { toString(): string } | number | string | null | undefined): number {
  if (v === null || v === undefined) return 0;
  const n = Number(typeof v === "number" ? v : v.toString());
  if (!Number.isFinite(n)) throw new Error("toMinor: not a finite amount");
  return Math.sign(n) * Math.round(Math.abs(n) * 100);
}

export const fromMinor = (m: number): number => Math.round(m) / 100;

const iso = (d: Date | string | null): string | null => (d === null ? null : d instanceof Date ? d.toISOString() : d);

function envelope(spec: FigureSpec): Omit<Figure, "status" | "value" | "unavailableReason"> {
  return {
    key: spec.key,
    label: spec.label,
    kind: spec.kind,
    unit: spec.unit,
    currency: spec.unit === "MONEY" ? spec.currency : null,
    definition: spec.definition,
    source: spec.source,
    coverage: spec.coverage,
    lastUpdated: iso(spec.lastUpdated),
    drillDown: spec.drillDown ? { route: spec.drillDown.route, query: spec.drillDown.query ?? {} } : null,
    breakdown: spec.breakdown ?? null,
  };
}

/** An available figure. `minorOrCount` is minor units for MONEY and a whole number for COUNT. */
export function available(spec: FigureSpec, minorOrCount: number): Figure {
  if (!Number.isFinite(minorOrCount)) throw new Error(`figure ${spec.key}: value must be finite`);
  if (spec.unit === "COUNT" && !Number.isInteger(minorOrCount)) throw new Error(`figure ${spec.key}: a count must be a whole number`);
  const value = spec.unit === "MONEY" ? fromMinor(minorOrCount) : minorOrCount;
  return { ...envelope(spec), status: "AVAILABLE", value, unavailableReason: null };
}

/** A figure that cannot be computed. There is deliberately no value parameter: unavailable data is never shown as zero. */
export function unavailable(spec: FigureSpec, reason: string): Figure {
  if (!reason.trim()) throw new Error(`figure ${spec.key}: an unavailable figure needs a reason`);
  return { ...envelope(spec), status: "UNAVAILABLE", value: null, unavailableReason: reason, coverage: { ...spec.coverage, rows: 0, complete: false } };
}

/** The newest `lastUpdated` among the figures, or null when none has one. */
export function newestUpdate(figures: readonly Figure[]): string | null {
  let best: string | null = null;
  for (const f of figures) if (f.lastUpdated && (best === null || f.lastUpdated > best)) best = f.lastUpdated;
  return best;
}

/** Cash balances: opening is everything recorded before the period, closing is opening plus the period's net movement (all minor units). */
export function cashBalances(openingMinor: number, inMinor: number, outMinor: number): { openingMinor: number; netMinor: number; closingMinor: number } {
  const netMinor = inMinor - outMinor;
  return { openingMinor, netMinor, closingMinor: openingMinor + netMinor };
}

/** Recorded cash-basis result: collected less refunds less approved expenses. Labelled PROFIT-kind but is not accounting profit. */
export const recordedResultMinor = (collectedMinor: number, refundedMinor: number, expensesMinor: number): number => collectedMinor - refundedMinor - expensesMinor;

/** Discount on one line in minor units: gross less charge when unitPrice is known; for receipt lines derives from net `amountPaid` when supplied (FG-10). */
export function lineDiscountMinor(l: { quantity: number; unitPrice: number | null; discountPercent: number; amountPaid?: number | null }): number | null {
  if (l.unitPrice === null) return l.amountPaid === undefined || l.amountPaid === null ? null : receiptDiscountMinor(l.amountPaid, l.discountPercent);
  const gross = l.quantity * l.unitPrice;
  const charge = Math.round(gross * (1 - l.discountPercent / 100) * 100);
  return Math.round(gross * 100) - charge;
}

/** Groups figure keys by kind so a screen shows revenue, cash, profit and estimates apart. */
export function groupByKind(figures: readonly Figure[]): Record<FigureKind, string[]> {
  const out = Object.fromEntries(FIGURE_KINDS.map((k) => [k, [] as string[]])) as Record<FigureKind, string[]>;
  for (const f of figures) out[f.kind].push(f.key);
  return out;
}
