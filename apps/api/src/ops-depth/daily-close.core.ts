/**
 * Depth Master 12.2 and T22 (slice L): revenue reporting explained through ledger entries. Pure, integer minor units, no I/O, no AI.
 *
 * Every figure in the daily close is the sum of named ledger entries and the report returns the entry ids behind each figure, so a reader can
 * click from a total to its rows. Scheduled value (what appointments were booked for) is a separate figure and is never added to collected money.
 * A recovered appointment (a cancelled or empty slot that was refilled) counts only after the patient actually attended. Commission and facility
 * payouts are read from their own ledger entries (the rate is data, never assumed here). Branch totals add up to the grand total, and an export is
 * reconciled to the ledger by row count, id set and totals before it is called complete.
 */

export type EntryType = "CHARGE" | "DISCOUNT" | "PAYMENT" | "REVERSAL" | "REFUND" | "COMMISSION" | "PAYOUT";
export type Method = "CASH" | "CARD" | "TRANSFER" | "INSURANCE" | "WALLET";

export interface LedgerEntry {
  id: string;
  at: Date;
  branchId: string;
  type: EntryType;
  /** Always a non-negative magnitude; the type gives the direction. */
  amountMinor: number;
  currency: string;
  visitId?: string;
  invoiceId?: string;
  method?: Method;
  /** Entries of one split payment share this id; their parts must add up to the payment. */
  paymentGroupId?: string;
  /** A REVERSAL names the entry it undoes. */
  reversesEntryId?: string;
  source?: "DIRECT" | "MARKETPLACE";
  doctorId?: string;
  payoutId?: string;
}

export interface VisitFact {
  visitId: string;
  appointmentId: string;
  branchId: string;
  scheduledValueMinor: number;
  attended: boolean;
  recovered: boolean;
  /** Start of the visit's local day (Cairo) as YYYY-MM-DD, set by the caller. */
  day: string;
}

export interface Figure { minor: number; entryIds: string[] }

export interface DailyClose {
  day: string;
  currency: string;
  chargesGross: Figure;
  discounts: Figure;
  reversedCharges: Figure;
  netBilled: Figure;
  collectedByMethod: Record<string, Figure>;
  collectedGross: Figure;
  refunds: Figure;
  reversedPayments: Figure;
  /** Money in hand after refunds and reversed payments. */
  collectedNet: Figure;
  outstanding: { minor: number; byVisit: Array<{ visitId: string; minor: number }>; credits: Array<{ visitId: string; minor: number }> };
  commission: { minor: number; entryIds: string[]; bySource: Record<string, number> };
  facilityPayout: { collectedViaMarketplaceMinor: number; commissionMinor: number; payableMinor: number; payoutsMadeMinor: number; unpaidMinor: number };
  branchTotals: Array<{ branchId: string; netBilledMinor: number; collectedNetMinor: number; outstandingMinor: number }>;
  /** Scheduled value is shown on its own line. It is a plan, not revenue. */
  scheduled: { valueMinor: number; appointments: number };
  recovered: { attendedCount: number; attendedValueMinor: number; scheduledNotAttendedCount: number };
  problems: Problem[];
  /** Stable text of the figures; the close is "the same" only if this matches. */
  fingerprint: string;
}

export type Problem =
  | { code: "DUPLICATE_ENTRY_ID"; entryId: string }
  | { code: "REVERSAL_TARGET_MISSING"; entryId: string }
  | { code: "REVERSAL_EXCEEDS_ORIGINAL"; entryId: string }
  | { code: "SPLIT_PAYMENT_MISMATCH"; paymentGroupId: string; partsMinor: number; expectedMinor: number }
  | { code: "CURRENCY_MIXED"; entryId: string }
  | { code: "NEGATIVE_AMOUNT"; entryId: string }
  | { code: "PAYOUT_EXCEEDS_PAYABLE"; payableMinor: number; payoutsMinor: number };

const sum = (es: readonly LedgerEntry[]): Figure => ({ minor: es.reduce((s, e) => s + e.amountMinor, 0), entryIds: es.map((e) => e.id) });

