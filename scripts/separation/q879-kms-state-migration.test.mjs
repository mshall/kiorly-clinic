// Offline tests for q879-kms-state-migration.sh. Fake `aws` and `tofu` shims on PATH; no real AWS or tofu call is ever made.
// Run: nice node --test scripts/separation/q879-kms-state-migration.test.mjs
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const SCRIPT_SRC = path.join(HERE, 'q879-kms-state-migration.sh');
const STACK_REL = 'infra/tofu/live/staging/frankfurt/provider-sites';
const SECRET = 'SUPER-SECRET-VALUE-MUST-NEVER-APPEAR';
const KEY = 'alias/kx-tofu-state';
const ACCOUNT = '123456789012'; // synthetic, fixture only

const AWS_SHIM = `#!/usr/bin/env bash
echo "$*" >> "$SHIM/aws.log"
[ -z "\${FAKE_AWS_FAIL:-}" ] || { echo "An error occurred (500) boom" >&2; exit 255; }
key=""; ver=""; out=""; src=""; q=""
a=("$@"); i=2
while [ $i -lt \${#a[@]} ]; do
  case "\${a[$i]}" in
    --bucket|--output|--region|--key-id) i=$((i+1)) ;;
    --key) key="\${a[$((i+1))]}"; i=$((i+1)) ;;
    --version-id) ver="\${a[$((i+1))]}"; i=$((i+1)) ;;
    --copy-source) src="\${a[$((i+1))]}"; i=$((i+1)) ;;
    --query) q="\${a[$((i+1))]}"; i=$((i+1)) ;;
    --*) ;;
    *) out="\${a[$i]}" ;;
  esac
  i=$((i+1))
done
case "$1 $2" in
  "sts get-caller-identity") echo "\${FAKE_ACCOUNT:-${ACCOUNT}}" ;;
  "s3api get-bucket-versioning") echo "\${FAKE_VERSIONING:-Enabled}" ;;
  "s3api head-object")
    case "$key" in
      *.tflock) [ -z "\${FAKE_LOCK:-}" ] || exit 0; echo "An error occurred (404) when calling the HeadObject operation: Not Found" >&2; exit 254 ;;
      backups/*) [ -f "$SHIM/backup" ] || { echo "An error occurred (404) Not Found" >&2; exit 254; }; wc -c < "$SHIM/backup" | tr -d ' ' ;;
      *) case "$q" in VersionId) cat "$SHIM/head_version" ;; *) wc -c < "$SHIM/v/$(cat "$SHIM/head_version")" | tr -d ' ' ;; esac ;;
    esac ;;
  "s3api get-object") v="\${ver:-$(cat "$SHIM/head_version")}"; cp "$SHIM/v/$v" "$out"; echo "$v" ;;
  "s3api copy-object")
    id="\${src##*versionId=}"
    case "$key" in
      backups/*) cp "$SHIM/v/$id" "$SHIM/backup" ;;
      *) n=$(( $(cat "$SHIM/counter") + 1 )); echo $n > "$SHIM/counter"; cp "$SHIM/v/$id" "$SHIM/v/v$n"; echo "v$n" > "$SHIM/head_version" ;;
    esac ;;
  "kms describe-key") case "$q" in *KeyId*) echo key-abc ;; *) printf '%b\\n' "\${FAKE_KEYMETA:-True\\tEnabled\\tCUSTOMER\\tSYMMETRIC_DEFAULT\\tENCRYPT_DECRYPT}" ;; esac ;;
  "kms get-key-rotation-status") echo "\${FAKE_ROT:-True}" ;;
  *) echo "unexpected aws call: $*" >&2; exit 99 ;;
esac
`;
const TOFU_SHIM = `#!/usr/bin/env bash
echo "$*" >> "$SHIM/tofu.log"
echo "\${TF_VAR_origin_edge_secret:-unset}" >> "$SHIM/secret-seen"
case "$1" in
  init|validate) exit \${TOFU_VALIDATE_RC:-0} ;;
  plan) echo "\${FAKE_PLAN:-Plan: 11 to add, 0 to change, 0 to destroy.}" ;;
  apply)
    case "$*" in *-refresh-only*) ;; *) exit 98 ;; esac
    n=$(( $(cat "$SHIM/counter") + 1 )); echo $n > "$SHIM/counter"
    echo '{"serial":2,"lineage":"x","meta":{},"encrypted_data":"abc"}' > "$SHIM/v/v$n"; echo "v$n" > "$SHIM/head_version"
    echo "Apply complete! Resources: 0 added, 0 changed, 0 destroyed." ;;
  *) exit 97 ;;
esac
`;
const PLAIN_STATE = JSON.stringify({ version: 4, resources: [{ mode: 'managed', type: 't', name: 'n', instances: [{}, {}, {}, {}, {}] }] });

