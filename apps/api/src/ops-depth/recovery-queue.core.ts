/**
 * Deterministic revenue-recovery queue (V6 P0 + R01–R04 integrity).
 * Versioned transaction snapshots: same business facts → same net regardless of arrival order.
 * Potential ≠ collected. Booking is never cash. Obligation-only receivables.
 */

export type RecoveryKind =
  | "unused_slot"
  | "missed_visit"
  | "unbooked_followup"
  | "outstanding_balance"
  | "incomplete_plan";

export type ReconciliationStatus =
  | "CONSISTENT"
  | "PENDING_RECONCILIATION"
  | "CONFLICT_DETECTED"
  | "RECONCILIATION_REQUIRED"
  | "RESOLVED";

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
  /**
   * Authorized financial obligation (invoice / contractual receivable) in minor units.
   * Absent/undefined/0 with no void → not a receivable (potential/booking alone never creates due).
   */
  obligationMinor?: number;
  /** When true, obligation is voided / written off for due purposes. */
  obligationVoided?: boolean;
  collectedMinor: number;
  cancelledMinor: number;
  refundedMinor: number;
  currency?: string;
};

export type FoldConflict = {
  transactionId: string;
  eventId: string;
  reason:
    | "CONFLICTING_IMMUTABLE_PAYLOAD"
    | "EQUAL_VERSION_DIVERGENT_PAYLOAD"
    | "CURRENCY_IDENTITY_VIOLATION";
};

/** Currencies allowed to post into recovery / integrity folds (Egypt + UAE packs). */
export const POSTABLE_CURRENCIES = Object.freeze(["EGP", "AED"] as const);
export type PostableCurrency = (typeof POSTABLE_CURRENCIES)[number];

/**
 * Reject empty, whitespace, unsupported or mismatched currencies before money is posted into folds.
 * Returns the normalized ISO code. Does not invent exchange rates.
 */
export function assertPostableCurrency(currency: string | undefined | null): PostableCurrency {
  const normalized = (currency ?? "").trim().toUpperCase();
  if (!normalized) {
    throw Object.assign(new Error("CURRENCY_REQUIRED"), { code: "CURRENCY_REQUIRED" });
  }
  if (!(POSTABLE_CURRENCIES as readonly string[]).includes(normalized)) {
    throw Object.assign(new Error(`CURRENCY_UNSUPPORTED:${normalized}`), {
      code: "CURRENCY_UNSUPPORTED",
      currency: normalized,
    });
  }
  return normalized as PostableCurrency;
}

export function isPostableCurrency(currency: string | undefined | null): boolean {
  try {
    assertPostableCurrency(currency);
    return true;
  } catch {
    return false;
  }
}

const MONEY_FIELDS = [
  "potentialMinor",
  "bookedMinor",
  "collectedMinor",
  "cancelledMinor",
  "refundedMinor",
] as const;

/**
 * Integer minor units only — reject fractional values (e.g. 30000.25) before fold or persistence.
 * Safe integers only; NaN / Infinity / non-finite refused.
 */
export function assertIntegerMinor(value: number, field = "minor"): number {
  if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value)) {
    throw Object.assign(new Error(`FRACTIONAL_MINOR:${field}`), {
      code: "FRACTIONAL_MINOR",
      field,
      value,
    });
  }
  if (!Number.isSafeInteger(value)) {
    throw Object.assign(new Error(`UNSAFE_INTEGER_MINOR:${field}`), {
      code: "UNSAFE_INTEGER_MINOR",
      field,
      value,
    });
  }
  return value;
}

/**
 * Reject negative minor amounts for recovery money fields (V4-P0-FIN-02).
 * Reversals must be modeled as explicit refundedMinor / void flags — not signed collected.
 */
export function assertNonNegativeMinor(value: number, field = "minor"): number {
  const n = assertIntegerMinor(value, field);
  if (n < 0) {
    throw Object.assign(new Error(`NEGATIVE_MINOR:${field}`), {
      code: "NEGATIVE_MINOR",
      field,
      value: n,
    });
  }
  return n;
}

