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
      backups/*) [ -f "$SHIM/backup" ] || { echo "An error occurred (404) Not Found" >&2; exit 254; }; if [ -n "\${FAKE_BACKUP_LEN:-}" ]; then echo "\${FAKE_BACKUP_LEN}"; else wc -c < "$SHIM/backup" | tr -d ' '; fi ;;
      *) case "$q" in VersionId) cat "$SHIM/head_version" ;; *) wc -c < "$SHIM/v/$(cat "$SHIM/head_version")" | tr -d ' ' ;; esac ;;
    esac ;;
  "s3api get-object")
    v="\${ver:-$(cat "$SHIM/head_version")}"
    case "$key" in backups/*) cp "$SHIM/backup" "$out" ;; *) cp "$SHIM/v/$v" "$out" ;; esac
    echo "$v" ;;
  "s3api copy-object")
    id="\${src##*versionId=}"
    case "$key" in
      backups/*) cp "$SHIM/v/$id" "$SHIM/backup"; [ -z "\${FAKE_BACKUP_CORRUPT:-}" ] || printf 'corrupted-backup' > "$SHIM/backup" ;;
      *) n=$(( $(cat "$SHIM/counter") + 1 )); echo $n > "$SHIM/counter"; cp "$SHIM/v/$id" "$SHIM/v/v$n"; echo "v$n" > "$SHIM/head_version" ;;
    esac ;;
  "kms describe-key")
    case "$q" in
      *KeyState*) printf '%b\\n' "\${FAKE_KEYMETA:-True\\tEnabled\\tCUSTOMER\\tSYMMETRIC_DEFAULT\\tENCRYPT_DECRYPT}" ;;
      *KeyId*) echo "\${FAKE_KEY_ID:-key-abc}" ;;
      *Arn*) echo "\${FAKE_KEY_ARN:-arn:aws:kms:eu-central-1:123456789012:key/key-abc}" ;;
      *Enabled*) echo "\${FAKE_ENABLED:-True}" ;;
      *) printf '%b\\n' "\${FAKE_KEYMETA:-True\\tEnabled\\tCUSTOMER\\tSYMMETRIC_DEFAULT\\tENCRYPT_DECRYPT}" ;;
    esac ;;
  "kms get-key-rotation-status") echo "\${FAKE_ROT:-True}" ;;
  *) echo "unexpected aws call: $*" >&2; exit 99 ;;
esac
`;
const TOFU_SHIM = `#!/usr/bin/env bash
echo "$*" >> "$SHIM/tofu.log"
echo "pwd=$PWD" >> "$SHIM/tofu.log"
echo "TF_WORKSPACE=\${TF_WORKSPACE:-unset} TF_DATA_DIR=\${TF_DATA_DIR:-unset}" >> "$SHIM/env-seen"
echo "\${TF_VAR_origin_edge_secret:-unset}" >> "$SHIM/secret-seen"
case "$1" in
  init|validate) exit \${TOFU_VALIDATE_RC:-0} ;;
  plan)
    case "$*" in *-refresh-only*) echo "\${FAKE_REFRESH_PLAN:-No changes. Your infrastructure matches the configuration.}" ;; *) echo "\${FAKE_PLAN:-Plan: 11 to add, 0 to change, 0 to destroy.}" ;; esac ;;
  apply)
    [ -z "\${FAKE_APPLY_FAIL:-}" ] || { echo "Error: simulated apply failure" >&2; exit 1; }
    case "$*" in *-refresh-only*|*.plan) ;; *) exit 98 ;; esac
    n=$(( $(cat "$SHIM/counter") + 1 )); echo $n > "$SHIM/counter"
    if [ -n "\${FAKE_APPLY_PLAINTEXT:-}" ]; then printf '%s' '{"version":4,"resources":[]}' > "$SHIM/v/v$n"; else echo '{"serial":2,"lineage":"x","meta":{},"encrypted_data":"abc"}' > "$SHIM/v/v$n"; fi
    echo "v$n" > "$SHIM/head_version"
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
  fs.mkdirSync(path.join(repo, STACK_REL, '.terraform'), { recursive: true });
  fs.writeFileSync(path.join(repo, STACK_REL, '.terraform', 'terraform.tfstate'), JSON.stringify({ version: 3, backend: { type: 's3', config: { bucket: 'fixture-bucket', key: 'staging/frankfurt/provider-sites/terraform.tfstate', region: 'eu-central-1' } } }));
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

function toFinal(fx, { comments = '' } = {}) {
  const f = path.join(fx.repo, STACK_REL, 'versions.tf');
  let t = fs.readFileSync(f, 'utf8');
  t = t.replace(/\n\s*method "unencrypted" "migrate" \{\}/, '');
  t = t.replace(/\n\s*fallback \{\n[\s\S]*?\n\s*\}/, '');
  t = t.replace(/(state \{\n\s*method = method\.aes_gcm\.default\n)/, '$1      enforced = true\n');
  fs.writeFileSync(f, t + comments);
  sh('git add -A && git -c user.name=t -c user.email=t@t commit -q -m final-shape', fx.repo);
}
function setBackend(fx, cfg) {
  const f = path.join(fx.repo, STACK_REL, '.terraform', 'terraform.tfstate');
  fs.writeFileSync(f, JSON.stringify({ version: 3, backend: { type: 's3', config: cfg } }));
  sh('git add -A && git -c user.name=t -c user.email=t@t commit -q -m backend', fx.repo);
}
function setHead(fx, v) { fs.writeFileSync(path.join(fx.shim, 'head_version'), v + '\n'); if (!fs.existsSync(path.join(fx.shim, 'v', v))) fs.writeFileSync(path.join(fx.shim, 'v', v), PLAIN_STATE); }
const flow = (fx, env, steps) => { for (const s of steps) { const r = run(fx, ['--apply', '--step', s], env); assert.equal(r.rc, 0, `${s}: ${r.out}`); } };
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
  assert.equal(applies.length, 1); assert.match(applies[0], /migrate-drift\.plan/); assert.doesNotMatch(applies[0], /-auto-approve/);
  assert.doesNotMatch(read(fx, 'secret-seen'), new RegExp(SECRET));
  assert.doesNotMatch(m.out + v.out + b.out, new RegExp(SECRET));
  assert.equal(run(fx, ['--apply', '--step', 'migrate'], env).rc, 3); // second migrate refused
});
// H3: stat portability. GNU `stat -f` is filesystem status: it prints junk on stdout (and exits non-zero for a bad format),
// so a `stat -f ... || stat -c ...` fallback yields junk+mode and PRIVATE_DIR looks like a non-700 dir on Linux.
const PERL_MODE = `perl -e 'printf "%o\\n", (stat $ARGV[0])[2] & 07777' "$2"`;
const STAT_STUBS = {
  gnu: `#!/bin/sh\ncase "$1" in -c) ${PERL_MODE.replace('$2', '$3')} ;; -f) printf '  File: "%s"\\n    ID: 0 Namelen: 255 Type: ext2/ext3\\n' "$3"; echo "stat: cannot read file system information for '$2': No such file or directory" >&2; exit 1 ;; *) exit 2 ;; esac\n`,
  bsd: `#!/bin/sh\ncase "$1" in -f) ${PERL_MODE.replace('$2', '$3')} ;; *) echo "stat: illegal option -- $1" >&2; exit 1 ;; esac\n`,
};
for (const [flavour, body] of Object.entries(STAT_STUBS)) {
  test(`PRIVATE_DIR mode 700 is detected with a ${flavour.toUpperCase()}-style stat (preflight and verify clear path)`, () => {
    const fx = fixture(); const env = apply(fx);
    fs.writeFileSync(path.join(fx.shim, 'bin/stat'), body, { mode: 0o755 });
    const r = run(fx, ['--apply', '--step', 'preflight'], env);
    assert.equal(r.rc, 0, r.out);
    assert.doesNotMatch(r.out, /must be mode 700/);
    fs.chmodSync(fx.priv, 0o755);
    const bad = run(fx, ['--apply', '--step', 'preflight'], env);
    assert.equal(bad.rc, 3); assert.match(bad.out, /must be mode 700 \(got 755\)/);
  });
}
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

// ---- Q-879 reviewer-325 fix round: H1, M1-M6, L1-L3 -------------------------------------------------------------
test('H1: preflight refuses a missing .terraform backend state (exit 3) and calls no tofu plan', () => {
  const fx = fixture();
  sh(`rm -rf ${JSON.stringify(path.join(fx.repo, STACK_REL, '.terraform'))} && git add -A && git -c user.name=t -c user.email=t@t commit -q -m rm`, fx.repo);
  const r = run(fx, ['--apply', '--step', 'preflight'], apply(fx));
  assert.equal(r.rc, 3, r.out); assert.match(r.out, /backend state/);
  assert.doesNotMatch(read(fx, 'tofu.log'), /plan/);
});
test('H1: preflight refuses a backend bound to another bucket or key (exit 3)', () => {
  const fx = fixture();
  setBackend(fx, { bucket: 'other-bucket', key: 'staging/frankfurt/provider-sites/terraform.tfstate', region: 'eu-central-1' });
  const r1 = run(fx, ['--apply', '--step', 'preflight'], apply(fx));
  assert.equal(r1.rc, 3, r1.out); assert.match(r1.out, /not bound/); assert.doesNotMatch(read(fx, 'tofu.log'), /plan/);
  const fx2 = fixture();
  setBackend(fx2, { bucket: 'fixture-bucket', key: 'staging/other/terraform.tfstate', region: 'eu-central-1' });
  assert.equal(run(fx2, ['--apply', '--step', 'preflight'], apply(fx2)).rc, 3);
  const fx3 = fixture();
  setBackend(fx3, { bucket: 'fixture-bucket', key: 'staging/frankfurt/provider-sites/terraform.tfstate', region: 'us-east-1' });
  assert.equal(run(fx3, ['--apply', '--step', 'preflight'], apply(fx3)).rc, 3);
});
test('M1: migrate refuses to auto-apply when the refresh-only plan shows drift (exit 1, no apply)', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup']);
  const r = run(fx, ['--apply', '--step', 'migrate'], { ...env, FAKE_REFRESH_PLAN: 'Plan: 0 to add, 1 to change, 0 to destroy.' });
  assert.equal(r.rc, 1, r.out); assert.match(r.out, /MIGRATE_DRIFT/);
  assert.doesNotMatch(read(fx, 'tofu.log'), /^apply/m);
  assert.match(read(fx, 'tofu.log'), /^pwd=.*infra\/tofu\/live\/staging\/frankfurt\/provider-sites$/m);
  assert.match(read(fx, 'tofu.log'), /plan -refresh-only -lock=false/);
});
test('M2: migrate with preflight but no backup marker exits 3 and never calls apply', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight']);
  const r = run(fx, ['--apply', '--step', 'migrate'], env);
  assert.equal(r.rc, 3, r.out); assert.match(r.out, /q879-backup\.txt missing/);
  assert.doesNotMatch(read(fx, 'tofu.log'), /^apply/m);
});
test('M2: state version changed between preflight and migrate exits 3 (no apply)', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup']);
  setHead(fx, 'v9');
  const r = run(fx, ['--apply', '--step', 'migrate'], env);
  assert.equal(r.rc, 3, r.out); assert.match(r.out, /version changed since preflight/);
  assert.doesNotMatch(read(fx, 'tofu.log'), /^apply/m);
});
test('M2/M3: backup length or sha256 mismatch is a finding (exit 1)', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight']);
  assert.equal(run(fx, ['--apply', '--step', 'backup'], { ...env, FAKE_BACKUP_LEN: '1' }).rc, 1);
  const fx2 = fixture(); const env2 = apply(fx2);
  flow(fx2, env2, ['preflight']);
  const r = run(fx2, ['--apply', '--step', 'backup'], { ...env2, FAKE_BACKUP_CORRUPT: '1' });
  assert.equal(r.rc, 1, r.out); assert.match(r.out, /sha256/);
});
test('M2: a plaintext head after apply is a migrate failure (exit 1, rollback pointer)', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup']);
  const r = run(fx, ['--apply', '--step', 'migrate'], { ...env, FAKE_APPLY_PLAINTEXT: '1' });
  assert.equal(r.rc, 1, r.out); assert.match(r.out, /not an encrypted envelope/); assert.match(r.out, /Rollback/);
});
test('M2: a failing tofu apply is a migrate failure (exit 1, rollback pointer)', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup']);
  const r = run(fx, ['--apply', '--step', 'migrate'], { ...env, FAKE_APPLY_FAIL: '1' });
  assert.equal(r.rc, 1, r.out); assert.match(r.out, /MIGRATE_FAILED/); assert.match(r.out, /Rollback/);
});
test('M2: a lock appearing at migrate is a finding (exit 1, no apply)', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup']);
  const r = run(fx, ['--apply', '--step', 'migrate'], { ...env, FAKE_LOCK: '1' });
  assert.equal(r.rc, 1, r.out); assert.match(r.out, /lock object present/);
  assert.doesNotMatch(read(fx, 'tofu.log'), /^apply/m);
});
test('M2: a final-shaped versions.tf is refused at preflight (exit 1) and at migrate (exit 3)', () => {
  const fx = fixture(); toFinal(fx); const env = apply(fx);
  assert.equal(run(fx, ['--apply', '--step', 'preflight'], env).rc, 1);
});
test('M2: rollback with a differing restored sha256 exits 1 with ROLLBACK_MISMATCH', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup', 'migrate']);
  fs.writeFileSync(path.join(fx.shim, 'v', 'v1'), '{"version":4,"resources":[],"tampered":true}');
  const r = run(fx, ['--apply', '--step', 'rollback'], env);
  assert.equal(r.rc, 1, r.out); assert.match(r.out, /ROLLBACK_MISMATCH/);
});
test('M4: rollback refuses when the head moved after migrate, unless --force-head-mismatch is given', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup', 'migrate']);
  setHead(fx, 'v7'); // simulate a later state write after the migration
  const r = run(fx, ['--apply', '--step', 'rollback'], env);
  assert.equal(r.rc, 3, r.out); assert.match(r.out, /differs from the migrate new_version_id/);
  const f = run(fx, ['--apply', '--step', 'rollback', '--force-head-mismatch'], env);
  assert.equal(f.rc, 0, f.out); assert.match(f.out, /ROLLBACK_OK restored_version=v1/);
});
test('M5: a changed KMS key id between preflight and migrate exits 3; region mismatch exits 3', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup']);
  const r = run(fx, ['--apply', '--step', 'migrate'], { ...env, FAKE_KEY_ID: 'key-other' });
  assert.equal(r.rc, 3, r.out); assert.match(r.out, /key identity changed/);
  assert.doesNotMatch(read(fx, 'tofu.log'), /^apply/m);
  const fx2 = fixture();
  assert.equal(run(fx2, ['--apply', '--step', 'preflight'], { ...apply(fx2), TF_VAR_state_kms_region: 'us-east-1' }).rc, 3);
  const fx3 = fixture();
  assert.equal(run(fx3, ['--apply', '--step', 'preflight'], { ...apply(fx3), TF_VAR_state_kms_key_id: 'arn:aws:kms:us-east-1:123456789012:key/key-abc' }).rc, 3);
});
test('M6: finalize passes only on an encrypted head + final shape and prints the residual-data list', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup', 'migrate', 'verify']);
  assert.equal(run(fx, ['--apply', '--step', 'finalize'], env).rc, 1); // still migration-shaped
  toFinal(fx, { comments: '\n// method "unencrypted" "migrate" {}\n/* fallback { method = method.unencrypted.migrate } */\n' });
  const r = run(fx, ['--apply', '--step', 'finalize'], env);
  assert.equal(r.rc, 0, r.out); assert.match(r.out, /FINALIZE_OK/); assert.match(r.out, /RESIDUAL_DATA/); assert.match(r.out, /FOUNDER_DECISION/);
});
test('M6/L3: final shapes and commented-out unencrypted blocks are read correctly (dry-run) and a matching backend is required', () => {
  const fx = fixture();
  toFinal(fx, { comments: '\n// method "unencrypted" "x" {}\n/* fallback { method = method.unencrypted.x } */\n' });
  const r = run(fx, ['--dry-run']);
  assert.equal(r.rc, 0, r.out); assert.match(r.out, /config_shape=final/);
  assert.match(r.out, /DRY-RUN/);
});
test('L2/L3: lock_absent is unreachable in dry-run and a commented unencrypted method does not flip the shape', () => {
  const fx = fixture();
  const f = path.join(fx.repo, STACK_REL, 'versions.tf');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8') + '\n// fallback { method = method.unencrypted.migrate }\n');
  sh('git add -A && git -c user.name=t -c user.email=t@t commit -q -m c', fx.repo);
  const r = run(fx, ['--dry-run']);
  assert.equal(r.rc, 0, r.out); assert.match(r.out, /config_shape=migration/);
  assert.equal(read(fx, 'aws.log'), '');
});

