#!/usr/bin/env node
// V22.3 workstream L: CI scorecard (measurement only, read-only).
// Reads GitHub Actions runs/jobs via `gh api` (GET only; no token is read or printed).
// Pure functions are exported for unit tests (fixture JSON, no network in tests).
//
// Labels: wall minutes = updated_at - run_started_at (NOT billed minutes). Queue = job.started_at -
// job.created_at (job level only, from a sample of runs). Runner minutes = sum of job durations over the
// sampled runs, extrapolated per merged change as an ESTIMATE. No savings or billing claims are made.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MIN = 60000;
const ms = (a, b) => (a && b ? new Date(b) - new Date(a) : NaN);

export function percentile(values, p) { // linear interpolation between closest ranks (type 7)
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const idx = (p / 100) * (v.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return v[lo] + (v[hi] - v[lo]) * (idx - lo);
}
const r1 = (x) => (x === null || x === undefined ? null : Math.round(x * 10) / 10);
const dist = (arr) => ({ n: arr.filter(Number.isFinite).length, p50: r1(percentile(arr, 50)), p95: r1(percentile(arr, 95)) });

export const runWallMin = (run) => ms(run.run_started_at || run.created_at, run.updated_at) / MIN;
export const jobWallMin = (job) => ms(job.started_at, job.completed_at) / MIN;
export const jobQueueMin = (job) => ms(job.created_at, job.started_at) / MIN;
export const isShardJob = (name) => /(shard|\b\d+\s*\/\s*\d+\b|\(\s*\d+\s*,\s*\d+\s*\)|[-_ ]\d+\s*of\s*\d+)/i.test(name || '');

export const SETUP_STEP_RE = /^(set up job|post |complete job|run actions\/checkout|checkout|run actions\/setup|setup|install|restore|cache|run npm (ci|install)|npm (ci|install)|prisma generate|download|upload)/i;
export function stepSetupShare(jobs) {
  let setup = 0;
  let total = 0;
  for (const j of jobs) {
    if (j.conclusion === 'skipped') continue;
    for (const st of j.steps || []) {
      const d = ms(st.started_at, st.completed_at) / MIN;
      if (!Number.isFinite(d) || st.conclusion === 'skipped') continue;
      total += d;
      if (SETUP_STEP_RE.test(st.name || '')) setup += d;
    }
  }
  return { setupMin: r1(setup), stepMin: r1(total), sharePct: total ? r1((100 * setup) / total) : null, label: 'steps matching setup/checkout/install/cache/artifact names over sampled jobs; name-regex proxy' };
}

export function perWorkflowWall(runs) {
  const by = new Map();
  for (const r of runs) {
    if ((r.status && r.status !== 'completed') || !(r.conclusion === 'success' || r.conclusion === 'failure')) continue;
    const e = by.get(r.name) || [];
    e.push(runWallMin(r));
    by.set(r.name, e);
  }
  return [...by.entries()].map(([workflow, d]) => ({ workflow, ...dist(d) })).sort((a, b) => b.n - a.n);
}

export function perWorkflowRates(runs) {
  const by = new Map();
  for (const r of runs) {
    if (r.status && r.status !== 'completed') continue;
    const k = r.name || r.path || 'unknown';
    const e = by.get(k) || { workflow: k, completed: 0, success: 0, failure: 0, cancelled: 0, skipped: 0, other: 0 };
    e.completed++;
    if (r.conclusion === 'success') e.success++;
    else if (r.conclusion === 'failure' || r.conclusion === 'timed_out') e.failure++;
    else if (r.conclusion === 'cancelled') e.cancelled++;
    else if (r.conclusion === 'skipped') e.skipped++;
    else e.other++;
    by.set(k, e);
  }
  return [...by.values()]
    .map((e) => {
      const decided = e.success + e.failure;
      return {
        ...e,
        failureRate: decided ? r1((100 * e.failure) / decided) : null, // failures / (success+failure), cancelled excluded
        cancellationRate: e.completed ? r1((100 * e.cancelled) / e.completed) : null,
      };
    })
    .sort((a, b) => b.completed - a.completed);
}

// Flake proxy: groups of (workflow, head_sha) that had a failure and ended green (re-run or new run, same sha).
export function rerunToGreen(runs) {
  const groups = new Map();
  for (const r of runs) {
    if (r.status && r.status !== 'completed') continue;
    const k = `${r.name}\u0000${r.head_sha}`;
    const g = groups.get(k) || { failed: false, success: false, maxAttempt: 1 };
    if (r.conclusion === 'failure' || r.conclusion === 'timed_out') g.failed = true;
    if (r.conclusion === 'success') g.success = true;
    g.maxAttempt = Math.max(g.maxAttempt, r.run_attempt || 1);
    // a successful run on attempt > 1 means an earlier attempt of the same run did not pass
    if (r.conclusion === 'success' && (r.run_attempt || 1) > 1) g.failed = true;
    groups.set(k, g);
  }
  const withFailure = [...groups.values()].filter((g) => g.failed);
  const green = withFailure.filter((g) => g.success);
  return {
    groups: groups.size,
    groupsWithFailure: withFailure.length,
    rerunToGreen: green.length,
    rate: withFailure.length ? r1((100 * green.length) / withFailure.length) : null,
    label: 'flake PROXY: a failed sha later green on the same workflow; real code fixes pushed to the same sha are not possible, but amended heads get a new sha and are not counted',
  };
}

export function shardTails(jobsByRun, top = 10) {
  const byName = new Map();
  const perRun = [];
  for (const [runId, jobs] of Object.entries(jobsByRun)) {
    const shards = jobs.filter((j) => isShardJob(j.name) && Number.isFinite(jobWallMin(j)) && j.conclusion !== 'skipped');
    if (shards.length >= 2) {
      const d = shards.map(jobWallMin).sort((a, b) => a - b);
      const med = percentile(d, 50);
      const slow = shards.reduce((a, b) => (jobWallMin(a) >= jobWallMin(b) ? a : b));
      perRun.push({ runId, shards: shards.length, maxMin: r1(d[d.length - 1]), medianMin: r1(med), tailRatio: med ? r1(d[d.length - 1] / med) : null, slowest: slow.name });
    }
    for (const j of shards) {
      const e = byName.get(j.name) || [];
      e.push(jobWallMin(j));
      byName.set(j.name, e);
    }
  }
  const names = [...byName.entries()]
    .map(([name, d]) => ({ name, n: d.length, p50: r1(percentile(d, 50)), p95: r1(percentile(d, 95)), max: r1(Math.max(...d)) }))
    .sort((a, b) => b.p95 - a.p95)
    .slice(0, top);
  return { runsWithShards: perRun.length, tailRatioP50: r1(percentile(perRun.map((x) => x.tailRatio), 50)), tailRatioP95: r1(percentile(perRun.map((x) => x.tailRatio), 95)), topShards: names, worstRuns: perRun.sort((a, b) => b.maxMin - a.maxMin).slice(0, 5) };
}

export function scorecard({ repo, days, runs, totalCount, jobsByRun = {}, sampleMeta = {}, mergedPrs = null, defaultBranch = 'main', now = new Date() }) {
  const completed = runs.filter((r) => !r.status || r.status === 'completed');
  const pr = completed.filter((r) => r.event === 'pull_request');
  const push = completed.filter((r) => r.event === 'push' && (!r.head_branch || r.head_branch === defaultBranch));
  const timed = (rs) => rs.filter((r) => r.conclusion === 'success' || r.conclusion === 'failure').map(runWallMin);
  const allJobs = Object.values(jobsByRun).flat();
  const runnerJobs = allJobs.filter((j) => j.conclusion !== 'skipped' && Number.isFinite(jobWallMin(j)));
  const runnerMinSampled = runnerJobs.reduce((s, j) => s + jobWallMin(j), 0);
  const sampledRuns = Object.keys(jobsByRun).length;
  // Stratified estimate (method v2): per sampled workflow, mean runner minutes of its sampled runs
  // times the number of runs of that workflow that executed (success or failure; cancelled/skipped excluded).
  // Workflows outside the sample contribute nothing (so the total leans LOW for those, HIGH nowhere by construction
  // except that the mean of a few runs is noisy).
  const perWf = {};
  for (const [id, jobs] of Object.entries(jobsByRun)) {
    const wf = sampleMeta[id];
    if (!wf) continue;
    const m = jobs.filter((j) => j.conclusion !== 'skipped' && Number.isFinite(jobWallMin(j))).reduce((s, j) => s + jobWallMin(j), 0);
    (perWf[wf] = perWf[wf] || []).push(m);
  }
  const strata = Object.entries(perWf).map(([workflow, v]) => {
    const executed = completed.filter((r) => r.name === workflow && (r.conclusion === 'success' || r.conclusion === 'failure')).length;
    const mean = v.reduce((a, c) => a + c, 0) / v.length;
    return { workflow, sampledRuns: v.length, meanRunnerMin: r1(mean), executedRuns: executed, estimatedMin: r1(mean * executed) };
  });
  const estRunnerTotal = strata.length ? strata.reduce((s, x) => s + x.meanRunnerMin * x.executedRuns, 0) : null;
  const pushHeads = new Set(push.map((r) => r.head_sha)).size;
  const merged = Number.isFinite(mergedPrs) && mergedPrs > 0 ? mergedPrs : null;
  const perRunRunner = sampledRuns ? runnerMinSampled / sampledRuns : null;
  return {
    repo,
    windowDays: days,
    generatedAt: now.toISOString(),
    coverage: runs.length ? { oldestCreatedAt: runs.reduce((m, r) => (r.created_at < m ? r.created_at : m), runs[0].created_at), newestCreatedAt: runs.reduce((m, r) => (r.created_at > m ? r.created_at : m), runs[0].created_at) } : null,
    caps: { fetchedRuns: runs.length, apiTotalCount: totalCount ?? null, truncatedByApiCap: totalCount !== undefined && totalCount !== null && totalCount > runs.length, apiCap: 1000 },
    n: { completedRuns: completed.length, prRuns: pr.length, pushRunsDefaultBranch: push.length, sampledRunsWithJobs: sampledRuns, jobs: allJobs.length },
    prCiWallMin: dist(timed(pr)),
    prCiWallMinFirstAttempt: dist(timed(pr.filter((r) => (r.run_attempt || 1) === 1))),
    queueMinJobLevel: { ...dist(allJobs.filter((j) => j.conclusion !== 'skipped').map(jobQueueMin)), label: 'job.started_at - job.created_at over sampled runs' },
    runnerMinutes: {
      method: 'v2 stratified: sum over sampled workflows of (mean runner min of its sampled runs x executed runs of that workflow); divided by merged PRs in the covered window (search API merged:start..end). Push-run head SHAs are NOT used as the denominator (skip-token pushes are not runs).',
      sampledTotal: r1(runnerMinSampled),
      perSampledRun: r1(perRunRunner),
      strata,
      estimatedWindowTotalSampledWorkflows: r1(estRunnerTotal),
      mergedPrsInWindow: merged,
      pushRunHeadShasDefaultBranch: pushHeads,
      estimatedPerMergedChange: merged && estRunnerTotal !== null ? r1(estRunnerTotal / merged) : null,
      label: 'ESTIMATE from sampled job durations, NOT billed minutes (no rounding, no multipliers); covers only the sampled workflows',
    },
    cancellationRatePct: completed.length ? r1((100 * completed.filter((r) => r.conclusion === 'cancelled').length) / completed.length) : null,
    perWorkflow: perWorkflowRates(completed),
    perWorkflowWallMin: perWorkflowWall(completed),
    jobsPerSampledRun: dist(Object.values(jobsByRun).map((j) => j.filter((x) => x.conclusion !== 'skipped').length)),
    setupSteps: stepSetupShare(allJobs),
    rerunToGreen: rerunToGreen(completed),
    shardTails: shardTails(jobsByRun),
  };
}

// ---------- GitHub read-only fetch ----------
function gh(args) {
  return JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }));
}
export function fetchMergedPrs(repo, startIso, endIso) {
  const q = encodeURIComponent(`repo:${repo} is:pr is:merged merged:${startIso.slice(0, 10)}..${endIso.slice(0, 10)}`);
  return gh([`search/issues?q=${q}&per_page=1`]).total_count;
}
export function rateRemaining() {
  return gh(['rate_limit']).resources.core.remaining;
}
export function fetchRuns(repo, sinceIso, maxPages = 10) {
  const runs = [];
  let total = 0;
  for (let page = 1; page <= maxPages; page++) {
    const d = gh([`repos/${repo}/actions/runs?created=>=${sinceIso}&status=completed&per_page=100&page=${page}`]);
    total = d.total_count;
    runs.push(...d.workflow_runs.map(({ id, name, event, status, conclusion, run_attempt, run_started_at, created_at, updated_at, head_sha, head_branch }) => ({ id, name, event, status, conclusion, run_attempt, run_started_at, created_at, updated_at, head_sha, head_branch })));
    if (d.workflow_runs.length < 100) break;
  }
  return { runs, total };
}
export function fetchJobs(repo, runId) {
  const d = gh([`repos/${repo}/actions/runs/${runId}/jobs?per_page=100&filter=latest`]);
  return d.jobs.map(({ name, status, conclusion, created_at, started_at, completed_at, steps }) => ({ name, status, conclusion, created_at, started_at, completed_at, steps: (steps || []).map((x) => ({ name: x.name, conclusion: x.conclusion, started_at: x.started_at, completed_at: x.completed_at })) }));
}
// Sample: newest first-attempt PR runs of the heaviest workflows plus newest default-branch pushes.
export function pickSample(runs, count) {
  const done = runs.filter((r) => r.conclusion !== 'skipped');
  const byWf = new Map();
  for (const r of done) byWf.set(r.name, (byWf.get(r.name) || 0) + (runWallMin(r) || 0)); // rank by total wall minutes, not run count
  const top = [...byWf.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
  const pick = [];
  const per = Math.max(1, Math.floor(count / (top.length || 1)));
  for (const wf of top) pick.push(...done.filter((r) => r.name === wf && (r.run_attempt || 1) === 1).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, per));
  return pick.slice(0, count).map((r) => r.id);
}

