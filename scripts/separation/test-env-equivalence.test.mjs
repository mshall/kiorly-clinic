// S04 / C12 equivalence verdict tool: FIXTURE_TESTED, synthetic data only, no AWS, no credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, rowDigest, ROW_IDS, EQUIVALENT, NOT_EQUIVALENT, UNVERIFIED } from './test-env-equivalence.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'test-env-equivalence.mjs');
const H = (c) => c.repeat(64);
const rows = (reviewer = 'indep-reviewer') => ({
  Q1: { host: 'h.example.test', sha: 'a'.repeat(40) },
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
const side = (environment, r = rows()) => {
  r.Q1.host = environment === 'TEST' ? 'test.example.test' : 'demo.example.test';
  bind(r);
  return { schemaVersion: 1, environment, rows: r };
};
// Q10 hashes are bound to the row evidence of the same side (sha256 of the canonical JSON of that row).
const bind = (r) => { for (const k of ROW_IDS.slice(0, 9)) r.Q10.outputSha256[k] = rowDigest(r[k]); return r; };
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

// ---- red-first additions (independent review): sub-rules that mutants showed were untested, and bypasses.
const failing = (id, mut, want = NOT_EQUIVALENT) => {
  const [t, d] = pair(); mut(d.rows[id], t.rows[id]);
  const rep = evaluate(t, d);
  assert.equal(verdictOf(rep, id), want);
  assert.notEqual(rep.verdict, EQUIVALENT);
};
test('Q1 same host on both sides is a self-comparison, never EQUIVALENT', () => {
  const [t, d] = pair(); d.rows.Q1.host = ` ${t.rows.Q1.host.toUpperCase()} `;
  assert.equal(verdictOf(evaluate(t, d), 'Q1'), NOT_EQUIVALENT);
});
test('Q1 SHA must be lowercase 40-hex (uppercase, short, padded all UNVERIFIED)', () => {
  for (const bad of ['A'.repeat(40), 'a'.repeat(39), 'a'.repeat(41), ` ${'a'.repeat(40)}`, 'a'.repeat(7)]) {
    const [t, d] = pair(); t.rows.Q1.sha = bad; d.rows.Q1.sha = bad;
    assert.equal(verdictOf(evaluate(t, d), 'Q1'), UNVERIFIED, bad);
  }
});
test('Q1 uppercase SHA on one side is not treated as equal', () => failing('Q1', (r) => { r.sha = 'A'.repeat(40); }, UNVERIFIED));
test('Q4 empty seedVariables on both sides is UNVERIFIED (no evidence)', () => {
  const [t, d] = pair(); t.rows.Q4.seedVariables = {}; d.rows.Q4.seedVariables = {};
  assert.equal(verdictOf(evaluate(t, d), 'Q4'), UNVERIFIED);
});
test('Q4 key-set difference and appRunnerKeys difference are NOT_EQUIVALENT', () => {
  failing('Q4', (r) => { delete r.seedVariables.DEMO_SEED_ALLOWED; });
  failing('Q4', (r) => { r.appRunnerKeys = ['A', 'C']; });
});
test('Q6 each rule: dbRoleCount 3 on both sides, empty trustShape', () => {
  const [t, d] = pair(); t.rows.Q6.dbRoleCount = 3; d.rows.Q6.dbRoleCount = 3;
  assert.equal(verdictOf(evaluate(t, d), 'Q6'), NOT_EQUIVALENT);
  const [t2, d2] = pair(); t2.rows.Q6.trustShape = {}; d2.rows.Q6.trustShape = {};
  assert.equal(verdictOf(evaluate(t2, d2), 'Q6'), UNVERIFIED);
});
test('Q7 launchLockedUnchanged false on both sides is NOT_EQUIVALENT', () => {
  const [t, d] = pair(); t.rows.Q7.launchLockedUnchanged = false; d.rows.Q7.launchLockedUnchanged = false;
  assert.equal(verdictOf(evaluate(t, d), 'Q7'), NOT_EQUIVALENT);
});
test('Q8 NAT gateway or pilot-host origin on both sides is NOT_EQUIVALENT', () => {
  const [t, d] = pair(); t.rows.Q8.natGateways = 1; d.rows.Q8.natGateways = 1;
  assert.equal(verdictOf(evaluate(t, d), 'Q8'), NOT_EQUIVALENT);
  const [t2, d2] = pair(); t2.rows.Q8.cloudfrontOrigins = ['clinics.test.kiorly.com']; d2.rows.Q8.cloudfrontOrigins = ['clinics.test.kiorly.com'];
  assert.equal(verdictOf(evaluate(t2, d2), 'Q8'), NOT_EQUIVALENT);
});
test('Q9 live mode or pilot hits on both sides is NOT_EQUIVALENT', () => {
  const [t, d] = pair(); t.rows.Q9.mode = 'live'; d.rows.Q9.mode = 'live';
  assert.equal(verdictOf(evaluate(t, d), 'Q9'), NOT_EQUIVALENT);
  const [t2, d2] = pair(); t2.rows.Q9.pilotHits = 2; d2.rows.Q9.pilotHits = 2;
  assert.equal(verdictOf(evaluate(t2, d2), 'Q9'), NOT_EQUIVALENT);
});
test('Q10 independence is case- and whitespace-insensitive; empty builders is UNVERIFIED', () => {
  const [t, d] = pair(); t.rows.Q10.builders = [' INDEP-Reviewer ']; d.rows.Q10.builders = [' INDEP-Reviewer '];
  assert.equal(verdictOf(evaluate(t, d), 'Q10'), NOT_EQUIVALENT);
  const [t2, d2] = pair(); t2.rows.Q10.builders = []; d2.rows.Q10.builders = [];
  assert.equal(verdictOf(evaluate(t2, d2), 'Q10'), UNVERIFIED);
});
test('Q10 needs a 64-hex output hash for each of Q1 to Q9 (9 not 8, bad hex rejected)', () => {
  for (const mut of [(o) => { delete o.Q9; }, (o) => { o.Q3 = 'abc'; }, (o) => { o.Q5 = H('C'); }]) {
    const [t, d] = pair(); mut(t.rows.Q10.outputSha256);
    assert.equal(verdictOf(evaluate(t, d), 'Q10'), UNVERIFIED);
  }
});
test('Q10 coordinatorDecision other than RECORDED is NOT_EQUIVALENT', () => {
  const [t, d] = pair(); t.rows.Q10.coordinatorDecision = 'PENDING'; d.rows.Q10.coordinatorDecision = 'PENDING';
  assert.equal(verdictOf(evaluate(t, d), 'Q10'), NOT_EQUIVALENT);
});
test('only 9 rows (Q10 absent on both sides) is UNVERIFIED overall, never EQUIVALENT', () => {
  const [t, d] = pair(); delete t.rows.Q10; delete d.rows.Q10;
  const rep = evaluate(t, d);
  assert.equal(rep.verdict, UNVERIFIED); assert.equal(rep.rows.length, 10);
});
test('extra row key beyond Q10 is INVALID_INPUT', () => {
  const [t, d] = pair(); t.rows.Q11 = {};
  assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT');
});
test('one UNVERIFIED row blocks EQUIVALENT even when 9 rows are EQUIVALENT', () => {
  const [t, d] = pair(); delete d.rows.Q9;
  const rep = evaluate(t, d);
  assert.equal(rep.rows.filter((r) => r.verdict === EQUIVALENT).length, 9);
  assert.equal(rep.verdict, UNVERIFIED);
});
test('CLI first line is the UNVERIFIED verdict and exit 1 when a row is missing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'teq-'));
  try {
    const [t, d] = pair(); delete d.rows.Q2;
    const w = (n, o) => { const p = join(dir, n); writeFileSync(p, JSON.stringify(o)); return p; };
    const r = spawnSync(process.execPath, [SCRIPT, '--test', w('t.json', t), '--demo', w('d.json', d)], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stdout.split('\n')[0], /: UNVERIFIED$/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---- review 130/131 fixes (red-first)
test('Q8 pilot host check is case-insensitive', () => {
  for (const o of ['CLINICS.TEST.KIORLY.COM', 'Clinics.Test.Kiorly.Com.', 'https://Clinics.test.kiorly.com/x']) {
    const [t, d] = pair(); d.rows.Q8.cloudfrontOrigins = [o]; t.rows.Q8.cloudfrontOrigins = [o];
    assert.equal(verdictOf(evaluate(t, d), 'Q8'), NOT_EQUIVALENT, o);
  }
});
test('Q1 self-comparison is detected despite scheme, port, case, trailing dot or path', () => {
  for (const h of ['https://TEST.example.test', 'test.example.test:8443', 'test.example.test.', 'Test.Example.Test/build-id.json', 'http://test.example.test.:80/x']) {
    const [t, d] = pair(); d.rows.Q1.host = h; bind(d.rows);
    const rep = evaluate(t, d);
    assert.equal(verdictOf(rep, 'Q1'), NOT_EQUIVALENT, h);
    assert.match(rep.rows[0].reasons.join(';'), /self-comparison/);
  }
});
test('Q1 genuinely different hosts with scheme and port still EQUIVALENT', () => {
  const [t, d] = pair(); t.rows.Q1.host = 'https://test.example.test:443/'; d.rows.Q1.host = 'demo.example.test'; bind(t.rows); bind(d.rows);
  assert.equal(verdictOf(evaluate(t, d), 'Q1'), EQUIVALENT);
});
test('Q4 MODE must agree with Q9 mode on the same side', () => {
  for (const s of ['TEST', 'DEMO']) {
    const [t, d] = pair(); const x = s === 'TEST' ? t : d;
    x.rows.Q4.seedVariables.MODE = 'live'; bind(x.rows);
    const other = s === 'TEST' ? d : t; other.rows.Q4.seedVariables.MODE = 'live'; bind(other.rows);
    const rep = evaluate(t, d);
    assert.equal(verdictOf(rep, 'Q4'), NOT_EQUIVALENT);
    assert.equal(verdictOf(rep, 'Q9'), NOT_EQUIVALENT);
    assert.notEqual(rep.verdict, EQUIVALENT);
  }
});
test('Q4 MODE equal to Q9 mode is EQUIVALENT (case and space insensitive)', () => {
  const [t, d] = pair(); t.rows.Q4.seedVariables.MODE = ' MOCK '; d.rows.Q4.seedVariables.MODE = ' MOCK '; bind(t.rows); bind(d.rows);
  assert.equal(verdictOf(evaluate(t, d), 'Q4'), EQUIVALENT);
});
test('Q10 hashes must match the row evidence of that side', () => {
  for (const s of ['TEST', 'DEMO']) {
    const [t, d] = pair(); (s === 'TEST' ? t : d).rows.Q10.outputSha256.Q3 = H('f');
    const rep = evaluate(t, d);
    assert.equal(verdictOf(rep, 'Q10'), NOT_EQUIVALENT);
    assert.match(rep.rows[9].reasons.join(';'), /Q3/);
    assert.notEqual(rep.verdict, EQUIVALENT);
  }
});
test('Q10 stale hash after a row changed is caught', () => {
  const [t, d] = pair(); t.rows.Q3.runtime = 'nodejs20.x'; d.rows.Q3.runtime = 'nodejs20.x';
  assert.equal(verdictOf(evaluate(t, d), 'Q10'), NOT_EQUIVALENT);
});
// mutants
test('Q2 digest format: loosened regex is rejected', () => {
  for (const v of [`sha256:${H('b')}0`, `sha256:${'b'.repeat(63)}`, `SHA256:${H('b')}`, `sha256:${H('B')}`, H('b'), `x sha256:${H('b')}`, `sha256:${H('b')}\n`, `sha256:${H('g')}`]) {
    const [t, d] = pair(); t.rows.Q2.imageDigest = v; d.rows.Q2.imageDigest = v; bind(t.rows); bind(d.rows);
    assert.equal(verdictOf(evaluate(t, d), 'Q2'), UNVERIFIED, JSON.stringify(v));
  }
});
test('DEMO/DEMO and TEST/TEST labels are INVALID_INPUT, never EQUIVALENT', () => {
  const [, d] = pair(); const d2 = side('DEMO');
  assert.equal(evaluate(d2, d).verdict, 'INVALID_INPUT');
  const t1 = side('TEST'), t2 = side('TEST');
  assert.equal(evaluate(t1, t2).verdict, 'INVALID_INPUT');
  assert.equal(evaluate(d, side('TEST')).verdict, 'INVALID_INPUT');
});
test('Q5 pending migrations on DEMO only (or TEST only) is NOT_EQUIVALENT', () => {
  for (const s of ['TEST', 'DEMO']) {
    const [t, d] = pair(); const x = s === 'TEST' ? t : d; x.rows.Q5.pendingMigrations = 2; bind(x.rows);
    const rep = evaluate(t, d);
    assert.equal(verdictOf(rep, 'Q5'), NOT_EQUIVALENT);
    assert.match(rep.rows[4].reasons.join(';'), new RegExp(`${s} has 2 pending`));
  }
});
