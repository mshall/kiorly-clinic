// Unit tests for c05-evidence.mjs (AH-C2 criterion 5 record emitter). FIXTURE_TESTED only: every name, SHA, host and count is invented.
// Note: the manifest carries only the 8-hex prefix 2c91ba79 of the quarantine hash (the full value exists nowhere in repo docs), so the emitter can only pin the prefix.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';
import { buildEvidence, rowContext, main, sha256Hex, MAX_FILE_BYTES } from './c05-evidence.mjs';

const MANIFEST = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
const ctx = rowContext(MANIFEST);
const NOW = new Date('2026-12-28T12:00:00Z');
const FILES = new Map();
const put = (name, text) => { FILES.set(name, Buffer.from(text)); return { file: name, sha256: sha256Hex(Buffer.from(text)) }; };
const readFile = (p) => { if (!FILES.has(p)) throw new Error('ENOENT'); return FILES.get(p); };

const DBS = { kiorly_provider: 'PROVIDER', kiorly_marketplace: 'MARKETPLACE', platform: 'PLATFORM' };
const rawDoc = () => ({ schema: 'c05-window/1', environment: 'TEST', runId: 'run-c5-1', targetHost: 'test-db.example.net', executedAtUtc: '2026-12-28T10:30:00Z', quarantine: { table: 'VerticalBooking_p5_retired', before: { rows: 9663, hash: '2c91ba79' }, after: { rows: 9663, hash: '2c91ba79' } } });
const repDoc = (db) => ({ tool: 'catalog-ownership-diff', version: '1', db, verdict: 'PASS', pass: true, criterionClaim: 'NONE', dropsProposed: false, summary: { pass: true, tablesPresent: 40, nonOwnedPresentCount: 2, nonOwnedUnexcusedCount: 0, unmappedCount: 0 }, nonOwned: [{ table: 'a' }, { table: 'b' }], unmappedTables: [] });
const meta = () => ({ shaSet: Object.fromEntries(ctx.repos.map((r) => [r, MANIFEST.candidate.repos[r].sha])), verifiers: [{ agent: 'deepseek', session: 'd-c05' }, { agent: 'claude-independent-reviewer', session: 'c-c05' }], claimed: { nonowned_tables_undocumented: 0, quarantine_rows: 9663, quarantine_hash_equal: 1 } });
const build = (mutRaw, mutIn, o = {}) => {
  // o.claimed: an honest operator claims what the files say, so a threshold failure is reported by the record check, not by the claim cross-check
  const doc = rawDoc(); if (mutRaw) mutRaw(doc);
  const reports = Object.entries(DBS).map(([db, name]) => { const r = repDoc(name); if (o.mutRep) o.mutRep(r, db); return { db, ...put(`${db}.json`, JSON.stringify(r)) }; });
  const input = { raw: put('raw.json', o.rawText ?? JSON.stringify(doc)), reports, meta: meta() };
  if (o.claimed) input.meta.claimed = { ...input.meta.claimed, ...o.claimed };
  if (mutIn) mutIn(input);
  return buildEvidence(input, { now: o.now ?? NOW, ctx, heads: meta().shaSet, readFile });
};
const codes = (r) => r.refusals.map((x) => x.code);

test('positive: all three metrics recomputed from raw files, record valid against row 5', () => {
  const r = build();
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.evidence.measured, { nonowned_tables_undocumented: 0, quarantine_rows: 9663, quarantine_hash_equal: 1 });
  assert.equal(r.evidence.criterion, 5); assert.equal(r.evidence.environment, 'TEST'); assert.equal(r.evidence.kind, 'MEASURED');
  assert.deepEqual(validateRecord(r.evidence), []);
  assert.deepEqual(checkAgainstRow(r.evidence, MANIFEST, NOW).errs, []);
  assert.match(r.evidence.notes, /operator-attested/);
  assert.doesNotMatch(JSON.stringify(r.evidence), /\bMET\b/);
});

