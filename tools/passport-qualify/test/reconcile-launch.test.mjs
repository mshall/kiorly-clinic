import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileMoney, reconcileRecords, hardStopPlan, HARD_STOPS } from '../reconcile.mjs';
import { simulateRollback, waveReadiness, WAVES } from '../launch-sim.mjs';
import { scenarioScale20k } from '../lib/engine-scenarios.mjs';

test('records: import of 20,000 rows reconciles before/after with zero activations (real engine)', async () => {
  const s = await scenarioScale20k();
  const r = reconcileRecords({ before: { records: s.before.records, linked: 0 }, after: { records: s.after.records, linked: 0 }, expectedImported: 20000, activations: s.rep.accountsActivated + s.rep.marketingAudiencesCreated + s.rep.personsLinked });
  assert.deepEqual(r.diffs, []);
  assert.ok(r.ok);
});

test('records: loss, extra rows, silent activation and unmatched links are each reported', () => {
  const loss = reconcileRecords({ before: { records: 100, linked: 0 }, after: { records: 98, linked: 0 }, expectedImported: 0 });
  assert.equal(loss.signals[0].code, 'CRITICAL_RECORD_LOSS');
  assert.ok(!reconcileRecords({ before: { records: 10, linked: 0 }, after: { records: 12, linked: 0 } }).ok);
  assert.ok(!reconcileRecords({ before: { records: 10, linked: 0 }, after: { records: 10, linked: 0 }, activations: 1 }).ok);
  assert.ok(!reconcileRecords({ before: { records: 10, linked: 0 }, after: { records: 10, linked: 2 }, linkedClaims: 1 }).ok);
  assert.ok(reconcileRecords({ before: { records: 10, linked: 0 }, after: { records: 10, linked: 1 }, linkedClaims: 1 }).ok);
});

// Hand-calculated: booking A charged 20,000 refunded 5,000; booking B charged 30,000. net = 45,000.
const L = [
  { id: 'c1', bookingId: 'A', type: 'CHARGE', amountMinor: 20000, currency: 'EGP', idempotencyKey: 'k1' },
  { id: 'r1', bookingId: 'A', type: 'REFUND', amountMinor: 5000, currency: 'EGP', idempotencyKey: 'rk1' },
  { id: 'c2', bookingId: 'B', type: 'CHARGE', amountMinor: 30000, currency: 'EGP', idempotencyKey: 'k2' },
];
test('money: balanced ledger reconciles to the processor to the piastre', () => {
  const r = reconcileMoney(L, { totalChargedMinor: 50000, totalRefundedMinor: 5000 });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.totals.net, 45000);
});
test('money: a repeated idempotency key is a DOUBLE_CHARGE hard stop; a processor difference is UNEXPLAINED', () => {
  const dbl = reconcileMoney([...L, { id: 'c1b', bookingId: 'A', type: 'CHARGE', amountMinor: 20000, currency: 'EGP', idempotencyKey: 'k1' }], { totalChargedMinor: 50000, totalRefundedMinor: 5000 });
  assert.ok(dbl.signals.some((s) => s.code === 'DOUBLE_CHARGE'));
  const diff = reconcileMoney(L, { totalChargedMinor: 50100, totalRefundedMinor: 5000 });
  assert.ok(diff.signals.some((s) => s.code === 'UNEXPLAINED_MONEY_DIFFERENCE'));
  const over = reconcileMoney([...L, { id: 'r2', bookingId: 'B', type: 'REFUND', amountMinor: 30001, currency: 'EGP', idempotencyKey: 'rk2' }], { totalChargedMinor: 50000, totalRefundedMinor: 35001 });
  assert.ok(over.diffs.some((d) => d.includes('exceeds charged')));
  assert.ok(!reconcileMoney([{ id: 'x', bookingId: 'A', type: 'CHARGE', amountMinor: 10.5, currency: 'EGP', idempotencyKey: 'z' }], { totalChargedMinor: 0, totalRefundedMinor: 0 }).ok);
});

test('hard stop plan has the seven steps, an incident owner placeholder, and nothing destructive', () => {
  const p = hardStopPlan([{ code: 'WRONG_PERSON_LINK' }, { code: 'DOUBLE_CHARGE' }]);
  assert.equal(p.steps.length, 7);
  assert.equal(p.destructive, false);
  assert.match(p.steps[3].detail, /NEEDS_FOUNDER_DECISION/);
  assert.ok(p.steps.every((x) => !/DELETE|ERASE|PURGE|REWRITE/.test(x.action)), 'no destructive action name');
  assert.equal(hardStopPlan([]).stop, false);
  assert.throws(() => hardStopPlan([{ code: 'NOT_A_CODE' }]));
  assert.equal(HARD_STOPS.length, 7);
});

test('rollback simulation keeps every booking and every piastre, refuses new discovery and supports existing bookings', () => {
  for (const toState of ['PAUSED', 'ROLLED_BACK']) for (const seed of [1, 7, 42, 99]) {
    const s = simulateRollback({ seed, toState });
    assert.ok(s.ok, JSON.stringify({ seed, toState, inv: s.invariants }));
    assert.equal(s.before.bookings, s.after.bookings);
  }
});

test('wave readiness never reports pilot-eligible or live-commercial and lists missing evidence', () => {
  const progress = new Map([['P05-R006', { status: 'DEPLOYED_TEST' }]]);
  const w = waveReadiness({ progress, acceptance: [{ id: 'A01', status: 'UNVERIFIED' }], hosted: null, rollbackSim: { ok: true }, packsOk: true });
  assert.equal(w.length, WAVES.length);
  assert.ok(w.every((x) => x.pilotEligible === false && x.liveCommercial === false));
  assert.ok(w[0].missingEvidence.length > 0 && w[0].verdict === 'NOT_READY');
  assert.ok(w.every((x) => x.humanGatesOutstanding.length > 0));
});
