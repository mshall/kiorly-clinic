// Unit tests for c03-evidence.mjs (AH-C2 criterion 3 emitter). FIXTURE_TESTED only: every number, SHA and name below is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateRecord } from './ah-c2-evidence-record.mjs';
import { buildEvidence, rowContext, main, DATABASES, sha256Hex } from './c03-evidence.mjs';

const MANIFEST = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
const ctx = rowContext(MANIFEST);
const NOW = new Date('2026-12-28T12:00:00Z');
const SHA = (s) => 'abcdef0123456789abcdef0123456789abcdef01'.slice(0, 39) + s;
// raw output in the shape of the *-roles-check.sh documents (note lines, SUMMARY, RESULT); invented numbers
const rawOut = (grants, denials, failures, { view = 'all', result = 'RESULT PASS', extra = '' } = {}) => `server_version=18.1 other_databases=2\nSUMMARY view=${view} grants_checked=${grants} denials_checked=${denials} failures=${failures} catalog_checks=9${extra}\n${result}\n`;
const FILES = new Map();
const put = (name, text) => { FILES.set(name, Buffer.from(text)); return { outputFile: name, outputSha256: sha256Hex(Buffer.from(text)) }; };
const db = (name, i) => ({ name, view: 'all', grants: 26, denials: 123 + i, failures: 0, skipped: 0, measuredAtUtc: `2026-12-28T0${i + 6}:00:00Z`, ...put(`${name}.out`, rawOut(26, 123 + i, 0)) });
const readOutput = (p) => { if (!FILES.has(p)) throw new Error('ENOENT'); return FILES.get(p); };
const good = () => ({
  databases: DATABASES.map((n, i) => db(n, i)),
  meta: {
    environment: 'TEST',
    shaSet: Object.fromEntries(ctx.repos.map((r) => [r, MANIFEST.candidate.repos[r].sha])), // the row guard also checks the manifest candidate heads
    verifiers: [{ agent: 'deepseek', session: 'deepseek-ahc2-c03-verifier-20261231' }, { agent: 'kimi', session: 'kimi-ahc2-c03-verifier-20261231' }],
  },
});
const build = (input, extra = {}) => buildEvidence(input, { now: NOW, ctx, heads: { ...good().meta.shaSet }, readOutput, ...extra });
const codes = (r) => r.refusals.map((x) => x.code);

test('positive: min denials and summed failures computed from data, window from manifest, record valid', () => {
  const r = build(good());
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.evidence.measured, { rolecheck_failures: 0, denials_per_database_min: 123 });
  assert.equal(r.evidence.environment, 'TEST');
  assert.equal(r.evidence.kind, 'MEASURED');
  assert.equal(r.evidence.criterion, 3);
  assert.equal(r.evidence.executedAtUtc, '2026-12-28T06:00:00.000Z');
  assert.equal(r.evidence.validUntilUtc, '2026-12-31T06:00:00.000Z');
  assert.deepEqual(validateRecord(r.evidence), []);
});