test('derived metric is the sum over the three reports of nonOwnedUnexcusedCount plus unmappedCount', () => {
  const r = build(null, null, { claimed: { nonowned_tables_undocumented: 3 }, mutRep: (d, db) => { if (db === 'platform') { d.summary.nonOwnedUnexcusedCount = 1; d.summary.unmappedCount = 2; d.unmappedTables = ['x', 'y']; d.pass = false; d.verdict = 'FAIL'; } } });
  assert.equal(r.ok, false);
  assert.ok(r.refusals.some((x) => x.code === 'RECORD_INVALID' && /nonowned_tables_undocumented 3 fails/.test(x.message)), JSON.stringify(r.refusals));
});

const REDS = [
  ['fixture marker notEvidence', (d) => { d.notEvidence = true; }, ['FIXTURE_AGGREGATE']],
  ['fixture kind marker', (d) => { d.kind = 'local_fixture_aggregate'; }, ['FIXTURE_AGGREGATE']],
  ['typed measured in raw', (d) => { d.measured = { quarantine_rows: 9663 }; }, ['TYPED_MEASURED']],
  ['unknown raw field', (d) => { d.extra = 1; }, ['UNKNOWN_FIELD']],
  ['quarantine missing is UNKNOWN not zero', (d) => { delete d.quarantine; }, ['QUARANTINE_MISSING']],
  ['quarantine unknown field', (d) => { d.quarantine.extra = 1; }, ['UNKNOWN_FIELD']],
  ['quarantine rows not integer', (d) => { d.quarantine.after.rows = '9663'; }, ['QUARANTINE_INVALID']],
  ['quarantine hash not hex', (d) => { d.quarantine.before.hash = 'ZZZZ'; }, ['QUARANTINE_INVALID']],
  ['quarantine table bad name', (d) => { d.quarantine.table = 'a b;drop'; }, ['QUARANTINE_INVALID']],
  ['quarantine hash differs (measured 0, threshold fails)', (d) => { d.quarantine.after.hash = '11111111'; }, ['RECORD_INVALID'], { quarantine_hash_equal: 0 }],
  ['quarantine rows differ from 9663', (d) => { d.quarantine.before.rows = 9000; d.quarantine.after.rows = 9000; }, ['RECORD_INVALID'], { quarantine_rows: 9000 }],
  ['quarantine rows changed between before and after', (d) => { d.quarantine.after.rows = 9662; }, ['RECORD_INVALID'], { quarantine_rows: 9662, quarantine_hash_equal: 0 }],
  ['connection string', (d) => { d.note = 'x'; d.quarantine.table = 'postgresql://u@h/db'; }, ['CONNECTION_STRING']],
  ['env DEMO', (d) => { d.environment = 'DEMO'; }, ['ENV_NOT_TEST']],
  ['env missing', (d) => { delete d.environment; }, ['ENV_NOT_TEST']],
  ['runId missing', (d) => { delete d.runId; }, ['RUN_ID_MISSING']],
  ['localhost host', (d) => { d.targetHost = 'localhost'; }, ['HOST_NOT_TEST']],
  ['private ip host', (d) => { d.targetHost = '10.0.0.5'; }, ['HOST_NOT_TEST']],
  ['hex ip host', (d) => { d.targetHost = '0x7f.0.0.1'; }, ['HOST_NOT_TEST']],
  ['.internal host', (d) => { d.targetHost = 'db.internal'; }, ['HOST_NOT_TEST']],
  ['.test host', (d) => { d.targetHost = 'db.test'; }, ['HOST_NOT_TEST']],
  ['ipv6 ULA host', (d) => { d.targetHost = '[fd00::1]'; }, ['HOST_NOT_TEST']],
  ['host a..b', (d) => { d.targetHost = 'a..b'; }, ['HOST_NOT_TEST']],
  ['host port 0', (d) => { d.targetHost = 'x.example:0'; }, ['HOST_NOT_TEST']],
  ['host userinfo', (d) => { d.targetHost = 'u@x.example'; }, ['HOST_NOT_TEST']],
  ['host padded whitespace', (d) => { d.targetHost = ' test-db.example.net'; }, ['HOST_NOT_TEST']],
  ['host trailing dot', (d) => { d.targetHost = 'test-db.example.net.'; }, ['HOST_NOT_TEST']],
  ['host decimal form', (d) => { d.targetHost = '2130706433'; }, ['HOST_NOT_TEST']],
  ['host .local', (d) => { d.targetHost = 'db.local'; }, ['HOST_NOT_TEST']],
  ['host missing', (d) => { delete d.targetHost; }, ['HOST_NOT_TEST']],
  ['time not strict ISO', (d) => { d.executedAtUtc = '2026-12-28 10:30'; }, ['TIME_INVALID']],
  ['impossible date', (d) => { d.executedAtUtc = '2026-02-31T10:30:00Z'; }, ['TIME_INVALID']],
  ['future run', (d) => { d.executedAtUtc = '2026-12-28T13:00:00Z'; }, ['RUN_FUTURE']],
  ['stale run (> 72 h)', (d) => { d.executedAtUtc = '2026-12-20T10:00:00Z'; }, ['RUN_STALE']],
];
for (const [name, mut, want, claimed] of REDS) test(`refuses: ${name}`, () => {
  const r = build(mut, null, { claimed });
  assert.equal(r.ok, false);
  for (const c of want) assert.ok(codes(r).includes(c), `${codes(r)} should include ${c}`);
});