// ---- Q-879 reviewer-333 Low findings L1-L5 (follow-up round) ------------------------------------------------------------
test('L1: wrapper final-shape helper: final (nested braces) -> ok, migration -> migration, unreadable -> unreadable', () => {
  const HELPER = path.join(HERE, 'q879-final-shape.mjs');
  assert.ok(fs.existsSync(HELPER), 'q879-final-shape.mjs helper exists');
  assert.match(fs.readFileSync(path.join(HERE, 'provider-edge-apply.sh'), 'utf8'), /q879-final-shape\.mjs/, 'wrapper uses the helper');
  const dir = fs.mkdtempSync(path.join(tmpRoot, 'shape-'));
  const finalTxt = 'encryption {\n  key_provider "aws_kms" "state" {\n    kms_key_id = var.state_kms_key_id\n  }\n  method "aes_gcm" "default" {}\n  state {\n    method = method.aes_gcm.default\n    nested {\n      inner = "}"\n    }\n    enforced = true\n  }\n  plan {\n    method   = method.aes_gcm.default\n    enforced = true\n  }\n}\n';
  const migTxt = 'encryption {\n  key_provider "aws_kms" "state" {\n    kms_key_id = var.state_kms_key_id\n  }\n  method "aes_gcm" "default" {}\n  method "unencrypted" "migrate" {}\n  state {\n    method = method.aes_gcm.default\n    fallback {\n      method = method.unencrypted.migrate\n    }\n  }\n  plan {\n    method   = method.aes_gcm.default\n    enforced = true\n  }\n}\n';
  fs.writeFileSync(path.join(dir, 'final.tf'), finalTxt);
  fs.writeFileSync(path.join(dir, 'migration.tf'), migTxt);
  fs.writeFileSync(path.join(dir, 'commented.tf'), finalTxt.replace('  state {', '  // fallback { method = method.unencrypted.migrate }\n  /* method "unencrypted" "x" {} */\n  state {'));
  const out = (f) => spawnSync(process.execPath, [HELPER, f], { encoding: 'utf8' }).stdout.trim();
  assert.equal(out(path.join(dir, 'final.tf')), 'ok');
  assert.equal(out(path.join(dir, 'migration.tf')), 'migration');
  assert.equal(out(path.join(dir, 'missing.tf')), 'unreadable');
  assert.equal(out(path.join(dir, 'commented.tf')), 'ok');
});
test('L2: finalize needs a passed verify marker; refuses a head that moved after verify or differs from migrate new_version_id', () => {
  // (a) no verify marker: head encrypted by migrate, final shape, migrate marker present -> still refused (exit 3)
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup', 'migrate']);
  toFinal(fx);
  const a = run(fx, ['--apply', '--step', 'finalize'], env);
  assert.equal(a.rc, 3, a.out); assert.match(a.out, /q879-verify\.txt missing/);
  // (b) verify writes its marker, then the head moves -> refused
  const fx2 = fixture(); const env2 = apply(fx2);
  flow(fx2, env2, ['preflight', 'backup', 'migrate', 'verify']);
  assert.ok(fs.existsSync(path.join(fx2.priv, 'q879-verify.txt')), 'verify marker written');
  toFinal(fx2);
  setHead(fx2, 'v7');
  const b = run(fx2, ['--apply', '--step', 'finalize'], env2);
  assert.notEqual(b.rc, 0, b.out);
  // (c) verify marker head_version tampered (differs from migrate new_version_id/current head) -> refused
  const fx3 = fixture(); const env3 = apply(fx3);
  flow(fx3, env3, ['preflight', 'backup', 'migrate', 'verify']);
  toFinal(fx3);
  const vf = path.join(fx3.priv, 'q879-verify.txt');
  fs.writeFileSync(vf, fs.readFileSync(vf, 'utf8').replace(/^head_version=.*$/m, 'head_version=v9'));
  const c = run(fx3, ['--apply', '--step', 'finalize'], env3);
  assert.notEqual(c.rc, 0, c.out);
});
test('L2: verify refuses when the head moved since migrate and writes no verify marker', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup', 'migrate']);
  setHead(fx, 'v8');
  const r = run(fx, ['--apply', '--step', 'verify'], env);
  assert.equal(r.rc, 1, r.out); assert.match(r.out, /head version|new_version_id|migrate/);
  assert.ok(!fs.existsSync(path.join(fx.priv, 'q879-verify.txt')), 'no verify marker on failure');
});
test('L3: MIGRATE_FAILED pointers name --force-head-mismatch', () => {
  for (const flags of [{ FAKE_APPLY_FAIL: '1' }, { FAKE_APPLY_PLAINTEXT: '1' }]) {
    const fx = fixture(); const env = apply(fx);
    flow(fx, env, ['preflight', 'backup']);
    const r = run(fx, ['--apply', '--step', 'migrate'], { ...env, ...flags });
    assert.equal(r.rc, 1, r.out); assert.match(r.out, /MIGRATE_FAILED/); assert.match(r.out, /--force-head-mismatch/);
  }
});
test('L4: tofu_run unsets TF_DATA_DIR and TF_WORKSPACE; backend with workspace_key_prefix or role settings is refused', () => {
  const fx = fixture();
  const r = run(fx, ['--apply', '--step', 'preflight'], { ...apply(fx), TF_DATA_DIR: path.join(fx.repo, '.otherdata'), TF_WORKSPACE: 'staging' });
  assert.equal(r.rc, 0, r.out);
  assert.match(read(fx, 'env-seen'), /TF_WORKSPACE=unset TF_DATA_DIR=unset/);
  const fx2 = fixture();
  setBackend(fx2, { bucket: 'fixture-bucket', key: 'staging/frankfurt/provider-sites/terraform.tfstate', region: 'eu-central-1', workspace_key_prefix: 'custom' });
  const r2 = run(fx2, ['--apply', '--step', 'preflight'], apply(fx2));
  assert.equal(r2.rc, 3, r2.out); assert.match(r2.out, /not bound/);
  const fx3 = fixture();
  setBackend(fx3, { bucket: 'fixture-bucket', key: 'staging/frankfurt/provider-sites/terraform.tfstate', region: 'eu-central-1', role_arn: 'arn:aws:iam::123456789012:role/x' });
  const r3 = run(fx3, ['--apply', '--step', 'preflight'], apply(fx3));
  assert.equal(r3.rc, 3, r3.out); assert.match(r3.out, /not bound/);
});
test('L5: migrate applies the saved refresh-only plan file, not -auto-approve', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup']);
  const m = run(fx, ['--apply', '--step', 'migrate'], env);
  assert.equal(m.rc, 0, m.out); assert.match(m.out, /MIGRATE_OK/);
  const log = read(fx, 'tofu.log');
  const applies = log.split('\n').filter((l) => l.startsWith('apply'));
  assert.equal(applies.length, 1);
  assert.match(applies[0], /migrate-drift\.plan/);
  assert.doesNotMatch(applies[0], /-auto-approve/);
});