const REDS = [
  ['missing database (2 of 3)', (x) => { x.databases.pop(); }, ['DATABASE_MISSING']],
  ['unknown database', (x) => { x.databases.push(db('scratch', 4)); }, ['UNKNOWN_DATABASE']],
  ['duplicate database', (x) => { x.databases.push(db('provider', 5)); }, ['DUPLICATE_DATABASE']],
  ['denials 122', (x) => { x.databases[1].denials = 122; }, ['DENIALS_BELOW_THRESHOLD']],
  ['one failure', (x) => { x.databases[2].failures = 1; }, ['FAILURES_NONZERO']],
  ['failures typed as string', (x) => { x.databases[0].failures = '0'; }, ['BAD_COUNT']],
  ['view not all', (x) => { x.databases[0].view = 'grants'; }, ['VIEW_NOT_ALL']],
  ['skipped steps', (x) => { x.databases[0].skipped = 1; }, ['SKIPPED']],
  ['environment scratch', (x) => { x.meta.environment = 'SCRATCH'; }, ['ENV_NOT_TEST']],
  ['environment LOCAL', (x) => { x.meta.environment = 'LOCAL'; }, ['ENV_NOT_TEST']],
  ['mock flag', (x) => { x.meta.mockOnly = true; }, ['MOCK']],
  ['typed executedAtUtc', (x) => { x.meta.executedAtUtc = '2026-12-28T10:00:00Z'; }, ['TYPED_TIME']],
  ['typed measured', (x) => { x.meta.measured = { rolecheck_failures: 0 }; }, ['TYPED_MEASURED']],
  ['no measuredAtUtc', (x) => { delete x.databases[0].measuredAtUtc; }, ['BAD_TIMESTAMP']],
  ['future time', (x) => { x.databases[0].measuredAtUtc = '2026-12-29T00:00:00Z'; }, ['FUTURE_TIMESTAMP']],
  ['stale 74h', (x) => { x.databases[0].measuredAtUtc = '2026-12-25T10:00:00Z'; }, ['STALE_TIMESTAMP']],
  ['no verifiers', (x) => { delete x.meta.verifiers; }, ['VERIFIERS_MISSING']],
  ['one verifier', (x) => { x.meta.verifiers.pop(); }, ['VERIFIERS_MISSING']],
  ['same-family verifiers', (x) => { x.meta.verifiers = [{ agent: 'deepseek', session: 'a' }, { agent: 'deepseek', session: 'b' }]; }, ['VERIFIERS_NOT_FOREIGN']],
  ['claude verifier (author family)', (x) => { x.meta.verifiers[0] = { agent: 'claude-x', session: 'c' }; }, ['VERIFIERS_NOT_FOREIGN']],
  ['verifier without session', (x) => { x.meta.verifiers[0] = { agent: 'deepseek' }; }, ['VERIFIERS_MISSING']],
  ['output file missing', (x) => { x.databases[0].outputFile = 'gone.out'; }, ['OUTPUT_MISSING']],
  ['no outputFile or hash recorded', (x) => { delete x.databases[1].outputFile; delete x.databases[1].outputSha256; }, ['OUTPUT_MISSING']],
  ['hash mismatch (file edited after hashing)', (x) => { x.databases[0].outputSha256 = '0'.repeat(64); }, ['OUTPUT_HASH_MISMATCH']],
  ['output refused off TEST host', (x) => { Object.assign(x.databases[0], put('r.out', 'refused: not the TEST host\n')); }, ['OUTPUT_NOT_TEST']],
  ['output has no SUMMARY', (x) => { Object.assign(x.databases[0], put('n.out', 'server_version=18\nRESULT PASS\n')); }, ['OUTPUT_NOT_TEST']],
  ['output RESULT FAIL', (x) => { Object.assign(x.databases[0], put('f.out', rawOut(26, 123, 0, { result: 'RESULT FAIL' }))); }, ['OUTPUT_NOT_TEST']],
  ['output view not all', (x) => { Object.assign(x.databases[0], put('v.out', rawOut(26, 123, 0, { view: 'grants' }))); }, ['OUTPUT_MISMATCH']],
  ['typed denials above the output SUMMARY', (x) => { Object.assign(x.databases[0], put('d.out', rawOut(26, 120, 0))); }, ['OUTPUT_MISMATCH']],
  ['output skipped_table_absent above 0', (x) => { Object.assign(x.databases[1], put('s.out', rawOut(26, 124, 0, { extra: ' skipped_table_absent=2' }))); }, ['OUTPUT_MISMATCH']],
  ['impossible date 2026-02-31', (x) => { x.databases[0].measuredAtUtc = '2026-02-31T10:00:00Z'; }, ['BAD_TIMESTAMP']],
  ['placeholder sha', (x) => { x.meta.shaSet.clinic = 'a'.repeat(40); }, ['SHASET_INVALID']],
  ['extra shaSet repo', (x) => { x.meta.shaSet['backend-components'] = SHA('9'); }, ['SHASET_EXTRA']],
  ['sha differs from heads', (x) => { x.meta.shaSet.marketplace = SHA('f'); }, ['SHASET_MISMATCH']],
];
for (const [name, mutate, want] of REDS) {
  test(`refuses: ${name}`, () => {
    const x = good(); mutate(x);
    const r = build(x);
    assert.equal(r.ok, false);
    for (const c of want) assert.ok(codes(r).includes(c), `${c} in ${codes(r)}`);
  });
}

