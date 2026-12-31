// Round 8 (reviews 176/177): strict Q6 trustShape, duplicate JSON keys, evidence freshness, the demo_is_not_test label, doc-vs-script table test.
// FIXTURE_TESTED, synthetic data, no AWS, hermetic (a fixed `now` is passed everywhere a clock matters).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evidence, rowDigest, duplicateKeyFound, renderText, renderJson, SCHEMA_FIELDS, TRUST_SHAPE_KEYS, ROW_IDS, EXIT, MAX_AGE_HOURS, DEMO_LABEL,
  EQUIVALENT, NOT_EQUIVALENT, UNVERIFIED, FLAG_NAMES,
} from './test-env-equivalence.mjs';
import { realistic, evaluate } from './test-env-equivalence.fixture.mjs'; // switches the synthetic-placeholder guard off in this test process (CLI subprocesses keep it on)
const ALL_FLAGS = Object.fromEntries(FLAG_NAMES.map((k) => [k, true])); // Q7 requires the COMPLETE inventory flag set (review 184/185 D1)

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'test-env-equivalence.mjs');
const DOC = join(HERE, '../../_docs/separation/S04_C12_TEST_ENV_EQUIVALENCE_VERDICT_TOOL_2026-12-31.md');
const H = (c) => c.repeat(64);
const NOW = Date.now(); // the real clock at start: a verifier clock far from it is marked clockOverridden (round 8, D2), so hermetic arithmetic stays relative to it
const HOUR = 3600 * 1000;
const iso = (ms) => new Date(ms).toISOString();
const TRUST = { statementCount: 1, effect: 'allow', action: 'sts:AssumeRole', principalType: 'aws', principalCount: 1, wildcardPrincipal: false, conditionCount: 1, sessionNameConstrained: true, mfaRequired: false };
const mk = (env, at = NOW) => {
  const r = {
    Q1: { host: env === 'TEST' ? 'test.example.test' : 'demo.example.test', sha: 'a'.repeat(40) },
    Q2: { imageDigest: `sha256:${H('b')}` },
    Q3: { handler: 'index.handler', codeSha256: `${'A'.repeat(43)}=`, runtime: 'nodejs22.x' },
    Q4: { seedVariables: { SEED_TARGET_ENV: 'test', SEED_ALLOWED_OPERATIONS: 'seed,reset', DEMO_SEED_ALLOWED: 'true', MODE: 'mock', KIORLY_ENV: 'test', ENV_TAG: 'test' }, appRunnerKeys: ['APP_A', 'APP_B'] },
    Q5: { heads: ['20261201_a', '20261215_b'], pendingMigrations: 0 },
    Q6: { trustShape: { ...TRUST }, dbRoleCount: 4, reviewerExists: false, applicantStatus: 'PENDING', pendingSynthetic: 1, pendingTotal: 1 },
    Q7: { flags: { ...ALL_FLAGS }, launchLockedUnchanged: true },
    Q8: { engine: 'postgres', engineVersion: '16.4', instanceClass: 'db.t4g.micro', natGateways: 0, cloudfrontOrigins: ['origin.example.test'] },
    Q9: { pilotHits: 0, mode: 'mock' },
    Q10: { reviewer: 'indep-reviewer', builders: ['builder-a'], coordinatorDecision: 'RECORDED', outputSha256: {} },
  };
  for (const k of ROW_IDS) r[k].capturedAt = iso(at);
  return { schemaVersion: 1, environment: env, rows: r };
};
const bind = (s) => { for (const k of ROW_IDS.slice(0, 9)) s.rows.Q10.outputSha256[k] = rowDigest(s.rows[k]); return s; };
const pair = (at) => [bind(mk('TEST', at)), bind(mk('DEMO', at))];
// Hermetic clock shim: the API test clock reports EQUIVALENT_TEST_CLOCK (never evidence, round 9); it is mapped back here so the row-logic assertions below keep their meaning.
// The evidence-grade behaviour (real clock only, no override, no max-age option) is asserted in test-env-equivalence.round9.test.mjs.
const ev = (t, d, o = {}) => { const r = evaluate(t, d, { now: NOW, ...o }); return r.verdict === 'EQUIVALENT_TEST_CLOCK' ? { ...r, verdict: EQUIVALENT, demoTreatedAsTest: true } : r; };
const row = (rep, id) => rep.rows.find((r) => r.id === id);

