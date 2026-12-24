// Tests for the release/rollback matrix harness (W185). FIXTURE_TESTED only. Run: node --test scripts/release-rollback/rr.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMatrix, checkMatrix, VERIFICATION_KEYS, parseEnv, diffEnv, unpinnedTags, composeFacts, buildG13Record } from './rr-lib.mjs';
import { checkMigrations } from '../failure-isolation/k-migration-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DRY = join(HERE, 'rr-dryrun.mjs');

test('matrix has exactly A..H in the founder lettering (D-P) and says it is confirmed by the founder', () => {
  const m = loadMatrix();
  assert.deepEqual(checkMatrix(m), []);
  assert.equal(m.cases.map((c) => c.id).join(''), 'ABCDEFGH');
  assert.match(m.definitionSource, /confirmed by the founder, D-P, 24 Dec 2026/i);
  const bad = structuredClone(m); bad.cases.pop();
  assert.ok(checkMatrix(bad).length > 0, 'a missing case must be reported');
  const derived = structuredClone(m); derived.definitionSource = 'derived by W185';
  assert.ok(checkMatrix(derived).some((e) => /confirmed by the founder/i.test(e)), 'the matrix must carry the founder confirmation text');
  const stale = structuredClone(m); stale.definitionSource += ' The lettering is NOT confirmed.';
  assert.ok(checkMatrix(stale).some((e) => /still says/.test(e)), 'a stale unconfirmed claim is refused');
});

test('every letter carries the founder case text; a swap or a W185 letter is caught', () => {
  const m = loadMatrix();
  const want = { A: /upgrade Marketplace/i, B: /upgrade Provider/i, C: /rollback Marketplace/i, D: /rollback Provider/i, E: /shared packages/i, F: /Business product.*Marketplace is unavailable/i, G: /database change/i, H: /failed deployment/i };
  for (const c of m.cases) assert.match(c.founderText, want[c.id], `case ${c.id}`);
  const sw = structuredClone(m); [sw.cases[4].founderText, sw.cases[5].founderText] = [sw.cases[5].founderText, sw.cases[4].founderText];
  assert.ok(checkMatrix(sw).some((e) => /E: founderText does not match/.test(e)), 're-lettering drift must be reported');
});

test('every case has the seven verification points as explicit fields; a missing one is reported', () => {
  const m = loadMatrix();
  assert.deepEqual([...VERIFICATION_KEYS].sort(), ['artifactIdentity', 'criticalJourneys', 'dataIntegrity', 'noDeploymentCoupling', 'oppositeServiceUnchanged', 'recoveryDuration', 'supportedCompatibility']);
  for (const c of m.cases) for (const k of VERIFICATION_KEYS) assert.ok(c.verification[k], `${c.id}.${k}`);
  const bad = structuredClone(m); delete bad.cases[2].verification.dataIntegrity;
  assert.match(checkMatrix(bad).join(), /C: verification.dataIntegrity missing/);
  const na = structuredClone(m); na.cases[0].verification.oppositeServiceUnchanged = { applies: false };
  assert.match(checkMatrix(na).join(), /A: verification.oppositeServiceUnchanged not applicable needs a stated reason/);
});