let tmpRoot;
function sh(cmd, cwd) {
  const r = spawnSync('bash', ['-c', cmd], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
}
function fixture() {
  const dir = fs.mkdtempSync(path.join(tmpRoot, 'fx-'));
  const repo = path.join(dir, 'repo');
  const shim = path.join(dir, 'shim');
  const priv = path.join(dir, 'private');
  fs.mkdirSync(path.join(repo, 'scripts/separation'), { recursive: true });
  fs.mkdirSync(path.join(repo, STACK_REL), { recursive: true });
  fs.copyFileSync(SCRIPT_SRC, path.join(repo, 'scripts/separation/q879-kms-state-migration.sh'));
  for (const f of ['versions.tf', 'variables.tf']) fs.copyFileSync(path.join(REPO, STACK_REL, f), path.join(repo, STACK_REL, f));
  fs.mkdirSync(path.join(shim, 'bin'), { recursive: true });
  fs.mkdirSync(path.join(shim, 'v'));
  fs.writeFileSync(path.join(shim, 'bin/aws'), AWS_SHIM, { mode: 0o755 });
  fs.writeFileSync(path.join(shim, 'bin/tofu'), TOFU_SHIM, { mode: 0o755 });
  fs.writeFileSync(path.join(shim, 'v/v1'), PLAIN_STATE);
  fs.writeFileSync(path.join(shim, 'head_version'), 'v1\n');
  fs.writeFileSync(path.join(shim, 'counter'), '1\n');
  fs.mkdirSync(priv, { mode: 0o700 }); fs.chmodSync(priv, 0o700);
  sh('git init -q && git add -A && git -c user.name=t -c user.email=t@t commit -q -m init', repo);
  return { repo, shim, priv };
}
function run(fx, args, env = {}) {
  const base = {
    PATH: `${path.join(fx.shim, 'bin')}:${process.env.PATH}`, HOME: process.env.HOME, TMPDIR: tmpRoot, SHIM: fx.shim,
    TF_VAR_state_kms_key_id: KEY,
  };
  const r = spawnSync('bash', [path.join(fx.repo, 'scripts/separation/q879-kms-state-migration.sh'), ...args], {
    cwd: fx.repo, encoding: 'utf8', env: { ...base, ...env },
  });
  return { rc: r.status, out: `${r.stdout}${r.stderr}` };
}
const read = (fx, f) => (fs.existsSync(path.join(fx.shim, f)) ? fs.readFileSync(path.join(fx.shim, f), 'utf8') : '');
const apply = (fx, extra = {}) => ({
  Q879_APPROVED_WINDOW_ID: 'win-test-1', STATE_BUCKET: 'fixture-bucket', EXPECTED_ACCOUNT_ID: ACCOUNT, PRIVATE_DIR: fx.priv,
  TF_VAR_origin_domain: 'origin.example.test', TF_VAR_wildcard_zone_id: 'ZFIXTURE', TF_VAR_origin_edge_secret: SECRET, EXPECTED_ADD: '11', ...extra,
});

before(() => { tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'q879-test-')); });

