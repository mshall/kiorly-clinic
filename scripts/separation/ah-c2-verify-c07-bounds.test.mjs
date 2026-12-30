// Q-901 review round 2 (records 244 and 245 on Clinic PR 1084 at 2279ad39): written first (red).
//   M1  a deeply nested row 7 record crashed the verifier (RangeError, exit 1, no report): now a bounded, deterministic refusal, exit 2
//   L1  canonicalJson output is pinned (join(',') mutants survived)
//   L2  a non-LOCAL FIXTURE_TESTED supplement on row 7 is refused
//   L3  no record-supplied string reaches a verifier report reason
//   I1  the WRONG_CRITERION guard and the state vocabulary are pinned
// FIXTURE_TESTED only; nothing here is evidence of AH-C2 and no criterion becomes MET.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as verifier from './ah-c2-verify.mjs';
import * as prov from './ah-c2-record-provenance.mjs';
import * as recordTool from './ah-c2-evidence-record.mjs';
import { buildPositive, evaluateFixture, rewriteEvidence, GOOD_SCRATCH } from './ah-c2-verify.fixtures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, 'ah-c2-verify.mjs');
const MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const NOW = '2026-12-31T00:00:00Z';
const sha = (s) => createHash('sha256').update(s).digest('hex');
const rowOf = (rep, id) => rep.rows.find((r) => r.id === id);
const codes = (row) => row.reasons.map((r) => r.code);
const stampedBody = (extra = {}) => prov.stampRecord({ criterion: 7, kind: 'MEASURED', environment: 'LOCAL', measured: { a: 1 }, ...extra }, GOOD_SCRATCH);
// Re-stamp the positive row 7 record with extra content (a tool-written record, so the verdict stays MET when bounded).
const restampWith = (ctx, extra) => rewriteEvidence(ctx, 7, (e) => { const { provenance, ...b } = e; return prov.stampRecord({ ...b, ...extra }, GOOD_SCRATCH); });
const nest = (kind, depth) => (kind === 'array' ? `${'['.repeat(depth)}1${']'.repeat(depth)}` : `${'{"a":'.repeat(depth)}1${'}'.repeat(depth)}`);