export function fingerprintOf(parts: unknown): string {
  const text = JSON.stringify(parts);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

/**
 * `splitTotals` optionally declares what a split payment should add up to (from the payment record). A mismatch is reported, not hidden.
 * Duplicate entry ids (a replayed import or sync) are counted once and reported.
 */
export function buildDailyClose(day: string, currency: string, rawEntries: readonly LedgerEntry[], visits: readonly VisitFact[], splitTotals: Record<string, number> = {}): DailyClose {
  const problems: Problem[] = [];
  const seen = new Set<string>();
  const entries: LedgerEntry[] = [];
  for (const e of rawEntries) {
    if (seen.has(e.id)) { problems.push({ code: "DUPLICATE_ENTRY_ID", entryId: e.id }); continue; }
    seen.add(e.id);
    if (e.amountMinor < 0 || !Number.isInteger(e.amountMinor)) { problems.push({ code: "NEGATIVE_AMOUNT", entryId: e.id }); continue; }
    if (e.currency !== currency) { problems.push({ code: "CURRENCY_MIXED", entryId: e.id }); continue; }
    entries.push(e);
  }
  const byId = new Map(entries.map((e) => [e.id, e]));
  const ofType = (t: EntryType) => entries.filter((e) => e.type === t);

  // reversals: separated by what they undo, validated against the original
  const reversedCharges: LedgerEntry[] = [];
  const reversedPayments: LedgerEntry[] = [];
  const reversedSoFar = new Map<string, number>();
  const accepted = new Set<string>();
  for (const r of ofType("REVERSAL")) {
    const target = r.reversesEntryId ? byId.get(r.reversesEntryId) : undefined;
    if (!target) { problems.push({ code: "REVERSAL_TARGET_MISSING", entryId: r.id }); continue; }
    const already = (reversedSoFar.get(target.id) ?? 0) + r.amountMinor;
    reversedSoFar.set(target.id, already);
    if (already > target.amountMinor) { reversedSoFar.set(target.id, already - r.amountMinor); problems.push({ code: "REVERSAL_EXCEEDS_ORIGINAL", entryId: r.id }); continue; }
    accepted.add(r.id);
    if (target.type === "CHARGE") reversedCharges.push(r);
    else if (target.type === "PAYMENT") reversedPayments.push(r);
    // a reversal of a discount re-raises the charge: treated as a reversed discount below
  }
  const reversedDiscounts = ofType("REVERSAL").filter((r) => accepted.has(r.id) && byId.get(r.reversesEntryId ?? "")?.type === "DISCOUNT");

  const chargesGross = sum(ofType("CHARGE"));
  const discounts = sum(ofType("DISCOUNT"));
  const revC = sum(reversedCharges);
  const revD = sum(reversedDiscounts);
  const netBilled: Figure = { minor: chargesGross.minor - discounts.minor + revD.minor - revC.minor, entryIds: [...chargesGross.entryIds, ...discounts.entryIds, ...revD.entryIds, ...revC.entryIds] };

  const payments = ofType("PAYMENT");
  const collectedByMethod: Record<string, Figure> = {};
  for (const m of new Set(payments.map((p) => p.method ?? "UNSPECIFIED"))) collectedByMethod[m] = sum(payments.filter((p) => (p.method ?? "UNSPECIFIED") === m));
  const collectedGross = sum(payments);
  const refunds = sum(ofType("REFUND"));
  const revP = sum(reversedPayments);
  const collectedNet: Figure = { minor: collectedGross.minor - refunds.minor - revP.minor, entryIds: [...collectedGross.entryIds, ...refunds.entryIds, ...revP.entryIds] };

  // split payments: parts of one group must add to the declared total
  const groups = new Map<string, number>();
  for (const p of payments) if (p.paymentGroupId) groups.set(p.paymentGroupId, (groups.get(p.paymentGroupId) ?? 0) + p.amountMinor);
  for (const [gid, parts] of groups) {
    const expected = splitTotals[gid];
    if (expected !== undefined && expected !== parts) problems.push({ code: "SPLIT_PAYMENT_MISMATCH", paymentGroupId: gid, partsMinor: parts, expectedMinor: expected });
  }

  // outstanding per visit: net billed minus net collected, never below zero (an overpayment is a credit, listed separately)
  const perVisit = new Map<string, number>();
  const bump = (id: string | undefined, d: number) => { if (id) perVisit.set(id, (perVisit.get(id) ?? 0) + d); };
  for (const e of ofType("CHARGE")) bump(e.visitId, e.amountMinor);
  for (const e of ofType("DISCOUNT")) bump(e.visitId, -e.amountMinor);
  for (const e of payments) bump(e.visitId, -e.amountMinor);
  for (const e of ofType("REFUND")) bump(e.visitId, e.amountMinor);
  for (const r of ofType("REVERSAL")) {
    const t = byId.get(r.reversesEntryId ?? "");
    if (!t || !accepted.has(r.id)) continue;
    if (t.type === "CHARGE") bump(t.visitId, -r.amountMinor);
    else if (t.type === "PAYMENT") bump(t.visitId, r.amountMinor);
    else if (t.type === "DISCOUNT") bump(t.visitId, r.amountMinor);
  }
  const byVisit = [...perVisit].filter(([, m]) => m > 0).map(([visitId, minor]) => ({ visitId, minor })).sort((a, b) => a.visitId.localeCompare(b.visitId));
  const credits = [...perVisit].filter(([, m]) => m < 0).map(([visitId, m]) => ({ visitId, minor: -m })).sort((a, b) => a.visitId.localeCompare(b.visitId));

  // commission and facility payout: read from entries
  const commissionEntries = ofType("COMMISSION");
  const bySource: Record<string, number> = {};
  for (const c of commissionEntries) bySource[c.source ?? "UNATTRIBUTED"] = (bySource[c.source ?? "UNATTRIBUTED"] ?? 0) + c.amountMinor;
  const viaMarket = payments.filter((p) => p.source === "MARKETPLACE").reduce((s, p) => s + p.amountMinor, 0);
  const commissionMinor = commissionEntries.reduce((s, c) => s + c.amountMinor, 0);
  const payableMinor = Math.max(0, viaMarket - commissionMinor);
  const payoutsMadeMinor = ofType("PAYOUT").reduce((s, p) => s + p.amountMinor, 0);
  if (payoutsMadeMinor > payableMinor) problems.push({ code: "PAYOUT_EXCEEDS_PAYABLE", payableMinor, payoutsMinor: payoutsMadeMinor });

  // branch totals: computed from the same entries, so they add up to the grand totals by construction and the test proves it
  const branches = [...new Set(entries.map((e) => e.branchId))].sort();
  const branchTotals = branches.map((branchId) => {
    const es = entries.filter((e) => e.branchId === branchId);
    const f = (t: EntryType) => es.filter((e) => e.type === t).reduce((s, e) => s + e.amountMinor, 0);
    const rev = (kind: EntryType) => es.filter((e) => e.type === "REVERSAL" && accepted.has(e.id) && byId.get(e.reversesEntryId ?? "")?.type === kind).reduce((s, e) => s + e.amountMinor, 0);
    const nb = f("CHARGE") - f("DISCOUNT") + rev("DISCOUNT") - rev("CHARGE");
    const cn = f("PAYMENT") - f("REFUND") - rev("PAYMENT");
    return { branchId, netBilledMinor: nb, collectedNetMinor: cn, outstandingMinor: nb - cn };
  });

  // scheduled value and recovered slots come from visit facts, apart from money
  const dayVisits = visits.filter((v) => v.day === day);
  const scheduled = { valueMinor: dayVisits.reduce((s, v) => s + v.scheduledValueMinor, 0), appointments: dayVisits.length };
  const rec = dayVisits.filter((v) => v.recovered);
  const attendedRec = rec.filter((v) => v.attended);
  const recovered = { attendedCount: attendedRec.length, attendedValueMinor: attendedRec.reduce((s, v) => s + v.scheduledValueMinor, 0), scheduledNotAttendedCount: rec.length - attendedRec.length };

  const close: Omit<DailyClose, "fingerprint"> = {
    day, currency, chargesGross, discounts, reversedCharges: revC, netBilled, collectedByMethod, collectedGross, refunds, reversedPayments: revP, collectedNet,
    outstanding: { minor: byVisit.reduce((s, v) => s + v.minor, 0), byVisit, credits },
    commission: { minor: commissionMinor, entryIds: commissionEntries.map((c) => c.id), bySource },
    facilityPayout: { collectedViaMarketplaceMinor: viaMarket, commissionMinor, payableMinor, payoutsMadeMinor, unpaidMinor: Math.max(0, payableMinor - payoutsMadeMinor) },
    branchTotals, scheduled, recovered, problems,
  };
  return { ...close, fingerprint: fingerprintOf({ ...close, problems: undefined, collectedByMethod: Object.entries(collectedByMethod).map(([k, v]) => [k, v.minor]) }) };
}

// ---------------------------------------------------------------- export reconciliation and correction

export interface ExportRow { entryId: string; type: EntryType; amountMinor: number; branchId: string }
export interface ExportReconciliation { ok: boolean; rowCountLedger: number; rowCountExport: number; missingFromExport: string[]; extraInExport: string[]; amountMismatch: string[]; totalsLedgerMinor: number; totalsExportMinor: number }

/** An export is complete only if its rows equal the ledger rows of the same scope: same ids, same amounts, same total. */
export function reconcileExport(ledger: readonly LedgerEntry[], exported: readonly ExportRow[]): ExportReconciliation {
  const uniq = new Map<string, LedgerEntry>();
  for (const e of ledger) if (!uniq.has(e.id)) uniq.set(e.id, e);
  const ex = new Map<string, ExportRow>();
  for (const r of exported) if (!ex.has(r.entryId)) ex.set(r.entryId, r);
  const missing = [...uniq.keys()].filter((id) => !ex.has(id)).sort();
  const extra = [...ex.keys()].filter((id) => !uniq.has(id)).sort();
  const mismatch = [...uniq.keys()].filter((id) => ex.has(id) && (ex.get(id)!.amountMinor !== uniq.get(id)!.amountMinor || ex.get(id)!.type !== uniq.get(id)!.type || ex.get(id)!.branchId !== uniq.get(id)!.branchId)).sort();
  const tl = [...uniq.values()].reduce((s, e) => s + e.amountMinor, 0);
  const te = [...ex.values()].reduce((s, e) => s + e.amountMinor, 0);
  return { ok: !missing.length && !extra.length && !mismatch.length && tl === te && exported.length === ex.size, rowCountLedger: uniq.size, rowCountExport: exported.length, missingFromExport: missing, extraInExport: extra, amountMismatch: mismatch, totalsLedgerMinor: tl, totalsExportMinor: te };
}

export interface CloseRecord { day: string; version: number; fingerprint: string; closedBy: string; closedAt: Date; history: Array<{ version: number; fingerprint: string; reason: string | null; by: string; at: Date }> }

/** Closing twice with unchanged figures is a no-op (same version). A reopen needs a reason and keeps every earlier version. */
export function closeDay(prev: CloseRecord | undefined, close: DailyClose, by: string, at: Date): CloseRecord {
  if (prev && prev.fingerprint === close.fingerprint) return prev;
  if (prev) throw new Error("CLOSE_EXISTS_WITH_DIFFERENT_FIGURES: reopen with a reason");
  return { day: close.day, version: 1, fingerprint: close.fingerprint, closedBy: by, closedAt: at, history: [{ version: 1, fingerprint: close.fingerprint, reason: null, by, at }] };
}

export function reopenWithCorrection(prev: CloseRecord, corrected: DailyClose, reason: string, by: string, at: Date): CloseRecord {
  if (!reason.trim()) throw new Error("REASON_REQUIRED");
  if (corrected.day !== prev.day) throw new Error("DAY_MISMATCH");
  if (corrected.fingerprint === prev.fingerprint) return prev;
  const version = prev.version + 1;
  return { day: prev.day, version, fingerprint: corrected.fingerprint, closedBy: by, closedAt: at, history: [...prev.history, { version, fingerprint: corrected.fingerprint, reason, by, at }] };
}
