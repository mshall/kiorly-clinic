// S04 / C12 equivalence verdict tool: FIXTURE_TESTED, synthetic data only, no AWS, no credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, rowDigest, canonStr, canonicalHost, ROW_IDS, EQUIVALENT, NOT_EQUIVALENT, UNVERIFIED, FLAG_NAMES } from './test-env-equivalence.mjs';
const ALL_FLAGS = Object.fromEntries(FLAG_NAMES.map((k) => [k, true])); // Q7 requires the COMPLETE inventory flag set (review 184/185 D1)

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'test-env-equivalence.mjs');
const H = (c) => c.repeat(64);
const rows = (reviewer = 'indep-reviewer') => ({
  Q1: { host: 'h.example.test', sha: 'a'.repeat(40) },
  Q2: { imageDigest: `sha256:${H('b')}` },
  Q3: { handler: 'index.handler', codeSha256: `${'A'.repeat(43)}=`, runtime: 'nodejs22.x' },
  Q4: { seedVariables: { SEED_TARGET_ENV: 'test', SEED_ALLOWED_OPERATIONS: 'seed,reset', DEMO_SEED_ALLOWED: 'true', MODE: 'mock', KIORLY_ENV: 'test', ENV_TAG: 'test' }, appRunnerKeys: ['APP_A', 'APP_B'] },
  Q5: { heads: ['20261201_a', '20261215_b'], pendingMigrations: 0 },
  Q6: { trustShape: { statementCount: 1, effect: 'allow', action: 'sts:AssumeRole', principalType: 'aws', principalCount: 1, wildcardPrincipal: false, conditionCount: 1, sessionNameConstrained: true, mfaRequired: false }, dbRoleCount: 4, reviewerExists: false, applicantStatus: 'PENDING', pendingSynthetic: 1, pendingTotal: 1 },
  Q7: { flags: { ...ALL_FLAGS }, launchLockedUnchanged: true },
  Q8: { engine: 'postgres', engineVersion: '16.4', instanceClass: 'db.t4g.micro', natGateways: 0, cloudfrontOrigins: ['origin.example.test'] },
  Q9: { pilotHits: 0, mode: 'mock' },
  Q10: { reviewer, builders: ['builder-a'], coordinatorDecision: 'RECORDED', outputSha256: Object.fromEntries(ROW_IDS.slice(0, 9).map((k) => [k, H('c')])) },
});
const side = (environment, r = rows()) => {
  r.Q1.host = environment === 'TEST' ? 'test.example.test' : 'demo.example.test';
  for (const k of ROW_IDS) r[k].capturedAt = new Date().toISOString();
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
  Q3: (r) => { r.codeSha256 = `${'z'.repeat(43)}=`; },
  Q4: (r) => { r.seedVariables.MODE = 'live'; },
  Q5: (r) => { r.heads = ['20261201_a']; },
  Q6: (r) => { r.pendingTotal = 7; },
  Q7: (r) => { r.flags.ai_assistant = false; },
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
test('a secret-looking key is not in the schema: the row is UNVERIFIED, never EQUIVALENT', () => {
  const [t, d] = pair(); t.rows.Q3.password = 'x';
  const rep = evaluate(t, d);
  assert.equal(verdictOf(rep, 'Q3'), UNVERIFIED); assert.notEqual(rep.verdict, EQUIVALENT);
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
  failing('Q4', (r) => { r.seedVariables.DEMO_SEED_ALLOWED = 'false'; }); // a differing value
  failing('Q4', (r) => { delete r.seedVariables.DEMO_SEED_ALLOWED; }, UNVERIFIED); // a missing key: all six keys are required (round 8, D1)
  failing('Q4', (r) => { r.appRunnerKeys = ['APP_A', 'APP_C']; });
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
    assert.match(rep.rows[4].reasons.join(';'), new RegExp(`${s} pendingMigrations: NOT_ZERO`));
  }
});