test('W185 checks are kept as named extras and blockers are mapped to cases', () => {
  const m = loadMatrix();
  assert.deepEqual(m.extras.map((x) => x.id), ['A-x1', 'B-x1', 'E-x1', 'H-x1']);
  const noX = structuredClone(m); noX.extras = noX.extras.filter((x) => x.id !== 'E-x1');
  assert.match(checkMatrix(noX).join(), /W185 extra E-x1 must be kept/);
  const byCase = Object.fromEntries(m.cases.map((c) => [c.id, c.blockedBy]));
  assert.deepEqual(byCase.A, []); assert.ok(byCase.B.includes('B7')); assert.ok(byCase.D.includes('R-G1')); assert.ok(byCase.F.includes('S0-STOP'));
  for (const id of ['B7', 'R-G1', 'S0-STOP']) assert.equal(m.blockers[id].status, 'FIX_MERGED_UNVERIFIED_ON_TEST', `${id}: merged fix, never verified without a TEST window`);
  assert.match(m.blockers.B7.state, /d6748160/); assert.match(m.blockers['R-G1'].state, /97a36205/); assert.match(m.blockers['S0-STOP'].state, /2080f55d/);
  // W262: SMOKE-S0 (workspace #563), S0-JOURNEY (Clinic #544) and the R3 migrate step (provider-services #113) are merged; B6 (shared database ledger) stays OPEN
  for (const id of ['SMOKE-S0', 'S0-JOURNEY', 'R3-MIGRATION-OWNER']) assert.equal(m.blockers[id].status, 'FIX_MERGED_UNVERIFIED_ON_TEST', `${id}: merged, never verified without a TEST window`);
  assert.match(m.blockers['SMOKE-S0'].state, /684958ef/); assert.match(m.blockers['S0-JOURNEY'].state, /65d3b29a/); assert.match(m.blockers['R3-MIGRATION-OWNER'].state, /64653664/);
  for (const id of ['SMOKE-S0', 'S0-JOURNEY', 'R3-MIGRATION-OWNER']) assert.ok(m.blockers[id].fixPrs.length > 0, `${id}: fixPrs cite the merged PR`);
  assert.equal(m.blockers.B6.status, 'OPEN'); assert.match(m.blockers.B6.state, /1b89f4f9/); assert.match(m.blockers.B6.state, /does NOT split the database/); // W263: the release ledger is merged, the database is not split, so B6 stays OPEN
  assert.ok(byCase.F.includes('SMOKE-S0') && byCase.F.includes('S0-JOURNEY') && byCase.G.includes('R3-MIGRATION-OWNER'));
  const verified = structuredClone(m); verified.blockers.B7.status = 'VERIFIED';
  assert.match(checkMatrix(verified).join(), /blocker B7: status must be one of/);
  const unknown = structuredClone(m); unknown.cases[0].blockedBy = ['B99'];
  assert.match(checkMatrix(unknown).join(), /B99 is not in the blockers registry/);
});

test('env diff and pinning', () => {
  const a = parseEnv('PLATFORM_TAG=aaaaaaa\nPLATFORM_PROVIDER_TAG=aaaaaaa-provider\nKX_ENV=test\n');
  const b = parseEnv('PLATFORM_TAG=bbbbbbb\nPLATFORM_PROVIDER_TAG=aaaaaaa-provider\nKX_ENV=test\n');
  assert.deepEqual(diffEnv(a, b), ['PLATFORM_TAG']);
  assert.deepEqual(unpinnedTags(a), []);
  assert.deepEqual(unpinnedTags({ PLATFORM_TAG: 'latest' }), ['PLATFORM_TAG=latest']);
  assert.deepEqual(unpinnedTags({ LAB_API_TAG: '' }), ['LAB_API_TAG=']);
  assert.deepEqual(unpinnedTags({ PASSPORT_TAG: 'main' }), ['PASSPORT_TAG=main']);
});

test('compose facts: tag keys, provider wait, migrate-on-boot', () => {
  const y = [
    'services:', '  platform-api:', '    image: ${KX_REGISTRY}/platform:${PLATFORM_TAG}', '    environment: { PRISMA_MIGRATE_ON_BOOT: "true" }',
    '  platform-provider:', '    image: ${KX_REGISTRY}/platform:${PLATFORM_PROVIDER_TAG:-unset}', '    environment: { PRISMA_MIGRATE_ON_BOOT: "false" }', '    depends_on:', '      platform-api: { condition: service_healthy }', '    healthcheck:', '      test: x',
  ].join('\n');
  const f = composeFacts(y);
  assert.equal(f.marketplaceTagKey, 'PLATFORM_TAG'); assert.equal(f.providerTagKey, 'PLATFORM_PROVIDER_TAG');
  assert.deepEqual(f.providerDependsOn, ['platform-api']);
  assert.equal(f.marketplaceMigrateOnBoot, 'true'); assert.equal(f.providerMigrateOnBoot, 'false');
  assert.deepEqual(composeFacts(y.replace(/depends_on:\n.*\n/, '')).providerDependsOn, []);
});

