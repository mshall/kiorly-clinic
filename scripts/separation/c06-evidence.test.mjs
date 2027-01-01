// Unit tests for c06-evidence.mjs (AH-C2 criterion 6 emitter). FIXTURE_TESTED only: every name, checksum, SHA, host and count is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateRecord, checkAgainstRow, registerRecord } from './ah-c2-evidence-record.mjs';
import { buildEvidence, rowContext, main, sha256Hex, MAX_FILE_BYTES, DATABASES } from './c06-evidence.mjs';

const MANIFEST = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
const ctx = rowContext(MANIFEST);
const NOW = new Date('2026-12-28T12:00:00Z');
const FILES = new Map();
const put = (name, text) => { FILES.set(name, Buffer.from(text)); return { file: name, sha256: sha256Hex(Buffer.from(text)) }; };
const readFile = (p) => { if (!FILES.has(p)) throw new Error('ENOENT'); return FILES.get(p); };
const SUM = (n) => n.repeat(64).slice(0, 64);
const NAMES = ['20260101_a', '20260102_b'];
const mkDb = () => ({
  rows: NAMES.map((n, i) => `${n}|${SUM(String(i + 1))}|2026-12-28T09:00:00Z|`),
  expected: NAMES.map((n, i) => `${n}|${SUM(String(i + 1))}`),
  expectRows: 2, notValid: 0,
});
const rawDoc = () => ({ environment: 'TEST', runId: 'run-c6-1', targetHost: 'test-db.example.net', executedAtUtc: '2026-12-28T10:30:00Z', databases: Object.fromEntries(DATABASES.map((d) => [d, mkDb()])) });
const heads = () => Object.fromEntries(ctx.repos.map((r) => [r, MANIFEST.candidate.repos[r].sha]));
const meta = () => ({ shaSet: heads(), verifiers: [{ agent: 'deepseek', session: 'd-c06' }, { agent: 'claude-independent-reviewer', session: 'c-c06' }], claimed: { dirs_per_database: 1, unfinished_rows: 0, checksum_mismatches: 0, not_valid_constraints: 0 } });
const build = (mutRaw, mutIn, o = {}) => {
  const doc = rawDoc(); if (mutRaw) mutRaw(doc);
  const input = { raw: put('raw.json', o.rawText ?? JSON.stringify(doc)), meta: meta() };
  if (mutIn) mutIn(input);
  return buildEvidence(input, { now: o.now ?? NOW, ctx, heads: o.heads === undefined ? heads() : o.heads, readFile });
};
const codes = (r) => r.refusals.map((x) => x.code);

test('positive: metrics recomputed from raw rows; record passes the evidence-record tool', () => {
  const r = build();
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.evidence.measured, { dirs_per_database: 1, unfinished_rows: 0, checksum_mismatches: 0, not_valid_constraints: 0 });
  assert.equal(r.evidence.criterion, 6); assert.equal(r.evidence.environment, 'TEST'); assert.equal(r.evidence.kind, 'MEASURED');
  assert.deepEqual(validateRecord(r.evidence), []);
  assert.deepEqual(checkAgainstRow(r.evidence, MANIFEST, NOW).errs, []);
  const reg = registerRecord({ manifest: MANIFEST, recordBytes: Buffer.from(JSON.stringify(r.evidence)), recordFile: 'evidence/c06-ledger-x.json', now: NOW });
  assert.equal(reg.ok, true, JSON.stringify(reg.errors));
  assert.match(r.evidence.notes, /operator-attested/);
  assert.doesNotMatch(JSON.stringify(r.evidence), /\bMET\b/);
});

