// Unit tests for the AH-F1 G-L node helpers (pure functions, no network). Run: node --test scripts/failure-isolation/helpers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { percentile, summarize, judgeB, rowsFor, CAPS } from './h-load.mjs';
import { checkMigrations } from './k-migration-check.mjs';
import { buildVerdict } from './verdict.mjs';
import { runScenario, productGapChecks } from './i-region-sim.mjs';

test('percentile and summarize', () => {
  assert.equal(percentile([], 95), null);
  assert.equal(percentile([1, 2, 3, 4, 100], 95), 100);
  const s = summarize([{ status: 200, ms: 10 }, { status: 429, ms: 1, retryAfter: false }, { status: 429, ms: 1, retryAfter: true }, { status: 503, ms: 1 }, { status: 0, ms: 5 }]);
  assert.deepEqual([s.n, s.ok2xx, s.r429, s.r429NoRetryAfter, s.r5xx, s.errors], [5, 1, 2, 1, 1, 1]);
});
test('H stop rule: B 5xx, B errors or p95 > 2x baseline stop; within 1.5x does not', () => {
  const base = { p95: 100, n: 60, r5xx: 0, errors: 0 };
  assert.equal(judgeB(base, { p95: 140, n: 60, r5xx: 0, errors: 0 }).stop, false);
  assert.equal(judgeB(base, { p95: 250, n: 60, r5xx: 0, errors: 0 }).stop, true);
  assert.equal(judgeB(base, { p95: 100, n: 60, r5xx: 1, errors: 0 }).stop, true);
  assert.equal(judgeB(base, { p95: 100, n: 60, r5xx: 0, errors: 1 }).stop, true);
  assert.equal(judgeB(base, { p95: 900, n: 5, r5xx: 0, errors: 0 }).stop, false, 'too few samples to judge p95');
});
test('H rows: 1.5x < ratio <= 2x is a FAIL row without stopping; 429 without Retry-After fails', () => {
  const a = { r429: 4, r429NoRetryAfter: 1, r5xx: 0, errors: 0, n: 100, dropped: 0 };
  const b = { p95: 170, n: 60, r5xx: 0, errors: 0 };
  const { rows, judgement } = rowsFor('H-A10rps', a, b, { p95: 100 });
  assert.equal(judgement.stop, false);
  assert.ok(rows.some((r) => r.includes('B:p95-ratio-vs-baseline') && r.endsWith('FAIL')));
  assert.ok(rows.some((r) => r.includes('A:429-with-Retry-After') && r.endsWith('FAIL')));
});
test('H hard caps are fixed', () => { assert.equal(CAPS.maxRpsA, 20); assert.ok(CAPS.maxRpsB <= 2); assert.ok(CAPS.maxPhaseSeconds <= 300); });

test('K migration check: additive only', () => {
  assert.equal(checkMigrations([{ status: 'A', path: 'm/1/migration.sql', content: 'CREATE TABLE t(id int); ALTER TABLE t ADD COLUMN x text;' }]).additive, true);
  assert.equal(checkMigrations([{ status: 'A', path: 'm/1/migration.sql', content: 'ALTER TABLE t ADD COLUMN x int NOT NULL DEFAULT 0;' }]).additive, true);
  for (const sql of ['DROP TABLE t;', 'ALTER TABLE t DROP COLUMN x;', 'ALTER TABLE t RENAME COLUMN a TO b;', 'TRUNCATE t;', 'DELETE FROM t;', 'ALTER TABLE t ALTER COLUMN a TYPE bigint;', 'ALTER TABLE t ALTER COLUMN a SET NOT NULL;', 'ALTER TABLE t ADD COLUMN x int NOT NULL;']) {
    assert.equal(checkMigrations([{ status: 'A', path: 'm/1/migration.sql', content: sql }]).additive, false, sql);
  }
  assert.equal(checkMigrations([{ status: 'M', path: 'm/0/migration.sql' }]).additive, false, 'editing an existing migration');
  assert.equal(checkMigrations([{ status: 'D', path: 'm/0/migration.sql' }]).additive, false);
});

test('verdict: PASS, FAIL on a failing row, FAIL_RECOVERY wins, labels', () => {
  const tsv = (ok) => `t\tp\tn\t200\t0.1\t^2\t${ok}\n`;
  assert.equal(buildVerdict(tsv('OK'), 'G').verdict, 'PASS');
  assert.equal(buildVerdict(tsv('RECORD'), 'G').verdict, 'PASS');
  assert.equal(buildVerdict(tsv('FAIL'), 'G').verdict, 'FAIL');
  assert.equal(buildVerdict(tsv('OK'), 'G', 4).verdict, 'FAIL_RECOVERY');
  assert.equal(buildVerdict(tsv('OK'), 'G').evidence_label, 'DEPLOYED_TEST');
  assert.equal(buildVerdict(tsv('OK'), 'I').evidence_label, 'LOCAL_RUN');
  assert.equal(buildVerdict(tsv('OK'), 'J-build').evidence_label, 'LOCAL_RUN');
});

test('I region simulation: target router passes, naive failover is caught, product gap is reported as a gap', () => {
  assert.equal(runScenario().filter((r) => r.ok === 'FAIL').length, 0);
  const naive = runScenario({ naive: true }).filter((r) => r.ok === 'FAIL').map((r) => r.name);
  assert.ok(naive.includes('outage:never silently served from the other region'));
  assert.ok(naive.includes('outage:no cross-region write of R1-pinned data (residency)'));
  const gap = productGapChecks(new URL('..', import.meta.url).pathname);
  assert.equal(gap.length, 1);
});
