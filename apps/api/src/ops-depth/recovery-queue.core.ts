/**
 * Deterministic revenue-recovery queue (V6 P0).
 * Versioned transaction snapshots: same business facts → same net regardless of arrival order.
 * Potential ≠ collected. Booking is never cash.
 */

export type RecoveryKind =
  | "unused_slot"
  | "missed_visit"
  | "unbooked_followup"
  | "outstanding_balance"
  | "incomplete_plan";

/**
 * Upstream semantics: COMPLETE_SNAPSHOT — fields are the full current state for transactionId.
 * eventId is immutable; duplicates of the same eventId with conflicting payloads are conflicts.
 */
export type RecoveryEvent = {
  /** Immutable event delivery id. */
  id: string;
  /** Business transaction / opportunity key. */
  transactionId: string;
  /** Monotonic version for COMPLETE_SNAPSHOT folding (higher wins). */
  eventVersion: number;
  kind: RecoveryKind;
  eligible: boolean;
  consent: boolean;
  potentialMinor: number;
  bookedMinor: number;
  collectedMinor: number;
  cancelledMinor: number;
  refundedMinor: number;
  /**
   * Authorized receivable (issued invoice / contractual obligation) in minor units.
   * Potential and booking are NEVER receivable: omitted ⇒ 0 ⇒ nothing is due.
   */
  obligationMinor?: number;
  /** Obligation (invoice) voided — nothing is due regardless of obligationMinor. */
  obligationVoided?: boolean;
  currency?: string;
};

export type FoldConflict = {
  transactionId: string;
  eventId: string;
  reason: "CONFLICTING_IMMUTABLE_PAYLOAD";
};

export type FoldResult = {
  byTransaction: Map<string, RecoveryEvent>;
  conflicts: FoldConflict[];
  /** Transactions that have at least one conflicting immutable event (sorted). */
  conflictedTransactionIds: string[];
};

export type ReconciliationStatus = "CONSISTENT" | "CONFLICT_DETECTED" | "PENDING_RECONCILIATION";

/** Minor-unit amounts keyed by ISO currency code. Never summed across keys. */
export type MoneyByCurrency = Record<string, number>;

export const UNSPECIFIED_CURRENCY = "UNSPECIFIED";

export function netRecovered(e: Pick<RecoveryEvent, "collectedMinor" | "refundedMinor">): number {
  return Math.max(0, e.collectedMinor - e.refundedMinor);
}

/**
 * Amount still owed against an AUTHORIZED obligation (invoice), net of collections after refunds.
 * Potential / booked amounts are opportunity data and never become receivable.
 */
export function balanceDueMinor(
  e: Pick<RecoveryEvent, "collectedMinor" | "refundedMinor" | "obligationMinor" | "obligationVoided">,
): number {
  if (e.obligationVoided) return 0;
  const obligation = Math.max(0, e.obligationMinor ?? 0);
  return Math.max(0, obligation - netRecovered(e));
}

/**
 * Fold COMPLETE_SNAPSHOT events by transactionId.
 * - Same eventId + identical payload: idempotent (keep one).
 * - Same eventId + different payload: conflict (excluded from fold).
 * - Different eventIds: highest eventVersion wins; ties broken by id for stability.
 * Arrival order must not change the result.
 */
export function foldSnapshots(events: readonly RecoveryEvent[]): FoldResult {
  const byEventId = new Map<string, RecoveryEvent>();
  const conflicts: FoldConflict[] = [];
  const conflictedTx = new Set<string>();
  const conflictedEvents = new Set<string>();

  const sorted = [...events].sort((a, b) => {
    const tid = a.transactionId.localeCompare(b.transactionId);
    if (tid !== 0) return tid;
    if (a.eventVersion !== b.eventVersion) return a.eventVersion - b.eventVersion;
    return a.id.localeCompare(b.id);
  });

  for (const e of sorted) {
    const prev = byEventId.get(e.id);
    if (!prev) {
      byEventId.set(e.id, e);
      continue;
    }
    if (!samePayload(prev, e)) {
      conflicts.push({
        transactionId: e.transactionId,
        eventId: e.id,
        reason: "CONFLICTING_IMMUTABLE_PAYLOAD",
      });
      conflictedEvents.add(e.id);
      conflictedTx.add(e.transactionId);
    }
  }

  const byTransaction = new Map<string, RecoveryEvent>();
  for (const e of byEventId.values()) {
    if (conflictedEvents.has(e.id)) continue;
    const cur = byTransaction.get(e.transactionId);
    if (!cur || e.eventVersion > cur.eventVersion || (e.eventVersion === cur.eventVersion && e.id.localeCompare(cur.id) > 0)) {
      byTransaction.set(e.transactionId, e);
    }
  }

  return { byTransaction, conflicts, conflictedTransactionIds: [...conflictedTx].sort() };
}

