#!/usr/bin/env node
// V22.5 workstream D status skeleton. Reads the existing 20-step list and reports every journey NOT_RUN.
// It does not start the API, does not contact TEST, and does not use real data. The executable journey stays in run.mjs.
//
//   node scripts/business-only/journey/v225-status.mjs
// Exit 0 when the list has exactly S01..S20 and every status is NOT_RUN. Exit 1 otherwise.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const EXPECTED = Array.from({ length: 20 }, (_, i) => `S${String(i + 1).padStart(2, '0')}`);

export function statusFromSteps(doc) {
  const steps = Array.isArray(doc?.steps) ? doc.steps : [];
  const ids = steps.map((s) => s.id);
  const errors = [];
  if (ids.join(',') !== EXPECTED.join(',')) errors.push(`journey list must be S01..S20, got ${ids.join(',') || '(empty)'}`);
  const rows = steps.map((s) => ({
    id: s.id,
    title: s.title,
    kind: s.kind,
    status: 'NOT_RUN',
  }));
  if (rows.some((r) => r.status !== 'NOT_RUN')) errors.push('every journey status must be NOT_RUN');
  return { ok: errors.length === 0 && rows.length === 20, errors, rows };
}

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  if (argv.length) { io.err('usage: v225-status.mjs\n'); return 2; }
  const doc = JSON.parse(readFileSync(join(HERE, 'steps.json'), 'utf8'));
  const report = statusFromSteps(doc);
  for (const row of report.rows) io.out(`${row.id} ${row.status} ${row.kind} ${row.title}\n`);
  io.out(`journeys ${report.rows.length} status NOT_RUN\n`);
  if (!report.ok) { for (const e of report.errors) io.err(`${e}\n`); return 1; }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
