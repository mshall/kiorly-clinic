// Q-375 (C13): static guard and FIXTURE tests for the additive read-only `uploads` view of the
// TEST `kiorly-test-db-split-read` SSM document. Pure file reads plus a local stub `aws`; no AWS,
// no S3 request, no tofu, no SSM, no database, no network. The view may only call ListObjectsV2
// (metadata: key, LastModified, size) and must never download an object.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const rolesDir = join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles');
const tf = readFileSync(join(rolesDir, 'dbsplit.tf'), 'utf8');
const readme = readFileSync(join(rolesDir, 'README.md'), 'utf8');

function readDocBlock() {
  const m = tf.match(/resource "aws_ssm_document" "db_split_read" \{([\s\S]*?)\n\}/);
  assert.ok(m, 'db_split_read resource must exist');
  return m[1];
}

function extractReadScript() {
  const start = tf.indexOf('split_read_script = <<-SH');
  assert.notEqual(start, -1, 'split_read_script heredoc must exist');
  const rest = tf.slice(start).split('\n').slice(1);
  const end = rest.findIndex((l) => l.trim() === 'SH');
  assert.notEqual(end, -1, 'split_read_script heredoc must terminate');
  return rest.slice(0, end).join('\n');
}

function uploadsBranch() {
  const script = extractReadScript();
  const start = script.indexOf('\n      uploads)');
  assert.notEqual(start, -1, 'uploads branch must exist in split_read_script');
  const next = script.indexOf('\n      *) echo "unknown view"', start);
  assert.notEqual(next, -1, 'unknown-view fallthrough must follow uploads branch');
  return script.slice(start, next);
}

const STUB_AWS = [
  '#!/usr/bin/env bash',
  'set -u',
  'printf "%s\\n" "$*" >> "$AWS_CALLS"',
  'prefix=""',
  'prev=""',
  'for a in "$@"; do',
  '  if [ "$prev" = "--prefix" ]; then prefix="$a"; fi',
  '  prev="$a"',
  'done',
  'case "$prefix" in',
  '  dumps/test/kiorly_provider/) cat "$FAKE_AWS_DIR/provider.json";;',
  '  dumps/test/kiorly_marketplace/) cat "$FAKE_AWS_DIR/marketplace.json";;',
  '  dumps/test/platform/) cat "$FAKE_AWS_DIR/platform.json";;',
  '  dumps/test/faildb/) echo "An error occurred (AccessDenied) when calling the ListObjectsV2 operation" >&2; exit 255;;',
  '  dumps/test/truncatedb/) cat "$FAKE_AWS_DIR/truncated.json";;',
  '  *) cat "$FAKE_AWS_DIR/empty.json";;',
  'esac',
  '',
].join('\n');
const STUB_DOCKER = ['#!/usr/bin/env bash', 'echo "CONTAINER ID IMAGE COMMAND CREATED STATUS PORTS NAMES"', 'echo "abc123 image cmd now Up 1h 5432/tcp kx-test-postgres-1"', 'exit 0', ''].join('\n');

const FIXTURES = {
  'provider.json': JSON.stringify({
    IsTruncated: false,
    Contents: [
      { Key: 'dumps/test/kiorly_provider/2026-12-27.sql.gz', LastModified: '2026-12-27T01:36:12+00:00', Size: 369, ETag: '"a"' },
      { Key: 'dumps/test/kiorly_provider/2026-12-28.sql.gz', LastModified: '2026-12-28T01:35:44+00:00', Size: 1024, ETag: '"b"' },
    ],
  }),
  'marketplace.json': JSON.stringify({ IsTruncated: false, Contents: null }),
  'platform.json': JSON.stringify({
    IsTruncated: false,
    Contents: [{ Key: 'dumps/test/platform/2026-12-28.sql.gz', LastModified: '2026-12-28T01:34:00+00:00', Size: 5242880, ETag: '"c"' }],
  }),
  'truncated.json': JSON.stringify({
    IsTruncated: true,
    Contents: [{ Key: 'dumps/test/truncatedb/2026-12-28.sql.gz', LastModified: '2026-12-28T01:35:00+00:00', Size: 10 }],
  }),
  'empty.json': JSON.stringify({ IsTruncated: false, Contents: [] }),
};

