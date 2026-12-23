import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdict } from './ci-required-aggregate.mjs';

const v = (changesResult, codeOutput, ci_test) => verdict({ changesResult, codeOutput, needs: { ci_test } });

test('all success passes', () => assert.equal(v('success', 'true', 'success').ok, true));
test('docs-only success passes', () => assert.equal(v('success', 'false', 'success').ok, true));
test('docs-only with skipped ci_test passes', () => assert.equal(v('success', 'false', 'skipped').ok, true));
test('changes failed -> fails (ci_test skipped must not count as pass)', () => {
  assert.equal(v('failure', '', 'skipped').ok, false);
  assert.equal(v('failure', 'false', 'skipped').ok, false);
});
test('changes cancelled -> fails', () => assert.equal(v('cancelled', 'false', 'skipped').ok, false));
test('empty code output with skipped ci_test -> fails', () => {
  assert.equal(v('success', '', 'skipped').ok, false);
  assert.equal(v('success', undefined, 'skipped').ok, false);
});
test('code=true with skipped ci_test -> fails', () => assert.equal(v('success', 'true', 'skipped').ok, false));
test('cancelled ci_test -> fails even when docs-only', () => assert.equal(v('success', 'false', 'cancelled').ok, false));
test('failed ci_test -> fails', () => assert.equal(v('success', 'true', 'failure').ok, false));
test('missing/unknown results fail', () => {
  assert.equal(v('success', 'true', undefined).ok, false);
  assert.equal(v(undefined, 'true', 'success').ok, false);
  assert.equal(v('success', 'true', 'weird').ok, false);
});
test('empty needs fails', () => assert.equal(verdict({ changesResult: 'success', codeOutput: 'true', needs: {} }).ok, false));
