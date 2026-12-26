import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as F from './ah-c2-c4-independent.fixtures.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, 'ah-c2-c4-independent.mjs');
const srcText = fs.readFileSync(SRC, 'utf8');

/** Static guard: the verifier must not import, spawn or read the derive script, the W538 scan, ah-c2-verify or the T-A8 report. */
export function independenceViolations(text) {
  const code = text.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  const bad = [];
  if (/provider-nonowned-read-scan|ah-c2-verify|boot-on-owned-only|T_A8_BOOT|staticReach|derive-nonowned|w267/i.test(code)) bad.push('references an author script or report');
  if (/child_process|execSync|spawnSync|\bspawn\(/.test(code)) bad.push('spawns a process');
  if (/from\s+['"]\.\.?\/(?!ah-c2-c4-independent\.fixtures)/.test(code)) bad.push('imports a sibling module');
  return bad;
}

const base = { service: 'PROVIDER', owners: F.OWNERS };
const rep = (mod, o) => mod.verify({ ...base, schemaText: F.SCHEMA_ALIGNED, claimText: F.CLAIM_ALIGNED, ...o });
const reachInp = (zones = ['MARKETPLACE', 'SHARED']) => ({ files: F.REACH_FILES, dirZones: F.DIR_ZONES, zones, service: 'MARKETPLACE' });

/** The behavioural suite. Returns the names of the failed checks, so the same suite runs on the real module and on every mutant. */
export function runChecks(mod, text) {
  const fails = [];
  const check = (name, fn) => { try { fn(); } catch { fails.push(name); } };
  check('independence guard', () => assert.deepEqual(independenceViolations(text), []));
  check('parseModels maps tables', () => { const m = mod.parseModels(F.SCHEMA_ALIGNED); assert.equal(m.size, 6); assert.equal(m.get('Patient').table, 'PatientTable'); });
  check('aligned: recomputed set and digest', () => {
    const r = rep(mod, {});
    assert.equal(r.recomputed.nonOwned, 4); assert.equal(r.owned, 2); assert.equal(r.recomputed.unmapped, 0);
    assert.equal(r.recomputed.digest, r.claimed.digest);
  });
  check('aligned without a record is never MET', () => assert.equal(rep(mod, {}).criterion4, 'AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD'));
  check('drift: equal count, one stale and one missing is NOT_MET', () => {
    const r = rep(mod, { claimText: F.CLAIM_DRIFT, names: true });
    assert.equal(r.criterion4, 'NOT_MET');
    assert.equal(r.recomputed.nonOwned, 4); assert.equal(r.claimed.claimedCount, 4);
    assert.deepEqual(r.diff, { common: 3, recomputedOnly: 1, claimedOnly: 1 });
    assert.deepEqual(r.names.recomputedOnly, ['Newcomer']); assert.deepEqual(r.names.claimedOnly, ['Moved']);
  });
  check('drift: claimed count different from recomputed count is reported', () => {
    const r = rep(mod, { claimedCount: 5 }); assert.equal(r.criterion4, 'NOT_MET'); assert.ok(r.reasons.some((x) => /count 4 != claimed 5/.test(x)));
  });
  check('owned models never enter the set (ALL and own service)', () => { const n = mod.computeNonOwned(mod.parseModels(F.SCHEMA_ALIGNED), F.OWNERS, 'PROVIDER').nonOwned; assert.ok(!n.has('Outbox') && !n.has('Booking')); });
  check('unmapped model is flagged, not counted as owned', () => {
    const r = rep(mod, { schemaText: F.SCHEMA_UNMAPPED }); assert.equal(r.recomputed.unmapped, 1); assert.equal(r.criterion4, 'NOT_MET');
  });
  check('rows without expiry block the criterion', () => {
    const r = rep(mod, { claimText: F.CLAIM_NO_EXPIRY }); assert.equal(r.claimed.rowsWithoutExpiry, 4); assert.equal(r.criterion4, 'NOT_MET');
  });
  check('verifier record: foreign family with matching digest', () => {
    const d = rep(mod, {}).recomputed.digest; const sha = 'a'.repeat(40);
    assert.equal(rep(mod, { record: { family: 'deepseek', sha, nonOwnedDigest: d } }).criterion4, 'ELIGIBLE_FOR_COORDINATOR');
    assert.equal(rep(mod, { record: { family: 'claude', sha, nonOwnedDigest: d } }).criterion4, 'AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD');
    assert.equal(rep(mod, { record: { family: 'kimi', sha, nonOwnedDigest: 'x' } }).criterion4, 'AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD');
    assert.equal(rep(mod, { claimText: F.CLAIM_DRIFT, record: { family: 'kimi', sha, nonOwnedDigest: d } }).criterion4, 'NOT_MET');
  });
  check('reach: MARKETPLACE and SHARED zones, tests and unclassified skipped', () => {
    const r = rep(mod, { reach: reachInp() }).reach;
    assert.equal(r.nonOwnedReached, 3); assert.deepEqual(r.perZone, { SHARED: 2, MARKETPLACE: 1 });
    assert.equal(r.skippedTestFiles, 1); assert.equal(r.unclassifiedFiles, 1); assert.equal(r.filesByZone.PROVIDER, undefined);
  });
  check('reach: zone set is honoured', () => { const r = rep(mod, { reach: reachInp(['MARKETPLACE']) }).reach; assert.equal(r.nonOwnedReached, 1); });
  check('reach: claimed number is compared', () => {
    assert.equal(rep(mod, { reach: reachInp(), claimedReach: 3 }).reach.matchesClaim, true);
    assert.equal(rep(mod, { reach: reachInp(), claimedReach: 4 }).reach.matchesClaim, false);
  });
  return fails;
}

test('real module passes the whole suite', () => {
  return import(pathToFileURL(SRC).href).then((mod) => assert.deepEqual(runChecks(mod, srcText), []));
});

// ---- mutants: a textual edit of the verifier source, run through the same suite; each must turn at least one check red ----
const MUTANTS = [
  ['verifier imports the derive script', (s) => `import './provider-nonowned-read-scan.mjs';\n${s}`, 'independence guard'],
  ['verifier trusts the claimed table as its own result', (s) => s.replace('const nonOwned = computeNonOwned(models, inp.owners, inp.service);', 'const nonOwned = { nonOwned: new Set(parseClaimTable(inp.claimText).map((r) => r.model)), unmapped: new Set(), owned: 0 };'), 'drift: equal count, one stale and one missing is NOT_MET'],
  ['off-by-one in the set difference', (s) => s.replace('const onlyA = [...a].filter((x) => !b.has(x)).sort();', 'const onlyA = [...a].filter((x) => !b.has(x)).sort().slice(1);'), 'drift: equal count, one stale and one missing is NOT_MET'],
  ['ignores the SHARED zone', (s) => s.replace('const zoneSet = new Set(zones);', "const zoneSet = new Set(zones.filter((z) => z !== 'SHARED'));"), 'reach: MARKETPLACE and SHARED zones, tests and unclassified skipped'],
  ['treats ALL-owned models as non-owned', (s) => s.replace("const ownedBy = new Set([service, 'ALL']);", 'const ownedBy = new Set([service]);'), 'aligned: recomputed set and digest'],
  ['counts spec files as reach', (s) => s.replace('if (isTestFile(f.path)) { skippedTests += 1; continue; }', ''), 'reach: MARKETPLACE and SHARED zones, tests and unclassified skipped'],
  ['accepts a same-family record', (s) => s.replace("if (fam === AUTHOR_FAMILY) return { ok: false, why: 'same family as the author' };", ''), 'verifier record: foreign family with matching digest'],
];

for (const [name, edit, expectRed] of MUTANTS) {
  test(`mutant turns the suite red: ${name}`, async () => {
    const mutated = edit(srcText);
    assert.notEqual(mutated, srcText, 'mutation anchor not found (the verifier changed; update the mutant)');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c4-mutant-'));
    const file = path.join(dir, 'mutant.mjs');
    fs.writeFileSync(file, mutated.replace(/^import \.\/provider[^\n]*\n/m, '').replace("import './provider-nonowned-read-scan.mjs';\n", ''));
    const mod = await import(pathToFileURL(file).href);
    const fails = runChecks(mod, mutated);
    assert.ok(fails.length > 0, 'mutant survived');
    assert.ok(fails.includes(expectRed), `expected "${expectRed}" red, got ${JSON.stringify(fails)}`);
  });
}

// ---- CLI ----
function cliFixture(claim) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c4-cli-'));
  const w = (p, t) => { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), t); return path.join(dir, p); };
  const a = {
    schema: w('schema.prisma', F.SCHEMA_ALIGNED), owners: w('owners.json', JSON.stringify(F.OWNERS)), claim: w('claim.md', claim),
    zones: w('zones.json', JSON.stringify({ modules: Object.fromEntries(Object.entries(F.DIR_ZONES).map(([k, z]) => [k, { zone: z }])) })),
    src: path.join(dir, 'src'), out: path.join(dir, 'out.json'),
  };
  for (const f of F.REACH_FILES) w(`src/${f.path}`, f.text);
  return a;
}
const run = (args) => spawnSync(process.execPath, [SRC, ...args], { encoding: 'utf8' });