function runView(hostEnv, view = 'uploads', name = 'kiorly_provider') {
  const dir = mkdtempSync(join(tmpdir(), 'q375-'));
  try {
    const bin = join(dir, 'bin');
    const fixtures = join(dir, 'fixtures');
    mkdirSync(bin);
    mkdirSync(fixtures);
    for (const [f, body] of Object.entries(FIXTURES)) writeFileSync(join(fixtures, f), body);
    writeFileSync(join(bin, 'aws'), STUB_AWS);
    writeFileSync(join(bin, 'docker'), STUB_DOCKER);
    chmodSync(join(bin, 'aws'), 0o755);
    chmodSync(join(bin, 'docker'), 0o755);
    const hostEnvPath = join(dir, 'host.env');
    writeFileSync(hostEnvPath, hostEnv);
    const script = extractReadScript()
      .replaceAll('{{view}}', view)
      .replaceAll('{{name}}', name)
      .replaceAll('/etc/kx/host.env', hostEnvPath);
    const scriptPath = join(dir, 'read.sh');
    writeFileSync(scriptPath, script);
    const calls = join(dir, 'aws.calls');
    const r = spawnSync('bash', [scriptPath], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_AWS_DIR: fixtures, AWS_CALLS: calls },
    });
    let awsCalls = [];
    try { awsCalls = readFileSync(calls, 'utf8').trim().split('\n').filter(Boolean); } catch { /* no calls */ }
    return { status: r.status, stdout: r.stdout, stderr: r.stderr, awsCalls };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const FULL_ENV = 'KX_ENV="test"\nKX_BACKUP_BUCKET="example-test-backups"\nKX_DATABASES="platform kiorly_provider kiorly_marketplace"\nKX_DB_MODE="host"\n';

test('read document text: allowedPattern accepts uploads and keeps every existing view, default unchanged', () => {
  const block = readDocBlock();
  const pat = block.match(/view = \{ type = "String",[^}]*allowedPattern = "([^"]+)"/);
  assert.ok(pat, 'view parameter must keep its allowedPattern');
  const re = new RegExp(pat[1]);
  for (const v of ['dbs', 'hostlist', 'catalog', 'privs', 'empty', 'secretkey', 'scripts', 'backup', 'dumpcheck', 'platformhash', 'flagenv', 'registration', 'provsnap', 'growthcheck', 'uploads']) {
    assert.equal(re.test(v), true, `view ${v} must stay allowed`);
  }
  for (const bad of ['get', 'download', 'uploads2', 'UPLOADS', '']) assert.equal(re.test(bad), false, `view ${bad} must be refused`);
  assert.match(block, /default = "dbs"/);
  assert.match(block, /name = \{ type = "String"[^}]*allowedPattern = local\.split_read_names_pattern/, "read name allowlist is split_read_names_pattern (Q-360 widened read allowlist; write docs keep split_names_pattern)");
  assert.match(tf, /split_names_pattern = "\^\(kiorly_provider\|kiorly_marketplace\|kiorly_platform\)\$"/);
  assert.match(block, /runCommand = split\("\\n", trimspace\(local\.split_read_script\)\)/);
});

test('uploads branch: ListObjectsV2 metadata only, per KX_DATABASES prefix, no download or object read', () => {
  const b = uploadsBranch();
  assert.match(b, /F=\/etc\/kx\/host\.env/);
  assert.match(b, /\. "\$F"/);
  assert.match(b, /for db in \$KX_DATABASES/);
  assert.match(b, /aws s3api list-objects-v2 --bucket "\$KX_BACKUP_BUCKET" --prefix "dumps\/\$KX_ENV\/\$db\/" --output json/);
  assert.match(b, /objects=/);
  assert.match(b, /last_upload=/);
  assert.match(b, /IsTruncated/);
  assert.match(b, /list_failed/);
  assert.match(b, /parse_failed/);
  assert.match(b, /list_truncated/);
  assert.match(b, /exit 5/);
  // No data-plane call may appear anywhere in the branch.
  assert.doesNotMatch(b, /s3api\s+(get-object|select-object-content|restore-object)|aws\s+s3\s+(cp|sync|mv|presign|restore-object)|GetObject|ListObjectVersions|download|gunzip|pg_restore/i);
  // Terraform would interpolate ${...} or %{...} in this heredoc: the read script must contain none.
  assert.equal(extractReadScript().includes('${'), false, 'read script must not contain Terraform interpolation');
  assert.equal(extractReadScript().includes('%{'), false, 'read script must not contain Terraform template directives');
});