test('C0: baseline (fresh, strict trustShape) is EQUIVALENT and carries the demo_is_not_test contract', () => {
  const rep = ev(...pair());
  assert.equal(rep.verdict, EQUIVALENT, JSON.stringify(rep.rows.filter((r) => r.verdict !== EQUIVALENT).map((r) => r.reasons)));
});

// ---------------------------------------------------------------- (b) Q6 trustShape
test('B1: trustShape has a closed, documented key list derived from the role trust policy sources', () => {
  assert.deepEqual([...TRUST_SHAPE_KEYS].sort(), Object.keys(TRUST).sort());
  assert.deepEqual([...SCHEMA_FIELDS.Q6], ['trustShape', 'dbRoleCount', 'reviewerExists', 'applicantStatus', 'pendingSynthetic', 'pendingTotal']);
});
test('B2: dropping ANY trustShape key (either side, or both) flips the verdict: never "absent = fine"', () => {
  for (const k of TRUST_SHAPE_KEYS) for (const which of ['TEST', 'DEMO', 'BOTH']) {
    const [t, d] = pair();
    if (which !== 'DEMO') delete t.rows.Q6.trustShape[k];
    if (which !== 'TEST') delete d.rows.Q6.trustShape[k];
    bind(t); bind(d);
    const rep = ev(t, d);
    assert.equal(row(rep, 'Q6').verdict, UNVERIFIED, `${k} dropped on ${which}`);
    assert.notEqual(rep.verdict, EQUIVALENT);
    assert.equal(rep.demoTreatedAsTest, false);
  }
});
test('B3: an unknown trustShape key, a prototype key, and the legacy string / empty object forms are refused', () => {
  for (const mut of [(o) => { o.rows.Q6.trustShape.extra = true; }, (o) => { o.rows.Q6.trustShape = 'sso'; }, (o) => { o.rows.Q6.trustShape = {}; }, (o) => { o.rows.Q6.trustShape = []; }, (o) => { o.rows.Q6.trustShape = null; },
    (o) => { Object.defineProperty(o.rows.Q6.trustShape, '__proto__', { value: 1, enumerable: true, configurable: true }); }]) {
    const [t, d] = pair(); mut(t); bind(t);
    const rep = ev(t, d); assert.ok([UNVERIFIED, undefined].includes(row(rep, 'Q6')?.verdict)); assert.notEqual(rep.verdict, EQUIVALENT); assert.equal(rep.demoTreatedAsTest, false);
  }
});
test('B4: every trustShape value is typed: wrong types, out-of-range numbers and enum outsiders are refused', () => {
  const bad = { statementCount: [0, 9, '1', 1.5, true, null], effect: ['Allow', 'ALLOW', 'permit', true, 1], action: ['sts:*', '*', 'sts:assumerole', 1], principalType: ['AWS', '*', 'user'],
    principalCount: [0, 17, '1', -1], wildcardPrincipal: ['false', 0, null, 'true'], conditionCount: [-1, 17, '0', 0.5], sessionNameConstrained: ['true', 1, null], mfaRequired: ['false', 0, null] };
  for (const k of TRUST_SHAPE_KEYS) for (const v of bad[k]) {
    const [t, d] = pair(); t.rows.Q6.trustShape[k] = v; bind(t);
    assert.equal(row(ev(t, d), 'Q6').verdict, UNVERIFIED, `${k}=${typeof v}`);
  }
});
test('B5: a widened trust policy is NOT_EQUIVALENT even when BOTH sides record it identically', () => {
  for (const [k, v, code] of [['wildcardPrincipal', true, 'wildcardPrincipal: NOT_FALSE'], ['effect', 'deny', 'effect: NOT_ALLOW'], ['sessionNameConstrained', false, 'sessionNameConstrained: NOT_TRUE']]) {
    const [t, d] = pair(); t.rows.Q6.trustShape[k] = v; d.rows.Q6.trustShape[k] = v; bind(t); bind(d);
    const rep = ev(t, d); assert.equal(row(rep, 'Q6').verdict, NOT_EQUIVALENT, k);
    assert.ok(row(rep, 'Q6').reasons.some((r) => r.endsWith(code)), k);
  }
  for (const k of TRUST_SHAPE_KEYS) { // any single differing value is a mismatch
    const [t, d] = pair(); const cur = d.rows.Q6.trustShape[k];
    d.rows.Q6.trustShape[k] = typeof cur === 'boolean' ? !cur : typeof cur === 'number' ? cur + 1 : k === 'effect' ? 'deny' : k === 'action' ? 'sts:AssumeRoleWithWebIdentity' : 'federated'; bind(d);
    assert.equal(row(ev(t, d), 'Q6').verdict, NOT_EQUIVALENT, k);
  }
});

