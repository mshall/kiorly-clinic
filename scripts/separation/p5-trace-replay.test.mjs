import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTraces, expectedHistory, record, replay, SHAPES, MIN_TRACES } from './p5-trace-replay.mjs';

/** In-memory owner with the real semantics the driver measured: one active booking per slot, idempotent hold by key, 409 on a taken slot. */
function owner({ bug } = {}) {
  const rows = new Map(); const byKey = new Map(); const slotOwner = new Map(); let n = 0;
  return {
    async hold({ key, slot }) {
      if (byKey.has(key)) return { status: 201, json: { id: byKey.get(key), status: rows.get(byKey.get(key)) } };
      if (slotOwner.has(slot) && ['HELD', 'CONFIRMED'].includes(rows.get(slotOwner.get(slot)))) return { status: 409, json: { code: 'SLOT_UNAVAILABLE' } };
      const id = `b${++n}`; rows.set(id, 'HELD'); byKey.set(key, bug === 'dupe-replay' && byKey.size % 7 === 3 ? undefined : id); slotOwner.set(slot, id);
      if (bug === 'dupe-replay' && byKey.get(key) === undefined) byKey.delete(key);
      return { status: 201, json: { id, status: 'HELD' } };
    },
    async confirm(id) { if (!rows.has(id)) return { status: 404, json: { code: 'BOOKING_NOT_FOUND' } }; if (bug === 'lost-confirm' && Number(id.slice(1)) % 50 === 0) return { status: 200, json: { status: 'CONFIRMED' } }; rows.set(id, 'CONFIRMED'); return { status: 200, json: { status: 'CONFIRMED' } }; },
    async release(id) { if (!rows.has(id)) return { status: 404, json: { code: 'BOOKING_NOT_FOUND' } }; rows.set(id, 'RELEASED'); return { status: 200, json: { status: 'RELEASED' } }; },
    async list() { return { status: 200, json: { items: [...rows].map(([id, status]) => ({ id, status })) } }; },
  };
}

test('generation is deterministic, covers every shape and never shares a slot between traces', () => {
  const a = generateTraces(MIN_TRACES, 7); const b = generateTraces(MIN_TRACES, 7);
  assert.deepEqual(a, b);
  assert.equal(new Set(a.map((t) => t.shape)).size, SHAPES.length);
  const slots = a.flatMap((t) => [...new Set(t.steps.filter((s) => s.op === 'hold').map((s) => s.slot))]);
  assert.equal(new Set(slots).size, slots.length);
  assert.notDeepEqual(generateTraces(10, 1), generateTraces(10, 2));
});
test('reference model per shape', () => {
  const t = (shape) => generateTraces(200, 3).find((x) => x.shape === shape);
  assert.deepEqual(Object.values(expectedHistory(t('hold-release-rehold-confirm'))), ['RELEASED', 'CONFIRMED']);
  assert.deepEqual(Object.values(expectedHistory(t('hold-release'))), ['RELEASED']);
  assert.deepEqual(Object.values(expectedHistory(t('hold-replay-confirm'))), ['CONFIRMED']);
});
test('1,000 traces recorded on one owner and replayed on a fresh one PASS', async () => {
  const traces = generateTraces(MIN_TRACES, 11);
  const rec = await record(traces, owner());
  const res = await replay(rec, owner());
  assert.equal(res.verdict, 'PASS', res.why); assert.equal(res.traces, 1000);
});
test('below the volume threshold is a FAIL even with zero violations', async () => {
  const rec = await record(generateTraces(999, 11), owner());
  const res = await replay(rec, owner());
  assert.equal(res.verdict, 'FAIL'); assert.match(res.why, /volume below threshold/);
});
test('mutation: a lost confirm on the target is caught', async () => {
  const rec = await record(generateTraces(MIN_TRACES, 11), owner());
  const res = await replay(rec, owner({ bug: 'lost-confirm' }));
  assert.equal(res.verdict, 'FAIL'); assert.ok(res.violations.modelMismatch + res.violations.historyMismatch > 0);
});
test('mutation: an idempotent replay that creates a second booking is caught', async () => {
  const rec = await record(generateTraces(MIN_TRACES, 11), owner());
  const res = await replay(rec, owner({ bug: 'dupe-replay' }));
  assert.equal(res.verdict, 'FAIL');
});
test('mutation: an unreadable history is a violation, not a pass', async () => {
  const rec = await record(generateTraces(MIN_TRACES, 11), owner());
  const o = owner(); o.list = async () => ({ status: 500, json: null });
  const res = await replay(rec, o);
  assert.equal(res.verdict, 'FAIL'); assert.equal(res.violations.historyUnreadable, 1000);
});
