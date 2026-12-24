import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { derive, reachedLevel, rank, LADDER } from '../tools/derive.mjs';
import { validateEvidenceRecord, observeProbe, HANDLERS } from '../tools/collect-facts.mjs';
import { check, currentOf, AUDIT_FIELDS } from '../ledger-check.mjs';
import { evaluate } from '../launch-eval.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (p) => JSON.parse(readFileSync(join(HERE, '..', p), 'utf8'));
const sha = (c) => c.repeat(40), fp = (c) => `sha256:${c.repeat(64)}`;
const NOW = '2026-12-25T12:00:00Z';

// a small synthetic world: probes for G01..G20 from the real spec shape, facts where every non-evidence probe passes
function world(over = {}) {
  const probes = read('gate-probes.json');
  const prev = read('launch-manifest.json');
  const repos = Object.fromEntries(probes.candidateRepos.map((r, i) => [r, { branch: 'main', sha: sha('0123456789abcdef'[i % 16]) }]));
  const facts = { schemaVersion: 1, collectedAtUtc: NOW, repos, fingerprints: { contracts: fp('1'), flags: fp('2'), config: fp('3'), migrations: fp('4'), infrastructure: fp('5') }, contractVersions: { '@kiorly/contracts': '2.0.1' }, runtimeVersions: Object.fromEntries(probes.candidateRepos.map((r) => [r, { packageVersion: '1.0.0', nodeEngine: '>=26' }])), probes: {} };
  for (const def of Object.values(probes.gates)) for (const p of def.probes) facts.probes[p.id] = p.type === 'evidence' ? { id: p.id, ok: false, observed: { gate: p.gate, record: null }, error: 'no evidence record' } : p.measure ? { id: p.id, ok: true, observed: { workflows: 1, deployCapable: 1, withProblems: 0 } } : { id: p.id, ok: true, observed: { runUrl: 'https://example.invalid/run' } };
  over.facts?.(facts);
  return { probes, prev, facts };
}
const record = (gate, w, o = {}) => ({ gate, level: 'E2E_VERIFIED', kind: 'REAL_TEST', environment: 'aws-test', executedAtUtc: '2026-12-25T10:00:00Z', validUntilUtc: '2026-12-27T10:00:00Z',
  shaSet: Object.fromEntries(['kiorly-clinic', 'kiorly-marketplace', 'kiorly-provider-services', 'kiorly-pharmacy', 'kiorly-lab', 'kiorly-dental', 'kiorly-radiology', 'kiorly-account', 'kiorly-migration-hub', 'kiorly-contracts', 'kiorly-business-mobile', 'kiorly-workspace'].map((r) => [r, w.facts.repos[r].sha])),
  fingerprints: { ...w.facts.fingerprints }, contractVersions: { ...w.facts.contractVersions }, runtimeVersions: { 'kiorly-clinic': { packageVersion: '1.0.0' } },
  testResults: { total: 12, passed: 12, failed: 0, skipped: 0 }, artifactLink: 'https://example.invalid/run/1', reviewer: 'independent-reviewer', owner: 'agent-owner', ...o });
const withRecord = (w, gate, rec) => { w.facts.probes[`evidence:${gate}`] = { id: `evidence:${gate}`, ok: true, observed: { gate, record: rec } }; };
const run = (w) => derive({ facts: w.facts, probes: w.probes, prevManifest: w.prev });
const gateOf = (out, id) => out.manifest.gates.find((g) => g.id === id);
const rowOf = (out, id) => out.registry.rows.find((r) => r.id === id);

