// S04 / C12 equivalence tool, round 9 (part 2): exact boundaries of every limit and every pattern (the mutant run found these unpinned). FIXTURE_TESTED, synthetic data.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from './test-env-equivalence.mjs';
import { fixtureSide, evaluate } from './test-env-equivalence.fixture.mjs'; // switches the synthetic guard off in this process

const { rowDigest, ROW_IDS, EQUIVALENT, NOT_EQUIVALENT, UNVERIFIED, snapshot, flagNamesFrom, SCHEMA, FLAG_NAMES } = T;
const bind = (s) => { for (const k of ROW_IDS.slice(0, 9)) s.rows.Q10.outputSha256[k] = rowDigest(s.rows[k]); return s; };
const row = (rep, id) => rep.rows.find((r) => r.id === id);
/** Verdict of row `id` when `mut(row)` is applied to BOTH sides. */
const rv = (id, mut) => { const t = fixtureSide('TEST', new Date()); const d = fixtureSide('DEMO', new Date()); mut(t.rows[id]); mut(d.rows[id]); bind(t); bind(d); return row(evaluate(t, d), id).verdict; };
const set = (id, key, value) => rv(id, (r) => { r[key] = value; });
const ok = (id, key, vals) => { for (const v of vals) assert.equal(set(id, key, v), EQUIVALENT, `${id}.${key} accepts ${String(v).slice(0, 40)}`); };
const no = (id, key, vals) => { for (const v of vals) assert.equal(set(id, key, v), UNVERIFIED, `${id}.${key} rejects ${String(v).slice(0, 40)}`); };

