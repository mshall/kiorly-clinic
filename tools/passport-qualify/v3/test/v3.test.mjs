import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAll, DEFECTS, renderDocs } from '../run-all.mjs';
import { runModel, dashboard, DASH_K } from '../rehearsal.mjs';
import { FIXTURE, FIXTURE_DIGEST, digest } from '../fixture.mjs';
import { parseConfig, makeConfig, evaluate, bucket } from '../lib/config.mjs';
import { parseProgressLine, build } from '../../../../_docs/kiorly-passport-scale/v3/tools/build.mjs';
import { SECTIONS } from '../../../../_docs/kiorly-passport-scale/v3/tools/sections.mjs';

test('clean model: every assertion passes and every test has all six channels somewhere', async () => {
  const ev = await runAll();
  assert.equal(ev.totals.failed_assertions, 0);
  assert.equal(ev.totals.tests, 12);
  for (const ch of ['screen', 'api', 'state', 'events', 'perm', 'nowrite']) assert.ok(ev.totals.channels[ch] > 0, ch);
});
test('no test is ever PASS overall: native and device layers are never executed here, hosted adapters are unauthenticated probes only', async () => {
  const ev = await runAll();
  for (const t of ev.tests) { assert.equal(t.layers.MODEL, 'PASS'); assert.notEqual(t.status, 'PASS'); assert.notEqual(t.status, 'FAIL'); for (const l of ['NATIVE_BUILD', 'DEVICE']) assert.equal(t.layers[l], 'UNVERIFIED'); assert.notEqual(t.layers.HOSTED, 'FAIL'); }
});
test('defect injection: each injected defect is caught by the tests that must catch it', async () => {
  const ev = await runAll();
  assert.equal(ev.mutation.length, Object.keys(DEFECTS).length);
  for (const m of ev.mutation) assert.ok(m.detected, `${m.defect} not detected by ${m.expected}; failed in ${m.detectedBy}`);
});
test('release gates: a gate-tagged defect turns its gate to FAIL', () => {
  const failing = runModel({ defects: ['double-book'] }).flatMap((r) => r.steps.flatMap((s) => s.failed.map((f) => f.gate)));
  assert.ok(failing.includes('G3'));
  const id = runModel({ defects: ['dup-identity'] }).flatMap((r) => r.steps.flatMap((s) => s.failed.map((f) => f.gate)));
  assert.ok(id.includes('G2'));
});
test('evidence is deterministic (no clock, no random)', async () => {
  assert.equal(JSON.stringify(await runAll()), JSON.stringify(await runAll()));
});
test('fixture is immutable and its digest is stable', () => {
  assert.throws(() => { 'use strict'; FIXTURE.people.existing.name = 'x'; }, TypeError);
  assert.equal(FIXTURE_DIGEST, digest(FIXTURE));
});
test('config: corrupt, tampered, expired, out-of-order, duplicate are all rejected with a reason', () => {
  const body = { env: 'TEST', country: 'EG', scopes: [] }; const good = makeConfig(body, { version: 5, issuedAt: 'x', expiresAt: '2030-01-01T00:00:00Z' }); const now = Date.parse('2026-12-18T00:00:00Z');
  const prev = parseConfig(good, null, now).config;
  assert.equal(parseConfig('{bad', prev, now).reason, 'corrupt-json');
  assert.equal(parseConfig({ ...good, version: 6, body: { ...body, killSwitch: true } }, prev, now).reason, 'bad-signature');
  assert.equal(parseConfig(makeConfig(body, { version: 7, issuedAt: 'x', expiresAt: '2020-01-01T00:00:00Z' }), prev, now).reason, 'expired');
  assert.equal(parseConfig(makeConfig(body, { version: 4, issuedAt: 'x', expiresAt: '2030-01-01T00:00:00Z' }), prev, now).reason, 'out-of-order');
  assert.equal(parseConfig(good, prev, now).reason, 'duplicate-version');
});
test('evaluate: no config means safe default (no commerce, no exposure)', () => {
  const r = evaluate({ config: null, nowMs: 0, subject: { country: 'EG', account: 'A' }, request: { vertical: 'doctor' }, build: { number: 300 }, salt: 's' });
  assert.equal(r.commerce, false); assert.equal(r.exposure, 'none'); assert.equal(r.core, true);
});
test('rollout bucket is stable and spread over 0..99', () => { const bs = new Set(Array.from({ length: 400 }, (_, i) => bucket('s', `A${i}`))); assert.equal(bucket('s', 'A1'), bucket('s', 'A1')); assert.ok(bs.size > 60 && [...bs].every((b) => b >= 0 && b < 100)); });
test('dashboard suppresses small cells and excludes staff and duplicates', () => {
  const ev = [...Array(DASH_K - 1).fill({ name: 'waitlist.confirmed' }), ...Array(DASH_K).fill({ name: 'store.click' }), { name: 'store.click', audience: 'staff' }, { name: 'store.click', duplicate: true }];
  const d = dashboard(ev); assert.equal(d.waitlist, 'suppressed'); assert.equal(d.storeClicks, DASH_K); assert.equal(d.installs, 0);
});
test('progress parser: short and full forms, demotion without evidence', () => {
  assert.deepEqual(parseProgressLine('`P05-V3-R001 | BUILT | apps/x | note`'), { id: 'P05-V3-R001', status: 'BUILT', evidence: 'apps/x', note: 'note' });
  const full = parseProgressLine('P12-V3-R002 | a | b | c | d | e | f | tests | out | ev/path | g6 | revert | FIXTURE_TESTED (extra)');
  assert.equal(full.status, 'FIXTURE_TESTED'); assert.equal(full.evidence, 'ev/path');
  assert.equal(parseProgressLine('not a row'), null);
});
test('manifest build: skeleton rows, owners cover 13 sections, final status UNRELEASED, ladder never reaches public release', () => {
  assert.equal(SECTIONS.length, 13);
  const { manifest } = build({ write: false });
  assert.equal(manifest.final_status, 'UNRELEASED'); assert.equal(manifest.ladder.publicly_released, 'NOT_REACHED');
  assert.ok(manifest.total_rows >= 60);
  const owners = new Set(SECTIONS.map((s) => s.owner)); for (const g of ['g1', 'g2', 'g3', 'g4', 'g5', 'g6']) assert.ok(owners.has(g), g);
});
test('manifest aggregation: merged row needs evidence, non-owner reports flagged, deploy rows validated', () => {
  const d = mkdtempSync(join(tmpdir(), 'v3-'));
  const here = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../_docs/kiorly-passport-scale/v3');
  copyFileSync(join(here, 'release-state.json'), join(d, 'release-state.json'));
  writeFileSync(join(d, 'deploy-table.json'), JSON.stringify({ rows: [{ group: 'g3', repo: 'r', pr: '#1', label: 'DEPLOYED_TEST', merge_sha: 'abc' }] }));
  writeFileSync(join(d, 'PROGRESS_v3_g1.md'), 'P03-V3-R001 | MERGED | | no evidence\nP05-V3-R001 | BUILT | x | not mine\n');
  const { manifest } = build({ dir: d, write: false });
  assert.ok(manifest.aggregation_warnings.some((w) => /demoted to BUILT/.test(w)));
  assert.ok(manifest.aggregation_warnings.some((w) => /g1 reported P05-V3-R001 owned by g2/.test(w)));
  assert.ok(manifest.aggregation_warnings.some((w) => /DEPLOYED_TEST without workflow_run/.test(w)));
  assert.equal(manifest.rows.find((r) => r.id === 'P03-V3-R001').status, 'BUILT');
});
test('docs render without throwing and carry the UNVERIFIED caveat', async () => {
  const { r, g } = renderDocs(await runAll()); assert.match(r, /UNVERIFIED/); assert.match(g, /MODEL_PASS/);
});
