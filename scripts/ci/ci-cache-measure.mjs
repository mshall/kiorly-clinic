#!/usr/bin/env node
// V22.3 workstream K+16: cache measurement (read-only, no service, no spend).
// Input: one JSON per repo {repo, runs:[{id, conclusion, created_at, jobs:[{name, conclusion, started_at, completed_at,
//   steps:[{name, conclusion, started_at, completed_at}]}]}]} (the shape `collect` writes; fixtures use the same shape).
// `collect` uses GET-only `gh api` with a hard call cap; `analyze` is pure (no network).
// Hit/miss is INFERRED from step names and durations because composite actions hide their inner steps from the jobs API.
// Every inference is labelled; none of the savings numbers is a billing claim.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RULES = {
  depSetup: /^(Setup Node\.js dependencies|Run \.\/(kiorly-marketplace\/)?\.github\/actions\/setup)$/,
  postDepSetup: /^Post (Setup Node\.js dependencies|Run \.\/(kiorly-marketplace\/)?\.github\/actions\/setup)$/,
  browserCache: /^(Cache Playwright browsers|Run actions\/cache@\S*)$/,
  postBrowserCache: /^(Post Cache Playwright browsers|Post Run actions\/cache@\S*)$/,
  browserInstall: /^(Install Playwright.*|Run \S*retry\.sh \d+ npx playwright install.*)$/i,
  build: /^(Build |build the )/i,
  otherRestore: /(actions\/cache\/restore|jest transform cache|restore the provider)/i,
};

const sec = (a, b) => (a && b ? (new Date(b) - new Date(a)) / 1000 : NaN);
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);
export function percentile(values, p) {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const i = (p / 100) * (v.length - 1);
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return v[lo] + (v[hi] - v[lo]) * (i - lo);
}
const dist = (a) => ({ n: a.filter(Number.isFinite).length, p50: r1(percentile(a, 50)), p90: r1(percentile(a, 90)), max: r1(percentile(a, 100)) });
const sum = (a) => a.reduce((s, x) => s + (Number.isFinite(x) ? x : 0), 0);

// A dependency-setup step is "slow" (miss-like tail) when it takes more than max(slowFloorSec, slowFactor x repo median).
export function analyze(input, opts = {}) {
  const slowFactor = opts.slowFactor ?? 1.8;
  const slowFloorSec = opts.slowFloorSec ?? 60;
  const postSaveSec = opts.postSaveSec ?? 5; // a Post cache step this long probably uploaded an archive (a miss)
  const assumedRestoreSec = opts.assumedRestoreSec ?? 12; // ASSUMPTION for a node_modules restore (clinic hit median ~9 s incl. setup-node)
  const npmCiSec = opts.npmCiSec ?? 21; // npm ci portion of a setup step; ONE hit-case log line (marketplace), n = 1, UNVERIFIED
  const runs = (input.runs || []).filter((r) => r.conclusion === 'success' || r.conclusion === 'failure');
  const dep = []; const post = []; const bCache = []; const bPost = []; const bInstall = []; const build = []; const other = [];
  let jobSec = 0; let jobs = 0;
  const perRun = [];
  const runDeps = []; // per-run setup durations, to count runs that contain a slow setup
  for (const r of runs) {
    let rj = 0; let rs = 0; const rd = [];
    for (const j of r.jobs || []) {
      if (j.conclusion === 'skipped') continue;
      const js = sec(j.started_at, j.completed_at);
      if (!Number.isFinite(js)) continue;
      jobs += 1; jobSec += js; rj += js;
      for (const s of j.steps || []) {
        if (s.conclusion === 'skipped') continue;
        const d = sec(s.started_at, s.completed_at);
        if (!Number.isFinite(d)) continue;
        if (RULES.depSetup.test(s.name)) { dep.push(d); rd.push(d); rs += d; }
        else if (RULES.postDepSetup.test(s.name)) post.push(d);
        else if (RULES.browserCache.test(s.name)) bCache.push(d);
        else if (RULES.postBrowserCache.test(s.name)) bPost.push(d);
        else if (RULES.browserInstall.test(s.name)) bInstall.push(d);
        else if (RULES.build.test(s.name)) build.push(d);
        else if (RULES.otherRestore.test(s.name)) other.push(d);
      }
    }
    runDeps.push(rd);
    perRun.push({ id: r.id, jobMin: r1(rj / 60), depSetupMin: r1(rs / 60) });
  }
  const med = percentile(dep, 50);
  const slowCut = Math.max(slowFloorSec, slowFactor * (med ?? 0));
  const slow = dep.filter((d) => d > slowCut);
  const slowRuns = runDeps.filter((rd) => rd.some((d) => d > slowCut)).length;
  const slowExcess = sum(slow.map((d) => d - med));
  const nRuns = runs.length || 1;
  const depTotal = sum(dep);
  // Only the npm ci portion can be replaced by a restore; platform restore, Prisma client generation and setup-node stay.
  const nmSavings = sum(dep.map((d) => Math.min(Math.max(0, npmCiSec - assumedRestoreSec), Math.max(0, d - assumedRestoreSec))));
  return {
    repo: input.repo,
    sample: { runs: runs.length, jobs, jobMinTotal: r1(jobSec / 60), jobMinPerRun: r1(jobSec / 60 / nRuns) },
    depSetupStep: { ...dist(dep), totalMin: r1(depTotal / 60), perRunMin: r1(depTotal / 60 / nRuns), shareOfJobTimePct: jobSec ? r1((100 * depTotal) / jobSec) : null },
    depSetupPostStep: { ...dist(post), saveLikeCount: post.filter((d) => d >= postSaveSec).length },
    slowTail: { cutSec: r1(slowCut), count: slow.length, slowRuns, ofRuns: runs.length, ofSetupSteps: dep.length, hitRateProxyPct: dep.length ? r1((100 * (dep.length - slow.length)) / dep.length) : null, excessMinTotal: r1(slowExcess / 60), excessMinPerRun: r1(slowExcess / 60 / nRuns), label: 'INFERRED from duration; not a logged cache result' },
    browserCache: { restoreStep: dist(bCache), postStep: { ...dist(bPost), saveLikeCount: bPost.filter((d) => d >= 3).length }, installStep: dist(bInstall), installOver60s: bInstall.filter((d) => d > 60).length },
    builds: { ...dist(build), totalMin: r1(sum(build) / 60), perRunMin: r1(sum(build) / 60 / nRuns), note: 'no build-output cache step exists for these (name regex)' },
    otherRestoreSteps: dist(other),
    scenarios: {
      missTailRemoved: { savedMinPerRun: r1(slowExcess / 60 / nRuns), pctOfJobMin: jobSec ? r1((100 * slowExcess) / jobSec) : null, label: 'upper bound if every slow setup ran at the median' },
      nodeModulesRestore: { assumedRestoreSec, npmCiSec, savedMinPerRun: r1(nmSavings / 60 / nRuns), pctOfJobMin: jobSec ? r1((100 * nmSavings) / jobSec) : null, label: 'ASSUMPTION-based (restore time not measured for this repo); UNVERIFIED' },
    },
    perRun,
  };
}