const REPORT_REDS = [
  ['report wrong tool', (d) => { d.tool = 'other'; }, ['REPORT_INVALID']],
  ['report claims criterion', (d) => { d.criterionClaim = 'MET'; }, ['REPORT_INVALID']],
  ['report proposes drops', (d) => { d.dropsProposed = true; }, ['REPORT_INVALID']],
  ['report for the wrong database', (d) => { d.db = 'PLATFORM'; }, ['REPORT_DB']],
  ['report count not integer', (d) => { d.summary.unmappedCount = '0'; }, ['REPORT_INVALID']],
  ['report unmappedTables disagrees', (d) => { d.summary.unmappedCount = 1; }, ['REPORT_INCONSISTENT']],
  ['report nonOwned disagrees', (d) => { d.nonOwned = []; }, ['REPORT_INCONSISTENT']],
  ['report pass flag disagrees', (d) => { d.pass = false; d.verdict = 'FAIL'; }, ['REPORT_INCONSISTENT']],
  ['report vacuous scan (0 tables)', (d) => { d.summary.tablesPresent = 0; }, ['REPORT_INVALID']],
  ['report fixture marker', (d) => { d.notEvidence = true; }, ['FIXTURE_AGGREGATE']],
  ['report unexcused non-owned table', (d) => { d.summary.nonOwnedUnexcusedCount = 1; d.pass = false; d.verdict = 'FAIL'; }, ['RECORD_INVALID'], { nonowned_tables_undocumented: 1 }],
];
for (const [name, mut, want, claimed] of REPORT_REDS) test(`refuses: ${name}`, () => {
  const r = build(null, null, { claimed, mutRep: (d, db) => { if (db === 'kiorly_marketplace') mut(d); } });
  assert.equal(r.ok, false);
  for (const c of want) assert.ok(codes(r).includes(c), `${codes(r)} should include ${c}`);
});

test('refuses: report missing, duplicate, unknown database, or a raw file swapped', () => {
  assert.ok(codes(build(null, (i) => { i.reports.pop(); })).includes('REPORT_MISSING'));
  assert.ok(codes(build(null, (i) => { i.reports.push({ ...i.reports[0] }); })).includes('REPORT_DUPLICATE'));
  assert.ok(codes(build(null, (i) => { i.reports[0].db = 'other'; })).includes('REPORT_DB'));
  assert.ok(codes(build(null, (i) => { i.reports[1].sha256 = 'a'.repeat(64); })).includes('RAW_HASH_MISMATCH'));
  assert.ok(codes(build(null, (i) => { delete i.reports; })).includes('REPORT_MISSING'));
});

