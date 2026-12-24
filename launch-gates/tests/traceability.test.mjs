// G01 traceability checker: red-then-green. All data is synthetic (a temp "private" directory built per test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { run, sectionIds, parseReceipts, loadSpec, GAP } from '../tools/check-traceability.mjs';
import { observeProbe } from '../tools/collect-facts.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, '..', 'tools', 'check-traceability.mjs');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const SRC = 'synthetic original prompt text';

function fixture(mutate = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), 'g01-'));
  const spec = {
    schemaVersion: 1, privateDirEnv: 'KIORLY_TEST_PRIVATE_DIR', privateDirDefault: './none', ledgerFile: 'ledger.json',
    sections: { first: 0, last: 32, prefix: 'S', width: 2 }, contributorReceipts: ['q/v20/R.md'],
    sources: [{ id: 'V20', file: 'q/v20/prompt.txt', bytes: Buffer.byteLength(SRC), sha256: sha(SRC), owner: 'coordinator' }],
  };
  const f = { prompt: SRC, receipts: '| Agent | Status | Time | Ref |\n|---|---|---|---|\n| merge agent | DIRECTLY_DELIVERED, ACK pending | t | r |\n| other agent | ACKNOWLEDGED | t | r |\n- merge agent: ACKNOWLEDGED later\n',
    ledger: { sections: sectionIds(spec.sections).map((id) => ({ id, reconciled: true, evidence: ['link'], criticalOpen: 0 })), ownershipConflicts: [{ id: 'c1', resolved: true }] } };
  mutate(f, spec);
  mkdirSync(join(dir, 'q/v20'), { recursive: true });
  if (f.prompt !== null) writeFileSync(join(dir, 'q/v20/prompt.txt'), f.prompt);
  if (f.receipts !== null) writeFileSync(join(dir, 'q/v20/R.md'), f.receipts);
  if (f.ledger !== null) writeFileSync(join(dir, 'ledger.json'), typeof f.ledger === 'string' ? f.ledger : JSON.stringify(f.ledger));
  return { dir, spec, done: () => rmSync(dir, { recursive: true, force: true }) };
}
const codes = (r) => r.gaps.map((g) => g.code);

