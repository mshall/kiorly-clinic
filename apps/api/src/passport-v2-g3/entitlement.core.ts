/**
 * P15 packages and entitlements. The ledger counts units, never money. Money is held by the payment records; this file only reconciles
 * a refund against units. Redeemed units are never reopened by a refund. Held units are not consumed and not available.
 *
 * Entry kinds (append only): ISSUE, HOLD, RELEASE, REDEEM, REVERSE, EXPIRE_HOLD, VOID_REFUND, FREEZE, RESUME, EXPIRE, TRANSFER_OUT, TRANSFER_IN.
 */
export type EntitlementStatus = "ACTIVE" | "FROZEN" | "EXHAUSTED" | "EXPIRED" | "CANCELLED";
export type EntryKind = "ISSUE" | "HOLD" | "RELEASE" | "REDEEM" | "REVERSE" | "EXPIRE_HOLD" | "VOID_REFUND" | "FREEZE" | "RESUME" | "EXPIRE";

export type Counters = { totalUnits: number; redeemedUnits: number; heldUnits: number; voidedUnits: number };
export type Position = Counters & { availableUnits: number; unusedIncludingHolds: number };
export const position = (c: Counters): Position => {
  const unusedIncludingHolds = c.totalUnits - c.redeemedUnits - c.voidedUnits;
  return { ...c, unusedIncludingHolds, availableUnits: unusedIncludingHolds - c.heldUnits };
};

export type Entry = { kind: EntryKind; units: number; holdId?: string | null };
/** Counters are always derivable from the ledger. Reconciliation compares the stored counters with this. */
export function foldLedger(entries: readonly Entry[], totalUnits: number): Counters {
  const holds = new Map<string, number>();
  let redeemed = 0, voided = 0;
  for (const e of entries) {
    if (e.kind === "HOLD") holds.set(e.holdId ?? `h${holds.size}`, e.units);
    else if (e.kind === "RELEASE" || e.kind === "EXPIRE_HOLD") holds.delete(e.holdId ?? "");
    else if (e.kind === "REDEEM") { if (e.holdId && holds.has(e.holdId)) holds.delete(e.holdId); redeemed += e.units; }
    else if (e.kind === "REVERSE") redeemed -= e.units;
    else if (e.kind === "VOID_REFUND") voided += e.units;
  }
  return { totalUnits, redeemedUnits: redeemed, heldUnits: [...holds.values()].reduce((a, b) => a + b, 0), voidedUnits: voided };
}

export type Gate = { ok: true } | { ok: false; reason: "NOT_ACTIVE" | "EXPIRED" | "FROZEN" | "NO_UNITS_AVAILABLE" | "SERVICE_NOT_COVERED" | "BRANCH_NOT_COVERED" | "NOT_ELIGIBLE_PERSON" };
export type Terms = { services: readonly string[]; branches: readonly string[] | "ALL"; expiresAt: Date | null; ownerPatientId: string; familyPatientIds: readonly string[] };
export function canUse(status: EntitlementStatus, t: Terms, c: Counters, ctx: { now: Date; serviceId: string; clinicId: string; patientId: string; units: number }): Gate {
  if (status === "FROZEN") return { ok: false, reason: "FROZEN" };
  if (status !== "ACTIVE") return { ok: false, reason: "NOT_ACTIVE" };
  if (t.expiresAt && t.expiresAt.getTime() <= ctx.now.getTime()) return { ok: false, reason: "EXPIRED" };
  if (t.services.length && !t.services.includes(ctx.serviceId)) return { ok: false, reason: "SERVICE_NOT_COVERED" };
  if (t.branches !== "ALL" && !t.branches.includes(ctx.clinicId)) return { ok: false, reason: "BRANCH_NOT_COVERED" };
  if (ctx.patientId !== t.ownerPatientId && !t.familyPatientIds.includes(ctx.patientId)) return { ok: false, reason: "NOT_ELIGIBLE_PERSON" };
  if (position(c).availableUnits < ctx.units) return { ok: false, reason: "NO_UNITS_AVAILABLE" };
  return { ok: true };
}

/** Cumulative value of the first k units of a package. Exact: valueOf(total) === price, with the remainder spread by rounding, so no cent is lost or invented. */
export const valueOfUnits = (priceMinor: number, totalUnits: number, k: number): number => Math.round((priceMinor * Math.max(0, Math.min(k, totalUnits))) / totalUnits);

export type RefundPlan =
  | { ok: true; unitsToVoid: number; refundableMinor: number; needsHoldRelease: false }
  | { ok: false; reason: "NOT_POSITIVE" | "EXCEEDS_UNUSED_VALUE" | "HELD_UNITS_BLOCK"; maxRefundableMinor: number; maxWithHoldsReleasedMinor: number };
/**
 * Reconcile a refund of `amountMinor` against units. Value that already went to redeemed units is not refundable. Holds protect their units:
 * a refund that would eat into a hold is refused until the hold is released. The units voided are those whose value the refund covers.
 */
export function planRefund(e: { priceMinor: number; paidMinor: number; refundedMinor: number } & Counters, amountMinor: number): RefundPlan {
  const consumedValue = valueOfUnits(e.priceMinor, e.totalUnits, e.redeemedUnits);
  const maxWithHoldsReleased = Math.max(0, e.paidMinor - consumedValue - e.refundedMinor);
  const heldValue = valueOfUnits(e.priceMinor, e.totalUnits, e.heldUnits);
  const maxRefundable = Math.max(0, maxWithHoldsReleased - heldValue);
  const fail = (reason: "NOT_POSITIVE" | "EXCEEDS_UNUSED_VALUE" | "HELD_UNITS_BLOCK"): RefundPlan => ({ ok: false, reason, maxRefundableMinor: maxRefundable, maxWithHoldsReleasedMinor: maxWithHoldsReleased });
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) return fail("NOT_POSITIVE");
  if (amountMinor > maxWithHoldsReleased) return fail("EXCEEDS_UNUSED_VALUE");
  if (amountMinor > maxRefundable) return fail("HELD_UNITS_BLOCK");
  // Units voided: how many whole units the cumulative refund covers, capped by the units that are actually free.
  const unitValue = e.priceMinor / e.totalUnits;
  const cumulative = e.refundedMinor + amountMinor;
  const coveredUnits = unitValue > 0 ? Math.floor((cumulative + 0.5) / unitValue) : 0;
  const unitsToVoid = Math.max(0, Math.min(coveredUnits - e.voidedUnits, position(e).availableUnits));
  return { ok: true, unitsToVoid, refundableMinor: amountMinor, needsHoldRelease: false };
}

/** Freeze and resume move the expiry out by the frozen time, so a freeze never costs the patient validity. */
export function resumeExpiry(expiresAt: Date | null, frozenAt: Date, now: Date): Date | null {
  return expiresAt ? new Date(expiresAt.getTime() + Math.max(0, now.getTime() - frozenAt.getTime())) : null;
}
export const holdTtlMs = 15 * 60_000;
export const holdExpired = (createdAt: Date, now: Date, ttlMs = holdTtlMs): boolean => now.getTime() - createdAt.getTime() >= ttlMs;