test('refuses: hash mismatch, missing file, oversize, non JSON, typed metrics in input', () => {
  assert.ok(codes(build(null, (i) => { i.raw.sha256 = 'a'.repeat(64); })).includes('RAW_HASH_MISMATCH'));
  assert.ok(codes(build(null, (i) => { i.raw.file = 'nope.json'; })).includes('RAW_MISSING'));
  assert.ok(codes(build(null, (i) => { i.raw.sha256 = 'zz'; })).includes('RAW_MISSING'));
  assert.ok(codes(build(null, null, { rawText: 'not json' })).includes('RAW_MALFORMED'));
  assert.ok(codes(build(null, null, { rawText: 'x'.repeat(MAX_FILE_BYTES + 1) })).includes('RAW_TOO_LARGE'));
  assert.ok(codes(build(null, (i) => { i.quarantine_rows = 9663; })).includes('TYPED_MEASURED'));
  assert.ok(codes(build(null, (i) => { i.nonowned_tables_undocumented = 0; })).includes('TYPED_MEASURED'));
});

test('refuses unknown fields in input, reports, meta, claimed and shaSet', () => {
  assert.ok(codes(build(null, (i) => { i.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.reports[0].extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.meta.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.meta.claimed.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.meta.shaSet.other = 'ab'.repeat(20); })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.raw.extra = 1; })).includes('UNKNOWN_FIELD'));
});

test('claimed counts must equal the recomputation; claims never replace it', () => {
  assert.ok(codes(build(null, (i) => { i.meta.claimed.quarantine_rows = 9000; })).includes('CLAIM_MISMATCH'));
  assert.ok(codes(build(null, (i) => { delete i.meta.claimed; })).includes('CLAIM_MISSING'));
  assert.ok(codes(build(null, (i) => { i.meta.claimed.nonowned_tables_undocumented = 1; })).includes('CLAIM_MISMATCH'));
});

test('refuses: shaSet missing, wrong head, placeholder; verifiers missing, same session, or none foreign', () => {
  assert.ok(codes(build(null, (i) => { delete i.meta.shaSet.clinic; })).includes('SHASET_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.shaSet.clinic = 'ab'.repeat(20); })).includes('SHASET_MISMATCH'));
  assert.ok(codes(build(null, (i) => { i.meta.shaSet.clinic = 'a'.repeat(40); })).includes('SHASET_INVALID'));
  assert.ok(codes(build(null, (i) => { delete i.meta.verifiers; })).includes('VERIFIERS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers = [{ agent: 'claude-a', session: 'a' }, { agent: 'claude-b', session: 'b' }]; })).includes('VERIFIERS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers[1].session = i.meta.verifiers[0].session; })).includes('VERIFIERS_INVALID'));
});

test('CLI: writes one valid record, never overwrites, refuses bad input with exit 1 and bad usage with 2', () => {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'c05ev-'));
  try {
    const wr = (n, t) => { writeFileSync(join(dir, n), t); return { file: n, sha256: sha256Hex(Buffer.from(t)) }; };
    const mk = (doc) => ({ raw: wr(`raw-${doc.environment}.json`, JSON.stringify(doc)), reports: Object.entries(DBS).map(([db, name]) => ({ db, ...wr(`${db}.json`, JSON.stringify(repDoc(name))) })), meta: meta() });
    writeFileSync(join(dir, 'results.json'), JSON.stringify(mk(rawDoc())));
    writeFileSync(join(dir, 'heads.json'), JSON.stringify(meta().shaSet));
    process.env.KIORLY_C05_EVIDENCE_TEST = '1';
    const out = join(dir, 'c05.json'); let o = ''; let e = '';
    const io = { out: (s) => { o += s; }, err: (s) => { e += s; } };
    const args = ['--results', join(dir, 'results.json'), '--heads', join(dir, 'heads.json'), '--out', out, '--now', '2026-12-28T12:00:00Z'];
    assert.equal(main(args, io), 0, e);
    assert.ok(existsSync(out)); assert.doesNotMatch(o, /\bMET\b/);
    assert.equal(main(args, io), 1);
    assert.equal(main(['--results', join(dir, 'results.json')], io), 2);
    writeFileSync(join(dir, 'results2.json'), JSON.stringify(mk({ ...rawDoc(), environment: 'LIVE' })));
    assert.equal(main(['--results', join(dir, 'results2.json'), '--heads', join(dir, 'heads.json'), '--out', join(dir, 'o2.json'), '--now', '2026-12-28T12:00:00Z'], io), 1);
    assert.equal(existsSync(join(dir, 'o2.json')), false);
  } finally { delete process.env.KIORLY_C05_EVIDENCE_TEST; rmSync(dir, { recursive: true, force: true }); }
});