test('migration rules reused from AH-F1 K: additive passes, drop/modify fails', () => {
  assert.equal(checkMigrations([{ status: 'A', path: 'm/1/migration.sql', content: 'ALTER TABLE t ADD COLUMN c TEXT;' }]).additive, true);
  assert.equal(checkMigrations([{ status: 'A', path: 'm/2/migration.sql', content: 'ALTER TABLE t DROP COLUMN c;' }]).additive, false);
  assert.equal(checkMigrations([{ status: 'M', path: 'm/1/migration.sql' }]).additive, false);
});

const base = () => ({
  environment: 'aws-test', executedAtUtc: '2026-12-26T10:00:00Z', validUntilUtc: '2026-12-27T10:00:00Z',
  shaSet: { 'kiorly-marketplace': 'a'.repeat(40), 'kiorly-provider-services': 'b'.repeat(40) },
  fingerprints: { fp: 'sha256:' + 'c'.repeat(64) }, contractVersions: { contracts: '2.0.1' }, runtimeVersions: { node: '24' },
  artifactLink: 'https://github.com/mshall/kiorly-clinic/actions/runs/1', reviewer: 'independent-reviewer', owner: 'release lane',
  cases: loadMatrix().cases.map((c) => ({ id: c.id, status: 'PASS', runUrl: 'https://github.com/mshall/kiorly-workspace/actions/runs/123', assertionsTotal: c.assertions.length, assertionsPassed: c.assertions.length, verification: Object.fromEntries(VERIFICATION_KEYS.map((k) => [k, k === 'oppositeServiceUnchanged' && c.verification[k].applies === false ? { status: 'NOT_APPLICABLE', evidence: 'synthetic fixture, not applicable' } : { status: 'PASS', evidence: 'synthetic fixture evidence', ...(k === 'recoveryDuration' ? { seconds: 42 } : {}) }])) })),
  extras: (loadMatrix().extras ?? []).map((x) => ({ id: x.id, status: 'PASS', runUrl: 'https://github.com/mshall/kiorly-workspace/actions/runs/124', assertionsTotal: x.assertions.length, assertionsPassed: x.assertions.length })),
});

test('G13 record builder accepts only a complete, linked, all-pass window (synthetic fixture, never written to launch-gates/evidence)', () => {
  const ok = buildG13Record(base());
  assert.equal(ok.ok, true, ok.errors.join('; '));
  assert.equal(ok.record.kind, 'REAL_TEST');
  assert.equal(ok.record.gate, 'G13');
});

test('G13 record builder refuses missing case, BLOCKED, no run link, skipped, fingerprint garbage', () => {
  const r1 = base(); r1.cases.pop(); assert.match(buildG13Record(r1).errors.join(), /case H: no result/);
  const rx = base(); rx.extras = rx.extras.filter((x) => x.id !== 'H-x1'); assert.match(buildG13Record(rx).errors.join(), /extra H-x1: no result/);
  const r2 = base(); r2.cases[1].status = 'BLOCKED'; assert.match(buildG13Record(r2).errors.join(), /case B: status BLOCKED/);
  const r3 = base(); r3.cases[2].runUrl = 'not a run'; assert.match(buildG13Record(r3).errors.join(), /case C: runUrl/);
  const r4 = base(); r4.cases[3].assertionsPassed -= 1; assert.match(buildG13Record(r4).errors.join(), /case D: all/);
  const r5 = base(); r5.cases[0].assertionsSkipped = 1; assert.equal(buildG13Record(r5).ok, false, 'a skipped step must not produce a record');
  const r6 = base(); r6.fingerprints = { fp: 'nope' }; assert.equal(buildG13Record(r6).ok, false);
});

