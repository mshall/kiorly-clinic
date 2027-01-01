// Unit tests for restore-evidence.mjs (AH-C2 criterion 13 emitter). FIXTURE_TESTED only: every number, SHA and name below is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REQUIRED_DATABASES, DEFAULT_RTO_MAX_SECONDS } from './restore-gate.mjs';
import * as verifier from './ah-c2-verify.mjs';
import { buildPositive, evaluateFixture } from './ah-c2-verify.fixtures.mjs';
import { buildEvidence, rowContext, main, sha256Hex, parseDetail } from './restore-evidence.mjs';

const MANIFEST = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
const ctx = rowContext(MANIFEST);
const NOW = new Date('2026-12-28T12:00:00Z');
const SHA = (s) => 'abcdef0123456789abcdef0123456789abcdef01'.slice(0, 39) + s;
const goodDb = (name, i) => ({
  name, dumpKind: 'daily-uploaded', dumpSha256: String(i).repeat(64), objectRef: `dumps/test/${name}/2026-12-28.sql.gz`, measuredAtUtc: `2026-12-28T0${i + 6}:00:00Z`, skipped: 0, rtoSeconds: 9.1 + i,
  checks: Array.from({ length: 6 }, (_, k) => ({ name: `c${k}`, ok: true })), tables: { dump: 293, restored: 293 }, rows: { dump: 26460, restored: 26460 }, md5: { checked: 293, equal: 293 },
});
const good = () => ({
  databases: REQUIRED_DATABASES.map((n, i) => goodDb(n, i + 1)),
  rollback: { method: 'freeze-and-replay', injectedWrites: 10, lost: 0, duplicated: 0 },
  meta: { environment: 'TEST', shaSet: Object.fromEntries(ctx.repos.map((r, i) => [r, SHA(String(i))])), command: 'node scripts/separation/restore-gate.mjs eval results.json' },
});
const build = (input, extra = {}) => buildEvidence(input, { now: NOW, ctx, heads: input?.meta?.shaSet ? { ...input.meta.shaSet } : undefined, ...extra });
const codes = (r) => r.refusals.map((x) => x.code);

test('positive: counts 3 databases, takes the worst RTO, reads repos and window from the manifest', () => {
  const r = build(good());
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.equal(r.evidence.measured.databases_equal, 3);
  assert.equal(r.evidence.measured.restore_rto_seconds, 9.1 + 3);
  assert.deepEqual(Object.keys(r.evidence.shaSet).sort(), [...ctx.repos].sort());
  assert.equal(r.evidence.executedAtUtc, '2026-12-28T07:00:00.000Z'); // earliest per-database measuredAtUtc, not typed
  assert.equal(r.evidence.validUntilUtc, '2026-12-31T07:00:00.000Z'); // 72 h from the manifest policy
  assert.ok(parseDetail(r.evidence).databases.every((d) => d.dumpSha256 && d.objectRef && d.measuredAtUtc));
  assert.ok(parseDetail(r.evidence).operatorAssertions.length >= 3);
  assert.equal(r.evidence.kind, 'MEASURED');
  assert.equal(r.evidence.skipped, 0);
  assert.equal(r.evidence.mockOnly, false);
  assert.equal(parseDetail(r.evidence).rtoLimitSecondsFromGate, DEFAULT_RTO_MAX_SECONDS);
});

test('databases_equal is computed from data, not typed: a typed value in meta is ignored', () => {
  const input = good();
  input.meta.measured = { databases_equal: 3 };
  input.databases[0].rows.restored -= 1; // now only 2 equal
  const r = build(input);
  assert.equal(r.ok, false);
  assert.ok(codes(r).includes('DATABASES_NOT_EQUAL'));
});

