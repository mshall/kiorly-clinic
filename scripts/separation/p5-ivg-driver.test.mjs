import test from 'node:test';
import assert from 'node:assert/strict';
import { pct, summarize, providerIdOf, holdRefOf, slotAt, pacer, verdict, RUN_RE, V4_CASES, v4Verdict, verticalEventBody, judgeSteps, judgeCase6, judgeCase8, judgeCase9, ownerOutageAnswerOk, runCase6, runCase7, runCase8, runCase9, parseV4Extra, exitCodeOf, createFaultTracker } from './p5-ivg-driver.mjs';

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

// ───────────────────────────── V4 cases 6 to 9 (W668) ─────────────────────────────
const cs = (over = {}) => V4_CASES.map((n) => ({ n, verdict: 'PASS', ...(over[n] ? { verdict: over[n] } : {}) }));
test('v4Verdict: PASS only when all nine distinct cases PASS (mutants: any FAIL, NOT_RUN, missing, duplicate, unknown or odd verdict turns it)', () => {
  assert.equal(v4Verdict(cs()), 'PASS');
  for (const n of V4_CASES) { assert.equal(v4Verdict(cs({ [n]: 'FAIL' })), 'FAIL'); assert.equal(v4Verdict(cs({ [n]: 'NOT_RUN' })), 'PARTIAL'); }
  assert.equal(v4Verdict(cs().slice(0, 8)), 'PARTIAL'); // a case that never reported is not a pass
  assert.equal(v4Verdict([...cs().slice(0, 8), { n: 8, verdict: 'PASS' }]), 'FAIL'); // duplicate number
  assert.equal(v4Verdict([...cs().slice(0, 8), { n: 10, verdict: 'PASS' }]), 'FAIL'); // unknown case
  assert.equal(v4Verdict(cs({ 9: 'PARTIAL' })), 'FAIL'); assert.equal(v4Verdict(cs({ 9: undefined, 3: 'pass' })), 'FAIL');
  assert.equal(v4Verdict([]), 'PARTIAL');
});
test('verticalEventBody carries the contract envelope for the kiorly source (PHYSIO, mock org) and the hold id', () => {
  const b = JSON.parse(verticalEventBody({ type: 'VerticalBookingHeld', eventId: 'e1', holdId: 'h1', data: { channel: 'KIORLY_APP' }, now: 0 }));
  assert.equal(b.eventId, 'e1'); assert.equal(b.type, 'VerticalBookingHeld'); assert.equal(b.target, 'KIORLY'); assert.equal(b.aggregateId, 'h1'); assert.equal(b.aggregateType, 'VerticalBookingHold');
  assert.deepEqual(b.data, { holdId: 'h1', product: 'PHYSIO', orgRef: 'mock-physio-1', channel: 'KIORLY_APP' });
});

