// Tests for the release/rollback matrix harness (W185). FIXTURE_TESTED only. Run: node --test scripts/release-rollback/rr.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMatrix, checkMatrix, parseEnv, diffEnv, unpinnedTags, composeFacts, buildG13Record } from './rr-lib.mjs';
import { checkMigrations } from '../failure-isolation/k-migration-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DRY = join(HERE, 'rr-dryrun.mjs');

test('matrix has exactly A..H and says the lettering is unconfirmed', () => {
  const m = loadMatrix();
  assert.deepEqual(checkMatrix(m), []);
  assert.equal(m.cases.map((c) => c.id).join(''), 'ABCDEFGH');
  const bad = structuredClone(m); bad.cases.pop();
  assert.ok(checkMatrix(bad).length > 0, 'a missing case must be reported');
  const claimed = structuredClone(m); claimed.definitionSource = 'confirmed';
  assert.ok(checkMatrix(claimed).some((e) => /not confirmed/i.test(e)), 'the matrix may not claim a confirmation nobody gave');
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
  cases: loadMatrix().cases.map((c) => ({ id: c.id, status: 'PASS', runUrl: 'https://github.com/mshall/kiorly-workspace/actions/runs/123', assertionsTotal: c.assertions.length, assertionsPassed: c.assertions.length })),
});

test('G13 record builder accepts only a complete, linked, all-pass window (synthetic fixture, never written to launch-gates/evidence)', () => {
  const ok = buildG13Record(base());
  assert.equal(ok.ok, true, ok.errors.join('; '));
  assert.equal(ok.record.kind, 'REAL_TEST');
  assert.equal(ok.record.gate, 'G13');
});

test('G13 record builder refuses missing case, BLOCKED, no run link, skipped, fingerprint garbage', () => {
  const r1 = base(); r1.cases.pop(); assert.match(buildG13Record(r1).errors.join(), /case H: no result/);
  const r2 = base(); r2.cases[1].status = 'BLOCKED'; assert.match(buildG13Record(r2).errors.join(), /case B: status BLOCKED/);
  const r3 = base(); r3.cases[2].runUrl = 'not a run'; assert.match(buildG13Record(r3).errors.join(), /case C: runUrl/);
  const r4 = base(); r4.cases[3].assertionsPassed -= 1; assert.match(buildG13Record(r4).errors.join(), /case D: all/);
  const r5 = base(); r5.cases[0].assertionsSkipped = 1; assert.equal(buildG13Record(r5).ok, false, 'a skipped step must not produce a record');
  const r6 = base(); r6.fingerprints = { fp: 'nope' }; assert.equal(buildG13Record(r6).ok, false);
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
