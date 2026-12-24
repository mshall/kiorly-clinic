import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { observeProbe } from '../tools/collect-facts.mjs';
import { deriveGate, rank, ciRunOf } from '../tools/derive.mjs';
import { remoteHead } from '../lib/remote-head.mjs';
import { enroll, revoke, signRecord, readRegistry, signDoc } from '../../scripts/local-ci/lib/evidence.mjs';
import { buildSanitized } from '../../scripts/local-ci/lib/sanitized.mjs';

// W327 (D-AK): launch-gate probe `localCi` reads SANITIZED, device-signed Local CI evidence for the exact main head of a private repo.
// Every failure mode must deny; G08 stays computed from observations (never set by hand).
const HERE = path.dirname(fileURLToPath(import.meta.url));
const H = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', TREE = '9f8e7d6c5b4a39281706f5e4d3c2b1a098765432';
const NOW = new Date('2026-12-26T10:00:00.000Z');
const probe = { id: 'localCi:r', level: 'CI_VERIFIED', type: 'localCi', repo: 'r', requiredClasses: ['FAST_PR_VALIDATION'], maxAgeHours: 24 };

function world(recOver = {}, steps = [{ name: 'typecheck', status: 'PASS', ms: 100, exit: 0 }, { name: 'unit', status: 'PASS', ms: 900, exit: 0 }]) {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), 'kci-probe-')); const { id } = enroll({ h, label: 'probe-test' });
  const rec = signRecord({ schema: 1, kciVersion: '0.1.0', repo: 'mshall/r', kind: 'branch', pr: null, head: H, base: '', mergeTree: TREE, class: 'FAST_PR_VALIDATION', selected: ['FAST_PR_VALIDATION'], selectMode: 'full', configVersion: 'cafebabe12345678',
    toolchain: { node: 'v24.15.0', git: 'git version 2.50.1', platform: 'darwin-arm64' }, worker: { deviceClass: 'DEVELOPMENT_WORKSTATION', os: 'darwin-27', arch: 'arm64', cpus: 18 }, steps,
    result: steps.every((s) => s.status === 'PASS') ? 'PASSED' : 'FAILED', treeClean: true, startedAt: '2026-12-26T09:00:00.000Z', finishedAt: '2026-12-26T09:30:00.000Z', checksums: {}, ...recOver }, id, h);
  const doc = buildSanitized({ records: [rec], profileId: 'r-profile', h });
  return { h, id, doc, reg: readRegistry(h) };
}
const ctxFor = (w, o = {}) => ({ heads: { r: H }, now: NOW, treeOf: () => TREE, localEvidence: () => ({ storePresent: true, raw: JSON.stringify(w.doc), registry: w.reg }), ...o });
const deny = (o) => { assert.notEqual(o.ok, true, 'must never pass'); return o; };