// A faithful model of the Provider's vertical event rules (vertical-events.service.ts) and of its eventId receipt, used as the fixture; the mutants below break one rule each.
function fixture(mut = {}) {
  let t = 1_000_000; const rowsById = new Map(); const byHold = new Map(); const seen = new Set(); let seq = 0;
  const io = {
    run: 'abcd', now: () => t,
    async newHold() { const id = `b${++seq}`; const row = { id, holdId: `H${seq}`, status: 'HELD', expiresMs: t + 5 * 60_000 }; rowsById.set(id, row); byHold.set(row.holdId, row); return { id, holdId: row.holdId, startsAt: 'a', endsAt: 'b' }; },
    async event(type, holdId, data, eventId) {
      if (mut.http500) return { http: 500, answer: null };
      if (seen.has(eventId) && !mut.noDedupe) return { http: 200, answer: mut.dupAnswer ?? 'DUPLICATE' };
      seen.add(eventId); const b = byHold.get(holdId); if (!b) return { http: 200, answer: 'IGNORED' };
      if (type === 'VerticalBookingHeld') { if (data.channel !== 'KIORLY_APP' || b.status !== 'HELD') return { http: 200, answer: mut.heldAfterFinalApplied ? 'APPLIED' : 'IGNORED' }; if (!mut.heldNoEffect) b.expiresMs = Date.parse(data.holdExpiresAt); if (mut.dupExtraRow) { const r = { ...b, id: 'x' + seq }; rowsById.set(r.id, r); } return { http: 200, answer: 'APPLIED' }; }
      const o = data.outcome;
      if (!['CONFIRMED', 'EXPIRED', 'RELEASED'].includes(o)) return { http: 200, answer: 'IGNORED' };
      const ok = b.status === 'HELD' || (b.status === 'CONFIRMED' && o === 'RELEASED') || (mut.finalMovesBack && ['RELEASED', 'EXPIRED'].includes(b.status));
      if (!ok) return { http: 200, answer: 'IGNORED' };
      b.status = o; return { http: 200, answer: 'APPLIED' };
    },
    async rowOf(id) { const r = rowsById.get(id); return r ? { status: r.status, expiresMs: r.expiresMs } : null; },
    async rowsForHold(h) { return [...rowsById.values()].filter((r) => r.holdId === h).length; },
  };
  return io;
}
test('case 6 PASS on the faithful model; each mutant (no dedupe, wrong duplicate answer, no effect, extra row, HTTP 500) turns it red', async () => {
  assert.equal((await runCase6(fixture())).v, 'PASS');
  for (const m of [{ noDedupe: true }, { dupAnswer: 'APPLIED' }, { dupAnswer: 'IGNORED' }, { heldNoEffect: true }, { dupExtraRow: true }, { http500: true }]) assert.equal((await runCase6(fixture(m))).v, 'FAIL', JSON.stringify(m));
  assert.equal((await runCase6({ ...fixture(), newHold: async () => null })).v, 'FAIL');
});
test('judgeCase6 mutants: every single wrong observation is red', () => {
  const good = { first: { http: 200, answer: 'APPLIED' }, dup: { http: 200, answer: 'DUPLICATE' }, rowsForHold: 1, afterFirst: { status: 'HELD', expiresMs: 5000 }, afterDup: { status: 'HELD', expiresMs: 5000 }, expectExpiresMs: 5000 };
  assert.equal(judgeCase6(good).ok, true);
  const muts = [{ first: { http: 200, answer: 'IGNORED' } }, { first: { http: 503, answer: 'APPLIED' } }, { dup: { http: 200, answer: 'APPLIED' } }, { dup: { http: 500, answer: 'DUPLICATE' } }, { rowsForHold: 2 }, { rowsForHold: 0 }, { rowsForHold: -1 },
    { afterFirst: { status: 'CONFIRMED', expiresMs: 5000 } }, { afterDup: { status: 'EXPIRED', expiresMs: 5000 } }, { afterFirst: { status: 'HELD', expiresMs: 9999 } }, { afterDup: { status: 'HELD', expiresMs: 6000 } }, { afterFirst: undefined }, { afterDup: { status: 'HELD', expiresMs: null } }];
  for (const m of muts) assert.equal(judgeCase6({ ...good, ...m }).ok, false, JSON.stringify(m));
});
test('case 7 PASS on the faithful model (10 steps); mutants (final state moves back, late held applied, HTTP 500) turn it red', async () => {
  const r = await runCase7(fixture()); assert.equal(r.v, 'PASS', r.why); assert.match(r.detail, /steps=10/);
  for (const m of [{ finalMovesBack: true }, { heldAfterFinalApplied: true }, { http500: true }]) assert.equal((await runCase7(fixture(m))).v, 'FAIL', JSON.stringify(m));
  assert.equal((await runCase7({ ...fixture(), newHold: async () => null })).v, 'FAIL');
});
test('judgeSteps: a wrong answer, a wrong row, a non-200 and an empty list are red; a wrong status can never pass', () => {
  const ok = { name: 's', http: 200, answer: 'APPLIED', expectAnswer: 'APPLIED', row: 'CONFIRMED', expectRow: 'CONFIRMED' };
  assert.equal(judgeSteps([ok]).ok, true);
  for (const m of [{ answer: 'IGNORED' }, { row: 'HELD' }, { http: 202 }, { http: 0 }, { answer: null }, { row: null }]) assert.equal(judgeSteps([{ ...ok, ...m }]).ok, false, JSON.stringify(m));
  assert.equal(judgeSteps([]).ok, false); assert.equal(judgeSteps(undefined).ok, false);
});
const o8 = { stalled: true, restored: true, createdDuring: 24, backlogDuring: 20, backlogAfter: 0, deadBefore: 3, deadAfter: 3, totalDuring: 24, totalAfter: 24, drainWindowS: 150 };
test('judgeCase8: PASS needs a real stall, a drained backlog, 0 new dead, 0 lost; NOT_RUN only when the stall was not exercised; unmeasured is FAIL', () => {
  assert.equal(judgeCase8(o8).v, 'PASS');
  assert.equal(judgeCase8({ ...o8, createdDuring: 0 }).v, 'NOT_RUN'); assert.equal(judgeCase8({ ...o8, backlogDuring: 0 }).v, 'NOT_RUN');
  for (const m of [{ stalled: false }, { restored: false }, { backlogAfter: 1 }, { deadAfter: 4 }, { totalAfter: 23 }, { createdDuring: NaN }, { backlogAfter: NaN }, { deadBefore: -1 }, { totalAfter: undefined }]) assert.equal(judgeCase8({ ...o8, ...m }).v, 'FAIL', JSON.stringify(m));
  assert.equal(judgeCase8({ ...o8, stalled: false, createdDuring: 0 }).v, 'FAIL'); // a failed verb is never downgraded to NOT_RUN
});
function io8(over = {}) {
  let t = 0; let phase = 'up'; let created = 0; let stuck = 0; const verbs = [];
  const base = {
    now: () => t, sleep: async (ms) => { t += ms; if (phase === 'up' && stuck > 0 && !over.neverDrain) stuck = Math.max(0, stuck - 10); },
    async host(v) { verbs.push(v); if (v === 'mp-stop') phase = 'down'; if (v === 'mp-start') phase = 'up'; return { ok: !(over.failVerb === v) }; },
    async traffic(n) { created += over.noRows ? 0 : n; stuck += over.noBacklog ? 0 : (over.noRows ? 0 : n); },
    async outbox() { return over.unmeasured ? null : { total: created - (over.lose ?? 0) * (phase === 'up' ? 1 : 0), pendingLike: stuck, dead: 0 }; },
    async deadTotal() { return over.deadGrows && phase === 'up' && verbs.includes('mp-start') ? 5 : 2; },
    trafficN: 24, drainS: 60,
  };
  return { io: base, verbs };
}
test('case 8 runner: PASS when the backlog builds and drains; restore verb always runs; mutants are red or NOT_RUN as specified', async () => {
  const a = io8(); const r = await runCase8(a.io); assert.equal(r.v, 'PASS', r.why); assert.deepEqual(a.verbs, ['mp-stop', 'mp-start']);
  assert.equal((await runCase8(io8({ neverDrain: true }).io)).v, 'FAIL');
  assert.equal((await runCase8(io8({ deadGrows: true }).io)).v, 'FAIL');
  assert.equal((await runCase8(io8({ lose: 3 }).io)).v, 'FAIL');
  assert.equal((await runCase8(io8({ unmeasured: true }).io)).v, 'FAIL');
  assert.equal((await runCase8(io8({ failVerb: 'mp-stop' }).io)).v, 'FAIL');
  assert.equal((await runCase8(io8({ failVerb: 'mp-start' }).io)).v, 'FAIL');
  assert.equal((await runCase8(io8({ noRows: true }).io)).v, 'NOT_RUN');
  assert.equal((await runCase8(io8({ noBacklog: true }).io)).v, 'NOT_RUN');
  const boom = io8(); boom.io.traffic = async () => { throw new Error('x'); };
  await assert.rejects(runCase8(boom.io)); assert.deepEqual(boom.verbs, ['mp-stop', 'mp-start']); // even on a throw the Marketplace is started again
});
test('ownerOutageAnswerOk accepts only a typed 503 UNAVAILABLE without a result (mutants: 200 empty, 200 result, 500, 504, wrong code, transport error, result present)', () => {
  for (const code of ['UNAVAILABLE', 'SERVICE_UNAVAILABLE', 'ZONE_READ_UNAVAILABLE', 'OWNER_BINDING_UNAVAILABLE']) assert.equal(ownerOutageAnswerOk({ http: 503, code, hasResult: false }), true);
  for (const a of [{ http: 200, code: null, hasResult: true }, { http: 200, code: 'UNAVAILABLE', hasResult: true }, { http: 500, code: 'PORT_HANDLER_FAILED', hasResult: false }, { http: 504, code: 'UNAVAILABLE', hasResult: false }, { http: 503, code: 'PORT_HANDLER_FAILED', hasResult: false }, { http: 503, code: 'UNAVAILABLE', hasResult: true }, { http: 0, code: null, hasResult: false, err: 'ECONNRESET' }, { http: 503, code: null, hasResult: false }, undefined])
    assert.equal(ownerOutageAnswerOk(a), false, JSON.stringify(a));
});
function io9(over = {}) {
  let blocked = false; const verbs = []; let t = 0; let downReads = 0;
  return { verbs, io: {
    now: () => t, sleep: async (ms) => { t += ms; }, reads: 8, recoverS: 30,
    async newHold() { return over.noHold ? null : { id: 'b1' }; },
    async host(v) { verbs.push(v); if (v === 'db-block') blocked = true; if (v === 'db-unblock') blocked = false; return { ok: !(over.failVerb === v) }; },
    async ownerRead() {
      if (!blocked) { if (over.baseline) return over.baseline; if (over.neverRecover && downReads > 0) return { http: 503, code: 'UNAVAILABLE', hasResult: false }; return { http: 200, hasResult: true, found: !over.notFound }; }
      downReads++; return over.during ?? { http: 503, code: 'UNAVAILABLE', hasResult: false };
    },
  } };
}
test('case 9 runner: PASS for a typed 503 outage and a clean recovery; mutants (empty success, untyped 500, transport error, no recovery, baseline wrong, verbs failing) are red; unusable port is NOT_RUN', async () => {
  const a = io9(); const r = await runCase9(a.io); assert.equal(r.v, 'PASS', r.why); assert.deepEqual(a.verbs, ['db-block', 'db-unblock']);
  for (const m of [{ during: { http: 200, hasResult: true, found: false } }, { during: { http: 500, code: 'PORT_HANDLER_FAILED', hasResult: false } }, { during: { http: 0, hasResult: false, err: 'ETIMEDOUT' } }, { during: { http: 503, code: 'UNAVAILABLE', hasResult: true } },
    { neverRecover: true }, { notFound: true }, { failVerb: 'db-block' }, { failVerb: 'db-unblock' }, { noHold: true }, { baseline: { http: 500, code: 'X', hasResult: false } }, { baseline: { http: 200, hasResult: true, found: false } }])
    assert.equal((await runCase9(io9(m).io)).v, 'FAIL', JSON.stringify(m));
  for (const http of [401, 403, 404]) assert.equal((await runCase9(io9({ baseline: { http, code: 'PORT_NOT_SERVED', hasResult: false } }).io)).v, 'NOT_RUN');
  const noBlock = io9({ baseline: { http: 404 } }); await runCase9(noBlock.io); assert.deepEqual(noBlock.verbs, []); // an unusable port never touches the host
});
test('judgeCase9 never passes a recovery that is null or a missing during list', () => {
  const good = { baseline: { http: 200, found: true }, blocked: true, unblocked: true, during: [{ http: 503, code: 'UNAVAILABLE', hasResult: false }], recovered: { found: true }, recoveredS: 1 };
  assert.equal(judgeCase9(good).v, 'PASS');
  for (const m of [{ recoveredS: null }, { recovered: null }, { during: [] }, { during: undefined }, { blocked: false }, { unblocked: false }]) assert.equal(judgeCase9({ ...good, ...m }).v, 'FAIL', JSON.stringify(m));
});

