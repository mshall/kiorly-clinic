/**
 * §04 Radiology — overlapping room/device booking: one winner (administrative).
 */

export type ResourceHold = {
  holdId: string;
  resourceId: string;
  startsAtMs: number;
  endsAtMs: number;
};

export type HoldResult =
  | { ok: true; hold: ResourceHold }
  | { ok: false; code: "RESOURCE_CONFLICT"; winnerHoldId: string };

export function tryAcquireHold(
  existing: readonly ResourceHold[],
  candidate: ResourceHold,
): HoldResult {
  for (const h of existing) {
    if (h.resourceId !== candidate.resourceId) continue;
    const overlap = candidate.startsAtMs < h.endsAtMs && candidate.endsAtMs > h.startsAtMs;
    if (overlap) {
      // First existing hold wins — never lexicographic holdId.
      return { ok: false, code: "RESOURCE_CONFLICT", winnerHoldId: h.holdId };
    }
  }
  return { ok: true, hold: candidate };
}

/** Concurrent requests: sort by request sequence (arrival), not id string. */
export function raceHolds(
  existing: readonly ResourceHold[],
  candidatesInArrivalOrder: readonly ResourceHold[],
): { accepted: ResourceHold[]; rejected: { holdId: string; winnerHoldId: string }[] } {
  const accepted: ResourceHold[] = [...existing];
  const rejected: { holdId: string; winnerHoldId: string }[] = [];
  for (const c of candidatesInArrivalOrder) {
    const r = tryAcquireHold(accepted, c);
    if (r.ok) accepted.push(r.hold);
    else rejected.push({ holdId: c.holdId, winnerHoldId: r.winnerHoldId });
  }
  return { accepted: accepted.slice(existing.length), rejected };
}
