import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdict } from './ci-test-aggregate.mjs';

const ok = { static: 'success', integration: 'success', money: 'success', e2e: 'success' };
const on = { run_integration: 'true', run_e2e: 'true' };
const v = (results, flags = on) => verdict({ results, flags });

test('all success passes', () => assert.equal(v(ok).ok, true));
test('suites disabled by input: their skips pass', () => {
  assert.equal(v({ ...ok, integration: 'skipped', money: 'skipped', e2e: 'skipped' }, { run_integration: 'false', run_e2e: 'false' }).ok, true);
});
test('integration skipped while enabled fails', () => assert.equal(v({ ...ok, integration: 'skipped' }).ok, false));
test('money skipped while enabled fails', () => assert.equal(v({ ...ok, money: 'skipped' }).ok, false));
test('e2e skipped while enabled fails', () => assert.equal(v({ ...ok, e2e: 'skipped' }).ok, false));
test('static can never be skipped', () => assert.equal(v({ ...ok, static: 'skipped' }, { run_integration: 'false', run_e2e: 'false' }).ok, false));
test('empty or missing flag does not excuse a skip', () => {
  assert.equal(v({ ...ok, e2e: 'skipped' }, { run_integration: 'true', run_e2e: '' }).ok, false);
  assert.equal(v({ ...ok, e2e: 'skipped' }, {}).ok, false);
});
test('any failure or cancel fails, even when the suite is disabled', () => {
  for (const job of Object.keys(ok)) {
    for (const bad of ['failure', 'cancelled']) assert.equal(v({ ...ok, [job]: bad }, { run_integration: 'false', run_e2e: 'false' }).ok, false, `${job} ${bad}`);
  }
});
test('missing or unknown results fail', () => {
  assert.equal(v({ ...ok, integration: undefined }).ok, false);
  assert.equal(v({ ...ok, money: 'weird' }).ok, false);
  assert.equal(v({}).ok, false);
});
