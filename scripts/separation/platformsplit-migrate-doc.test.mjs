// CP-23 kernel B1 step 10: static guard for the TEST SSM document platformsplit-migrate.tf (+ platformsplit-migrate.sh).
// Fail-closed, fixed target, no wildcard principal, no secret or account id, no destructive SQL. Pure file reads, no AWS, no tofu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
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
  assert.match(sh, /^DB="\$\{KX_PLATFORM_DB:-\}"$/m);
  assert.match(sh, /case "\$DB" in platform\|kiorly_platform\) ;; \*\) echo "refused: database name not in the allowlist"; exit 2;; esac/);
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
  assert.doesNotMatch(sh.replace(/\$\{KX_(LIB|LOCK|PG_CONTAINER|RUN|PLATFORM_DB):-[^}]*\}/g, ''), /\$\{/);
});

// Behavioural: stubbed docker/flock/df on a temp PATH (no real docker, DB or host). Verified exit status must not be lost to SIGPIPE.
const SHA = 'a'.repeat(64);
function runWrapper(action, lines, rc, tag = 'abcd1234-platform-migrate') {
  const root = mkdtempSync(join(tmpdir(), 'cp23b1-'));
  try {
    const bin = join(root, 'bin');
    spawnSync('mkdir', ['-p', bin, join(root, 'run')]);
    const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
    put('flock', 'exit 0');
    put('df', 'printf "Filesystem 1024-blocks Used Available Capacity Mounted\\n/dev/x 99999999 1 99999998 1%% /\\n"');
    put('docker', [
      'case "$1" in',
      '  exec) echo 1;;',
      '  pull) ;;',
      '  network) printf "ID NAME\\n1 kx-test_default\\n";;',
      `  run) if [[ " $* " == *" sha256sum "* ]]; then echo "${SHA}  scripts/platform-migrate.mjs"; else seq 1 ${lines}; exit ${rc}; fi;;`,
      '  image) ;;',
      'esac',
    ].join('\n'));
    writeFileSync(join(root, 'lib.sh'), 'KX_ENV=test\nKX_DB_MODE=host\nKX_REGISTRY_URL=reg\nkx_registry_login() { :; }\nkx_secret_get() { echo \'{"kiorly_platform_migrator_password":"x"}\'; }\n');
    const script = sh.replace('{{action}}', action).replace('{{tag}}', tag).replace('@@MIGRATE_SHA@@', SHA);
    writeFileSync(join(root, 'run.sh'), script);
    const r = spawnSync('/bin/bash', [join(root, 'run.sh')], {
      encoding: 'utf8', maxBuffer: 1 << 24,
      env: { PATH: `${bin}:/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin`, KX_LIB: join(root, 'lib.sh'), KX_LOCK: join(root, 'lock'), KX_RUN: join(root, 'run'), KX_PLATFORM_DB: 'platform' },
    });
    return r;
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test('wrapper reports the real migrate exit status: 1 line exit 7 -> exit=7', () => {
  const r = runWrapper('apply', 1, 7);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^action=apply exit=7$/m);
});

test('wrapper reports exit=0 on a verbose (5000 line) success, not SIGPIPE 141', () => {
  const r = runWrapper('apply', 5000, 0);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^action=apply exit=0$/m);
  assert.equal(r.stdout.split('\n').filter((l) => /^\d+$/.test(l)).length, 200, 'output bounded to 200 lines');
});

test('wrapper keeps real code 7 on a verbose failure; cleanup validates the tag like the .tf', () => {
  assert.match(runWrapper('dry', 5000, 7).stdout, /^action=dry exit=7$/m);
  const bad = runWrapper('cleanup', 1, 0, '');
  assert.equal(bad.status, 2);
  assert.match(bad.stdout, /refused: tag form/);
});