// Pre-review notes 1 and 2 (additions only)
test('manifest-pinned quarantine hash: a hash equal before and after but different from the row value is refused', () => {
  const other = { quarantine: { table: 'VerticalBooking_p5_retired', before: { rows: 9663, hash: 'deadbeef' }, after: { rows: 9663, hash: 'deadbeef' } } };
  const r = build((d) => { Object.assign(d, other); });
  assert.equal(r.ok, false);
  assert.ok(codes(r).includes('QUARANTINE_HASH_PIN'), JSON.stringify(r.refusals));
  const one = build((d) => { d.quarantine.before.hash = 'deadbeef'; });
  assert.equal(one.ok, false); // drift: refused by the record check (hash_equal 0), not by the pin
});

test('manifest-pinned quarantine hash: the full 64-hex value starting with the pinned prefix is accepted', () => {
  const full = `2c91ba79${'0'.repeat(56)}`;
  const r = build((d) => { d.quarantine.before.hash = full; d.quarantine.after.hash = full; });
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
});

test('rowContext fails closed when the row text carries no pinned hash', () => {
  const m = JSON.parse(JSON.stringify(MANIFEST));
  m.rows.find((x) => x.id === 5).threshold.text = 'non-owned tables 0; quarantined rows 9,663';
  assert.throws(() => rowContext(m), /pinned quarantine hash/);
});

