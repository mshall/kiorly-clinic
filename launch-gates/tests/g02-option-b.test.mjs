// G02 migration-ownership evidence (W344, founder decision 24 Dec 2026: Option B). Red first: before the validator knew about `migrationOwnership`, a G02 REAL_TEST record
// without it was accepted. Both accepted paths (OPTION_B_IMMUTABLE_HISTORY and VALIDATED_TRANSITION) need the SAME verification evidence; only the artifact handling differs.
// Nothing here sets a gate or the provider's migrationTransitionValidated flag: the evaluator only accepts or refuses a record that a human-run drill produced.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateEvidenceRecord, HANDLERS, G02_MIGRATION_OWNERSHIP_PATHS } from '../tools/collect-facts.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const sha = (c) => c.repeat(40), fp = (c) => `sha256:${c.repeat(64)}`;
const link = (n) => `https://example.invalid/runs/${n}`;
const ver = (n) => ({ marketplace: { ok: true, link: link(`${n}m`) }, provider: { ok: true, link: link(`${n}p`) } });
const base = (mo) => ({ gate: 'G02', level: 'E2E_VERIFIED', kind: 'REAL_TEST', environment: 'aws-test', executedAtUtc: '2026-12-25T10:00:00Z', validUntilUtc: '2026-12-27T10:00:00Z',
  shaSet: { 'kiorly-provider-services': sha('a'), 'kiorly-marketplace': sha('b') }, fingerprints: { migrations: fp('4') }, contractVersions: { '@kiorly/contracts': '2.0.1' }, runtimeVersions: { x: {} },
  testResults: { total: 12, passed: 12, failed: 0, skipped: 0 }, artifactLink: link('r'), reviewer: 'independent-reviewer', owner: 'agent-owner', migrationOwnership: mo });
const common = () => ({ singleOwner: { providerMigrationsExecutedOnlyByProvider: true, marketplaceExecutesProviderMigrations: false, twoOwnersOnOneDatabase: 0, providerIndependentOfMarketplaceMigrationExecution: true, link: link('own') },
  crossProductSchemaWrites: 0, bootstrap: ver('b'), upgrade: ver('u') });
const optionB = (o = {}) => ({ path: 'OPTION_B_IMMUTABLE_HISTORY', founderDecisionRef: 'G02-OPTION-B founder decision 2026-12-24', migrationTransitionValidated: false,
  artifactRecord: { repository: 'kiorly-provider-services', path: 'scripts/ratchet/historical-migration-artifacts.json', sha256: 'c'.repeat(64), artifactCount: 4, guardRunUrl: link('g'), guardRunSha: sha('a'), marketplaceGuardRunUrl: link('mg'), marketplaceGuardRunSha: sha('b') },
  ...common(), ...o });
const transition = (o = {}) => ({ path: 'VALIDATED_TRANSITION', migrationTransitionValidated: true, ...common(), ...o });
const errs = (mo, gate = 'G02') => validateEvidenceRecord({ ...base(mo), gate }, gate);