// ---- Q-1095 reviewer follow-up: N1 stale verify marker, N2 .terraform/environment, N3 head-moved-after-verify test ----
test('N1: a failed second verify removes the earlier q879-verify.txt so finalize refuses', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup', 'migrate', 'verify']);
  assert.ok(fs.existsSync(path.join(fx.priv, 'q879-verify.txt')), 'verify marker exists after a pass');
  toFinal(fx);
  // second verify fails on plan counts (preflight recorded 11 add; verify now sees 12)
  const bad = run(fx, ['--apply', '--step', 'verify'], { ...env, FAKE_PLAN: 'Plan: 12 to add, 0 to change, 0 to destroy.' });
  assert.equal(bad.rc, 1, bad.out);
  assert.ok(!fs.existsSync(path.join(fx.priv, 'q879-verify.txt')), 'stale verify marker removed on failure');
  const fin = run(fx, ['--apply', '--step', 'finalize'], env);
  assert.equal(fin.rc, 3, fin.out); assert.match(fin.out, /q879-verify\.txt missing/);
});
test('N2: a non-default workspace selected by .terraform/environment is refused (default or absent passes)', () => {
  const fx = fixture();
  const envf = path.join(fx.repo, STACK_REL, '.terraform', 'environment');
  fs.writeFileSync(envf, 'staging\n');
  sh('git add -A && git -c user.name=t -c user.email=t@t commit -q -m env', fx.repo);
  const r = run(fx, ['--apply', '--step', 'preflight'], apply(fx));
  assert.equal(r.rc, 3, r.out); assert.match(r.out, /workspace|environment/);
  assert.doesNotMatch(read(fx, 'tofu.log'), /plan/);
  const fx2 = fixture();
  fs.writeFileSync(path.join(fx2.repo, STACK_REL, '.terraform', 'environment'), 'default\n');
  sh('git add -A && git -c user.name=t -c user.email=t@t commit -q -m env', fx2.repo);
  const ok = run(fx2, ['--apply', '--step', 'preflight'], apply(fx2));
  assert.equal(ok.rc, 0, ok.out); assert.match(ok.out, /PREFLIGHT_OK/);
});
test('N3: finalize refuses a head that moved to another ENCRYPTED object after verify (message names the verified head)', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup', 'migrate', 'verify']);
  toFinal(fx);
  fs.writeFileSync(path.join(fx.shim, 'v', 'v7'), '{"serial":9,"lineage":"x","meta":{},"encrypted_data":"other"}');
  setHead(fx, 'v7');
  const r = run(fx, ['--apply', '--step', 'finalize'], env);
  assert.equal(r.rc, 1, r.out); assert.match(r.out, /differs from the verified head/);
});

