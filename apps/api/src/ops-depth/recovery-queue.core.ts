/**
 * Deterministic revenue-recovery queue. One unique event per recovery; potential ≠ collected.
 */
export type RecoveryKind = "unused_slot" | "missed_visit" | "unbooked_followup" | "outstanding_balance" | "incomplete_plan";

export type RecoveryEvent = {
  id: string;
  kind: RecoveryKind;
  eligible: boolean;
  consent: boolean;
  potentialMinor: number;
  bookedMinor: number;
  collectedMinor: number;
  cancelledMinor: number;
  refundedMinor: number;
};

export function netRecovered(e: RecoveryEvent): number {
  return Math.max(0, e.collectedMinor - e.refundedMinor);
}

export function attributeOnce(events: RecoveryEvent[]): RecoveryEvent[] {
  const seen = new Set<string>();
  return events.filter((e) => {
    if (!e.eligible || !e.consent) return false;
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });
}

export function monthlyImpactMinor(events: RecoveryEvent[]): number {
  return attributeOnce(events).reduce((s, e) => s + netRecovered(e), 0);
}