test('docs: README records the uploads view and its read-only metadata contract', () => {
  assert.match(readme, /T-08 addition \(Q-375[^\n]*view `uploads`[^\n]*list-objects-v2[^\n]*never downloads/i);
});

test('fixture: prints count and last upload time per database, Provider and Marketplace included', () => {
  const r = runView(FULL_ENV);
  assert.equal(r.status, 0, `expected exit 0, got ${r.status}; stderr=${r.stderr}; stdout=${r.stdout}`);
  const lines = r.stdout.trim().split('\n');
  assert.deepEqual(lines, [
    'db=platform objects=1 last_upload=2026-12-28T01:34:00+00:00 newest_key=dumps/test/platform/2026-12-28.sql.gz newest_bytes=5242880 truncated=false',
    'db=kiorly_provider objects=2 last_upload=2026-12-28T01:35:44+00:00 newest_key=dumps/test/kiorly_provider/2026-12-28.sql.gz newest_bytes=1024 truncated=false',
    'db=kiorly_marketplace objects=0 last_upload=none newest_key=none newest_bytes=0 truncated=false',
  ]);
  // Exactly one metadata listing per database, with the allowlisted bucket and env/db prefix.
  assert.deepEqual(r.awsCalls, [
    's3api list-objects-v2 --bucket example-test-backups --prefix dumps/test/platform/ --output json',
    's3api list-objects-v2 --bucket example-test-backups --prefix dumps/test/kiorly_provider/ --output json',
    's3api list-objects-v2 --bucket example-test-backups --prefix dumps/test/kiorly_marketplace/ --output json',
  ]);
  for (const call of r.awsCalls) assert.doesNotMatch(call, /get-object|s3 cp|download|select-object/i);
});

test('fixture: a failed listing prints error= and exits nonzero, other databases still reported', () => {
  const r = runView('KX_ENV="test"\nKX_BACKUP_BUCKET="example-test-backups"\nKX_DATABASES="platform faildb kiorly_marketplace"\n');
  assert.equal(r.status, 5);
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^db=platform objects=1 last_upload=2026-12-28T01:34:00\+00:00 /);
  assert.equal(lines[1], 'db=faildb objects=unknown last_upload=unknown error=list_failed');
  assert.match(lines[2], /^db=kiorly_marketplace objects=0 last_upload=none /);
});

test('fixture: a truncated listing is never reported as a count', () => {
  const r = runView('KX_ENV="test"\nKX_BACKUP_BUCKET="example-test-backups"\nKX_DATABASES="truncatedb platform"\n');
  assert.equal(r.status, 5);
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines[0], 'db=truncatedb objects=unknown last_upload=unknown error=list_truncated');
  assert.match(lines[1], /^db=platform objects=1 /);
});

test('fixture: malformed AWS JSON fails closed with parse_failed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'q375-badjson-'));
  try {
    // Same harness, but the provider fixture is not JSON.
    const bin = join(dir, 'bin');
    const fixtures = join(dir, 'fixtures');
    mkdirSync(bin); mkdirSync(fixtures);
    for (const [f, body] of Object.entries(FIXTURES)) writeFileSync(join(fixtures, f), f === 'provider.json' ? 'not-json' : body);
    writeFileSync(join(bin, 'aws'), STUB_AWS); writeFileSync(join(bin, 'docker'), STUB_DOCKER);
    chmodSync(join(bin, 'aws'), 0o755); chmodSync(join(bin, 'docker'), 0o755);
    const hostEnvPath = join(dir, 'host.env');
    writeFileSync(hostEnvPath, 'KX_ENV="test"\nKX_BACKUP_BUCKET="example-test-backups"\nKX_DATABASES="kiorly_provider platform"\n');
    const script = extractReadScript().replaceAll('{{view}}', 'uploads').replaceAll('{{name}}', 'kiorly_provider').replaceAll('/etc/kx/host.env', hostEnvPath);
    writeFileSync(join(dir, 'read.sh'), script);
    const r = spawnSync('bash', [join(dir, 'read.sh')], { encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_AWS_DIR: fixtures, AWS_CALLS: join(dir, 'aws.calls') } });
    assert.equal(r.status, 5);
    const lines = r.stdout.trim().split('\n');
    assert.equal(lines[0], 'db=kiorly_provider objects=unknown last_upload=unknown error=parse_failed');
    assert.match(lines[1], /^db=platform objects=1 /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fixture: missing or unexpected configuration refuses before any AWS call', () => {
  const noBucket = runView('KX_ENV="test"\nKX_DATABASES="platform"\n');
  assert.equal(noBucket.status, 4);
  assert.match(noBucket.stdout, /^uploads_error=KX_BACKUP_BUCKET missing_or_not_once\n$/);
  assert.deepEqual(noBucket.awsCalls, []);

  const badEnv = runView('KX_ENV="test/../x"\nKX_BACKUP_BUCKET="example-test-backups"\nKX_DATABASES="platform"\n');
  assert.equal(badEnv.status, 4);
  assert.match(badEnv.stdout, /^uploads_error=env_name_unexpected\n$/);
  assert.deepEqual(badEnv.awsCalls, []);

  const noDbs = runView('KX_ENV="test"\nKX_BACKUP_BUCKET="example-test-backups"\nKX_DATABASES=""\n');
  assert.equal(noDbs.status, 5);
  assert.match(noDbs.stdout, /^uploads_error=no_databases\n$/);
  assert.deepEqual(noDbs.awsCalls, []);

  const badDb = runView('KX_ENV="test"\nKX_BACKUP_BUCKET="example-test-backups"\nKX_DATABASES="platform ../other"\n');
  assert.equal(badDb.status, 5);
  assert.match(badDb.stdout, /^db=platform objects=1 /);
  assert.match(badDb.stdout, /^db=\.\.\/other objects=unknown last_upload=unknown error=db_name_unexpected$/m);
  assert.equal(badDb.awsCalls.length, 1, 'the unexpected name must never reach AWS');
});