test('no evidence record means no PASS: merged and CI-green code is not runtime behaviour', () => {
  const out = run(world());
  assert.equal(out.report.summary.PASS, 0);
  for (const g of out.manifest.gates.filter((x) => x.id !== 'G20')) assert.notEqual(g.status, 'PASS', g.id);
  assert.ok(out.registry.rows.every((r) => rank(r.status) < rank('DEPLOYED_TEST')), 'no row may reach DEPLOYED_TEST without a record');
});
test('a valid REAL_TEST record is the only path to PASS, and only through the evaluator', () => {
  const w = world(); withRecord(w, 'G09', record('G09', w));
  const out = run(w);
  assert.equal(gateOf(out, 'G09').status, 'PASS'); assert.equal(rowOf(out, 'G09').status, 'COMPLETE'); assert.equal(rowOf(out, 'G09').evidenceValidity, 'CURRENT');
  assert.equal(out.report.verdict, 'NO_GO', 'one PASS never makes the candidate eligible');
});
test('evidence recorded against an older SHA is downgraded by the evaluator, never PASS', () => {
  const w = world(); const rec = record('G09', w); rec.shaSet['kiorly-clinic'] = sha('e'); withRecord(w, 'G09', rec);
  const out = run(w); assert.equal(gateOf(out, 'G09').status, 'STALE'); assert.notEqual(rowOf(out, 'G09').status, 'COMPLETE');
});
test('a changed fingerprint after the evidence makes the row STALE in the registry', () => {
  const w = world(); const rec = record('G09', w); rec.fingerprints.migrations = fp('9'); withRecord(w, 'G09', rec);
  assert.equal(gateOf(run(w), 'G09').status, 'STALE');
});
test('evidence record validation: fixture kind, skipped tests, failures and missing reviewer are refused', () => {
  const w = world(); const ok = record('G09', w); assert.deepEqual(validateEvidenceRecord(ok, 'G09'), []);
  for (const bad of [{ kind: 'FIXTURE' }, { kind: 'MOCK' }, { testResults: { total: 5, passed: 4, failed: 1, skipped: 0 } }, { testResults: { total: 5, passed: 4, failed: 0, skipped: 1 } }, { reviewer: '' }, { artifactLink: 'file:///x' }, { level: 'IMPLEMENTED' }, { gate: 'G10' }])
    assert.ok(validateEvidenceRecord({ ...ok, ...bad }, 'G09').length > 0, JSON.stringify(bad));
});
test('a measured failure makes the gate FAILED and FAIL; an unmet dependency makes it BLOCKED', () => {
  const w = world({ facts: (f) => { f.probes.deployAudit = { id: 'deployAudit', ok: false, observed: { workflows: 9, deployCapable: 4, withProblems: 2 } }; } });
  const out = run(w); assert.equal(gateOf(out, 'G19').status, 'FAIL'); assert.equal(rowOf(out, 'G19').status, 'FAILED');
  const blocked = gateOf(out, 'G06'); assert.equal(blocked.status, 'BLOCKED'); assert.equal(rowOf(out, 'G06').status, 'BLOCKED'); assert.match(blocked.blocker, /G02/);
});
test('G20 is reserved: copied verbatim, never given a registry row, never PASS', () => {
  const w = world(); const out = run(w);
  assert.deepEqual(gateOf(out, 'G20'), w.prev.gates.find((g) => g.id === 'G20'));
  assert.equal(rowOf(out, 'G20'), undefined);
  assert.deepEqual(w.probes.reserved, ['G20']); assert.equal(w.probes.gates.G20, undefined, 'no probe may be defined for the founder-reserved gate');
});
test('every registry row carries all audit fields', () => {
  const out = run(world());
  for (const r of out.registry.rows) for (const f of AUDIT_FIELDS) assert.ok(f in r, `${r.id} lacks ${f}`);
  assert.equal(out.registry.rows.length, 19);
});
test('ladder: a failing lower rung stops the climb', () => {
  assert.equal(reachedLevel([{ type: 'path', level: 'IMPLEMENTED', ok: true }, { type: 'pr', level: 'MERGED', ok: true }, { type: 'mainCi', level: 'CI_VERIFIED', ok: false }]), 'MERGED');
  assert.equal(reachedLevel([{ type: 'path', level: 'IMPLEMENTED', ok: false }, { type: 'pr', level: 'MERGED', ok: true }]), null);
  assert.deepEqual(LADDER.slice(0, 3), ['IMPLEMENTED', 'MERGED', 'CI_VERIFIED']);
});

