import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enroll, revoke, signRecord, readRegistry, signDoc, writeEvidence } from '../lib/evidence.mjs';
import { buildSanitized, verifySanitized, verifyRaw, validateShape, exportPublic, readPublic, SCHEMA_ID, CHECK_RESULTS } from '../lib/sanitized.mjs';
import { canonical } from '../lib/util.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const H = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', TREE = '9f8e7d6c5b4a39281706f5e4d3c2b1a098765432', BASE = '1111111111111111111111111111111111111111';
const REPO = 'owner/private-repo';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kci-san-'));
const T0 = Date.parse('2026-12-26T10:00:00.000Z');

function world(over = {}) {
  const h = tmp(); const { id } = enroll({ h, label: 'test' });
  const rec = (cls, o = {}) => signRecord({
    schema: 1, kciVersion: '0.1.0', repo: REPO, kind: 'branch', pr: null, head: H, base: '', mergeTree: TREE, class: cls, selected: [cls], selectMode: 'full', configVersion: 'cafebabe12345678',
    toolchain: { node: 'v24.15.0', git: 'git version 2.50.1 (Apple Git-155)', platform: 'darwin-arm64', gitleaks: { version: 'gitleaks version 8.28.0', sha256: 'ab'.repeat(32) } },
    worker: { deviceClass: 'DEVELOPMENT_WORKSTATION', os: 'darwin-27', arch: 'arm64', cpus: 18 },
    steps: [{ name: 'typecheck', status: 'PASS', ms: 1200, exit: 0 }, { name: 'unit', status: 'PASS', ms: 90000, exit: 0 }],
    result: 'PASSED', treeClean: true, startedAt: '2026-12-26T09:50:00.000Z', finishedAt: '2026-12-26T09:55:00.000Z', checksums: { 'x/y.log': 'f'.repeat(64) }, ...o,
  }, id, h);
  const doc = buildSanitized({ records: [rec('FAST_PR_VALIDATION'), rec('SECURITY_SCAN', { finishedAt: '2026-12-26T09:58:00.000Z' })], profileId: 'private-repo', h, ...over });
  return { h, id, rec, doc, reg: readRegistry(h) };
}
const opts = (w, o = {}) => ({ registry: w.reg, now: T0, expect: { repo: REPO, head: H, kind: 'branch', tree: TREE }, requiredClasses: ['FAST_PR_VALIDATION', 'SECURITY_SCAN'], ...o });
const resign = (w, d) => signDoc(Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'signature')), w.id, w.h); // a LEGITIMATE signer producing a bad document

