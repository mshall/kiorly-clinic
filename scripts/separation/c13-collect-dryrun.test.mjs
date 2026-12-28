// C13 collect DRY RUN on SYNTHETIC fixtures (no TEST, no database, no network). Chain: results.json -> restore-gate -> restore-evidence (with heads).
// One positive fixture proves the chain can emit; every missing-evidence case below must REFUSE and, through main(), write no file.
// This proves the tools fail closed. It is not C13 evidence and says nothing about the real dumps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REQUIRED_DATABASES } from './restore-gate.mjs';
import { buildEvidence, rowContext, main } from './restore-evidence.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
const ctx = rowContext(manifest);
const NOW = new Date('2026-12-30T12:00:00Z');
const HEADS = { clinic: 'a1'.repeat(20), marketplace: 'b2'.repeat(20), 'provider-services': 'c3'.repeat(20) };
const db = (name) => ({
  name, dumpKind: 'daily-uploaded', dumpSha256: 'd4'.repeat(32), objectRef: `synthetic/${name}/daily.sql.gz`, measuredAtUtc: '2026-12-30T10:00:00Z', skipped: 0, rtoSeconds: 12.5,
  checks: Array.from({ length: 7 }, (_, i) => ({ name: `c${i}`, ok: true })), tables: { dump: 10, restored: 10 }, rows: { dump: 100, restored: 100 }, md5: { checked: 10, equal: 10 },
});
const good = () => ({ databases: REQUIRED_DATABASES.map(db), rollback: { method: 'freeze-and-replay', injectedWrites: 10, lost: 0, duplicated: 0 }, meta: { environment: 'TEST', shaSet: { ...HEADS } } });
const run = (input, heads = HEADS) => buildEvidence(input, { now: NOW, ctx, heads });
const codes = (r) => (r.ok ? [] : r.refusals.map((x) => x.code));

test('positive fixture: the chain emits evidence with 3 databases and the worst RTO, never a MET word', () => {
  const r = run(good());
  assert.equal(r.ok, true);
  assert.deepEqual(r.evidence.measured, { databases_equal: 3, restore_rto_seconds: 12.5 });
  assert.ok(!JSON.stringify(r.evidence).includes('"MET"'));
});

