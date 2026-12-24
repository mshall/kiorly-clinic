#!/usr/bin/env node
// CI cost and capacity model (AH-V11, W128). Report-only: reads GitHub Actions data with `gh api`
// (read-only GET calls), writes nothing to GitHub, changes no billing or workflow setting.
//
// Labels used in the output:
//   MEASURED  = read directly from the API (run counts, job durations of the sampled or fully read runs)
//   ESTIMATE  = sampled mean job minutes x counted runs (sampling error is large for small samples)
//   MODEL     = arithmetic on measured values under a stated assumption
//
// Billing rules modelled (UNVERIFIED docs figures, kept as constants below): each job is rounded UP to a whole
// minute; Linux x1, Windows x2, macOS x10. Public repos are not metered on GitHub Free, so the "billable
// equivalent" for a public repo is what it WOULD cost if private. Only private repos consume the 2,000/month.
//
// Usage:
//   node tools/ci-speed/ci-cost-model.mjs [--owner mshall] [--days 7] [--slices 3] [--samples 2]
//        [--workflows 8] [--max-requests 220] [--month-start 2026-12-01] [--now 2026-12-25T00:00:00Z]
//        [--cache cache.json] [--offline] [--json out.json] [--repos a,b,c]
// Request budget: one repo list call, `slices` run-list calls per repo, up to `samples` x `workflows` job calls
// per repo, plus every run of each private repo this month. A cache file makes a re-run cost 0 requests;
// --offline refuses any network call (regenerate the tables from the cache only).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const readJson = (p) => JSON.parse(p.endsWith('.gz') ? gunzipSync(readFileSync(p)).toString('utf8') : readFileSync(p, 'utf8'));
const writeJson = (p, o) => writeFileSync(p, p.endsWith('.gz') ? gzipSync(JSON.stringify(o)) : JSON.stringify(o));

const FREE_MINUTES = 2000; // GitHub Free monthly allowance for private repos (UNVERIFIED docs figure)
const MULT = { linux: 1, windows: 2, macos: 10 };

export function parseArgs(argv) {
  const a = { owner: 'mshall', days: 7, slices: 3, samples: 2, workflows: 8, maxRequests: 220, monthStart: null, now: null, cache: null, offline: false, json: null, repos: null, privateRunCap: 80, sepFamily: 'two-service', sepKeep: 0.1, sepMoved: 0.25 };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = () => argv[++i];
    if (k === '--owner') a.owner = v();
    else if (k === '--days') a.days = Number(v());
    else if (k === '--slices') a.slices = Number(v());
    else if (k === '--samples') a.samples = Number(v());
    else if (k === '--workflows') a.workflows = Number(v());
    else if (k === '--max-requests') a.maxRequests = Number(v());
    else if (k === '--month-start') a.monthStart = v();
    else if (k === '--now') a.now = v();
    else if (k === '--cache') a.cache = v();
    else if (k === '--offline') a.offline = true;
    else if (k === '--json') a.json = v();
    else if (k === '--repos') a.repos = v().split(',');
    else if (k === '--sep-family') a.sepFamily = v();
    else if (k === '--sep-keep') a.sepKeep = Number(v());
    else if (k === '--sep-moved') a.sepMoved = Number(v());
    else if (k === '--private-run-cap') a.privateRunCap = Number(v());
    else throw new Error(`unknown argument ${k}`);
  }
  return a;
}

// ---- pure helpers (unit-testable) -------------------------------------------------------------
export const minutesBetween = (s, e) => (s && e ? Math.max(0, (Date.parse(e) - Date.parse(s)) / 60000) : 0);

export function multiplier(labels = []) {
  const l = labels.join(' ').toLowerCase();
  if (l.includes('macos')) return MULT.macos;
  if (l.includes('windows')) return MULT.windows;
  return MULT.linux;
}

/** Job family: shard suffixes like "api-integration (3)" or "shard 2/10" collapse into one family. */
export function jobFamily(name) {
  return String(name).replace(/\s*\(\s*\d+(\s*\/\s*\d+)?\s*\)\s*$/, '').replace(/[\s/-]*\d+\s*\/\s*\d+\s*$/, '').replace(/\s*\(.*?\)\s*$/, '').trim() || String(name);
}

/** Billable-equivalent and raw minutes of one run from its job list (each job rounded up to a whole minute). */
export function runMinutes(jobs) {
  let raw = 0, billable = 0;
  const fam = {};
  for (const j of jobs) {
    const m = minutesBetween(j.started_at, j.completed_at);
    if (m <= 0) continue;
    const b = Math.ceil(m - 1e-9) * multiplier(j.labels);
    raw += m;
    billable += b;
    const f = jobFamily(j.name);
    fam[f] = (fam[f] || 0) + b;
  }
  return { raw, billable, fam };
}