test('CLI: aligned input exits 0, prints counts and digests only (no model names)', () => {
  const a = cliFixture(F.CLAIM_ALIGNED);
  const r = run(['--schema', a.schema, '--owners', a.owners, '--claimed', a.claim, '--src', a.src, '--zones', a.zones, '--json', a.out]);
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(fs.readFileSync(a.out, 'utf8'));
  assert.equal(j.criterion4, 'AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD');
  assert.equal(j.reach.nonOwnedReached, 3);
  for (const n of ['Patient', 'Surgery', 'Ledger', 'Newcomer', 'Booking']) assert.ok(!r.stdout.includes(n), `${n} leaked into stdout`);
  assert.ok(!/\bMET\b/.test(r.stdout.replace(/NOT_MET/g, '')), 'never prints MET');
});

test('CLI: drift exits 1 NOT_MET and --names lists only the differing models', () => {
  const a = cliFixture(F.CLAIM_DRIFT);
  const r = run(['--schema', a.schema, '--owners', a.owners, '--claimed', a.claim, '--names']);
  assert.equal(r.status, 1);
  const j = JSON.parse(r.stdout);
  assert.equal(j.criterion4, 'NOT_MET'); assert.deepEqual(j.names.recomputedOnly, ['Newcomer']); assert.deepEqual(j.names.claimedOnly, ['Moved']);
});

test('CLI: missing argument exits 2', () => assert.equal(run([]).status, 2));
