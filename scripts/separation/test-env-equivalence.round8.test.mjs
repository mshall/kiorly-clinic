// S04 / C12 equivalence tool, round 8 (reviews 184/185 at 99b31de0): D1 completeness (fail closed), D2 enforced freshness and clock, D4 survivors.
// FIXTURE_TESTED, synthetic data, no AWS. Each test names the defect it pins; the red-first run and the neutering results are in the PR notes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from './test-env-equivalence.mjs';
import './test-env-equivalence.fixture.mjs'; // switches the synthetic-placeholder guard off in this test process (CLI subprocesses keep it on)
import { fixtureSide, realistic, evaluate } from './test-env-equivalence.fixture.mjs';

const { rowDigest, ROW_IDS, EQUIVALENT, NOT_EQUIVALENT, UNVERIFIED, FLAG_NAMES, Q4_ALLOWED_KEYS, SCHEMA } = T;
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'test-env-equivalence.mjs');
const HOUR = 3600 * 1000;
const H = (c) => c.repeat(64);
const iso = (ms) => new Date(ms).toISOString();
const TRUST = { statementCount: 1, effect: 'allow', action: 'sts:AssumeRole', principalType: 'aws', principalCount: 1, wildcardPrincipal: false, conditionCount: 1, sessionNameConstrained: true, mfaRequired: false };
const fullFlags = () => Object.fromEntries(FLAG_NAMES.map((k) => [k, true]));
const fullSeed = () => ({ SEED_TARGET_ENV: 'test', SEED_ALLOWED_OPERATIONS: 'seed,reset', DEMO_SEED_ALLOWED: 'true', MODE: 'mock', KIORLY_ENV: 'test', ENV_TAG: 'test' });
const mk = (env, at) => {
  const r = {
    Q1: { host: env === 'TEST' ? 'test.example.test' : 'demo.example.test', sha: 'a'.repeat(40) },
    Q2: { imageDigest: `sha256:${H('b')}` },
    Q3: { handler: 'index.handler', codeSha256: `${'A'.repeat(43)}=`, runtime: 'nodejs22.x' },
    Q4: { seedVariables: fullSeed(), appRunnerKeys: ['APP_A', 'APP_B'] },
    Q5: { heads: ['20261201_a', '20261215_b'], pendingMigrations: 0 },
    Q6: { trustShape: { ...TRUST }, dbRoleCount: 4, reviewerExists: false, applicantStatus: 'PENDING', pendingSynthetic: 1, pendingTotal: 1 },
    Q7: { flags: fullFlags(), launchLockedUnchanged: true },
    Q8: { engine: 'postgres', engineVersion: '16.4', instanceClass: 'db.t4g.micro', natGateways: 0, cloudfrontOrigins: ['origin.example.test'] },
    Q9: { pilotHits: 0, mode: 'mock' },
    Q10: { reviewer: 'indep-reviewer', builders: ['builder-a'], coordinatorDecision: 'RECORDED', outputSha256: {} },
  };
  for (const k of ROW_IDS) r[k].capturedAt = iso(at);
  return { schemaVersion: 1, environment: env, rows: r };
};
const bind = (s) => { for (const k of ROW_IDS.slice(0, 9)) s.rows.Q10.outputSha256[k] = rowDigest(s.rows[k]); return s; };
const pair = (at = Date.now()) => [bind(mk('TEST', at)), bind(mk('DEMO', at))];
const row = (rep, id) => rep.rows.find((r) => r.id === id);
const notEquivalent = (rep, msg) => { assert.notEqual(rep.verdict, EQUIVALENT, msg); assert.equal(rep.demoTreatedAsTest, false, msg); };

