// S04 / C12 equivalence tool, round 11 (reviews 232/233 at a58f3995): F1 repeated CLI flags, F2 synthetic path never evidence, two regex-boundary mutants,
// doc-vs-script report fields. FIXTURE_TESTED, synthetic data, no AWS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from './test-env-equivalence.mjs';
import { fixtureSide, realistic, evaluate } from './test-env-equivalence.fixture.mjs'; // fixture evaluate = the per-call allowSynthetic option

const { EQUIVALENT, EXIT, SCHEMA, EQUIVALENT_SYNTHETIC } = T;
const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'test-env-equivalence.mjs');
const DOC = join(HERE, '..', '..', '_docs', 'separation', 'S04_C12_TEST_ENV_EQUIVALENCE_VERDICT_TOOL_2026-12-31.md');
const dir = mkdtempSync(join(tmpdir(), 'teq11-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const at = new Date();
const tf = join(dir, 't.json'); const df = join(dir, 'd.json'); const bad = join(dir, 'bad.json');
writeFileSync(tf, JSON.stringify(realistic(fixtureSide('TEST', at)))); writeFileSync(df, JSON.stringify(realistic(fixtureSide('DEMO', at)))); writeFileSync(bad, '{');
const run = (...args) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; };

// ================================================================ F1: a repeated flag is INVALID_ARGUMENT (exit 2), never "first wins"
test('F1 control: the same files with each flag once are accepted by the CLI (exit 0 or 1, never an argument error)', () => {
  const r = run('--test', tf, '--demo', df); assert.notEqual(r.err, 'INVALID_ARGUMENT\n'); assert.ok([0, 1].includes(r.code), r.err);
});
test('F1: every repeated flag exits 2 with INVALID_ARGUMENT, in every position, with equal or different values', () => {
  const cases = [
    ['--test', tf, '--test', bad, '--demo', df], ['--test', bad, '--test', tf, '--demo', df], ['--test', tf, '--test', tf, '--demo', df],
    ['--test', tf, '--demo', df, '--demo', bad], ['--test', tf, '--demo', bad, '--demo', df], ['--demo', df, '--demo', df, '--test', tf],
    ['--test', tf, '--demo', df, '--json', '--json'], ['--json', '--test', tf, '--json', '--demo', df],
    ['--test', tf, '--test', df, '--demo', df, '--demo', tf, '--json', '--json'],
  ];
  for (const c of cases) { const r = run(...c); assert.equal(r.code, 2, c.join(' ')); assert.equal(r.err, 'INVALID_ARGUMENT\n', c.join(' ')); assert.equal(r.out, '', c.join(' ')); }
});
test('F1: --now and --max-age-hours (not CLI options) and --flag=value forms are INVALID_ARGUMENT, once or repeated', () => {
  const cases = [
    ['--now', '1', '--test', tf, '--demo', df], ['--now', '1', '--now', '2', '--test', tf, '--demo', df], ['--max-age-hours', '1', '--test', tf, '--demo', df],
    ['--max-age-hours', '1', '--max-age-hours', '2', '--test', tf, '--demo', df], ['--now=1', '--now=2', '--test', tf, '--demo', df],
    ['--max-age-hours=1', '--max-age-hours=2', '--test', tf, '--demo', df], [`--test=${tf}`, '--demo', df], ['--test', tf, `--demo=${df}`],
    [`--test=${tf}`, `--test=${bad}`, `--demo=${df}`], ['--test', tf, '--demo', df, '--json=1'], ['--test', tf, '--test', `--demo`, df],
  ];
  for (const c of cases) { const r = run(...c); assert.equal(r.code, 2, c.join(' ')); assert.equal(r.err, 'INVALID_ARGUMENT\n', c.join(' ')); assert.equal(r.out, '', c.join(' ')); }
});
test('F1: the reviewer repro (--test t --test d --demo d) is no longer evaluated: exit 2, nothing on stdout', () => {
  const r = run('--test', tf, '--test', df, '--demo', df); assert.equal(r.code, 2); assert.equal(r.out, '');
});

// ================================================================ F2 / T26: the synthetic path is a per-call option and can never produce the evidence verdict
const RAW = T.evaluate; // the production evaluate, no fixture wrapper
test('T26: the production evaluate has the guard ON by default: a pure placeholder pair is NOT_EQUIVALENT with SYNTHETIC_PLACEHOLDER, syntheticAllowed false, demoTreatedAsTest false', () => {
  const rep = RAW(fixtureSide('TEST', at), fixtureSide('DEMO', at));
  assert.equal(rep.verdict, 'NOT_EQUIVALENT'); assert.equal(rep.syntheticAllowed, false); assert.equal(rep.demoTreatedAsTest, false);
  assert.ok(rep.rows.some((r) => r.reasons.includes('TEST: SYNTHETIC_PLACEHOLDER')));
});
test('T26: there is no process-wide switch: the old export is gone, and one option call does not affect the next call', () => {
  assert.equal(T.allowSyntheticForTests, undefined); assert.equal(EQUIVALENT_SYNTHETIC, 'EQUIVALENT_SYNTHETIC');
  const t = fixtureSide('TEST', at); const d = fixtureSide('DEMO', at);
  assert.equal(RAW(t, d, { allowSynthetic: true }).verdict, EQUIVALENT_SYNTHETIC);
  assert.equal(RAW(t, d).verdict, 'NOT_EQUIVALENT'); assert.equal(RAW(t, d).syntheticAllowed, false);
  const src = readFileSync(SCRIPT, 'utf8'); assert.equal(/^let syntheticAllowed|^export function allowSyntheticForTests/m.test(src), false);
});
test('T26: with the option, placeholder data and well-formed data are EQUIVALENT_SYNTHETIC, demoTreatedAsTest false, never EQUIVALENT; with the test clock too', () => {
  for (const [t, d] of [[fixtureSide('TEST', at), fixtureSide('DEMO', at)], [realistic(fixtureSide('TEST', at)), realistic(fixtureSide('DEMO', at))]]) {
    for (const opts of [{}, { now: Date.now() }, { now: undefined }]) {
      const rep = RAW(t, d, { ...opts, allowSynthetic: true });
      assert.equal(rep.syntheticAllowed, true); assert.equal(rep.demoTreatedAsTest, false); assert.notEqual(rep.verdict, EQUIVALENT);
      assert.ok(['EQUIVALENT_SYNTHETIC', 'EQUIVALENT_TEST_CLOCK'].includes(rep.verdict), rep.verdict);
    }
  }
});
test('T26: the option is strictly the boolean true: other truthy values leave the guard on', () => {
  const t = fixtureSide('TEST', at); const d = fixtureSide('DEMO', at);
  for (const v of ['true', 1, {}, [], 'yes', Symbol.iterator]) { const rep = RAW(t, d, { allowSynthetic: v }); assert.equal(rep.verdict, 'NOT_EQUIVALENT', String(v)); assert.equal(rep.syntheticAllowed, false); }
});
test('T26: the synthetic and test-clock verdict words have no exit code, and the CLI cannot reach the option (no flag, placeholder pair is exit 1)', () => {
  assert.equal(EXIT[EQUIVALENT_SYNTHETIC], undefined); assert.equal(EXIT[EQUIVALENT], 0);
  for (const f of ['--allow-synthetic', '--synthetic', '--allowSynthetic']) { const r = run('--test', tf, '--demo', df, f); assert.equal(r.code, 2, f); assert.equal(r.err, 'INVALID_ARGUMENT\n', f); }
  const a = join(dir, 'st.json'); const b = join(dir, 'sd.json');
  writeFileSync(a, JSON.stringify(fixtureSide('TEST', at))); writeFileSync(b, JSON.stringify(fixtureSide('DEMO', at)));
  const r = run('--test', a, '--demo', b, '--json'); assert.equal(r.code, 1); const rep = JSON.parse(r.out);
  assert.equal(rep.verdict, 'NOT_EQUIVALENT'); assert.equal(rep.syntheticAllowed, false); assert.equal(rep.demoTreatedAsTest, false);
  const src = readFileSync(SCRIPT, 'utf8'); const mainBody = src.slice(src.indexOf('export function main('));
  assert.equal(mainBody.includes('allowSynthetic'), false);
});

// ================================================================ regex boundaries (mutants named in review 232/233)
test('host label may start with a digit (every label, also the first); a numeric last label or 0x form is refused', () => {
  const ok = (host) => SCHEMA.Q1({ host, sha: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678' }, 'Q1');
  for (const h of ['0abc.kiorly.com', 'a.1b.kiorly.com', '9.kiorly.com', 'a-b.9z.kiorly.com', 'x.1a', 'x.12a', 'x.1x']) assert.deepEqual(ok(h), [], h);
  for (const h of ['x.123', 'x.0x1f', 'x.0x', 'x.0xg', '-a.kiorly.com', 'a-.kiorly.com', 'a..kiorly.com', 'A.kiorly.com', 'a.kiorly.com.', '']) assert.notDeepEqual(ok(h), [], h);
});
test('Q3 runtime: dotnet with one or two digits is accepted; none, three digits or a trailing character is refused', () => {
  const ok = (runtime) => SCHEMA.Q3({ handler: 'index.handler', codeSha256: `${'Ab1'.repeat(14)}A=`.slice(0, 44), runtime }, 'Q3');
  for (const r of ['dotnet9', 'dotnet8', 'dotnet10', 'dotnet99', 'nodejs20.x', 'python3.12', 'java21', 'ruby3.3', 'provided', 'provided.al2023']) assert.deepEqual(ok(r), [], r);
  for (const r of ['dotnet', 'dotnet100', 'dotnet9x', 'xdotnet9', 'dotnet9.', 'dotnet-9', 'java2', 'nodejs2.x']) assert.notDeepEqual(ok(r), [], r);
});

// ================================================================ doc vs script
test('doc: the report field list names every key the script emits (tool included) and the repeated-flag rule', () => {
  const doc = readFileSync(DOC, 'utf8'); const line = doc.split('\n').find((l) => l.startsWith('- Report fields:')); assert.ok(line);
  const keys = Object.keys(evaluate(fixtureSide('TEST', at), fixtureSide('DEMO', at)));
  for (const k of keys) assert.ok(line.includes(`\`${k}\``), `doc report-field list lacks ${k}`);
  assert.match(doc, /repeated|more than once/i); assert.ok(doc.includes('EQUIVALENT_SYNTHETIC'));
});

// ================================================================ T23: values taken from the real stack code validate (infra/src/kiorly-clinics-management-stack.ts, env-wiring.ts)
const STACK = readFileSync(join(HERE, '..', '..', 'infra', 'src', 'kiorly-clinics-management-stack.ts'), 'utf8');
const WIRING = readFileSync(join(HERE, '..', '..', 'infra', 'src', 'env-wiring.ts'), 'utf8');
const q4 = (over = {}, keys = ['A_B']) => ({ seedVariables: { SEED_TARGET_ENV: 'test', SEED_ALLOWED_OPERATIONS: 'migrate,seed', DEMO_SEED_ALLOWED: 'true', MODE: 'mock', KIORLY_ENV: 'test', ENV_TAG: 'test', ...over }, appRunnerKeys: keys });
test('T23: every App Runner environment variable name set by the real stack (PORT, TZ, NODE_ENV, ...) and every reserved wiring name passes the appRunnerKeys rule', () => {
  const names = [...STACK.matchAll(/\{ name: "([A-Z][A-Z0-9_]*)", value:/g)].map((m) => m[1]);
  const reserved = [...WIRING.slice(WIRING.indexOf('RESERVED_ENV_NAMES'), WIRING.indexOf('];', WIRING.indexOf('RESERVED_ENV_NAMES'))).matchAll(/"([A-Z][A-Z0-9_]*)"/g)].map((m) => m[1]);
  assert.ok(names.includes('PORT') && names.includes('TZ') && names.includes('NODE_ENV') && names.length >= 15, names.join());
  assert.ok(reserved.includes('PORT') && reserved.length >= 15);
  const all = [...new Set([...names, ...reserved])];
  assert.deepEqual(SCHEMA.Q4(q4({}, all), 'Q4'), []);
  for (const n of all) assert.deepEqual(SCHEMA.Q4(q4({}, [n]), 'Q4'), [], n);
});
test('T23: the real Demo SEED_ALLOWED_OPERATIONS (129 characters) and the other real seed variables validate; the length is still bounded', () => {
  const ops = /SEED_ALLOWED_OPERATIONS: isDemoEnv \? "([^"]+)"/.exec(STACK)[1]; assert.ok(ops.length > 64, String(ops.length));
  assert.deepEqual(SCHEMA.Q4(q4({ SEED_ALLOWED_OPERATIONS: ops }), 'Q4'), []);
  assert.deepEqual(SCHEMA.Q4(q4({ SEED_ALLOWED_OPERATIONS: 'migrate,seed' }), 'Q4'), []);
  assert.deepEqual(SCHEMA.Q4(q4({ SEED_ALLOWED_OPERATIONS: `a-${'b-'.repeat(126)}` }), 'Q4'), []); // 255 characters
  assert.notDeepEqual(SCHEMA.Q4(q4({ SEED_ALLOWED_OPERATIONS: `a-${'b-'.repeat(127)}` }), 'Q4'), []); // 257
  assert.notDeepEqual(SCHEMA.Q4(q4({ SEED_ALLOWED_OPERATIONS: 'a'.repeat(25) }), 'Q4'), []); // the long-run guard still applies
});
test('T23 not weakened: names must still be upper case, start with a letter, use at most 8 underscore groups, and a long run is refused', () => {
  for (const n of ['port', 'Port', '_PORT', '9PORT', 'PORT_', 'A__B', 'A-B', 'A B', '', 'A_B_C_D_E_F_G_H_I_J', 'A'.repeat(25), `A_${'B'.repeat(25)}`]) assert.notDeepEqual(SCHEMA.Q4(q4({}, [n]), 'Q4'), [], n);
  for (const n of ['A', 'PORT', 'TZ', 'A_B_C_D_E_F_G_H_I', 'A9_B0']) assert.deepEqual(SCHEMA.Q4(q4({}, [n]), 'Q4'), [], n);
  assert.deepEqual(SCHEMA.Q8({ engine: 'postgres', engineVersion: '16.3', instanceClass: 'db.t4g.micro', natGateways: 1, cloudfrontOrigins: ['a.kiorly.com'] }, 'Q8'), []); // the stack's instance class (T4G MICRO)
  assert.ok(STACK.includes('ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO'));
});