/**
 * Refuse over-refund snapshots that would silent-clamp net to zero and still look CONSISTENT (V4-P0-FIN-01).
 * Legitimate credits/adjustments belong in separate audited events — not refundedMinor > collectedMinor.
 */
export function assertRefundWithinCollected(
  e: Pick<RecoveryEvent, "collectedMinor" | "refundedMinor">,
): void {
  if (e.refundedMinor > e.collectedMinor) {
    throw Object.assign(new Error("OVER_REFUND"), {
      code: "OVER_REFUND",
      collectedMinor: e.collectedMinor,
      refundedMinor: e.refundedMinor,
    });
  }
}

/** Validate every money field on a recovery event before it enters a fold. */
export function assertRecoveryMoneyIntegers(e: RecoveryEvent): void {
  for (const field of MONEY_FIELDS) {
    assertNonNegativeMinor(e[field], field);
  }
  if (e.obligationMinor != null) assertNonNegativeMinor(e.obligationMinor, "obligationMinor");
  assertRefundWithinCollected(e);
}

export type FoldResult = {
  byTransaction: Map<string, RecoveryEvent>;
  conflicts: FoldConflict[];
};

export type MoneyByCurrency = Record<string, number>;

export type RecoveryTotals = {
  netRecoveredByCurrency: MoneyByCurrency;
  openDueByCurrency: MoneyByCurrency;
};

export type RecoverySummary = {
  reconciliationStatus: ReconciliationStatus;
  finalized: boolean;
  conflicts: FoldConflict[];
  conflictedTransactionIds: string[];
  /** Totals excluding conflicted transactions (safe to report as confirmed). */
  confirmed: RecoveryTotals;
  /**
   * Best-effort fold including surviving non-conflicted snapshots for conflicted txs.
   * Never treat as final when finalized=false.
   */
  provisional: RecoveryTotals;
};

export function netRecovered(e: Pick<RecoveryEvent, "collectedMinor" | "refundedMinor">): number {
  assertNonNegativeMinor(e.collectedMinor, "collectedMinor");
  assertNonNegativeMinor(e.refundedMinor, "refundedMinor");
  assertRefundWithinCollected(e);
  return e.collectedMinor - e.refundedMinor;
}

/**
 * Outstanding due only from an authorized obligation (invoice / contractual receivable).
 * Potential and booked amounts never create a receivable by themselves.
 */
export function balanceDueMinor(
  e: Pick<
    RecoveryEvent,
    "potentialMinor" | "bookedMinor" | "collectedMinor" | "refundedMinor" | "obligationMinor" | "obligationVoided"
  >,
): number {
  if (e.obligationVoided) return 0;
  const obligation = e.obligationMinor;
  if (obligation == null || obligation <= 0) return 0;
  return Math.max(0, obligation - netRecovered(e));
}

function currencyKey(e: Pick<RecoveryEvent, "currency">): string {
  return (e.currency ?? "").trim() || "";
}

function addMinor(map: MoneyByCurrency, currency: string, minor: number): void {
  if (minor === 0 && !(currency in map)) {
    // keep empty maps empty unless there is a non-zero; still allow explicit zeros via callers
  }
  const next = (map[currency] ?? 0) + minor;
  // V4-P0-FIN-03: refuse aggregates that leave IEEE safe-integer range (do not publish rounded wrong totals).
  assertIntegerMinor(next, `aggregate:${currency || "UNSET"}`);
  map[currency] = next;
}