// ---- review 134/135 fixes (red-first): strict canonical hosts, string-typed Q4 MODE, and five killing tests.
const PILOT_BYPASS = [
  '\uFF43linics.test.kiorly.com', // fullwidth c
  'clinics\uFF0Etest\uFF0Ekiorly\uFF0Ecom', // fullwidth dots
  'clinics%2Etest.kiorly.com', // percent-encoded dot
  'clinics.test.kiorly.com\u200B', // zero-width space
  'clinics\u3002test\u3002kiorly\u3002com', // ideographic dots
  'https://clinics%2Etest.kiorly.com/x',
  'Clinics.Test.Kiorly.Com.',
];
test('Q8 pilot host cannot be hidden by fullwidth, percent-encoded, ideographic-dot or zero-width hosts (never EQUIVALENT)', () => {
  for (const o of PILOT_BYPASS) {
    const [t, d] = pair(); t.rows.Q8.cloudfrontOrigins = [o]; d.rows.Q8.cloudfrontOrigins = [o]; bind(t.rows); bind(d.rows);
    const rep = evaluate(t, d);
    assert.notEqual(verdictOf(rep, 'Q8'), EQUIVALENT, o);
    assert.notEqual(rep.verdict, EQUIVALENT, o);
  }
});
test('Q8 unparseable origin (non-string, backslash, whitespace inside, bracketed IPv6, empty label) fails closed', () => {
  for (const o of [5, 'a\\b.example.test', 'a b.example.test', '[::1]', 'a..example.test', 'a_b.example.test', '%zz.example.test', 'a%252Eb.example.test']) {
    const [t, d] = pair(); t.rows.Q8.cloudfrontOrigins = ['origin.example.test', o]; d.rows.Q8.cloudfrontOrigins = ['origin.example.test', o];
    const rep = evaluate(t, d);
    assert.notEqual(rep.verdict, EQUIVALENT, String(o));
  }
});
test('Q1 self-comparison is not bypassed by fullwidth, percent-encoded, backslash, scheme-relative or decimal-IP hosts', () => {
  const pairs = [
    ['test.example.test', 'test\uFF0Eexample\uFF0Etest'],
    ['test.example.test', '\uFF54est.example.test'],
    ['test.example.test', 'test%2Eexample.test'],
    ['test.example.test', 'test.example.test\\x'],
    ['test.example.test', '//test.example.test'],
    ['127.0.0.1', '2130706433'],
    ['127.0.0.1', '0x7f000001'],
  ];
  for (const [a, b] of pairs) {
    const [t, d] = pair(); t.rows.Q1.host = a; d.rows.Q1.host = b; bind(t.rows); bind(d.rows);
    const rep = evaluate(t, d);
    assert.notEqual(verdictOf(rep, 'Q1'), EQUIVALENT, `${a} vs ${b}`);
    assert.notEqual(rep.verdict, EQUIVALENT, `${a} vs ${b}`);
  }
});
test('Q1 host that is not a plain LDH host after NFKC (non-ASCII, residual percent, double-encoded) is UNVERIFIED', () => {
  for (const h of ['t\u00E9st.example.test', 'test%252Eexample.test', 'test.example.test\u200B', 'a_b.example.test', 'a b.test']) {
    const [t, d] = pair(); d.rows.Q1.host = h; bind(d.rows);
    assert.equal(verdictOf(evaluate(t, d), 'Q1'), UNVERIFIED, h);
  }
});
test('Q4 MODE that is not a string fails closed (false, 0, null, object, empty) and never EQUIVALENT', () => {
  for (const m of [false, 0, null, {}, [], '']) {
    const [t, d] = pair(); t.rows.Q4.seedVariables.MODE = m; d.rows.Q4.seedVariables.MODE = m; bind(t.rows); bind(d.rows);
    const rep = evaluate(t, d);
    assert.notEqual(verdictOf(rep, 'Q4'), EQUIVALENT, JSON.stringify(m));
    assert.notEqual(rep.verdict, EQUIVALENT, JSON.stringify(m));
  }
});
test('Q4 MODE non-string on one side only is never EQUIVALENT', () => {
  for (const s of ['TEST', 'DEMO']) {
    const [t, d] = pair(); (s === 'TEST' ? t : d).rows.Q4.seedVariables.MODE = false; bind(t.rows); bind(d.rows);
    assert.notEqual(evaluate(t, d).verdict, EQUIVALENT);
  }
});
// killing tests for the five surviving mutants
test('Q10 hash of Q9 is checked (last of the nine hashes)', () => {
  for (const s of ['TEST', 'DEMO']) {
    const [t, d] = pair(); (s === 'TEST' ? t : d).rows.Q10.outputSha256.Q9 = H('f');
    const rep = evaluate(t, d);
    assert.equal(verdictOf(rep, 'Q10'), NOT_EQUIVALENT);
    assert.match(rep.rows[9].reasons.join(';'), /outputSha256\.Q9/);
  }
});
test('Q10 hash of every one of Q1..Q9 is checked individually', () => {
  for (const k of ROW_IDS.slice(0, 9)) {
    const [t, d] = pair(); t.rows.Q10.outputSha256[k] = H('f');
    const rep = evaluate(t, d);
    assert.equal(verdictOf(rep, 'Q10'), NOT_EQUIVALENT, k);
    assert.match(rep.rows[9].reasons.join(';'), new RegExp(`outputSha256\\.${k}: DIGEST_MISMATCH`), k);
  }
});
test('Q7 launchLockedUnchanged false on DEMO only (and on TEST only) is NOT_EQUIVALENT naming that side', () => {
  for (const s of ['TEST', 'DEMO']) {
    const [t, d] = pair(); (s === 'TEST' ? t : d).rows.Q7.launchLockedUnchanged = false; bind(t.rows); bind(d.rows);
    const rep = evaluate(t, d);
    assert.equal(verdictOf(rep, 'Q7'), NOT_EQUIVALENT, s);
    assert.match(rep.rows[6].reasons.join(';'), new RegExp(`${s} launchLockedUnchanged: NOT_TRUE`), s);
  }
});
test('rowDigest is the sha256 of the sorted-key canonical JSON and changes with any value', () => {
  assert.equal(rowDigest({ b: 2, a: { d: 1, c: 0 } }), createHash('sha256').update('{"a":{"c":0,"d":1},"b":2}').digest('hex'));
  assert.notEqual(rowDigest({ a: 1 }), rowDigest({ a: 2 }));
  assert.notEqual(rowDigest({ a: [1, 2] }), rowDigest({ a: [2, 1] }));
});

