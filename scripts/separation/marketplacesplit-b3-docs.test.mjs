// AH-C2 Phase B window B3 (Marketplace): static guard for the inert switch documents (snapshot, freeze, write-env, remove-env, verify).
// Pure file reads plus `bash -n`: no AWS, no tofu, no database. Same style as marketplacesplit-b1-docs.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const tf = rd('marketplacesplit-switch.tf');
const S = Object.fromEntries(['lib', 'snapshot', 'freeze', 'write-env', 'remove-env', 'verify'].map((k) => [k, rd(`marketplacesplit-switch-${k}.sh`)]));
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');
const all = [tf, ...Object.values(S)].join('\n');

test('five fixed T-11 documents under the marketplace-split switch prefix, no IAM or permission resource', () => {
  const names = [...tf.matchAll(/name\s+=\s+"(kiorly-test-marketplace-split-[a-z0-9-]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(names, ['freeze', 'remove-env', 'snapshot', 'verify', 'write-env'].map((k) => `kiorly-test-marketplace-split-switch-${k}`));
  assert.equal((tf.match(/Purpose = "T-11"/g) ?? []).length, 5);
  assert.doesNotMatch(tf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
  for (const k of ['snapshot', 'freeze', 'write-env', 'remove-env', 'verify']) assert.match(tf, new RegExp(`file\\("\\$\\{path\\.module\\}/marketplacesplit-switch-${k}\\.sh"\\)`));
});

test('every script parses with bash -n (lib + script as SSM concatenates them, parameters filled)', () => {
  for (const k of ['snapshot', 'freeze', 'write-env', 'remove-env', 'verify']) {
    const body = `${S.lib}\n${S[k]}`.replace(/\{\{mode\}\}/g, 'dry');
    execFileSync('bash', ['-n'], { input: body });
  }
});

test('mode parameters are allow-listed and the only double braces are SSM parameters', () => {
  assert.match(tf, /allowedPattern = "\^\(dry\|apply\|verify\)\$"/);
  assert.equal((tf.match(/allowedPattern = "\^\(dry\|apply\)\$"/g) ?? []).length, 3);
  for (const [k, s] of Object.entries(S)) {
    const braces = [...code(s).matchAll(/\{\{[^}]*\}\}/g)].map((m) => m[0]);
    assert.ok(braces.every((b) => b === '{{mode}}'), `${k}: ${braces}`);
  }
  assert.doesNotMatch(tf, /parameters[^}]*\n[^}]*(command|database|name)\s*=\s*\{ type/i, 'no parameter selects a database, command or name');
});

test('fixed targets: one database, one container, port 4010, no DROP, no DELETE, no TRUNCATE anywhere', () => {
  assert.match(S.lib, /^DB=kiorly_marketplace$/m);
  assert.match(S.lib, /^MP=kx-test-platform-marketplace-1/m);
  assert.match(S.lib, /KX_MP_PORT:-4010/);
  assert.doesNotMatch(code(all), /\bDROP\s+(DATABASE|ROLE|SCHEMA|TABLE)\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|docker (rm|kill|compose down)/i);
  assert.doesNotMatch(code(Object.values(S).join('\n')), /psql[^\n]*-c "(insert|update|alter|create)/i);
});

test('host guards: TEST host, host-mode database, deploy lock', () => {
  assert.match(S.lib, /\[ "\$KX_ENV" = "test" \]/);
  assert.match(S.lib, /\[ "\$KX_DB_MODE" = "host" \]/);
  for (const k of ['snapshot', 'freeze', 'write-env', 'remove-env']) { assert.match(S[k], /take_lock|exit 75/); assert.match(S[k], /lock_free/); }
});

test('freeze refuses without a fresh snapshot, proves the shared copy quiet, never stops the Pay owner', () => {
  assert.match(S.freeze, /RESTORE_MAX_AGE_S=14400/);
  assert.match(S.freeze, /snapshot\.ok/);
  assert.match(S.freeze, /shared_copy_quiet/);
  assert.match(S.freeze, /still active on the shared copy\)" 10;/);
  assert.doesNotMatch(code(S.freeze), /stop[^\n]*\$OWNER/);
  assert.match(S.freeze, /docker stop|"\$DK" stop -t 30 "\$MP"/);
  assert.ok(code(S.freeze).indexOf('take_lock') < code(S.freeze).indexOf('stop -t 30'), 'lock before the stop');
});

test('write-env: runtime role only, 0600, atomic, jobs off, Pay owner remote, no start, never prints the password', () => {
  const w = code(S['write-env']);
  assert.match(w, /kiorly_marketplace_runtime/);
  assert.doesNotMatch(w, /kiorly_marketplace_(owner|migrator|jobs)/);
  assert.match(w, /umask 077/);
  assert.match(w, /mv "\$ENVF\.new" "\$ENVF"/);
  assert.match(w, /JOBS_ENABLED=false/);
  assert.match(w, /PAY_OWNER_PORT_REMOTE=true/);
  assert.match(w, /\[ "\$mode" = 600 \]/);
  assert.doesNotMatch(w, /docker (start|run|compose)|"\$DK" (start|run|up)/);
  assert.doesNotMatch(w, /echo[^\n]*\$pwr|printf[^\n]*\$pwr[^\n]*>&?\s*2?\s*$/m);
  assert.match(w, /"\$pwr" "\$DB" "\$MPPORT" > "\$ENVF\.new"/, 'the password only goes into the 0600 file');
});

test('remove-env (rollback): refuses running container, mismatched dump hash and unreplayed writes; never touches a database', () => {
  const r = code(S['remove-env']);
  assert.match(r, /dump_hash/);
  assert.match(r, /replay_needed/);
  assert.match(r, /exit "\$code"|exit 8|8\)/);
  assert.match(r, /rm -f "\$ENVF" "\$SW\/write-env\.pass"/);
  assert.doesNotMatch(r, /pgq|psql|pg_dump/);
});

test('snapshot: dump, three hashes, verify mode, disk guard, shared database only read', () => {
  const s = code(S.snapshot);
  for (const x of ['dump_sha256', 'data_only_sha256', 'source_schema_sha256', 'snapshot_verify=MATCH', 'snapshot_verify=MISMATCH']) assert.match(s, new RegExp(x));
  assert.match(s, /pg_dump -U postgres -d "\$SRC" --schema-only/);
  assert.doesNotMatch(s, /pg_dump -U postgres -d "\$SRC"(?! --schema-only)/);
  assert.match(s, /exit 7/);
  assert.match(s, /umask 077/);
});

test('verify is read only', () => {
  const v = code(S.verify);
  assert.doesNotMatch(v, /\b(rm|mv|stop|start|st_put|take_lock|kx_secret_put|pg_dump)\b/);
});

test('no secret value, account id, principal or shell tracing; terraform interpolation not used in scripts', () => {
  assert.doesNotMatch(all, /\b\d{12}\b/);
  assert.doesNotMatch(all, /arn:aws/);
  assert.doesNotMatch(all, /(AKIA|ASIA)[A-Z0-9]{12,}/);
  assert.doesNotMatch(Object.values(S).join('\n'), /set -x/);
  const strip = (s) => s.replace(/\$\{(KX_[A-Z_]+):-[^}]*\}/g, '');
  for (const s of Object.values(S)) assert.doesNotMatch(strip(s), /\$\{[a-z_]+\.|\$\{path|\$\{local/);
});

test('pipefail is on for every switch script (a failed pg_dump or psql in a pipe never yields a hash or a PASS)', () => {
  assert.match(S.lib, /^set -euo pipefail$/m);
  assert.match(code(S.snapshot), /pg_dump[^\n]*\| sha256sum/);
});
