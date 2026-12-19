// HOSTED-layer adapter: reads evidence/hosted-v3.json (unauthenticated probes of AWS TEST, written by hosted-run.mjs).
// A test is PASS only if every row tagged to it passed. BLOCKED rows (association files) keep the test BLOCKED. Flag-on authenticated journeys are never claimed here.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
export const id = 'hosted-test'; export const layer = 'HOSTED';
export const covers = ['T01', 'T03', 'T04', 'T06', 'T08', 'T12'];
export async function run(testId) {
  const f = resolve(here, '../evidence/hosted-v3.json');
  if (!existsSync(f)) return { status: 'UNVERIFIED', note: 'no evidence/hosted-v3.json (run hosted-run.mjs)' };
  const ev = JSON.parse(readFileSync(f, 'utf8')); const rows = ev.rows.filter((r) => r.tests.includes(testId));
  const st = rows.some((r) => r.status === 'FAIL') ? 'FAIL' : rows.some((r) => r.status === 'BLOCKED') ? 'BLOCKED' : 'PASS';
  return { status: st, note: `unauthenticated TEST probes ${ev.at.slice(0, 16)}Z: ${rows.map((r) => `${r.id} ${r.status}`).join(', ')}; authenticated and flag-on journeys NOT run` };
}
