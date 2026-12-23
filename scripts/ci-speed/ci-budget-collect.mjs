#!/usr/bin/env node
// AH-V9 follow-up — build the samples file the budget checker consumes, from `gh run list`.
// For each budget row (repo/workflow/side): fetch the last runs, keep completed success/failure runs of that side
// (side main = event push, side pr = event pull_request), wallMinutes = updatedAt - startedAt (CI_SPEED_LOG definition).
// Usage: node scripts/ci-speed/ci-budget-collect.mjs --budgets _docs/ci-speed/ci-budgets-2026-12-23.json --out samples.json [--limit 20]
//        (needs `gh` authenticated; read-only).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const budgets = JSON.parse(fs.readFileSync(arg('--budgets', path.join(ROOT, '_docs/ci-speed/ci-budgets-2026-12-23.json')), 'utf8'));
const out = arg('--out', '/tmp/ci-budget-samples.json');
const limit = arg('--limit', '20');
const cache = new Map();
const gh = (repo, workflow) => {
  const k = repo + '|' + workflow;
  if (!cache.has(k)) cache.set(k, JSON.parse(execFileSync('gh', ['run', 'list', '--repo', 'mshall/' + repo, '--workflow', workflow, '--limit', String(limit), '--json', 'databaseId,event,conclusion,createdAt,startedAt,updatedAt,headSha'], { encoding: 'utf8', maxBuffer: 1 << 28 })));
  return cache.get(k);
};
const samples = [];
for (const b of budgets.budgets) {
  for (const r of gh(b.repo, b.workflow)) {
    const side = r.event === 'pull_request' ? 'pr' : r.event === 'push' ? 'main' : null;
    if (side !== b.side) continue;
    if (r.conclusion !== 'success' && r.conclusion !== 'failure') continue;
    const wallMinutes = (new Date(r.updatedAt) - new Date(r.startedAt)) / 60000;
    if (!Number.isFinite(wallMinutes)) continue;
    samples.push({ repo: b.repo, workflow: b.workflow, side: b.side, wallMinutes: +wallMinutes.toFixed(1), conclusion: r.conclusion, runId: r.databaseId, createdAt: r.createdAt });
  }
}
fs.writeFileSync(out, JSON.stringify(samples, null, 1));
console.log(`ci-budget-collect: ${samples.length} samples -> ${out}`);
