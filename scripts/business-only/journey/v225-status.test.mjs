import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { statusFromSteps } from './v225-status.mjs';

const here = dirname(fileURLToPath(import.meta.url));

test('the committed step list is S01 through S20 and every status is NOT_RUN', () => {
  const doc = JSON.parse(readFileSync(join(here, 'steps.json'), 'utf8'));
  const report = statusFromSteps(doc);
  assert.equal(report.ok, true, report.errors.join('; '));
  assert.equal(report.rows.length, 20);
  assert.ok(report.rows.every((r) => r.status === 'NOT_RUN'));
  assert.equal(report.rows[3].id, 'S04');
  assert.equal(report.rows[9].id, 'S10');
  assert.equal(report.rows[10].id, 'S11');
});

test('a short or reordered list is refused', () => {
  const report = statusFromSteps({ steps: [{ id: 'S02', title: 'x', kind: 'LOCAL' }] });
  assert.equal(report.ok, false);
  assert.ok(report.rows.every((r) => r.status === 'NOT_RUN'));
});

test('CLI prints 20 NOT_RUN lines and exits 0', () => {
  const r = spawnSync(process.execPath, [join(here, 'v225-status.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim().split('\n').filter((l) => / NOT_RUN /.test(l)).length, 20);
  assert.match(r.stdout, /journeys 20 status NOT_RUN/);
});
