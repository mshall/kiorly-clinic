// Unit tests for c03-evidence.mjs (AH-C2 criterion 3 emitter). FIXTURE_TESTED only: every number, SHA and name below is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateRecord } from './ah-c2-evidence-record.mjs';
import { buildEvidence, rowContext, main, DATABASES } from './c03-evidence.mjs';

const MANIFEST = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
const ctx = rowContext(MANIFEST);
const NOW = new Date('2026-12-28T12:00:00Z');
const SHA = (s) => 'abcdef0123456789abcdef0123456789abcdef01'.slice(0, 39) + s;
const db = (name, i) => ({ name, view: 'all', grants: 26, denials: 123 + i, failures: 0, skipped: 0, measuredAtUtc: `2026-12-28T0${i + 6}:00:00Z` });
const good = () => ({
  databases: DATABASES.map((n, i) => db(n, i)),
  meta: {
    environment: 'TEST',
    shaSet: Object.fromEntries(ctx.repos.map((r, i) => [r, SHA(String(i))])),
    verifiers: [{ agent: 'deepseek', session: 'deepseek-ahc2-c03-verifier-20261231' }, { agent: 'kimi', session: 'kimi-ahc2-c03-verifier-20261231' }],
  },
});
const build = (input, extra = {}) => buildEvidence(input, { now: NOW, ctx, heads: { ...good().meta.shaSet }, ...extra });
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
  ['stale 73h', (x) => { x.databases[0].measuredAtUtc = '2026-12-25T10:00:00Z'; }, ['STALE_TIMESTAMP']],
  ['no verifiers', (x) => { delete x.meta.verifiers; }, ['VERIFIERS_MISSING']],
  ['one verifier', (x) => { x.meta.verifiers.pop(); }, ['VERIFIERS_MISSING']],
  ['same-family verifiers', (x) => { x.meta.verifiers = [{ agent: 'deepseek', session: 'a' }, { agent: 'deepseek', session: 'b' }]; }, ['VERIFIERS_NOT_FOREIGN']],
  ['claude verifier (author family)', (x) => { x.meta.verifiers[0] = { agent: 'claude-x', session: 'c' }; }, ['VERIFIERS_NOT_FOREIGN']],
  ['verifier without session', (x) => { x.meta.verifiers[0] = { agent: 'deepseek' }; }, ['VERIFIERS_MISSING']],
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
  const x = good(); x.databases[0].denials = 500;
  assert.equal(build(x).evidence.measured.denials_per_database_min, 124);
});

test('CLI: writes once, refuses overwrite and missing files, writes nothing on refusal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c03-'));
  try {
    const run = (argv) => { const o = []; const e = []; const c = main(argv, { out: (s) => o.push(s), err: (s) => e.push(s) }); return { c, o: o.join(''), e: e.join('') }; };
    const input = good();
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
    assert.equal(run([]).c, 2);
  } finally { delete process.env.KIORLY_C03_EVIDENCE_TEST; rmSync(dir, { recursive: true, force: true }); }
});
