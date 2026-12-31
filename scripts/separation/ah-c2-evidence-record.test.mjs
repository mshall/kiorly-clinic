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
const NOW = new Date('2026-12-28T12:00:00Z');
// The tests describe the PRE-registration manifest shape (candidate shas unset, no evidence refs). The real manifest is read for its rows
// and thresholds, then normalised to that shape, so the tests do not change meaning when H0 sets candidate.repos.*.sha or registers evidence.
const normalisePreH0 = (m) => {
  const c = structuredClone(m);
  for (const r of Object.values(c.candidate?.repos ?? {})) r.sha = null;
  for (const row of c.rows) row.evidence = [];
  return c;
};
const manifest = () => normalisePreH0(JSON.parse(readFileSync(join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8')));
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
  const res = registerRecord({ manifest: m, recordBytes: bytes(rec), recordFile: 'evidence/c01.json', now: NOW });
  assert.equal(res.ok, true, res.errors.join(';'));
  assert.equal(res.ref.sha256, sha256Hex(bytes(rec)));
  assert.equal(res.manifest.rows[0].evidence.length, 1);
  assert.equal(m.rows[0].evidence.length, 0, 'input manifest is not mutated');
});

const NEG = {
  'unknown key': [(r) => ({ ...r, extra: 1 }), /unknown key "extra"/],
  'missing key': [(r) => { const { command, ...x } = r; return x; }, /missing key "command"/],
  'criterion 15': [(r) => ({ ...r, criterion: 15 }), /criterion must be an integer 1\.\.14/],
  'skipped > 0': [(r) => ({ ...r, skipped: 1 }), /1 skipped step/],
  'skipped wrong type': [(r) => ({ ...r, skipped: '0' }), /skipped must be a non-negative integer/],
  'actual differs': [(r) => ({ ...r, actual: 'ok 2/3' }), /actual differs from expected/],
  'mock kind': [(r) => ({ ...r, kind: 'MOCK' }), /mock-only evidence/],
  'mockOnly': [(r) => ({ ...r, mockOnly: true }), /mock-only evidence/],
  'bad sha': [(r) => ({ ...r, shaSet: { clinic: 'abc' } }), /shaSet\.clinic must be 40 lowercase hex/],
  'non-number metric': [(r) => ({ ...r, measured: { x: '1' } }), /measured\.x must be a finite number/],
  'bad timestamp': [(r) => ({ ...r, executedAtUtc: '2026-12-28 10:00' }), /executedAtUtc must be an ISO UTC/],
  'expiry before start': [(r) => ({ ...r, validUntilUtc: '2026-12-27T10:00:00Z' }), /validUntilUtc must be after/],
  'password assignment': [(r) => ({ ...r, notes: 'password=hunter2hunter2' }), /credential-looking/],
  'connection string': [(r) => ({ ...r, notes: 'postgresql://app:pw123456@host/db' }), /credential-looking/],
  'bearer header': [(r) => ({ ...r, notes: 'Authorization: Bearer abc.def.ghi' }), /credential-looking/],
  'token flag': [(r) => ({ ...r, command: 'tool --token abc123' }), /credential-looking/],
  'github token': [(r) => ({ ...r, notes: 'ghp_' + 'a'.repeat(30) }), /credential-looking/],
  'json-quoted password': [(r) => ({ ...r, notes: '"password": "hunter2hunter2"' }), /credential-looking/],
  'password is': [(r) => ({ ...r, notes: 'password is hunter2hunter2' }), /credential-looking/],
  'aws secret env': [(r) => ({ ...r, notes: 'AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG' }), /credential-looking/],
  'bare bearer': [(r) => ({ ...r, notes: 'bearer ' + 'a'.repeat(20) }), /credential-looking/],
  'jwt': [(r) => ({ ...r, notes: 'eyJ' + 'a'.repeat(12) + '.' + 'b'.repeat(12) + '.c' }), /credential-looking/],
  'github fine-grained': [(r) => ({ ...r, notes: 'github' + '_pat_' + 'a'.repeat(30) }), /credential-looking/],
  'stripe live': [(r) => ({ ...r, notes: 'sk' + '_live_' + 'a'.repeat(24) }), /credential-looking/],
  'slack bot': [(r) => ({ ...r, notes: 'xox' + 'b-' + '1234567890-1234567890-abcdef' }), /credential-looking/],
  'temporary aws key': [(r) => ({ ...r, notes: 'ASIA' + 'A'.repeat(16) }), /credential-looking/],
  'mysql url': [(r) => ({ ...r, notes: 'mysql://root:rootpw@host/db' }), /credential-looking/],
  'redis url': [(r) => ({ ...r, notes: 'redis://:redispass@host:6379/0' }), /credential-looking/],
  'pgp private key': [(r) => ({ ...r, notes: '-----BEGIN PGP PRIVATE KEY BLOCK-----' }), /credential-looking/],
  'short password value': [(r) => ({ ...r, notes: 'password=abc' }), /credential-looking/],
  'npm token': [(r) => ({ ...r, notes: 'npm' + '_' + 'a'.repeat(36) }), /credential-looking/],
  'google api key': [(r) => ({ ...r, notes: 'AIza' + 'a'.repeat(35) }), /credential-looking/],
  'anthropic key': [(r) => ({ ...r, notes: 'sk-ant' + '-api03-' + 'a'.repeat(20) }), /credential-looking/],
  'session cookie': [(r) => ({ ...r, notes: 'Cookie: session=abcdef123456' }), /credential-looking/],
  'bare aws secret': [(r) => ({ ...r, notes: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' }), /credential-looking/],
  'impossible date': [(r) => ({ ...r, executedAtUtc: '2026-02-30T10:00:00Z' }), /executedAtUtc must be an ISO UTC/],
  'hour 24': [(r) => ({ ...r, executedAtUtc: '2026-12-28T24:00:00Z' }), /executedAtUtc must be an ISO UTC/],
};
for (const [name, [mut, re]] of Object.entries(NEG)) {
  test(`validateRecord refuses: ${name}`, () => {
    const errs = validateRecord(mut(good(manifest())));
    assert.ok(errs.some((e) => re.test(e)), `want ${re}, got ${JSON.stringify(errs)}`);
  });
}

test('registration enforces the row threshold op and value (specific reason)', () => {
  const m = manifest(); const g = good(m);
  const metric = m.rows[0].threshold.checks[0];
  const res = registerRecord({ manifest: m, recordBytes: bytes({ ...g, measured: { ...g.measured, [metric.metric]: metric.value + 5 } }), recordFile: 'a.json', now: NOW });
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes(`threshold not met: ${metric.metric} ${metric.value + 5} fails ${metric.op} ${metric.value}`)), res.errors.join(';'));
  const m3 = manifest(); const r3 = good(m3, 3); r3.measured.denials_per_database_min = 122;
  const res3 = registerRecord({ manifest: m3, recordBytes: bytes(r3), recordFile: 'b.json', now: NOW });
  assert.ok(res3.errors.some((e) => /denials_per_database_min 122 fails >= 123/.test(e)), res3.errors.join(';'));
});

test('registration refuses expired, future and non-candidate evidence', () => {
  const m = manifest(); const g = good(m);
  const exp = registerRecord({ manifest: m, recordBytes: bytes(g), recordFile: 'a.json', now: new Date('2027-01-05T00:00:00Z') });
  assert.ok(exp.errors.some((e) => /already expired/.test(e)));
  const fut = registerRecord({ manifest: m, recordBytes: bytes(g), recordFile: 'a.json', now: new Date('2026-12-27T00:00:00Z') });
  assert.ok(fut.errors.some((e) => /in the future/.test(e)));
  m.candidate.repos.clinic.sha = sha(2);
  const cand = registerRecord({ manifest: m, recordBytes: bytes(g), recordFile: 'a.json', now: NOW });
  assert.ok(cand.errors.some((e) => /shaSet\.clinic differs from the candidate head/.test(e)), cand.errors.join(';'));
});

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
  for (const f of ['../x.json', '/abs/x.json', '']) assert.equal(registerRecord({ manifest: m, recordBytes: bytes(rec), recordFile: f, now: NOW }).ok, false);
  assert.equal(registerRecord({ manifest: { ...m, rows: [] }, recordBytes: bytes(rec), recordFile: 'a.json', now: NOW }).ok, false);
  const first = registerRecord({ manifest: m, recordBytes: bytes(rec), recordFile: 'a.json', now: NOW });
  const again = registerRecord({ manifest: first.manifest, recordBytes: bytes(rec), recordFile: 'a.json', now: NOW });
  assert.equal(again.ok, true); assert.equal(again.unchanged, true);
  const changed = registerRecord({ manifest: first.manifest, recordBytes: bytes({ ...rec, runId: 'r2' }), recordFile: 'a.json', now: NOW });
  assert.equal(changed.ok, false); assert.match(changed.errors[0], /never rewrite evidence/);
  assert.equal(registerRecord({ manifest: m, recordBytes: Buffer.from('nope'), recordFile: 'a.json', now: NOW }).ok, false);
});