test('a complete Option B record is accepted, and so is a complete validated-transition record (equivalent evidence)', () => {
  assert.deepEqual(errs(optionB()), []);
  assert.deepEqual(errs(transition()), []);
});
test('RED FIRST: a G02 record without migrationOwnership is refused (it used to be accepted)', () => {
  const r = base(undefined); delete r.migrationOwnership;
  assert.ok(validateEvidenceRecord(r, 'G02').some((e) => /migrationOwnership/.test(e)));
  assert.ok(errs('OPTION_B_IMMUTABLE_HISTORY').length > 0);
  assert.ok(errs({}).length > 0);
});
test('other gates are unaffected by the G02 rule', () => {
  const r = base(undefined); delete r.migrationOwnership; r.gate = 'G09';
  assert.deepEqual(validateEvidenceRecord(r, 'G09'), []);
});
test('the accepted paths are exactly the two named ones; anything else is refused', () => {
  assert.deepEqual(Object.keys(G02_MIGRATION_OWNERSHIP_PATHS).sort(), ['OPTION_B_IMMUTABLE_HISTORY', 'VALIDATED_TRANSITION']);
  assert.ok(errs(optionB({ path: 'OPTION_C' })).length > 0);
  assert.ok(errs(optionB({ path: 'option_b_immutable_history' })).length > 0);
});
test('Option B never carries a validated transition, and a transition record must carry one (the flag is never inferred)', () => {
  assert.ok(errs(optionB({ migrationTransitionValidated: true })).some((e) => /migrationTransitionValidated/.test(e)));
  assert.ok(errs(optionB({ migrationTransitionValidated: undefined })).length > 0);
  assert.ok(errs(transition({ migrationTransitionValidated: false })).some((e) => /migrationTransitionValidated/.test(e)));
  assert.ok(errs(transition({ migrationTransitionValidated: 'true' })).length > 0);
});
test('every verification item is required on both paths: single owner, no cross-product schema writes, bootstrap and upgrade for BOTH products', () => {
  for (const make of [optionB, transition]) {
    for (const [name, bad] of Object.entries({
      'two owners on one database': { singleOwner: { ...common().singleOwner, twoOwnersOnOneDatabase: 1 } },
      'marketplace executes provider migrations': { singleOwner: { ...common().singleOwner, marketplaceExecutesProviderMigrations: true } },
      'provider depends on marketplace migration execution': { singleOwner: { ...common().singleOwner, providerIndependentOfMarketplaceMigrationExecution: false } },
      'provider migrations not only provider-executed': { singleOwner: { ...common().singleOwner, providerMigrationsExecutedOnlyByProvider: false } },
      'single owner without evidence link': { singleOwner: { ...common().singleOwner, link: 'file:///x' } },
      'cross-product schema writes': { crossProductSchemaWrites: 3 },
      'cross-product schema writes unmeasured': { crossProductSchemaWrites: undefined },
      'marketplace bootstrap failed': { bootstrap: { ...ver('b'), marketplace: { ok: false, link: link('x') } } },
      'provider bootstrap missing': { bootstrap: { marketplace: ver('b').marketplace } },
      'marketplace upgrade not verified': { upgrade: { provider: ver('u').provider } },
      'provider upgrade without link': { upgrade: { ...ver('u'), provider: { ok: true } } },
    })) assert.ok(errs(make(bad)).length > 0, `${make.name}: ${name}`);
  }
});
test('Option B needs the exact record, four artifacts, and green guard runs on the exact heads recorded in the shaSet', () => {
  const ar = optionB().artifactRecord;
  for (const [name, bad] of Object.entries({
    'artifact count 3': { ...ar, artifactCount: 3 }, 'artifact count 5': { ...ar, artifactCount: 5 }, 'wrong repository': { ...ar, repository: 'kiorly-marketplace' }, 'wrong path': { ...ar, path: 'x.json' },
    'bad record digest': { ...ar, sha256: 'abc' }, 'guard run not https': { ...ar, guardRunUrl: 'run-1' }, 'guard run on another head': { ...ar, guardRunSha: sha('d') },
    'marketplace guard run on another head': { ...ar, marketplaceGuardRunSha: sha('d') }, 'no marketplace guard run': { ...ar, marketplaceGuardRunUrl: undefined },
  })) assert.ok(errs(optionB({ artifactRecord: bad })).length > 0, name);
  assert.ok(errs(optionB({ artifactRecord: undefined })).length > 0);
  assert.ok(errs(optionB({ founderDecisionRef: '' })).length > 0);
});
test('the evidence probe handler refuses an incomplete G02 file and accepts a complete one (collector path, real file)', () => {
  const root = mkdtempSync(join(tmpdir(), 'g02-')); mkdirSync(join(root, 'launch-gates/evidence'), { recursive: true });
  const f = join(root, 'launch-gates/evidence/G02.json');
  const r = base(undefined); delete r.migrationOwnership; writeFileSync(f, JSON.stringify(r));
  const bad = HANDLERS.evidence({ gate: 'G02' }, { root }); assert.equal(bad.ok, false); assert.match(bad.error, /migrationOwnership/);
  writeFileSync(f, JSON.stringify(base(optionB()))); assert.equal(HANDLERS.evidence({ gate: 'G02' }, { root }).ok, true);
});
test('gate-probes.json names the same two accepted paths and states that nothing here sets the gate or the flag', () => {
  const probes = JSON.parse(readFileSync(join(HERE, '..', 'gate-probes.json'), 'utf8'));
  const d = probes.gates.G02.migrationOwnership;
  assert.deepEqual([...d.acceptedPaths].sort(), Object.keys(G02_MIGRATION_OWNERSHIP_PATHS).sort());
  assert.equal(d.setsGate, false); assert.equal(d.setsMigrationTransitionValidated, false);
  assert.ok(Array.isArray(d.requiredEvidence) && d.requiredEvidence.length >= 5);
});
