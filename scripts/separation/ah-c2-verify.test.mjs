// Tests for the AH-C2 closure verifier (criterion 15, W644). Written first (red), then the verifier (green).
// FIXTURE_TESTED only: synthetic fixtures, no network, no AWS, no database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, cpSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as verifier from './ah-c2-verify.mjs';
import { buildPositive, evaluateFixture, NEGATIVES, EXTRA_NEGATIVES, EVIDENCE_NEGATIVES, buildSameFamilyRisk2, runBattery } from './ah-c2-verify.fixtures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, 'ah-c2-verify.mjs');
const MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const NOW = '2026-12-28T00:00:00Z';

const rowOf = (report, id) => report.rows.find((r) => r.id === id);
const codes = (row) => row.reasons.map((r) => r.code);

// ---- T15a: positive fixture and the 8 negative fixtures
test('positive fixture: 14 of 14 MET and criterion 15 only ELIGIBLE_FOR_FOUNDER_SIGNATURE (exit 0)', () => {
  const rep = evaluateFixture(verifier, buildPositive());
  assert.equal(rep.summary.metOf14, 14, JSON.stringify(rep.rows.filter((r) => r.state !== 'MET').map((r) => [r.id, r.state, codes(r)])));
  assert.equal(rowOf(rep, 15).state, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
  assert.equal(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
  assert.equal(rep.exitCode, 0);
});

test('exactly 8 named negative fixtures exist', () => assert.equal(NEGATIVES.length, 8));

for (const neg of [...NEGATIVES, ...EXTRA_NEGATIVES, ...EVIDENCE_NEGATIVES]) {
  test(`negative fixture ${neg.name}: red with ${neg.code} on criterion ${neg.row}`, () => {
    const rep = evaluateFixture(verifier, neg.build());
    assert.notEqual(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
    assert.equal(rep.exitCode, neg.exitCode ?? 1);
    if (neg.exitCode === 2) return;
    const row = rowOf(rep, neg.row);
    assert.notEqual(row.state, 'MET');
    assert.ok(codes(row).includes(neg.code), `want ${neg.code}, got ${codes(row)}`);
  });
}

// ---- derived reduced independence (review PR 750)
test('same-family verifier at risk 2 is labelled SAME_FAMILY_REDUCED_INDEPENDENCE from the data, manifest boolean false', () => {
  const ctx = buildSameFamilyRisk2();
  assert.equal(ctx.manifest.rows.find((r) => r.id === 4).reducedIndependence, false);
  const row = rowOf(evaluateFixture(verifier, ctx), 4);
  assert.equal(row.state, 'MET');
  assert.equal(row.reducedIndependenceDerived, true);
  assert.ok(codes(row).includes('SAME_FAMILY_REDUCED_INDEPENDENCE'));
});
test('a foreign-family verifier set carries no reduced-independence label', () => {
  const rep = evaluateFixture(verifier, buildPositive());
  for (const r of rep.rows) assert.ok(!codes(r).includes('SAME_FAMILY_REDUCED_INDEPENDENCE'), `row ${r.id}`);
});

// ---- T15b: calibration on the real manifest as committed today
test('calibration: real manifest reports 0 of 14 MET, criterion 10 and 15 no evidence, exit 1', () => {
  const res = spawnSync(process.execPath, [SRC, '--manifest', MANIFEST, '--now', NOW, '--json'], { encoding: 'utf8' });
  assert.equal(res.status, 1, res.stderr);
  const rep = JSON.parse(res.stdout);
  assert.equal(rep.summary.metOf14, 0);
  assert.equal(rep.verdict, 'NO_GO');
  assert.equal(rep.rows.length, 15);
  for (let id = 1; id <= 14; id += 1) assert.notEqual(rowOf(rep, id).state, 'MET');
  assert.equal(rowOf(rep, 10).planState, 'NO_EVIDENCE');
  assert.ok(codes(rowOf(rep, 10)).includes('NO_EVIDENCE'));
  assert.ok(codes(rowOf(rep, 15)).includes('NO_EVIDENCE'));
  const partial = rep.rows.filter((r) => r.id <= 14 && r.planState === 'PARTIAL').length;
  assert.equal(partial, 13);
  assert.match(rep.manifestSha256, /^[0-9a-f]{64}$/);
});

test('calibration: a typed status in a manifest row is rejected (status is computed, never typed)', () => {
  const m = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  m.rows[0].status = 'MET';
  const dir = mkdtempSync(join(tmpdir(), 'w644-'));
  try {
    writeFileSync(join(dir, 'm.json'), JSON.stringify(m));
    const res = spawnSync(process.execPath, [SRC, '--manifest', join(dir, 'm.json'), '--now', NOW], { encoding: 'utf8' });
    assert.equal(res.status, 2);
    assert.match(res.stderr, /INVALID_MANIFEST/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('real manifest: 15 rows, ids 1..15, no status-like keys, risk floors respected', () => {
  const m = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  assert.deepEqual(m.rows.map((r) => r.id), Array.from({ length: 15 }, (_, i) => i + 1));
  assert.deepEqual(verifier.validateManifest(m), []);
  for (const r of m.rows) for (const k of ['status', 'state', 'declared', 'result', 'met']) assert.ok(!(k in r));
});

// ---- T15c: time injection (SIMULATED)
test('T15c SIMULATED: moving --now past maxEvidenceAgeHours makes every item STALE, no real wait', () => {
  const pos = buildPositive();
  const late = new Date(Date.parse(pos.now) + 80 * 3600 * 1000).toISOString();
  const rep = evaluateFixture(verifier, { ...pos, now: late });
  assert.equal(rep.summary.metOf14, 0);
  for (let id = 1; id <= 14; id += 1) assert.equal(rowOf(rep, id).state, 'STALE');
});

// ---- T15d: determinism (two runs byte-equal)
test('T15d: two runs on the same inputs produce byte-equal JSON', () => {
  const a = spawnSync(process.execPath, [SRC, '--manifest', MANIFEST, '--now', NOW, '--json'], { encoding: 'utf8' });
  const b = spawnSync(process.execPath, [SRC, '--manifest', MANIFEST, '--now', NOW, '--json'], { encoding: 'utf8' });
  assert.equal(a.stdout, b.stdout);
});

// ---- manifest validation is fail-closed
test('validation: weakening the verifier floor of a risk 4 row is INVALID', () => {
  const pos = buildPositive();
  const row = pos.manifest.rows.find((r) => r.id === 10);
  row.verifierRequirement = { minVerifiers: 1, minForeignFamily: 0 };
  assert.ok(verifier.validateManifest(pos.manifest).some((e) => /floor/.test(e)));
});
test('validation: 14 rows, duplicate id, unknown key, path escape are INVALID', () => {
  const base = () => buildPositive().manifest;
  let m = base(); m.rows.pop(); assert.ok(verifier.validateManifest(m).length > 0);
  m = base(); m.rows[1].id = 1; assert.ok(verifier.validateManifest(m).length > 0);
  m = base(); m.rows[0].extra = 1; assert.ok(verifier.validateManifest(m).length > 0);
  m = base(); m.rows[0].evidence = [{ file: '../x.json', sha256: 'a'.repeat(64) }];
  assert.ok(verifier.validateManifest(m).some((e) => /path/.test(e)));
});

// ---- offline guard
test('offline: the verifier source imports no network, process or write API', () => {
  const src = readFileSync(SRC, 'utf8');
  for (const bad of ['node:http', 'node:https', 'node:net', 'node:dns', 'node:child_process', 'node:tls', 'writeFile', 'appendFile', 'mkdir', 'unlinkSync', 'fetch(', 'XMLHttpRequest', 'process.env']) {
    assert.ok(!src.includes(bad), `forbidden token ${bad}`);
  }
});

test('self-test flag runs the battery and exits 0', () => {
  const res = spawnSync(process.execPath, [SRC, '--self-test'], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.match(res.stdout, /1 of 1 positive green, 8 of 8 negative red/);
});

// ---- battery on the real module is all green
test('battery: every check passes on the unmutated verifier', async () => {
  const results = await runBattery(verifier);
  assert.deepEqual(results.filter((r) => !r.ok), []);
});

// ---- mutants of the rule logic: each must be killed by the battery
const MUTANTS = [
  ['selfApproval', 'false'],
  ['sameFamily', 'false'],
  ['sameSession', 'false'],
  ['staleHead', 'false'],
  ['movedRemote', 'false'],
  ['skipped', 'false'],
  ['mockOnly', 'false'],
  ['noReview', 'false'],
  ['oldReviewHead', 'false'],
  ['expired', 'false'],
  ['row15deps', 'false'],
  ['hashMismatch', 'false'],
  ['reducedIndependence', 'false'],
  ['derivedReduced', 'false'],
];
// Statement-level mutants: the check body is replaced by nothing, so the evidence item is silently skipped.
const SKIP_MUTANTS = ['evidenceMissing', 'evidenceUnreadable'];
for (const [name, repl] of [...MUTANTS, ...SKIP_MUTANTS.map((n) => [n, ''])]) {
  test(`mutant ${name} is killed`, async () => {
    const src = readFileSync(SRC, 'utf8');
    const re = new RegExp(`/\\*mut:${name}:begin\\*/[\\s\\S]*?/\\*mut:${name}:end\\*/`, 'g');
    const hits = src.match(re) ?? [];
    assert.equal(hits.length, 1, `mutation point ${name} must exist exactly once`);
    const dir = mkdtempSync(join(tmpdir(), 'w644-mut-'));
    try {
      const file = join(dir, `mut-${name}.mjs`);
      // the mutant lives in a temp dir: point its sibling imports (class table, registration chain) at the real files
      const base = pathToFileURL(`${HERE}/`).href;
      writeFileSync(file, src.replace(re, repl).replace(/from '\.\/([^']+)'/g, (_m, f) => `from '${base}${f}'`));
      const mod = await import(pathToFileURL(file).href);
      const results = await runBattery(mod);
      assert.ok(results.some((r) => !r.ok), `mutant ${name} survived`);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

// ---- real manifest: criterion 4 evidence row (truthful, never MET without a fixed head and a bound verifier)
test('real manifest: criterion 4 attaches a hashed evidence file and is never MET while threshold, head and verifier are open', () => {
  // Q-1057: follow the manifest state. The pre-H0 negative case is kept on a copy of the real manifest with the candidate heads nulled (no
  // fixed head -> CANDIDATE_HEAD_UNSET, never MET). After H0 registered the heads, the real manifest is checked too: the evidence is
  // attached and hashed, and the CLI without verifier/remote-check inputs still refuses MET (REMOTE_HEAD_UNCHECKED, NO_REVIEW_RECORD).
  const real = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const registered = Object.values(real.candidate?.repos ?? {}).some((v) => v?.sha);
  const pre = structuredClone(real); for (const v of Object.values(pre.candidate.repos)) v.sha = null;
  const dir = mkdtempSync(join(tmpdir(), 'q1057-c4-'));
  try {
    // the evidence directory travels with the manifest copy (the verifier resolves evidence relative to the manifest's own directory)
    cpSync(join(HERE, '..', '..', '_docs', 'separation', 'evidence'), join(dir, 'evidence'), { recursive: true });
    const prePath = join(dir, 'pre.json'); writeFileSync(prePath, JSON.stringify(pre));
    const res = spawnSync(process.execPath, [SRC, '--manifest', prePath, '--now', '2026-12-27T16:00:00Z', '--json'], { encoding: 'utf8' });
    assert.equal(res.status, 1, res.stderr);
    const rep = JSON.parse(res.stdout);
    const c4 = rowOf(rep, 4);
    assert.notEqual(c4.state, 'MET');
    const cs = codes(c4);
    assert.ok(!cs.includes('NO_EVIDENCE') && !cs.includes('HASH_MISMATCH') && !cs.includes('EVIDENCE_FILE_MISSING'), cs.join(','));
    assert.ok(cs.includes('CANDIDATE_HEAD_UNSET'));
    assert.ok(cs.includes('NO_REVIEW_RECORD') && !cs.includes('NO_VERIFIER'), cs.join(','));
    assert.equal(rep.summary.metOf14, 0);
    if (registered) {
      const r1 = spawnSync(process.execPath, [SRC, '--manifest', MANIFEST, '--now', '2026-12-31T23:00:00Z', '--json'], { encoding: 'utf8' });
      assert.equal(r1.status, 1, r1.stderr);
      const rep1 = JSON.parse(r1.stdout); const c4r = rowOf(rep1, 4);
      assert.notEqual(c4r.state, 'MET');
      const csr = codes(c4r);
      assert.ok(!csr.includes('NO_EVIDENCE') && !csr.includes('HASH_MISMATCH') && !csr.includes('EVIDENCE_FILE_MISSING'), csr.join(','));
      assert.ok(csr.includes('REMOTE_HEAD_UNCHECKED'), csr.join(','));
      assert.ok(csr.includes('NO_REVIEW_RECORD'), csr.join(','));
      assert.equal(rep1.summary.metOf14, 0);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