const REDS = [
  ['environment not TEST', (d) => { d.environment = 'LIVE'; }, ['ENV_NOT_TEST']],
  ['environment lower case', (d) => { d.environment = 'test'; }, ['ENV_NOT_TEST']],
  ['runId missing', (d) => { delete d.runId; }, ['RUN_ID_MISSING']],
  ['localhost host', (d) => { d.targetHost = 'localhost'; }, ['HOST_NOT_TEST']],
  ['loopback ip', (d) => { d.targetHost = '127.0.0.1'; }, ['HOST_NOT_TEST']],
  ['private ip', (d) => { d.targetHost = '10.0.0.5'; }, ['HOST_NOT_TEST']],
  ['.internal name', (d) => { d.targetHost = 'db.corp.internal'; }, ['HOST_NOT_TEST']],
  ['.test name', (d) => { d.targetHost = 'db.example.test'; }, ['HOST_NOT_TEST']],
  ['userinfo in host', (d) => { d.targetHost = 'u@test-db.example.net'; }, ['HOST_NOT_TEST']],
  ['host missing', (d) => { delete d.targetHost; }, ['HOST_NOT_TEST']],
  ['time not ISO', (d) => { d.executedAtUtc = '2026-12-28 10:30'; }, ['TIME_INVALID']],
  ['stale over 72 h', (d) => { d.executedAtUtc = '2026-12-25T11:59:00Z'; }, ['RUN_STALE']],
  ['future time', (d) => { d.executedAtUtc = '2026-12-28T12:00:01Z'; }, ['RUN_FUTURE']],
  ['missing database', (d) => { delete d.databases.platform; }, ['DATABASE_MISSING']],
  ['unknown database', (d) => { d.databases.extra = mkDb(); }, ['DATABASE_UNKNOWN']],
  ['databases absent', (d) => { delete d.databases; }, ['DATABASES_MISSING']],
  ['unknown raw field', (d) => { d.note = 'x'; }, ['UNKNOWN_FIELD']],
  ['unknown database field', (d) => { d.databases.platform.extra = 1; }, ['UNKNOWN_FIELD']],
  ['tree refused', (d) => { d.databases.platform.tree = './t'; delete d.databases.platform.expected; }, ['TREE_REFUSED']],
  ['typed metrics in raw', (d) => { d.measured = { unfinished_rows: 0 }; }, ['TYPED_MEASURED']],
  ['connection string', (d) => { d.runId = 'postgres://h/db'; }, ['CONNECTION_STRING']],
  ['empty ledger', (d) => { d.databases.platform.rows = []; d.databases.platform.expectRows = 0; d.databases.platform.expected = []; }, ['LEDGER_GATE_FAIL']],
  ['unfinished row', (d) => { d.databases.platform.rows[0] = `${NAMES[0]}|${SUM('1')}||`; }, ['LEDGER_GATE_FAIL']],
  ['rolled back row', (d) => { d.databases.platform.rows[0] = `${NAMES[0]}|${SUM('1')}|2026-12-28T09:00:00Z|2026-12-28T09:05:00Z`; }, ['LEDGER_GATE_FAIL']],
  ['checksum mismatch', (d) => { d.databases.kiorly_provider.rows[1] = `${NAMES[1]}|${SUM('9')}|2026-12-28T09:00:00Z|`; }, ['LEDGER_GATE_FAIL']],
  ['row not in tree', (d) => { d.databases.kiorly_provider.rows.push(`zz|${SUM('3')}|2026-12-28T09:00:00Z|`); d.databases.kiorly_provider.expectRows = 3; }, ['LEDGER_GATE_FAIL']],
  ['missing ledger row', (d) => { d.databases.kiorly_provider.rows.pop(); }, ['LEDGER_GATE_FAIL']],
  ['duplicate row', (d) => { d.databases.kiorly_provider.rows.push(d.databases.kiorly_provider.rows[0]); }, ['LEDGER_GATE_FAIL']],
  ['not_valid constraints 1', (d) => { d.databases.kiorly_marketplace.notValid = 1; }, ['LEDGER_GATE_FAIL']],
  ['expectRows missing', (d) => { delete d.databases.platform.expectRows; }, ['LEDGER_INPUT']],
  ['notValid missing (unknown is not zero)', (d) => { delete d.databases.platform.notValid; }, ['LEDGER_INPUT']],
  ['malformed row', (d) => { d.databases.platform.rows[0] = 'only|three|fields'; }, ['LEDGER_INPUT']],
];
for (const [name, mut, want] of REDS) {
  test(`red: ${name}`, () => {
    const r = build(mut);
    assert.equal(r.ok, false, 'must refuse');
    for (const c of want) assert.ok(codes(r).includes(c), `expected ${c}, got ${codes(r)}`);
  });
}

