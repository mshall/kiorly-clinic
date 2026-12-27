import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdict } from './ci-test-aggregate.mjs';

const ok = { static: 'success', integration: 'success', money: 'success', e2e: 'success' };
const on = { run_static: 'true', run_integration: 'true', run_e2e: 'true' };
const off = { run_static: 'false', run_integration: 'false', run_e2e: 'false' };
const v = (results, flags = on) => verdict({ results, flags });

test('all success passes', () => assert.equal(v(ok).ok, true));
test('suites disabled by input: their skips pass', () => {
  assert.equal(v({ ...ok, integration: 'skipped', money: 'skipped', e2e: 'skipped' }, { run_static: 'true', run_integration: 'false', run_e2e: 'false' }).ok, true);
});
// W401: an explicitly classified docs-only PR skips every heavy job, static included
test('docs-only: every job skipped with every flag explicitly false passes', () => {
  assert.equal(v({ static: 'skipped', integration: 'skipped', money: 'skipped', e2e: 'skipped' }, off).ok, true);
});
test('static skipped while run_static is true, empty or missing fails (a broken static job never reads as unaffected)', () => {
  const skipped = { ...ok, static: 'skipped' };
  assert.equal(v(skipped, on).ok, false);
  assert.equal(v(skipped, { ...on, run_static: '' }).ok, false);
  assert.equal(v(skipped, { run_integration: 'false', run_e2e: 'false' }).ok, false);
});
test('static failure or cancel fails even when run_static is false', () => {
  for (const bad of ['failure', 'cancelled']) assert.equal(v({ ...ok, static: bad }, off).ok, false);
});
test('integration skipped while enabled fails', () => assert.equal(v({ ...ok, integration: 'skipped' }).ok, false));
test('money skipped while enabled fails', () => assert.equal(v({ ...ok, money: 'skipped' }).ok, false));
test('e2e skipped while enabled fails', () => assert.equal(v({ ...ok, e2e: 'skipped' }).ok, false));
test('static is not excused by the integration/e2e flags', () => assert.equal(v({ ...ok, static: 'skipped' }, { run_static: 'true', run_integration: 'false', run_e2e: 'false' }).ok, false));
test('empty or missing flag does not excuse a skip', () => {
  assert.equal(v({ ...ok, e2e: 'skipped' }, { run_integration: 'true', run_e2e: '' }).ok, false);
  assert.equal(v({ ...ok, e2e: 'skipped' }, {}).ok, false);
});
test('any failure or cancel fails, even when the suite is disabled', () => {
  for (const job of Object.keys(ok)) {
    for (const bad of ['failure', 'cancelled']) assert.equal(v({ ...ok, [job]: bad }, off).ok, false, `${job} ${bad}`);
  }
});
test('missing or unknown results fail', () => {
  assert.equal(v({ ...ok, integration: undefined }).ok, false);
  assert.equal(v({ ...ok, money: 'weird' }).ok, false);
  assert.equal(v({}).ok, false);
});

test('a needed job that JOBS does not list fails (it must never be silently ignored)', () => {
  assert.equal(v({ ...ok, lint: 'failure' }).ok, false);
  assert.equal(v({ ...ok, lint: 'success' }).ok, false);
  assert.equal(v({ ...ok, lint: 'skipped' }, off).ok, false);
});

test('workflow needs list is exactly the JOBS keys (drift between ci-test-reusable.yml and the aggregate fails)', async () => {
  const { readFileSync } = await import('node:fs');
  const { JOBS } = await import('./ci-test-aggregate.mjs');
  const yml = readFileSync(new URL('../../.github/workflows/ci-test-reusable.yml', import.meta.url), 'utf8');
  const m = /^  ci_test:[\s\S]*?^    needs: \[([^\]]*)\]/m.exec(yml);
  assert.ok(m, 'ci_test needs list not found');
  const needs = m[1].split(',').map((x) => x.trim()).filter(Boolean).sort();
  assert.deepEqual(needs, Object.keys(JOBS).sort());
});

test('integration matrix legs equal the --total used by the shard commands (a dropped leg would leave files unrun)', async () => {
  const { readFileSync } = await import('node:fs');
  const yml = readFileSync(new URL('../../.github/workflows/ci-test-reusable.yml', import.meta.url), 'utf8');
  const legs = /shard: \[([^\]]*)\]/.exec(yml)?.[1].split(',').map((x) => Number(x.trim()));
  assert.ok(legs?.length, 'matrix shard list not found');
  const totals = [...yml.matchAll(/--total (\d+)/g)].map((x) => Number(x[1]));
  assert.ok(totals.length >= 2);
  for (const t of totals) assert.deepEqual(legs, Array.from({ length: t }, (_, i) => i + 1));
});
