// Q-476 R7 (coordinator rulings batch 28 Dec 2026): the verifier itself requires and validates the evidence class on
// rows 9 and 10, and a loopback or scratch record can never carry a runtime class. Written first (red).
// FIXTURE_TESTED only. The manifest text for rows 9 and 10 is applied to a COPY here; the real manifest is the coordinator's
// registration step (R7) and is not edited by this change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as verifier from './ah-c2-verify.mjs';
import * as classMod from './ah-c2-evidence-class.mjs';
import * as recordMod from './ah-c2-evidence-record.mjs';
import { buildPositive, evaluateFixture, rewriteEvidence } from './ah-c2-verify.fixtures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const codes = (row) => row.reasons.map((r) => r.code);
const rowOf = (rep, id) => rep.rows.find((r) => r.id === id);
const SNAP = { snapshotId: 'dumps/test/platform/2026-12-27.sql.gz', snapshotSha256: 'e'.repeat(64) };
const VERS = { schemaVersions: { platform: 'prisma-6' }, migrationVersions: { platform: '20261227120000_ledger_refs' } };
const NO_SNAP = { snapshotId: null, snapshotSha256: null };
const CLS = {
  LOCAL_VERIFIED: { evidenceClass: 'LOCAL_VERIFIED', sourceEnvironment: 'SYNTHETIC', executionEnvironment: 'LOCAL_LOOPBACK', environment: 'LOCAL', ...NO_SNAP, ...VERS },
  TEST_SNAPSHOT_VERIFIED: { evidenceClass: 'TEST_SNAPSHOT_VERIFIED', sourceEnvironment: 'TEST', executionEnvironment: 'LOCAL_LOOPBACK', environment: 'TEST_SNAPSHOT', ...SNAP, ...VERS },
  TEST_VERIFIED: { evidenceClass: 'TEST_VERIFIED', sourceEnvironment: 'TEST', executionEnvironment: 'AWS_TEST_ISOLATED', environment: 'TEST', ...NO_SNAP, ...VERS },
  TEST_RUNTIME_VERIFIED: { evidenceClass: 'TEST_RUNTIME_VERIFIED', sourceEnvironment: 'TEST', executionEnvironment: 'AWS_TEST_RUNTIME', environment: 'TEST', ...NO_SNAP, ...VERS },
};
// The registration text of ruling R7, applied to rows 9 and 10 of a fixture manifest.
const withR7Text = (ctx) => { for (const r of ctx.manifest.rows) if (r.id === 9 || r.id === 10) r.allowedEnvironments = ['TEST', 'TEST_SNAPSHOT']; return ctx; };
const setEvidence = (ctx, id, over, drop = []) => rewriteEvidence(ctx, id, (e) => { for (const k of drop) delete e[k]; return { ...e, ...over }; });
const stripClass = (ctx, id) => setEvidence(ctx, id, {}, [...classMod.CLASS_FIELDS]);

// ---------------------------------------------------------------- one shared module, no cycle
test('the class table lives in one module that the record tool and the verifier share', () => {
  assert.equal(recordMod.validateEvidenceClass, classMod.validateEvidenceClass);
  assert.equal(recordMod.EVIDENCE_CLASSES, classMod.EVIDENCE_CLASSES);
  assert.equal(recordMod.CLASS_FIELDS, classMod.CLASS_FIELDS);
  assert.equal(verifier.validateEvidenceClass, classMod.validateEvidenceClass);
});

