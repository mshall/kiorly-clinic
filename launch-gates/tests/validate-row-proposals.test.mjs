// G01 governance: row proposal validator. Red-then-green fixtures, synthetic ids (S99 sections), no ledger content.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validate } from '../tools/validate-row-proposals.mjs';

const TODAY = '2026-12-26';
const built = (id, o = {}) => ({ id, proposedLabel: 'BUILT', pr: 1, commit: 'abcdef1', testIds: [`t-${id}`], evidenceUri: 'apps/api/src/x.node.test.ts', ...o });
const run = (ps, o = {}) => validate(ps, { today: TODAY, ...o }).errs;

test('row proposal validator: a complete BUILT, a dated UNVERIFIED and a reasoned NOT_IMPLEMENTED are clean', () => {
  assert.deepEqual(run([built('S99-R001'), { id: 'S99-R002', proposedLabel: 'UNVERIFIED', nextAction: 'run the drill 2027-01-08' }, { id: 'S99-R003', proposedLabel: 'NOT_IMPLEMENTED', note: 'policy only' }]), []);
});
test('row proposal validator: BUILT needs a pr, a commit sha, a test id and evidence', () => {
  assert.ok(run([built('S99-R001', { pr: null })]).some((e) => /needs a pr/.test(e)));
  assert.ok(run([built('S99-R001', { commit: 'main' })]).some((e) => /merged commit sha/.test(e)));
  assert.ok(run([built('S99-R001', { testIds: [] })]).some((e) => /test id/.test(e)));
  assert.ok(run([built('S99-R001', { evidenceUri: '' })]).some((e) => /evidenceUri/.test(e)));
});
test('row proposal validator: backlog, queue, prompt and generated locations never count as evidence', () => {
  for (const u of ['passport-queue/x.md', '_docs/backlog/item.md', 'prompts/p1.txt', 'docs/generated/report.md', 'queued-job.json']) assert.ok(run([built('S99-R001', { evidenceUri: u })]).some((e) => /never discharge/.test(e)), u);
});
test('row proposal validator: UNVERIFIED needs a future dated next action; NOT_IMPLEMENTED needs a reason', () => {
  assert.ok(run([{ id: 'S99-R001', proposedLabel: 'UNVERIFIED', nextAction: 'later' }]).some((e) => /with a date/.test(e)));
  assert.ok(run([{ id: 'S99-R001', proposedLabel: 'UNVERIFIED', nextAction: 'check 2026-12-01' }]).some((e) => /past/.test(e)));
  assert.ok(run([{ id: 'S99-R001', proposedLabel: 'NOT_IMPLEMENTED' }]).some((e) => /reason/.test(e)));
});
test('row proposal validator: one piece of evidence cannot close rows in several sections or more than ten rows without a justification', () => {
  const shared = [built('S98-R001', { testIds: ['same'] }), built('S99-R001', { testIds: ['same'] })];
  assert.ok(run(shared).some((e) => /backs 2 rows in 2 section/.test(e)));
  assert.deepEqual(run(shared.map((p) => ({ ...p, sharedEvidenceJustification: 'one guard enforces both rules' }))), []);
  const many = Array.from({ length: 11 }, (_, i) => built(`S99-R0${String(i + 10)}`, { testIds: ['same'] }));
  assert.ok(run(many).some((e) => /backs 11 rows/.test(e)));
  assert.deepEqual(run(Array.from({ length: 3 }, (_, i) => built(`S99-R00${i + 1}`, { testIds: ['same'] }))), []);
});
test('row proposal validator: one screenshot or recording cannot back several rows; a shared pull request page with distinct tests can', () => {
  const shot = (id) => built(id, { testIds: [`t-${id}`], evidenceUri: 'evidence/run-1.png' });
  assert.ok(run([shot('S99-R001'), shot('S99-R002')]).some((e) => /uri/.test(e)));
  assert.deepEqual(run([built('S99-R001', { evidenceUri: 'https://example.invalid/pull/1' }), built('S98-R001', { evidenceUri: 'https://example.invalid/pull/1' })]), []);
});
test('row proposal validator: the next action date may sit in a separate nextActionDate field', () => {
  assert.deepEqual(run([{ id: 'S99-R001', proposedLabel: 'UNVERIFIED', nextAction: 'run the drill', nextActionDate: '2027-01-08' }]), []);
  assert.ok(run([{ id: 'S99-R001', proposedLabel: 'UNVERIFIED', nextActionDate: '2027-01-08' }]).some((e) => /with a date/.test(e)));
});
test('row proposal validator: proposals never carry ledger fields, duplicate ids or unknown labels', () => {
  assert.ok(run([built('S99-R001', { critical: false })]).some((e) => /never edit the ledger/.test(e)));
  assert.ok(run([built('S99-R001'), built('S99-R001', { testIds: ['other'] })]).some((e) => /duplicate/.test(e)));
  assert.ok(run([{ id: 'S99-R001', proposedLabel: 'DONE' }]).some((e) => /bad proposedLabel/.test(e)));
  assert.ok(run([{ id: 'row-1', proposedLabel: 'BUILT' }]).some((e) => /bad row id/.test(e)));
});
test('row proposal validator: with a ledger, unknown and non-critical rows are rejected', () => {
  const ledgerRows = new Map([['S99-R001', { critical: true }], ['S99-R002', { critical: false }]]);
  assert.deepEqual(run([built('S99-R001')], { ledgerRows }), []);
  assert.ok(run([built('S99-R002')], { ledgerRows }).some((e) => /not a critical/.test(e)));
  assert.ok(run([built('S99-R003')], { ledgerRows }).some((e) => /not in the ledger/.test(e)));
});
test('row proposal validator: CLI prints counts and row ids only and exits 1 on errors, 0 when clean, 2 on usage', () => {
  const d = mkdtempSync(join(tmpdir(), 'rp-'));
  const good = join(d, 'good.json'); const bad = join(d, 'bad.json');
  writeFileSync(good, JSON.stringify([built('S99-R001')])); writeFileSync(bad, JSON.stringify([built('S99-R001', { pr: null })]));
  const cli = (...a) => { try { return { code: 0, out: execFileSync('node', ['launch-gates/tools/validate-row-proposals.mjs', ...a], { encoding: 'utf8' }) }; } catch (e) { return { code: e.status, out: String(e.stdout) }; } };
  assert.equal(cli(good, '--today', TODAY).code, 0);
  const r = cli(bad, '--today', TODAY);
  assert.equal(r.code, 1); assert.match(r.out, /S99-R001/); assert.match(r.out, /errors=1/);
  assert.equal(cli().code, 2);
});
