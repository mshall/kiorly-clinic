// Reconciliation pack: record counts before/after claim and import, and the money ledger. Pure functions over synthetic data.
// Hard-stop codes follow Part A section 30: WRONG_PERSON_LINK, UNAUTHORIZED_DISCLOSURE, CROSS_TENANT_ACCESS, DOUBLE_CHARGE,
// UNEXPLAINED_MONEY_DIFFERENCE, CRITICAL_RECORD_LOSS, UNSAFE_AVAILABILITY.
export const HARD_STOPS = ['WRONG_PERSON_LINK', 'UNAUTHORIZED_DISCLOSURE', 'CROSS_TENANT_ACCESS', 'DOUBLE_CHARGE', 'UNEXPLAINED_MONEY_DIFFERENCE', 'CRITICAL_RECORD_LOSS', 'UNSAFE_AVAILABILITY'];

/** Counts must reconcile: a claim or an import never creates, destroys or silently activates anything. */
export function reconcileRecords({ before, after, expectedImported = 0, linkedClaims = 0, activations = 0 }) {
  const signals = [], diffs = [];
  const want = before.records + expectedImported;
  if (after.records < want) { diffs.push(`records ${after.records} < expected ${want}`); signals.push({ code: 'CRITICAL_RECORD_LOSS', detail: `${want - after.records} record(s) missing` }); }
  if (after.records > want) diffs.push(`records ${after.records} > expected ${want} (unexplained extra rows)`);
  if (activations !== 0) diffs.push(`${activations} automatic activation(s) from import or claim (must be 0)`);
  if ((after.linked ?? 0) - (before.linked ?? 0) !== linkedClaims) diffs.push(`linked delta ${(after.linked ?? 0) - (before.linked ?? 0)} != confirmed claims ${linkedClaims}`);
  return { ok: diffs.length === 0, diffs, signals };
}

/**
 * Ledger rows: { id, bookingId, type: 'CHARGE'|'REFUND'|'FEE', amountMinor (positive integer), currency, idempotencyKey }
 * psp: { totalChargedMinor, totalRefundedMinor } from the processor statement (synthetic).
 */
export function reconcileMoney(rows, psp) {
  const signals = [], diffs = [];
  const seen = new Map();
  const per = new Map();
  for (const r of rows) {
    if (!Number.isInteger(r.amountMinor) || r.amountMinor <= 0) { diffs.push(`${r.id}: amount must be a positive integer of minor units`); continue; }
    if (r.type === 'CHARGE') {
      const k = r.idempotencyKey;
      if (seen.has(k)) signals.push({ code: 'DOUBLE_CHARGE', detail: `${r.id} repeats the idempotency key of ${seen.get(k)} for booking ${r.bookingId}` });
      else seen.set(k, r.id);
    }
    const b = per.get(r.bookingId) ?? { charged: 0, refunded: 0, fees: 0 };
    if (r.type === 'CHARGE' && !(r.idempotencyKey && seen.get(r.idempotencyKey) !== r.id)) b.charged += r.amountMinor;
    if (r.type === 'REFUND') b.refunded += r.amountMinor;
    if (r.type === 'FEE') b.fees += r.amountMinor;
    per.set(r.bookingId, b);
  }
  for (const [id, b] of per) {
    if (b.refunded > b.charged) diffs.push(`booking ${id}: refunded ${b.refunded} exceeds charged ${b.charged}`);
    if (b.charged > 0 && b.fees > b.charged) diffs.push(`booking ${id}: fees ${b.fees} exceed charged ${b.charged}`);
  }
  const ledgerCharged = [...per.values()].reduce((s, b) => s + b.charged, 0);
  const ledgerRefunded = [...per.values()].reduce((s, b) => s + b.refunded, 0);
  const dc = ledgerCharged - psp.totalChargedMinor, dr = ledgerRefunded - psp.totalRefundedMinor;
  if (dc !== 0 || dr !== 0) signals.push({ code: 'UNEXPLAINED_MONEY_DIFFERENCE', detail: `ledger charged ${ledgerCharged} vs processor ${psp.totalChargedMinor} (diff ${dc}); refunded ${ledgerRefunded} vs ${psp.totalRefundedMinor} (diff ${dr})` });
  const net = ledgerCharged - ledgerRefunded;
  return { ok: diffs.length === 0 && signals.length === 0, diffs, signals, totals: { charged: ledgerCharged, refunded: ledgerRefunded, net }, perBooking: Object.fromEntries(per) };
}

/** Response to a hard stop. The plan never contains a destructive reversal of medical or financial history. */
export function hardStopPlan(signals, { incidentOwner = null } = {}) {
  const codes = [...new Set(signals.map((s) => s.code))];
  const bad = codes.filter((c) => !HARD_STOPS.includes(c));
  if (bad.length) throw new Error(`unknown hard-stop code(s): ${bad.join(',')}`);
  if (!codes.length) return { stop: false, steps: [] };
  return {
    stop: true, codes,
    steps: [
      { n: 1, action: 'PAUSE_AFFECTED_ROLLOUT', detail: 'set the affected district/channel to PAUSED (new discovery bookings denied)' },
      { n: 2, action: 'PROTECT_CONTINUITY', detail: 'direct care, existing bookings and off-platform fulfilment keep working' },
      { n: 3, action: 'PRESERVE_RESTRICTED_EVIDENCE', detail: 'snapshot audit log, ledger and claim history to the private evidence store; do not edit or delete' },
      { n: 4, action: 'ASSIGN_INCIDENT_OWNER', detail: incidentOwner ?? 'NEEDS_FOUNDER_DECISION: no incident owner named' },
      { n: 5, action: 'REPAIR', detail: 'additive correction only (compensating entry, unlink with revocation order); never delete or rewrite history' },
      { n: 6, action: 'INDEPENDENT_RETEST', detail: 'a different person reruns the failed journey and the reconciliation pack' },
      { n: 7, action: 'REAPPROVAL', detail: 'accountable go/no-go owner re-approves before the pause is lifted' },
    ],
    destructive: false,
  };
}