function parseArgs(argv) {
  const o = { days: 7, jobSample: 20, minRate: 400, format: 'json' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--repo') o.repo = argv[++i];
    else if (a === '--days') o.days = Number(argv[++i]);
    else if (a === '--job-sample') o.jobSample = Number(argv[++i]);
    else if (a === '--out') o.out = argv[++i];
    else if (a === '--fixture') o.fixture = argv[++i];
    else if (a === '--min-rate-remaining') o.minRate = Number(argv[++i]);
    else if (a === '--help') o.help = true;
  }
  return o;
}

export function main(argv = process.argv.slice(2), deps = {}) {
  const d = { rateRemaining, fetchRuns, fetchJobs, fetchMergedPrs, now: () => Date.now(), warn: (m) => console.error(m), log: (m) => console.log(m), ...deps };
  const o = parseArgs(argv);
  if (o.help || (!o.repo && !o.fixture)) {
    d.log('usage: ci-scorecard.mjs --repo owner/name [--days 7] [--job-sample 20] [--out file.json] | --fixture file.json');
    return 0;
  }
  let input;
  if (o.fixture) input = JSON.parse(readFileSync(o.fixture, 'utf8'));
  else {
    const rem = d.rateRemaining();
    if (rem < o.minRate) {
      d.warn(`refusing: only ${rem} GitHub API calls remain (min ${o.minRate}). Retry after reset.`);
      return 2;
    }
    const since = new Date(d.now() - o.days * 86400000).toISOString().slice(0, 10);
    const { runs, total } = d.fetchRuns(o.repo, since);
    if (total > runs.length) d.warn(`WARNING: API cap hit for ${o.repo}: fetched ${runs.length} of ${total} runs; the covered window is shorter than --days ${o.days}.`);
    const ids = pickSample(runs, o.jobSample);
    const jobsByRun = {};
    const sampleMeta = {};
    for (const id of ids) {
      jobsByRun[id] = d.fetchJobs(o.repo, id);
      sampleMeta[id] = runs.find((r) => r.id === id).name;
    }
    const created = runs.map((r) => r.created_at).sort();
    const mergedPrs = created.length ? d.fetchMergedPrs(o.repo, created[0], created[created.length - 1]) : null;
    input = { repo: o.repo, days: o.days, runs, totalCount: total, jobsByRun, sampleMeta, mergedPrs };
  }
  const out = JSON.stringify(scorecard(input), null, 2);
  if (o.out) writeFileSync(o.out, out + '\n');
  else d.log(out);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main());
