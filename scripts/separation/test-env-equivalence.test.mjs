// S04 / C12 equivalence verdict tool: FIXTURE_TESTED, synthetic data only, no AWS, no credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, ROW_IDS, EQUIVALENT, NOT_EQUIVALENT, UNVERIFIED } from './test-env-equivalence.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'test-env-equivalence.mjs');
const H = (c) => c.repeat(64);
const rows = (reviewer = 'indep-reviewer') => ({
  Q1: { host: 'x.example.test', sha: 'a'.repeat(40) },
  Q2: { imageDigest: `sha256:${H('b')}` },
  Q3: { handler: 'index.handler', codeSha256: 'abc=', runtime: 'nodejs22.x' },
  Q4: { seedVariables: { MODE: 'mock', DEMO_SEED_ALLOWED: 'true' }, appRunnerKeys: ['A', 'B'] },
  Q5: { heads: ['20261201_a', '20261215_b'], pendingMigrations: 0 },
  Q6: { trustShape: 'sso', dbRoleCount: 4, reviewerExists: false, applicantStatus: 'PENDING', pendingSynthetic: 1, pendingTotal: 1 },
  Q7: { flags: { 'clinic.x': true }, launchLockedUnchanged: true },
  Q8: { engine: 'postgres', engineVersion: '16.4', instanceClass: 'db.t4g.micro', natGateways: 0, cloudfrontOrigins: ['origin.example.test'] },
  Q9: { pilotHits: 0, mode: 'mock' },
  Q10: { reviewer, builders: ['builder-a'], coordinatorDecision: 'RECORDED', outputSha256: Object.fromEntries(ROW_IDS.slice(0, 9).map((k) => [k, H('c')])) },
});
const side = (environment, r = rows()) => ({ schemaVersion: 1, environment, rows: r });
const pair = () => [side('TEST'), side('DEMO')];
const verdictOf = (rep, id) => rep.rows.find((r) => r.id === id).verdict;

test('positive: all 10 rows equal gives EQUIVALENT', () => {
  const rep = evaluate(...pair());
  assert.equal(rep.verdict, EQUIVALENT);
  assert.equal(rep.rows.length, 10);
  assert.ok(rep.rows.every((r) => r.verdict === EQUIVALENT));
});

for (const id of ROW_IDS) {
  test(`${id} missing on TEST side: UNVERIFIED, overall never EQUIVALENT`, () => {
    const [t, d] = pair(); delete t.rows[id];
    const rep = evaluate(t, d);
    assert.equal(verdictOf(rep, id), UNVERIFIED);
    assert.equal(rep.verdict, UNVERIFIED);
  });
  test(`${id} missing on DEMO side: UNVERIFIED`, () => {
    const [t, d] = pair(); delete d.rows[id];
    assert.equal(verdictOf(evaluate(t, d), id), UNVERIFIED);
  });
  test(`${id} malformed row: UNVERIFIED`, () => {
    const [t, d] = pair(); t.rows[id] = { junk: 1 };
    const rep = evaluate(t, d);
    assert.equal(verdictOf(rep, id), UNVERIFIED);
    assert.notEqual(rep.verdict, EQUIVALENT);
  });
}

// One mismatch per row: mutate the DEMO side.
const MISMATCH = {
  Q1: (r) => { r.sha = 'd'.repeat(40); },
  Q2: (r) => { r.imageDigest = `sha256:${H('e')}`; },
  Q3: (r) => { r.codeSha256 = 'zzz='; },
  Q4: (r) => { r.seedVariables.MODE = 'live'; },
  Q5: (r) => { r.heads = ['20261201_a']; },
  Q6: (r) => { r.pendingTotal = 7; },
  Q7: (r) => { r.flags['clinic.x'] = false; },
  Q8: (r) => { r.engineVersion = '15.2'; },
  Q9: (r) => { r.pilotHits = 1; },
  Q10: (r) => { r.reviewer = 'someone-else'; },
};
for (const id of ROW_IDS) {
  test(`${id} mismatch: NOT_EQUIVALENT with reasons`, () => {
    const [t, d] = pair(); MISMATCH[id](d.rows[id]);
    const rep = evaluate(t, d);
    assert.equal(verdictOf(rep, id), NOT_EQUIVALENT);
    assert.ok(rep.rows.find((r) => r.id === id).reasons.length > 0);
    assert.equal(rep.verdict, NOT_EQUIVALENT);
  });
}

test('both sides pending migration is NOT_EQUIVALENT even when heads match', () => {
  const [t, d] = pair(); t.rows.Q5.pendingMigrations = 2; d.rows.Q5.pendingMigrations = 2;
  assert.equal(verdictOf(evaluate(t, d), 'Q5'), NOT_EQUIVALENT);
});
test('Q10 reviewer who built a side is not independent', () => {
  const [t, d] = pair(); t.rows.Q10.builders = ['indep-reviewer']; d.rows.Q10.builders = ['indep-reviewer'];
  assert.equal(verdictOf(evaluate(t, d), 'Q10'), NOT_EQUIVALENT);
});
test('Q4 value outside the allow-list is refused as UNVERIFIED', () => {
  const [t, d] = pair(); t.rows.Q4.seedVariables.SOMETHING_ELSE = 'x';
  assert.equal(verdictOf(evaluate(t, d), 'Q4'), UNVERIFIED);
});
test('a NOT_EQUIVALENT row outranks UNVERIFIED rows overall', () => {
  const [t, d] = pair(); delete t.rows.Q1; d.rows.Q2.imageDigest = `sha256:${H('e')}`;
  assert.equal(evaluate(t, d).verdict, NOT_EQUIVALENT);
});

test('malformed input: INVALID_INPUT', () => {
  for (const bad of [null, [], 'x', { schemaVersion: 2, environment: 'TEST', rows: {} }, { schemaVersion: 1, environment: 'PROD', rows: {} },
    { schemaVersion: 1, environment: 'TEST', rows: [] }, { schemaVersion: 1, environment: 'TEST', rows: { Q11: {} } }]) {
    assert.equal(evaluate(bad, side('DEMO')).verdict, 'INVALID_INPUT');
  }
});
test('swapped or duplicate environment labels are INVALID_INPUT', () => {
  assert.equal(evaluate(side('DEMO'), side('TEST')).verdict, 'INVALID_INPUT');
  assert.equal(evaluate(side('TEST'), side('TEST')).verdict, 'INVALID_INPUT');
});
test('secret-looking key anywhere is INVALID_INPUT', () => {
  const [t, d] = pair(); t.rows.Q3.password = 'x';
  assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT');
});

test('CLI: exit codes 0, 1, 2 and no write', () => {
  const dir = mkdtempSync(join(tmpdir(), 'teq-'));
  try {
    const [t, d] = pair();
    const w = (n, o) => { const p = join(dir, n); writeFileSync(p, typeof o === 'string' ? o : JSON.stringify(o)); return p; };
    const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });
    assert.equal(run('--test', w('t.json', t), '--demo', w('d.json', d)).status, 0);
    delete t.rows.Q7;
    const r1 = run('--test', w('t2.json', t), '--demo', w('d.json', d), '--json');
    assert.equal(r1.status, 1);
    assert.equal(JSON.parse(r1.stdout).verdict, UNVERIFIED);
    assert.equal(run('--test', w('bad.json', '{not json'), '--demo', w('d.json', d)).status, 2);
    assert.equal(run('--test', join(dir, 'nope.json'), '--demo', w('d.json', d)).status, 2);
    assert.equal(run().status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
