// Self-test for scripts/ci/pr-scope-guard.mjs (offline, no repo files read). Red cases first: a blanket rewrite must fail, the same PR with a reasoned exception passes,
// and ordinary PRs, mechanical renames, generated files and additive docs must not trip it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXCEPTION_RE, LIMITS, evaluateScope, isGenerated, parseFiles } from './pr-scope-guard.mjs';

const mod = (n, add, del, prefix = 'apps/api/src/x') => Array.from({ length: n }, (_, i) => ({ filename: `${prefix}/f${i}.ts`, status: 'modified', additions: add, deletions: del }));

test('a blanket rewrite (many files replaced wholesale) fails without an exception', () => {
  const r = evaluateScope(mod(LIMITS.maxRewrittenFiles + 1, 120, 110));
  assert.equal(r.ok, false);
  assert.equal(r.rewrittenFiles, LIMITS.maxRewrittenFiles + 1);
});
test('one huge rewrite by line volume fails too', () => {
  assert.equal(evaluateScope(mod(10, 400, 380)).ok, false);
});
test('the same PR passes with a reasoned Rewrite-Approved line, and not with an empty or too-short one', () => {
  const files = mod(40, 100, 100);
  assert.equal(evaluateScope(files, 'Summary\n\nRewrite-Approved: ADR-999 replaces the legacy adapter layer in one step').ok, true);
  assert.equal(evaluateScope(files, 'Rewrite-Approved: yes').ok, false);
  assert.equal(evaluateScope(files, 'Rewrite-Approved:').ok, false);
  assert.equal(evaluateScope(files, 'no exception here').ok, false);
  assert.ok(EXCEPTION_RE.test('x\nrewrite-approved: decision D-123 because the old model cannot be migrated piecemeal'));
});
test('ordinary PRs pass: small edits, a few rewritten files, additive and removed files, docs', () => {
  assert.equal(evaluateScope(mod(300, 10, 9)).ok, true, 'a 300-file mechanical rename with small per-file changes');
  assert.equal(evaluateScope(mod(LIMITS.maxRewrittenFiles, 60, 60)).ok, true, 'exactly at the file limit');
  assert.equal(evaluateScope(Array.from({ length: 300 }, (_, i) => ({ filename: `Docs/g${i}.md`, status: 'added', additions: 400, deletions: 0 }))).ok, true, 'a large additive docs PR');
  assert.equal(evaluateScope(Array.from({ length: 80 }, (_, i) => ({ filename: `old/m${i}.ts`, status: 'removed', additions: 0, deletions: 500 }))).ok, true, 'removing dead files is not a rewrite');
  assert.equal(evaluateScope(mod(5, 50, 1)).ok, true, 'extending files is not replacing them');
  assert.equal(evaluateScope([]).ok, true);
});
test('generated and lock files never count', () => {
  const gen = [
    ...mod(60, 500, 500, 'apps/api/openapi'), { filename: 'package-lock.json', status: 'modified', additions: 5000, deletions: 4000 },
    { filename: '_docs/flags/FLAG_INVENTORY.json', status: 'modified', additions: 900, deletions: 900 },
  ];
  assert.equal(evaluateScope(gen).ok, true);
  assert.ok(isGenerated('vendor/x.tgz') && isGenerated('apps/api/openapi/a.json') && !isGenerated('apps/api/src/a.ts'));
});
test('input parsing accepts a JSON array and one object per line', () => {
  assert.equal(parseFiles('[{"filename":"a","status":"modified","additions":1,"deletions":1}]').length, 1);
  assert.equal(parseFiles('{"filename":"a"}\n{"filename":"b"}\n').length, 2);
  assert.deepEqual(parseFiles(''), []);
});