const REDS = [
  // C1: the operator may not type the time; a database without a measured time is refused
  ['C1 typed meta.executedAtUtc', (x) => { x.meta.executedAtUtc = '2026-12-28T10:00:00Z'; }, ['TYPED_TIME']],
  ['C1 database without measuredAtUtc', (x) => { delete x.databases[0].measuredAtUtc; }, ['BAD_TIMESTAMP']],
  // C3: unknown names and extra shaSet repos
  ['C3 extra unknown database', (x) => { x.databases.push(goodDb('other', 7)); }, ['UNKNOWN_DATABASE']],
  ['C3 extra shaSet repo', (x) => { x.meta.shaSet['backend-components'] = SHA('9'); }, ['SHASET_EXTRA']],
  // C4: the uploaded object reference is required
  ['C4 objectRef missing', (x) => { delete x.databases[1].objectRef; }, ['OBJECT_REF_MISSING']],
  // C5: platform is the canonical key; kiorly_platform is a physical name only, no alias map
  ['C5 kiorly_platform is refused (no alias)', (x) => { x.databases[0].name = 'kiorly_platform'; }, ['UNKNOWN_DATABASE', 'DATABASES_NOT_EQUAL']],
  ['C2 placeholder shaSet of forty identical characters', (x) => { x.meta.shaSet[ctx.repos[0]] = 'a'.repeat(40); }, ['SHASET_INVALID']],
  ['missing database (only 2 of 3, kiorly_marketplace absent)', (x) => { x.databases = x.databases.filter((d) => d.name !== 'kiorly_marketplace'); }, ['GATE_NOT_PASS_SCOPE', 'DATABASES_NOT_EQUAL', 'RTO_MISSING']],
  ['fewer than 3 databases (1 of 3)', (x) => { x.databases = x.databases.slice(0, 1); }, ['DATABASES_NOT_EQUAL']],
  ['RTO 301 s over the gate limit', (x) => { x.databases[1].rtoSeconds = 301; }, ['GATE_NOT_PASS_SCOPE', 'RTO_OVER_LIMIT']],
  ['rows 0 with tables present', (x) => { x.databases[2].rows = { dump: 0, restored: 0 }; }, ['GATE_NOT_PASS_SCOPE', 'DATABASES_NOT_EQUAL']],
  ['dump is on-demand, not daily-uploaded', (x) => { x.databases[0].dumpKind = 'on-demand'; }, ['GATE_NOT_PASS_SCOPE', 'DATABASES_NOT_EQUAL']],
  ['stale timestamp (one database measured 80 h ago)', (x) => { x.databases[1].measuredAtUtc = '2026-12-25T04:00:00Z'; }, ['STALE_TIMESTAMP']],
  ['future timestamp', (x) => { x.databases[2].measuredAtUtc = '2026-12-28T13:00:00Z'; }, ['FUTURE_TIMESTAMP']],
  ['wrong shaSet: one repo missing', (x) => { delete x.meta.shaSet[ctx.repos[0]]; }, ['SHASET_INVALID']],
  ['wrong shaSet: not 40 hex', (x) => { x.meta.shaSet[ctx.repos[1]] = 'main'; }, ['SHASET_INVALID']],
  ['skipped step on a database', (x) => { x.databases[0].skipped = 1; }, ['GATE_NOT_PASS_SCOPE', 'SKIPPED']],
  ['rollback not run', (x) => { delete x.rollback; }, ['GATE_NOT_PASS_SCOPE']],
  ['rollback lost a row', (x) => { x.rollback.lost = 1; }, ['GATE_NOT_PASS_SCOPE']],
  ['environment LIVE', (x) => { x.meta.environment = 'LIVE'; }, ['ENV_NOT_TEST']],
  ['no meta block', (x) => { delete x.meta; }, ['META_MISSING']],
  ['md5 mismatch on one table', (x) => { x.databases[1].md5.equal -= 1; }, ['GATE_NOT_PASS_SCOPE', 'DATABASES_NOT_EQUAL']],
  ['duplicate database entry', (x) => { x.databases.push(goodDb('platform', 7)); }, ['GATE_NOT_PASS_SCOPE']],
];
for (const [name, mutate, expected] of REDS) {
  test(`red: ${name}`, () => {
    const input = good();
    mutate(input);
    const r = build(input);
    assert.equal(r.ok, false, 'must refuse');
    for (const c of expected) assert.ok(codes(r).includes(c), `expected ${c} in ${codes(r)}`);
  });
}

