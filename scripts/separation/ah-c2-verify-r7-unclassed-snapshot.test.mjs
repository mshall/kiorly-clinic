// Red-first gap proof for ruling R7 (Q-476): rows 9 and 10 allow environment TEST_SNAPSHOT in the manifest, but the verifier
// only checks allowedEnvironments.includes(ev.environment). An unclassed, mis-classed or loopback-claimed record must still be
// NOT_MET with a specific reason code. Reason codes adopted from Q-476 (ah-c2-verify.mjs on that branch):
// EVIDENCE_CLASS_MISSING, EVIDENCE_CLASS_INVALID, EVIDENCE_CLASS_NOT_CRITERION. FIXTURE_TESTED only: synthetic, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as verifier from './ah-c2-verify.mjs';
import { buildPositive, evaluateFixture, rewriteEvidence } from './ah-c2-verify.fixtures.mjs';

const rowOf = (report, id) => report.rows.find((r) => r.id === id);
const codes = (row) => row.reasons.map((r) => r.code);
const SNAP = { sourceEnvironment: 'TEST', snapshotId: 'snap-synthetic-1', snapshotSha256: 'a'.repeat(64), schemaVersions: { clinic: '1.0.0' }, migrationVersions: { clinic: '20261228' } };

// Class fields are stripped first: a base that already classes rows 9/10 in its fixtures must not mask the unclassed case.
const CLASS_KEYS = ['evidenceClass', 'sourceEnvironment', 'executionEnvironment', 'snapshotId', 'snapshotSha256', 'schemaVersions', 'migrationVersions'];
function evaluateWith(id, over) {
  const ctx = buildPositive();
  rewriteEvidence(ctx, id, (ev) => {
    const bare = { ...ev };
    for (const k of CLASS_KEYS) delete bare[k];
    return { ...bare, environment: 'TEST_SNAPSHOT', ...over };
  });
  return rowOf(evaluateFixture(verifier, ctx), id);
}

test('real manifest rows 9 and 10 allow TEST_SNAPSHOT (R7 precondition)', () => {
  const ctx = buildPositive();
  for (const id of [9, 10]) assert.ok(ctx.manifest.rows.find((r) => r.id === id).allowedEnvironments.includes('TEST_SNAPSHOT'));
});

for (const id of [9, 10]) {
  test(`row ${id}: TEST_SNAPSHOT record with NO evidenceClass is NOT_MET with EVIDENCE_CLASS_MISSING`, () => {
    const row = evaluateWith(id, {});
    assert.notEqual(row.state, 'MET', `unclassed snapshot record accepted: ${codes(row)}`);
    assert.ok(codes(row).includes('EVIDENCE_CLASS_MISSING'), `want EVIDENCE_CLASS_MISSING, got ${codes(row)}`);
  });

  test(`row ${id}: evidenceClass LOCAL_VERIFIED (synthetic, never criterion evidence) is NOT_MET`, () => {
    const row = evaluateWith(id, { evidenceClass: 'LOCAL_VERIFIED', ...SNAP, sourceEnvironment: 'SYNTHETIC', executionEnvironment: 'LOCAL_LOOPBACK' });
    assert.notEqual(row.state, 'MET', `LOCAL_VERIFIED accepted: ${codes(row)}`);
    assert.ok(codes(row).some((c) => c === 'EVIDENCE_CLASS_INVALID' || c === 'EVIDENCE_CLASS_NOT_CRITERION'), `got ${codes(row)}`);
  });

  test(`row ${id}: TEST_VERIFIED claimed by a loopback run on a snapshot is NOT_MET with EVIDENCE_CLASS_INVALID`, () => {
    const row = evaluateWith(id, { evidenceClass: 'TEST_VERIFIED', ...SNAP, executionEnvironment: 'LOCAL_LOOPBACK' });
    assert.notEqual(row.state, 'MET', `loopback TEST_VERIFIED accepted: ${codes(row)}`);
    assert.ok(codes(row).includes('EVIDENCE_CLASS_INVALID'), `want EVIDENCE_CLASS_INVALID, got ${codes(row)}`);
  });

  test(`row ${id}: unknown evidenceClass value is NOT_MET with EVIDENCE_CLASS_INVALID`, () => {
    const row = evaluateWith(id, { evidenceClass: 'TRUST_ME', ...SNAP, executionEnvironment: 'LOCAL_LOOPBACK' });
    assert.notEqual(row.state, 'MET');
    assert.ok(codes(row).includes('EVIDENCE_CLASS_INVALID'), `got ${codes(row)}`);
  });
}

test('control: a well-formed TEST_SNAPSHOT_VERIFIED record on rows 9 and 10 raises no class reason', () => {
  for (const id of [9, 10]) {
    const row = evaluateWith(id, { evidenceClass: 'TEST_SNAPSHOT_VERIFIED', ...SNAP, executionEnvironment: 'LOCAL_LOOPBACK' });
    assert.ok(!codes(row).some((c) => c.startsWith('EVIDENCE_CLASS_')), `row ${id}: ${codes(row)}`);
  }
});
