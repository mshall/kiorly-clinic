import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main, stepSetupShare, perWorkflowWall, percentile, perWorkflowRates, rerunToGreen, shardTails, scorecard, isShardJob, pickSample } from './ci-scorecard.mjs';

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

test('scorecard end to end: P50/P95, queue, stratified runner minutes, merged PR denominator, cap flag', () => {
  const runs = [run(1, 'CI', 'success', 0, 10), run(2, 'CI', 'success', 0, 20), run(3, 'CI', 'failure', 0, 30), run(4, 'CI', 'cancelled', 0, 1),
    run(7, 'CI', 'skipped', 0, 0), run(5, 'CI', 'success', 0, 12, { event: 'push', head_branch: 'main', head_sha: 'm1' }), run(6, 'CI', 'success', 0, 12, { event: 'push', head_branch: 'main', head_sha: 'm2' })];
  const jobsByRun = { 1: [job('a', 0, 2, 12), job('b', 0, 0, 5), job('c', 0, 0, 1, 'skipped')] };
  const s = scorecard({ repo: 'o/r', days: 7, runs, totalCount: 1500, jobsByRun, sampleMeta: { 1: 'CI' }, mergedPrs: 5 });
  assert.equal(s.n.prRuns, 5);
  assert.equal(s.prCiWallMin.n, 3);
  assert.equal(s.prCiWallMin.p50, 20);
  assert.equal(s.queueMinJobLevel.n, 2);
  assert.equal(s.queueMinJobLevel.p95, 1.9);
  assert.equal(s.runnerMinutes.sampledTotal, 15);
  // executed CI runs = 5 (success/failure only; the cancelled and skipped runs are excluded), mean 15 => 75
  assert.equal(s.runnerMinutes.strata[0].executedRuns, 5);
  assert.equal(s.runnerMinutes.estimatedWindowTotalSampledWorkflows, 75);
  assert.equal(s.runnerMinutes.mergedPrsInWindow, 5);
  assert.equal(s.runnerMinutes.pushRunHeadShasDefaultBranch, 2);
  assert.equal(s.runnerMinutes.estimatedPerMergedChange, 15);
  assert.equal(s.caps.truncatedByApiCap, true);
  assert.equal(s.cancellationRatePct, 14.3);
  assert.match(s.runnerMinutes.label, /NOT billed/);
});

test('no merged PR count => no per-change figure (never falls back to push runs)', () => {
  const s = scorecard({ repo: 'o/r', days: 7, runs: [run(1, 'CI', 'success', 0, 5)], totalCount: 1, jobsByRun: { 1: [job('a', 0, 0, 5)] }, sampleMeta: { 1: 'CI' }, mergedPrs: null });
  assert.equal(s.runnerMinutes.estimatedPerMergedChange, null);
});

test('no merged PR count with main-branch push runs present => still null (fallback to push-run head SHAs must not exist)', () => {
  const runs = [run(1, 'CI', 'success', 0, 5), run(5, 'CI', 'success', 0, 12, { event: 'push', head_branch: 'main', head_sha: 'm1' }), run(6, 'CI', 'success', 0, 12, { event: 'push', head_branch: 'main', head_sha: 'm2' })];
  const s = scorecard({ repo: 'o/r', days: 7, runs, totalCount: 3, jobsByRun: { 1: [job('a', 0, 0, 5)] }, sampleMeta: { 1: 'CI' }, mergedPrs: null });
  assert.equal(s.n.pushRunsDefaultBranch, 2);
  assert.equal(s.runnerMinutes.pushRunHeadShasDefaultBranch, 2);
  assert.equal(s.runnerMinutes.mergedPrsInWindow, null);
  assert.equal(s.runnerMinutes.estimatedPerMergedChange, null);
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

const fx = (extra = {}) => ({
  rateRemaining: () => 5000,
  fetchRuns: () => ({ runs: [run(1, 'CI', 'success', 0, 5)], total: 1 }),
  fetchJobs: () => [job('a', 0, 0, 5)],
  fetchMergedPrs: () => 3,
  warn: () => {},
  log: () => {},
  now: () => Date.UTC(2026, 11, 21),
  ...extra,
});

test('main refuses below the 400-call floor and does not fetch', () => {
  const msgs = [];
  let fetched = false;
  const code = main(['--repo', 'o/r'], fx({ rateRemaining: () => 399, warn: (m) => msgs.push(m), fetchRuns: () => { fetched = true; return { runs: [], total: 0 }; } }));
  assert.equal(code, 2);
  assert.equal(fetched, false);
  assert.match(msgs[0], /refusing: only 399/);
});

test('main runs at exactly the floor and prints the scorecard', () => {
  const out = [];
  assert.equal(main(['--repo', 'o/r'], fx({ rateRemaining: () => 400, log: (m) => out.push(m) })), 0);
  const s = JSON.parse(out[0]);
  assert.equal(s.runnerMinutes.mergedPrsInWindow, 3);
});

test('main warns when the 1000-run API cap is hit', () => {
  const msgs = [];
  main(['--repo', 'o/r'], fx({ fetchRuns: () => ({ runs: [run(1, 'CI', 'success', 0, 5)], total: 1714 }), warn: (m) => msgs.push(m) }));
  assert.match(msgs[0], /API cap hit/);
});

test('main with no args prints usage', () => {
  const out = [];
  assert.equal(main([], fx({ log: (m) => out.push(m) })), 0);
  assert.match(out[0], /usage/);
});
