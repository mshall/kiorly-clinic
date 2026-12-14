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
};

export function netRecovered(e: Pick<RecoveryEvent, "collectedMinor" | "refundedMinor">): number {
  return Math.max(0, e.collectedMinor - e.refundedMinor);
}

/** Billed amount still owed after collections net of refunds (COMPLETE_SNAPSHOT fields). */
export function balanceDueMinor(
  e: Pick<RecoveryEvent, "potentialMinor" | "bookedMinor" | "collectedMinor" | "refundedMinor">,
): number {
  const billed = Math.max(e.potentialMinor, e.bookedMinor);
  return Math.max(0, billed - netRecovered(e));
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

  const byTransaction = new Map<string, RecoveryEvent>();
  for (const e of byEventId.values()) {
    if (conflictedEvents.has(e.id)) continue;
    const cur = byTransaction.get(e.transactionId);
    if (!cur || e.eventVersion > cur.eventVersion || (e.eventVersion === cur.eventVersion && e.id.localeCompare(cur.id) > 0)) {
      byTransaction.set(e.transactionId, e);
    }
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
    a.collectedMinor === b.collectedMinor &&
    a.cancelledMinor === b.cancelledMinor &&
    a.refundedMinor === b.refundedMinor &&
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

export function monthlyImpactMinor(events: readonly RecoveryEvent[]): number {
  return attributeOnce(events).reduce((s, e) => s + netRecovered(e), 0);
}