test('a complete, fresh, signed document for the exact commit is ALLOWED, and the verdict is reproducible', () => {
  const w = world(); const a = verifySanitized(w.doc, opts(w)); const b = verifySanitized(JSON.parse(JSON.stringify(w.doc)), opts(w));
  assert.deepEqual(a, { allow: true, verdict: 'ALLOW', problems: [] }); assert.deepEqual(a, b);
  assert.deepEqual(validateShape(w.doc), []); assert.equal(w.doc.schema, SCHEMA_ID);
});
test('export is deterministic: the same records give byte-identical signed output (no wall clock)', () => {
  const w = world(); const again = buildSanitized({ records: [w.rec('SECURITY_SCAN', { finishedAt: '2026-12-26T09:58:00.000Z' }), w.rec('FAST_PR_VALIDATION')], profileId: 'private-repo', h: w.h });
  assert.equal(JSON.stringify(again), JSON.stringify(w.doc)); assert.equal(w.doc.createdAt, '2026-12-26T09:58:00.000Z');
});
test('the document carries exactly the sanitized fields and nothing from the private record', () => {
  const w = world(); const raw = JSON.stringify(w.doc);
  for (const forbidden of ['checksums', 'x/y.log', 'toolchain', 'sha256":"abab', 'configVersion', 'treeClean', 'startedAt', 'exit"', '/Users', 'http']) assert.ok(!raw.includes(forbidden), forbidden);
  assert.deepEqual(Object.keys(w.doc).sort(), ['checks', 'classes', 'createdAt', 'expiresAt', 'head', 'kciVersion', 'kind', 'profile', 'repo', 'result', 'runner', 'schema', 'signature', 'sources', 'tools', 'tree'].sort());
  assert.deepEqual(w.doc.checks[0], { class: 'FAST_PR_VALIDATION', name: 'typecheck', result: 'PASS', durationMs: 1200 });
});
test('DENY unsigned, tampered, wrong-key, unknown-device and revoked evidence', () => {
  const w = world(); const { signature, ...unsigned } = w.doc;
  assert.match(verifySanitized(unsigned, opts(w)).problems.join(), /MALFORMED: missing field signature|EVIDENCE_UNSIGNED/);
  const noSig = { ...w.doc, signature: { alg: 'none', keyId: w.id, sig: '' } }; assert.ok(verifySanitized(noSig, opts(w)).problems.some((p) => p.startsWith('EVIDENCE_UNSIGNED')));
  const tampered = { ...w.doc, checks: w.doc.checks.map((c) => ({ ...c, durationMs: c.durationMs + 1 })) }; assert.ok(verifySanitized(tampered, opts(w)).problems.includes('EVIDENCE_SIGNATURE_INVALID'));
  const other = world(); assert.ok(verifySanitized(w.doc, opts(w, { registry: other.reg })).problems.includes('EVIDENCE_UNKNOWN_DEVICE'));
  revoke(w.id, { h: w.h }); assert.ok(verifySanitized(w.doc, opts(w, { registry: readRegistry(w.h) })).problems.includes('EVIDENCE_DEVICE_REVOKED'));
});
test('DENY a document signed by a device that is not the named runner', () => {
  const w = world(); const e2 = enroll({ h: w.h, label: 'second' }); const d = resign({ ...w, id: e2.id }, w.doc);
  assert.ok(verifySanitized(d, opts({ ...w, reg: readRegistry(w.h) })).problems.some((p) => p.startsWith('EVIDENCE_KEY_MISMATCH')));
});
test('DENY evidence for another commit, tree, repo, kind or profile (exact-commit association)', () => {
  const w = world(); const o = opts(w);
  assert.ok(verifySanitized(w.doc, { ...o, expect: { ...o.expect, head: '2'.repeat(40) } }).problems.some((p) => p.startsWith('EVIDENCE_WRONG_COMMIT')));
  assert.ok(verifySanitized(w.doc, { ...o, expect: { ...o.expect, tree: '3'.repeat(40) } }).problems.some((p) => p.startsWith('EVIDENCE_WRONG_TREE')));
  assert.ok(verifySanitized(w.doc, { ...o, expect: { ...o.expect, repo: 'owner/other' } }).problems.some((p) => p.startsWith('EVIDENCE_WRONG_REPO')));
  assert.ok(verifySanitized(w.doc, { ...o, expect: { ...o.expect, kind: 'pr' } }).problems.some((p) => p.startsWith('EVIDENCE_WRONG_KIND')));
  assert.ok(verifySanitized(w.doc, { ...o, expect: { ...o.expect, profileHash: 'ffffffffffffffff' } }).problems.some((p) => p.startsWith('EVIDENCE_PROFILE_CHANGED')));
});
test('DENY expired, stale (older than the freshness limit), future-dated and absurd-expiry evidence', () => {
  const w = world(); const created = Date.parse(w.doc.createdAt);
  assert.ok(verifySanitized(w.doc, opts(w, { now: created + 25 * 3600e3 })).problems.includes('EVIDENCE_EXPIRED'));
  assert.ok(verifySanitized(w.doc, opts(w, { now: created + 2 * 3600e3, maxAgeMs: 3600e3 })).problems.some((p) => p.startsWith('EVIDENCE_STALE')));
  assert.ok(verifySanitized(w.doc, opts(w, { now: created - 1000 })).problems.includes('EVIDENCE_FROM_FUTURE'));
  const long = world({ ttlMs: 7 * 24 * 3600e3 }); assert.equal(verifySanitized(long.doc, { ...opts(long), now: Date.parse(long.doc.createdAt) + 3600e3 }).allow, true);
  assert.throws(() => world({ ttlMs: 8 * 24 * 3600e3 }), /ttl/);
  const forever = resign(w, { ...w.doc, expiresAt: '2099-01-01T00:00:00.000Z' }); assert.ok(verifySanitized(forever, opts(w)).problems.some((p) => p.startsWith('EVIDENCE_BAD_EXPIRY')));
});
test('DENY incomplete evidence: a missing required class or required check', () => {
  const w = world();
  assert.ok(verifySanitized(w.doc, opts(w, { requiredClasses: ['FAST_PR_VALIDATION', 'FULL_REGRESSION'] })).problems.some((p) => p.startsWith('EVIDENCE_INCOMPLETE: required class FULL_REGRESSION')));
  assert.ok(verifySanitized(w.doc, opts(w, { requiredChecks: { FAST_PR_VALIDATION: ['typecheck', 'architecture'] } })).problems.some((p) => p.includes('required check "architecture"')));
  assert.equal(verifySanitized(w.doc, opts(w, { requiredChecks: { FAST_PR_VALIDATION: ['typecheck', 'unit'] } })).allow, true);
  const onlyOne = buildSanitized({ records: [w.rec('FAST_PR_VALIDATION')], profileId: 'private-repo', h: w.h });
  assert.ok(verifySanitized(onlyOne, opts(w)).problems.some((p) => p.includes('SECURITY_SCAN is missing')));
});
test('failure handling: a failed check, an erroring check, a timeout and a dirty tree all DENY with the check named', () => {
  for (const [status, why] of [['FAIL', 'FAIL'], ['ERROR', 'ERROR'], ['TIMEOUT', 'TIMEOUT'], ['NOT_RUN', 'NOT_RUN']]) {
    const w = world(); const bad = buildSanitized({ records: [w.rec('FAST_PR_VALIDATION', { steps: [{ name: 'typecheck', status, ms: 5, exit: 1 }, { name: 'unit', status: 'PASS', ms: 1, exit: 0 }], result: 'FAILED' }), w.rec('SECURITY_SCAN')], profileId: 'p', h: w.h });
    const r = verifySanitized(bad, opts(w)); assert.equal(r.allow, false); assert.ok(r.problems.some((p) => p.includes(`check "typecheck" is ${why}`)), status);
  }
  const w = world(); const dirty = buildSanitized({ records: [w.rec('FAST_PR_VALIDATION', { treeClean: false }), w.rec('SECURITY_SCAN')], profileId: 'p', h: w.h });
  assert.equal(dirty.classes[0].result, 'FAILED'); assert.equal(verifySanitized(dirty, opts(w)).allow, false);
  const noChecks = buildSanitized({ records: [w.rec('FAST_PR_VALIDATION', { steps: [] }), w.rec('SECURITY_SCAN')], profileId: 'p', h: w.h }); assert.equal(verifySanitized(noChecks, opts(w)).allow, false);
});
test('DENY an internally inconsistent document even when a legitimate device signed it', () => {
  const w = world(); const lie = resign(w, { ...w.doc, result: 'PASSED', classes: w.doc.classes.map((c) => ({ ...c, result: 'PASSED' })), checks: w.doc.checks.map((c, i) => (i === 0 ? { ...c, result: 'FAIL' } : c)) });
  assert.ok(verifySanitized(lie, opts(w)).problems.some((p) => p.startsWith('EVIDENCE_INCONSISTENT')));
});
test('DENY malformed documents: not an object, wrong schema, unknown or missing fields, bad types', () => {
  const w = world(); const o = opts(w);
  for (const d of [null, 'x', [], 42, {}, { ...w.doc, schema: 'other/1' }, { ...w.doc, extra: 1 }, { ...w.doc, head: 'abc' }, { ...w.doc, checks: 'no' }, { ...w.doc, classes: [] }, { ...w.doc, createdAt: 'yesterday' }, { ...w.doc, result: 'OK' }]) {
    const r = verifySanitized(d, o); assert.equal(r.allow, false, JSON.stringify(d)?.slice(0, 40)); assert.ok(r.problems.length > 0);
  }
  const { head, ...noHead } = w.doc; assert.equal(verifySanitized(noHead, o).allow, false);
  assert.equal(verifyRaw('{not json', o).allow, false); assert.equal(verifyRaw('', o).allow, false); assert.equal(verifyRaw(JSON.stringify(w.doc), o).allow, true);
});
test('mutation guards: failing required check, result/class mismatch, schema id, explicit no-clock and no-expectation codes', () => {
  const w = world(); const failing = buildSanitized({ records: [w.rec('FAST_PR_VALIDATION', { steps: [{ name: 'typecheck', status: 'PASS', ms: 1, exit: 0 }, { name: 'unit', status: 'FAIL', ms: 1, exit: 1 }], result: 'FAILED' }), w.rec('SECURITY_SCAN')], profileId: 'p', h: w.h });
  assert.ok(verifySanitized(failing, opts(w, { requiredChecks: { FAST_PR_VALIDATION: ['typecheck'] } })).problems.some((p) => p.startsWith('EVIDENCE_FAILED')), 'class failed');
  const onlyPassingNamed = verifySanitized(buildSanitized({ records: [w.rec('FAST_PR_VALIDATION'), w.rec('SECURITY_SCAN')], profileId: 'p', h: w.h }), opts(w, { requiredChecks: { SECURITY_SCAN: ['no such check'] } }));
  assert.ok(onlyPassingNamed.problems.some((p) => p.includes('required check "no such check" of SECURITY_SCAN is missing')));
  const mismatch = resign(w, { ...w.doc, result: 'FAILED' }); assert.ok(verifySanitized(mismatch, opts(w)).problems.some((p) => p.includes('result FAILED does not match its classes')));
  assert.ok(validateShape({ ...w.doc, schema: 'other/1' }).some((p) => p.startsWith('MALFORMED: schema')));
  assert.ok(verifySanitized(w.doc, { ...opts(w), now: undefined }).problems.some((p) => p.startsWith('NO_CLOCK')));
  assert.ok(verifySanitized(w.doc, { ...opts(w), expect: { head: H } }).problems.some((p) => p.startsWith('NO_EXPECTATION')));
});
test('DENY (never throw) when the caller supplies no clock, no expectation or no required classes', () => {
  const w = world();
  assert.equal(verifySanitized(w.doc, { ...opts(w), now: undefined }).allow, false);
  assert.equal(verifySanitized(w.doc, { ...opts(w), expect: undefined }).allow, false);
  assert.equal(verifySanitized(w.doc, { ...opts(w), expect: { repo: REPO, head: 'short' } }).allow, false);
  assert.equal(verifySanitized(w.doc, { ...opts(w), requiredClasses: [] }).allow, false);
  assert.equal(verifySanitized(w.doc, { ...opts(w), requiredClasses: ['NOT_A_CLASS'] }).allow, false);
  assert.equal(verifySanitized(w.doc, { ...opts(w), registry: undefined }).allow, false);
});
test('sanitization: secrets, paths, urls, emails and key material are rejected wherever they appear', () => {
  const w = world();
  const poison = ['/Users/someone/project', 'C:\\work', 'https://example.com/x', 'a.b@example.com', 'ghp_' + 'a'.repeat(30), 'github_pat_' + 'b'.repeat(30), 'AKIA' + 'A'.repeat(16), ['-----BEGIN', 'PRIVATE KEY-----'].join(' '), 'xoxb-' + '1'.repeat(12), 'sk-' + 'c'.repeat(24)];
  for (const s of poison) {
    const inTool = { ...w.doc, tools: { ...w.doc.tools, node: s } }; assert.ok(validateShape(inTool).length > 0, `tool ${s.slice(0, 8)}`);
    const inName = { ...w.doc, checks: [{ ...w.doc.checks[0], name: s }] }; assert.ok(validateShape(inName).length > 0, `name ${s.slice(0, 8)}`);
    const extraKey = { ...w.doc, [s]: 1 }; assert.ok(validateShape(extraKey).length > 0);
  }
  assert.throws(() => buildSanitized({ records: [w.rec('FAST_PR_VALIDATION', { steps: [{ name: '/Users/me/run', status: 'PASS', ms: 1, exit: 0 }] })], profileId: 'p', h: w.h }), /would not be sanitized/);
  assert.throws(() => buildSanitized({ records: [w.rec('FAST_PR_VALIDATION')], profileId: 'https://x.y/z', h: w.h }), /would not be sanitized/);
});
test('export refuses forged, mixed or foreign records', () => {
  const w = world(); const forged = { ...w.rec('FAST_PR_VALIDATION'), result: 'PASSED', steps: [{ name: 'typecheck', status: 'PASS', ms: 1, exit: 0 }, { name: 'extra', status: 'PASS', ms: 1, exit: 0 }] };
  assert.throws(() => buildSanitized({ records: [forged], profileId: 'p', h: w.h }), /not authentic/);
  assert.throws(() => buildSanitized({ records: [w.rec('FAST_PR_VALIDATION'), w.rec('SECURITY_SCAN', { head: '4'.repeat(40) })], profileId: 'p', h: w.h }), /refusing to mix/);
  assert.throws(() => buildSanitized({ records: [], profileId: 'p', h: w.h }), /no evidence/);
});
test('pr kind carries base; branch kind must not', () => {
  const w = world(); const pr = buildSanitized({ records: [w.rec('FAST_PR_VALIDATION', { kind: 'pr', pr: 7, base: BASE })], profileId: 'p', h: w.h });
  assert.equal(pr.base, BASE); assert.equal(verifySanitized(pr, opts(w, { requiredClasses: ['FAST_PR_VALIDATION'], expect: { repo: REPO, head: H, kind: 'pr', base: BASE, tree: TREE } })).allow, true);
  assert.ok(verifySanitized(pr, opts(w, { requiredClasses: ['FAST_PR_VALIDATION'], expect: { repo: REPO, head: H, base: '5'.repeat(40) } })).problems.some((p) => p.startsWith('EVIDENCE_WRONG_BASE')));
  assert.ok(validateShape({ ...w.doc, base: BASE }).some((p) => p.includes('base is only for kind pr')));
});
test('store round trip: export writes under the device home, readPublic and verifyRaw agree, missing means DENY', () => {
  const w = world(); for (const c of ['FAST_PR_VALIDATION', 'SECURITY_SCAN']) writeEvidence(w.rec(c), w.h);
  const r = exportPublic({ repo: REPO, head: H, profileId: 'private-repo', h: w.h }); assert.ok(r.file.startsWith(w.h));
  const got = readPublic(REPO, H, w.h); assert.equal(got.storePresent, true); assert.equal(verifyRaw(got.raw, opts(w)).allow, true);
  const none = readPublic(REPO, '6'.repeat(40), w.h); assert.equal(none.raw, null);
  assert.equal(readPublic(REPO, H, tmp()).storePresent, false);
});
test('published schema and validator agree: enums, field lists and the committed examples', () => {
  const schema = JSON.parse(fs.readFileSync(path.join(HERE, '../schema/evidence.schema.json'), 'utf8'));
  assert.deepEqual(schema.properties.checks.items.properties.result.enum, CHECK_RESULTS);
  const w = world(); assert.deepEqual([...schema.required].sort(), Object.keys(w.doc).filter((k) => k !== 'base').sort());
  assert.deepEqual(Object.keys(schema.properties).sort(), [...Object.keys(w.doc), 'base'].sort());
  const ex = path.join(HERE, '../examples'); const reg = JSON.parse(fs.readFileSync(path.join(ex, 'registry.json'), 'utf8'));
  const run = (f, classes) => { const d = JSON.parse(fs.readFileSync(path.join(ex, f), 'utf8')); return verifySanitized(d, { registry: reg, now: Date.parse(d.createdAt) + 3600e3, expect: { repo: d.repo, head: d.head, kind: d.kind, tree: d.tree }, requiredClasses: classes }); };
  assert.equal(run('branch-passed.json', ['FAST_PR_VALIDATION', 'SECURITY_SCAN']).allow, true);
  assert.equal(run('pr-passed.json', ['FAST_PR_VALIDATION']).allow, true);
  const failed = run('branch-failed.json', ['FAST_PR_VALIDATION']); assert.equal(failed.allow, false); assert.ok(failed.problems.some((p) => p.startsWith('EVIDENCE_FAILED')));
  for (const f of ['branch-passed.json', 'branch-failed.json', 'pr-passed.json']) assert.deepEqual(validateShape(JSON.parse(fs.readFileSync(path.join(ex, f), 'utf8'))), [], f);
  assert.ok(canonical(reg).length > 0);
});