const cases = [
  ['a database is missing', (x) => { x.databases.pop(); }, 'GATE_NOT_PASS_SCOPE'],
  ['no databases at all', (x) => { x.databases = []; }, 'GATE_NOT_PASS_SCOPE'],
  ['an on-demand dump instead of the daily upload', (x) => { x.databases[1].dumpKind = 'on-demand'; }, 'DATABASES_NOT_EQUAL'],
  ['md5 missing', (x) => { delete x.databases[0].md5; }, 'GATE_NOT_PASS_SCOPE'],
  ['md5 covers fewer tables than the dump', (x) => { x.databases[2].md5 = { checked: 9, equal: 9 }; }, 'GATE_NOT_PASS_SCOPE'],
  ['one md5 differs', (x) => { x.databases[0].md5.equal = 9; }, 'GATE_NOT_PASS_SCOPE'],
  ['md5 checked zero (restore-verify without digests)', (x) => { x.databases[0].md5 = { checked: 0, equal: 0 }; }, 'GATE_NOT_PASS_SCOPE'],
  ['dump hash missing', (x) => { delete x.databases[0].dumpSha256; }, 'GATE_NOT_PASS_SCOPE'],
  ['objectRef missing', (x) => { delete x.databases[1].objectRef; }, 'OBJECT_REF_MISSING'],
  ['rto missing', (x) => { delete x.databases[0].rtoSeconds; }, 'RTO_MISSING'],
  ['rto over the limit', (x) => { x.databases[0].rtoSeconds = 301; }, 'RTO_OVER_LIMIT'],
  ['a step skipped', (x) => { x.databases[0].skipped = 1; }, 'SKIPPED'],
  ['rollback rehearsal absent', (x) => { delete x.rollback; }, 'GATE_NOT_PASS_SCOPE'],
  ['rollback without injected writes', (x) => { x.rollback.injectedWrites = 0; }, 'GATE_NOT_PASS_SCOPE'],
  ['rollback lost a row', (x) => { x.rollback.lost = 1; }, 'GATE_NOT_PASS_SCOPE'],
  ['rollback duplicated a row', (x) => { x.rollback.duplicated = 1; }, 'GATE_NOT_PASS_SCOPE'],
  ['meta absent', (x) => { delete x.meta; }, 'META_MISSING'],
  ['environment is not TEST', (x) => { x.meta.environment = 'LIVE'; }, 'ENV_NOT_TEST'],
  ['typed execution time', (x) => { x.meta.executedAtUtc = '2026-12-30T11:00:00Z'; }, 'TYPED_TIME'],
  ['measurement time missing', (x) => { delete x.databases[0].measuredAtUtc; }, 'BAD_TIMESTAMP'],
  ['measurement in the future', (x) => { x.databases[0].measuredAtUtc = '2026-12-31T10:00:00Z'; }, 'FUTURE_TIMESTAMP'],
  ['measurement older than the freshness window', (x) => { x.databases[0].measuredAtUtc = '2026-12-01T10:00:00Z'; }, 'STALE_TIMESTAMP'],
  ['shaSet missing a repo', (x) => { delete x.meta.shaSet.marketplace; }, 'SHASET_INVALID'],
  ['shaSet placeholder', (x) => { x.meta.shaSet.clinic = 'f'.repeat(40); }, 'SHASET_INVALID'],
  ['shaSet differs from the supplied head', (x) => { x.meta.shaSet.clinic = 'e5'.repeat(20); }, 'SHASET_MISMATCH'],
  ['shaSet with an extra repo', (x) => { x.meta.shaSet['backend-components'] = 'e5'.repeat(20); }, 'SHASET_EXTRA'],
  ['kiorly_platform alias instead of platform', (x) => { x.databases[0].name = 'kiorly_platform'; }, 'UNKNOWN_DATABASE'],
];
for (const [name, mutate, code] of cases) {
  test(`fails closed: ${name}`, () => {
    const x = good(); mutate(x);
    const r = run(x);
    assert.equal(r.ok, false, 'must refuse');
    assert.ok(codes(r).includes(code), `${code} in ${codes(r).join(',')}`);
  });
}

test('fails closed: no heads, null heads (the manifest today), and a placeholder head', () => {
  assert.ok(codes(run(good(), null)).includes('HEADS_REQUIRED'));
  assert.ok(codes(run(good(), { clinic: null, marketplace: null, 'provider-services': null })).includes('HEADS_INVALID'));
  assert.ok(codes(run(good(), { ...HEADS, clinic: '0'.repeat(40) })).includes('HEADS_INVALID'));
});

test('CLI: every refusal writes no file; the positive fixture writes once and refuses to overwrite', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c13d-'));
  const w = (n, v) => { const p = join(dir, n); writeFileSync(p, JSON.stringify(v)); return p; };
  const io = { out: () => {}, err: () => {} };
  const heads = w('heads.json', HEADS);
  const bad = good(); bad.databases.pop();
  const out = join(dir, 'c13.json');
  const prev = process.env.KIORLY_RESTORE_EVIDENCE_TEST; process.env.KIORLY_RESTORE_EVIDENCE_TEST = '1';
  try {
    assert.equal(main(['--results', w('bad.json', bad), '--heads', heads, '--out', out, '--now', NOW.toISOString()], io), 1);
    assert.equal(existsSync(out), false);
    const nullHeads = w('null.json', { clinic: null, marketplace: null, 'provider-services': null });
    assert.equal(main(['--results', w('good.json', good()), '--heads', nullHeads, '--out', out, '--now', NOW.toISOString()], io), 1);
    assert.equal(existsSync(out), false);
    assert.equal(main(['--results', join(dir, 'good.json'), '--heads', heads, '--out', out, '--now', NOW.toISOString()], io), 0);
    assert.equal(main(['--results', join(dir, 'good.json'), '--heads', heads, '--out', out, '--now', NOW.toISOString()], io), 1);
    assert.equal(main(['--results', join(dir, 'good.json'), '--out', out], io), 2);
  } finally { if (prev === undefined) delete process.env.KIORLY_RESTORE_EVIDENCE_TEST; else process.env.KIORLY_RESTORE_EVIDENCE_TEST = prev; }
});