test('red: raw not JSON / not an object / hash mismatch / missing file / oversize', () => {
  assert.ok(codes(build(null, null, { rawText: 'nope' })).includes('RAW_MALFORMED'));
  assert.ok(codes(build(null, null, { rawText: '[]' })).includes('RAW_MALFORMED'));
  assert.ok(codes(build(null, (i) => { i.raw.sha256 = SUM('a'); })).includes('RAW_HASH_MISMATCH'));
  assert.ok(codes(build(null, (i) => { i.raw.file = 'nope.json'; })).includes('RAW_MISSING'));
  assert.ok(codes(build(null, (i) => { i.raw.sha256 = 'zz'; })).includes('RAW_MISSING'));
  FILES.set('big.json', Buffer.alloc(MAX_FILE_BYTES + 1));
  assert.ok(codes(build(null, (i) => { i.raw = { file: 'big.json', sha256: sha256Hex(FILES.get('big.json')) }; })).includes('RAW_TOO_LARGE'));
});

test('red: typed metrics, unknown input fields and claims', () => {
  assert.ok(codes(build(null, (i) => { i.unfinished_rows = 0; })).includes('TYPED_MEASURED'));
  assert.ok(codes(build(null, (i) => { i.measured = {}; })).includes('TYPED_MEASURED'));
  assert.ok(codes(build(null, (i) => { i.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.meta.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { delete i.meta.claimed; })).includes('CLAIM_MISSING'));
  assert.ok(codes(build(null, (i) => { i.meta.claimed.checksum_mismatches = 1; })).includes('CLAIM_MISMATCH'));
  assert.ok(codes(build(null, (i) => { delete i.meta; })).includes('META_MISSING'));
});

test('red: shaSet, heads and verifiers', () => {
  assert.ok(codes(build(null, (i) => { i.meta.shaSet.clinic = 'ab12'.repeat(10); })).includes('SHASET_MISMATCH'));
  assert.ok(codes(build(null, (i) => { i.meta.shaSet.clinic = '0'.repeat(40); })).includes('SHASET_INVALID'));
  assert.ok(codes(build(null, (i) => { delete i.meta.shaSet.marketplace; })).includes('SHASET_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.shaSet.extra = 'ab12'.repeat(10); })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, null, { heads: null })).includes('HEADS_MISSING'));
  assert.ok(codes(build(null, null, { heads: { ...heads(), clinic: 'x' } })).includes('HEADS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers = [i.meta.verifiers[0]]; })).includes('VERIFIERS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers[1].session = 'd-c06'; })).includes('VERIFIERS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers = [{ agent: 'claude-a', session: 's1' }, { agent: 'claude-b', session: 's2' }]; })).includes('VERIFIERS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers[0].agent = 'nobody'; })).includes('VERIFIERS_INVALID'));
});

