// W249 proposer: synthetic ledger only. The tool must never alter the ledger or any critical flag.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { propose, classifyRow, loadMap, toCsv, flatten } from '../tools/propose-g01-owners.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, '..', 'tools', 'propose-g01-owners.mjs');
const map = loadMap();
const mk = (id, section, o = {}) => ({ id, section, kind: 'requirement', label: 'NOT_IMPLEMENTED', owner: 'UNASSIGNED', critical: false, title: 't', repo: null, ...o });
const ledgerOf = (rows) => {
  const by = {}; for (const r of rows) (by[r.section] ??= []).push(r);
  return { sections: Object.entries(by).map(([id, requirements]) => ({ id, requirements: requirements.map(({ section, ...r }) => r) })) };
};

test('map covers S00-S32 and every lane it references exists', () => {
  for (let i = 0; i <= 32; i++) assert.ok(map.sections[`S${String(i).padStart(2, '0')}`], `S${i} mapped`);
  for (const s of Object.values(map.sections)) { assert.ok(map.lanes[s.lane]); for (const r of s.titleRules ?? []) assert.ok(map.lanes[r.lane]); }
});

test('only UNASSIGNED rows are proposed; named owners are left alone', () => {
  const l = ledgerOf([mk('S18-R1', 'S18'), mk('S18-R2', 'S18', { owner: 'DeepSeek' }), mk('S05-R1', 'S05', { critical: true })]);
  const { rows, summary } = propose(l, map);
  assert.deepEqual(rows.map((r) => r.id).sort(), ['S05-R1', 'S18-R1']);
  assert.equal(summary.ledger.unassigned, 2);
});

test('S18 goes to DeepSeek under the coordinator (T1); a vertical product stays T2 with an UNAPPOINTED responsible lane', () => {
  assert.deepEqual(['accountable', 'responsible', 'tier'].map((k) => classifyRow(mk('a', 'S18'), map)[k]), ['coordinator', 'DeepSeek', 'T1']);
  assert.deepEqual(['accountable', 'responsible', 'tier'].map((k) => classifyRow(mk('a', 'S07'), map)[k]), ['coordinator', 'UNAPPOINTED', 'T2']);
});

test('prohibition rows in a deferral-candidate section are never deferral candidates', () => {
  assert.equal(classifyRow(mk('a', 'S28'), map).scope, 'DEFER_CANDIDATE');
  assert.equal(classifyRow(mk('a', 'S28', { kind: 'prohibition' }), map).scope, 'PROHIBITION_KEEP');
});

test('repo field wins over the section default for product; S02 drills route to the drill lane', () => {
  assert.equal(classifyRow(mk('a', 'S14', { repo: 'kiorly-marketplace' }), map).product, 'Marketplace');
  assert.equal(classifyRow(mk('a', 'S02', { kind: 'scenario' }), map).lane, 'enterprise-drills');
  assert.equal(classifyRow(mk('a', 'S02'), map).lane, 'founder-decisions');
});

test('counts: critical flags are read, never changed; BUILT rows are not open critical', () => {
  const l = ledgerOf([mk('a', 'S05', { critical: true }), mk('b', 'S05', { critical: true, label: 'BUILT' }), mk('c', 'S05')]);
  const snap = JSON.stringify(l);
  const { summary } = propose(l, map);
  assert.equal(JSON.stringify(l), snap, 'input object untouched');
  assert.equal(summary.ledger.criticalOpenAll, 1);
  assert.equal(summary.criticalOpenUnassignedByScope.ACTIVE_PRODUCT, 1);
});

test('unmapped section is reported, never silently assigned', () => {
  const { rows, summary } = propose(ledgerOf([mk('x', 'S99')]), map);
  assert.equal(rows[0].accountable, 'UNASSIGNED'); assert.equal(summary.unmapped, 1);
});

test('csv quotes commas and never contains row titles', () => {
  const csv = toCsv(propose(ledgerOf([mk('a', 'S05', { title: 'secret, title' })]), map).rows);
  assert.ok(!csv.includes('secret')); assert.equal(csv.trim().split('\n').length, 2);
});

test('CLI: leaves the ledger byte-identical, writes outside the repo only, refuses an in-repo --out', () => {
  const dir = mkdtempSync(join(tmpdir(), 'w249-'));
  try {
    mkdirSync(join(dir, 'passport-queue'), { recursive: true });
    const lf = join(dir, 'passport-queue/requirements-ledger.json');
    writeFileSync(lf, JSON.stringify(ledgerOf([mk('S05-R1', 'S05', { critical: true }), mk('S18-R1', 'S18')])));
    const h = createHash('sha256').update(readFileSync(lf)).digest('hex');
    const out = join(dir, 'out');
    const ok = spawnSync('node', [CLI, '--private-dir', dir, '--out', out], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stderr);
    assert.ok(existsSync(join(out, 'g01-owner-proposal-rows.csv')) && existsSync(join(out, 'g01-owner-proposal-summary.json')));
    assert.equal(createHash('sha256').update(readFileSync(lf)).digest('hex'), h);
    const bad = spawnSync('node', [CLI, '--private-dir', dir, '--out', join(HERE, 'x-out')], { encoding: 'utf8' });
    assert.equal(bad.status, 2); assert.ok(!existsSync(join(HERE, 'x-out')));
    const none = spawnSync('node', [CLI, '--private-dir', join(dir, 'nope')], { encoding: 'utf8' });
    assert.equal(none.status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