test('dry-run on a clean tree exits 0 and makes no AWS call', () => {
  const fx = fixture();
  const r = run(fx, ['--dry-run']);
  assert.equal(r.rc, 0, r.out);
  assert.match(r.out, /DRY-RUN/);
  assert.equal(read(fx, 'aws.log'), '');
});
test('default mode (no flags) is dry-run', () => {
  const fx = fixture();
  assert.equal(run(fx, []).rc, 0);
  assert.equal(read(fx, 'aws.log'), '');
});
test('empty key variable is refused with exit 3', () => {
  const fx = fixture();
  const r = run(fx, ['--dry-run'], { TF_VAR_state_kms_key_id: '' });
  assert.equal(r.rc, 3); assert.match(r.out, /state_kms_key_id is empty/); assert.equal(read(fx, 'aws.log'), '');
});
test('malformed key variable is refused with exit 3', () => {
  const fx = fixture();
  assert.equal(run(fx, ['--dry-run'], { TF_VAR_state_kms_key_id: 'not a key; rm -rf' }).rc, 3);
});
test('dirty working tree is refused with exit 3', () => {
  const fx = fixture();
  fs.writeFileSync(path.join(fx.repo, 'stray.txt'), 'x');
  const r = run(fx, ['--dry-run']);
  assert.equal(r.rc, 3); assert.match(r.out, /not clean/); assert.equal(read(fx, 'aws.log'), '');
});
test('--apply without a window id exits 3 and calls nothing', () => {
  const fx = fixture();
  const r = run(fx, ['--apply'], apply(fx, { Q879_APPROVED_WINDOW_ID: '' }));
  assert.equal(r.rc, 3); assert.match(r.out, /Q879_APPROVED_WINDOW_ID/);
  assert.equal(read(fx, 'aws.log'), ''); assert.equal(read(fx, 'tofu.log'), '');
});
test('--apply with a malformed window id exits 3', () => {
  const fx = fixture();
  assert.equal(run(fx, ['--apply'], apply(fx, { Q879_APPROVED_WINDOW_ID: 'a b;c' })).rc, 3);
});
test('window id without --apply does nothing against AWS', () => {
  const fx = fixture();
  const r = run(fx, ['--dry-run'], apply(fx));
  assert.equal(r.rc, 0); assert.equal(read(fx, 'aws.log'), '');
});
test('--apply with a missing required variable exits 3', () => {
  const fx = fixture();
  const r = run(fx, ['--apply'], apply(fx, { STATE_BUCKET: '' }));
  assert.equal(r.rc, 3); assert.equal(read(fx, 'aws.log'), '');
});
test('PRIVATE_DIR with a loose mode is refused', () => {
  const fx = fixture(); fs.chmodSync(fx.priv, 0o755);
  assert.equal(run(fx, ['--apply'], apply(fx)).rc, 3);
});
test('versions.tf without an encryption block is a finding (exit 1)', () => {
  const fx = fixture();
  const f = path.join(fx.repo, STACK_REL, 'versions.tf');
  fs.writeFileSync(f, 'terraform {\n  required_version = ">= 1.10.0"\n}\n');
  sh('git add -A && git -c user.name=t -c user.email=t@t commit -q -m x', fx.repo);
  const r = run(fx, ['--dry-run']);
  assert.equal(r.rc, 1); assert.match(r.out, /no encryption block/);
});
test('a literal KMS ARN in versions.tf is a finding (exit 1)', () => {
  const fx = fixture();
  const f = path.join(fx.repo, STACK_REL, 'versions.tf');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('kms_key_id = var.state_kms_key_id', 'kms_key_id = "arn:aws:kms:eu-central-1:123456789012:key/x"'));
  sh('git add -A && git -c user.name=t -c user.email=t@t commit -q -m x', fx.repo);
  assert.equal(run(fx, ['--dry-run']).rc, 1);
});
test('a failing tofu validate is a finding (exit 1)', () => {
  const fx = fixture();
  assert.equal(run(fx, ['--dry-run'], { TOFU_VALIDATE_RC: '1' }).rc, 1);
});
test('the committed versions.tf is migration-shaped, plan-enforced, with no literal identifier', () => {
  const t = fs.readFileSync(path.join(REPO, STACK_REL, 'versions.tf'), 'utf8').split('\n').map((l) => l.replace(/#.*$/, '')).join('\n');
  assert.match(t, /key_provider "aws_kms" "state"/); assert.match(t, /kms_key_id\s*=\s*var\.state_kms_key_id/);
  assert.match(t, /method "aes_gcm" "default"/); assert.match(t, /fallback\s*\{/);
  assert.doesNotMatch(t, /arn:aws:kms|\b\d{12}\b/);
  assert.match(t.slice(t.indexOf('plan {')), /enforced\s*=\s*true/);
});
test('preflight happy path: only read-only AWS calls, plan -refresh=false, no apply, secret never leaks', () => {
  const fx = fixture();
  const r = run(fx, ['--apply', '--step', 'preflight'], apply(fx));
  assert.equal(r.rc, 0, r.out);
  assert.match(r.out, /PREFLIGHT_OK version_id=v1/);
  const log = read(fx, 'aws.log');
  assert.doesNotMatch(log, /copy-object|put-object|delete|put-|create-|update-/);
  assert.match(read(fx, 'tofu.log'), /plan -refresh=false -lock=false/);
  assert.doesNotMatch(read(fx, 'tofu.log'), /apply/);
  assert.doesNotMatch(r.out, new RegExp(SECRET));
  assert.doesNotMatch(read(fx, 'secret-seen'), new RegExp(SECRET));
});
test('preflight with the wrong account exits 3', () => {
  const fx = fixture();
  assert.equal(run(fx, ['--apply'], apply(fx, { FAKE_ACCOUNT: '999999999999' })).rc, 3);
});
test('preflight with versioning not Enabled is a finding (exit 1)', () => {
  const fx = fixture();
  assert.equal(run(fx, ['--apply'], apply(fx, { FAKE_VERSIONING: 'Suspended' })).rc, 1);
});
test('preflight with a lock object present is a finding (exit 1)', () => {
  const fx = fixture();
  assert.equal(run(fx, ['--apply'], apply(fx, { FAKE_LOCK: '1' })).rc, 1);
});
test('preflight on an already encrypted state is a finding (exit 1)', () => {
  const fx = fixture();
  fs.writeFileSync(path.join(fx.shim, 'v/v1'), '{"serial":1,"encrypted_data":"abc","meta":{}}');
  assert.equal(run(fx, ['--apply'], apply(fx)).rc, 1);
});
test('preflight with an unsuitable key is a finding (exit 1)', () => {
  const fx = fixture();
  assert.equal(run(fx, ['--apply'], apply(fx, { FAKE_KEYMETA: 'True\\tEnabled\\tAWS\\tSYMMETRIC_DEFAULT\\tENCRYPT_DECRYPT' })).rc, 1);
  const fx2 = fixture();
  assert.equal(run(fx2, ['--apply'], apply(fx2, { FAKE_ROT: 'False' })).rc, 1);
});
test('preflight with a plan that changes or destroys is a finding (exit 1)', () => {
  const fx = fixture();
  assert.equal(run(fx, ['--apply'], apply(fx, { FAKE_PLAN: 'Plan: 11 to add, 1 to change, 0 to destroy.' })).rc, 1);
});
test('an AWS error is "could not check" (exit 2), never read as absent', () => {
  const fx = fixture();
  assert.equal(run(fx, ['--apply'], apply(fx, { FAKE_AWS_FAIL: '1' })).rc, 2);
});
test('migrate without preflight and backup markers exits 3 and writes nothing', () => {
  const fx = fixture();
  const r = run(fx, ['--apply', '--step', 'migrate'], apply(fx));
  assert.equal(r.rc, 3);
  assert.doesNotMatch(read(fx, 'tofu.log'), /apply/);
});
test('full flow preflight, backup, migrate, verify; the only state write is refresh-only', () => {
  const fx = fixture(); const env = apply(fx);
  assert.equal(run(fx, ['--apply', '--step', 'preflight'], env).rc, 0);
  const b = run(fx, ['--apply', '--step', 'backup'], env); assert.equal(b.rc, 0, b.out); assert.match(b.out, /BACKUP_OK/);
  const m = run(fx, ['--apply', '--step', 'migrate'], env); assert.equal(m.rc, 0, m.out); assert.match(m.out, /MIGRATE_OK/);
  const v = run(fx, ['--apply', '--step', 'verify'], env); assert.equal(v.rc, 0, v.out); assert.match(v.out, /VERIFY_OK/);
  const applies = read(fx, 'tofu.log').split('\n').filter((l) => l.startsWith('apply'));
  assert.equal(applies.length, 1); assert.match(applies[0], /-refresh-only/);
  assert.doesNotMatch(read(fx, 'secret-seen'), new RegExp(SECRET));
  assert.doesNotMatch(m.out + v.out + b.out, new RegExp(SECRET));
  assert.equal(run(fx, ['--apply', '--step', 'migrate'], env).rc, 3); // second migrate refused
});
test('rollback restores the exact plaintext version and checks its sha256', () => {
  const fx = fixture(); const env = apply(fx);
  for (const s of ['preflight', 'backup', 'migrate']) assert.equal(run(fx, ['--apply', '--step', s], env).rc, 0);
  assert.match(fs.readFileSync(path.join(fx.shim, 'v', fs.readFileSync(path.join(fx.shim, 'head_version'), 'utf8').trim()), 'utf8'), /encrypted_data/);
  const r = run(fx, ['--apply', '--step', 'rollback'], env);
  assert.equal(r.rc, 0, r.out); assert.match(r.out, /ROLLBACK_OK restored_version=v1/);
  assert.equal(fs.readFileSync(path.join(fx.shim, 'v', fs.readFileSync(path.join(fx.shim, 'head_version'), 'utf8').trim()), 'utf8'), PLAIN_STATE);
  assert.doesNotMatch(read(fx, 'aws.log'), /delete/);
});
test('rollback refuses a version id that is not the recorded pre-migration version', () => {
  const fx = fixture(); const env = apply(fx);
  assert.equal(run(fx, ['--apply', '--step', 'preflight'], env).rc, 0);
  assert.equal(run(fx, ['--apply', '--step', 'rollback', '--restore-version', 'v9'], env).rc, 3);
});
test('rollback without --apply window exits 3', () => {
  const fx = fixture();
  assert.equal(run(fx, ['--apply', '--step', 'rollback'], apply(fx, { Q879_APPROVED_WINDOW_ID: '' })).rc, 3);
});