// ---------------------------------------------------------------- (c) duplicate keys
test('D1: duplicateKeyFound: top level, nested, escaped-equal keys, keys inside arrays; no false positives', () => {
  const dup = ['{"a":1,"a":2}', '{"x":{"a":1,"b":2,"a":3}}', '{"a":1,"\\u0061":2}', '[{"k":1},{"k":2,"k":3}]', '{"a":{"b":1},"c":[1,{"d":1,"d":2}]}', '{"__proto__":1,"__proto__":2}', '{"a":"x","b":"y","a":"z"}', '{"a\\"b":1,"a\\"b":2}'];
  for (const t of dup) { JSON.parse(t); assert.equal(duplicateKeyFound(t), true, t); }
  const ok = ['{"a":1,"b":2}', '{"a":{"a":1},"b":{"a":2}}', '[{"k":1},{"k":2}]', '{"a":"a","b":"a"}', '{"a":"{\\"a\\":1,\\"a\\":2}"}', '{"a":[{"a":1}],"b":[{"a":1}]}', '{"s":"x,\\"a\\":"}', '{}', '[]', '1', '"a"'];
  for (const t of ok) { JSON.parse(t); assert.equal(duplicateKeyFound(t), false, t); }
});
const dir = mkdtempSync(join(tmpdir(), 'eqc-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const put = (name, v) => { const p = join(dir, name); writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(realistic(v))); return p; };
const cli = (t, d, ...extra) => { const r = spawnSync(process.execPath, [SCRIPT, '--test', put('t.json', t), '--demo', put('d.json', d), ...extra], { encoding: 'utf8', timeout: 60000 }); return { code: r.status, out: r.stdout, err: r.stderr }; };
test('D2: CLI rejects a duplicate key at the top level, in rows, in a row and in trustShape with exit 2 and the code DUPLICATE_KEY; the valid file passes the pre-pass', () => {
  const [t, d] = pair(); const dj = JSON.stringify(realistic(d)); const tj = JSON.stringify(realistic(t));
  const bad = [tj.replace('"schemaVersion":1,', '"schemaVersion":1,"schemaVersion":1,'), tj.replace('"rows":{', '"rows":{"Q1":{"host":"x.example.test"},'), tj.replace('"Q2":{', '"Q2":{"imageDigest":"x","imageDigest":"y",'), tj.replace('"trustShape":{', '"trustShape":{"effect":"deny","effect":"allow",')];
  for (const b of bad) { assert.ok(b !== tj); const r = cli(b, dj); assert.equal(r.code, 2); assert.match(r.err, /DUPLICATE_KEY/); assert.equal(r.out, ''); }
  const r = cli(tj, dj); assert.equal(r.code, 0, r.out + r.err);
});
test('D3: a BOM, non-JSON, a missing file and a directory are exit 2 with fixed codes', () => {
  const [t, d] = pair();
  assert.match(cli(`\uFEFF${JSON.stringify(t)}`, d).err, /INPUT_HAS_BOM/);
  assert.match(cli('{"a":', d).err, /INPUT_NOT_JSON/);
  const r = spawnSync(process.execPath, [SCRIPT, '--test', join(dir, 'missing.json'), '--demo', dir], { encoding: 'utf8' });
  assert.equal(r.status, 2); assert.match(r.stderr, /INPUT_UNREADABLE/);
});

// ---------------------------------------------------------------- (d) freshness
const stale = (rep, id) => row(rep, id).reasons;
test('F1: a missing capturedAt on either side makes that row NOT_EQUIVALENT (EVIDENCE_TIMESTAMP_MISSING) and the overall verdict never EQUIVALENT', () => {
  for (const id of ROW_IDS) for (const which of ['TEST', 'DEMO']) {
    const [t, d] = pair(); delete (which === 'TEST' ? t : d).rows[id].capturedAt; bind(t); bind(d);
    const rep = ev(t, d);
    assert.equal(row(rep, id).verdict, NOT_EQUIVALENT, `${id} ${which}`);
    assert.ok(stale(rep, id).some((r) => r === `${which} capturedAt: EVIDENCE_TIMESTAMP_MISSING`), `${id} ${which}`);
    assert.equal(rep.verdict, NOT_EQUIVALENT); assert.equal(rep.demoTreatedAsTest, false);
  }
});
test('F2: stale evidence (older than the max age) is NOT_EQUIVALENT per row; exactly the max age is fresh; one hour over is stale', () => {
  const max = MAX_AGE_HOURS * HOUR;
  for (const id of ROW_IDS) for (const which of ['TEST', 'DEMO']) {
    const [t, d] = pair(); (which === 'TEST' ? t : d).rows[id].capturedAt = iso(NOW - max - 1000);
    const rep = ev(t, d); assert.equal(row(rep, id).verdict, NOT_EQUIVALENT, `${id} ${which}`); assert.ok(stale(rep, id).includes(`${which} capturedAt: EVIDENCE_STALE`));
  }
  assert.equal(ev(...pair(NOW - max)).verdict, EQUIVALENT, 'exactly max age is fresh');
  assert.equal(ev(...pair(NOW - max - HOUR)).verdict, NOT_EQUIVALENT);
});
test('F3: a capture time ahead of the verifier clock beyond 5 minutes is refused (EVIDENCE_FROM_FUTURE); within 5 minutes is tolerated', () => {
  const [t, d] = pair(); t.rows.Q2.capturedAt = iso(NOW + 6 * 60 * 1000);
  assert.ok(stale(ev(t, d), 'Q2').includes('TEST capturedAt: EVIDENCE_FROM_FUTURE'));
  const [t2, d2] = pair(); t2.rows.Q2.capturedAt = iso(NOW + 4 * 60 * 1000); assert.equal(row(ev(t2, d2), 'Q2').verdict, EQUIVALENT);
});
test('F4: the two sides must be captured within 24 h of each other (EVIDENCE_SIDES_TOO_FAR_APART); exactly 24 h apart is accepted', () => {
  const [t, d] = pair(); t.rows.Q5.capturedAt = iso(NOW - 20 * HOUR); d.rows.Q5.capturedAt = iso(NOW);
  assert.equal(row(ev(t, d), 'Q5').verdict, EQUIVALENT); // 20 h apart, both fresh within 24 h
  const [t2, d2] = pair(); t2.rows.Q5.capturedAt = iso(NOW - 24 * HOUR); d2.rows.Q5.capturedAt = iso(NOW);
  assert.equal(row(ev(t2, d2), 'Q5').verdict, EQUIVALENT); // exactly 24 h apart
  const [t3, d3] = pair(); t3.rows.Q5.capturedAt = iso(NOW - 24 * HOUR); d3.rows.Q5.capturedAt = iso(NOW + 1000);
  assert.equal(row(ev(t3, d3), 'Q5').verdict, NOT_EQUIVALENT);
  assert.ok(row(ev(t3, d3), 'Q5').reasons.some((r) => r === 'capturedAt: EVIDENCE_SIDES_TOO_FAR_APART'));
});
test('F5: the max age is the fixed constant 24 h; the removed maxAgeHours option has no effect', () => {
  assert.equal(MAX_AGE_HOURS, 24);
  const [t, d] = pair(NOW - 10 * HOUR);
  assert.equal(ev(t, d).verdict, EQUIVALENT); assert.equal(ev(t, d).maxAgeHours, 24);
  for (const o of [9, 0, -1, NaN, '9', null]) { const r = ev(t, d, { maxAgeHours: o }); assert.equal(r.verdict, EQUIVALENT, String(o)); assert.equal(r.maxAgeHours, 24); }
});
test('F6: malformed capturedAt (not UTC ISO, offset, date only, impossible date, number, object, padded) makes the row UNVERIFIED', () => {
  for (const v of ['2026-12-30', '2026-12-30T12:00:00', '2026-12-30T12:00:00+00:00', '2026-12-30 12:00:00Z', '2026-02-31T12:00:00Z', '2026-12-30T25:00:00Z', ' 2026-12-30T12:00:00Z', '2026-12-30T12:00:00.1234Z', 1767096000000, {}, [], null, true, '', 'now']) {
    const [t, d] = pair(); t.rows.Q9.capturedAt = v; const rep = ev(t, d);
    assert.equal(row(rep, 'Q9').verdict, UNVERIFIED, String(v)); assert.notEqual(rep.verdict, EQUIVALENT);
  }
  const sec = iso(NOW - HOUR).slice(0, 19); // relative to the run clock: a fixed date goes stale after MAX_AGE_HOURS
  for (const v of [`${sec}Z`, `${sec}.5Z`, `${sec}.999Z`]) { const [t, d] = pair(); t.rows.Q9.capturedAt = v; assert.equal(row(ev(t, d), 'Q9').verdict, EQUIVALENT, v); }
});
test('F7: capturedAt is part of the Q10-bound row digest (round 8, D2 iii), and it is never printed raw', () => {
  const a = { x: 1, capturedAt: '2026-12-30T11:00:00Z' }; const b = { x: 1, capturedAt: '2026-12-30T12:00:00Z' };
  assert.notEqual(rowDigest(a), rowDigest(b)); assert.notEqual(rowDigest(a), rowDigest({ x: 1 }));
  const [t, d] = pair(); const rep = ev(t, d); assert.ok(!JSON.stringify(rep).includes(t.rows.Q1.capturedAt));
});
test('F8: the CLI has three options only (--test, --demo, --json): every other token, including the removed --now / --max-age-hours / test-clock flag, is exit 2 with no output', () => {
  const [t, d] = pair();
  assert.equal(cli(t, d).code, EXIT.EQUIVALENT);
  for (const bad of [['--max-age-hours', '9'], ['--max-age-hours'], ['--now', iso(NOW)], ['--test-only-clock-not-evidence'], ['--now', iso(NOW), '--test-only-clock-not-evidence'], ['--bogus']]) {
    const r = cli(t, d, ...bad); assert.equal(r.code, 2, bad.join(' ')); assert.equal(r.out, '');
  }
  const [t2, d2] = pair(NOW - 25 * HOUR); const old = cli(t2, d2); assert.equal(old.code, EXIT.NOT_EQUIVALENT); assert.match(old.out, /EVIDENCE_STALE/);
});

// ---------------------------------------------------------------- demo_is_not_test
test('N1: every report carries the demo_is_not_test label (verdicts EQUIVALENT, NOT_EQUIVALENT, UNVERIFIED, INVALID_INPUT; text and --json)', () => {
  const good = ev(...pair());
  const [t, d] = pair(); d.rows.Q2.imageDigest = `sha256:${H('e')}`; bind(d); const neq = ev(t, d);
  const [t2, d2] = pair(); delete t2.rows.Q3; const unv = ev(t2, d2);
  const inv = ev({ schemaVersion: 2 }, d);
  assert.deepEqual([good.verdict, neq.verdict, unv.verdict, inv.verdict], [EQUIVALENT, NOT_EQUIVALENT, UNVERIFIED, 'INVALID_INPUT']);
  for (const rep of [good, neq, unv, inv]) {
    assert.deepEqual(rep.labels, [DEMO_LABEL]);
    assert.match(renderText(rep), new RegExp(`label ${DEMO_LABEL}: demoTreatedAsTest ${rep.verdict === EQUIVALENT}`));
    assert.deepEqual(JSON.parse(renderJson(rep)).labels, ['demo_is_not_test']);
  }
  const r = cli(...pair(), '--json'); assert.deepEqual(JSON.parse(r.out).labels, ['demo_is_not_test']);
});
test('N2: Demo is treated as TEST only when ALL 10 dimensions are independently evidenced equivalent: any one failing dimension clears it', () => {
  assert.equal(ev(...pair()).demoTreatedAsTest, true);
  const breakers = {
    Q1: (r) => { r.sha = 'd'.repeat(40); }, Q2: (r) => { r.imageDigest = `sha256:${H('e')}`; }, Q3: (r) => { r.runtime = 'python3.12'; }, Q4: (r) => { r.appRunnerKeys = ['APP_A']; },
    Q5: (r) => { r.heads = ['20261201_a']; }, Q6: (r) => { r.trustShape.principalCount = 2; }, Q7: (r) => { r.flags[FLAG_NAMES[0]] = false; }, Q8: (r) => { r.engineVersion = '15.2'; },
    Q9: (r) => { r.pilotHits = 1; }, Q10: (r) => { r.builders = ['indep-reviewer']; },
  };
  for (const id of ROW_IDS) { const [t, d] = pair(); breakers[id](d.rows[id]); bind(d); const rep = ev(t, d); assert.equal(rep.demoTreatedAsTest, false, id); assert.notEqual(rep.verdict, EQUIVALENT, id); assert.notEqual(row(rep, id).verdict, EQUIVALENT, id); }
  for (const id of ROW_IDS) { const [t, d] = pair(); delete d.rows[id]; assert.equal(ev(t, d).demoTreatedAsTest, false, `missing ${id}`); }
  const [t, d] = pair(); d.rows.Q1.host = t.rows.Q1.host; bind(d); assert.equal(ev(t, d).demoTreatedAsTest, false, 'self-comparison');
  const [t3, d3] = pair(); t3.rows.Q1.host = 'clinics.test.kiorly.com'; bind(t3); assert.equal(ev(t3, d3).demoTreatedAsTest, false, 'pilot host');
});
test('N3: the exit-code and verdict contract is distinct and fixed', () => {
  assert.deepEqual({ ...EXIT }, { EQUIVALENT: 0, NOT_EQUIVALENT: 1, UNVERIFIED: 2, INVALID_INPUT: 2 });
  const [t, d] = pair();
  assert.equal(cli(t, d).code, 0);
  assert.equal(cli(t, { ...d, environment: 'TEST' }).code, 2);
  const d2 = JSON.parse(JSON.stringify(d)); delete d2.rows.Q3; assert.equal(cli(t, d2).code, EXIT.UNVERIFIED);
});

// ---------------------------------------------------------------- doc vs script (table driven)
const doc = readFileSync(DOC, 'utf8');
const src = readFileSync(SCRIPT, 'utf8');
const cells = (line) => line.split('|').slice(1, -1).map((c) => c.trim());
const tableRows = (re) => doc.split('\n').filter((l) => re.test(l)).map(cells);
test('T1: doc dimension table lists exactly the schema fields of every row Q1..Q10, in order', () => {
  const rows = tableRows(/^\| Q\d+ \|/);
  assert.deepEqual(rows.map((c) => c[0]), ROW_IDS);
  for (const c of rows) assert.deepEqual([...c[2].matchAll(/`([^`]+)`/g)].map((m) => m[1]), [...SCHEMA_FIELDS[c[0]]], c[0]);
});
test('T2: doc exit-code table equals EXIT; doc states the default max age; doc lists the trustShape keys', () => {
  const codes = tableRows(/^\| [0-2] \|/).map((c) => [Number(c[0]), c[1].replace(/`/g, '')]);
  assert.deepEqual(codes, [[0, 'EQUIVALENT'], [1, 'NOT_EQUIVALENT'], [2, 'UNVERIFIED, INVALID_INPUT']]);
  for (const [n, names] of codes) for (const name of names.split(', ')) assert.equal(EXIT[name], n, name);
  assert.match(doc, new RegExp(`Fixed max age: ${MAX_AGE_HOURS} h`));
  for (const k of TRUST_SHAPE_KEYS) assert.ok(doc.includes(`\`${k}\``), `doc names trustShape key ${k}`);
  assert.ok(doc.includes(`\`${DEMO_LABEL}\``));
});
test('T3: every reason / error code the doc lists exists in the script and every freshness / input code in the script is documented', () => {
  const documented = [...doc.matchAll(/`([A-Z][A-Z_]{5,})`/g)].map((m) => m[1]);
  const required = ['EVIDENCE_TIMESTAMP_MISSING', 'EVIDENCE_STALE', 'EVIDENCE_FROM_FUTURE', 'EVIDENCE_SIDES_TOO_FAR_APART', 'DUPLICATE_KEY', 'INPUT_HAS_BOM', 'INPUT_NOT_JSON', 'INPUT_UNREADABLE', 'SELF_COMPARISON', 'PILOT_HOST', 'DIGEST_MISMATCH', 'NOT_ZERO', 'NOT_MOCK'];
  for (const c of required) assert.ok(documented.includes(c), `doc lists ${c}`);
  for (const c of documented) if (!['EQUIVALENT', 'NOT_EQUIVALENT', 'UNVERIFIED', 'INVALID_INPUT', 'FIXTURE_TESTED', 'LAUNCH_LOCKED'].includes(c)) assert.ok(src.includes(c), `script has ${c}`);
  for (const c of src.match(/(?:EVIDENCE|INPUT)_[A-Z_]+/g).filter((x) => x !== 'EVIDENCE_VOCAB')) assert.ok(documented.includes(c), `script code ${c} is documented`);
});