// A scratch manifest directory whose row 7 evidence is `text` (valid provenance block shape, hash registered).
function withRecord(text, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'q901-bounds-'));
  try {
    const m = JSON.parse(readFileSync(MANIFEST, 'utf8'));
    mkdirSync(join(dir, 'evidence'));
    writeFileSync(join(dir, 'evidence', 'c7.json'), text);
    m.rows.find((r) => r.id === 7).evidence = [{ file: 'evidence/c7.json', sha256: sha(text) }];
    writeFileSync(join(dir, 'm.json'), JSON.stringify(m));
    return fn(join(dir, 'm.json'), dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const cli = (manifestPath, extra = []) => spawnSync(process.execPath, [SRC, '--manifest', manifestPath, '--json', '--now', NOW, ...extra], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
// Replace the row 7 evidence text verbatim (no JSON.stringify of the nested value) and re-register its hash.
function setRaw(ctx, id, text) {
  const row = ctx.manifest.rows.find((r) => r.id === id);
  ctx.files[row.evidence[0].file] = text; row.evidence[0].sha256 = sha(text);
  return ctx;
}
const recordWith = (notesText) => JSON.stringify(stampedBody()).replace(/\}$/, `,"notes":${notesText}}`);

// ---------------------------------------------------------------- M1: bounded canonicalisation, exit 2, never a crash
for (const kind of ['array', 'object']) {
  for (const depth of [5000, 200000]) {
    test(`M1: a row 7 record with a ${depth}-deep ${kind} in an unvalidated key is a clear refusal, exit 2, report printed, no crash`, () => {
      withRecord(recordWith(nest(kind, depth)), (mp) => {
        const res = cli(mp);
        assert.equal(res.status, 2, `${res.status} ${res.stderr.slice(0, 200)}`);
        assert.doesNotMatch(res.stderr, /RangeError|Maximum call stack|\n\s+at /);
        const rep = JSON.parse(res.stdout);
        const r7 = rowOf(rep, 7);
        assert.notEqual(r7.state, 'MET');
        assert.ok(codes(r7).includes('C07_RECORD_TOO_COMPLEX'), JSON.stringify(codes(r7)));
        assert.notEqual(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
        assert.equal(rep.rows.length, 15, 'all 15 rows are still reported');
        const again = cli(mp);
        assert.equal(again.stdout, res.stdout, 'identical output on the same input');
        assert.equal(again.status, 2);
      });
    });
  }
}

test('M1: the refusal message is a fixed string, and the code is in the C07 message table', () => {
  assert.equal(verifier.C07_MESSAGES.C07_RECORD_TOO_COMPLEX, 'row 7 evidence record is nested too deeply or is too large to canonicalise (limit 64 levels, 50000 values); it cannot be checked');
});

test('M1: bounds are exactly 64 levels and 50000 values; a record inside them is still stamped and MET', () => {
  assert.equal(prov.MAX_DEPTH, 64);
  assert.equal(prov.MAX_NODES, 50000);
  // record -> notes -> 61 nested arrays -> leaf: depth counts the record itself as level 1
  const at = (levels) => ({ notes: JSON.parse(nest('array', levels)) });
  assert.equal(prov.withinBounds(at(62)), true);
  assert.equal(prov.withinBounds(at(63)), false);
  assert.equal(prov.withinBounds({}), true);
  assert.equal(prov.withinBounds(1), true);
  const ctx = restampWith(buildPositive(), at(10));
  assert.equal(rowOf(evaluateFixture(verifier, ctx), 7).state, 'MET');
});

test('M1: wide records: 40000 values are fine and MET, 60000 values are refused deterministically (no crash)', () => {
  const okCtx = restampWith(buildPositive(), { notes: Array.from({ length: 40000 }, (_, i) => i) });
  assert.equal(rowOf(evaluateFixture(verifier, okCtx), 7).state, 'MET');
  const bad = setRaw(buildPositive(), 7, recordWith(JSON.stringify(Array.from({ length: 60000 }, (_, i) => i))));
  const r7 = rowOf(evaluateFixture(verifier, bad), 7);
  assert.notEqual(r7.state, 'MET'); assert.ok(codes(r7).includes('C07_RECORD_TOO_COMPLEX'));
  assert.equal(prov.withinBounds({ a: Array.from({ length: 49998 }, () => 0) }), true);
  assert.equal(prov.withinBounds({ a: Array.from({ length: 49999 }, () => 0) }), false);
});

test('M1: wide objects (many keys) are bounded the same way', () => {
  assert.equal(prov.withinBounds(Object.fromEntries(Array.from({ length: 49999 }, (_, i) => [`k${i}`, 0]))), true);
  assert.equal(prov.withinBounds(Object.fromEntries(Array.from({ length: 50000 }, (_, i) => [`k${i}`, 0]))), false);
});

test('M1: a cyclic object (not parseable from JSON, but reachable in-process) is refused, never an infinite loop or a crash', () => {
  const cyc = { criterion: 7, provenance: null, a: [] };
  cyc.a.push(cyc);
  assert.equal(prov.withinBounds(cyc), false);
  assert.deepEqual(prov.checkProvenance(cyc), { state: 'BLOCKED', code: 'C07_RECORD_TOO_COMPLEX' });
  assert.throws(() => prov.canonicalJson(cyc), { name: 'RangeError', message: 'record exceeds the canonicalisation bounds' });
  assert.throws(() => prov.bodyDigest(cyc), { name: 'RangeError', message: 'record exceeds the canonicalisation bounds' });
  assert.throws(() => prov.stampRecord(cyc, GOOD_SCRATCH), { name: 'RangeError', message: 'record exceeds the canonicalisation bounds' });
  const loop = []; loop.push(loop);
  assert.equal(prov.withinBounds(loop), false);
});

test('M1: checkProvenance of a too-complex record answers before any shape check, with the fixed code', () => {
  const deep = JSON.parse(nest('array', 5000));
  assert.deepEqual(prov.checkProvenance({ provenance: 'x', notes: deep }), { state: 'BLOCKED', code: 'C07_RECORD_TOO_COMPLEX' });
  assert.deepEqual(prov.checkProvenance({ notes: deep }), { state: 'BLOCKED', code: 'C07_RECORD_TOO_COMPLEX' });
  assert.deepEqual(prov.checkProvenance(null), { state: 'BLOCKED', code: 'C07_PROVENANCE_MISSING' });
});

test('M1: exit-code contract: 2 appears only for the could-not-check refusal; ordinary findings stay exit 1 and clean stays 0', () => {
  const rep = evaluateFixture(verifier, setRaw(buildPositive(), 7, recordWith(nest('array', 5000))));
  assert.equal(rep.exitCode, 2); assert.equal(rep.verdict, 'NO_GO'); assert.deepEqual(rep.couldNotCheck, ['C07_RECORD_TOO_COMPLEX']);
  const plain = evaluateFixture(verifier, rewriteEvidence(buildPositive(), 7, (e) => { delete e.provenance; return e; }));
  assert.equal(plain.exitCode, 1); assert.equal('couldNotCheck' in plain, false);
  const clean = evaluateFixture(verifier, buildPositive());
  assert.equal(clean.exitCode, 0); assert.equal('couldNotCheck' in clean, false);
});

test('M1: main() turns an unexpected evaluation error into exit 2 with a fixed message, never a stack trace', () => {
  const dir = mkdtempSync(join(tmpdir(), 'q901-throw-'));
  try {
    const m = JSON.parse(readFileSync(MANIFEST, 'utf8'));
    mkdirSync(join(dir, 'evidence', 'c7.json'), { recursive: true }); // a directory where a file is expected: readFileSync throws EISDIR
    m.rows.find((r) => r.id === 7).evidence = [{ file: 'evidence/c7.json', sha256: 'a'.repeat(64) }];
    writeFileSync(join(dir, 'm.json'), JSON.stringify(m));
    const res = spawnSync(process.execPath, [SRC, '--manifest', join(dir, 'm.json'), '--now', NOW], { encoding: 'utf8' });
    assert.equal(res.status, 2);
    assert.equal(res.stderr, 'COULD_NOT_CHECK: evaluation failed (no verdict)\n');
    assert.equal(res.stdout, '');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('M1: the registration tool refuses a too-deep record with a message instead of crashing', () => {
  const deep = JSON.parse(nest('array', 5000));
  assert.deepEqual(recordTool.validateRecord({ ...stampedBody(), notes: deep }), ['record is nested too deeply or is too large (limit 64 levels, 50000 values)']);
  const res = recordTool.registerRecord({ manifest: JSON.parse(readFileSync(MANIFEST, 'utf8')), recordBytes: recordWith(nest('array', 5000)), recordFile: 'evidence/c7.json', now: new Date(NOW) });
  assert.equal(res.ok, false);
  assert.deepEqual(res.errors, ['record is nested too deeply or is too large (limit 64 levels, 50000 values)']);
});

// ---------------------------------------------------------------- L1: canonical form is pinned
test('L1: canonicalJson output is exact: arrays join with a comma, keys sort, nesting is preserved', () => {
  assert.equal(prov.canonicalJson([1, 2]), '[1,2]');
  assert.equal(prov.canonicalJson([12]), '[12]');
  assert.notEqual(prov.canonicalJson([1, 2]), prov.canonicalJson([12]));
  assert.notEqual(prov.canonicalJson(['a', 'b']), prov.canonicalJson(['ab']));
  assert.equal(prov.canonicalJson([]), '[]');
  assert.equal(prov.canonicalJson({}), '{}');
  assert.equal(prov.canonicalJson([[1], [2, [3]]]), '[[1],[2,[3]]]');
  assert.equal(prov.canonicalJson({ b: 1, a: [1, { d: 2, c: null }] }), '{"a":[1,{"c":null,"d":2}],"b":1}');
  assert.equal(prov.canonicalJson({ b: 1, a: 2 }), prov.canonicalJson({ a: 2, b: 1 }));
  assert.equal(prov.canonicalJson({ 'x,y': 1 }), '{"x,y":1}');
  assert.equal(prov.canonicalJson('s"q'), '"s\\"q"');
  assert.equal(prov.canonicalJson(null), 'null');
});
test('L1: the body digest of a fixed record is pinned (covers key order, nesting, separators and the dropped bodyDigest)', () => {
  const rec = { criterion: 7, kind: 'MEASURED', environment: 'LOCAL', measured: { b: 2, a: [1, 2, { z: null, y: 'x"q' }] }, provenance: { recordVersion: 'v', bodyDigest: 'zz', scratch: { k: true } } };
  assert.equal(prov.bodyDigest(rec), '64f9df091b1f72eb61d0233573f68bdf465331a8dce66c696aeaae09e24e29a4');
  assert.equal(prov.bodyDigest({ ...rec, provenance: { ...rec.provenance, bodyDigest: 'other' } }), prov.bodyDigest(rec), 'the digest does not cover itself');
  assert.notEqual(prov.bodyDigest({ ...rec, measured: { b: 2, a: [12, { z: null, y: 'x"q' }] } }), prov.bodyDigest(rec));
  assert.equal(prov.bodyDigest({ ...rec, provenance: 'not an object' }).length, 64, 'a non-object provenance is digested as is');
});
test('L1: the stamp is exactly the four keys with the writer constants, and the digest recomputes', () => {
  const s = stampedBody();
  assert.deepEqual(Object.keys(s.provenance), ['recordVersion', 'writtenBy', 'bodyDigest', 'scratch']);
  assert.equal(s.provenance.recordVersion, 'ah-c2-evidence-record/1');
  assert.equal(s.provenance.writtenBy, 'ah-c2-evidence-record.mjs');
  assert.equal(s.provenance.bodyDigest, prov.bodyDigest(s));
  assert.deepEqual(prov.C07_DATABASES, ['kiorly_clinic', 'kiorly_marketplace', 'kiorly_provider', 'platform']);
  assert.equal(prov.C07_MIN_RUNS_PER_DATABASE, 3);
  assert.equal(prov.PROVENANCE_VERSION, 'ah-c2-evidence-record/1');
  assert.equal(prov.PROVENANCE_WRITER, 'ah-c2-evidence-record.mjs');
});

// ---------------------------------------------------------------- L2: row 7 accepts only LOCAL evidence of any kind
function withSupplement(over) {
  const ctx = buildPositive();
  const row = ctx.manifest.rows.find((r) => r.id === 7);
  const first = JSON.parse(ctx.files[row.evidence[0].file]);
  const { provenance, ...body } = first;
  const supp = { ...body, kind: 'FIXTURE_TESTED', ...over };
  const file = 'evidence/c7-supplement.json';
  ctx.files[file] = JSON.stringify(supp);
  row.evidence.push({ file, sha256: sha(ctx.files[file]) });
  return ctx;
}
test('L2: an unstamped FIXTURE_TESTED supplement in environment LOCAL still supplements (row stays MET)', () => {
  assert.equal(rowOf(evaluateFixture(verifier, withSupplement({ environment: 'LOCAL' })), 7).state, 'MET');
});
test('L2: an unstamped FIXTURE_TESTED supplement in environment TEST is refused: NOT_MET C07_ENV_NOT_LOCAL', () => {
  const r7 = rowOf(evaluateFixture(verifier, withSupplement({ environment: 'TEST' })), 7);
  assert.equal(r7.state, 'NOT_MET'); assert.ok(codes(r7).includes('C07_ENV_NOT_LOCAL'), JSON.stringify(codes(r7)));
  assert.equal(r7.reasons.find((r) => r.code === 'C07_ENV_NOT_LOCAL').message, verifier.C07_MESSAGES.C07_ENV_NOT_LOCAL);
});
test('L2: the same refusal for a stamped TEST supplement and for a supplement with another odd environment', () => {
  for (const env of ['TEST', 'LIVE', 'PROD', '', 'local']) {
    const r7 = rowOf(evaluateFixture(verifier, withSupplement({ environment: env })), 7);
    assert.notEqual(r7.state, 'MET', env);
  }
});
test('L2: the registration tool applies the same rule to a FIXTURE_TESTED record', () => {
  const ctx = buildPositive();
  const { provenance, ...body } = JSON.parse(ctx.files[ctx.manifest.rows.find((r) => r.id === 7).evidence[0].file]);
  const ok = recordTool.checkAgainstRow({ ...body, kind: 'FIXTURE_TESTED' }, ctx.manifest, new Date(NOW));
  assert.deepEqual(ok.errs, []);
  const bad = recordTool.checkAgainstRow({ ...body, kind: 'FIXTURE_TESTED', environment: 'TEST' }, ctx.manifest, new Date(NOW));
  assert.deepEqual(bad.errs, ['row 7 accepts only LOCAL scratch evidence (open definition D-b)']);
});
test('L2: registration refusal messages of the MEASURED row 7 path are pinned (row number, wording, code)', () => {
  const ctx = buildPositive();
  const ev = JSON.parse(ctx.files[ctx.manifest.rows.find((r) => r.id === 7).evidence[0].file]);
  assert.deepEqual(recordTool.checkAgainstRow({ ...ev, environment: 'TEST' }, ctx.manifest, new Date(NOW)).errs, ['row 7 accepts only LOCAL scratch evidence (open definition D-b)']);
  assert.deepEqual(recordTool.checkAgainstRow({ ...ev, evidenceClass: 'LOCAL_VERIFIED' }, ctx.manifest, new Date(NOW)).errs.filter((e) => /^row 7/.test(e)), ['row 7 evidence is the unclassed record: no evidenceClass key is allowed (open definition D-b)']);
  const { provenance, ...unstamped } = ev;
  assert.deepEqual(recordTool.checkAgainstRow(unstamped, ctx.manifest, new Date(NOW)).errs, ['row 7 provenance refused: C07_PROVENANCE_MISSING']);
  assert.deepEqual(recordTool.checkAgainstRow({ ...ev, notes: 'edit' }, ctx.manifest, new Date(NOW)).errs, ['row 7 provenance refused: C07_PROVENANCE_DIGEST_MISMATCH']);
  assert.deepEqual(recordTool.checkAgainstRow(ev, ctx.manifest, new Date(NOW)).errs, []);
});

// ---------------------------------------------------------------- L3: no record-supplied string in any verifier reason
const MARK = 'ZZ-REC-MARK-5c1e';
// STATED LIMIT (not claimed): on rows that carry an evidenceClass (9 and 10, or any row where one is present) the reason
// EVIDENCE_CLASS_INVALID is built by the shared ah-c2-evidence-class.mjs module and may echo the offending class-field value
// (sourceEnvironment, executionEnvironment, environment). That line is pinned by the Q-522 mutation harness (M01), so it is
// left as is in this PR; every other record-supplied string below is kept out of the report.
test('L3: marker strings in kind, environment, evidenceClass, command, ids and unknown keys never reach a report', () => {
  const mutations = [
    (e) => ({ ...e, kind: MARK }),
    (e) => ({ ...e, environment: MARK }),
    (e) => ({ ...e, evidenceClass: MARK }),
    (e) => ({ ...e, sourceEnvironment: MARK }),
    (e) => ({ ...e, command: MARK, expected: MARK, actual: `${MARK}x` }),
    (e) => ({ ...e, runId: MARK, notes: MARK, [MARK]: MARK }),
    (e) => ({ ...e, measured: { ...e.measured, [MARK]: 1 } }),
    (e) => ({ ...e, shaSet: { ...e.shaSet, [MARK]: MARK } }),
    (e) => ({ ...e, executedAtUtc: MARK, validUntilUtc: MARK }),
    (e) => ({ ...e, skipped: MARK, mockOnly: MARK }),
  ];
  for (const row of [3, 7]) {
    for (const [i, m] of mutations.entries()) {
      const ctx = rewriteEvidence(buildPositive(), row, (e) => m(e));
      const text = JSON.stringify(evaluateFixture(verifier, ctx));
      assert.equal(text.includes(MARK), false, `row ${row} mutation ${i}`);
    }
  }
});
test('L3: KIND_NOT_ACCEPTED and ENV_NOT_ALLOWED keep their codes and carry fixed messages', () => {
  const r3 = rowOf(evaluateFixture(verifier, rewriteEvidence(buildPositive(), 3, (e) => ({ ...e, kind: MARK, environment: MARK }))), 3);
  const kind = r3.reasons.find((r) => r.code === 'KIND_NOT_ACCEPTED'); const env = r3.reasons.find((r) => r.code === 'ENV_NOT_ALLOWED');
  assert.ok(kind && env, JSON.stringify(codes(r3)));
  assert.match(kind.message, /^evidence kind not accepted \(needs [A-Za-z_|-]+\)$/);
  assert.match(env.message, /^environment not allowed \([A-Z_|-]+\)$/);
  assert.equal(r3.state, 'NOT_MET');
});
test('L3: a kind the row does not accept is BLOCKED with the exact fixed message; a bad environment is NOT_MET with the exact fixed message (row 7 has two kinds and two environments)', () => {
  const row7 = JSON.parse(readFileSync(MANIFEST, 'utf8')).rows.find((r) => r.id === 7);
  assert.equal(row7.requiredEvidenceKinds.length, 2); assert.equal(row7.allowedEnvironments.length, 2);
  const kindOnly = rowOf(evaluateFixture(verifier, withSupplement({ kind: 'DEPLOYED', environment: 'LOCAL' })), 7);
  assert.equal(kindOnly.state, 'BLOCKED');
  assert.deepEqual(kindOnly.reasons.filter((r) => r.code === 'KIND_NOT_ACCEPTED'), [{ code: 'KIND_NOT_ACCEPTED', message: `evidence kind not accepted (needs ${row7.requiredEvidenceKinds.join('|')})` }]);
  assert.equal(kindOnly.reasons.find((r) => r.code === 'KIND_NOT_ACCEPTED').message, 'evidence kind not accepted (needs MEASURED|FIXTURE_TESTED)');
  const envOnly = rowOf(evaluateFixture(verifier, withSupplement({ environment: 'NOWHERE' })), 7);
  assert.equal(envOnly.state, 'NOT_MET');
  assert.deepEqual(envOnly.reasons.filter((r) => r.code === 'ENV_NOT_ALLOWED'), [{ code: 'ENV_NOT_ALLOWED', message: `environment not allowed (${row7.allowedEnvironments.join('|')})` }]);
  assert.equal(envOnly.reasons.find((r) => r.code === 'ENV_NOT_ALLOWED').message, 'environment not allowed (LOCAL|TEST)');
});
test('M1: stampRecord refuses a deep or cyclic scratch block with the same bounds error as a deep body', () => {
  const deep = JSON.parse(nest('array', 200000));
  assert.throws(() => prov.stampRecord({ criterion: 7 }, { deep }), { name: 'RangeError', message: 'record exceeds the canonicalisation bounds' });
  const cyc = {}; cyc.self = cyc;
  assert.throws(() => prov.stampRecord({ criterion: 7 }, cyc), { name: 'RangeError', message: 'record exceeds the canonicalisation bounds' });
  assert.throws(() => prov.stampRecord(JSON.parse(nest('object', 200000)), GOOD_SCRATCH), { name: 'RangeError', message: 'record exceeds the canonicalisation bounds' });
});

test('L3: the one known echo is the class-field text of EVIDENCE_CLASS_INVALID (documented limit, so the claim is not wider than the code)', () => {
  const r9 = rowOf(evaluateFixture(verifier, rewriteEvidence(buildPositive(), 9, (e) => ({ ...e, sourceEnvironment: MARK }))), 9);
  assert.ok(r9.reasons.some((r) => r.code === 'EVIDENCE_CLASS_INVALID'));
});

// ---------------------------------------------------------------- I1: wrong-criterion guard and state vocabulary
test('I1: evidence of another criterion is NOT_MET WRONG_CRITERION and stops processing that item', () => {
  for (const wrong of [4, '3', null, 0, 15]) {
    const r3 = rowOf(evaluateFixture(verifier, rewriteEvidence(buildPositive(), 3, (e) => ({ ...e, criterion: wrong }))), 3);
    assert.equal(r3.state, 'NOT_MET', String(wrong)); assert.deepEqual(codes(r3), ['WRONG_CRITERION'], String(wrong));
    assert.match(r3.reasons[0].message, /^evidence\/c3\.json is not evidence of criterion 3$/);
  }
});
test('I1: evidence that is not a JSON object is WRONG_CRITERION too (array, string, number, null)', () => {
  for (const raw of ['[]', '"x"', '7', 'null', '[{"criterion":3}]']) {
    const ctx = buildPositive();
    const row = ctx.manifest.rows.find((r) => r.id === 3); const f = row.evidence[0].file;
    ctx.files[f] = raw; row.evidence[0].sha256 = sha(raw);
    const r3 = rowOf(evaluateFixture(verifier, ctx), 3);
    assert.equal(r3.state, 'NOT_MET', raw); assert.deepEqual(codes(r3), ['WRONG_CRITERION'], raw);
  }
});
// ---------------------------------------------------------------- L1 (244) / L3 (245): the manifest says what is true
test('manifest wording: row 7 says the stamp is integrity not a signature, that no stamping command exists, and the ceilings are pinned equalities', () => {
  const r = JSON.parse(readFileSync(MANIFEST, 'utf8')).rows.find((x) => x.id === 7);
  assert.doesNotMatch(r.evidenceSource, /written by ah-c2-evidence-record\.mjs/);
  assert.doesNotMatch(r.evidenceSource, /never hand-written/);
  assert.match(r.evidenceSource, /stamped by the stampRecord function of ah-c2-record-provenance\.mjs/);
  assert.match(r.evidenceSource, /no stamping command exists yet/);
  assert.match(r.evidenceSource, /FIXTURE_TESTED entry may only supplement and must also be environment LOCAL/);
  assert.match(r.knownGap, /integrity check, not a signature/);
  assert.match(r.knownGap, /re-digested hand edit would still be read as MET/);
  assert.match(r.knownGap, /no stamping command exists yet/);
  assert.doesNotMatch(r.threshold.text, /ceilings that only shrink/);
  assert.match(r.threshold.text, /The 79 and 32 are pinned exact values \(checks == 79 and == 32\)/);
  assert.match(r.threshold.text, /a lower count is a reviewed manifest change, and any widening or any DROP TABLE is founder class G/);
});