test('refuses without heads and on non-object input', () => {
  const r = buildEvidence(good(), { now: NOW, ctx });
  assert.equal(r.ok, false); assert.ok(codes(r).includes('HEADS_REQUIRED'));
  assert.equal(buildEvidence(null, { now: NOW, ctx }).ok, false);
  assert.equal(buildEvidence([], { now: NOW, ctx }).ok, false);
});

test('denials_per_database_min is the minimum, failures the sum (one bad database fails the whole)', () => {
  const x = good(); x.databases[0].denials = 500; Object.assign(x.databases[0], put('p500.out', rawOut(26, 500, 0)));
  assert.equal(build(x).evidence.measured.denials_per_database_min, 124);
});

test('CLI: writes once, refuses overwrite and missing files, writes nothing on refusal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c03-'));
  try {
    const run = (argv) => { const o = []; const e = []; const c = main(argv, { out: (s) => o.push(s), err: (s) => e.push(s) }); return { c, o: o.join(''), e: e.join('') }; };
    const input = good();
    for (const [n, b] of FILES) writeFileSync(join(dir, n), b);
    writeFileSync(join(dir, 'r.json'), JSON.stringify(input)); writeFileSync(join(dir, 'h.json'), JSON.stringify(input.meta.shaSet));
    process.env.KIORLY_C03_EVIDENCE_TEST = '1';
    const out = join(dir, 'c03.json');
    const a = ['--results', join(dir, 'r.json'), '--heads', join(dir, 'h.json'), '--out', out, '--now', NOW.toISOString()];
    assert.equal(run(a).c, 0);
    assert.deepEqual(validateRecord(JSON.parse(readFileSync(out, 'utf8'))), []);
    assert.equal(run(a).c, 1); // never overwritten
    assert.equal(run(['--results', join(dir, 'none.json'), '--heads', join(dir, 'h.json'), '--out', join(dir, 'x.json')]).c, 2);
    input.databases[0].failures = 2; writeFileSync(join(dir, 'bad.json'), JSON.stringify(input));
    const bad = join(dir, 'bad-out.json');
    assert.equal(run(['--results', join(dir, 'bad.json'), '--heads', join(dir, 'h.json'), '--out', bad, '--now', NOW.toISOString()]).c, 1);
    assert.equal(existsSync(bad), false);
    const tampered = good(); writeFileSync(join(dir, 'provider.out'), rawOut(26, 999, 0)); writeFileSync(join(dir, 't.json'), JSON.stringify(tampered));
    const tOut = join(dir, 't-out.json');
    assert.equal(run(['--results', join(dir, 't.json'), '--heads', join(dir, 'h.json'), '--out', tOut, '--now', NOW.toISOString()]).c, 1); // file edited after its hash was recorded
    assert.equal(existsSync(tOut), false);
    assert.equal(run([]).c, 2);
  } finally { delete process.env.KIORLY_C03_EVIDENCE_TEST; rmSync(dir, { recursive: true, force: true }); }
});

test('rowContext throws when the manifest row 3 changes shape', () => {
  const m = structuredClone(MANIFEST); m.rows.find((r) => r.id === 3).threshold.checks.pop();
  assert.throws(() => rowContext(m), /changed shape/);
});

test('notes record each output file and hash', () => {
  const r = build(good());
  const d = JSON.parse(r.evidence.notes.split('c03-evidence/1 detail ')[1]);
  assert.equal(d.databases[0].outputSha256.length, 64);
});