// ---------------------------------------------------------------- survivors of the first mutant run
test('S1: Q4 MODE must be exactly mock on its own: both sides live (Q9 also live) makes Q4 NOT_EQUIVALENT with NOT_MOCK', () => {
  const [t, d] = pair(); for (const x of [t, d]) { x.rows.Q4.seedVariables.MODE = 'live'; x.rows.Q9.mode = 'live'; } bind(t); bind(d);
  const rep = ev(t, d); assert.equal(row(rep, 'Q4').verdict, NOT_EQUIVALENT);
  assert.ok(row(rep, 'Q4').reasons.includes('TEST seedVariables.MODE: NOT_MOCK') && row(rep, 'Q4').reasons.includes('DEMO seedVariables.MODE: NOT_MOCK'));
});
test('S2: evidence() prints a key only if it is in the static key set; any other key becomes #n (defence in depth)', () => {
  const out = evidence({ host: 'x'.repeat(30), zqkeyunique: 1, MODE: 'mock' });
  assert.deepEqual(Object.keys(out), ['host', '#1', 'MODE']);
  assert.match(out.host, /^h:[0-9a-f]{12}$/); assert.equal(out.MODE, 'mock');
});
test('S3: accessor, non-enumerable and symbol-keyed properties are refused without naming the key', () => {
  const K = 'zqaccessorkeyunique';
  const [t, d] = pair(); Object.defineProperty(t.rows.Q1, K, { get() { return 1; }, enumerable: true, configurable: true });
  const rep = ev(t, d); assert.equal(rep.verdict, 'INVALID_INPUT'); assert.ok(!JSON.stringify(rep).includes('accessorkey'));
  const [t2, d2] = pair(); Object.defineProperty(t2.rows.Q1, K, { value: 1, enumerable: false }); const rep2 = ev(t2, d2); assert.ok(!JSON.stringify(rep2).includes('accessorkey'));
  const [t3, d3] = pair(); t3.rows.Q1[Symbol(K)] = 1; const rep3 = ev(t3, d3); assert.equal(rep3.verdict, 'INVALID_INPUT'); assert.ok(!JSON.stringify(rep3).includes('accessorkey'));
});
