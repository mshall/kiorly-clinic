import test from 'node:test';
import assert from 'node:assert/strict';
import { jobFamily, multiplier, runMinutes, spread, quantile, buildRepoModel } from './ci-cost-model.mjs';

const j = (name, s, e, labels = ['ubuntu-latest']) => ({ name, labels, started_at: s, completed_at: e });

test('each job is rounded up to a whole minute and skipped jobs cost nothing', () => {
  const m = runMinutes([
    j('a (1)', '2026-12-01T00:00:00Z', '2026-12-01T00:00:10Z'), // 10 s -> 1 min
    j('a (2)', '2026-12-01T00:00:00Z', '2026-12-01T00:02:01Z'), // 2 min 1 s -> 3 min
    j('skipped', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z'),
  ]);
  assert.equal(m.billable, 4);
  assert.equal(m.fam.a, 4);
});

test('runner multipliers', () => {
  assert.equal(multiplier(['ubuntu-latest']), 1);
  assert.equal(multiplier(['windows-latest']), 2);
  assert.equal(multiplier(['macos-14']), 10);
});

test('shard suffixes collapse into one family', () => {
  assert.equal(jobFamily('api-integration (4)'), 'api-integration');
  assert.equal(jobFamily('two-service (3/10)'), 'two-service');
  assert.equal(jobFamily('static'), 'static');
});

test('spread and quantile', () => {
  assert.deepEqual(spread([1, 2, 3, 4, 5, 6], 2), [2, 5]);
  assert.equal(quantile([1, 2, 3, 4], 0.5), 3);
});

test('repo model scales sampled runs to the exact total and prices by sampled job minutes', () => {
  const run = (id, wf) => ({ id, wf, ev: 'pull_request', st: 'completed', c: 'success', t0: '2026-12-01T00:00:00Z', s: '2026-12-01T00:00:00Z', e: '2026-12-01T00:10:00Z' });
  const slices = [{ total: 20, runs: [run(1, 'ci'), run(2, 'ci'), run(3, 'ci'), run(4, 'ci')] }]; // 4 read of 20
  const m = buildRepoModel('r', slices, { ci: [{ billable: 10, raw: 8, fam: { x: 10 } }] });
  assert.equal(m.runs_total, 20);
  assert.equal(m.billable_min_window, 200); // 20 runs x 10 min
  assert.equal(m.workflows[0].basis, 'sampled');
});