test('a verified, fresh, complete, signed document for the exact head and tree passes', () => {
  const o = observeProbe(probe, ctxFor(world())); assert.equal(o.ok, true); assert.equal(o.observed.verdict, 'ALLOW'); assert.equal(o.observed.source, 'local-ci'); assert.deepEqual(o.observed.classes, ['FAST_PR_VALIDATION:PASSED']);
});
test('reproducible: the same inputs give the same observation, byte for byte', () => {
  const w = world(); assert.equal(JSON.stringify(observeProbe(probe, ctxFor(w))), JSON.stringify(observeProbe(probe, ctxFor(w))));
});
test('missing evidence for this exact commit denies (false), and no store on this machine is unobserved (null), never a pass', () => {
  const w = world(); const o = deny(observeProbe(probe, ctxFor(w, { localEvidence: () => ({ storePresent: true, raw: null, registry: w.reg }) }))); assert.equal(o.ok, false); assert.match(o.observed.problems[0], /NO_EVIDENCE/);
  const n = deny(observeProbe(probe, ctxFor(w, { localEvidence: () => ({ storePresent: false, raw: null, registry: w.reg }) }))); assert.equal(n.ok, null);
  deny(observeProbe(probe, { heads: { r: H }, now: NOW }));
});
test('wrong commit denies: evidence for an older head is never accepted for a newer one', () => {
  const w = world(); const o = deny(observeProbe(probe, ctxFor(w, { heads: { r: 'b'.repeat(40) }, treeOf: () => TREE }))); assert.ok(o.observed.problems.some((p) => p.startsWith('EVIDENCE_WRONG_COMMIT')));
  assert.equal(deny(observeProbe(probe, ctxFor(w, { heads: {} }))).ok, false);
});
test('wrong tree denies, and an unreadable tree denies (cannot bind the evidence to the commit)', () => {
  const w = world(); assert.ok(deny(observeProbe(probe, ctxFor(w, { treeOf: () => 'c'.repeat(40) }))).observed.problems.some((p) => p.startsWith('EVIDENCE_WRONG_TREE')));
  assert.ok(deny(observeProbe(probe, ctxFor(w, { treeOf: () => null }))).observed.problems[0].startsWith('TREE_UNAVAILABLE'));
});
test('stale and expired evidence deny', () => {
  const w = world(); const late = new Date(NOW.getTime() + 30 * 3600e3);
  const o = deny(observeProbe(probe, ctxFor(w, { now: late }))); assert.ok(o.observed.problems.some((p) => /EVIDENCE_EXPIRED|EVIDENCE_STALE/.test(p)));
  const tight = deny(observeProbe({ ...probe, maxAgeHours: 0.1 }, ctxFor(w))); assert.ok(tight.observed.problems.some((p) => p.startsWith('EVIDENCE_STALE')));
  deny(observeProbe(probe, ctxFor(w, { now: new Date('2026-12-26T08:00:00.000Z') }))); // created in the future relative to the clock
});
test('malformed, empty and non-JSON evidence deny', () => {
  const w = world(); for (const raw of ['', '{', 'null', '[]', '"x"', '{}', JSON.stringify({ ...w.doc, extra: 1 })]) deny(observeProbe(probe, ctxFor(w, { localEvidence: () => ({ storePresent: true, raw, registry: w.reg }) })));
});
test('unsigned, tampered, unknown-device and revoked evidence deny', () => {
  const w = world(); const put = (doc, reg = w.reg) => ctxFor(w, { localEvidence: () => ({ storePresent: true, raw: JSON.stringify(doc), registry: reg }) });
  const { signature, ...unsigned } = w.doc; deny(observeProbe(probe, put(unsigned)));
  deny(observeProbe(probe, put({ ...w.doc, checks: w.doc.checks.map((c) => ({ ...c, durationMs: 1 })) })));
  deny(observeProbe(probe, put(w.doc, world().reg)));
  revoke(w.id, { h: w.h }); assert.ok(deny(observeProbe(probe, put(w.doc, readRegistry(w.h)))).observed.problems.includes('EVIDENCE_DEVICE_REVOKED'));
});
test('failure handling: a failed or timed-out check denies and is named; an unreadable registry denies', () => {
  for (const status of ['FAIL', 'TIMEOUT', 'ERROR']) { const w = world({}, [{ name: 'typecheck', status: 'PASS', ms: 1, exit: 0 }, { name: 'unit', status, ms: 1, exit: 1 }]); const o = deny(observeProbe(probe, ctxFor(w))); assert.ok(o.observed.problems.some((p) => p.includes(`"unit" is ${status}`)), status); }
  const w = world(); deny(observeProbe(probe, ctxFor(w, { localEvidence: () => ({ storePresent: true, raw: JSON.stringify(w.doc), registry: undefined }) })));
});
test('required-check completeness: a missing required class or check denies', () => {
  const w = world(); deny(observeProbe({ ...probe, requiredClasses: ['FAST_PR_VALIDATION', 'SECURITY_SCAN'] }, ctxFor(w)));
  const o = deny(observeProbe({ ...probe, requiredChecks: { FAST_PR_VALIDATION: ['typecheck', 'architecture'] } }, ctxFor(w))); assert.ok(o.observed.problems.some((p) => p.includes('"architecture"')));
  assert.equal(observeProbe({ ...probe, requiredChecks: { FAST_PR_VALIDATION: ['typecheck', 'unit'] } }, ctxFor(w)).ok, true);
  deny(observeProbe({ ...probe, requiredClasses: [] }, ctxFor(w))); deny(observeProbe({ ...probe, requiredClasses: undefined }, ctxFor(w)));
});
test('a throwing evidence reader is never a pass (probe error is unobserved)', () => {
  const o = observeProbe(probe, ctxFor(world(), { localEvidence: () => { throw new Error('disk gone'); } })); assert.notEqual(o.ok, true); assert.match(o.error, /probe error/);
});
test('G08 stays computed: only a verified local evidence probe lifts it past CI_VERIFIED; any denial leaves it below; nothing sets it by hand', () => {
  const spec = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'gate-probes.json'), 'utf8')); const def = spec.gates.G08;
  const mine = def.probes.find((p) => p.type === 'localCi'); assert.ok(mine, 'G08 must use the localCi probe'); assert.equal(def.probes.some((p) => p.type === 'mainCi'), false, 'no GitHub Actions source for G08');
  const facts = (ci) => ({ probes: { [def.probes[0].id]: { id: def.probes[0].id, ok: true, observed: {} }, [mine.id]: { id: mine.id, ok: ci, observed: {} }, 'evidence:G08': { id: 'evidence:G08', ok: false, observed: { record: null } } } });
  // the ladder climbs CI_VERIFIED before FIXTURE_TESTED: the fixture-level path probe only counts once the CI-level probe passed
  assert.equal(deriveGate('G08', def, facts(true)).level, 'FIXTURE_TESTED');
  for (const ci of [false, null]) { const lvl = deriveGate('G08', def, facts(ci)).level; assert.ok(!lvl || rank(lvl) < rank('CI_VERIFIED'), `ci=${ci} gave ${lvl}`); }
  assert.equal(mine.measure, undefined, 'a missing local evidence file must not turn a gate into a measured FAILURE');
});
test('remoteHead: anonymous first, authenticated fallback for private repos, unknown (null) when both fail', () => {
  const ok = 'd'.repeat(40); const calls = [];
  const run = (c, a) => { calls.push(c); return c === 'git' ? null : ok; };
  assert.equal(remoteHead('r', 'main', run), ok); assert.deepEqual(calls, ['git', 'gh']);
  assert.equal(remoteHead('r', 'main', (c) => (c === 'git' ? `${ok}\trefs/heads/main` : null)), ok);
  assert.equal(remoteHead('r', 'main', () => null), null); assert.equal(remoteHead('r', 'main', (c) => (c === 'git' ? null : 'not a sha')), null);
});
test('ciRunOf: a passing local evidence probe names its evidence (repo, exact head, runner); a denied one names nothing; GitHub runs still win', () => {
  const pass = observeProbe(probe, ctxFor(world())); const r = ciRunOf([{ type: 'localCi', ...pass }]);
  assert.match(r, /^local-ci:r@a1b2c3d4e5f6:dev-[0-9a-f]{12}$/);
  assert.equal(ciRunOf([{ type: 'localCi', ok: false, observed: { repo: 'r', head: H } }]), null); assert.equal(ciRunOf([{ type: 'localCi', ok: null, observed: {} }]), null);
  assert.equal(ciRunOf([{ type: 'mainCi', ok: true, observed: { runUrl: 'https://x.invalid/run/1' } }, { type: 'localCi', ...pass }]), 'https://x.invalid/run/1');
});