const dir = mkdtempSync(join(tmpdir(), 'teq8-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
let n = 0;
const cli = (t, d, ...args) => {
  const a = join(dir, `t${n}.json`); const b = join(dir, `d${n++}.json`);
  writeFileSync(a, JSON.stringify(realistic(t))); writeFileSync(b, JSON.stringify(realistic(d)));
  const r = spawnSync(process.execPath, [SCRIPT, '--test', a, '--demo', b, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};

// ---------------------------------------------------------------- D1: completeness
test('D1 baseline: the complete flag set (every inventory flag) and all six Q4 keys is EQUIVALENT', () => {
  assert.ok(FLAG_NAMES.length >= 168, `inventory yields ${FLAG_NAMES.length} flags`);
  const rep = evaluate(...pair()); assert.equal(rep.verdict, 'EQUIVALENT_SYNTHETIC', JSON.stringify(rep.rows.filter((r) => r.verdict !== EQUIVALENT)));
  assert.equal(rep.demoTreatedAsTest, false);
});
test('D1: a flag map with ONE flag (identical on both sides) is never EQUIVALENT, and an empty map neither', () => {
  for (const flags of [{ [FLAG_NAMES[0]]: true }, {}]) {
    const [t, d] = pair(); t.rows.Q7.flags = { ...flags }; d.rows.Q7.flags = { ...flags }; bind(t); bind(d);
    const rep = evaluate(t, d); notEquivalent(rep, `${Object.keys(flags).length} flags`); assert.equal(row(rep, 'Q7').verdict, UNVERIFIED);
  }
});
test('D1: omitting any single inventory flag on both sides is never EQUIVALENT (every flag is required)', () => {
  for (const f of FLAG_NAMES) {
    const [t, d] = pair(); delete t.rows.Q7.flags[f]; delete d.rows.Q7.flags[f]; bind(t); bind(d);
    notEquivalent(evaluate(t, d), f);
  }
});
test('D1: an extra, unknown or mistyped flag is never EQUIVALENT', () => {
  for (const mut of [(f) => { f.not_a_real_flag = true; }, (f) => { f[FLAG_NAMES[3]] = 'true'; }, (f) => { f[FLAG_NAMES[3]] = 1; }, (f) => { f[FLAG_NAMES[3]] = null; }]) {
    const [t, d] = pair(); mut(t.rows.Q7.flags); mut(d.rows.Q7.flags); bind(t); bind(d); notEquivalent(evaluate(t, d));
  }
});
test('D1: a flag that differs between the sides (complete maps) is NOT_EQUIVALENT', () => {
  const [t, d] = pair(); d.rows.Q7.flags[FLAG_NAMES[10]] = false; bind(d);
  const rep = evaluate(t, d); assert.equal(row(rep, 'Q7').verdict, NOT_EQUIVALENT); notEquivalent(rep);
});
test('D1 (Q4): every one of the six seed variables is required: absent on both sides is never EQUIVALENT', () => {
  assert.equal(Q4_ALLOWED_KEYS.length, 6);
  for (const k of Q4_ALLOWED_KEYS) { const [t, d] = pair(); delete t.rows.Q4.seedVariables[k]; delete d.rows.Q4.seedVariables[k]; bind(t); bind(d); const rep = evaluate(t, d); notEquivalent(rep, k); assert.equal(row(rep, 'Q4').verdict, UNVERIFIED, k); }
});

// ---------------------------------------------------------------- D4: the three real survivors, the redundant ones that can be killed, the tag key
test('D4 survivor Q3: a handler difference alone is NOT_EQUIVALENT', () => {
  const [t, d] = pair(); d.rows.Q3.handler = 'other.handler'; bind(d);
  const rep = evaluate(t, d); assert.equal(row(rep, 'Q3').verdict, NOT_EQUIVALENT); assert.ok(row(rep, 'Q3').reasons.includes('handler: MISMATCH')); notEquivalent(rep);
});
test('D4 survivor Q4: a value difference in any non-MODE key alone is NOT_EQUIVALENT (SEED_ALLOWED_OPERATIONS is the documented one)', () => {
  for (const k of Q4_ALLOWED_KEYS.filter((x) => x !== 'MODE')) {
    const [t, d] = pair(); d.rows.Q4.seedVariables[k] = 'differs'; bind(d);
    const rep = evaluate(t, d); assert.equal(row(rep, 'Q4').verdict, NOT_EQUIVALENT, k); assert.ok(row(rep, 'Q4').reasons.includes(`seedVariables.${k}: MISMATCH`), k); notEquivalent(rep, k);
  }
});
test('D4 survivor Q6: an applicantStatus difference alone is NOT_EQUIVALENT', () => {
  const [t, d] = pair(); d.rows.Q6.applicantStatus = 'APPROVED'; bind(d);
  const rep = evaluate(t, d); assert.equal(row(rep, 'Q6').verdict, NOT_EQUIVALENT); assert.ok(row(rep, 'Q6').reasons.includes('applicantStatus: MISMATCH')); notEquivalent(rep);
});
test('D4 (was redundant) Q9 NOT_MOCK stands on its own: Q4 and Q9 agree on live, so only the Q9 rule can flag the Q9 row', () => {
  const [t, d] = pair(); for (const x of [t, d]) { x.rows.Q4.seedVariables.MODE = 'live'; x.rows.Q9.mode = 'live'; } bind(t); bind(d);
  const rep = evaluate(t, d); assert.ok(row(rep, 'Q9').reasons.includes('TEST mode: NOT_MOCK') && row(rep, 'Q9').reasons.includes('DEMO mode: NOT_MOCK'));
});
test('D4 (was redundant) array holes are refused by the schema itself, not only by the snapshot', () => {
  // eslint-disable-next-line no-sparse-arrays
  const holey = ['APP_A', , 'APP_B']; // a hole at index 1
  assert.ok(SCHEMA.Q4({ seedVariables: fullSeed(), appRunnerKeys: holey }, 'Q4').some((p) => /hole/.test(p)));
});
test('D4: digest tags use a per-process random key (the same value tags differently in two processes, identically in one)', () => {
  const run = () => spawnSync(process.execPath, ['--input-type=module', '-e', `import { tag } from ${JSON.stringify(new URL('./test-env-equivalence.mjs', import.meta.url).href)}; console.log(tag('same-value'), tag('same-value'))`], { encoding: 'utf8' }).stdout.trim().split(' ');
  const a = run(); const b = run();
  assert.equal(a[0], a[1]); assert.equal(b[0], b[1]); assert.notEqual(a[0], b[0]); assert.match(a[0], /^h:[0-9a-f]{12}$/);
});

// ---------------------------------------------------------------- D2: freshness cannot be argued away
test('D2: year-old evidence is NOT_EQUIVALENT (EVIDENCE_STALE) on the API and the CLI; the removed maxAgeHours option cannot change it', () => {
  const [t, d] = pair(Date.now() - 365 * 24 * HOUR);
  for (const o of [{}, { maxAgeHours: 9999 }, { maxAgeHours: 24 }]) { const rep = evaluate(t, d, o); notEquivalent(rep); assert.ok(row(rep, 'Q1').reasons.some((x) => /EVIDENCE_STALE/.test(x))); }
  assert.equal(cli(t, d).code, 1);
});
test('D2(ii): a capturedAt later than the verifier clock (beyond the skew) is EVIDENCE_FROM_FUTURE', () => {
  const [t, d] = pair(Date.now() + 2 * HOUR); const rep = evaluate(t, d); notEquivalent(rep); assert.ok(row(rep, 'Q1').reasons.some((x) => /EVIDENCE_FROM_FUTURE/.test(x)));
});
test('D2(iii): capturedAt is bound into the Q10 digest: re-stamping any row without re-binding is a DIGEST_MISMATCH', () => {
  const fresh = (k) => k;
  assert.notEqual(rowDigest({ a: 1, capturedAt: '2026-12-30T10:00:00.000Z' }), rowDigest({ a: 1, capturedAt: '2026-12-30T10:00:01.000Z' }));
  assert.notEqual(rowDigest({ a: 1, capturedAt: '2026-12-30T10:00:00.000Z' }), rowDigest({ a: 1 }));
  for (const id of ROW_IDS.slice(0, 9)) {
    const stale = pair(Date.now() - 365 * 24 * HOUR); // a recording a year old, correctly bound at its real time
    for (const s of stale) s.rows[id].capturedAt = iso(Date.now()); // re-stamped fresh, digest NOT re-bound
    const rep = evaluate(stale[0], stale[1]); notEquivalent(rep, fresh(id)); assert.ok(row(rep, 'Q10').reasons.includes(`TEST outputSha256.${id}: DIGEST_MISMATCH`), id);
  }
});
test('D2(iii): Q10 itself carries capturedAt (freshness) but it has no digest slot of its own (Q1..Q9 are bound)', () => {
  const [t, d] = pair(); t.rows.Q10.capturedAt = iso(Date.now() - 400 * 24 * HOUR); const rep = evaluate(t, d); notEquivalent(rep); assert.ok(row(rep, 'Q10').reasons.some((x) => /EVIDENCE_STALE/.test(x)));
});

// ---------------------------------------------------------------- D5 (round 9: no runnable example producer; see test-env-equivalence.round9.test.mjs)
test('D5: the Q10 digest recipe in the doc (canonical sorted-key JSON, capturedAt included) equals rowDigest for a fixture side', () => {
  const c = (o) => (Array.isArray(o) ? o.map(c) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, c(o[k])])) : o);
  const side = fixtureSide('TEST');
  for (const k of ROW_IDS.slice(0, 9)) { assert.equal(rowDigest(side.rows[k]), side.rows.Q10.outputSha256[k]); assert.equal(rowDigest(c(side.rows[k])), side.rows.Q10.outputSha256[k]); }
});