test('C2: heads are required, a placeholder heads file is refused, and a self-declared shaSet alone is never accepted', () => {
  const input = good();
  const r = buildEvidence(input, { now: NOW, ctx }); // no heads
  assert.equal(r.ok, false);
  assert.ok(codes(r).includes('HEADS_REQUIRED'));
  const ph = Object.fromEntries(ctx.repos.map((x) => [x, 'a'.repeat(40)]));
  input.meta.shaSet = { ...ph };
  const r2 = buildEvidence(input, { now: NOW, ctx, heads: ph });
  assert.equal(r2.ok, false);
  assert.ok(codes(r2).includes('SHASET_INVALID'));
});

test('red: supplied candidate heads that differ from the evidence shaSet', () => {
  const heads = { ...good().meta.shaSet, [ctx.repos[2]]: SHA('f') };
  const r = build(good(), { heads });
  assert.equal(r.ok, false);
  assert.ok(codes(r).includes('SHASET_MISMATCH'));
  assert.equal(build(good(), { heads: good().meta.shaSet }).ok, true);
});

test('non-object input is refused, not thrown', () => {
  assert.equal(build(null).ok, false);
  assert.equal(build('x').ok, false);
});

// ---- round trip through the REAL evaluator row 13 (ah-c2-verify evaluateRow) -----------------------------------------------------------------
function roundTrip(evidenceText, mutateCtx = () => {}) {
  const c = buildPositive();
  const row = c.manifest.rows.find((r) => r.id === 13);
  const file = row.evidence[0].file;
  c.files[file] = evidenceText;
  row.evidence[0].sha256 = sha256Hex(evidenceText);
  for (const repo of ctx.repos) { c.manifest.candidate.repos[repo].sha = JSON.parse(evidenceText).shaSet?.[repo] ?? c.manifest.candidate.repos[repo].sha; c.remoteHeads[repo] = c.manifest.candidate.repos[repo].sha; }
  // review records are bound to the candidate heads, so rebind them to the heads the evidence carries
  for (const rec of c.reviews) if (rec.criterion === 13) rec['review-head'] = c.manifest.candidate.repos[rec['review-repo']].sha;
  mutateCtx(c);
  return evaluateFixture(verifier, c).rows.find((r) => r.id === 13);
}

test('round trip: emitted evidence makes the real evaluator row 13 MET (with independent verifiers from the fixture)', () => {
  const r = build(good());
  assert.equal(r.ok, true);
  const row13 = roundTrip(`${JSON.stringify(r.evidence, null, 2)}\n`);
  assert.equal(row13.state, 'MET', JSON.stringify(row13.reasons));
});

test('round trip: the evaluator re-derives thresholds from the emitted numbers (a tampered number turns row 13 red)', () => {
  const ev = build(good()).evidence;
  ev.measured.restore_rto_seconds = 301;
  assert.equal(roundTrip(JSON.stringify(ev)).state, 'NOT_MET');
  const ev2 = build(good()).evidence;
  ev2.measured.databases_equal = 2;
  assert.equal(roundTrip(JSON.stringify(ev2)).state, 'NOT_MET');
});

test('round trip: evidence moved off the candidate head is STALE in the real evaluator', () => {
  const ev = build(good()).evidence;
  const row13 = roundTrip(JSON.stringify(ev), (c) => { c.remoteHeads[ctx.repos[0]] = 'e'.repeat(40); });
  assert.equal(row13.state, 'STALE');
});

// ---- CLI: refusal writes nothing, success writes once and never overwrites --------------------------------------------------------------------
function cli(args) {
  let out = ''; let err = '';
  const code = main(args, { out: (s) => { out += s; }, err: (s) => { err += s; } });
  return { code, out, err };
}

test('CLI: success writes the file once, prints the sha256 of the bytes, refuses to overwrite', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c13-'));
  try {
    writeFileSync(join(dir, 'r.json'), JSON.stringify(good()));
    writeFileSync(join(dir, 'h.json'), JSON.stringify(good().meta.shaSet));
    const o = join(dir, 'e.json');
    const base = ['--results', join(dir, 'r.json'), '--heads', join(dir, 'h.json'), '--out', o];
    process.env.KIORLY_RESTORE_EVIDENCE_TEST = '1';
    const a = cli([...base, '--now', NOW.toISOString()]);
    assert.equal(a.code, 0, a.err);
    assert.ok(a.out.includes(sha256Hex(readFileSync(o))));
    const b = cli([...base, '--now', NOW.toISOString()]);
    assert.equal(b.code, 1);
  } finally {
    delete process.env.KIORLY_RESTORE_EVIDENCE_TEST; rmSync(dir, { recursive: true, force: true }); }
});