function sortCurrencyKeys(map: MoneyByCurrency): MoneyByCurrency {
  return Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * Fold COMPLETE_SNAPSHOT events by transactionId.
 * - Same eventId + identical payload: idempotent (keep one).
 * - Same eventId + different payload: conflict (excluded from fold).
 * - Different eventIds, same transaction + version, identical material payload: idempotent (keep one).
 * - Different eventIds, same transaction + version, divergent material payload: EQUAL_VERSION_DIVERGENT_PAYLOAD
 *   (never pick money by lexicographic delivery id).
 * - Across versions: highest non-conflicted eventVersion wins.
 * Arrival order must not change the result.
 */
export function foldSnapshots(events: readonly RecoveryEvent[]): FoldResult {
  for (const e of events) assertRecoveryMoneyIntegers(e);

  const byEventId = new Map<string, RecoveryEvent>();
  const conflicts: FoldConflict[] = [];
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
    }
  }

  const byTxVersion = new Map<string, Map<number, RecoveryEvent[]>>();
  for (const e of byEventId.values()) {
    if (conflictedEvents.has(e.id)) continue;
    let byVersion = byTxVersion.get(e.transactionId);
    if (!byVersion) {
      byVersion = new Map();
      byTxVersion.set(e.transactionId, byVersion);
    }
    const group = byVersion.get(e.eventVersion) ?? [];
    group.push(e);
    byVersion.set(e.eventVersion, group);
  }

  const byTransaction = new Map<string, RecoveryEvent>();
  const quarantinedTx = new Set<string>();
  for (const [transactionId, byVersion] of byTxVersion) {
    let best: RecoveryEvent | undefined;
    let lockedCurrency: string | null = null;
    const versions = [...byVersion.keys()].sort((a, b) => a - b);
    for (const version of versions) {
      const group = byVersion.get(version)!;
      const uniquePayloads: RecoveryEvent[] = [];
      for (const e of group) {
        if (!uniquePayloads.some((u) => samePayload(u, e))) uniquePayloads.push(e);
      }
      if (uniquePayloads.length > 1) {
        for (const e of group) {
          conflicts.push({
            transactionId,
            eventId: e.id,
            reason: "EQUAL_VERSION_DIVERGENT_PAYLOAD",
          });
        }
        // Quarantine the whole transaction — never fall back to a lower version's money.
        quarantinedTx.add(transactionId);
        best = undefined;
        continue;
      }
      if (quarantinedTx.has(transactionId)) continue;
      const snap = uniquePayloads[0]!;
      const snapCcy = (snap.currency ?? "").trim().toUpperCase();
      if (lockedCurrency === null) {
        if (snapCcy) lockedCurrency = snapCcy;
      } else if (snapCcy && snapCcy !== lockedCurrency) {
        // Same transaction cannot mutate currency across versions (e.g. EGP → AED).
        for (const e of group) {
          conflicts.push({
            transactionId,
            eventId: e.id,
            reason: "CURRENCY_IDENTITY_VIOLATION",
          });
        }
        if (best) {
          conflicts.push({
            transactionId,
            eventId: best.id,
            reason: "CURRENCY_IDENTITY_VIOLATION",
          });
        }
        quarantinedTx.add(transactionId);
        best = undefined;
        continue;
      }
      best = snap;
    }
    if (best && !quarantinedTx.has(transactionId)) byTransaction.set(transactionId, best);
  }

  return { byTransaction, conflicts };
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
    (a.obligationMinor ?? null) === (b.obligationMinor ?? null) &&
    Boolean(a.obligationVoided) === Boolean(b.obligationVoided) &&
    a.collectedMinor === b.collectedMinor &&
    a.cancelledMinor === b.cancelledMinor &&
    a.refundedMinor === b.refundedMinor &&
    (a.currency ?? "") === (b.currency ?? "")
  );
}

/**
 * Eligible + consent snapshots after fold (one per transaction).
 * Excludes any transaction that has fold conflicts — monthlyImpact must match confirmed totals.
 */
export function attributeOnce(events: readonly RecoveryEvent[]): RecoveryEvent[] {
  const { byTransaction, conflicts } = foldSnapshots(events);
  const conflicted = new Set(conflicts.map((c) => c.transactionId));
  return [...byTransaction.values()]
    .filter((e) => !conflicted.has(e.transactionId) && e.eligible && e.consent)
    .sort((a, b) => a.transactionId.localeCompare(b.transactionId));
}

