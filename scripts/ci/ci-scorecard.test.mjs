import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepSetupShare, perWorkflowWall, percentile, perWorkflowRates, rerunToGreen, shardTails, scorecard, isShardJob, pickSample } from './ci-scorecard.mjs';

const T = (m) => new Date(Date.UTC(2026, 11, 20, 0, m, 0)).toISOString();
const run = (id, name, conclusion, start, end, extra = {}) => ({ id, name, event: 'pull_request', status: 'completed', conclusion, run_attempt: 1, created_at: T(start), run_started_at: T(start), updated_at: T(end), head_sha: `sha${id}`, head_branch: 'x', ...extra });
const job = (name, created, started, done, conclusion = 'success') => ({ name, status: 'completed', conclusion, created_at: T(created), started_at: T(started), completed_at: T(done) });

test('percentile interpolates and ignores NaN', () => {
  assert.equal(percentile([1, 2, 3, 4, 5], 50), 3);
  assert.equal(percentile([10, 20], 50), 15);
  assert.equal(percentile([NaN, 4], 95), 4);
  assert.equal(percentile([], 50), null);
});

test('failure and cancellation rates per workflow exclude cancelled from failure denominator', () => {
  const runs = [run(1, 'CI', 'success', 0, 10), run(2, 'CI', 'failure', 0, 5), run(3, 'CI', 'cancelled', 0, 1), run(4, 'CI', 'success', 0, 9), run(5, 'lint', 'success', 0, 2)];
  const ci = perWorkflowRates(runs).find((w) => w.workflow === 'CI');
  assert.equal(ci.completed, 4);
  assert.equal(ci.failureRate, 33.3); // 1 / (2 success + 1 failure)
  assert.equal(ci.cancellationRate, 25);
});

test('rerun-to-green: failed sha later green counts; never-green does not', () => {
  const runs = [
    run(1, 'CI', 'failure', 0, 5, { head_sha: 'a' }),
    run(2, 'CI', 'success', 10, 20, { head_sha: 'a', run_attempt: 2 }),
    run(3, 'CI', 'failure', 0, 5, { head_sha: 'b' }),
    run(4, 'CI', 'success', 0, 5, { head_sha: 'c' }),
  ];
  const r = rerunToGreen(runs);
  assert.equal(r.groups, 3);
  assert.equal(r.groupsWithFailure, 2);
  assert.equal(r.rerunToGreen, 1);
  assert.equal(r.rate, 50);
});

test('attempt>1 success alone implies an earlier failed attempt (latest-attempt API view)', () => {
  const r = rerunToGreen([run(1, 'CI', 'success', 0, 5, { head_sha: 'z', run_attempt: 2 })]);
  assert.equal(r.groupsWithFailure, 1);
  assert.equal(r.rerunToGreen, 1);
});

test('shard name detection', () => {
  assert.ok(isShardJob('test (shard 3/10)'));
  assert.ok(isShardJob('unit 2/4'));
  assert.ok(!isShardJob('lint'));
});

test('shard tails: tail ratio and top shards', () => {
  const jobsByRun = {
    1: [job('t shard 1/3', 0, 1, 6), job('t shard 2/3', 0, 1, 7), job('t shard 3/3', 0, 1, 21), job('lint', 0, 1, 2)],
    2: [job('t shard 1/3', 0, 1, 5), job('t shard 2/3', 0, 1, 6), job('t shard 3/3', 0, 1, 19)],
  };
  const s = shardTails(jobsByRun);
  assert.equal(s.runsWithShards, 2);
  assert.equal(s.topShards[0].name, 't shard 3/3');
  assert.equal(s.worstRuns[0].slowest, 't shard 3/3');
  assert.equal(s.worstRuns[0].maxMin, 20);
  assert.ok(s.tailRatioP50 > 3);
});

test('scorecard end to end: P50/P95, queue, runner minutes, cap flag', () => {
  const runs = [run(1, 'CI', 'success', 0, 10), run(2, 'CI', 'success', 0, 20), run(3, 'CI', 'failure', 0, 30), run(4, 'CI', 'cancelled', 0, 1),
    run(5, 'CI', 'success', 0, 12, { event: 'push', head_branch: 'main', head_sha: 'm1' }), run(6, 'CI', 'success', 0, 12, { event: 'push', head_branch: 'main', head_sha: 'm2' })];
  const jobsByRun = { 1: [job('a', 0, 2, 12), job('b', 0, 0, 5), job('c', 0, 0, 1, 'skipped')] };
  const s = scorecard({ repo: 'o/r', days: 7, runs, totalCount: 1500, jobsByRun });
  assert.equal(s.n.prRuns, 4);
  assert.equal(s.prCiWallMin.n, 3);
  assert.equal(s.prCiWallMin.p50, 20);
  assert.equal(s.queueMinJobLevel.n, 2);
  assert.equal(s.queueMinJobLevel.p95, 1.9);
  assert.equal(s.runnerMinutes.sampledTotal, 15);
  assert.equal(s.runnerMinutes.mergedChanges, 2);
  assert.equal(s.runnerMinutes.estimatedWindowTotal, 90); // 15 per sampled run * 6 completed runs
  assert.equal(s.runnerMinutes.estimatedPerMergedChange, 45);
  assert.equal(s.caps.truncatedByApiCap, true);
  assert.equal(s.cancellationRatePct, 16.7);
  assert.match(s.runnerMinutes.label, /NOT billed/);
});

test('empty input does not throw', () => {
  const s = scorecard({ repo: 'o/r', days: 7, runs: [], totalCount: 0 });
  assert.equal(s.prCiWallMin.p50, null);
  assert.equal(s.runnerMinutes.estimatedPerMergedChange, null);
});

test('pickSample uses first-attempt runs of heaviest workflows', () => {
  const runs = [run(1, 'CI', 'success', 0, 1), run(2, 'CI', 'success', 5, 6, { run_attempt: 2 }), run(3, 'lint', 'success', 9, 10)];
  assert.deepEqual(pickSample(runs, 2).sort(), [1, 3]);
});

test('setup step share and per-workflow wall', () => {
  const st = (name, a, b) => ({ name, conclusion: 'success', started_at: T(a), completed_at: T(b) });
  const jobs = [{ conclusion: 'success', steps: [st('Set up job', 0, 1), st('Run actions/checkout@v4', 1, 2), st('Run npm ci', 2, 5), st('Run tests', 5, 15)] }];
  const s = stepSetupShare(jobs);
  assert.equal(s.setupMin, 5);
  assert.equal(s.stepMin, 15);
  assert.equal(s.sharePct, 33.3);
  const w = perWorkflowWall([run(1, 'CI', 'success', 0, 10), run(2, 'CI', 'success', 0, 20), run(3, 'CI', 'cancelled', 0, 99)]);
  assert.equal(w[0].n, 2);
  assert.equal(w[0].p50, 15);
});

test('coverage window reported from fetched runs', () => {
  const s = scorecard({ repo: 'o/r', days: 7, runs: [run(1, 'CI', 'success', 5, 6), run(2, 'CI', 'success', 50, 51)], totalCount: 2 });
  assert.equal(s.coverage.oldestCreatedAt, T(5));
  assert.equal(s.coverage.newestCreatedAt, T(50));
});