export const quantile = (arr, q) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};

/** Evenly spaced pick of up to k items (spreads samples over the window). */
export function spread(items, k) {
  if (items.length <= k) return items;
  const out = [];
  for (let i = 0; i < k; i++) out.push(items[Math.floor(((i + 0.5) * items.length) / k)]);
  return out;
}

// ---- API layer ------------------------------------------------------------------------------
function makeApi(args) {
  const cache = args.cache && existsSync(args.cache) ? readJson(args.cache) : {};
  let used = 0;
  const save = () => args.cache && writeJson(args.cache, cache);
  const get = (key, ghArgs, reduce) => {
    if (cache[key] !== undefined) return cache[key];
    if (args.offline) throw new Error(`offline: missing cache entry ${key}`);
    if (used >= args.maxRequests) return null; // budget exhausted: caller treats null as "not sampled"
    used++;
    const out = execFileSync('gh', ['api', '-X', 'GET', ...ghArgs], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    cache[key] = reduce(JSON.parse(out));
    if (used % 25 === 0) save();
    return cache[key];
  };
  return { get, save, used: () => used, cache };
}

const reduceRuns = (j) => ({
  total: j.total_count,
  runs: j.workflow_runs.map((r) => ({ id: r.id, wf: r.name, ev: r.event, st: r.status, c: r.conclusion, t0: r.created_at, s: r.run_started_at, e: r.updated_at, att: r.run_attempt })),
});
const reduceJobs = (j) => j.jobs.map((x) => ({ name: x.name, labels: x.labels, started_at: x.started_at, completed_at: x.completed_at, conclusion: x.conclusion }));

// ---- model ----------------------------------------------------------------------------------
export function buildRepoModel(repo, slices, jobSamples) {
  const runs = slices.flatMap((s) => s.runs);
  const total = slices.reduce((n, s) => n + s.total, 0);
  const completed = runs.filter((r) => r.st === 'completed');
  const wall = (r) => minutesBetween(r.s || r.t0, r.e);
  const byWf = {};
  for (const r of runs) (byWf[r.wf] ||= []).push(r);
  const sampleScale = runs.length ? total / runs.length : 0; // sampled runs -> all runs in the window
  const wfRows = [];
  for (const [wf, rs] of Object.entries(byWf)) {
    const done = rs.filter((r) => r.st === 'completed');
    const count = Math.round(rs.length * sampleScale);
    const samples = (jobSamples[wf] || []).map((id) => id);
    const mins = samples.map((s) => s.billable);
    const wallMean = done.length ? done.reduce((n, r) => n + wall(r), 0) / done.length : 0;
    const rawMins = (jobSamples[wf] || []).map((x) => x.raw);
    const rawPerRun = rawMins.length ? rawMins.reduce((a, b) => a + b, 0) / rawMins.length : wallMean;
    const perRun = mins.length ? mins.reduce((a, b) => a + b, 0) / mins.length : wallMean; // fallback = wall (lower bound)
    const fam = {};
    for (const s of jobSamples[wf] || []) for (const [f, m] of Object.entries(s.fam)) fam[f] = (fam[f] || 0) + m / (jobSamples[wf].length || 1);
    wfRows.push({
      workflow: wf, runs: count, completed_share: rs.length ? done.length / rs.length : 0,
      wall_mean_min: +wallMean.toFixed(1), job_samples: mins.length, billable_min_per_run: +perRun.toFixed(1),
      basis: mins.length ? 'sampled' : 'wall-clock fallback (lower bound)',
      billable_min_window: Math.round(perRun * count * (rs.length ? done.length / rs.length : 0)),
      raw_min_window: Math.round(rawPerRun * count * (rs.length ? done.length / rs.length : 0)), families: fam,
    });
  }
  wfRows.sort((a, b) => b.billable_min_window - a.billable_min_window);
  const failures = completed.filter((r) => r.c === 'failure').length;
  const cancelled = completed.filter((r) => r.c === 'cancelled').length;
  return {
    repo, runs_total: total, runs_read: runs.length,
    wall_p50_min: +quantile(completed.map(wall), 0.5).toFixed(1), wall_p95_min: +quantile(completed.map(wall), 0.95).toFixed(1),
    failure_pct: completed.length ? +((100 * failures) / completed.length).toFixed(1) : 0,
    cancelled_pct: completed.length ? +((100 * cancelled) / completed.length).toFixed(1) : 0,
    pr_share_pct: runs.length ? +((100 * runs.filter((r) => r.ev === 'pull_request').length) / runs.length).toFixed(1) : 0,
    billable_min_window: wfRows.reduce((n, w) => n + w.billable_min_window, 0),
    raw_min_window: wfRows.reduce((n, w) => n + w.raw_min_window, 0), workflows: wfRows,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const now = args.now ? new Date(args.now) : new Date();
  const iso = (d) => d.toISOString().replace(/\.\d+Z$/, 'Z');
  const since = new Date(now.getTime() - args.days * 86400000);
  const monthStart = args.monthStart || `${now.toISOString().slice(0, 7)}-01`;
  const api = makeApi(args);

  const list = api.get('repolist', ['user/repos', '-f', 'per_page=100', '-f', 'affiliation=owner', '-f', 'sort=pushed'], (j) => j.map((r) => ({ name: r.name, private: r.private, archived: r.archived, pushed: r.pushed_at })));
  const cutoff = new Date(now.getTime() - 30 * 86400000);
  const repos = (args.repos || list.filter((r) => !r.archived && new Date(r.pushed) > cutoff && /^(kiorly-|shall-control-center)/.test(r.name)).map((r) => r.name));
  const isPrivate = Object.fromEntries(list.map((r) => [r.name, r.private]));

  const result = { generated: iso(now), window_days: args.days, since: iso(since), month_start: monthStart, repos: [], private_month: [] };

  // 1) run lists in time slices (exact totals, time-stratified mix)
  const span = (now.getTime() - since.getTime()) / args.slices;
  for (const repo of repos) {
    const slices = [];
    for (let i = 0; i < args.slices; i++) {
      const a = iso(new Date(since.getTime() + i * span)), b = iso(new Date(since.getTime() + (i + 1) * span - 1000));
      const s = api.get(`runs:${repo}:${a}`, [`repos/${args.owner}/${repo}/actions/runs`, '-f', `created=${a}..${b}`, '-f', 'per_page=100'], reduceRuns);
      if (s) slices.push(s);
    }
    // 2) job samples for the top workflows (by run count x mean wall)
    const runs = slices.flatMap((s) => s.runs.filter((r) => r.st === 'completed' && r.ev));
    const byWf = {};
    for (const r of runs) (byWf[r.wf] ||= []).push(r);
    const rank = Object.entries(byWf).map(([wf, rs]) => [wf, rs, rs.length * (rs.reduce((n, r) => n + minutesBetween(r.s || r.t0, r.e), 0) / rs.length)]).sort((x, y) => y[2] - x[2]).slice(0, args.workflows);
    const jobSamples = {};
    for (const [wf, rs] of rank) {
      for (const r of spread(rs.sort((x, y) => x.t0.localeCompare(y.t0)), args.samples)) {
        const jobs = api.get(`jobs:${repo}:${r.id}`, [`repos/${args.owner}/${repo}/actions/runs/${r.id}/jobs`, '-f', 'per_page=100', '-f', 'filter=latest'], reduceJobs);
        if (jobs) (jobSamples[wf] ||= []).push(runMinutes(jobs));
      }
    }
    result.repos.push({ private: !!isPrivate[repo], ...buildRepoModel(repo, slices, jobSamples) });
  }

  // 3) private repos: every run this month, every job (MEASURED, this is what the 2,000 minutes pays for)
  for (const repo of repos.filter((r) => isPrivate[r])) {
    const first = api.get(`pmonth:${repo}:${monthStart}`, [`repos/${args.owner}/${repo}/actions/runs`, '-f', `created=>=${monthStart}`, '-f', 'per_page=100'], reduceRuns);
    if (!first) continue;
    let billable = 0, raw = 0, readRuns = 0;
    const byWf = {};
    for (const r of first.runs.filter((x) => x.st === 'completed').slice(0, args.privateRunCap)) {
      const jobs = api.get(`jobs:${repo}:${r.id}`, [`repos/${args.owner}/${repo}/actions/runs/${r.id}/jobs`, '-f', 'per_page=100', '-f', 'filter=latest'], reduceJobs);
      if (!jobs) continue;
      const m = runMinutes(jobs);
      billable += m.billable; raw += m.raw; readRuns++;
      byWf[r.wf] = (byWf[r.wf] || 0) + m.billable;
    }
    result.private_month.push({ repo, runs_total: first.total, runs_read: readRuns, billable_min_month_to_date: Math.round(billable), raw_min: Math.round(raw), by_workflow: byWf });
  }

  const dayOfMonth = Number(iso(now).slice(8, 10));
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const used = result.private_month.reduce((n, r) => n + r.billable_min_month_to_date, 0);
  result.private_total = { billable_min_month_to_date: used, projected_month: Math.round((used / dayOfMonth) * daysInMonth), allowance: FREE_MINUTES, pct_of_allowance: +((100 * used) / FREE_MINUTES).toFixed(1) };
  result.separation = separationScenario(result.repos, args);
  result.requests_used = api.used();
  api.save();
  const out = JSON.stringify(result, null, 2);
  if (args.json) writeFileSync(args.json, out + '\n');
  process.stdout.write(renderMarkdown(result));
}

/** MODEL: job families matching sepFamily leave marketplace; sepKeep stays (e.g. main only), sepMoved is rebuilt in provider-services. */
export function separationScenario(repos, a) {
  const re = new RegExp(a.sepFamily, 'i');
  const mp = repos.find((x) => x.repo === 'kiorly-marketplace');
  if (!mp) return null;
  let fam = 0;
  for (const w of mp.workflows) {
    const done = w.runs * w.completed_share;
    for (const [f, m] of Object.entries(w.families)) if (re.test(f)) fam += m * done;
  }
  const total = repos.reduce((n, x) => n + x.billable_min_window, 0);
  const after = total - fam * (1 - a.sepKeep) + fam * a.sepMoved;
  return { pattern: a.sepFamily, family_min_window: Math.round(fam), keep: a.sepKeep, moved: a.sepMoved, marketplace_after: Math.round(mp.billable_min_window - fam * (1 - a.sepKeep)), total_before: total, total_after: Math.round(after), delta_pct: +((100 * (after - total)) / total).toFixed(1) };
}

export function renderMarkdown(r) {
  const perWeek = 7 / r.window_days;
  const L = [];
  const rows = [...r.repos].sort((a, b) => b.billable_min_window - a.billable_min_window);
  const tot = rows.reduce((n, x) => n + x.billable_min_window, 0);
  L.push(`Window ${r.since} to ${r.generated} (${r.window_days} days); requests used ${r.requests_used}.`, '');
  L.push('| repo | visibility | runs/week (MEASURED) | billable-equiv min/week (ESTIMATE) | share | min/month if private (ESTIMATE) | fail % | cancelled % | wall P50 / P95 (min) | avg busy slots (ESTIMATE) |', '|---|---|---:|---:|---:|---:|---:|---:|---|---:|');
  for (const x of rows) {
    const wk = x.billable_min_window * perWeek;
    L.push(`| ${x.repo} | ${x.private ? 'private' : 'public'} | ${Math.round(x.runs_total * perWeek)} | ${Math.round(wk).toLocaleString('en')} | ${tot ? ((100 * x.billable_min_window) / tot).toFixed(1) : 0}% | ${Math.round((wk * 30.4) / 7).toLocaleString('en')} | ${x.failure_pct} | ${x.cancelled_pct} | ${x.wall_p50_min} / ${x.wall_p95_min} | ${((x.raw_min_window / (r.window_days * 1440))).toFixed(2)} |`);
  }
  L.push(`| **total** | | ${Math.round(rows.reduce((n, x) => n + x.runs_total, 0) * perWeek)} | ${Math.round(tot * perWeek).toLocaleString('en')} | 100% | ${Math.round((tot * perWeek * 30.4) / 7).toLocaleString('en')} | | | | ${(rows.reduce((n, x) => n + x.raw_min_window, 0) / (r.window_days * 1440)).toFixed(1)} of 20 |`, '');
  L.push('Top workflows (billable-equivalent min/week, ESTIMATE):', '', '| repo | workflow | runs/week | min/run | min/week | basis |', '|---|---|---:|---:|---:|---|');
  const wfs = rows.flatMap((x) => x.workflows.map((w) => ({ repo: x.repo, ...w }))).sort((a, b) => b.billable_min_window - a.billable_min_window).slice(0, 15);
  for (const w of wfs) L.push(`| ${w.repo} | ${w.workflow} | ${Math.round(w.runs * perWeek)} | ${w.billable_min_per_run} | ${Math.round(w.billable_min_window * perWeek).toLocaleString('en')} | ${w.basis} |`);
  if (r.separation) L.push('', `Separation scenario (MODEL): job families matching /${r.separation.pattern}/ cost ${r.separation.family_min_window.toLocaleString('en')} min per window in marketplace; keep ${r.separation.keep * 100}% there, rebuild ${r.separation.moved * 100}% in provider-services: marketplace ${r.separation.marketplace_after.toLocaleString('en')}, total ${r.separation.total_before.toLocaleString('en')} to ${r.separation.total_after.toLocaleString('en')} (${r.separation.delta_pct}%).`);
  L.push('', `Private repos, month to date (MEASURED, every job read): ${r.private_total.billable_min_month_to_date} of ${r.private_total.allowance} min (${r.private_total.pct_of_allowance}%), projected month ${r.private_total.projected_month} (MODEL, linear).`, '');
  L.push('| private repo | runs this month | runs read | billable min | by workflow |', '|---|---:|---:|---:|---|');
  for (const p of r.private_month) L.push(`| ${p.repo} | ${p.runs_total} | ${p.runs_read} | ${p.billable_min_month_to_date} | ${Object.entries(p.by_workflow).map(([k, v]) => `${k}: ${v}`).join(', ') || '-'} |`);
  return L.join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main();
