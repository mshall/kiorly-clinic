import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareFingerprints, fingerprintTable, rollbackDsn } from './b5-rehearsal.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'b5-rehearsal.mjs');

test('equal fingerprints have no diffs; one altered row changes the md5', () => {
  const a = { rehearsal_row: fingerprintTable([{ id: 1, note: 'a' }, { id: 2, note: 'b' }]) };
  const b = { rehearsal_row: fingerprintTable([{ id: 1, note: 'a' }, { id: 2, note: 'b' }]) };
  assert.deepEqual(compareFingerprints(a, b), []);
  const c = { rehearsal_row: fingerprintTable([{ id: 1, note: 'altered' }, { id: 2, note: 'b' }]) };
  assert.ok(compareFingerprints(a, c).some((d) => d.includes('md5')));
});

test('rollback restores the pre-switch DSN with 0 diffs', () => {
  const pre = 'DATABASE_URL=postgresql://scratch/before\n';
  const switched = 'DATABASE_URL=postgresql://scratch/after\n';
  const got = rollbackDsn(pre, switched);
  assert.equal(got.ok, true);
  assert.deepEqual(got.diffs, []);
  assert.equal(got.restoredText, pre);
});

test('fixture rehearsal exits 0 and the altered-row control exits non-zero', () => {
  const ok = spawnSync(process.execPath, [script, '--fixture'], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /equal 3 of 3/);
  assert.match(ok.stdout, /rollback dsn diffs 0/);
  assert.match(ok.stdout, /proposal=300/);
  const bad = spawnSync(process.execPath, [script, '--fixture', '--alter-one'], { encoding: 'utf8' });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stdout, /DIFF/);
});