test('G13 record builder requires all seven verification points per case, with evidence and a measured recovery duration', () => {
  const v1 = base(); delete v1.cases[0].verification.dataIntegrity; assert.match(buildG13Record(v1).errors.join(), /case A: verification.dataIntegrity not recorded/);
  const v2 = base(); v2.cases[0].verification.oppositeServiceUnchanged.status = 'NOT_APPLICABLE'; assert.match(buildG13Record(v2).errors.join(), /case A: verification.oppositeServiceUnchanged may not be NOT_APPLICABLE/);
  const v3 = base(); v3.cases[1].verification.recoveryDuration.seconds = undefined; assert.match(buildG13Record(v3).errors.join(), /case B: verification.recoveryDuration.seconds/);
  const v4 = base(); v4.cases[2].verification.criticalJourneys.status = 'FAIL'; assert.match(buildG13Record(v4).errors.join(), /case C: verification.criticalJourneys status FAIL/);
  const v5 = base(); v5.cases[3].verification.artifactIdentity.evidence = ''; assert.match(buildG13Record(v5).errors.join(), /case D: verification.artifactIdentity needs evidence/);
  const v6 = base(); v6.extras[0].status = 'BLOCKED'; assert.match(buildG13Record(v6).errors.join(), /extra A-x1: status BLOCKED/);
  const g = loadMatrix().cases.find((c) => c.verification.oppositeServiceUnchanged.applies === false);
  assert.equal(g.id, 'G', 'only G may declare the opposite-service point not applicable, with a reason');
});

test('dry-run without a workspace reports SKIPPED (UNVERIFIED), never PASS, and does not touch the network', () => {
  const r = spawnSync('node', [DRY], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /SKIPPED +\[A\]/);
  assert.doesNotMatch(r.stdout, /PASS +\[A\]/);
});

test('dry-run FAILS a deploy script that moves every tag at once (negative control, the check detects coupling)', () => {
  const root = mkdtempSync(join(tmpdir(), 'rr-neg-'));
  try {
    const d = join(root, 'infra/tofu/deploy/scripts'); mkdirSync(d, { recursive: true });
    const stub = '#!/usr/bin/env bash\nset -e\nenv_id="$1"; shift; v=""\nwhile [ $# -gt 0 ]; do case "$1" in --tag) v="${2#*=}"; shift 2;; *) shift;; esac; done\nmkdir -p "$RR_FAKE_S3/releases/current"\nfor k in PLATFORM_TAG PLATFORM_PROVIDER_TAG PASSPORT_TAG PHARMACY_API_TAG LAB_API_TAG; do echo "$k=${v%-provider}"; done > "$RR_FAKE_S3/releases/current/release.env"\n';
    writeFileSync(join(d, 'deploy.sh'), stub); chmodSync(join(d, 'deploy.sh'), 0o755);
    const r = spawnSync('node', [DRY, '--workspace', root], { encoding: 'utf8', env: { PATH: process.env.PATH } });
    assert.equal(r.status, 1, 'a leaky release script must fail the dry-run');
    assert.match(r.stdout, /FAIL +\[A\]/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('shims refuse to run outside the harness and reject unknown aws calls', () => {
  const aws = join(HERE, 'shim/aws');
  assert.notEqual(spawnSync('bash', [aws, 's3', 'ls'], { env: { PATH: process.env.PATH } }).status, 0);
  const root = mkdtempSync(join(tmpdir(), 'rr-shim-'));
  try {
    const r = spawnSync('bash', [aws, 'ec2', 'terminate-instances'], { env: { PATH: process.env.PATH, RR_FAKE_S3: root }, encoding: 'utf8' });
    assert.equal(r.status, 90); assert.match(r.stderr, /unsupported aws call/);
    assert.equal(existsSync(join(root, '.calls')), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the real TEST Provider build tag form <sha>-provider-svc is a pinned tag (W263); floating names still are not', async () => {
  const { PINNED_TAG } = await import('./rr-lib.mjs');
  for (const t of ['abcdef12-provider-svc', 'abcdef1', 'abcdef1-provider', 'abcdef12-marketplace']) assert.ok(PINNED_TAG.test(t), t);
  for (const t of ['latest', 'main', 'abcdef12-provider-svc-x', '', 'ABCDEF12-provider-svc']) assert.ok(!PINNED_TAG.test(t), t);
});