// ---- registry check: hand-set statuses and stale rows are caught
test('ledger-check: a hand-set registry or manifest status is rejected against the re-derivation', () => {
  const w = world(); const out = run(w);
  const reg = structuredClone(out.registry); const man = structuredClone(out.manifest);
  assert.deepEqual(check(reg, man, null, { derived: out }).errs, []);
  rowOf({ registry: reg }, 'G09').status = 'COMPLETE';
  assert.ok(check(reg, man, null, { derived: out }).errs.some((e) => /hand-set/.test(e) || /below E2E/.test(e)));
  const man2 = structuredClone(out.manifest); man2.gates.find((g) => g.id === 'G09').status = 'PASS';
  assert.ok(check(structuredClone(out.registry), man2, null, { derived: out }).errs.some((e) => /G09/.test(e)));
});
test('ledger-check: a row that claims CURRENT but is STALE against the current observation is an error', () => {
  const w = world(); const out = run(w);
  const cur = currentOf(structuredClone(w.facts));
  assert.deepEqual(check(out.registry, out.manifest, null, { current: cur, now: NOW }).errs, []);
  const moved = structuredClone(cur); moved.heads['kiorly-marketplace'] = sha('f');
  assert.ok(check(out.registry, out.manifest, null, { current: moved, now: NOW }).errs.some((e) => /STALE against the current observation/.test(e)));
  const contract = structuredClone(cur); contract.contractVersions['@kiorly/contracts'] = '3.0.0';
  assert.ok(check(out.registry, out.manifest, null, { current: contract, now: NOW }).errs.some((e) => /STALE/.test(e)));
  const cfg = structuredClone(cur); cfg.fingerprints.config = fp('a');
  assert.ok(check(out.registry, out.manifest, null, { current: cfg, now: NOW }).errs.some((e) => /STALE/.test(e)));
  const mig = structuredClone(cur); mig.fingerprints.migrations = fp('b');
  assert.ok(check(out.registry, out.manifest, null, { current: mig, now: NOW }).errs.some((e) => /STALE/.test(e)));
});
test('ledger-check: a missing audit field is rejected', () => {
  const out = run(world()); const reg = structuredClone(out.registry); delete reg.rows[3].migrationFingerprint;
  assert.ok(check(reg, out.manifest, null, {}).errs.some((e) => /missing audit field migrationFingerprint/.test(e)));
});

// ---- collector probes against a fake context
test('probe handlers: path, jsonLen and pr observations; unreadable inputs are unknown, never ok', () => {
  const ctx = { heads: { r: sha('a') }, files: () => new Set(['a/b.txt']), readJson: (r, p) => (p === 'x.json' ? { violations: [] } : null), gh: () => null, root: '/nonexistent', audit: () => [] };
  assert.equal(observeProbe({ id: '1', level: 'IMPLEMENTED', type: 'path', repo: 'r', path: 'a/b.txt' }, ctx).ok, true);
  assert.equal(observeProbe({ id: '2', level: 'IMPLEMENTED', type: 'path', repo: 'r', path: 'nope' }, ctx).ok, false);
  assert.equal(observeProbe({ id: '3', level: 'CI_VERIFIED', type: 'jsonLen', repo: 'r', path: 'x.json', pointer: '/violations', op: 'eq', value: 0 }, ctx).ok, true);
  assert.equal(observeProbe({ id: '4', level: 'CI_VERIFIED', type: 'jsonLen', repo: 'r', path: 'missing.json', pointer: '/v', op: 'eq', value: 0 }, ctx).ok, null);
  assert.equal(observeProbe({ id: '5', level: 'MERGED', type: 'pr', repo: 'r', number: 1 }, ctx).ok, null);
  assert.equal(observeProbe({ id: '6', level: 'CI_VERIFIED', type: 'deployAudit' }, ctx).ok, false, 'an audit that saw no workflows is not a pass');
  const ctx2 = { ...ctx, gh: () => JSON.stringify({ state: 'MERGED', baseRefName: 'agentE/stack', headRefOid: sha('b'), statusCheckRollup: [{ conclusion: 'SUCCESS' }] }) };
  assert.equal(observeProbe({ id: '7', level: 'MERGED', type: 'pr', repo: 'r', number: 1 }, ctx2).ok, false, 'merged into a stack branch is not merged into main');
  assert.ok(HANDLERS.evidence);
});

// ---- the committed artifacts
test('committed registry and manifest are exactly what derive re-derives from the committed facts (no hand-set status)', () => {
  const facts = read('evidence/facts.json'), probes = read('gate-probes.json'), manifest = read('launch-manifest.json');
  const reg = JSON.parse(readFileSync(join(HERE, '..', '..', '_docs/launch-gates/v20-1-evidence-ledger.json'), 'utf8'));
  const out = derive({ facts, probes, prevManifest: manifest });
  assert.deepEqual(check(reg, manifest, null, { derived: out }).errs, []);
  assert.equal(evaluate(manifest, { now: facts.collectedAtUtc }).summary.PASS, 0);
  assert.equal(reg.rows.length, 19); assert.equal(manifest.gates.length, 20); assert.equal(manifest.founderApproval.approved, false);
  assert.equal(manifest.candidate.fingerprints.contracts, facts.fingerprints.contracts, 'fingerprints are recorded, not null');
});
