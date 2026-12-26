import test from 'node:test';
import assert from 'node:assert/strict';
import { pct, summarize, providerIdOf, holdRefOf, slotAt, pacer, verdict, RUN_RE } from './p5-ivg-driver.mjs';

test('percentiles use the nearest-rank rule and an empty set gives null', () => {
  const v = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.equal(pct(v, 50), 50); assert.equal(pct(v, 95), 95); assert.equal(pct(v, 99), 99); assert.equal(pct(v, 100), 100);
  assert.equal(pct([], 50), null);
  assert.deepEqual(summarize([5, 1, 3]), { n: 3, p50: 3, p95: 5, p99: 5, max: 5 });
  assert.deepEqual(summarize([]), { n: 0, p50: null, p95: null, p99: null, max: null });
});
test('provider id and hold reference match the Provider derivation (vp1.<base64url json>, kxh_<40 chars>)', () => {
  const id = providerIdOf('PHYSIO', null, 'mock-physio-1');
  assert.equal(id, 'vp1.WyJQSFlTSU8iLCIiLCJtb2NrLXBoeXNpby0xIl0'); // the id the Provider mock lists for the physio centre
  const a = holdRefOf({ sub: 's', providerId: id, serviceRef: 'x', startsAt: '2027-01-01T00:00:00.000Z', key: 'k1' });
  assert.match(a, /^kxh_[A-Za-z0-9_-]{40}$/);
  assert.notEqual(a, holdRefOf({ sub: 's', providerId: id, serviceRef: 'x', startsAt: '2027-01-01T00:00:00.000Z', key: 'k2' }));
  assert.equal(a, holdRefOf({ sub: 's', dependantId: null, providerId: id, serviceRef: 'x', startsAt: '2027-01-01T00:00:00.000Z', key: 'k1' }));
});
test('slots are whole hours, 45 minutes long, distinct per index, inside the 120 day horizon and in the future', () => {
  const base = Date.parse('2026-12-26T10:15:00Z');
  const a = slotAt(0, base), b = slotAt(1, base), z = slotAt(2799, base);
  assert.equal(a.startsAt, '2026-12-28T11:00:00.000Z'); assert.equal(Date.parse(a.endsAt) - Date.parse(a.startsAt), 45 * 60_000);
  assert.equal(Date.parse(b.startsAt) - Date.parse(a.startsAt), 3_600_000);
  assert.ok(Date.parse(z.startsAt) - base < 120 * 86_400_000); assert.ok(Date.parse(a.startsAt) > base);
});
test('the pacer never starts more than the cap per second (fake clock)', async () => {
  let t = 0; const sleeps = []; const take = pacer(10, () => t, async (ms) => { sleeps.push(ms); t += ms; });
  for (let i = 0; i < 11; i++) await take();
  assert.ok(t >= 1000 - 1, `elapsed ${t}`); // 11 starts at 10 per second need at least 1 s
  const none = pacer(0); await none();
});
test('the verdict is PASS only with enough volume and every violation counter at 0', () => {
  assert.equal(verdict({ volumeOk: true, violations: { lost: 0, dup: 0 } }).v, 'PASS');
  assert.equal(verdict({ volumeOk: false, violations: { lost: 0 } }).v, 'FAIL');
  const f = verdict({ volumeOk: true, violations: { lost: 2, dup: 0 } }); assert.equal(f.v, 'FAIL'); assert.match(f.why, /lost=2/);
  assert.equal(verdict({ volumeOk: true, violations: { x: -1 } }).v, 'FAIL'); // -1 means "could not be measured": never a pass
});
test('run id pattern', () => { assert.ok(RUN_RE.test('w561a1')); assert.ok(!RUN_RE.test('A/../x')); assert.ok(!RUN_RE.test('ab')); });
