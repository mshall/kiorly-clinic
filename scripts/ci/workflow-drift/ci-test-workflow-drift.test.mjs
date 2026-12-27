// Drift guards between .github/workflows/ci-test-reusable.yml and scripts/ci/ci-test-aggregate.mjs.
// They read the workflow file, so they must run where the full tree is checked out. They live in a subfolder on purpose:
// the sparse-checkout jobs (`ci_test`, `ci-required`) run only the flat glob scripts/ci/*.test.mjs and have no .github/ on disk.
// Wired in ci-test.yml, job `changes` (full checkout, runs on every PR including docs-only).
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('workflow needs list is exactly the JOBS keys (drift between ci-test-reusable.yml and the aggregate fails)', async () => {
  const { readFileSync } = await import('node:fs');
  const { JOBS } = await import('../ci-test-aggregate.mjs');
  const yml = readFileSync(new URL('../../../.github/workflows/ci-test-reusable.yml', import.meta.url), 'utf8');
  const m = /^  ci_test:[\s\S]*?^    needs: \[([^\]]*)\]/m.exec(yml);
  assert.ok(m, 'ci_test needs list not found');
  const needs = m[1].split(',').map((x) => x.trim()).filter(Boolean).sort();
  assert.deepEqual(needs, Object.keys(JOBS).sort());
});

test('integration matrix legs equal the --total used by the shard commands (a dropped leg would leave files unrun)', async () => {
  const { readFileSync } = await import('node:fs');
  const yml = readFileSync(new URL('../../../.github/workflows/ci-test-reusable.yml', import.meta.url), 'utf8');
  const legs = /shard: \[([^\]]*)\]/.exec(yml)?.[1].split(',').map((x) => Number(x.trim()));
  assert.ok(legs?.length, 'matrix shard list not found');
  const totals = [...yml.matchAll(/--total (\d+)/g)].map((x) => Number(x[1]));
  assert.ok(totals.length >= 2);
  for (const t of totals) assert.deepEqual(legs, Array.from({ length: t }, (_, i) => i + 1));
});