// ───────── W678 follow-ups from the W674 review of PR 745 ─────────
test('W678 case 9: when ownerRead THROWS after db-block, db-unblock is still issued (finally) and the throw is not swallowed into a pass', async () => {
  const a = io9(); const real = a.io.ownerRead; let n = 0;
  a.io.ownerRead = async (id) => { n++; if (n === 2) throw new Error('boom'); return real(id); }; // call 1 = baseline, call 2 = first read under db-block
  await assert.rejects(() => runCase9(a.io), /boom/);
  assert.deepEqual(a.verbs, ['db-block', 'db-unblock']); // the restore verb ran
  // and with a throw on a later outage read
  const b = io9(); const realB = b.io.ownerRead; let m = 0; b.io.ownerRead = async (id) => { m++; if (m === 5) throw new Error('late'); return realB(id); };
  await assert.rejects(() => runCase9(b.io), /late/); assert.deepEqual(b.verbs, ['db-block', 'db-unblock']);
});

test('W678 parseV4Extra: only the exact string `apply` applies; every near miss (case, spaces, abbreviations, unset) is dry', () => {
  assert.equal(parseV4Extra('apply'), 'apply');
  for (const v of [undefined, null, '', 'dry', 'Apply', 'APPLY', ' apply', 'apply ', 'apply\n', ' apply ', 'app', 'applyx', 'true', '1', 'yes', 'apply,dry']) assert.equal(parseV4Extra(v), 'dry', JSON.stringify(v));
});