function samePayload(a: RecoveryEvent, b: RecoveryEvent): boolean {
  return (
    a.transactionId === b.transactionId &&
    a.eventVersion === b.eventVersion &&
    a.kind === b.kind &&
    a.eligible === b.eligible &&
    a.consent === b.consent &&
    a.potentialMinor === b.potentialMinor &&
    a.bookedMinor === b.bookedMinor &&
    a.collectedMinor === b.collectedMinor &&
    a.cancelledMinor === b.cancelledMinor &&
    a.refundedMinor === b.refundedMinor &&
    (a.obligationMinor ?? 0) === (b.obligationMinor ?? 0) &&
    Boolean(a.obligationVoided) === Boolean(b.obligationVoided) &&
    (a.currency ?? "") === (b.currency ?? "")
  );
}

/** Eligible + consent snapshots after fold (one per transaction). */
export function attributeOnce(events: readonly RecoveryEvent[]): RecoveryEvent[] {
  const { byTransaction } = foldSnapshots(events);
  return [...byTransaction.values()]
    .filter((e) => e.eligible && e.consent)
    .sort((a, b) => a.transactionId.localeCompare(b.transactionId));
}

function currencyKey(e: Pick<RecoveryEvent, "currency">): string {
  const c = e.currency?.trim().toUpperCase();
  return c ? c : UNSPECIFIED_CURRENCY;
}

function addTo(acc: MoneyByCurrency, e: RecoveryEvent, amount: number) {
  const k = currencyKey(e);
  acc[k] = (acc[k] ?? 0) + amount;
}

function sortedMoney(m: MoneyByCurrency): MoneyByCurrency {
  return Object.fromEntries(Object.entries(m).sort(([a], [b]) => a.localeCompare(b)));
}

/** Net recovered per currency (authoritative fold). Currencies are never combined. */
export function monthlyImpactByCurrency(events: readonly RecoveryEvent[]): MoneyByCurrency {
  const acc: MoneyByCurrency = {};
  for (const e of attributeOnce(events)) addTo(acc, e, netRecovered(e));
  return sortedMoney(acc);
}

export class MixedCurrencyError extends Error {
  constructor(public readonly currencies: readonly string[]) {
    super(`Mixed currencies cannot be aggregated into one amount: ${currencies.join(", ")}`);
    this.name = "MixedCurrencyError";
  }
}

/**
 * Single-currency net recovered. Throws MixedCurrencyError when events span more than one
 * currency — use monthlyImpactByCurrency for multi-currency data.
 */
export function monthlyImpactMinor(events: readonly RecoveryEvent[]): number {
  const by = monthlyImpactByCurrency(events);
  const keys = Object.keys(by);
  if (keys.length > 1) throw new MixedCurrencyError(keys);
  return keys.length === 1 ? by[keys[0]!]! : 0;
}

export type RecoveryTotals = {
  netRecoveredByCurrency: MoneyByCurrency;
  openDueByCurrency: MoneyByCurrency;
};

export type RecoverySummary = {
  reconciliationStatus: ReconciliationStatus;
  /** True only when CONSISTENT — totals may be treated as final. */
  finalized: boolean;
  conflicts: FoldConflict[];
  conflictedTransactionIds: string[];
  /** Transactions with a conflict and NO surviving authoritative snapshot. */
  pendingTransactionIds: string[];
  /** Totals from transactions with no conflict only. */
  confirmed: RecoveryTotals;
  /** Totals including fallback snapshots of conflicted transactions — NOT final. */
  provisional: RecoveryTotals;
};

function totalsOf(snapshots: readonly RecoveryEvent[]): RecoveryTotals {
  const net: MoneyByCurrency = {};
  const due: MoneyByCurrency = {};
  for (const e of snapshots) {
    addTo(net, e, netRecovered(e));
    addTo(due, e, balanceDueMinor(e));
  }
  return { netRecoveredByCurrency: sortedMoney(net), openDueByCurrency: sortedMoney(due) };
}

/**
 * Single authoritative fold feeding BOTH collected and outstanding totals, with reconciliation state.
 * Order-independent; immutable event history is never mutated.
 */
export function summarizeRecovery(events: readonly RecoveryEvent[]): RecoverySummary {
  const { byTransaction, conflicts, conflictedTransactionIds } = foldSnapshots(events);
  const conflicted = new Set(conflictedTransactionIds);
  const attributed = [...byTransaction.values()]
    .filter((e) => e.eligible && e.consent)
    .sort((a, b) => a.transactionId.localeCompare(b.transactionId));
  const pendingTransactionIds = conflictedTransactionIds.filter((t) => !byTransaction.has(t));
  const reconciliationStatus: ReconciliationStatus =
    pendingTransactionIds.length > 0
      ? "PENDING_RECONCILIATION"
      : conflictedTransactionIds.length > 0
        ? "CONFLICT_DETECTED"
        : "CONSISTENT";
  return {
    reconciliationStatus,
    finalized: reconciliationStatus === "CONSISTENT",
    conflicts: [...conflicts].sort((a, b) => a.transactionId.localeCompare(b.transactionId) || a.eventId.localeCompare(b.eventId)),
    conflictedTransactionIds,
    pendingTransactionIds,
    confirmed: totalsOf(attributed.filter((e) => !conflicted.has(e.transactionId))),
    provisional: totalsOf(attributed),
  };
}