test('green: a complete fixture has zero gaps and full counts', () => {
  const x = fixture(); const r = run({ spec: x.spec, privateDir: x.dir }); x.done();
  assert.equal(r.ok, true); assert.equal(r.gapCount, 0);
  assert.deepEqual(r.counts.ledger, { expectedSections: 33, reconciledSections: 33, unresolvedCritical: 0 });
  assert.deepEqual(r.counts.contributors, { contributors: 2, acknowledged: 2 });
});
test('red: missing original is SOURCE_MISSING and never certifies', () => {
  const x = fixture((f) => { f.prompt = null; }); const r = run({ spec: x.spec, privateDir: x.dir }); x.done();
  assert.equal(r.ok, false); assert.ok(codes(r).includes(GAP.SOURCE_MISSING));
});
test('red: same byte count but different content is a digest mismatch (byte count alone is not proof)', () => {
  const x = fixture((f) => { f.prompt = SRC.replace('a', 'b'); }); const r = run({ spec: x.spec, privateDir: x.dir }); x.done();
  assert.equal(Buffer.byteLength(SRC), Buffer.byteLength(SRC.replace('a', 'b')));
  assert.deepEqual(codes(r), [GAP.SOURCE_DIGEST_MISMATCH]);
});
test('red: a different byte count is reported', () => {
  const x = fixture((f) => { f.prompt = SRC + '!'; }); const r = run({ spec: x.spec, privateDir: x.dir }); x.done();
  assert.ok(codes(r).includes(GAP.SOURCE_BYTES_MISMATCH));
});
test('red: no ledger means LEDGER_MISSING, not a pass', () => {
  const x = fixture((f) => { f.ledger = null; }); const r = run({ spec: x.spec, privateDir: x.dir }); x.done();
  assert.equal(r.ok, false); assert.ok(codes(r).includes(GAP.LEDGER_MISSING)); assert.equal(r.counts.ledger.reconciledSections, 0);
});
test('red: unreadable ledger', () => {
  const x = fixture((f) => { f.ledger = '{not json'; }); const r = run({ spec: x.spec, privateDir: x.dir }); x.done();
  assert.ok(codes(r).includes(GAP.LEDGER_UNREADABLE));
});
test('red: a missing section, an unreconciled section and an open critical item are each a gap', () => {
  const x = fixture((f) => {
    f.ledger.sections = f.ledger.sections.filter((s) => s.id !== 'S07');
    f.ledger.sections.find((s) => s.id === 'S12').reconciled = false;
    f.ledger.sections.find((s) => s.id === 'S20').evidence = [];
    f.ledger.sections.find((s) => s.id === 'S30').criticalOpen = 2;
  });
  const r = run({ spec: x.spec, privateDir: x.dir }); x.done();
  assert.deepEqual(r.gaps.map((g) => `${g.code}:${g.ref}`).sort(), ['CRITICAL_OPEN:S30', 'SECTION_MISSING:S07', 'SECTION_UNRECONCILED:S12', 'SECTION_UNRECONCILED:S20']);
  assert.equal(r.counts.ledger.unresolvedCritical, 2); assert.equal(r.counts.ledger.reconciledSections, 30);
});
test('red: a POSTED-only contributor is not aligned; an ACK bullet upgrades only its own row', () => {
  const x = fixture((f) => { f.receipts += '| third agent | POSTED | t | r |\n'; }); const r = run({ spec: x.spec, privateDir: x.dir }); x.done();
  assert.deepEqual(r.gaps.map((g) => g.code), [GAP.CONTRIBUTOR_NOT_ACKNOWLEDGED]); assert.match(r.gaps[0].ref, /third agent/);
  assert.deepEqual(r.counts.contributors, { contributors: 3, acknowledged: 2 });
});
test('red: missing receipts ledger', () => {
  const x = fixture((f) => { f.receipts = null; }); const r = run({ spec: x.spec, privateDir: x.dir }); x.done();
  assert.ok(codes(r).includes(GAP.RECEIPTS_MISSING));
});
test('red: unresolved ownership conflict, and an unrecorded conflict list', () => {
  let x = fixture((f) => { f.ledger.ownershipConflicts = [{ id: 'c9', resolved: false }]; }); let r = run({ spec: x.spec, privateDir: x.dir }); x.done();
  assert.deepEqual(r.gaps.map((g) => `${g.code}:${g.ref}`), ['CONFLICT_UNRESOLVED:c9']);
  x = fixture((f) => { delete f.ledger.ownershipConflicts; }); r = run({ spec: x.spec, privateDir: x.dir }); x.done();
  assert.deepEqual(codes(r), [GAP.CONFLICTS_NOT_RECORDED]);
});
test('parseReceipts skips header and separator rows', () => {
  assert.deepEqual(parseReceipts('| Agent | Status |\n|---|---|\n| a | POSTED |\n'), [{ contributor: 'a', status: 'POSTED' }]);
});
test('output is deterministic (same input, byte-identical JSON)', () => {
  const x = fixture((f) => { f.ledger = null; });
  const a = JSON.stringify(run({ spec: x.spec, privateDir: x.dir })), b = JSON.stringify(run({ spec: x.spec, privateDir: x.dir })); x.done();
  assert.equal(a, b);
});
test('CLI: exit 0 on a complete directory, 1 on a gap, 2 when no private directory exists', () => {
  const x = fixture(); const specFile = join(x.dir, 'spec.json'); writeFileSync(specFile, JSON.stringify(x.spec));
  const ok = spawnSync('node', [CLI, '--spec', specFile, '--private-dir', x.dir, '--json'], { encoding: 'utf8' });
  assert.equal(ok.status, 0); assert.equal(JSON.parse(ok.stdout).ok, true);
  writeFileSync(join(x.dir, 'q/v20/prompt.txt'), 'tampered');
  assert.equal(spawnSync('node', [CLI, '--spec', specFile, '--private-dir', x.dir], { encoding: 'utf8' }).status, 1);
  assert.equal(spawnSync('node', [CLI, '--spec', specFile, '--private-dir', join(x.dir, 'nope')], { encoding: 'utf8', env: { ...process.env, KIORLY_TEST_PRIVATE_DIR: '' } }).status, 2);
  x.done();
});
test('committed spec: 33 sections S00-S32, declared sources carry 64-hex digests and no absolute paths', () => {
  const spec = loadSpec(); const ids = sectionIds(spec.sections);
  assert.equal(ids.length, 33); assert.equal(ids[0], 'S00'); assert.equal(ids[32], 'S32');
  for (const s of spec.sources) { assert.match(s.sha256, /^[0-9a-f]{64}$/); assert.ok(s.bytes > 0); assert.ok(!s.file.startsWith('/')); }
});
test('collect probe: no private directory is unobserved (ok null), gaps are a measured failure, clean is ok', () => {
  const p = { id: 'traceability:G01', level: 'IMPLEMENTED', type: 'traceability', gate: 'G01' };
  assert.equal(observeProbe(p, { traceability: () => null }).ok, null);
  const bad = observeProbe(p, { traceability: () => ({ ok: false, gapCount: 2, gapsByCode: { LEDGER_MISSING: 1 }, counts: {}, gaps: [{ ref: 'private detail' }] }) });
  assert.equal(bad.ok, false); assert.ok(!JSON.stringify(bad.observed).includes('private detail'), 'gap detail never enters committed facts');
  assert.equal(observeProbe(p, { traceability: () => ({ ok: true, gapCount: 0, gapsByCode: {}, counts: {} }) }).ok, true);
});
