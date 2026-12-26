import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, decide, percentile, RULES } from './ci-cache-measure.mjs';

const T0 = Date.parse('2026-12-26T10:00:00Z');
const at = (s) => new Date(T0 + s * 1000).toISOString();
const step = (name, start, dur, conclusion = 'success') => ({ name, conclusion, started_at: at(start), completed_at: at(start + dur) });
function job(setup, post = 0, extra = []) {
  const steps = [step('Setup Node.js dependencies', 5, setup), step('Post Setup Node.js dependencies', 100, post), ...extra];
  return { name: 'j', conclusion: 'success', started_at: at(0), completed_at: at(200), steps };
}
const run = (id, jobs, conclusion = 'success') => ({ id, conclusion, jobs });

test('percentile interpolates and ignores NaN', () => {
  assert.equal(percentile([1, 2, 3, 4], 50), 2.5);
  assert.equal(percentile([NaN], 50), null);
});

test('all-fast setup is a 100% hit proxy with no tail', () => {
  const a = analyze({ repo: 'x', runs: [run(1, [job(9), job(10), job(11)]), run(2, [job(9)])] });
  assert.equal(a.sample.runs, 2);
  assert.equal(a.sample.jobs, 4);
  assert.equal(a.slowTail.count, 0);
  assert.equal(a.slowTail.hitRateProxyPct, 100);
  assert.equal(a.depSetupPostStep.saveLikeCount, 0);
  assert.equal(decide(a).verdict, 'NO-GO');
});

test('a slow setup is counted as a miss-like tail and its excess over the median is the saving', () => {
  const jobs = [job(40), job(40), job(40), job(100, 6)];
  const a = analyze({ repo: 'x', runs: [run(1, jobs)] });
  assert.equal(a.slowTail.count, 1);
  assert.equal(a.slowTail.hitRateProxyPct, 75);
  assert.equal(a.depSetupPostStep.saveLikeCount, 1);
  assert.equal(a.slowTail.excessMinTotal, 1); // (100-40)s = 1 min
});

test('skipped jobs/steps and cancelled runs are excluded', () => {
  const skippedJob = { ...job(500), conclusion: 'skipped' };
  const skippedStep = { ...job(9), steps: [step('Setup Node.js dependencies', 0, 500, 'skipped')] };
  const a = analyze({ repo: 'x', runs: [run(1, [skippedJob, skippedStep, job(9)]), run(2, [job(500)], 'cancelled')] });
  assert.equal(a.sample.runs, 1);
  assert.equal(a.sample.jobs, 2);
  assert.equal(a.depSetupStep.n, 1);
});

test('node_modules scenario saves only the npm ci portion and is labelled an assumption', () => {
  const a = analyze({ repo: 'x', runs: [run(1, [job(43), job(43)])] }, { assumedRestoreSec: 12, npmCiSec: 21 });
  // each setup can shed at most 21-12 = 9 s; 2 jobs = 18 s = 0.3 min
  assert.equal(a.scenarios.nodeModulesRestore.savedMinPerRun, 0.3);
  assert.match(a.scenarios.nodeModulesRestore.label, /UNVERIFIED/);
});

test('decision needs both the minute and the percent threshold', () => {
  const base = { scenarios: { missTailRemoved: { savedMinPerRun: 6, pctOfJobMin: 4 }, nodeModulesRestore: { savedMinPerRun: 6, pctOfJobMin: 6 } } };
  assert.equal(decide(base).measuredGo, false);
  assert.match(decide(base).verdict, /TRIAL-ONLY/);
  base.scenarios.missTailRemoved.pctOfJobMin = 6;
  assert.equal(decide(base).verdict, 'GO (measured)');
});

test('step-name rules match the real names seen in both repos', () => {
  for (const n of ['Setup Node.js dependencies', 'Run ./kiorly-marketplace/.github/actions/setup', 'Run ./.github/actions/setup']) assert.ok(RULES.depSetup.test(n), n);
  assert.ok(RULES.postDepSetup.test('Post Run ./kiorly-marketplace/.github/actions/setup'));
  assert.ok(RULES.browserCache.test('Cache Playwright browsers'));
  assert.ok(RULES.browserInstall.test('Install Playwright (Chromium)'));
  assert.ok(RULES.build.test('Build API and web for E2E'));
  assert.ok(!RULES.depSetup.test('Run actions/checkout@abc'));
});

test('headline arithmetic is pinned on a small known input (setup share, per-run division, percents)', () => {
  // run 1: two jobs of 200 s, setup 40 s each. run 2: setup 40 s and 160 s (slow). Median setup 40 s, cut max(60, 72) = 72 s.
  const a = analyze({ repo: 'x', runs: [run(1, [job(40), job(40)]), run(2, [job(40), job(160)])] });
  assert.equal(a.sample.jobMinTotal, 13.3); // 800 s
  assert.equal(a.sample.jobMinPerRun, 6.7); // 400 s per run
  assert.equal(a.depSetupStep.totalMin, 4.7); // 280 s
  assert.equal(a.depSetupStep.perRunMin, 2.3); // 280 s / 2 runs
  assert.equal(a.depSetupStep.shareOfJobTimePct, 35); // 280 / 800
  assert.equal(a.slowTail.count, 1);
  assert.equal(a.slowTail.slowRuns, 1);
  assert.equal(a.slowTail.ofRuns, 2);
  assert.equal(a.slowTail.hitRateProxyPct, 75);
  assert.equal(a.slowTail.excessMinTotal, 2); // (160-40) s
  assert.equal(a.slowTail.excessMinPerRun, 1); // 2 min / 2 runs
  assert.equal(a.scenarios.missTailRemoved.savedMinPerRun, 1);
  assert.equal(a.scenarios.missTailRemoved.pctOfJobMin, 15); // 120 / 800
  // node_modules: each of 4 setups sheds min(21-12, d-12) = 9 s, so 36 s total
  assert.equal(a.scenarios.nodeModulesRestore.savedMinPerRun, 0.3); // 36 s / 60 / 2 runs
  assert.equal(a.scenarios.nodeModulesRestore.pctOfJobMin, 4.5); // 36 / 800
});
