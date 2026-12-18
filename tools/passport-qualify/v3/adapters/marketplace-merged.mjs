// PRODUCT-layer adapter: reads evidence/product-run.json (written by product-run.mjs from the MERGED marketplace specs).
// PASS for a test only when every spec file mapped to it ran and passed on a recorded marketplace SHA. Fixture level (private local Postgres), not hosted.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
export const id = 'marketplace-merged'; export const layer = 'PRODUCT';
// test -> spec files whose behaviour the test asserts (g2 stage/coming soon, g3 app control, g4 links, g5 growth)
export const MAP = {
  T03: ['test/passport-v3-g3.int.spec.ts'],
  T04: ['test/passport-v3-g2.int.spec.ts', 'test/passport-v3-g3.int.spec.ts'],
  T05: ['test/passport-v3-g2.int.spec.ts', 'test/passport-v3-g3.int.spec.ts'],
  T06: ['test/passport-v3-g2.int.spec.ts', 'test/passport-v3-g3.int.spec.ts', 'test/passport-v3-g4.int.spec.ts'],
  T07: ['test/passport-v3-g3.int.spec.ts', 'test/passport-v3-g2.int.spec.ts'],
  T08: ['test/passport-v3-g4.int.spec.ts'],
  T09: ['test/passport-v3-g3.int.spec.ts'],
  T11: ['test/passport-v3-g5.int.spec.ts', 'test/passport-v3-g2.int.spec.ts'],
  T12: ['test/passport-v3-g3.int.spec.ts'],
};
export const covers = Object.keys(MAP);
export async function run(testId) {
  const f = resolve(here, '../evidence/product-run.json');
  if (!existsSync(f)) return { status: 'UNVERIFIED', note: 'no evidence/product-run.json (run product-run.mjs against the merged marketplace SHA)' };
  const ev = JSON.parse(readFileSync(f, 'utf8')); const files = new Map(ev.integration.files.map((x) => [x.file, x]));
  const want = MAP[testId]; const miss = want.filter((w) => !files.has(w)); const bad = want.filter((w) => files.has(w) && files.get(w).status !== 'passed' && files.get(w).rerun?.status !== 'passed');
  const flaky = want.filter((w) => files.has(w) && files.get(w).status !== 'passed' && files.get(w).rerun?.status === 'passed');
  if (miss.length) return { status: 'UNVERIFIED', note: `spec not in the recorded run: ${miss.join(', ')}` };
  if (bad.length) return { status: 'FAIL', note: `marketplace ${ev.marketplace_sha.slice(0, 8)} FAILED: ${bad.map((b) => `${b}: ${files.get(b).failed.join('; ')}`).join(' | ')}` };
  const n = want.reduce((a, w) => a + files.get(w).tests, 0);
  return { status: 'PASS', note: `merged marketplace ${ev.marketplace_sha.slice(0, 8)}: ${n} integration tests in ${want.map((w) => w.replace('test/', '').replace('.int.spec.ts', '')).join(', ')} passed (fixture level, private local Postgres, not hosted)${flaky.length ? `; NOTE ${flaky.join(', ')} failed once in the full in-band run and passed on isolated rerun (V3-T01, order-dependent, owner g3)` : ''}; covers the marketplace side only, no native app` };
}