test('cli: writes a record that passes ah-c2-evidence-record.mjs check; refuses overwrite and non-TEST; prints no MET', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c06-'));
  try {
    const doc = rawDoc();
    writeFileSync(join(dir, 'raw.json'), JSON.stringify(doc));
    const rawSha = sha256Hex(readFileSync(join(dir, 'raw.json')));
    writeFileSync(join(dir, 'in.json'), JSON.stringify({ raw: { file: 'raw.json', sha256: rawSha }, meta: meta() }));
    writeFileSync(join(dir, 'heads.json'), JSON.stringify(heads()));
    const out = join(dir, 'c06.json');
    const env = { ...process.env, KIORLY_C06_EVIDENCE_TEST: '1' };
    const here = fileURLToPath(new URL('.', import.meta.url));
    const run = (extra = []) => spawnSync(process.execPath, [join(here, 'c06-evidence.mjs'), '--results', join(dir, 'in.json'), '--heads', join(dir, 'heads.json'), '--out', out, '--now', NOW.toISOString(), ...extra], { env, encoding: 'utf8' });
    const a = run();
    assert.equal(a.status, 0, a.stderr);
    assert.doesNotMatch(a.stdout + a.stderr, /\bMET\b/);
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(MANIFEST));
    const chk = spawnSync(process.execPath, [join(here, 'ah-c2-evidence-record.mjs'), 'check', out, '--manifest', join(dir, 'manifest.json'), '--now', NOW.toISOString()], { encoding: 'utf8' });
    assert.equal(chk.status, 0, chk.stderr + chk.stdout);
    assert.doesNotMatch(chk.stdout, /\bMET\b/);
    assert.equal(run().status, 1); // never overwrite
    rmSync(out);
    doc.environment = 'LIVE';
    writeFileSync(join(dir, 'raw.json'), JSON.stringify(doc));
    writeFileSync(join(dir, 'in.json'), JSON.stringify({ raw: { file: 'raw.json', sha256: sha256Hex(readFileSync(join(dir, 'raw.json'))) }, meta: meta() }));
    const b = run();
    assert.equal(b.status, 1); assert.match(b.stderr, /ENV_NOT_TEST/); assert.equal(existsSync(out), false);
    assert.equal(spawnSync(process.execPath, [join(here, 'c06-evidence.mjs')], { encoding: 'utf8' }).status, 2);
    const out2 = []; assert.equal(main([], { out: (s) => out2.push(s), err: (s) => out2.push(s) }), 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Added after the independent mutation run (each guard below survived removal before these tests).
test('red: targetHost guards (dotless, public IP, numeric forms, bracketed and bare IPv6, multi-colon)', () => {
  for (const h of ['dbhost', '8.8.8.8', '8.8.8.8:5432', '0x7f.1', '2130706433', '[2001:db8::1]', '[2001:db8::1]:5432', '2001:db8::1', 'a.b:1:2']) {
    const r = build((d) => { d.targetHost = h; });
    assert.equal(r.ok, false, `${h} must be refused`);
    assert.ok(codes(r).includes('HOST_NOT_TEST'), `${h}: ${codes(r)}`);
  }
  assert.equal(build((d) => { d.targetHost = 'test-db.example.net:5432'; }).ok, true);
});

test('red: unknown nested fields are refused with their path (claimed, raw ref, verifier)', () => {
  const msgs = (r) => r.refusals.map((x) => x.message).join('|');
  let r = build(null, (i) => { i.meta.claimed.extra = 1; });
  assert.equal(r.ok, false); assert.match(msgs(r), /input\.meta\.claimed\.extra/);
  r = build(null, (i) => { i.raw.extra = 1; });
  assert.equal(r.ok, false); assert.match(msgs(r), /input\.raw\.extra/);
  r = build(null, (i) => { i.meta.verifiers[0].extra = 1; });
  assert.equal(r.ok, false); assert.match(msgs(r), /input\.meta\.verifiers\[0\]\.extra/);
  r = build(null, (i) => { i.kind = 'local_fixture_aggregate'; });
  assert.equal(r.ok, false); assert.match(msgs(r), /input\.kind/);
  r = build((d) => { d.kind = 'local_fixture_aggregate'; });
  assert.equal(r.ok, false); assert.match(msgs(r), /raw\.kind/);
});

test('cli: --now is honoured ONLY under KIORLY_C06_EVIDENCE_TEST=1; a real run uses the wall clock', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c06n-'));
  try {
    writeFileSync(join(dir, 'raw.json'), JSON.stringify(rawDoc()));
    const rawSha = sha256Hex(readFileSync(join(dir, 'raw.json')));
    writeFileSync(join(dir, 'in.json'), JSON.stringify({ raw: { file: 'raw.json', sha256: rawSha }, meta: meta() }));
    writeFileSync(join(dir, 'heads.json'), JSON.stringify(heads()));
    const here = fileURLToPath(new URL('.', import.meta.url));
    const run = (env, out) => spawnSync(process.execPath, [join(here, 'c06-evidence.mjs'), '--results', join(dir, 'in.json'), '--heads', join(dir, 'heads.json'), '--out', out, '--now', NOW.toISOString()], { env, encoding: 'utf8' });
    const base = { ...process.env }; delete base.KIORLY_C06_EVIDENCE_TEST;
    const outA = join(dir, 'a.json');
    const a = run(base, outA); // raw run time 2026-12-28, wall clock is later than 72 h after it
    assert.equal(a.status, 1, a.stdout + a.stderr);
    assert.match(a.stderr, /--now ignored outside tests/); assert.match(a.stderr, /RUN_STALE/);
    assert.equal(existsSync(outA), false);
    const outB = join(dir, 'b.json');
    const b = run({ ...base, KIORLY_C06_EVIDENCE_TEST: '0' }, outB); // only the exact value 1 enables it
    assert.equal(b.status, 1); assert.match(b.stderr, /RUN_STALE/); assert.equal(existsSync(outB), false);
    const outC = join(dir, 'c.json');
    assert.equal(run({ ...base, KIORLY_C06_EVIDENCE_TEST: '1' }, outC).status, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('cli: existing output file is refused with the overwrite message before any evaluation', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c06o-'));
  try {
    writeFileSync(join(dir, 'in.json'), '{}'); writeFileSync(join(dir, 'heads.json'), '{}'); writeFileSync(join(dir, 'out.json'), 'keep');
    const err = []; const code = main(['--results', join(dir, 'in.json'), '--heads', join(dir, 'heads.json'), '--out', join(dir, 'out.json')], { out: () => {}, err: (s) => err.push(s) });
    assert.equal(code, 1); assert.match(err.join(''), /already exists/);
    assert.equal(readFileSync(join(dir, 'out.json'), 'utf8'), 'keep');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

const mf = (mut) => { const m = JSON.parse(JSON.stringify(MANIFEST)); mut(m.rows.find((r) => r.id === 6), m); return m; };
test('P1 rowContext fails closed on a drifted manifest row 6', () => {
  const cases = {
    noRepos: (r) => { r.applicableRepos = []; }, noHours: (r, m) => { m.policy.maxEvidenceAgeHours = 0; }, nanHours: (r, m) => { delete m.policy.maxEvidenceAgeHours; },
    noTestEnv: (r) => { r.allowedEnvironments = ['LIVE']; }, noMeasured: (r) => { r.requiredEvidenceKinds = ['FIXTURE']; },
    threeChecks: (r) => { r.threshold.checks.pop(); }, fiveChecks: (r) => { r.threshold.checks.push({ metric: 'x', op: '==', value: 0 }); },
    badOp: (r) => { r.threshold.checks[0].op = '<='; }, badValue: (r) => { r.threshold.checks[1].value = 1; },
    noVerReq: (r) => { delete r.verifierRequirement; }, noMinForeign: (r) => { r.verifierRequirement.minForeignFamily = 'x'; },
  };
  for (const [n, f] of Object.entries(cases)) assert.throws(() => rowContext(mf(f)), undefined, n);
});
test('P2 BAD_INPUT for null and string', () => {
  for (const v of [null, 'x']) assert.ok(codes(buildEvidence(v, { now: NOW, ctx, heads: heads(), readFile })).includes('BAD_INPUT'));
});
test('P3 non-object database', () => {
  for (const bad of [5, null]) assert.ok(codes(build((d) => { d.databases.platform = bad; })).includes('DATABASE_MALFORMED'));
});
test('P4 dotted IPv6 hosts', () => {
  for (const h of ['[::ffff:8.8.8.8]', '64:ff9b::8.8.8.8', '[64:ff9b::8.8.8.8]:5432']) assert.ok(codes(build((d) => { d.targetHost = h; })).includes('HOST_NOT_TEST'), h);
});
test('P5 verifiers: empty session, extra unknown family', () => {
  assert.ok(codes(build(null, (i) => { i.meta.verifiers[0].session = ''; })).includes('VERIFIERS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers.push({ agent: 'nobody', session: 'x3' }); })).includes('VERIFIERS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers[0].agent = 7; })).includes('VERIFIERS_INVALID'));
});
test('P6 final record self-validation', () => {
  const h2 = { ...heads(), clinic: 'ab12'.repeat(10) };
  assert.ok(codes(build(null, (i) => { i.meta.shaSet = h2; }, { heads: h2 })).includes('RECORD_INVALID'));
  assert.ok(codes(build((d) => { d.executedAtUtc = '2026-12-25T12:00:00Z'; })).includes('RECORD_INVALID'));
});
test('P7 CLI exit 2 for invalid --now and unreadable results', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c06p-'));
  try {
    const here = fileURLToPath(new URL('.', import.meta.url));
    writeFileSync(join(dir, 'in.json'), '{}'); writeFileSync(join(dir, 'heads.json'), '{}');
    const env = { ...process.env, KIORLY_C06_EVIDENCE_TEST: '1' };
    const r1 = spawnSync(process.execPath, [join(here, 'c06-evidence.mjs'), '--results', join(dir, 'in.json'), '--heads', join(dir, 'heads.json'), '--out', join(dir, 'o.json'), '--now', 'garbage'], { env, encoding: 'utf8' });
    assert.equal(r1.status, 2);
    const r2 = spawnSync(process.execPath, [join(here, 'c06-evidence.mjs'), '--results', join(dir, 'nope.json'), '--heads', join(dir, 'heads.json'), '--out', join(dir, 'o.json')], { env, encoding: 'utf8' });
    assert.equal(r2.status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('P4b bracketed IPv4 and one-colon forms', () => {
  for (const h of ['[8.8.8.8]', '[8.8.8.8]:5432', '[dead.beef]']) assert.ok(codes(build((d) => { d.targetHost = h; })).includes('HOST_NOT_TEST'), h);
});
test('P6b secret-looking value in a record field (validateRecord)', () => {
  const r = build((d) => { d.runId = 'AKIAIOSFODNN7EXAMPLE'; });
  assert.equal(r.ok, false); assert.ok(codes(r).includes('RECORD_INVALID'), JSON.stringify(r.refusals));
  const r2 = build(null, (i) => { i.meta.command = 'password=hunter2hunter2'; });
  assert.equal(r2.ok, false);
});
test('P9 reserved TLD names, port range, overlong name', () => {
  for (const h of ['db.example.localhost', 'db.example.local', 'db.example.lan', 'db.example.home.arpa', 'test-db.example.net:0', 'test-db.example.net:65536', 'test-db.example.net:99999', `${'a.'.repeat(130)}com`]) assert.ok(codes(build((d) => { d.targetHost = h; })).includes('HOST_NOT_TEST'), h);
  assert.equal(build((d) => { d.targetHost = 'test-db.example.net:65535'; }).ok, true);
});
test('P10 non-string targetHost is refused, not thrown', () => {
  for (const h of [5, ['a.b'], {}]) assert.ok(codes(build((d) => { d.targetHost = h; })).includes('HOST_NOT_TEST'));
});
test('F1 non-string verifier agent (array, object, number) is refused', () => {
  for (const a of [['deepseek'], { toString: () => 'deepseek' }, 7]) {
    const r = build(null, (i) => { i.meta.verifiers[0].agent = a; });
    assert.equal(r.ok, false); assert.ok(codes(r).includes('VERIFIERS_INVALID'), JSON.stringify(a));
  }
});
test('F2 null or non-object verifier entry is refused, not thrown', () => {
  for (const v of [null, 'deepseek', 5]) assert.ok(codes(build(null, (i) => { i.meta.verifiers.push(v); })).includes('VERIFIERS_INVALID'));
});
test('F2 rowContext refuses Infinity hours and non-integer verifier counts', () => {
  const clone = () => JSON.parse(JSON.stringify(MANIFEST));
  const m1 = clone(); m1.policy.maxEvidenceAgeHours = Infinity;
  assert.throws(() => rowContext({ ...m1, policy: { ...m1.policy, maxEvidenceAgeHours: Infinity } }), /maxEvidenceAgeHours/);
  const row = (m) => m.rows.find((r) => r.id === 6);
  const m2 = clone(); row(m2).verifierRequirement.minVerifiers = 1.5;
  assert.throws(() => rowContext(m2), /verifierRequirement/);
  const m3 = clone(); row(m3).verifierRequirement.minForeignFamily = 0.5;
  assert.throws(() => rowContext(m3), /verifierRequirement/);
  const m4 = clone(); row(m4).verifierRequirement.minVerifiers = 'two';
  assert.throws(() => rowContext(m4), /verifierRequirement/);
});
