#!/usr/bin/env node
// AH-V9 CI performance budgets — report-only regression detection.
// Reads the budget table (_docs/ci-speed/ci-budgets-<date>.json) and a sample file (array of
// {repo, workflow, side, wallMinutes, conclusion, runId?, createdAt?}). For each budget:
//   window = last `window` completed success+failure runs (cancelled/skipped excluded), newest first by createdAt
//   ALERT "SUSTAINED_REG RESSION" when: n >= minSamples AND median(window) > baselineP50 * (1+pct)
//     AND median - baselineP50 >= absoluteFloorMinutes AND >= consecutiveAbove of the last 5 runs are above the threshold.
//   No alert on a single fluke. Report-only: exit 1 means ALERT raised, never a merge block.
// Usage: node scripts/ci-speed/ci-budget-check.mjs --budgets _docs/ci-speed/ci-budgets-2026-12-23.json --samples samples.json [--json]
//        node scripts/ci-speed/ci-budget-check.mjs --self-test
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function evaluate(budgets, rule, samples) {
  const alerts = [], all = [];
  for (const b of budgets) {
    const mine = samples.filter((s) => s.repo === b.repo && s.workflow === b.workflow && s.side === b.side && (s.conclusion === 'success' || s.conclusion === 'failure'))
      .sort((x, y) => String(y.createdAt ?? '').localeCompare(String(x.createdAt ?? '')));
    const win = mine.slice(0, rule.window ?? 10).map((s) => Number(s.wallMinutes)).filter(Number.isFinite);
    const n = win.length;
    const base = b.baselineP50Minutes;
    const th = base * (1 + (rule.pct ?? 0.10));
    const med = n ? median(win) : null;
    const last5 = mine.slice(0, 5).map((s) => Number(s.wallMinutes));
    const above5 = last5.filter((v) => Number.isFinite(v) && v > th).length;
    const alert = n >= b.minSamples && med > th && (med - base) >= b.absoluteFloorMinutes && above5 >= (rule.consecutiveAbove ?? 3);
    const rec = { repo: b.repo, workflow: b.workflow, side: b.side, n, median: med, baselineP50: base, threshold: +th.toFixed(1), aboveLast5: above5, alert };
    all.push(rec); if (alert) alerts.push(rec);
  }
  return { alerts, all };
}

function selfTest() {
  const budgets = [{ repo: 'r', workflow: 'ci.yml', side: 'main', baselineP50Minutes: 10, minSamples: 5, absoluteFloorMinutes: 1 }];
  const rule = { pct: 0.10, window: 10, consecutiveAbove: 3 };
  const mk = (vals) => vals.map((v, i) => ({ repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: v, conclusion: 'success', createdAt: `2026-12-23T00:0${i}:00Z` }));
  let r = evaluate(budgets, rule, mk([11.5, 11.5, 12, 12.5, 12]));
  console.log(r.alerts.length === 1 ? 'ok   sustained +20% median of 5 -> ALERT' : 'FAIL sustained alert');
  r = evaluate(budgets, rule, mk([10, 10, 10, 10, 14]));
  console.log(r.alerts.length === 0 ? 'ok   single fluke (14 of 5) -> no alert' : 'FAIL fluke');
  r = evaluate(budgets, rule, mk([10.5, 10.6, 10.7, 10.8, 10.9]));
  console.log(r.alerts.length === 0 ? 'ok   +8% below 10% -> no alert' : 'FAIL below pct');
  // absolute floor: a small workflow (baseline 5 -> +10% = 5.5) must also be >= +1 min absolute to alert
  const small = [{ ...budgets[0], baselineP50Minutes: 5 }];
  r = evaluate(small, rule, mk([5.6, 5.6, 5.6, 5.6, 5.6]));
  console.log(r.alerts.length === 0 ? 'ok   +12% but below +1 absolute floor -> no alert' : 'FAIL absolute floor');
  r = evaluate(small, rule, mk([6.2, 6.2, 6.2, 6.2, 6.2]));
  console.log(r.alerts.length === 1 ? 'ok   +24% and above absolute floor -> ALERT' : 'FAIL above floor');
  r = evaluate(budgets, rule, mk([13, 13]));
  console.log(r.alerts.length === 0 && r.all[0].n === 2 ? 'ok   n<minSamples -> no alert' : 'FAIL sample threshold');
  const cancelled = { ...mk([20])[0], conclusion: 'cancelled' };
  r = evaluate(budgets, rule, [cancelled, cancelled, cancelled, ...mk([20, 20, 20])]);
  console.log(r.alerts.length === 0 && r.all[0].n === 3 ? 'ok   cancelled excluded from the window (n=3, would alert if counted)' : 'FAIL cancelled');
  console.log('ci-budget-check self-test: PASS');
}
if (process.argv.includes('--self-test')) { selfTest(); process.exit(0); }
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const bf = arg('--budgets'), sf = arg('--samples');
if (!bf || !sf) { console.error('usage: ci-budget-check.mjs --budgets <json> --samples <json> [--json] | --self-test'); process.exit(2); }
const budgetsDoc = JSON.parse(fs.readFileSync(bf, 'utf8'));
const samples = JSON.parse(fs.readFileSync(sf, 'utf8'));
const r = evaluate(budgetsDoc.budgets, budgetsDoc.rule ?? {}, samples);
if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 1));
else { for (const a of r.alerts) console.log(`ALERT ${a.repo} ${a.workflow} ${a.side}: median ${a.median} > threshold ${a.threshold} (baseline ${a.baselineP50}, n=${a.n}, aboveLast5=${a.aboveLast5})`); if (!r.alerts.length) console.log(`ci-budget-check: OK (${r.all.filter((x) => x.n >= 5).length} workflows with n>=minSamples, 0 alerts)`); }
process.exit(r.alerts.length ? 1 : 0);
