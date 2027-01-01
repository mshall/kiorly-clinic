// Q-476 R7 (coordinator rulings batch 28 Dec 2026): the verifier itself requires and validates the evidence class on
// rows 9 and 10, and a loopback or scratch record can never carry a runtime class. Written first (red).
// FIXTURE_TESTED only. The committed manifest now carries the R7 text on rows 9 and 10 (allowedEnvironments and knownGap).
// The pre-R7 manifest is kept as a frozen fixture copy (fixtures/ah-c2-manifest.pre-r7.json, taken from origin/main before R7)
// so the old refusal and the exact R7 delta stay covered.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as verifier from './ah-c2-verify.mjs';
import * as classMod from './ah-c2-evidence-class.mjs';
import * as recordMod from './ah-c2-evidence-record.mjs';
import { buildPositive, evaluateFixture, rewriteEvidence } from './ah-c2-verify.fixtures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const evidenceSha256 = (file) => createHash('sha256').update(readFileSync(join(HERE, '..', '..', '_docs', 'separation', file))).digest('hex');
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
const PRE_R7 = JSON.parse(readFileSync(join(HERE, 'fixtures', 'ah-c2-manifest.pre-r7.json'), 'utf8'));
// Rows 9 and 10 with the two pre-R7 fields (allowedEnvironments, knownGap) restored; evidence pointers stay the fixture's own.
const withPreR7Rows = (ctx) => { for (const id of [9, 10]) { const row = ctx.manifest.rows.find((r) => r.id === id); const pre = PRE_R7.rows.find((r) => r.id === id); row.allowedEnvironments = [...pre.allowedEnvironments]; row.knownGap = pre.knownGap; } return ctx; };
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
  test(`row ${id}: with the committed (R7) manifest a TEST_SNAPSHOT record of class TEST_SNAPSHOT_VERIFIED is accepted`, () => {
    const ctx = setEvidence(buildPositive(), id, CLS.TEST_SNAPSHOT_VERIFIED);
    assert.ok(ctx.manifest.rows.find((r) => r.id === id).allowedEnvironments.includes('TEST_SNAPSHOT'));
    const row = rowOf(evaluateFixture(verifier, ctx), id);
    assert.equal(row.state, 'MET', JSON.stringify(row.reasons));
  });
  test(`row ${id}: with the committed (R7) manifest an unclassed TEST_SNAPSHOT record is still refused`, () => {
    const row = rowOf(evaluateFixture(verifier, setEvidence(buildPositive(), id, { environment: 'TEST_SNAPSHOT' }, [...classMod.CLASS_FIELDS])), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('EVIDENCE_CLASS_MISSING'), codes(row));
  });
  test(`row ${id}: with the committed (R7) manifest a TEST_SNAPSHOT record of another class is still refused`, () => {
    const row = rowOf(evaluateFixture(verifier, setEvidence(buildPositive(), id, { ...CLS.TEST_VERIFIED, environment: 'TEST_SNAPSHOT' })), id);
    assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('EVIDENCE_CLASS_INVALID'), codes(row));
  });
  test(`row ${id}: the pre-R7 manifest still refuses TEST_SNAPSHOT_VERIFIED (ENV_NOT_ALLOWED)`, () => {
    const ctx = withPreR7Rows(setEvidence(buildPositive(), id, CLS.TEST_SNAPSHOT_VERIFIED));
    assert.deepEqual(ctx.manifest.rows.find((r) => r.id === id).allowedEnvironments, ['TEST']);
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
test('the committed manifest equals the pre-R7 rows, with the R7 text on rows 9 and 10 and the C4 re-registration evidence refresh on row 4', () => {
  const m = JSON.parse(readFileSync(join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8'));
  assert.deepEqual(verifier.validateManifest(m), []);
  // Every row is compared in full, `evidence` included. Only row 4 (the C4 evidence refresh: new dated evidence file
  // and its sha256) and rows 9 and 10 (the R7 policy text) may differ from the pre-R7 fixture; rows 1-3 and 5-8 keep
  // their `evidence: []` pinned, so a bogus evidence pointer on any other row is caught here.
  const diff = m.rows.map((r, i) => (JSON.stringify(r) !== JSON.stringify(PRE_R7.rows[i]) ? r.id : null)).filter((x) => x !== null);
  assert.equal(m.rows.length, PRE_R7.rows.length);
  // H0 pre-freeze definitions PR: rows 7, 11, 13 also differ (threshold/evidenceSource/knownGap/blocker text only; see ah-c2-open-definitions.test.mjs).
  // Pre-H0 manifest PR (31 Dec): every row except 4 (already pinned below) now names verifiers; blocker text moved to knownGap on 1, 3, 6, 8, 9, 10, 14, 15.
  assert.deepEqual(diff, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  for (const r of m.rows.filter((x) => x.id !== 4 && x.id !== 7 && x.id !== 11 && x.id !== 13)) {
    const b = PRE_R7.rows.find((x) => x.id === r.id);
    const keys = Object.keys(r).filter((k) => JSON.stringify(r[k]) !== JSON.stringify(b[k])).sort();
    const allowed = r.id === 9 || r.id === 10 ? ['allowedEnvironments', 'blocker', 'knownGap', 'verifiers'] : r.id === 2 ? ['knownGap'] : [];
    for (const k of keys) assert.ok(['blocker', 'verifiers'].includes(k) || allowed.includes(k), `row ${r.id}: unexpected change to ${k}`);
    assert.deepEqual(r.evidence, b.evidence);
    if (r.id !== 2 && keys.includes('blocker')) assert.equal(r.blocker, null);
    // Row 2 (SEP-N7-H0 Option 2, 31 Dec): the blocker text moved verbatim to knownGap; N7 is a C15 prerequisite (ah-c2-n7-prerequisite.test.mjs).
    if (r.id === 2) { assert.equal(r.blocker, null); assert.ok(r.knownGap.includes(b.blocker)); }
    // Rows 5 and 12 (coordinator, 31 Dec): the blocker text already sits verbatim in knownGap, so only `blocker` moves to null; founderGate stays true.
    if (r.id === 5 || r.id === 12) {
      assert.equal(r.blocker, null);
      assert.equal(r.knownGap, b.blocker);
      assert.equal(r.founderGate, true);
    }
  }
  // Row 13 (Q-830, R2 ruling): only the threshold text changes (PROPOSAL wording removed); checks and every other field stay.
  const r13 = m.rows.find((x) => x.id === 13);
  const b13 = PRE_R7.rows.find((x) => x.id === 13);
  assert.deepEqual(Object.keys(r13).filter((k) => JSON.stringify(r13[k]) !== JSON.stringify(b13[k])).sort(), ['blocker', 'knownGap', 'threshold', 'verifiers']);
  assert.deepEqual(r13.threshold.checks, b13.threshold.checks);
  assert.ok(r13.threshold.text.startsWith('3 of 3 databases equal; RTO at most 300 s per TEST database'));
  // Rows 7 and 11 (open definitions D-a, D-b, D-d): wording and the row-7 check set change; evidence stays empty; verifiers are named only.
  for (const id of [7, 11]) {
    const r = m.rows.find((x) => x.id === id);
    const b = PRE_R7.rows.find((x) => x.id === id);
    // H1: row 7 may carry exactly the registered C07 pointer (file + 64-hex sha256), nothing else; row 11 stays empty.
    const c07Pointer = id === 7 && r.evidence.length === 1 && /^evidence\/c7-fresh-install-upgrade-\d{8}h\d+\.json$/.test(String(r.evidence[0].file)) && /^[0-9a-f]{64}$/.test(String(r.evidence[0].sha256)) && r.evidence[0].sha256 === evidenceSha256(r.evidence[0].file) && Object.keys(r.evidence[0]).length === 2;
    assert.deepEqual(c07Pointer ? [] : r.evidence, b.evidence);
    assert.equal(new Set(r.verifiers.map((v) => v.agent)).size, 2); // named only (31 Dec), no review record
    assert.equal(r.blocker, null);
  }
  // Row 4: evidence pointer moved to the C4 re-registration record; Q-428 design 3a pre-H0 edit also binds kimi verifier
  // session and clears blocker and finalises knownGap, while candidate heads stay null and evidence pointer stays unchanged.
  const r4 = m.rows.find((x) => x.id === 4);
  const b4 = PRE_R7.rows.find((x) => x.id === 4);
  assert.deepEqual(Object.keys(r4).filter((k) => JSON.stringify(r4[k]) !== JSON.stringify(b4[k])).sort(), ['blocker', 'evidence', 'knownGap', 'verifiers']);
  assert.equal(r4.blocker, null);
  assert.deepEqual(r4.verifiers, [{ agent: 'claude-independent-reviewer', session: 'claude-independent-reviewer-ahc2-c04-20261231' }]);
  assert.deepEqual(r4.verifierRequirement, { minVerifiers: 1, minForeignFamily: 1 }); // floor untouched
  assert.ok(r4.knownGap.includes('heads frozen at H0') && r4.knownGap.includes('the C4 verifier of record is claude-independent-reviewer'));
  assert.ok(!r4.knownGap.includes('candidate heads not fixed'));
  assert.ok(r4.threshold && typeof r4.threshold === 'object' && !('reviewHead' in r4));
  // Q-1057: the C4 evidence pointer follows the manifest state. Pre-H0: the 20261228 evidence file; after the H0 registration:
  // the h0 evidence file whose sha256 the `ah-c2-evidence-record.mjs check` accepts. Any other pointer is still refused here.
  const registered = Object.values(m.candidate?.repos ?? {}).some((v) => v?.sha);
  // Q-1058 M1: the candidate object itself is still compared (structure, note, every key) — only the four heads may move from null to the
  // pinned H0 heads. A dropped/added repo, a changed note, an extra key or any other 40-hex head is refused.
  const nulled = structuredClone(m.candidate);
  for (const v of Object.values(nulled.repos)) v.sha = null;
  assert.deepEqual(nulled, PRE_R7.candidate);
  if (registered) {
    // Pointer derived from the manifest (no hardcoded round/digest, so H2 re-registration does not break it); the digest is recomputed from the file on disk.
    assert.equal(r4.evidence.length, 1);
    assert.deepEqual(Object.keys(r4.evidence[0]).sort(), ['file', 'sha256']);
    assert.match(r4.evidence[0].file, /^evidence\/c4-non-owned-accounted-\d{8}h\d+\.json$/);
    assert.match(r4.evidence[0].sha256, /^[0-9a-f]{64}$/);
    assert.equal(r4.evidence[0].sha256, evidenceSha256(r4.evidence[0].file));
    // Frozen heads: four distinct repos, each a 40-hex head, equal to the `shaSet` inside the referenced C7 evidence record (four repos) and, for clinic, the C4 record (read from disk,
    // not hardcoded, so a re-registration that moves heads and evidence together keeps this assertion, while a head/evidence mismatch fails).
    const heads = Object.fromEntries(Object.entries(m.candidate.repos).map(([k, v]) => [k, v.sha]));
    assert.deepEqual(Object.keys(heads).sort(), ['backend-components', 'clinic', 'marketplace', 'provider-services']);
    for (const v of Object.values(heads)) assert.match(String(v), /^[0-9a-f]{40}$/);
    const recordOf = (file) => JSON.parse(readFileSync(join(HERE, '..', '..', '_docs', 'separation', file), 'utf8'));
    assert.deepEqual(recordOf(m.rows.find((x) => x.id === 7).evidence[0].file).shaSet, heads);
    assert.deepEqual(recordOf(r4.evidence[0].file).shaSet, { clinic: heads.clinic });
  } else {
    assert.deepEqual(r4.evidence, [{ file: 'evidence/c4-non-owned-accounted-20261228.json', sha256: 'b723007a4c92b5650431ffeb59ff47f61da41ebf34b292d94a77fd6efdfeb4c7' }]);
  }
  for (const r of m.rows.filter((x) => x.id === 9 || x.id === 10)) {
    const b = PRE_R7.rows.find((x) => x.id === r.id);
    // Row 9 already named verifiers in the pre-R7 fixture, row 10 gains them (31 Dec); blocker moves to knownGap on both.
    assert.deepEqual(Object.keys(r).filter((k) => JSON.stringify(r[k]) !== JSON.stringify(b[k]) && k !== 'verifiers').sort(), ['allowedEnvironments', 'blocker', 'knownGap']);
    assert.deepEqual(r.allowedEnvironments, ['TEST', 'TEST_SNAPSHOT']);
    assert.ok(r.knownGap.startsWith(b.knownGap));
    assert.ok(!/\bMET\b/.test(r.knownGap.slice(b.knownGap.length)));
    assert.deepEqual(r.threshold, b.threshold);
    assert.deepEqual(r.excludedFields ?? null, b.excludedFields ?? null);
  }
  const { rows: _a, c15Prerequisites: _c, candidate: _cand, ...restNow } = m; const { rows: _b, candidate: _candPre, ...restPre } = PRE_R7;
  assert.deepEqual(restNow, restPre);
  if (!registered) assert.deepEqual(m.candidate, PRE_R7.candidate);
});