test('W678 exit status is not the verdict: PARTIAL (and PASS) exit 0, FAIL exits 1, a driver stop keeps its own code; the V4 verdict line is the contract', () => {
  const partial = v4Verdict([1, 2, 3, 4, 5].map((n) => ({ n, verdict: 'PASS' })).concat([6, 7, 8, 9].map((n) => ({ n, verdict: 'NOT_RUN' }))));
  assert.equal(partial, 'PARTIAL');
  assert.equal(exitCodeOf({ v4: partial }), 0); // documented: PARTIAL exits 0
  assert.equal(exitCodeOf({ v4: 'PASS' }), 0);
  assert.equal(exitCodeOf({ v4: 'FAIL' }), 1); assert.equal(exitCodeOf({ v1: 'PASS', v4: 'FAIL' }), 1);
  assert.equal(exitCodeOf({}), 0); assert.equal(exitCodeOf({ v4: 'PASS' }, 3), 3); assert.equal(exitCodeOf({ v4: 'FAIL' }, 3), 3);
});

test('W678 fault tracker: on-verbs stay pending until the matching off-verb is acked ok; restoreAll issues exactly the restore verbs (same argument), once; a failed restore is reported', async () => {
  const sent = []; const base = async (v, a = '') => { sent.push(`${v} ${a}`.trim()); return { ok: true }; };
  const t = createFaultTracker(); const host = t.wrap(base);
  assert.deepEqual(t.pending(), []);
  await host('db-block', 'provider'); await host('mp-stop', ''); await host('db-terminate', 'provider'); // db-terminate is not a standing fault
  assert.deepEqual(t.pending(), [{ verb: 'db-unblock', arg: 'provider' }, { verb: 'mp-start', arg: '' }]);
  await host('db-unblock', 'platform'); // wrong argument: provider block stays on
  assert.equal(t.pending().length, 2);
  await host('db-unblock', 'provider'); assert.deepEqual(t.pending(), [{ verb: 'mp-start', arg: '' }]);
  sent.length = 0; const r = await t.restoreAll(base);
  assert.deepEqual(sent, ['mp-start']); assert.deepEqual(r, [{ verb: 'mp-start', arg: '', ok: true }]);
  // an off-verb that is NOT acked leaves the fault pending (so a signal retries it); an on-verb whose ack times out still counts as on
  const t2 = createFaultTracker(); const bad = t2.wrap(async () => ({ ok: false, why: 'ack timeout' }));
  await bad('db-block', 'platform'); assert.equal(t2.pending().length, 1); await bad('db-unblock', 'platform'); assert.equal(t2.pending().length, 1);
  const rr = await t2.restoreAll(async () => { throw new Error('x'); }); assert.deepEqual(rr, [{ verb: 'db-unblock', arg: 'platform', ok: false }]);
});

test('W678 SIGTERM restore set: a fault the run never turned off (hung read under db-block) is exactly what restoreAll would undo (the signal wiring itself is UNVERIFIED without a host)', async () => {
  const sent = []; const t = createFaultTracker(); const host = t.wrap(async (v, a = '') => { sent.push(`${v} ${a}`.trim()); return { ok: true }; });
  const io = io9(); io.io.host = host; let n = 0; const real = io.io.ownerRead;
  io.io.ownerRead = (id) => { n++; if (n === 3) return new Promise(() => {}); return real(id); }; // hangs under db-block: the run never reaches its own db-unblock
  void runCase9(io.io); await new Promise((r) => setImmediate(r));
  assert.deepEqual(t.pending(), [{ verb: 'db-unblock', arg: 'provider' }]); // what the SIGTERM handler would restore
  sent.length = 0; await t.restoreAll(async (v, a) => { sent.push(`${v} ${a}`); return { ok: true }; });
  assert.deepEqual(sent, ['db-unblock provider']);
});
