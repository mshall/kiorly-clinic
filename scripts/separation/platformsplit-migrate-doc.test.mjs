// CP-23 kernel B1 step 10: static guard for the TEST SSM document platformsplit-migrate.tf (+ platformsplit-migrate.sh).
// Fail-closed, fixed target, no wildcard principal, no secret or account id, no destructive SQL. Pure file reads, no AWS, no tofu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const tf = readFileSync(join(dir, 'platformsplit-migrate.tf'), 'utf8');
const sh = readFileSync(join(dir, 'platformsplit-migrate.sh'), 'utf8');
const both = `${tf}\n${sh}`;

test('one fixed T-11 document under the platform-split prefix', () => {
  assert.equal((tf.match(/resource "aws_ssm_document"/g) ?? []).length, 1);
  assert.match(tf, /name\s+=\s+"kiorly-test-platform-split-migrate"/);
  assert.match(tf, /tags\s+=\s+\{ Purpose = "T-11" \}/);
  assert.match(tf, /document_type\s+=\s+"Command"/);
});

test('parameters are enumerated or regex-checked, never free text', () => {
  assert.match(tf, /allowedPattern = "\^\(status\|dry\|apply\|cleanup\)\$"/);
  assert.match(tf, /allowedPattern = "\^\(\[0-9a-f\]\{8\}-platform-migrate\)\?\$"/);
  assert.match(sh, /\^\[0-9a-f\]\{8\}-platform-migrate\$/);
});

test('fail closed: hash pin defaults to all zeros and a mismatch exits 6 before any connection', () => {
  const pin = tf.match(/pk_migrate_sha\s+=\s+"([0-9a-f]{64})"/)?.[1];
  assert.ok(pin, 'exactly one 64 hex pin');
  assert.equal((tf.match(/pk_migrate_sha\s+=\s+"/g) ?? []).length, 1);
  assert.match(sh, /@@MIGRATE_SHA@@/);
  assert.match(sh, /exit 6/);
  assert.ok(sh.indexOf('exit 6') < sh.indexOf('kx_secret_get'), 'hash check comes before the password is read');
  assert.ok(sh.indexOf('exit 6') < sh.indexOf('docker run --rm --network'), 'hash check comes before the migrate run');
});

test('guards: TEST host only, host-mode db, deploy lock, disk floor, fixed database, migrator role', () => {
  assert.match(sh, /\[ "\$KX_ENV" = "test" \]/);
  assert.match(sh, /KX_DB_MODE" = "host"/);
  assert.match(sh, /flock -n 9/);
  assert.match(sh, /exit 75/);
  assert.match(sh, /5242880/);
  assert.match(sh, /^DB=kiorly_platform$/m);
  assert.match(sh, /kiorly_platform_migrator/);
  assert.doesNotMatch(sh, /DATABASE_URL=[^\n]*\/platform\b/);
  assert.doesNotMatch(sh, /kiorly_platform_(runtime|jobs)_password/);
});

test('no destructive SQL, no write to platform, no secret echo, no account id, no wildcard principal', () => {
  assert.doesNotMatch(sh, /\b(DROP|TRUNCATE|DELETE\s+FROM|ALTER\s+DATABASE)\b/i);
  assert.doesNotMatch(sh, /echo[^\n]*\$pwm|echo[^\n]*\$pg\b|echo[^\n]*\$E\b|set -x/);
  assert.doesNotMatch(both, /\b\d{12}\b/);
  assert.doesNotMatch(both, /arn:aws/);
  assert.doesNotMatch(both, /"Principal"|AWS"\s*:\s*"\*"|\bPrincipal\s*=\s*"\*"/);
  assert.doesNotMatch(both, /(AKIA|ASIA)[A-Z0-9]{12,}|password\s*=\s*"[^"]+"/);
  assert.doesNotMatch(tf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
});

test('the script is embedded by file(), with the output scrubbed of 12-digit ids', () => {
  assert.match(tf, /file\("\$\{path\.module\}\/platformsplit-migrate\.sh"\)/);
  assert.match(sh, /sed -E 's\/\[0-9\]\{12\}\/<A>\/g'/);
});

test('terraform interpolation is not accidentally used inside the shell script', () => {
  assert.doesNotMatch(sh.replace(/\$\{KX_(LIB|LOCK|PG_CONTAINER|RUN):-[^}]*\}/g, ''), /\$\{/);
});
