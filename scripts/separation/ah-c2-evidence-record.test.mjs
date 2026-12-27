// Tests for the AH-C2 evidence record format and fail-closed registration (V22.5 CP-22). FIXTURE_TESTED, synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateRecord, registerRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';
import { evaluate, sha256Hex } from './ah-c2-verify.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'ah-c2-evidence-record.mjs');
const manifest = () => JSON.parse(readFileSync(join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8'));
const sha = (n) => String(n).repeat(40).slice(0, 40);

function good(m, id = 1) {
  const row = m.rows.find((r) => r.id === id);
  const measured = {}; for (const c of row.threshold.checks) measured[c.metric] = c.value;
  const shaSet = {}; for (const r of row.applicableRepos) shaSet[r] = sha(1);
  return { criterion: id, kind: row.requiredEvidenceKinds[0], environment: row.allowedEnvironments[0], command: 'node synthetic-check.mjs', expected: 'ok 3/3', actual: 'ok 3/3', skipped: 0, measured, shaSet, executedAtUtc: '2026-12-28T10:00:00Z', validUntilUtc: '2026-12-31T10:00:00Z' };
}
const bytes = (o) => Buffer.from(JSON.stringify(o));

test('a good record validates and registers with its sha256', () => {
  const m = manifest(); const rec = good(m);
  assert.deepEqual(validateRecord(rec), []);
  const res = registerRecord({ manifest: m, recordBytes: bytes(rec), recordFile: 'evidence/c01.json' });
  assert.equal(res.ok, true, res.errors.join(';'));
  assert.equal(res.ref.sha256, sha256Hex(bytes(rec)));
  assert.equal(res.manifest.rows[0].evidence.length, 1);
  assert.equal(m.rows[0].evidence.length, 0, 'input manifest is not mutated');
});

const NEG = {
  'unknown key': (r) => ({ ...r, extra: 1 }),
  'missing key': (r) => { const { command, ...x } = r; return x; },
  'criterion 15': (r) => ({ ...r, criterion: 15 }),
  'skipped > 0': (r) => ({ ...r, skipped: 1 }),
  'skipped missing type': (r) => ({ ...r, skipped: '0' }),
  'actual differs': (r) => ({ ...r, actual: 'ok 2/3' }),
  'mock kind': (r) => ({ ...r, kind: 'MOCK' }),
  'mockOnly': (r) => ({ ...r, mockOnly: true }),
  'bad sha': (r) => ({ ...r, shaSet: { clinic: 'abc' } }),
  'non-number metric': (r) => ({ ...r, measured: { x: '1' } }),
  'bad timestamp': (r) => ({ ...r, executedAtUtc: '2026-12-28 10:00' }),
  'expiry before start': (r) => ({ ...r, validUntilUtc: '2026-12-27T10:00:00Z' }),
  'credential-looking': (r) => ({ ...r, notes: 'password=hunter2hunter2' }),
  'connection string': (r) => ({ ...r, notes: 'postgresql://app:pw123456@host/db' }),
};
for (const [name, mut] of Object.entries(NEG)) {
  test(`validateRecord refuses: ${name}`, () => assert.ok(validateRecord(mut(good(manifest()))).length > 0));
}

test('row cross-checks refuse wrong environment, kind, missing metric and missing repo sha', () => {
  const m = manifest();
  assert.ok(checkAgainstRow({ ...good(m), environment: 'LOCAL' }, m).errs.some((e) => /TEST output/.test(e)));
  assert.ok(checkAgainstRow({ ...good(m), kind: 'FIXTURE_TESTED' }, m).errs.some((e) => /not accepted/.test(e)));
  assert.ok(checkAgainstRow({ ...good(m), measured: { other: 1 } }, m).errs.some((e) => /missing from measured/.test(e)));
  const g = good(m); delete g.shaSet.clinic;
  assert.ok(checkAgainstRow(g, m).errs.some((e) => /lacks applicable repo/.test(e)));
});

test('register refuses path escape, absolute path, invalid manifest and a different hash for the same file', () => {
  const m = manifest(); const rec = good(m);
  for (const f of ['../x.json', '/abs/x.json', '']) assert.equal(registerRecord({ manifest: m, recordBytes: bytes(rec), recordFile: f }).ok, false);
  assert.equal(registerRecord({ manifest: { ...m, rows: [] }, recordBytes: bytes(rec), recordFile: 'a.json' }).ok, false);
  const first = registerRecord({ manifest: m, recordBytes: bytes(rec), recordFile: 'a.json' });
  const again = registerRecord({ manifest: first.manifest, recordBytes: bytes(rec), recordFile: 'a.json' });
  assert.equal(again.ok, true); assert.equal(again.unchanged, true);
  const changed = registerRecord({ manifest: first.manifest, recordBytes: bytes({ ...rec, runId: 'r2' }), recordFile: 'a.json' });
  assert.equal(changed.ok, false); assert.match(changed.errors[0], /never rewrite evidence/);
  assert.equal(registerRecord({ manifest: m, recordBytes: Buffer.from('nope'), recordFile: 'a.json' }).ok, false);
});

test('registering evidence alone never makes a row MET (verifier stays fail closed: no verifier, no review)', () => {
  const m = manifest(); const rec = good(m);
  const res = registerRecord({ manifest: m, recordBytes: bytes(rec), recordFile: 'a.json' });
  const rep = evaluate(res.manifest, { now: '2026-12-28T12:00:00Z', readEvidence: () => bytes(rec) });
  assert.notEqual(rep.rows.find((r) => r.id === 1)?.state, 'MET');
  assert.notEqual(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
});

test('CLI: check ok, register dry-run leaves the manifest, --write updates it, refusal exits 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c2rec-'));
  try {
    const m = manifest(); mkdirSync(join(dir, 'ev'));
    const mp = join(dir, 'manifest.json'); writeFileSync(mp, JSON.stringify(m));
    const rp = join(dir, 'ev', 'c01.json'); writeFileSync(rp, JSON.stringify(good(m)));
    const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a, '--manifest', mp], { encoding: 'utf8' });
    assert.equal(run('check', rp).status, 0);
    const dry = run('register', rp); assert.equal(dry.status, 0);
    assert.equal(JSON.parse(readFileSync(mp, 'utf8')).rows[0].evidence.length, 0);
    assert.equal(run('register', rp, '--write').status, 0);
    assert.equal(JSON.parse(readFileSync(mp, 'utf8')).rows[0].evidence[0].file, 'ev/c01.json');
    const bad = join(dir, 'ev', 'bad.json'); writeFileSync(bad, JSON.stringify({ ...good(m), skipped: 2 }));
    const r = run('register', bad, '--write'); assert.equal(r.status, 2); assert.match(r.stderr, /REFUSED/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