test('the class module imports neither the verifier nor the record tool (no circular import)', () => {
  const src = readFileSync(join(HERE, 'ah-c2-evidence-class.mjs'), 'utf8');
  const imports = [...src.matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  for (const i of imports) assert.ok(!/ah-c2-verify|ah-c2-evidence-record/.test(i), `forbidden import ${i}`);
});

test('the class table is frozen and a loopback run reaches no runtime class', () => {
  assert.ok(Object.isFrozen(classMod.EVIDENCE_CLASSES));
  for (const [name, spec] of Object.entries(classMod.EVIDENCE_CLASSES)) {
    if (spec.execution.includes('LOCAL_LOOPBACK')) assert.ok(['LOCAL_VERIFIED', 'TEST_SNAPSHOT_VERIFIED'].includes(name), name);
    if (/RUNTIME|^TEST_VERIFIED$/.test(name)) assert.ok(!spec.execution.includes('LOCAL_LOOPBACK'), name);
  }
});

// ---------------------------------------------------------------- positive
for (const id of [9, 10]) {
  test(`row ${id}: TEST_VERIFIED on AWS_TEST_ISOLATED with environment TEST is MET`, () => {
    const ctx = setEvidence(buildPositive(), id, CLS.TEST_VERIFIED);
    assert.equal(rowOf(evaluateFixture(verifier, ctx), id).state, 'MET');
  });
  test(`row ${id}: TEST_SNAPSHOT_VERIFIED is MET once the R7 text is registered`, () => {
    const ctx = withR7Text(setEvidence(buildPositive(), id, CLS.TEST_SNAPSHOT_VERIFIED));
    const row = rowOf(evaluateFixture(verifier, ctx), id);
    assert.equal(row.state, 'MET', JSON.stringify(row.reasons));
  });
  test(`row ${id}: TEST_SNAPSHOT_VERIFIED is refused before the R7 text is registered (ENV_NOT_ALLOWED)`, () => {
    const ctx = setEvidence(buildPositive(), id, CLS.TEST_SNAPSHOT_VERIFIED);
    const row = rowOf(evaluateFixture(verifier, ctx), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('ENV_NOT_ALLOWED'));
  });
}

// ---------------------------------------------------------------- negatives on rows 9 and 10
for (const id of [9, 10]) {
  test(`row ${id}: a hand-written unclassed TEST record is refused (EVIDENCE_CLASS_MISSING)`, () => {
    const row = rowOf(evaluateFixture(verifier, stripClass(buildPositive(), id)), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('EVIDENCE_CLASS_MISSING'), codes(row));
  });
  test(`row ${id}: a hand-written unclassed TEST_SNAPSHOT record is refused even when the R7 text is registered`, () => {
    const ctx = withR7Text(setEvidence(buildPositive(), id, { environment: 'TEST_SNAPSHOT' }, [...classMod.CLASS_FIELDS]));
    const row = rowOf(evaluateFixture(verifier, ctx), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('EVIDENCE_CLASS_MISSING'), codes(row));
  });
  test(`row ${id}: LOCAL_VERIFIED never satisfies the row (EVIDENCE_CLASS_NOT_CRITERION)`, () => {
    const ctx = withR7Text(setEvidence(buildPositive(), id, CLS.LOCAL_VERIFIED));
    const row = rowOf(evaluateFixture(verifier, ctx), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('EVIDENCE_CLASS_NOT_CRITERION'), codes(row));
  });
  test(`row ${id}: a LOCAL_LOOPBACK record cannot carry TEST_VERIFIED`, () => {
    const ctx = setEvidence(buildPositive(), id, { ...CLS.TEST_VERIFIED, executionEnvironment: 'LOCAL_LOOPBACK' });
    const row = rowOf(evaluateFixture(verifier, ctx), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('EVIDENCE_CLASS_INVALID'), codes(row));
  });
  test(`row ${id}: a LOCAL_LOOPBACK record cannot carry TEST_RUNTIME_VERIFIED`, () => {
    const ctx = setEvidence(buildPositive(), id, { ...CLS.TEST_RUNTIME_VERIFIED, executionEnvironment: 'LOCAL_LOOPBACK' });
    const row = rowOf(evaluateFixture(verifier, ctx), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('EVIDENCE_CLASS_INVALID'), codes(row));
  });
  test(`row ${id}: a scratch or synthetic source cannot carry a TEST class`, () => {
    for (const cls of ['TEST_VERIFIED', 'TEST_RUNTIME_VERIFIED', 'TEST_SNAPSHOT_VERIFIED']) {
      const ctx = withR7Text(setEvidence(buildPositive(), id, { ...CLS[cls], sourceEnvironment: 'SYNTHETIC' }));
      const row = rowOf(evaluateFixture(verifier, ctx), id);
      assert.notEqual(row.state, 'MET', cls); assert.ok(codes(row).includes('EVIDENCE_CLASS_INVALID'), `${cls} ${codes(row)}`);
    }
  });
  test(`row ${id}: TEST_SNAPSHOT_VERIFIED without a snapshot id and sha256 is refused`, () => {
    const ctx = withR7Text(setEvidence(buildPositive(), id, { ...CLS.TEST_SNAPSHOT_VERIFIED, ...NO_SNAP }));
    const row = rowOf(evaluateFixture(verifier, ctx), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('EVIDENCE_CLASS_INVALID'), codes(row));
  });
  test(`row ${id}: a class whose environment disagrees (TEST_SNAPSHOT_VERIFIED with environment TEST) is refused`, () => {
    const ctx = setEvidence(buildPositive(), id, { ...CLS.TEST_SNAPSHOT_VERIFIED, environment: 'TEST' });
    const row = rowOf(evaluateFixture(verifier, ctx), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('EVIDENCE_CLASS_INVALID'), codes(row));
  });
  test(`row ${id}: a half-classed record (class field without evidenceClass) is refused`, () => {
    const ctx = setEvidence(buildPositive(), id, { sourceEnvironment: 'TEST' }, ['evidenceClass']);
    const row = rowOf(evaluateFixture(verifier, ctx), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('EVIDENCE_CLASS_MISSING') || codes(row).includes('EVIDENCE_CLASS_INVALID'), codes(row));
  });
  test(`row ${id}: an unknown evidenceClass is refused`, () => {
    const ctx = setEvidence(buildPositive(), id, { ...CLS.TEST_VERIFIED, evidenceClass: 'TEST_MAGIC' });
    const row = rowOf(evaluateFixture(verifier, ctx), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('EVIDENCE_CLASS_INVALID'), codes(row));
  });
}

// ---------------------------------------------------------------- other rows
test('rows other than 9 and 10 do not need a class (unchanged behaviour)', () => {
  const rep = evaluateFixture(verifier, buildPositive());
  for (const id of [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 14]) assert.ok(!codes(rowOf(rep, id)).some((c) => c.startsWith('EVIDENCE_CLASS')), `row ${id}`);
  assert.equal(rep.summary.metOf14, 14);
});

test('on any row a present but inconsistent class is refused, and TEST_SNAPSHOT without a class is refused', () => {
  const bad = setEvidence(buildPositive(), 3, { ...CLS.TEST_RUNTIME_VERIFIED, executionEnvironment: 'LOCAL_LOOPBACK' });
  assert.ok(codes(rowOf(evaluateFixture(verifier, bad), 3)).includes('EVIDENCE_CLASS_INVALID'));
  const snap = setEvidence(buildPositive(), 3, { environment: 'TEST_SNAPSHOT' });
  snap.manifest.rows.find((r) => r.id === 3).allowedEnvironments.push('TEST_SNAPSHOT');
  assert.ok(codes(rowOf(evaluateFixture(verifier, snap), 3)).includes('EVIDENCE_CLASS_INVALID'));
});

// ---------------------------------------------------------------- the manifest text of R7
test('the R7 text keeps the manifest valid and changes nothing else in rows 9 and 10', () => {
  const m = JSON.parse(readFileSync(join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8'));
  const before = JSON.parse(JSON.stringify(m.rows));
  for (const r of m.rows) if (r.id === 9 || r.id === 10) r.allowedEnvironments = ['TEST', 'TEST_SNAPSHOT'];
  assert.deepEqual(verifier.validateManifest(m), []);
  const diff = m.rows.filter((r, i) => JSON.stringify(r) !== JSON.stringify(before[i])).map((r) => r.id);
  assert.deepEqual(diff, [9, 10]);
  for (const r of m.rows.filter((x) => x.id === 9 || x.id === 10)) {
    const b = before.find((x) => x.id === r.id);
    assert.deepEqual({ ...r, allowedEnvironments: null }, { ...b, allowedEnvironments: null });
  }
});