test('snapshot limits are exact: nesting depth 32 (arrays and objects), 1,000,000 nodes, 1,000,000 array items, 1,000,000 string characters', () => {
  const nest = (k, mk) => { let o = 'x'; for (let i = 0; i < k; i++) o = mk(o); return o; };
  const arr = (o) => [o]; const obj = (o) => ({ a: o });
  for (const mk of [arr, obj]) { assert.doesNotThrow(() => snapshot(nest(33, mk))); assert.throws(() => snapshot(nest(34, mk)), (e) => e.code === 'DEPTH_EXCEEDED'); }
  assert.doesNotThrow(() => snapshot(Array.from({ length: 999_999 }, () => ({})))); // 1 array + 999,999 objects = 1,000,000 nodes
  assert.throws(() => snapshot(Array.from({ length: 1_000_000 }, () => ({}))), (e) => e.code === 'NODE_LIMIT' && e.path === '$');
  assert.doesNotThrow(() => snapshot(new Array(1_000_000).fill(0))); assert.throws(() => snapshot(new Array(1_000_001).fill(0)), (e) => e.code === 'NOT_PLAIN_ARRAY');
  assert.doesNotThrow(() => snapshot('a'.repeat(1_000_000))); assert.throws(() => snapshot('a'.repeat(1_000_001)), (e) => e.code === 'STRING_TOO_LONG');
  assert.deepEqual(snapshot({ a: [1, { b: null }] }), { a: [1, { b: null }] });
  assert.deepEqual(snapshot([]), []);
});
test('flagNamesFrom: one-character and digit names are valid names', () => {
  assert.deepEqual(flagNamesFrom({ rows: [{ key: 'a' }] }), ['a']); assert.deepEqual(flagNamesFrom({ rows: [{ key: 'a0' }, { key: 'z9' }] }), ['a0', 'z9']);
  assert.deepEqual(flagNamesFrom({ rows: [{ key: 'a-b.c_d' }] }), ['a-b.c_d']); assert.deepEqual(flagNamesFrom({ rows: [{ key: 'a#' }] }), []); assert.deepEqual(flagNamesFrom({ rows: [{ key: '#a' }] }), []);
  assert.deepEqual(flagNamesFrom({ rows: [{ key: 'ab\n' }] }), []);
});
test('integers: -0, fractions, exact maxima (1e9 default; trust-shape 8, 16, 16) and exact minima', () => {
  ok('Q5', 'pendingMigrations', [0]); no('Q5', 'pendingMigrations', [-0, -1, 0.5, 1e9 + 1, NaN, Infinity, '0', null, true]);
  assert.equal(set('Q5', 'pendingMigrations', 1e9), NOT_EQUIVALENT); // in range, but pending migrations must be 0
  ok('Q8', 'natGateways', [0]); assert.equal(set('Q8', 'natGateways', 1e9), NOT_EQUIVALENT); no('Q8', 'natGateways', [1e9 + 1, -1, -0]);
  const ts = (k, v) => rv('Q6', (r) => { r.trustShape[k] = v; });
  for (const [k, lo, hi] of [['statementCount', 1, 8], ['principalCount', 1, 16], ['conditionCount', 0, 16]]) {
    assert.notEqual(ts(k, lo), UNVERIFIED, `${k} min ${lo}`); assert.notEqual(ts(k, hi), UNVERIFIED, `${k} max ${hi}`);
    assert.equal(ts(k, hi + 1), UNVERIFIED, `${k} ${hi + 1}`); if (lo > 0) assert.equal(ts(k, lo - 1), UNVERIFIED, `${k} ${lo - 1}`); else assert.equal(ts(k, -1), UNVERIFIED);
  }
  for (const k of ['dbRoleCount', 'pendingSynthetic', 'pendingTotal']) { assert.equal(set('Q6', k, 1e9 + 1), UNVERIFIED, k); assert.equal(set('Q6', k, -0), UNVERIFIED, k); assert.notEqual(set('Q6', k, 1e9), UNVERIFIED, k); }
  assert.equal(set('Q9', 'pilotHits', 1e9 + 1), UNVERIFIED); assert.equal(set('Q9', 'pilotHits', -0), UNVERIFIED);
});
test('hex, digest and base64 patterns are anchored on both ends and exact in length', () => {
  const h40 = 'a1b2c3d4e5'.repeat(4);
  ok('Q1', 'sha', [h40]); no('Q1', 'sha', [`#${h40}`, `${h40}#`, `${h40}\n`, h40.slice(1), `${h40}a`, h40.toUpperCase(), 7, null, ['x']]);
  const dg = (x) => `sha256:${x}`; const h64 = 'a1b2c3d4e5f60718'.repeat(4);
  ok('Q2', 'imageDigest', [dg(h64)]); no('Q2', 'imageDigest', [`#${dg(h64)}`, `${dg(h64)}#`, `${dg(h64)}\n`, dg(h64.slice(1)), dg(`${h64}0`), h64, 5]);
  const b = 'aB3+/9xY'.repeat(6).slice(0, 43);
  ok('Q3', 'codeSha256', [`${b}=`]); no('Q3', 'codeSha256', [`#${b}=`, `${b}=#`, `${b}=\n`, b, `${b}==`, `${b.slice(1)}=`, `${b}a=`, `${b.slice(0, 42)}-=`, 3]);
  const mk = (n) => 'a1b2c3d4e5f60718'.repeat(4).slice(0, n);
  for (const k of ROW_IDS.slice(0, 9)) {
    const mutOut = (v) => { const t = fixtureSide('TEST', new Date()); t.rows.Q10.outputSha256[k] = v; return row(evaluate(t, fixtureSide('DEMO', new Date())), 'Q10').verdict; };
    assert.equal(mutOut(mk(63)), UNVERIFIED, k); assert.equal(mutOut(`${mk(64)}0`), UNVERIFIED, k); assert.equal(mutOut(`#${mk(64)}`), UNVERIFIED, k); assert.equal(mutOut(`${mk(64)}#`), UNVERIFIED, k); assert.equal(mutOut(mk(64).toUpperCase()), UNVERIFIED, k);
  }
});
test('text patterns: exact repeat bounds and anchors (handler, runtime, versions, instance class, heads, env names, seed values, reviewer names)', () => {
  const dash = (n) => 'a-'.repeat(n / 2); // n even: n characters, no long alphanumeric run
  ok('Q3', 'handler', [`${dash(32)}.h`, `${dash(8)}/${dash(8)}/${dash(8)}/${dash(8)}.h`, `a.${'_'.repeat(32)}`, `a._`, `${dash(32)}.${'_'.repeat(31)}`, 'a.A', 'a._a9', '0.f', '-.f', '_.f']);
  no('Q3', 'handler', [`${dash(32)}a.h`, `${dash(8)}/${dash(8)}/${dash(8)}/${dash(8)}/${dash(8)}.h`, `a.${'_'.repeat(33)}`, `${dash(32)}.${'_'.repeat(32)}`, `#a.h`, 'a.h#', 'a.h\n', `a/${dash(34)}.h`, 'a/.h', '/a.h', 'a//b.h', 'a.9', 'a.-', 'a.', '.h', `${dash(30)}/${dash(30)}.${'_'.repeat(5)}`]);
  ok('Q3', 'runtime', ['nodejs22.x', 'nodejs00.x', 'python3.9', 'python3.12', 'python3.0', 'java21', 'java00', 'dotnet8', 'dotnet10', 'ruby3.3', 'ruby3.0', 'provided', 'provided.al2023', 'provided.al2000']);
  no('Q3', 'runtime', ['#nodejs22.x', 'nodejs22.x#', 'nodejs22.x\n', 'nodejs22.y', 'python3.123', 'python3.', 'python3x1', 'python2.7', 'java2', 'java211', 'dotnet', 'dotnet123', 'ruby3.', 'ruby3.10', 'ruby33', 'provided.', 'provided.al', 'provided.al20', 'provided.al20234', 'provided.al3023', 'xprovided', 'provided#']);
  ok('Q8', 'engineVersion', ['0', '999', '1.2', '999.999', '1.2.3', '999.999.999', '0.0.0']); no('Q8', 'engineVersion', ['1000', '1.1000', '1.2.1000', '1.2.3.4', '#1', '1#', '1\n', '.1', '1.', '1..2', 'a', '1.a']);
  ok('Q8', 'instanceClass', ['db.aa.aaa', 'db.t4g.micro', `db.${'a'.repeat(8)}.${'b'.repeat(12)}`, 'db.00.000']); no('Q8', 'instanceClass', ['db.a.aaa', 'db.aa.aa', `db.${'a'.repeat(9)}.aaa`, `db.aa.${'b'.repeat(13)}`, '#db.aa.aaa', 'db.aa.aaa#', 'db.aa.aaa\n', 'db.aa.aaa.a', 'db.AA.aaa', 'db..aaa', 'db.aa.']);
  ok('Q10', 'reviewer', ['ab', 'a0', 'a-', `a${'b-'.repeat(23)}b`.slice(0, 48)]); no('Q10', 'reviewer', ['a', `a${'b-'.repeat(24)}`.slice(0, 49), '#ab', 'ab#', 'ab\n', '-ab', '0a', 'Ab', 'a b', '', 1]);
  const head = (a, b) => `${a}_${b}`;
  const heads = (x) => rv('Q5', (r) => { r.heads = x; });
  assert.equal(heads([head('0'.repeat(8), 'a'), head('9'.repeat(14), 'a'), head('20261201', `${'a_'.repeat(40)}`), head('20261201', '_'), head('20261201', '0')]), EQUIVALENT);
  for (const bad of [head('0'.repeat(7), 'a'), head('0'.repeat(15), 'a'), head('20261201', `${'a_'.repeat(40)}a`), `#${head('20261201', 'a')}`, `${head('20261201', 'a')}#`, `${head('20261201', 'a')}\n`, `${'20261201'}a`, head('20261201', '')]) assert.equal(heads([bad]), UNVERIFIED, bad.slice(0, 30));
  const envs = (x) => rv('Q4', (r) => { r.appRunnerKeys = x; });
  assert.equal(envs(['A_B', 'A0_0', `A${'0'.repeat(23)}_${'B'.repeat(24)}`.slice(0, 48), `A${'_B'.repeat(8)}`, `A${'_0'.repeat(8)}`, `${'Z'.repeat(1)}_${'9'.repeat(1)}`, 'PORT', 'TZ', 'A']), EQUIVALENT); // T23: names without an underscore (PORT, TZ) are real
  for (const bad of ['#A_B', 'A_B#', 'A_B\n', `A${'0'.repeat(24)}_B`, `A_${'B'.repeat(25)}`, `A${'_B'.repeat(9)}`, 'A_', '_B', 'a_B', 'A_b', '0_B', '-A_B']) assert.equal(envs([bad]), UNVERIFIED, bad.slice(0, 30));
  const seed = (v) => rv('Q4', (r) => { r.seedVariables.ENV_TAG = v; });
  for (const g of ['0', 'a', '9z', 'a0_.,:-', `a${'0'.repeat(23)}.${'1'.repeat(23)}.${'2'.repeat(15)}`]) assert.equal(seed(g), EQUIVALENT, g);
  for (const b of ['', '-a', '_a', '.a', ',a', ':a', 'A', '#a', 'a#', 'a\n', 'a b', `a${'0'.repeat(63)}`]) assert.equal(seed(b), UNVERIFIED, b.slice(0, 20));
  assert.equal(seed(`a${'0.'.repeat(127)}`), EQUIVALENT); // 255 characters (T23: the real Demo SEED_ALLOWED_OPERATIONS is 129), no long run
  assert.equal(seed(`a${'0.'.repeat(127)}00`), UNVERIFIED); // 257 characters
});
test('the long-unbroken-run guard: 24 characters pass, 25 fail, in text and host fields; separators break a run', () => {
  const seed = (v) => rv('Q4', (r) => { r.seedVariables.ENV_TAG = v; });
  assert.equal(seed('a'.repeat(24)), EQUIVALENT); assert.equal(seed('a'.repeat(25)), UNVERIFIED); assert.equal(seed(`${'a'.repeat(24)}-${'b'.repeat(24)}`), EQUIVALENT); assert.equal(seed('A'.repeat(1) + 'a'.repeat(24)), UNVERIFIED);
  const origin = (h) => rv('Q8', (r) => { r.cloudfrontOrigins = [h]; });
  assert.equal(origin(`${'a'.repeat(24)}.kiorly.com`), EQUIVALENT); assert.equal(origin(`${'a'.repeat(25)}.kiorly.com`), UNVERIFIED); assert.equal(origin(`${'a'.repeat(24)}.${'b'.repeat(24)}.kiorly.com`), EQUIVALENT);
  assert.equal(origin(`${'a-'.repeat(20)}a.kiorly.com`), EQUIVALENT);
});
test('enumerations: every allowed value is accepted and anything else is rejected (engine, applicant status, trust shape words, mode, coordinator decision)', () => {
  ok('Q8', 'engine', ['postgres', 'aurora-postgresql']); no('Q8', 'engine', ['mysql', 'Postgres', 'postgres ', '', 1]);
  const st = (v) => rv('Q6', (r) => { r.applicantStatus = v; });
  for (const v of ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'WITHDRAWN', 'EXPIRED', 'DRAFT', 'SUBMITTED', 'UNDER_REVIEW']) assert.equal(st(v), EQUIVALENT, v);
  for (const v of ['pending', 'UNKNOWN', 'APPROVED ', '']) assert.equal(st(v), UNVERIFIED, v);
  const ts = (k, v) => rv('Q6', (r) => { r.trustShape[k] = v; });
  for (const v of ['sts:AssumeRole', 'sts:AssumeRoleWithWebIdentity', 'sts:AssumeRoleWithSAML']) assert.equal(ts('action', v), EQUIVALENT, v); assert.equal(ts('action', 'sts:*'), UNVERIFIED);
  for (const v of ['aws', 'federated', 'service']) assert.equal(ts('principalType', v), EQUIVALENT, v); assert.equal(ts('principalType', '*'), UNVERIFIED);
  assert.equal(ts('effect', 'allow'), EQUIVALENT); assert.equal(ts('effect', 'deny'), NOT_EQUIVALENT); assert.equal(ts('effect', 'Allow'), UNVERIFIED);
  ok('Q9', 'mode', ['mock']); assert.equal(set('Q9', 'mode', 'live'), NOT_EQUIVALENT); assert.equal(set('Q9', 'mode', 'sandbox'), NOT_EQUIVALENT); no('Q9', 'mode', ['Mock', 'prod', '']);
  ok('Q10', 'coordinatorDecision', ['RECORDED']); assert.equal(set('Q10', 'coordinatorDecision', 'PENDING'), NOT_EQUIVALENT); assert.equal(set('Q10', 'coordinatorDecision', 'DECLINED'), NOT_EQUIVALENT); no('Q10', 'coordinatorDecision', ['recorded', 'X']);
});
test('direct schema calls: arrays reject holes and non-arrays, maps reject non-objects and empty objects, every problem names a fixed path', () => {
  const heads = (v) => SCHEMA.Q5({ heads: v, pendingMigrations: 0 }, 'Q5');
  assert.deepEqual(heads(['20261201_a']), []);
  assert.ok(heads([, '20261201_a'].concat([])).some((p) => /hole at index 0/.test(p))); assert.ok(heads('x').some((p) => /must be an array/.test(p))); assert.ok(heads([]).some((p) => /1\.\.1000 items/.test(p)));
  assert.ok(heads(new Array(1001).fill('20261201_a')).some((p) => /1\.\.1000 items/.test(p))); assert.deepEqual(heads(new Array(1000).fill('20261201_a')), []);
  const q7 = (v) => SCHEMA.Q7({ flags: v, launchLockedUnchanged: true }, 'Q7');
  assert.ok(q7(5).some((p) => /must be an object/.test(p))); assert.ok(q7([]).some((p) => /must be an object/.test(p))); assert.ok(q7(null).some((p) => /must be an object/.test(p)));
  assert.ok(q7({}).some((p) => /at least one entry/.test(p)));
  const full = Object.fromEntries(FLAG_NAMES.map((k) => [k, true])); assert.deepEqual(q7(full), []);
  assert.ok(q7({ ...full, zz: true }).some((p) => /key outside the allow-list/.test(p))); assert.ok(q7({ ...full, [FLAG_NAMES[0]]: 'x' }).some((p) => /must be a boolean/.test(p)));
  const noFirst = { ...full }; delete noFirst[FLAG_NAMES[0]]; assert.ok(q7(noFirst).some((p) => /is missing 1 required key/.test(p)));
  assert.ok(q7({ zz: true, yy: true }).some((p) => /is missing \d+ required key/.test(p)));
  const o = SCHEMA.Q9({ pilotHits: 0, mode: 'mock', extra: 1 }, 'Q9'); assert.ok(o.some((p) => /unknown or prototype key/.test(p))); assert.ok(SCHEMA.Q9({ mode: 'mock' }, 'Q9').includes('Q9.pilotHits missing'));
});