// ---- round 3 (reviews 142/143): strict input layer. Non-canonical values are refused (UNVERIFIED), never repaired into EQUIVALENT.
const notEq = (t, d, id, want) => { const rep = evaluate(t, d); if (want) assert.equal(verdictOf(rep, id), want); assert.notEqual(rep.verdict, EQUIVALENT); return rep; };
const both = (id, mut) => { const [t, d] = pair(); mut(t.rows[id]); mut(d.rows[id]); bind(t.rows); bind(d.rows); return [t, d]; };

test('Q1 the same exact host on both sides is a self-comparison (NOT_EQUIVALENT); padded/upper/scheme/port/userinfo/percent forms are UNVERIFIED', () => {
  const [t, d] = pair(); d.rows.Q1.host = t.rows.Q1.host; bind(d.rows);
  const rep = notEq(t, d, 'Q1', NOT_EQUIVALENT); assert.match(rep.rows[0].reasons.join(';'), /host: SELF_COMPARISON/);
  for (const h of [` ${t.rows.Q1.host.toUpperCase()} `, 'https://test.example.test', 'test.example.test:8443', 'test.example.test.', 'user:pw@test.example.test', 'test%2Eexample.test', '//test.example.test', 'test\uFF0Eexample\uFF0Etest', 't\u00E9st.example.test', 'a_b.example.test', '2130706433', '0x7f000001']) {
    const [t2, d2] = pair(); d2.rows.Q1.host = h; bind(d2.rows); notEq(t2, d2, 'Q1', UNVERIFIED);
  }
});
test('Q1 the pilot host as TEST or DEMO host is NOT_EQUIVALENT (naming that side)', () => {
  for (const s of ['TEST', 'DEMO']) for (const h of ['clinics.test.kiorly.com', 'x.clinics.test.kiorly.com']) {
    const [t, d] = pair(); (s === 'TEST' ? t : d).rows.Q1.host = h; bind(t.rows); bind(d.rows);
    const rep = notEq(t, d, 'Q1', NOT_EQUIVALENT); assert.match(rep.rows[0].reasons.join(';'), new RegExp(`${s} host: PILOT_HOST`));
  }
});
test('Q4 MODE is REQUIRED: absent on both sides (with Q9 mock) is UNVERIFIED, never EQUIVALENT (review 142 defect 1)', () => {
  const [t, d] = pair(); delete t.rows.Q4.seedVariables.MODE; delete d.rows.Q4.seedVariables.MODE; bind(t.rows); bind(d.rows);
  const rep = notEq(t, d, 'Q4', UNVERIFIED); assert.match(rep.rows[3].reasons.join(';'), /is missing 1 required key/);
  const [t2, d2] = pair(); delete d2.rows.Q4.seedVariables.MODE; bind(d2.rows); notEq(t2, d2, 'Q4', UNVERIFIED);
});
test('Q4 MODE must be exactly mock: " Mock ", "MOCK", " mock", "mock " are UNVERIFIED on both sides; "live" is NOT_EQUIVALENT (defect 2)', () => {
  for (const m of [' Mock ', 'MOCK', ' mock', 'mock ', 'Mock']) { const [t, d] = both('Q4', (r) => { r.seedVariables.MODE = m; }); notEq(t, d, 'Q4', UNVERIFIED); }
  const [t, d] = both('Q4', (r) => { r.seedVariables.MODE = 'live'; }); notEq(t, d, 'Q4', NOT_EQUIVALENT);
});
test('Q9 mode is exact: MOCK, " mock " and Mock are UNVERIFIED, live is NOT_EQUIVALENT', () => {
  for (const m of ['MOCK', ' mock ', 'Mock']) { const [t, d] = both('Q9', (r) => { r.mode = m; }); notEq(t, d, 'Q9', UNVERIFIED); }
  const [t, d] = both('Q9', (r) => { r.mode = 'live'; }); notEq(t, d, 'Q9', NOT_EQUIVALENT);
});
test('Q10 independence cannot be bypassed by Unicode, case or padding of reviewer or builder names (defect 3)', () => {
  for (const [rv, bl] of [['\uFF41lice', 'alice'], ['alice', '\uFF41lice'], ['ALICE', 'alice'], [' alice', 'alice'], ['alice', 'alice\u200b'], ['al%69ce', 'alice'], ['\u0430lice', 'alice']]) {
    const [t, d] = both('Q10', (r) => { r.reviewer = rv; r.builders = [bl]; }); notEq(t, d, 'Q10');
    assert.notEqual(verdictOf(evaluate(t, d), 'Q10'), EQUIVALENT, `${rv} vs ${bl}`);
  }
  const [t, d] = both('Q10', (r) => { r.reviewer = 'alice'; r.builders = ['alice']; }); notEq(t, d, 'Q10', NOT_EQUIVALENT);
  const [t2, d2] = both('Q10', (r) => { r.builders = []; }); notEq(t2, d2, 'Q10', UNVERIFIED);
});
test('Q8 pilot host: exact and subdomain are NOT_EQUIVALENT (each branch); case/scheme/dot/encoding variants are UNVERIFIED', () => {
  for (const o of ['clinics.test.kiorly.com', 'a.b.clinics.test.kiorly.com']) { const [t, d] = both('Q8', (r) => { r.cloudfrontOrigins = [o]; }); notEq(t, d, 'Q8', NOT_EQUIVALENT); }
  const [t3, d3] = both('Q8', (r) => { r.cloudfrontOrigins = ['xclinics.test.kiorly.com']; }); assert.equal(verdictOf(evaluate(t3, d3), 'Q8'), EQUIVALENT); // suffix match must respect the label boundary
  for (const o of ['CLINICS.TEST.KIORLY.COM', 'clinics.test.kiorly.com.', 'https://clinics.test.kiorly.com/x', 'clinics.test.kiorly.com:443', 'clinics%2Etest.kiorly.com', 'clinics\uFF0Etest.kiorly.com', 'clinics.test.kiorly.com\u200b']) {
    const [t, d] = both('Q8', (r) => { r.cloudfrontOrigins = [o]; }); notEq(t, d, 'Q8', UNVERIFIED);
  }
});
test('hosts and strings are never coerced: array, number, object, boolean host values are UNVERIFIED (mutant String(v))', () => {
  for (const h of [['h.example.test'], 5, { a: 1 }, true, null]) { const [t, d] = pair(); d.rows.Q1.host = h; bind(d.rows); notEq(t, d, 'Q1', UNVERIFIED); }
  for (const o of [['x.test'], 5, { a: 1 }]) { const [t, d] = both('Q8', (r) => { r.cloudfrontOrigins = [o]; }); notEq(t, d, 'Q8', UNVERIFIED); }
  assert.equal(canonicalHost(['a.test']), null); assert.equal(canonicalHost(5), null);
  assert.equal(canonStr(['a']), null); assert.equal(canonStr('a%2561'), null); assert.equal(canonStr('a%41'), 'aA'); assert.equal(canonStr(' x '), 'x');
});
test('unknown row keys are refused, including __proto__ built through JSON.parse (mutant: prototype key accepted)', () => {
  const [t, d] = pair();
  const evil = JSON.parse(JSON.stringify(t).replace('"rows":{', '"rows":{"__proto__":{"x":1},'));
  assert.equal(evaluate(evil, d).verdict, 'INVALID_INPUT');
  const nested = JSON.parse(JSON.stringify(t).replace('"flags":{', '"flags":{"__proto__":true,'));
  assert.equal(evaluate(nested, d).verdict, 'INVALID_INPUT');
  const ctor = JSON.parse(JSON.stringify(t).replace('"Q9":{', '"Q9":{"constructor":1,'));
  assert.equal(evaluate(ctor, d).verdict, 'INVALID_INPUT');
});
test('a row with an unknown key is UNVERIFIED (unknown keys are rejected, not ignored)', () => {
  const [t, d] = pair(); t.rows.Q2.extra = 'x'; bind(t.rows); notEq(t, d, 'Q2', UNVERIFIED);
});
test('unknown keys of any spelling are refused one at a time because they are not in the schema', () => {
  for (const k of ['token', 'Token', 'authToken', 'secret', 'secret1', 'pass', 'password', 'pwd', 'api_key', 'apiKey', 'privateKey', 'Authorization', 'bearer', '\u0430uth']) {
    const [t, d] = pair(); t.rows.Q3[k] = 'x';
    const rep = evaluate(t, d);
    assert.equal(verdictOf(rep, 'Q3'), UNVERIFIED, k); assert.notEqual(rep.verdict, EQUIVALENT, k);
  }
});
test('depth bomb is a controlled INVALID_INPUT, not a RangeError', () => {
  const [t, d] = pair(); let deep = 'x'; for (let i = 0; i < 20000; i++) deep = { a: deep }; t.rows.Q3.handler = deep;
  assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT');
});
test('huge values: 100000-char strings, 100000-item arrays and 1e308 numbers are refused, and the report stays bounded', () => {
  const [t, d] = pair(); t.rows.Q3.handler = 'a'.repeat(100000); bind(t.rows);
  const rep = notEq(t, d, 'Q3', UNVERIFIED); assert.ok(JSON.stringify(rep).length < 20000);
  const [t2, d2] = pair(); t2.rows.Q5.heads = Array.from({ length: 100000 }, () => 'a'); bind(t2.rows); notEq(t2, d2, 'Q5', UNVERIFIED);
  const [t3, d3] = pair(); t3.rows.Q5.pendingMigrations = 1e308; bind(t3.rows); notEq(t3, d3, 'Q5', UNVERIFIED);
});
test('both sides lacking the same row is UNVERIFIED for every row (mutant: both-missing case)', () => {
  for (const id of ROW_IDS) { const [t, d] = pair(); delete t.rows[id]; delete d.rows[id]; const rep = evaluate(t, d); assert.equal(verdictOf(rep, id), UNVERIFIED, id); assert.equal(rep.verdict, UNVERIFIED, id); }
});
test('CLI: a parsed-but-invalid file (schema, label, prototype key, extra top-level key) exits exactly 2, not 1 (mutant: exit 2 to 1)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'teq-'));
  try {
    const [t, d] = pair(); const w = (n, s) => { const p = join(dir, n); writeFileSync(p, s); return p; };
    const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });
    const good = w('d.json', JSON.stringify(d));
    for (const bad of [{ ...t, schemaVersion: 2 }, { ...t, environment: 'DEMO' }, { ...t, extra: 1 }, { ...t, rows: { ...t.rows, Q11: {} } }]) assert.equal(run('--test', w('b.json', JSON.stringify(bad)), '--demo', good).status, 2);
    assert.equal(run('--test', w('p.json', JSON.stringify(t).replace('"rows":{', '"rows":{"__proto__":{},')), '--demo', good).status, 2);
    assert.equal(run('--test', w('t.json', JSON.stringify(t)), '--demo', good).status, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('key order never changes equivalence: reordered nested maps compare equal and hash identically', () => {
  const [t, d] = pair();
  t.rows.Q7.flags = { ...ALL_FLAGS }; d.rows.Q7.flags = Object.fromEntries(Object.entries(ALL_FLAGS).reverse());
  t.rows.Q6.trustShape = { ...t.rows.Q6.trustShape }; d.rows.Q6.trustShape = Object.fromEntries(Object.entries(d.rows.Q6.trustShape).reverse());
  bind(t.rows); bind(d.rows);
  const rep = evaluate(t, d);
  assert.equal(verdictOf(rep, 'Q7'), EQUIVALENT); assert.equal(verdictOf(rep, 'Q6'), EQUIVALENT); assert.equal(verdictOf(rep, 'Q10'), EQUIVALENT);
  assert.equal(rowDigest({ b: { y: 1, x: 2 }, a: [{ n: 1, m: 2 }] }), rowDigest({ a: [{ m: 2, n: 1 }], b: { x: 2, y: 1 } }));
});
