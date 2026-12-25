import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Period engine U3 ratchet (docs/tests only). Deterministic; no DB, no network, no clock.
// REPORT mode: GUARD_REQUIRED=false until U2 adds the guard. It prints unguarded sites; it does not fail.
const GUARD_REQUIRED = false;
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(HERE);
const BASELINE = JSON.parse(readFileSync(join(HERE, 'period-write-sites.baseline.json'), 'utf8')) as { sites: { file: string; line: number; op: string }[] };
const WRITE = /revenueEntry\.(create|createMany|update|updateMany|delete|deleteMany|upsert)\b/g;
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') && !/\.(spec|test)\.ts$/.test(p) ? [p] : []; });
const corpus = walk(ROOT).map((p) => ({ rel: 'apps/api/src/' + relative(ROOT, p).replaceAll('\\', '/'), text: readFileSync(p, 'utf8') }));
const found = corpus.flatMap((f) => [...f.text.matchAll(WRITE)].map((m) => ({ file: f.rel, op: m[1] })));
const known = new Set(BASELINE.sites.map((s) => `${s.file}|${s.op}`));
const fresh = found.filter((s) => !known.has(`${s.file}|${s.op}`));

test('period-write-sites ratchet: no new revenueEntry write outside the baseline', () => {
  assert.deepEqual(fresh.map((f) => `${f.file} ${f.op}`), [], 'a new revenueEntry write appeared: add it to the reviewed allowlist or go through the wrapper');
});
test('period-write-sites ratchet: baseline rows all still exist (may only shrink)', () => {
  const have = new Set(found.map((s) => `${s.file}|${s.op}`));
  const missing = BASELINE.sites.filter((s) => !have.has(`${s.file}|${s.op}`));
  assert.equal(missing.length, 0, `baseline rows no longer present: ${missing.map((m) => m.file).join(', ')}`);
});
test('period-write-sites: guard-call check (REPORT only, GUARD_REQUIRED=false)', () => {
  const unguarded = corpus.filter((f) => WRITE.test(f.text) && !/withRevenueAmendmentHistory|assertPostingAllowed/.test(f.text));
  WRITE.lastIndex = 0;
  console.log(`period-write-sites: ${unguarded.length} unguarded revenue write files (report only; GUARD_REQUIRED=${GUARD_REQUIRED})`);
  if (GUARD_REQUIRED) assert.equal(unguarded.length, 0);
});