test('registering evidence alone never makes a row MET (verifier stays fail closed: no verifier, no review)', () => {
  const m = manifest(); const rec = good(m);
  const res = registerRecord({ manifest: m, recordBytes: bytes(rec), recordFile: 'a.json', now: NOW });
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
    const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a, '--manifest', mp, '--now', '2026-12-28T12:00:00Z'], { encoding: 'utf8' });
    assert.equal(run('check', rp).status, 0);
    const dry = run('register', rp); assert.equal(dry.status, 0);
    assert.equal(JSON.parse(readFileSync(mp, 'utf8')).rows[0].evidence.length, 0);
    assert.equal(run('register', rp, '--write').status, 0);
    assert.equal(JSON.parse(readFileSync(mp, 'utf8')).rows[0].evidence[0].file, 'ev/c01.json');
    const bad = join(dir, 'ev', 'bad.json'); writeFileSync(bad, JSON.stringify({ ...good(m), skipped: 2 }));
    const r = run('register', bad, '--write'); assert.equal(r.status, 2); assert.match(r.stderr, /REFUSED/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('DEPLOYED kind is accepted where the row lists it (row 11)', () => {
  const m = manifest(); const r = good(m, 11);
  assert.ok(m.rows.find((x) => x.id === 11).requiredEvidenceKinds.includes('DEPLOYED'));
  assert.deepEqual(validateRecord({ ...r, kind: 'DEPLOYED' }), []);
});

test('one evidence file backs one row: same path on another row is refused (B-1), even with identical bytes', () => {
  const m = manifest(); const r1 = good(m, 1); const r2 = good(m, 2);
  const first = registerRecord({ manifest: m, recordBytes: bytes(r1), recordFile: 'evidence/shared.json', now: NOW });
  assert.equal(first.ok, true, first.errors.join(';'));
  const second = registerRecord({ manifest: first.manifest, recordBytes: bytes(r2), recordFile: 'evidence/shared.json', now: NOW });
  assert.equal(second.ok, false);
  assert.match(second.errors[0], /already registered on row 1/);
});

test('CLI refuses malformed options and directories with exit 2 and never falls back to the default manifest', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c2rec2-'));
  try {
    const m = manifest(); const mp = join(dir, 'manifest.json'); writeFileSync(mp, JSON.stringify(m));
    const rp = join(dir, 'c01.json'); writeFileSync(rp, JSON.stringify(good(m)));
    const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });
    assert.equal(run('register', rp, `--manifest=${mp}`).status, 2);
    assert.equal(run('register', rp, '--manifest').status, 2);
    assert.equal(run('register', rp, '--manifest', mp, '--bogus').status, 2);
    assert.equal(run('check', rp, '--manifest', mp, '--write').status, 2);
    assert.equal(run('check', dir, '--manifest', mp).status, 2);
    assert.equal(run('check', rp, '--manifest', mp, '--now', 'garbage').status, 2);
    assert.equal(run('check', rp, '--manifest', mp, '--now', '2026-12-28T12:00:00Z').status, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('placeholders and git SHAs are not credentials (no false positive)', () => {
  const r = good(manifest());
  assert.deepEqual(validateRecord({ ...r, command: 'curl -H "Authorization: Bearer $TOKEN" --token ${TOKEN}' }), []);
  assert.deepEqual(validateRecord({ ...r, notes: 'head ' + sha(3) + ' ok' }), []);
});

test('pure API: invalid now fails closed (Kimi 1)', () => {
  const m = manifest(); const rec = bytes(good(m));
  for (const bad of [new Date('garbage'), 'x', null, 5]) {
    const res = registerRecord({ manifest: m, recordBytes: rec, recordFile: 'a.json', now: bad });
    assert.equal(res.ok, false); assert.match(res.errors[0], /now must be a valid Date/);
  }
  const expired = bytes({ ...good(m), executedAtUtc: '2020-01-01T00:00:00Z', validUntilUtc: '2020-01-02T00:00:00Z' });
  assert.equal(registerRecord({ manifest: m, recordBytes: expired, recordFile: 'a.json', now: new Date('garbage') }).ok, false);
});

test('pure API: recordFile is normalised, so ./ev.json is the same file as ev.json (Kimi 2) and case differences collide', () => {
  const m = manifest(); const rec = bytes(good(m));
  const a = registerRecord({ manifest: m, recordBytes: rec, recordFile: 'ev.json', now: NOW });
  const b = registerRecord({ manifest: a.manifest, recordBytes: rec, recordFile: './ev.json', now: NOW });
  assert.equal(b.ok, true); assert.equal(b.unchanged, true); assert.deepEqual(b.manifest.rows[0].evidence.map((e) => e.file), ['ev.json']);
  const c = registerRecord({ manifest: a.manifest, recordBytes: bytes({ ...good(m), runId: 'r2' }), recordFile: 'EV.json', now: NOW });
  assert.equal(c.ok, false); assert.match(c.errors[0], /different sha256/);
  const d = registerRecord({ manifest: a.manifest, recordBytes: bytes(good(m, 2)), recordFile: './Ev.JSON', now: NOW });
  assert.equal(d.ok, false); assert.match(d.errors[0], /already registered on row 1/);
  for (const f of ['a/../../x.json', '.', 'dir/', './']) assert.equal(registerRecord({ manifest: m, recordBytes: rec, recordFile: f, now: NOW }).ok, false, f);
});