test('CLI: a refusal exits 1 and writes NO file; usage errors exit 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c13-'));
  try {
    const bad = good();
    bad.databases[0].rtoSeconds = 301;
    writeFileSync(join(dir, 'r.json'), JSON.stringify(bad));
    writeFileSync(join(dir, 'h.json'), JSON.stringify(good().meta.shaSet));
    const o = join(dir, 'e.json');
    const base = ['--results', join(dir, 'r.json'), '--heads', join(dir, 'h.json'), '--out', o];
    process.env.KIORLY_RESTORE_EVIDENCE_TEST = '1';
    const a = cli([...base, '--now', NOW.toISOString()]);
    assert.equal(a.code, 1);
    assert.equal(existsSync(o), false);
    assert.equal(cli([]).code, 2);
    assert.equal(cli(['--results', join(dir, 'r.json'), '--out', o]).code, 2, '--heads is required');
    assert.equal(cli(['--results', join(dir, 'nope.json'), '--heads', join(dir, 'h.json'), '--out', o]).code, 2);
    assert.equal(cli([...base, '--now', 'garbage']).code, 2);
  } finally {
    delete process.env.KIORLY_RESTORE_EVIDENCE_TEST; rmSync(dir, { recursive: true, force: true }); }
});

test('C1: --now is ignored outside tests (real clock decides): data measured "in the future" of the real clock is refused', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c13-'));
  try {
    // measured 2 h AFTER the real clock (relative, so the test never depends on the calendar date);
    // a faked --now one hour later would make the data look valid, so it must not help
    const input = good();
    const future = Date.now() + 2 * 3_600_000;
    input.databases.forEach((d) => { d.measuredAtUtc = new Date(future).toISOString(); });
    writeFileSync(join(dir, 'r.json'), JSON.stringify(input));
    writeFileSync(join(dir, 'h.json'), JSON.stringify(input.meta.shaSet));
    const o = join(dir, 'e.json');
    delete process.env.KIORLY_RESTORE_EVIDENCE_TEST;
    const a = cli(['--results', join(dir, 'r.json'), '--heads', join(dir, 'h.json'), '--out', o, '--now', new Date(future + 3_600_000).toISOString()]);
    assert.equal(a.code, 1);
    assert.ok(a.err.includes('--now ignored'));
    assert.equal(existsSync(o), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('D1: the emitter output is accepted by the record checker (ah-c2-evidence-record check), and carries no unknown key', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const { validateRecord } = await import('./ah-c2-evidence-record.mjs');
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'c13-chk-')));
  try {
    const r = build(good());
    assert.equal(r.ok, true);
    assert.deepEqual(validateRecord(r.evidence), []);
    assert.equal('detail' in r.evidence, false);
    // the per-database facts a verifier needs survive in notes
    assert.ok(parseDetail(r.evidence).databases.every((d) => d.dumpSha256 && d.objectRef));
    // real CLI checker, on the emitter's real bytes, inside a manifest directory
    const manifest = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
    for (const repo of ctx.repos) if (manifest.candidate?.repos?.[repo]) manifest.candidate.repos[repo].sha = r.evidence.shaSet[repo];
    writeFileSync(join(dir, 'm.json'), JSON.stringify(manifest));
    writeFileSync(join(dir, 'c13.json'), `${JSON.stringify(r.evidence, null, 2)}\n`);
    const script = fileURLToPath(new URL('./ah-c2-evidence-record.mjs', import.meta.url));
    const c = spawnSync(process.execPath, [script, 'check', 'c13.json', '--manifest', join(dir, 'm.json'), '--now', NOW.toISOString()], { encoding: 'utf8', cwd: dir });
    assert.equal(c.status, 0, `${c.stdout}${c.stderr}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
