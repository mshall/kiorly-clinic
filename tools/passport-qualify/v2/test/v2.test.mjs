import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { digest, record } from '../dataset.mjs';
import { preflight, Budget, AbortError, STOP_FREE_GB, MIN_FREE_GB } from '../lib/preflight.mjs';
import { runTier, compare } from '../scale-run.mjs';
import { AuthorityModel, Ledger } from '../lib/authority-model.mjs';
import { runSuite } from '../suite.mjs';
import { runEntryMatrix } from '../entry-points.mjs';
import { parseProgressLine, build } from '../../../../_docs/kiorly-passport-scale/v2/tools/build.mjs';

test('dataset is deterministic and records are pure functions of the index', () => {
  assert.equal(digest('t10k').digest, digest('t10k').digest);
  assert.deepEqual(record('t100k', 4242), record('t100k', 4242));
  assert.notEqual(digest('t10k').digest, digest('t100k', { limit: 10000 }).digest, 'tiers use different seeds');
  assert.equal(digest('t10k').records, 10000);
});
test('planned duplicate national ids equal the number actually found after load', async () => {
  const r = await runTier('t10k', { queries: 2000 });
  const l = r.stages.find((s) => s.stage === 'LOADED');
  assert.equal(l.status, 'PASS'); assert.equal(l.duplicate_national_ids_found, l.duplicate_national_ids_planned); assert.equal(l.duplicate_local_numbers, 0);
  assert.equal(r.stages.find((s) => s.stage === 'QUERIED').access_violations, 0);
  assert.equal(r.stages.find((s) => s.stage === 'SUSTAINED').status, 'UNVERIFIED');
});
test('preflight refuses on low disk, high concurrency, t10m load and oversized load', () => {
  assert.equal(preflight({ tier: 't10k', stage: 'generate', records: 10, freeGb: STOP_FREE_GB - 1 }).ok, false);
  assert.equal(preflight({ tier: 't10k', stage: 'generate', records: 10, freeGb: MIN_FREE_GB - 1 }).ok, false);
  assert.equal(preflight({ tier: 't10k', stage: 'generate', records: 10, freeGb: 50 }).ok, true);
  assert.equal(preflight({ tier: 't10k', stage: 'generate', records: 10, freeGb: 50, concurrency: 99 }).ok, false);
  assert.equal(preflight({ tier: 't10m', stage: 'load', records: 10_000_000, freeGb: 50, env: { allowLoad1m: true } }).ok, false);
  assert.equal(preflight({ tier: 't1m', stage: 'load', records: 1_000_000, freeGb: 50 }).ok, false);
  assert.equal(preflight({ tier: 't10k', stage: 'load', records: 10_000, freeGb: 50, limits: { spendUsd: 5 } }).ok, false);
  assert.equal(preflight({ tier: 't10k', stage: 'load', records: 10_000, freeGb: null }).ok, false, 'unknown disk space is refused');
});
test('runtime budget aborts automatically and the run is reported ABORTED, not passed', async () => {
  let t = 0; const clock = () => (t += 1000);
  const b = new Budget({ maxRuntimeSeconds: 1 }, clock);
  assert.throws(() => { for (let i = 0; i < 5000; i += 1) b.tick(); }, AbortError);
  const r = await runTier('t100k', { limits: { maxRuntimeSeconds: 1 }, clock });
  assert.equal(r.verdict, 'ABORTED'); assert.ok(r.stages.some((s) => s.stage === 'ABORT'));
});
test('low disk makes the whole run ABORTED before any generation', async () => {
  const r = await runTier('t10k', { freeGb: 3 });
  assert.equal(r.verdict, 'ABORTED'); assert.equal(r.stages[0].status, 'ABORTED');
});
test('t10m is sampled and modeled, never loaded and never a pass for the full tier', async () => {
  const r = await runTier('t10m', { queries: 10 });
  assert.equal(r.stages[0].stage, 'GENERATED_SAMPLE'); assert.ok(r.stages[0].records < 10_000_000);
  assert.equal(r.stages.find((s) => s.stage === 'LOADED').status, 'NOT_RUN');
  assert.equal(r.stages.find((s) => s.stage === 'MODELED').status, 'MODELED');
});
test('compare refuses different datasets or workloads', async () => {
  const a = await runTier('t10k', { queries: 1000, querySeed: 'a' }); const b = await runTier('t10k', { queries: 1000, querySeed: 'a' }); const c = await runTier('t10k', { queries: 1000, querySeed: 'z' }); const d = await runTier('t100k', { queries: 1000, querySeed: 'a' });
  assert.equal(compare(a, b).ok, true); assert.equal(compare(a, c).ok, false); assert.equal(compare(a, d).ok, false);
});
test('model negative controls: broken invariants are detected', () => {
  const l = new Ledger(1); l.reserve('a', 'A'); assert.equal(l.reserve('b', 'B').ok, false);
  assert.equal(l.reserve('a', 'A').ok, true, 'same key replays the same answer');
  l.pay('k', 10); l.pay('k', 10); assert.equal(l.paid, 10);
  assert.equal(l.refund('r', 99).applied, false);
  const m = new AuthorityModel(); m.grant({ id: 'g', subject: 's', grantee: 'd', resource: 'r' });
  assert.equal(m.can({ id: 'd', role: 'CASHIER', org: 'o' }, { id: 'r', org: 'o' }), false);
  const snap = { grants: [...m.grants.values()] };
  assert.equal(AuthorityModel.restore(snap, null, { requireLogUpTo: 5 }).serving, false);
});
test('suite A-G: engine and model layers pass and no suite is reported as verified', async () => {
  const s = await runSuite();
  assert.deepEqual(Object.keys(s), ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  for (const v of Object.values(s)) { assert.equal(v.executed_pass, v.total); assert.ok(!v.steps.some((x) => x.status === 'FAIL')); assert.notEqual(v.status, 'PASS'); }
});
test('entry matrix has 6 products x 6 cases, all engine cells pass, none is posted evidence', async () => {
  const m = await runEntryMatrix();
  assert.equal(m.length, 36); assert.ok(m.every((c) => c.engine === 'PASS')); assert.ok(m.every((c) => c.layers.POSTED.status === 'UNVERIFIED' && c.status === 'UNVERIFIED'));
});
test('progress parser: short and full atomic forms, demotion without evidence, owner flagging', () => {
  assert.deepEqual(parseProgressLine('`P05-V2-R003 | BUILT | apps/x.ts | note`'), { id: 'P05-V2-R003', status: 'BUILT', evidence: 'apps/x.ts', note: 'note' });
  const full = parseProgressLine('| P05-V2-R003 | P05-R001 | actor | pre | risk | exp | exist | delta | src | dep | T1 | persisted | actual | pr#12 | g2 | revert | MERGED |');
  assert.equal(full.status, 'MERGED'); assert.equal(full.evidence, 'pr#12');
  assert.equal(parseProgressLine('P05-V2-R003 | NONSENSE | x').status, null);
  const paren = parseProgressLine('| P19-V2-R007 | p | a | pre | r | e | x | d | s | dep | T | persisted | actual | pr#9 | g6 | revert | FIXTURE_TESTED (scheduler DEFERRED) |');
  assert.equal(paren.status, 'FIXTURE_TESTED'); assert.match(paren.note, /scheduler DEFERRED/);
  const dir = mkdtempSync(join(tmpdir(), 'v2b-')); writeFileSync(join(dir, 'PROGRESS_g2.md'), 'P02-V2-R001 | MERGED |\nP05-V2-R001 | BUILT | a.ts | ok\nP99-V2-R001 | BUILT | x\nP05-V2-R900 | BUILT | extra\n'); writeFileSync(join(dir, 'PROGRESS_g1.md'), 'P05-V2-R002 | FIXTURE_TESTED | t.ts | wrong owner\n');
  const { manifest } = build({ dir, write: false });
  const r = (id) => manifest.rows.find((x) => x.id === id);
  assert.equal(r('P02-V2-R001').status, 'BUILT'); assert.match(r('P02-V2-R001').note, /demoted/);
  assert.equal(r('P05-V2-R001').status, 'BUILT');
  assert.equal(r('P05-V2-R900').registered, false);
  assert.ok(manifest.aggregation_warnings.some((w) => /unknown section/.test(w)));
  assert.ok(manifest.aggregation_warnings.some((w) => /g1 reported P05-V2-R002 owned by g2/.test(w)));
});
