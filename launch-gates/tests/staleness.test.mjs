import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { staleReasons, validityOf } from '../lib/staleness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const NOW = new Date('2026-12-25T12:00:00Z');
const sha = (c) => c.repeat(40), fp = (c) => `sha256:${c.repeat(64)}`;
const row = () => ({
  evidenceTimestampUtc: '2026-12-25T10:00:00Z', evidenceValidUntilUtc: '2026-12-27T10:00:00Z',
  repoShas: { 'kiorly-clinic': sha('a'), 'kiorly-marketplace': sha('b') },
  fingerprints: { contracts: fp('1'), config: fp('2'), migrations: fp('3') },
  contractVersions: { '@kiorly/contracts': '2.0.1', 'openapi:pay.v1': '1.2.0' },
});
const current = () => ({ heads: { 'kiorly-clinic': sha('a'), 'kiorly-marketplace': sha('b') }, fingerprints: { contracts: fp('1'), config: fp('2'), migrations: fp('3'), flags: fp('4') }, contractVersions: { '@kiorly/contracts': '2.0.1', 'openapi:pay.v1': '1.2.0' } });
const codes = (r, c) => staleReasons(r, c, NOW).map((x) => x.code);

// one drift per dimension: each must turn the row STALE
const DRIFTS = {
  'no-observation': { cur: () => null, code: 'NO_CURRENT_OBSERVATION' },
  'repo-sha': { cur: () => { const c = current(); c.heads['kiorly-marketplace'] = sha('c'); return c; }, code: 'REPO_SHA_CHANGED' },
  'fingerprint': { cur: () => { const c = current(); c.fingerprints.migrations = fp('9'); return c; }, code: 'FINGERPRINT_CHANGED' },
  'contract-version': { cur: () => { const c = current(); c.contractVersions['openapi:pay.v1'] = '1.3.0'; return c; }, code: 'CONTRACT_VERSION_CHANGED' },
  'expiry': { cur: () => current(), row: () => ({ ...row(), evidenceValidUntilUtc: '2026-12-25T11:00:00Z' }), code: 'EVIDENCE_EXPIRED' },
};

test('control: an unchanged observation keeps the row CURRENT; a row without evidence is NONE', () => {
  assert.deepEqual(codes(row(), current()), []);
  assert.equal(validityOf(row(), current(), NOW), 'CURRENT');
  assert.equal(validityOf({ evidenceTimestampUtc: null }, current(), NOW), 'NONE');
});
test('STALE when a referenced repo SHA, contract version, config or migration fingerprint changes after the evidence timestamp', () => {
  for (const [name, d] of Object.entries(DRIFTS)) {
    const r = d.row ? d.row() : row();
    assert.ok(codes(r, d.cur()).includes(d.code), `${name}: expected ${d.code}`);
    assert.equal(validityOf(r, d.cur(), NOW), 'STALE', name);
  }
  const cfg = current(); cfg.fingerprints.config = fp('8'); assert.ok(codes(row(), cfg).includes('FINGERPRINT_CHANGED'));
});
test('fail closed: an unobserved repo, fingerprint or contract version cannot prove currency', () => {
  const a = current(); delete a.heads['kiorly-clinic']; assert.ok(codes(row(), a).includes('REPO_HEAD_UNKNOWN'));
  const b = current(); delete b.fingerprints.contracts; assert.ok(codes(row(), b).includes('FINGERPRINT_UNKNOWN'));
  const c = current(); delete c.contractVersions['@kiorly/contracts']; assert.ok(codes(row(), c).includes('CONTRACT_VERSION_UNKNOWN'));
});
test('too-old evidence is STALE even when nothing else moved', () => {
  assert.ok(staleReasons({ ...row(), evidenceTimestampUtc: '2026-12-20T00:00:00Z' }, current(), NOW, 72).some((x) => x.code === 'EVIDENCE_TOO_OLD'));
});
test('an unrelated dimension the row never depended on does not stale it', () => {
  const c = current(); c.fingerprints.flags = fp('7'); assert.deepEqual(codes(row(), c), []);
});

// MUTATION PROOF: delete each check from the module source; the matching drift must then go undetected, so the tests above
// (which assert detection) would fail. If someone removes a check, this file fails.
test('mutation: every STALE-CHECK block is load-bearing (removing it lets its drift through, so the tests above would fail)', async () => {
  const src = readFileSync(join(HERE, '..', 'lib', 'staleness.mjs'), 'utf8');
  const names = [...src.matchAll(/\/\/ STALE-CHECK:([a-z-]+)/g)].map((m) => m[1]);
  assert.deepEqual(names.sort(), Object.keys(DRIFTS).sort(), 'every marked check needs a drift scenario here, and vice versa');
  const dir = mkdtempSync(join(tmpdir(), 'stale-mut-'));
  for (const name of names) {
    const mutated = src.replace(new RegExp(`// STALE-CHECK:${name}[\\s\\S]*?// END-STALE-CHECK`), '');
    assert.notEqual(mutated, src, `${name}: marker block not found`);
    const file = join(dir, `${name}.mjs`); writeFileSync(file, mutated);
    const mod = await import(pathToFileURL(file).href);
    const d = DRIFTS[name]; const r = d.row ? d.row() : row();
    let found; try { found = mod.staleReasons(r, d.cur(), NOW).map((x) => x.code); } catch { found = []; } // a crash is not detection
    assert.ok(!found.includes(d.code), `${name}: mutated module still reported ${d.code}; the check is not what detects it`);
    assert.ok(codes(r, d.cur()).includes(d.code), `${name}: real module must detect it`);
  }
});
