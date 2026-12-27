import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyRollback,
  compareFingerprints,
  fingerprintTable,
  judge,
  loadDecision,
  refuseCriterionEvidence,
  rollbackDsn,
} from './b5-rehearsal.mjs';
import { REQUIRED_DATABASES } from './restore-gate.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'b5-rehearsal.mjs');

function fixtureDatabases() {
  const databases = {};
  for (const name of REQUIRED_DATABASES) {
    const rows = [{ id: 1, note: `${name}-a` }];
    databases[name] = {
      source: { rehearsal_row: fingerprintTable(rows) },
      restored: { rehearsal_row: fingerprintTable(rows) },
      rtoSeconds: 0.01,
      dumpSha256: '00',
      checks: Array.from({ length: 6 }, (_, i) => ({ name: `fixture-${i}`, ok: true })),
      tables: { dump: 1, restored: 1 },
      rows: { dump: 1, restored: 1 },
    };
  }
  return databases;
}

test('equal fingerprints have no diffs; one altered row changes the md5', () => {
  const a = { rehearsal_row: fingerprintTable([{ id: 1, note: 'a' }, { id: 2, note: 'b' }]) };
  const b = { rehearsal_row: fingerprintTable([{ id: 1, note: 'a' }, { id: 2, note: 'b' }]) };
  assert.deepEqual(compareFingerprints(a, b), []);
  const c = { rehearsal_row: fingerprintTable([{ id: 1, note: 'altered' }, { id: 2, note: 'b' }]) };
  assert.ok(compareFingerprints(a, c).some((d) => d.includes('md5')));
});

test('rollback restores the pre-switch DSN from the switched state with 0 diffs', () => {
  const pre = 'DATABASE_URL=postgresql://scratch/before\nEXTRA=old\n';
  const switched = 'DATABASE_URL=postgresql://scratch/after\nEXTRA=new\n';
  const rolled = applyRollback(switched, pre);
  const got = rollbackDsn(pre, switched, rolled);
  assert.equal(got.ok, true);
  assert.deepEqual(got.diffs, []);
  assert.equal(got.changed.length, 2);
});

test('a rollback that leaves one switched key behind fails', () => {
  const pre = 'DATABASE_URL=postgresql://scratch/before\nEXTRA=old\n';
  const switched = 'DATABASE_URL=postgresql://scratch/after\nEXTRA=new\n';
  const partialSnapshot = 'DATABASE_URL=postgresql://scratch/before\nEXTRA=new\n';
  const rolled = applyRollback(switched, partialSnapshot);
  const got = rollbackDsn(pre, switched, rolled);
  assert.equal(got.ok, false);
  assert.ok(got.diffs.includes('EXTRA'));
  const stuck = rollbackDsn(pre, switched, switched);
  assert.equal(stuck.ok, false);
  assert.ok(stuck.diffs.length > 0);
});

test('host-load guard fails closed on high or unreadable load', () => {
  assert.equal(loadDecision(10).start, true);
  const high = loadDecision(99);
  assert.equal(high.start, false);
  assert.match(high.reason, /UNVERIFIED/);
  const unknown = loadDecision(Number.NaN);
  assert.equal(unknown.start, false);
  assert.match(unknown.reason, /UNVERIFIED/);
  const brace = loadDecision(Number('{'));
  assert.equal(brace.start, false);
});

test('unreadable or unknown evidence refusal cannot pass the judge', () => {
  const databases = fixtureDatabases();
  const pre = 'DATABASE_URL=postgresql://scratch/before\n';
  const switched = 'DATABASE_URL=postgresql://scratch/after\n';
  const dsn = rollbackDsn(pre, switched, applyRollback(switched, pre));
  const refused = judge(databases, dsn, { refused: true, reason: 'GATE_NOT_PASS_SCOPE' });
  assert.equal(refused.ok, true);
  const unreadable = judge(databases, dsn, { refused: false, reason: 'manifest unreadable' });
  assert.equal(unreadable.ok, false);
  const wrongCode = judge(databases, dsn, { refused: true, reason: 'manifest unreadable' });
  assert.equal(wrongCode.ok, false);
});

test('scratch gate input omits a fabricated rollback and evidence refuses GATE_NOT_PASS_SCOPE', () => {
  const evidence = refuseCriterionEvidence({
    databases: REQUIRED_DATABASES.map((name) => ({
      name,
      dumpKind: 'scratch-fixture',
      dumpSha256: '00',
      skipped: 0,
      rtoSeconds: 0.01,
      checks: Array.from({ length: 6 }, (_, i) => ({ name: `fixture-${i}`, ok: true })),
      tables: { dump: 1, restored: 1 },
      rows: { dump: 1, restored: 1 },
      md5: { checked: 1, equal: 1 },
      diffs: [],
    })),
  });
  assert.equal(evidence.refused, true);
  assert.equal(evidence.reason, 'GATE_NOT_PASS_SCOPE');
});

test('fixture rehearsal exits 0 and the altered-row control exits non-zero', () => {
  const ok = spawnSync(process.execPath, [script, '--fixture'], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /equal 3 of 3/);
  assert.match(ok.stdout, /rollback dsn diffs 0/);
  assert.match(ok.stdout, /proposal=300/);
  assert.match(ok.stdout, /measure=restore-to-verify/);
  const bad = spawnSync(process.execPath, [script, '--fixture', '--alter-one'], { encoding: 'utf8' });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stdout, /DIFF/);
});