export const THRESHOLD = { minSavedMinPerRun: 5, minPctOfJobMin: 5 };
export function decide(a, threshold = THRESHOLD) {
  const t = a.scenarios.missTailRemoved;
  const n = a.scenarios.nodeModulesRestore;
  const measuredGo = t.savedMinPerRun >= threshold.minSavedMinPerRun && t.pctOfJobMin >= threshold.minPctOfJobMin;
  const assumedGo = n.savedMinPerRun >= threshold.minSavedMinPerRun && n.pctOfJobMin >= threshold.minPctOfJobMin;
  return { measuredGo, assumedGo, verdict: measuredGo ? 'GO (measured)' : assumedGo ? 'TRIAL-ONLY (assumption-based; measure one branch A/B first)' : 'NO-GO' };
}

// ---- collect (GET only, hard cap on calls) ----
export function collect(repo, workflowFile, { limit = 40, maxCalls = 45 } = {}) {
  let calls = 0;
  const get = (path) => {
    if (calls >= maxCalls) throw new Error(`call cap ${maxCalls} reached`);
    calls += 1;
    return JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
  };
  const list = get(`repos/mshall/${repo}/actions/workflows/${workflowFile}/runs?event=pull_request&status=completed&per_page=100`);
  const picked = list.workflow_runs.filter((r) => r.conclusion !== 'cancelled').slice(0, limit);
  const runs = picked.map((r) => ({ id: r.id, conclusion: r.conclusion, created_at: r.created_at, jobs: get(`repos/mshall/${repo}/actions/runs/${r.id}/jobs?per_page=100&filter=latest`).jobs.map((j) => ({ name: j.name, conclusion: j.conclusion, started_at: j.started_at, completed_at: j.completed_at, steps: (j.steps || []).map((s) => ({ name: s.name, conclusion: s.conclusion, started_at: s.started_at, completed_at: s.completed_at })) })) }));
  return { input: { repo, runs }, calls };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, a, b, c] = process.argv.slice(2);
  if (cmd === 'analyze') {
    const out = analyze(JSON.parse(readFileSync(a, 'utf8')));
    out.decision = decide(out);
    const txt = JSON.stringify(out, null, 2);
    if (b) writeFileSync(b, txt + '\n'); else console.log(txt);
  } else if (cmd === 'collect') {
    const { input, calls } = collect(a, b);
    writeFileSync(c, JSON.stringify(input) + '\n');
    console.error(`calls used: ${calls}`);
  } else {
    console.error('usage: ci-cache-measure.mjs analyze <input.json> [out.json] | collect <repo> <workflow.yml> <out.json>');
    process.exit(2);
  }
}