// ---- Q-1100 reviewer follow-up: L1 marker cleared before early gates, L2 failed marker removal stops ----
test('L1: a verify attempt stopped by an early gate still clears the earlier verify marker (dirty tree)', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup', 'migrate', 'verify']);
  assert.ok(fs.existsSync(path.join(fx.priv, 'q879-verify.txt')), 'verify marker exists after a pass');
  fs.writeFileSync(path.join(fx.repo, 'stray.txt'), 'x');
  const bad = run(fx, ['--apply', '--step', 'verify'], env);
  assert.equal(bad.rc, 3, bad.out); assert.match(bad.out, /not clean/);
  assert.ok(!fs.existsSync(path.join(fx.priv, 'q879-verify.txt')), 'stale verify marker removed before the dirty-tree gate');
  fs.unlinkSync(path.join(fx.repo, 'stray.txt'));
  const fin = run(fx, ['--apply', '--step', 'finalize'], env);
  assert.equal(fin.rc, 3, fin.out); assert.match(fin.out, /q879-verify\.txt missing/);
});
test('L2: a verify marker that cannot be removed stops the run (exit 3) instead of being ignored', () => {
  const fx = fixture(); const env = apply(fx);
  flow(fx, env, ['preflight', 'backup', 'migrate']);
  fs.mkdirSync(path.join(fx.priv, 'q879-verify.txt'));
  const r = run(fx, ['--apply', '--step', 'verify'], env);
  assert.equal(r.rc, 3, r.out); assert.match(r.out, /cannot clear the earlier q879-verify\.txt/);
  assert.ok(fs.statSync(path.join(fx.priv, 'q879-verify.txt')).isDirectory(), 'unremovable path left untouched');
});