test('CLI output record passes `ah-c2-evidence-record.mjs check` (exit 0) and a tampered copy fails (non-zero)', () => {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'c05chk-'));
  try {
    const r = build();
    assert.equal(r.ok, true, JSON.stringify(r.refusals));
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(MANIFEST));
    writeFileSync(join(dir, 'c05.json'), `${JSON.stringify(r.evidence, null, 2)}\n`);
    const tampered = JSON.parse(JSON.stringify(r.evidence)); tampered.measured.quarantine_rows = 9000;
    writeFileSync(join(dir, 'c05-bad.json'), `${JSON.stringify(tampered, null, 2)}\n`);
    const tool = fileURLToPath(new URL('./ah-c2-evidence-record.mjs', import.meta.url));
    const run = (f) => spawnSync(process.execPath, [tool, 'check', join(dir, f), '--manifest', join(dir, 'manifest.json'), '--now', NOW.toISOString()], { encoding: 'utf8' });
    const ok = run('c05.json'); assert.equal(ok.status, 0, ok.stderr);
    const bad = run('c05-bad.json'); assert.notEqual(bad.status, 0); assert.match(bad.stderr, /REFUSED/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Pre-review R2 survivors (additions only): hash-regex and row-shape guards
const hashRefused = (h) => { const r = build((d) => { d.quarantine.before.hash = h; d.quarantine.after.hash = h; }); return r.ok === false && codes(r).includes('QUARANTINE_INVALID'); };
test('quarantine hash regex: min length 8, lowercase only, anchored both ends, max 64', () => {
  assert.ok(hashRefused('2c91ba7'), '7 hex refused');
  assert.ok(hashRefused('2C91BA79'), 'uppercase refused');
  assert.ok(hashRefused('zz2c91ba79'), 'leading junk refused (start anchor)');
  assert.ok(hashRefused('2c91ba79zz'), 'trailing junk refused (end anchor)');
  assert.ok(hashRefused(`2c91ba79${'0'.repeat(57)}`), '65 hex refused');
  assert.ok(!hashRefused('2c91ba79'), 'the 8-hex prefix itself is valid');
});

const mutRow5 = (fn) => { const m = JSON.parse(JSON.stringify(MANIFEST)); fn(m, m.rows.find((x) => x.id === 5)); return m; };
test('rowContext shape guards: unusable row, policy hours, TEST and MEASURED, threshold shape, verifier requirement', () => {
  assert.throws(() => rowContext(mutRow5((m, r) => { r.id = 999; })), /no usable row 5/);
  assert.throws(() => rowContext(mutRow5((m, r) => { r.applicableRepos = []; })), /no usable row 5/);
  assert.throws(() => rowContext(mutRow5((m, r) => { delete r.applicableRepos; })), /no usable row 5/);
  assert.throws(() => rowContext(mutRow5((m) => { m.policy.maxEvidenceAgeHours = 0; })), /maxEvidenceAgeHours/);
  assert.throws(() => rowContext(mutRow5((m) => { delete m.policy.maxEvidenceAgeHours; })), /maxEvidenceAgeHours/);
  assert.throws(() => rowContext(mutRow5((m, r) => { r.allowedEnvironments = ['LIVE']; })), /MEASURED evidence in TEST/);
  assert.throws(() => rowContext(mutRow5((m, r) => { r.requiredEvidenceKinds = ['FIXTURE']; })), /MEASURED evidence in TEST/);
  assert.throws(() => rowContext(mutRow5((m, r) => { r.threshold.checks.pop(); })), /threshold changed shape/);
  assert.throws(() => rowContext(mutRow5((m, r) => { r.threshold.checks[0].value = 1; })), /threshold changed shape/);
  assert.throws(() => rowContext(mutRow5((m, r) => { r.threshold.checks[0].op = '<='; })), /threshold changed shape/);
  assert.throws(() => rowContext(mutRow5((m, r) => { r.threshold.checks[0].metric = 'other'; })), /threshold changed shape/);
  assert.throws(() => rowContext(mutRow5((m, r) => { delete r.verifierRequirement.minVerifiers; })), /verifierRequirement missing/);
  assert.throws(() => rowContext(mutRow5((m, r) => { r.verifierRequirement.minForeignFamily = 'x'; })), /verifierRequirement missing/);
});

test('rowContext pinned-hash regex: min 8 hex, lowercase, word-bounded, max 64', () => {
  const txt = (t) => mutRow5((m, r) => { r.threshold.text = t; });
  assert.throws(() => rowContext(txt('quarantined rows 9,663 and hash 2c91ba7 equal')), /pinned quarantine hash/);
  assert.throws(() => rowContext(txt('quarantined rows 9,663 and hash 2C91BA79 equal')), /pinned quarantine hash/);
  assert.throws(() => rowContext(txt('quarantined rows 9,663 and hash 2c91ba79zz equal')), /pinned quarantine hash/);
  assert.throws(() => rowContext(txt(`and hash ${'a'.repeat(65)} equal`)), /pinned quarantine hash/);
  assert.equal(rowContext(txt('and hash 2c91ba79 equal')).pinHash, '2c91ba79');
  assert.throws(() => rowContext(mutRow5((m, r) => { r.threshold.text = 42; })), /pinned quarantine hash/);
});

test('CLI tamper is refused for the right reason (quarantine_rows 9000 fails == 9663)', () => {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'c05rsn-'));
  try {
    const r = build(); assert.equal(r.ok, true, JSON.stringify(r.refusals));
    const t = JSON.parse(JSON.stringify(r.evidence)); t.measured.quarantine_rows = 9000;
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(MANIFEST)); writeFileSync(join(dir, 'bad.json'), JSON.stringify(t));
    const tool = fileURLToPath(new URL('./ah-c2-evidence-record.mjs', import.meta.url));
    const bad = spawnSync(process.execPath, [tool, 'check', join(dir, 'bad.json'), '--manifest', join(dir, 'manifest.json'), '--now', NOW.toISOString()], { encoding: 'utf8' });
    assert.notEqual(bad.status, 0); assert.match(bad.stderr, /quarantine_rows 9000 fails/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