function totalsFromSnapshots(snaps: readonly RecoveryEvent[]): RecoveryTotals {
  const netRecoveredByCurrency: MoneyByCurrency = {};
  const openDueByCurrency: MoneyByCurrency = {};
  for (const e of snaps) {
    if (!e.eligible || !e.consent) continue;
    const net = netRecovered(e);
    const due = balanceDueMinor(e);
    // Zero-money rows may omit currency; any posted money requires a postable currency.
    if (net !== 0 || due !== 0 || (e.obligationMinor ?? 0) > 0 || e.collectedMinor !== 0 || e.refundedMinor !== 0) {
      const ccy = assertPostableCurrency(e.currency);
      addMinor(netRecoveredByCurrency, ccy, net);
      addMinor(openDueByCurrency, ccy, due);
    } else {
      const ccy = currencyKey(e);
      if (ccy) {
        addMinor(netRecoveredByCurrency, ccy, net);
        addMinor(openDueByCurrency, ccy, due);
      }
    }
  }
  return {
    netRecoveredByCurrency: sortCurrencyKeys(netRecoveredByCurrency),
    openDueByCurrency: sortCurrencyKeys(openDueByCurrency),
  };
}

/** Per-currency net recovered (never mixes currencies into one number). */
export function monthlyImpactByCurrency(events: readonly RecoveryEvent[]): MoneyByCurrency {
  return totalsFromSnapshots(attributeOnce(events)).netRecoveredByCurrency;
}

/**
 * Single-currency net recovered. Throws if attributed snapshots span more than one currency.
 * Events with empty/undefined currency share one bucket.
 */
export function monthlyImpactMinor(events: readonly RecoveryEvent[]): number {
  const by = monthlyImpactByCurrency(events);
  const keys = Object.keys(by);
  if (keys.length > 1) {
    throw new Error(`mixed currencies cannot be aggregated: ${keys.join(",")}`);
  }
  if (keys.length === 0) return 0;
  return by[keys[0]!]!;
}

function scalarOrNull(by: MoneyByCurrency): number | null {
  const keys = Object.keys(by);
  if (keys.length > 1) return null;
  if (keys.length === 0) return 0;
  return by[keys[0]!]!;
}

/**
 * Authoritative recovery summary with reconciliation state.
 * Confirmed totals exclude conflicted transactions entirely.
 */
export function summarizeRecovery(events: readonly RecoveryEvent[]): RecoverySummary {
  const { byTransaction, conflicts } = foldSnapshots(events);
  const conflictedTransactionIds = [...new Set(conflicts.map((c) => c.transactionId))].sort((a, b) =>
    a.localeCompare(b),
  );
  const conflictedSet = new Set(conflictedTransactionIds);

  const confirmedSnaps = [...byTransaction.values()].filter((e) => !conflictedSet.has(e.transactionId));
  const provisionalSnaps = [...byTransaction.values()];

  const confirmed = totalsFromSnapshots(confirmedSnaps);
  const provisional = totalsFromSnapshots(provisionalSnaps);

  let reconciliationStatus: ReconciliationStatus = "CONSISTENT";
  if (conflicts.length > 0) {
    const survivingConflicted = conflictedTransactionIds.some((tid) => byTransaction.has(tid));
    reconciliationStatus = survivingConflicted ? "CONFLICT_DETECTED" : "PENDING_RECONCILIATION";
  }

  const finalized = reconciliationStatus === "CONSISTENT";

  return {
    reconciliationStatus,
    finalized,
    conflicts: [...conflicts].sort((a, b) => a.eventId.localeCompare(b.eventId) || a.transactionId.localeCompare(b.transactionId)),
    conflictedTransactionIds,
    confirmed,
    provisional,
  };
}
