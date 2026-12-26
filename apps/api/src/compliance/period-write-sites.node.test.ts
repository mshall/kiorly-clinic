import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

// Period engine U3 ratchet, flipped by U2 once the single guard choke point exists: GUARD_REQUIRED=true.
// Every revenueEntry write file must call the wrapper / assertPostingAllowed, except the reviewed staging-only demo purge
// (design 5.3 step 2 allowlist: migrations, tenant purge, demo reset with an environment guard — assertSalesDemoResetAllowed).
const GUARD_REQUIRED = true;
const REVIEWED_GUARD_ALLOWLIST = new Set(["apps/api/src/staging/sales-demo-reset.ts"]);
function findRoot(): string {
  let d = process.cwd();
  for (let i = 0; i < 8; i++) {
    for (const c of [join(d, 'apps', 'api', 'src'), join(d, 'src')]) {
      if (existsSync(join(c, 'compliance', 'period-write-sites.baseline.json'))) return c;
    }
    d = dirname(d);
  }
  throw new Error('period-write-sites: cannot locate apps/api/src from ' + process.cwd());
}
const ROOT = findRoot();
const BASELINE = JSON.parse(readFileSync(join(ROOT, 'compliance', 'period-write-sites.baseline.json'), 'utf8')) as { sites: { file: string; line: number; op: string }[] };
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
test('period-write-sites: guard-call check (GUARD_REQUIRED=true)', () => {
  const unguarded = corpus.filter((f) => WRITE.test(f.text) && !REVIEWED_GUARD_ALLOWLIST.has(f.rel) && !/withRevenueAmendmentHistory|assertPostingAllowed/.test(f.text));
  WRITE.lastIndex = 0;
  console.log(`period-write-sites: ${unguarded.length} unguarded revenue write files (report only; GUARD_REQUIRED=${GUARD_REQUIRED})`);
  if (GUARD_REQUIRED) assert.equal(unguarded.length, 0);
});
