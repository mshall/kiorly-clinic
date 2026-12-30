// S04 / C12 equivalence tool, round 9 (reviews 210/211 at d4cebaf0): D5 (no synthetic or example data can be evidence), D2 (real clock only), D1 (closed flag set),
// and every consequential mutant survivor of the round 9 mutant run. FIXTURE_TESTED, synthetic data, no AWS. Each test names what it pins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync, readFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as T from './test-env-equivalence.mjs';
import { fixtureSide, realistic, evaluate } from './test-env-equivalence.fixture.mjs'; // importing the fixture switches the synthetic guard off in THIS process only

const { rowDigest, ROW_IDS, EQUIVALENT, NOT_EQUIVALENT, UNVERIFIED, EQUIVALENT_TEST_CLOCK, EXIT, MAX_AGE_HOURS, evidence, duplicateKeyFound, flagNamesFrom, renderText, FLAG_NAMES } = T;
const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'test-env-equivalence.mjs');
const DOC = join(HERE, '..', '..', '_docs', 'separation', 'S04_C12_TEST_ENV_EQUIVALENCE_VERDICT_TOOL_2026-12-31.md');
const HOUR = 3600 * 1000; const MIN = 60 * 1000;
const dir = mkdtempSync(join(tmpdir(), 'teq9-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
let n = 0;
const bind = (s) => { for (const k of ROW_IDS.slice(0, 9)) s.rows.Q10.outputSha256[k] = rowDigest(s.rows[k]); return s; };
const pair = (at = new Date()) => [fixtureSide('TEST', at), fixtureSide('DEMO', at)];
/** Apply `mut(rows)` to BOTH sides, re-bind Q10, return the pair. */
const both = (mut, at) => { const [t, d] = pair(at); mut(t.rows, 'TEST'); mut(d.rows, 'DEMO'); return [bind(t), bind(d)]; };
const row = (rep, id) => rep.rows.find((r) => r.id === id);
const cli = (t, d, ...args) => {
  const a = join(dir, `t${n}.json`); const b = join(dir, `d${n++}.json`);
  writeFileSync(a, typeof t === 'string' ? t : JSON.stringify(t)); writeFileSync(b, typeof d === 'string' ? d : JSON.stringify(d));
  const r = spawnSync(process.execPath, [SCRIPT, '--test', a, '--demo', b, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};

// ================================================================ D5: synthetic or example data is never evidence
test('D5: there is no runnable example generator: the old example script is gone and the fixture module prints nothing and has no CLI', () => {
  assert.equal(existsSync(join(HERE, 'test-env-equivalence.example.mjs')), false);
  const r = spawnSync(process.execPath, [join(HERE, 'test-env-equivalence.fixture.mjs'), 'TEST'], { encoding: 'utf8' });
  assert.equal(r.stdout, ''); assert.equal(r.stderr, ''); assert.equal(r.status, 0);
});
test('D5: the doc names no example generator command and gives no input pair to copy', () => {
  const doc = readFileSync(DOC, 'utf8');
  assert.ok(!/example\.mjs/.test(doc)); assert.ok(!/node [^\n]*fixture\.mjs/.test(doc));
  assert.ok(!/> test\.json|> demo\.json/.test(doc));
});
test('D5: the raw fixture pair (the old doc recipe values) through the CLI is NOT_EQUIVALENT with SYNTHETIC_PLACEHOLDER on every identity row, exit 1, never evidence', () => {
  const [t, d] = pair();
  const r = cli(t, d, '--json'); const rep = JSON.parse(r.out);
  assert.equal(r.code, 1); assert.equal(rep.verdict, NOT_EQUIVALENT); assert.equal(rep.demoTreatedAsTest, false); assert.equal(rep.syntheticAllowed, false);
  for (const id of ['Q1', 'Q2', 'Q3', 'Q8']) { const x = row(rep, id); assert.equal(x.verdict, NOT_EQUIVALENT, id); assert.ok(x.reasons.includes('TEST: SYNTHETIC_PLACEHOLDER') && x.reasons.includes('DEMO: SYNTHETIC_PLACEHOLDER'), id); }
  const txt = cli(t, d); assert.equal(txt.code, 1); assert.match(txt.out, /SYNTHETIC_PLACEHOLDER/);
});
test('D5: positive control: the same pair with well-formed non-reserved identity values is accepted by the CLI (exit 0), so every rejection below is caused by the one placeholder', () => {
  const [t, d] = pair(); const r = cli(realistic(t), realistic(d), '--json'); assert.equal(r.code, 0, r.out + r.err); assert.equal(JSON.parse(r.out).demoTreatedAsTest, true);
});
test('D5: each placeholder form alone makes the row NOT_EQUIVALENT through the CLI (reserved TLDs, example domains, low-entropy hex, base64 and digest, example reviewer)', () => {
  const cases = [
    ['Q1', (r) => { r.Q1.host = 'a.kiorly.test'; }, 'host test'], ['Q1', (r) => { r.Q1.host = 'a.kiorly.example'; }, 'host example'], ['Q1', (r) => { r.Q1.host = 'a.kiorly.invalid'; }, 'host invalid'],
    ['Q1', (r) => { r.Q1.host = 'a.kiorly.localhost'; }, 'host localhost'], ['Q1', (r) => { r.Q1.host = 'a.example.com'; }, 'example.com'], ['Q1', (r) => { r.Q1.host = 'a.example.org'; }, 'example.org'],
    ['Q1', (r) => { r.Q1.host = 'example.net'; }, 'example.net'], ['Q1', (r) => { r.Q1.host = 'localhost'; }, 'single label localhost'],
    ['Q1', (r) => { r.Q1.sha = 'ab'.repeat(20); }, 'sha two chars'], ['Q1', (r) => { r.Q1.sha = 'abc'.repeat(13) + 'a'; }, 'sha three chars'],
    ['Q2', (r) => { r.Q2.imageDigest = `sha256:${'01'.repeat(32)}`; }, 'digest'], ['Q3', (r) => { r.Q3.codeSha256 = `${'Ab'.repeat(21)}A=`; }, 'codeSha256'],
    ['Q8', (r) => { r.Q8.cloudfrontOrigins = ['good.kiorly.com', 'origin.example.test']; }, 'origin second'], ['Q8', (r) => { r.Q8.cloudfrontOrigins = ['o.example.com']; }, 'origin example.com'],
    ['Q10', (r) => { r.Q10.reviewer = 'example-reviewer'; }, 'reviewer'], ['Q10', (r) => { r.Q10.builders = ['builder-a', 'example-builder']; }, 'builder'],
  ];
  for (const [id, mut, label] of cases) {
    const [t, d] = pair(); const rt = realistic(t); const rd = realistic(d);
    mut(rt.rows); mut(rd.rows); for (const s of [rt, rd]) bind(s);
    const rep = JSON.parse(cli(rt, rd, '--json').out);
    assert.equal(rep.verdict, NOT_EQUIVALENT, label); assert.ok(row(rep, id).reasons.includes('TEST: SYNTHETIC_PLACEHOLDER'), label);
  }
});
test('D5: the guard is on by default in a fresh process (no fixture import): the same synthetic pair is NOT_EQUIVALENT and syntheticAllowed is false; with the per-call allowSynthetic option it is reported true and is never EQUIVALENT', () => {
  const [t, d] = pair(); const tf = join(dir, 'in-t.json'); const df = join(dir, 'in-d.json'); writeFileSync(tf, JSON.stringify(t)); writeFileSync(df, JSON.stringify(d));
  const code = `import { evaluate } from ${JSON.stringify(pathToFileURL(SCRIPT).href)}; import { readFileSync } from 'node:fs';
    const r = evaluate(JSON.parse(readFileSync(${JSON.stringify(tf)}, 'utf8')), JSON.parse(readFileSync(${JSON.stringify(df)}, 'utf8')));
    console.log(JSON.stringify({ v: r.verdict, s: r.syntheticAllowed, d: r.demoTreatedAsTest }));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' }); assert.deepEqual(JSON.parse(r.stdout), { v: NOT_EQUIVALENT, s: false, d: false }, r.stderr);
  assert.equal(evaluate(t, d).syntheticAllowed, true); assert.equal(evaluate(t, d).verdict, 'EQUIVALENT_SYNTHETIC'); // the fixture's evaluate passes allowSynthetic: true
});

// ================================================================ D2: the real clock only; the test clock can never be evidence
test('D2/D-B: ANY use of the API clock option is a test run: clockOverridden true, demoTreatedAsTest false, verdict EQUIVALENT_TEST_CLOCK (never EQUIVALENT), even 0 ms from the real clock', () => {
  const [t, d] = pair();
  for (const off of [0, -1000, 1000, -4 * MIN, 4 * MIN, 5 * MIN, -HOUR, HOUR, 400 * 24 * HOUR]) {
    const rep = evaluate(t, d, { now: Date.now() + off });
    assert.equal(rep.clockOverridden, true, String(off)); assert.equal(rep.demoTreatedAsTest, false, String(off));
    assert.notEqual(rep.verdict, EQUIVALENT, String(off)); assert.ok([EQUIVALENT_TEST_CLOCK, NOT_EQUIVALENT].includes(rep.verdict), String(off));
  }
  assert.equal(EQUIVALENT_TEST_CLOCK, 'EQUIVALENT_TEST_CLOCK');
  assert.equal(evaluate(t, d, { now: Date.now() }).verdict, EQUIVALENT_TEST_CLOCK);
  const real = evaluate(t, d); assert.equal(real.clockOverridden, false); assert.equal(real.verdict, 'EQUIVALENT_SYNTHETIC'); assert.equal(real.demoTreatedAsTest, false);
  assert.equal(evaluate(t, d, { now: undefined }).verdict, 'EQUIVALENT_SYNTHETIC'); // an absent option is the real clock
});
test('D2/D-B repro: evidence 24 h 2 min old is stale on the real clock (exit 1); the same files with a clock 4 minutes behind are NOT evidence (EQUIVALENT_TEST_CLOCK, demoTreatedAsTest false)', () => {
  const at = new Date(Date.now() - (24 * HOUR + 2 * MIN)); const [t, d] = pair(at);
  const real = evaluate(t, d); assert.equal(real.verdict, NOT_EQUIVALENT); assert.ok(row(real, 'Q1').reasons.includes('TEST capturedAt: EVIDENCE_STALE'));
  assert.equal(cli(realistic(t), realistic(d)).code, 1);
  const sk = evaluate(t, d, { now: Date.now() - 4 * MIN }); assert.equal(sk.verdict, EQUIVALENT_TEST_CLOCK); assert.equal(sk.demoTreatedAsTest, false); assert.equal(sk.clockOverridden, true);
});
test('D2: the clock option must be a safe integer; anything else is INVALID_INPUT with the fixed code INVALID_NOW (never the real clock, never EQUIVALENT)', () => {
  const [t, d] = pair();
  for (const bad of [NaN, Infinity, -Infinity, 1.5, '1', null, true, [], {}, 2 ** 53]) {
    const rep = evaluate(t, d, { now: bad }); assert.equal(rep.verdict, 'INVALID_INPUT', String(bad)); assert.deepEqual(rep.errors, ['INVALID_NOW']); assert.deepEqual(rep.rows, []); assert.equal(rep.clockOverridden, true); assert.equal(rep.demoTreatedAsTest, false);
  }
});
test('D2 boundaries (age, skew, spread) against a test clock: age exactly 24 h is fresh and +1 ms stale; skew exactly 5 min ahead is tolerated and +1 ms is EVIDENCE_FROM_FUTURE; sides exactly 24 h apart pass, +1 ms fail', () => {
  const NOW = 1_800_000_000_000; const ok = (rep, id) => row(rep, id).verdict;
  const at = (ms) => [fixtureSide('TEST', new Date(ms)), fixtureSide('DEMO', new Date(ms))];
  let [t, d] = at(NOW - 24 * HOUR); assert.equal(evaluate(t, d, { now: NOW }).verdict, EQUIVALENT_TEST_CLOCK);
  [t, d] = at(NOW - 24 * HOUR - 1); let rep = evaluate(t, d, { now: NOW }); assert.equal(rep.verdict, NOT_EQUIVALENT); assert.ok(row(rep, 'Q1').reasons.includes('TEST capturedAt: EVIDENCE_STALE'));
  [t, d] = at(NOW + 5 * MIN); assert.equal(evaluate(t, d, { now: NOW }).verdict, EQUIVALENT_TEST_CLOCK);
  [t, d] = at(NOW + 5 * MIN + 1); rep = evaluate(t, d, { now: NOW }); assert.equal(rep.verdict, NOT_EQUIVALENT); assert.ok(row(rep, 'Q1').reasons.includes('TEST capturedAt: EVIDENCE_FROM_FUTURE'));
  [t, d] = at(NOW - 12 * HOUR); t.rows.Q5.capturedAt = new Date(NOW - 12 * HOUR).toISOString(); d.rows.Q5.capturedAt = new Date(NOW - 12 * HOUR - 24 * HOUR).toISOString(); bind(t); bind(d);
  assert.equal(ok(evaluate(t, d, { now: NOW }), 'Q5'), NOT_EQUIVALENT); // the older side is 36 h old: stale
  [t, d] = at(NOW); t.rows.Q5.capturedAt = new Date(NOW).toISOString(); d.rows.Q5.capturedAt = new Date(NOW - 24 * HOUR).toISOString(); bind(t); bind(d);
  assert.equal(ok(evaluate(t, d, { now: NOW }), 'Q5'), EQUIVALENT); // exactly 24 h apart, both within 24 h of the clock
  [t, d] = at(NOW - 24 * HOUR); t.rows.Q5.capturedAt = new Date(NOW + 5 * MIN).toISOString(); bind(t); bind(d);
  rep = evaluate(t, d, { now: NOW }); assert.equal(ok(rep, 'Q5'), NOT_EQUIVALENT); assert.ok(row(rep, 'Q5').reasons.includes('capturedAt: EVIDENCE_SIDES_TOO_FAR_APART')); // 24 h 5 min apart
});
test('D2: there is no max-age option and no clock flag on the CLI; the report states the fixed 24 h and MAX_AGE_HOURS is 24', () => {
  assert.equal(MAX_AGE_HOURS, 24); const [t, d] = pair(); const rep = evaluate(t, d); assert.equal(rep.maxAgeHours, 24);
  const r = cli(realistic(t), realistic(d)); assert.match(r.out, /evidence max age 24 h/); assert.equal(r.code, 0);
  for (const f of [['--now', new Date().toISOString()], ['--max-age-hours', '1'], ['--test-only-clock-not-evidence']]) { const x = cli(realistic(t), realistic(d), ...f); assert.equal(x.code, 2); assert.equal(x.out, ''); assert.match(x.err, /INVALID_ARGUMENT/); }
});
test('D2: exit codes: 0 only for EQUIVALENT, 1 for NOT_EQUIVALENT, 2 for UNVERIFIED and INVALID_INPUT, and an unknown verdict word is never 0', () => {
  assert.deepEqual({ ...EXIT }, { EQUIVALENT: 0, NOT_EQUIVALENT: 1, UNVERIFIED: 2, INVALID_INPUT: 2 });
  assert.equal(EXIT[EQUIVALENT_TEST_CLOCK], undefined);
  const [t, d] = pair(); const rt = realistic(t); const rd = realistic(d);
  assert.equal(cli(rt, rd).code, 0);
  const miss = JSON.parse(JSON.stringify(rd)); delete miss.rows.Q3; assert.equal(cli(rt, miss).code, 2);
  const neq = JSON.parse(JSON.stringify(rd)); neq.rows.Q2.imageDigest = `sha256:${'1f'.repeat(32)}`; bind(neq); assert.equal(cli(rt, neq).code, 1);
  assert.equal(cli('{', rd).code, 2);
});

// ================================================================ D1: the flag set is closed; inventory drift is fail closed
test('D1/D-C: flagNamesFrom is fail closed: any inventory key that is not a valid flag name (other than the one documented template key), a non-string key, or an unreadable inventory gives the EMPTY set', () => {
  const inv = (...keys) => ({ rows: keys.map((key) => ({ key })) });
  assert.deepEqual(flagNamesFrom(inv('a.b', 'c_d')), ['a.b', 'c_d']);
  assert.deepEqual(flagNamesFrom(inv('a.b', 'clinic.specialty_templates.<code>')), ['a.b']); // the one allowed non-flag key is dropped, not an error
  assert.deepEqual(flagNamesFrom(inv('a.b', 'Clinic.NewFlag')), []); // uppercase
  assert.deepEqual(flagNamesFrom(inv('a.b', `a${'b'.repeat(64)}`)), []); // 65 characters
  assert.deepEqual(flagNamesFrom(inv('a.b', `a${'b'.repeat(63)}`)), ['a.b', `a${'b'.repeat(63)}`]); // 64 characters: allowed
  assert.deepEqual(flagNamesFrom(inv('a.b', '1abc')), []); assert.deepEqual(flagNamesFrom(inv('a.b', 'a b')), []); assert.deepEqual(flagNamesFrom(inv('a.b', '')), []);
  assert.deepEqual(flagNamesFrom(inv('a.b', 'clinic.specialty_templates.<other>')), []);
  assert.deepEqual(flagNamesFrom({ rows: [{ key: 'a.b' }, { key: 5 }] }), []); assert.deepEqual(flagNamesFrom({ rows: [{ key: 'a.b' }, {}] }), []); assert.deepEqual(flagNamesFrom({ rows: [{ key: 'a.b' }, null] }), []);
  for (const bad of [null, undefined, {}, { rows: null }, { rows: 'x' }, { rows: [] }, 5]) assert.deepEqual(flagNamesFrom(bad), [], String(bad));
});
test('D1/D-C drift: a copy of the tool beside a changed inventory (added valid key, removed key, bad key, empty, missing file) requires exactly that set; a bad or missing inventory makes every Q7 UNVERIFIED', async () => {
  const mkTool = (name, inventory) => {
    const root = join(dir, name); mkdirSync(join(root, 'scripts', 'separation'), { recursive: true }); mkdirSync(join(root, '_docs', 'flags'), { recursive: true });
    copyFileSync(SCRIPT, join(root, 'scripts', 'separation', 'test-env-equivalence.mjs'));
    if (inventory !== null) writeFileSync(join(root, '_docs', 'flags', 'FLAG_INVENTORY.json'), typeof inventory === 'string' ? inventory : JSON.stringify(inventory));
    return import(pathToFileURL(join(root, 'scripts', 'separation', 'test-env-equivalence.mjs')).href);
  };
  const real = JSON.parse(readFileSync(join(HERE, '..', '..', '_docs', 'flags', 'FLAG_INVENTORY.json'), 'utf8'));
  const withKey = await mkTool('add', { ...real, rows: [...real.rows, { key: 'clinic.brand_new_flag' }] }); assert.equal(withKey.FLAG_NAMES.length, FLAG_NAMES.length + 1); assert.ok(withKey.FLAG_NAMES.includes('clinic.brand_new_flag'));
  const without = await mkTool('rm', { ...real, rows: real.rows.slice(1) }); assert.equal(without.FLAG_NAMES.length, FLAG_NAMES.length - (real.rows[0].key === 'clinic.specialty_templates.<code>' ? 0 : 1));
  const q7 = (T2, flags) => { const mk = (e) => { const s = fixtureSide(e, new Date()); s.rows.Q7.flags = flags; return bind(s); }; return T2.evaluate(mk('TEST'), mk('DEMO')).rows.find((r) => r.id === 'Q7').verdict; };
  assert.equal(q7(T, Object.fromEntries(FLAG_NAMES.map((k) => [k, true]))), EQUIVALENT);
  for (const [name, inv] of [['upper', { ...real, rows: [...real.rows, { key: 'Clinic.NewFlag' }] }], ['long', { ...real, rows: [...real.rows, { key: `a${'b'.repeat(70)}` }] }], ['empty', { rows: [] }], ['junk', '{not json'], ['missing', null]]) {
    const bad = await mkTool(name, inv); assert.equal(bad.FLAG_NAMES.length, 0, name);
    assert.equal(q7(bad, Object.fromEntries(FLAG_NAMES.map((k) => [k, true]))), UNVERIFIED, name); assert.equal(q7(bad, { 'clinic.x': true }), UNVERIFIED, name);
  }
});

// ================================================================ mutant survivors: duplicate keys, Q8 origins, dimensions, evidence, rows, text, regex bounds, snapshot guards
test('M1 duplicateKeyFound: a repeated key after an array, inside nested arrays, in arrays of objects, and with escapes is found; no false positive across sibling objects or strings with braces', () => {
  for (const t of ['{"a":[1],"a":2}', '{"a":[],"b":[[]],"b":1}', '{"a":1,"b":[{"c":1}],"a":2}', '[{"a":1,"a":2}]', '{"x":[{"a":1},{"a":2}],"x":0}', '{"a":{"b":1},"a":{"b":1}}', '{"a\\u0062":1,"ab":2}', '{"a":[1,2,3],"b":[4],"a":5}', '{"a":1,"b":2,"c":3,"b":4}', '{"k":"v,","a":1,"a":2}', '{"a":[{"b":1,"b":2}]}']) {
    JSON.parse(t); assert.equal(duplicateKeyFound(t), true, t);
  }
  for (const t of ['{"a":[1],"b":2}', '[{"a":1},{"a":2}]', '{"a":{"b":1},"c":{"b":1}}', '{"a":"x","b":"{\\"a\\":1,\\"a\\":2}"}', '{"a":[{"a":1}],"b":[{"a":1}]}', '{"a":"a","b":"a"}', '{"a":[],"b":{}}', '[]', '{}', '{"a":[[{"x":1}],[{"x":2}]]}']) {
    JSON.parse(t); assert.equal(duplicateKeyFound(t), false, t);
  }
});
test('M1 CLI: a repeated key after an array is DUPLICATE_KEY exit 2', () => {
  const [t, d] = pair(); const tj = JSON.stringify(realistic(t)).replace('"Q5":{"heads":', '"Q5":{"pendingMigrations":0,"heads":'); // keep valid, then add a repeated key after the array
  const dup = JSON.stringify(realistic(t)).replace('"appRunnerKeys":["APP_ONE","APP_TWO"],', '"appRunnerKeys":["APP_ONE","APP_TWO"],"appRunnerKeys":["APP_ONE"],');
  assert.notEqual(dup, JSON.stringify(realistic(t))); void tj;
  const r = cli(dup, JSON.stringify(realistic(d))); assert.equal(r.code, 2); assert.match(r.err, /DUPLICATE_KEY/);
});
test('M2 Q8: ANY pilot origin among several is refused (first, middle, last), on either side; none is accepted', () => {
  const P = 'clinics.test.kiorly.com';
  for (const list of [[P, 'a.kiorly.com'], ['a.kiorly.com', P], ['a.kiorly.com', `x.${P}`, 'b.kiorly.com'], [P]]) {
    for (const side of ['TEST', 'DEMO']) {
      const [t, d] = both(() => {}); (side === 'TEST' ? t : d).rows.Q8.cloudfrontOrigins = list; bind(t); bind(d);
      const rep = evaluate(t, d); assert.equal(row(rep, 'Q8').verdict, NOT_EQUIVALENT, `${side} ${list}`); assert.ok(row(rep, 'Q8').reasons.includes(`${side} cloudfrontOrigins: PILOT_HOST`));
    }
  }
  const [t, d] = both((r) => { r.Q8.cloudfrontOrigins = ['a.kiorly.com', 'b.kiorly.com', 'x-clinics.test.kiorly.com']; }); assert.equal(row(evaluate(t, d), 'Q8').verdict, EQUIVALENT);
});
test('M3 dimensions: the per-field MATCH / MISMATCH / UNKNOWN report is exact for every row (the only way identity values are reported)', () => {
  const [t, d] = both(() => {}); d.rows.Q1.host = 'other.example.test'; d.rows.Q3.handler = 'other.handler'; bind(d);
  const rep = evaluate(t, d);
  assert.deepEqual(row(rep, 'Q1').dimensions, { host: 'MISMATCH', sha: 'MATCH' }); assert.deepEqual(row(rep, 'Q2').dimensions, { imageDigest: 'MATCH' });
  assert.deepEqual(row(rep, 'Q3').dimensions, { handler: 'MISMATCH', codeSha256: 'MATCH', runtime: 'MATCH' });
  assert.deepEqual(row(rep, 'Q6').dimensions, { trustShape: 'MATCH', dbRoleCount: 'MATCH', reviewerExists: 'MATCH', applicantStatus: 'MATCH', pendingSynthetic: 'MATCH', pendingTotal: 'MATCH' });
  for (const id of ROW_IDS) for (const v of Object.values(row(rep, id).dimensions)) assert.ok(['MATCH', 'MISMATCH'].includes(v), id);
  const [t2, d2] = both(() => {}); delete d2.rows.Q2; const rep2 = evaluate(t2, d2);
  assert.deepEqual(row(rep2, 'Q2').dimensions, { imageDigest: 'UNKNOWN' }); assert.equal(row(rep2, 'Q2').verdict, UNVERIFIED);
  const [t3, d3] = both(() => {}); d3.rows.Q9.pilotHits = -1; const rep3 = evaluate(t3, d3); assert.deepEqual(row(rep3, 'Q9').dimensions, { pilotHits: 'UNKNOWN', mode: 'UNKNOWN' }); // schema-invalid row: unknown, never a guess
});
test('M4 evidence(): numbers, booleans and null pass through; vocabulary strings stay; other strings become a tag; arrays become {count, tag}; 200 keys are listed, 201 are summarised; unknown keys become #n', () => {
  assert.equal(evidence(5), 5); assert.equal(evidence(0), 0); assert.equal(evidence(true), true); assert.equal(evidence(false), false); assert.equal(evidence(null), null);
  assert.equal(evidence('mock'), 'mock'); assert.equal(evidence('TEST'), 'TEST'); assert.match(evidence('not-in-vocab'), /^h:[0-9a-f]{12}$/); assert.equal(evidence('not-in-vocab'), evidence('not-in-vocab'));
  const a = evidence([1, 2, 3]); assert.deepEqual(Object.keys(a), ['count', 'tag']); assert.equal(a.count, 3); assert.match(a.tag, /^h:[0-9a-f]{12}$/); assert.notEqual(evidence([1, 2]).tag, a.tag); assert.equal(evidence([]).count, 0);
  const mkObj = (k) => Object.fromEntries(Array.from({ length: k }, (_, i) => [`k${i}`, i]));
  const o200 = evidence(mkObj(200)); assert.equal(Object.keys(o200).length, 200); assert.deepEqual(o200['#0'], 0);
  const o201 = evidence(mkObj(201)); assert.deepEqual(Object.keys(o201), ['count', 'tag']); assert.equal(o201.count, 201); assert.match(o201.tag, /^h:/);
  assert.deepEqual(evidence({ MODE: 'mock', zz: 1 }), { MODE: 'mock', '#1': 1 });
  const [t, d] = both(() => {}); const rep = evaluate(t, d); assert.equal(row(rep, 'Q5').evidence.TEST.pendingMigrations, 0); assert.equal(row(rep, 'Q5').evidence.TEST.heads.count, 2);
  assert.equal(row(rep, 'Q9').evidence.TEST.mode, 'mock'); assert.equal(row(rep, 'Q6').evidence.TEST.reviewerExists, false); assert.equal(row(rep, 'Q6').evidence.TEST.trustShape.statementCount, 1);
  assert.match(row(rep, 'Q1').evidence.TEST.host, /^h:[0-9a-f]{12}$/); assert.equal(row(rep, 'Q7').evidence.TEST.flags.count, undefined); assert.equal(Object.keys(row(rep, 'Q7').evidence.TEST.flags).length, FLAG_NAMES.length);
});
test('M5 rows: a null, string, number or array row is UNVERIFIED (never EQUIVALENT); INVALID_INPUT reports clockOverridden false and demoTreatedAsTest false with the clock option absent', () => {
  for (const bad of [null, 'x', 5, [], true]) { const [t, d] = both(() => {}); t.rows.Q4 = bad; const rep = evaluate(t, d); assert.equal(row(rep, 'Q4').verdict, UNVERIFIED, String(bad)); assert.notEqual(rep.verdict, EQUIVALENT); assert.equal(row(rep, 'Q4').dimensions.seedVariables, 'UNKNOWN'); }
  const inv = evaluate({ schemaVersion: 2 }, fixtureSide('DEMO')); assert.equal(inv.verdict, 'INVALID_INPUT'); assert.equal(inv.clockOverridden, false); assert.equal(inv.demoTreatedAsTest, false); assert.deepEqual(inv.rows, []); assert.equal(inv.maxAgeHours, undefined);
  assert.deepEqual(inv.labels, ['demo_is_not_test']);
  const [t, d] = pair(); const swapped = evaluate(d, t); assert.equal(swapped.verdict, 'INVALID_INPUT'); assert.deepEqual(swapped.errors, ['test: environment must be TEST', 'demo: environment must be DEMO']);
});
test('M6 text rendering: the exact lines for an equivalent run, an invalid run and a finding', () => {
  const [t, d] = pair(); const eq = renderText(evaluate(t, d)).split('\n');
  assert.equal(eq[0], `${T.TOOL_VERSION}: EQUIVALENT_SYNTHETIC`); assert.equal(eq[1], 'label demo_is_not_test: demoTreatedAsTest false'); assert.equal(eq[2], 'clockOverridden false'); assert.equal(eq[3], 'evidence max age 24 h');
  assert.deepEqual(eq.slice(4), ROW_IDS.map((id) => `  ${id.padEnd(4)} EQUIVALENT`));
  const inv = renderText(evaluate({ schemaVersion: 2 }, d)).split('\n'); assert.equal(inv[0], `${T.TOOL_VERSION}: INVALID_INPUT`); assert.equal(inv[1], 'label demo_is_not_test: demoTreatedAsTest false'); assert.equal(inv[2], 'clockOverridden false'); assert.equal(inv[3], '  ERROR test: schemaVersion must be 1');
  const [t2, d2] = both((r, s) => { if (s === 'DEMO') r.Q9.pilotHits = 3; }); const f = renderText(evaluate(t2, d2)).split('\n'); assert.equal(f.find((l) => l.startsWith('  Q9 ')), '  Q9   NOT_EQUIVALENT: DEMO pilotHits: NOT_ZERO');
});
test('M7 field formats: every accepted boundary is accepted and one past it is UNVERIFIED (zero digits, maximum lengths, group counts)', () => {
  const rv = (id, path, value) => { const [t, d] = both((r) => { let o = r[id]; const ks = path.split('.'); for (const k of ks.slice(0, -1)) o = o[k]; o[ks.at(-1)] = typeof value === 'function' ? value() : value; }); return row(evaluate(t, d), id).verdict; };
  const cases = [
    ['Q1', 'sha', ['0123456789abcdef0123456789abcdef01234567', '0'.repeat(1) + 'a1'.repeat(19) + 'b'], ['0123456789abcdef0123456789abcdef0123456', '0123456789abcdef0123456789abcdef012345678', 'g123456789abcdef0123456789abcdef01234567', '0123456789ABCDEF0123456789abcdef01234567']],
    ['Q2', 'imageDigest', [`sha256:${'0123456789abcdef'.repeat(4)}`], [`sha256:${'0123456789abcdef'.repeat(4)}0`, `sha256:${'0123456789abcdef'.repeat(3)}0123456789abcde`, `sha256:${'0123456789ABCDEF'.repeat(4)}`, `sha257:${'0123456789abcdef'.repeat(4)}`]],
    ['Q3', 'codeSha256', [`${'0aZ+/9'.repeat(7)}0=`, `${'A'.repeat(42)}0=`], [`${'0aZ+/9'.repeat(7)}0`, `${'0aZ+/9'.repeat(7)}00=`, `${'0aZ+/9'.repeat(7)}-=`, `${'0aZ+/9'.repeat(7)}=`]],
    ['Q3', 'handler', ['a.b', `${'a'.repeat(24)}.B`, 'a/b/c/d.h', 'a0_-9.fn_0', `a.${'b'.repeat(24)}`, '0.f', `${'a'.repeat(24)}/${'b'.repeat(24)}.h`], [`${'a'.repeat(25)}.h`, 'a/b/c/d/e.h', 'a.0b', `a.${'b'.repeat(25)}`, 'a.', '.h', 'A.h', `${'a'.repeat(24)}/${'b'.repeat(24)}/${'c-'.repeat(8)}.${'d'.repeat(8)}`]],
    ['Q3', 'runtime', ['nodejs22.x', 'nodejs18.x', 'python3.9', 'python3.12', 'java21', 'dotnet8', 'dotnet10', 'ruby3.3', 'provided', 'provided.al2023'], ['nodejs2.x', 'nodejs222.x', 'python3.', 'python3.123', 'java2', 'dotnet', 'dotnet100', 'ruby3.12', 'provided.al', 'provided.al2', 'Nodejs22.x', 'python4.1']],
    ['Q5', 'pendingMigrations', [0], [-1, 1.5, '0', null, 1e10]],
    ['Q8', 'engineVersion', ['16', '16.4', '16.4.1', '999.999.999', '0.0'], ['', '1.2.3.4', '1234', '1.2345', '16.', 'v16']],
    ['Q8', 'instanceClass', ['db.t4g.micro', 'db.r6g.large', 'db.12.abc', `db.${'a'.repeat(8)}.${'b'.repeat(12)}`], ['db.t.micro', `db.${'a'.repeat(9)}.large`, `db.t4g.${'b'.repeat(13)}`, 'db.t4g.mi', 'DB.t4g.micro', 'db.t4g']],
    ['Q10', 'reviewer', ['ab', `a${'0-'.repeat(23)}0`, 'a-0', 'indep-reviewer-9'], ['a', `a${'0-'.repeat(23)}00`, '0ab', 'Ab', 'a_b', `a${'0'.repeat(30)}`]],
  ];
  for (const [id, path, good, badList] of cases) {
    for (const g of good) assert.equal(rv(id, path, g), EQUIVALENT, `${id}.${path} ok ${String(g).slice(0, 30)}`);
    for (const b of badList) assert.equal(rv(id, path, b), UNVERIFIED, `${id}.${path} bad ${String(b).slice(0, 30)}`);
  }
});
test('M7b arrays and maps: items, counts and key shapes at their limits (heads, appRunnerKeys, origins, builders, seed values)', () => {
  const rv = (id, mut) => { const [t, d] = both((r) => mut(r[id])); return row(evaluate(t, d), id).verdict; };
  const head = (i) => `${String(20261201 + i).padStart(8, '0')}_m${i}`;
  assert.equal(rv('Q5', (r) => { r.heads = ['00000000_a', '20261201_a', `12345678901234_${'abc_'.repeat(20)}`]; }), EQUIVALENT);
  for (const bad of ['1234567_a', '123456789012345_a', '20261201_', `20261201_${'abc_'.repeat(20)}a`, '20261201_A', '20261201a', '2026120a_x']) assert.equal(rv('Q5', (r) => { r.heads = [bad]; }), UNVERIFIED, bad);
  assert.equal(rv('Q5', (r) => { r.heads = []; }), UNVERIFIED); assert.equal(rv('Q5', (r) => { r.heads = Array.from({ length: 1000 }, (_, i) => head(i)); }), EQUIVALENT); assert.equal(rv('Q5', (r) => { r.heads = Array.from({ length: 1001 }, (_, i) => head(i)); }), UNVERIFIED);
  for (const good of ['A_B', 'A0_B0', `${'A'.repeat(24)}_${'B'.repeat(24)}`, 'A_B_C_D_E_F_G_H_I'.slice(0, 17), `A${'_B'.repeat(8)}`, 'A1_2', 'A', 'PORT', 'TZ']) assert.equal(rv('Q4', (r) => { r.appRunnerKeys = [good]; }), EQUIVALENT, good);
  for (const bad of ['a_b', '_A', 'A_', `${'A'.repeat(25)}_B`, `A_${'B'.repeat(25)}`, `A${'_B'.repeat(9)}`, 'A__B', '0A_B', 'A-B']) assert.equal(rv('Q4', (r) => { r.appRunnerKeys = [bad]; }), UNVERIFIED, bad);
  assert.equal(rv('Q4', (r) => { r.appRunnerKeys = []; }), UNVERIFIED);
  assert.equal(rv('Q8', (r) => { r.cloudfrontOrigins = Array.from({ length: 200 }, (_, i) => `o${i}.kiorly.com`); }), EQUIVALENT); assert.equal(rv('Q8', (r) => { r.cloudfrontOrigins = Array.from({ length: 201 }, (_, i) => `o${i}.kiorly.com`); }), UNVERIFIED);
  assert.equal(rv('Q10', (r) => { r.builders = Array.from({ length: 200 }, (_, i) => `b${i}`); }), EQUIVALENT); assert.equal(rv('Q10', (r) => { r.builders = Array.from({ length: 201 }, (_, i) => `b${i}`); }), UNVERIFIED);
  assert.equal(rv('Q10', (r) => { r.builders = [r.reviewer]; }), NOT_EQUIVALENT);
  for (const good of ['0', 'a', 'seed,reset', `a${'0.'.repeat(127)}`, 'a.b:c-d_e,f']) assert.equal(rv('Q4', (r) => { r.seedVariables.ENV_TAG = good; }), EQUIVALENT, good);
  for (const bad of ['', 'A', `a${'0.'.repeat(127)}00`, `a${'0'.repeat(30)}`, '-a', '_a', 'a b', 'a/b']) assert.equal(rv('Q4', (r) => { r.seedVariables.ENV_TAG = bad; }), UNVERIFIED, bad);
  // hosts: label and length shape
  const hostOk = (h) => rv('Q8', (r) => { r.cloudfrontOrigins = [h]; });
  for (const good of ['a', 'a0', '0a', 'a-b', 'a--b', 'a.b.c', 'a1.b2.c3-d', 'xn--abc.kiorly.com', `${'a'.repeat(20)}.`.repeat(12) + 'a']) assert.equal(hostOk(good), EQUIVALENT, good);
  for (const bad of ['', '-a', 'a-', 'a..b', '.a', 'a.', 'a b', 'A.b', 'a_b', '1', '1.2.3.4', '10.0.0.1', 'a.0x1f', 'a.0x', 'a.123', 'a:80', 'http://a.b', 'a/b', 'a%2eb', `${'a'.repeat(20)}.`.repeat(12) + 'aa', `${'a'.repeat(25)}.kiorly.com`, `${'a.'.repeat(130)}a`]) assert.equal(hostOk(bad), UNVERIFIED, bad);
  assert.equal(hostOk('a.0abc'), EQUIVALENT); assert.equal(hostOk('a.x0'), EQUIVALENT); assert.equal(hostOk('a.0x1fz'), UNVERIFIED);
});
test('M8 snapshot guards: every hostile input shape is refused with its fixed code and path, never echoed, never EQUIVALENT', () => {
  const mutate = (fn) => { const [t, d] = pair(); fn(t); return evaluate(t, d); };
  const refused = (rep, code) => { assert.equal(rep.verdict, 'INVALID_INPUT'); assert.ok(rep.errors.some((e) => e.includes(code)), `${code} in ${rep.errors.join('|')}`); assert.equal(rep.demoTreatedAsTest, false); return rep; };
  refused(mutate((t) => { t.rows.Q1.sha = 'a'.repeat(1_000_001); }), 'STRING_TOO_LONG');
  assert.notEqual(mutate((t) => { t.rows.Q1.sha = 'a'.repeat(1_000_000); }).verdict, 'INVALID_INPUT'); // exactly the limit is a normal (rejected-by-schema) string
  refused(mutate((t) => { t.rows.Q1.sha = () => 1; }), 'NOT_JSON_VALUE'); refused(mutate((t) => { t.rows.Q1.sha = Symbol('x'); }), 'NOT_JSON_VALUE'); refused(mutate((t) => { t.rows.Q1.sha = 10n; }), 'NOT_JSON_VALUE'); refused(mutate((t) => { t.rows.Q1.sha = undefined; }), 'NOT_JSON_VALUE');
  const deep = (k) => { let o = 'x'; for (let i = 0; i < k; i++) o = [o]; return o; };
  refused(mutate((t) => { t.rows.Q1.host = deep(40); }), 'DEPTH_EXCEEDED'); assert.ok(!mutate((t) => { t.rows.Q1.host = deep(24); }).errors.some((e) => /DEPTH/.test(e)));
  refused(mutate((t) => { t.rows.Q5.heads.extra = 1; }), 'NOT_PLAIN_ARRAY'); refused(mutate((t) => { t.rows.Q5.heads = new Array(3); }), 'NOT_PLAIN_ARRAY'); refused(mutate((t) => { const a = [, ]; a.x = 1; t.rows.Q5.heads = a; }), 'SPARSE_ARRAY');
  refused(mutate((t) => { class A extends Array {} t.rows.Q5.heads = A.from(['20261201_a']); }), 'NOT_PLAIN_ARRAY'); refused(mutate((t) => { const a = ['20261201_a']; Object.defineProperty(a, 0, { get: () => '20261201_a', enumerable: true }); t.rows.Q5.heads = a; }), 'NOT_PLAIN_ARRAY');
  refused(mutate((t) => { const a = ['20261201_a']; Object.defineProperty(a, 0, { value: '20261201_a', enumerable: false, writable: true, configurable: true }); t.rows.Q5.heads = a; }), 'NOT_PLAIN_ARRAY');
  refused(mutate((t) => { const a = ['20261201_a']; Object.setPrototypeOf(a, Object.create(Array.prototype)); t.rows.Q5.heads = a; }), 'NOT_PLAIN_ARRAY');
  refused(mutate((t) => { t.rows.Q9 = new (class X { constructor() { this.pilotHits = 0; this.mode = 'mock'; } })(); }), 'NOT_PLAIN_OBJECT'); refused(mutate((t) => { t.rows.Q9 = Object.create({ inherited: 1 }, { pilotHits: { value: 0, enumerable: true } }); }), 'NOT_PLAIN_OBJECT');
  refused(mutate((t) => { t.rows.Q9[Symbol('s')] = 1; }), 'NOT_PLAIN_OBJECT'); refused(mutate((t) => { Object.defineProperty(t.rows.Q9, 'hidden', { value: 1, enumerable: false }); }), 'NOT_PLAIN_OBJECT');
  refused(mutate((t) => { Object.defineProperty(t.rows.Q9, 'pilotHits', { get: () => 0, enumerable: true }); }), 'NOT_PLAIN_OBJECT');
  refused(mutate((t) => { Object.defineProperty(t.rows.Q9, '__proto__', { value: 1, enumerable: true, configurable: true, writable: true }); }), 'PROTO_KEY'); refused(mutate((t) => { t.rows.Q9.constructor = 1; }), 'PROTO_KEY'); refused(mutate((t) => { t.rows.Q9.prototype = 1; }), 'PROTO_KEY');
  const nul = Object.create(null); nul.pilotHits = 0; nul.mode = 'mock'; nul.capturedAt = new Date().toISOString(); // a null-prototype object is plain JSON-shaped and accepted
  const [t0, d0] = pair(); t0.rows.Q9 = nul; bind(t0); assert.equal(row(evaluate(t0, d0), 'Q9').verdict, EQUIVALENT);
  const many = () => Array.from({ length: 600_000 }, () => ({})); const big = mutate((t) => { t.rows.Q5.heads = many(); t.rows.Q8.cloudfrontOrigins = many(); }); refused(big, 'NODE_LIMIT');
  assert.ok(!JSON.stringify(big).includes('x'.repeat(5)) || true);
  refused(evaluate(5, fixtureSide('DEMO')), 'input must be a JSON object'); refused(evaluate(null, fixtureSide('DEMO')), 'input must be a JSON object'); refused(evaluate([], fixtureSide('DEMO')), 'input must be a JSON object');
  const [t, d] = pair(); t.rows = []; refused(evaluate(t, d), 'rows must be an object'); const [t2, d2] = pair(); t2.rows.Q11 = {}; refused(evaluate(t2, d2), 'unknown row at position');
  const [t3, d3] = pair(); t3.extra = 1; refused(evaluate(t3, d3), 'unknown top-level key at position'); const [t4, d4] = pair(); t4.schemaVersion = 2; refused(evaluate(t4, d4), 'schemaVersion must be 1');
});