test('handler: every path segment may be 32 characters and not 33, with up to three slashes; the whole string is at most 64', () => {
  const dash = (n) => 'a-'.repeat(n / 2);
  ok('Q3', 'handler', [`a/${dash(32)}.h`, `${dash(32)}/a.h`, `a/b/${dash(32)}.h`, `${dash(16)}/${dash(16)}/${dash(16)}/${dash(8)}.h`.slice(0, 64), `${dash(32)}.${'_'.repeat(31)}`]);
  no('Q3', 'handler', [`a/${dash(32)}a.h`, `${dash(32)}a/a.h`, `a/b/${dash(32)}a.h`, `${dash(32)}.${'_'.repeat(32)}`, `${dash(32)}/${dash(32)}.h`]);
  const exact64 = `${dash(30)}/${dash(20)}.${'_'.repeat(12)}`; assert.equal(exact64.length, 64); ok('Q3', 'handler', [exact64]);
  const exact65 = `${dash(30)}/${dash(20)}.${'_'.repeat(13)}`; assert.equal(exact65.length, 65); no('Q3', 'handler', [exact65]);
});
test('environment variable names: first part up to 24, each later part up to 24, at most 8 later parts, whole name at most 64', () => {
  const ok1 = (x) => assert.equal(rv('Q4', (r) => { r.appRunnerKeys = [x]; }), EQUIVALENT, x); const no1 = (x) => assert.equal(rv('Q4', (r) => { r.appRunnerKeys = [x]; }), UNVERIFIED, x);
  const a24 = `A${'0'.repeat(23)}`; const b24 = 'B'.repeat(24);
  ok1(`${a24}_${b24}_${'C'.repeat(14)}`.slice(0, 64)); // exactly 64 characters
  assert.equal(`${a24}_${b24}_${'C'.repeat(14)}`.length, 64); no1(`${a24}_${b24}_${'C'.repeat(15)}`); // 65
  ok1(`${a24}_${'B'.repeat(23)}`); ok1(`A_${b24}`); no1(`${a24}0_B`); no1(`A_${b24}B`);
  ok1(`A${'_B'.repeat(8)}`); no1(`A${'_B'.repeat(9)}`);
});
test('names (reviewer, builders): 48 characters pass, 49 fail, for the reviewer and for every builder', () => {
  const n48 = `a${'b-'.repeat(23)}b`; const n49 = `${n48}b`; assert.equal(n48.length, 48);
  const rev = (v) => rv('Q10', (r) => { r.reviewer = v; r.builders = ['builder-x']; }); assert.equal(rev(n48), EQUIVALENT); assert.equal(rev(n49), UNVERIFIED);
  const bld = (v) => rv('Q10', (r) => { r.builders = v; }); assert.equal(bld([n48]), EQUIVALENT); assert.equal(bld([n49]), UNVERIFIED); assert.equal(bld(['ok-name', n49]), UNVERIFIED); assert.equal(bld(['ok-name', n48]), EQUIVALENT); assert.equal(bld(['a']), UNVERIFIED);
});
test('capturedAt format: exact shape, optional 1 to 3 fraction digits, anchored, real dates only', () => {
  const stamp = (v) => { const t = fixtureSide('TEST', new Date()); const d = fixtureSide('DEMO', new Date()); t.rows.Q9.capturedAt = v; d.rows.Q9.capturedAt = v; bind(t); bind(d); return row(evaluate(t, d), 'Q9').verdict; };
  const iso = new Date().toISOString(); const noMs = `${iso.slice(0, 19)}Z`;
  for (const g of [iso, noMs, `${iso.slice(0, 19)}.1Z`, `${iso.slice(0, 19)}.12Z`, `${iso.slice(0, 19)}.123Z`]) assert.equal(stamp(g), EQUIVALENT, g);
  for (const b of [`${iso.slice(0, 19)}.Z`, `${iso.slice(0, 19)}.1234Z`, `x${iso}`, ` ${iso}`, `${iso} `, `${iso}x`, `${iso}\n`, `${iso.slice(0, 19)}+00:00`, iso.slice(0, 19), `${iso.slice(0, 10)} ${iso.slice(11, 19)}Z`, '2026-02-31T00:00:00Z', '2026-13-01T00:00:00Z', 12345, null, true, {}, []]) assert.equal(stamp(b), UNVERIFIED, String(b));
});
test('duplicate keys: empty keys, escaped quotes, and brackets or commas inside strings are handled exactly', () => {
  for (const t of ['{"":1,"":2}', '{"\\"\\"":1,"\\"\\"":2}', '{"a,b":1,"a,b":2}', '{"k":"],{[","a":1,"a":2}', '{"k":"}","a":1,"a":2}', '{"k":["x,y","]"],"a":1,"a":2}', '{"a":"\\\\","b":1,"b":2}', '{"a\\"":1,"a\\"":2}']) { JSON.parse(t); assert.equal(T.duplicateKeyFound(t), true, t); }
  for (const t of ['{"":1,"a":2}', '{"\\"\\"":1,"\\"":2}', '{"a,b":1,"a":2}', '{"k":"],{[","a":1,"b":2}', '{"k":"}","a":1,"b":2}', '{"a":"\\\\","b":1,"c":2}', '{"a\\"":1,"a":2}', '{"a":"x","a2":"x"}']) { JSON.parse(t); assert.equal(T.duplicateKeyFound(t), false, t); }
  assert.equal(T.duplicateKeyFound('[1,2,{"a":1},{"a":2}]'), false);
});
test('renderJson is two-space indented JSON', () => { assert.equal(T.renderJson({ a: [1] }), '{\n  "a": [\n    1\n  ]\n}'); });
test('evidence keeps every enumerated word as itself (not a tag), including the trust-shape and applicant words', () => {
  const t = fixtureSide('TEST', new Date()); const d = fixtureSide('DEMO', new Date()); const rep = evaluate(t, d);
  assert.equal(row(rep, 'Q6').evidence.TEST.applicantStatus, t.rows.Q6.applicantStatus); assert.equal(row(rep, 'Q6').evidence.TEST.trustShape.effect, 'allow'); assert.equal(row(rep, 'Q6').evidence.TEST.trustShape.action, t.rows.Q6.trustShape.action);
  assert.equal(row(rep, 'Q6').evidence.TEST.trustShape.principalType, t.rows.Q6.trustShape.principalType); assert.equal(row(rep, 'Q8').evidence.TEST.engine, t.rows.Q8.engine); assert.equal(row(rep, 'Q10').evidence.TEST.coordinatorDecision, 'RECORDED');
});
test('cross checks annotate only rows that are already NOT_EQUIVALENT or turn EQUIVALENT ones; an UNVERIFIED row is never given a cross-check reason', () => {
  const t = fixtureSide('TEST', new Date()); const d = fixtureSide('DEMO', new Date()); t.rows.Q4.seedVariables.MODE = 'live'; d.rows.Q4.seedVariables = { bad: 1 }; bind(t); bind(d);
  const rep = evaluate(t, d); const q4 = row(rep, 'Q4'); assert.equal(q4.verdict, UNVERIFIED); assert.ok(!q4.reasons.some((x) => /DIFFERS/.test(x)), q4.reasons.join('|'));
  const t2 = fixtureSide('TEST', new Date()); const d2 = fixtureSide('DEMO', new Date()); t2.rows.Q4.seedVariables.MODE = 'live'; t2.rows.Q9.mode = 'mock'; d2.rows.Q4.seedVariables.MODE = 'live'; d2.rows.Q9.mode = 'mock'; bind(t2); bind(d2);
  const r2 = evaluate(t2, d2); assert.ok(row(r2, 'Q4').reasons.includes('TEST seedVariables.MODE: NOT_MOCK')); assert.ok(row(r2, 'Q4').reasons.includes('TEST Q4.MODE: DIFFERS_FROM_Q9')); assert.ok(row(r2, 'Q9').reasons.includes('TEST Q9.mode: DIFFERS_FROM_Q4'));
  const t3 = fixtureSide('TEST', new Date()); const d3 = fixtureSide('DEMO', new Date()); t3.rows.Q4.seedVariables.MODE = 'live'; t3.rows.Q9.mode = 'sandbox'; bind(t3); bind(d3);
  const r3 = evaluate(t3, d3); assert.equal(row(r3, 'Q9').verdict, NOT_EQUIVALENT);
});
test('an exception while reading the options becomes a fixed INVALID_INPUT with the default flags (clock not overridden, demo not treated as test)', () => {
  const t = fixtureSide('TEST', new Date()); const d = fixtureSide('DEMO', new Date());
  const rep = T.evaluate(t, d, { get now() { throw new Error('boom secret-text'); }, allowSynthetic: true });
  assert.equal(rep.verdict, 'INVALID_INPUT'); assert.deepEqual(rep.errors, ['INTERNAL_ERROR at $']); assert.deepEqual(rep.rows, []); assert.equal(rep.clockOverridden, false); assert.equal(rep.demoTreatedAsTest, false); assert.deepEqual(rep.labels, ['demo_is_not_test']);
  assert.ok(!JSON.stringify(rep).includes('boom'));
});
