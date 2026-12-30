// Q-833 (AH-C2 gap map a-4): B3 pre-switch PREFLIGHT document `kiorly-test-marketplace-split-switch-preflight`. READ ONLY, TEST host only.
// Red-first. Pure file reads plus stubbed docker, df, flock, sleep and /proc/meminfo on a temp PATH: no AWS, no tofu, no database, no container.
// Scope of the automated document: rows 1 to 7, 14 and 19 of `_docs/separation/B3_PREFLIGHT_PROCEDURE_2026-12-31.md` section 4. Rows 8 to 13 and 15 to 18 need an unverified method
// (PF-2, PF-3) and stay manual: the document prints them as `manual_pending` and its final line is `switch_preflight_automated=PASS|FAIL`, never a bare PASS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const lib = rd('marketplacesplit-switch-lib.sh');
const tf = rd('marketplacesplit-switch-preflight.tf');
const sh = rd('marketplacesplit-switch-preflight.sh');
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');

test('one fixed T-11 document under the switch prefix, no parameters, no IAM or permission resource, script wired by file()', () => {
  assert.deepEqual([...tf.matchAll(/name\s+=\s+"([a-z0-9-]+)"/g)].map((m) => m[1]), ['kiorly-test-marketplace-split-switch-preflight']);
  assert.equal((tf.match(/Purpose = "T-11"/g) ?? []).length, 1);
  assert.doesNotMatch(tf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
  assert.doesNotMatch(tf, /parameters\s*=/, 'no parameter selects a database, container, mode or name');
  assert.match(tf, /file\("\$\{path\.module\}\/marketplacesplit-switch-preflight\.sh"\)/);
  assert.match(tf, /file\("\$\{path\.module\}\/marketplacesplit-switch-lib\.sh"\)/);
});

test('lib plus script parse with bash -n and contain no double braces', () => {
  execFileSync('bash', ['-n'], { input: `${lib}\n${sh}` });
  assert.doesNotMatch(code(sh), /\{\{[^}]*\}\}/);
});

test('read only: no write, stop, start, remove, state marker, lock take, dump or SQL write; no tracing; no secret or account shapes', () => {
  const c = code(sh);
  assert.doesNotMatch(c, /\b(rm|mv|cp|chmod|stop|start|restart|st_put|take_lock|pg_dump|kx_secret_put|tee)\b/);
  assert.doesNotMatch(c, /psql[^\n]*-c "(insert|update|alter|create|drop|delete|truncate)/i);
  assert.doesNotMatch(c, />\s*"?\$(SW|ENVF)/);
  assert.doesNotMatch(sh, /set -x|\b\d{12}\b|arn:aws|(AKIA|ASIA)[A-Z0-9]{12,}/);
  assert.doesNotMatch(c, /printenv DATABASE_URL[^|\n]*(echo|printf)/, 'eff_db prints names only');
});

// ---------------- behaviour ----------------
const MP = 'kx-test-platform-marketplace-1';
const OWNER = 'kx-test-platform-api-1';
function run({ mpState = 'absent', ownerDb = 'platform', envFile = false, disk = 50000000, mem = 4000000, lockFree = true, wm = 'stable', snapshot = false, dockerDown = false, dfBroken = false, memMissing = false, wmFail = 0 } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'mpq833-'));
  const bin = join(root, 'bin'); mkdirSync(bin); mkdirSync(join(root, 'run')); mkdirSync(join(root, 'sw')); mkdirSync(join(root, 'tmp'));
  const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
  put('flock', lockFree ? 'exit 0' : 'exit 1'); put('sleep', 'exit 0');
  put('df', dfBroken ? 'exit 1' : `printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\\n/dev/x 100000000 1 ${disk} 1%% /\\n'`);
  put('docker', `echo "$@" >> "${root}/docker.log"
${dockerDown ? 'echo "Cannot connect to the Docker daemon" >&2; exit 1' : ''}
if [ "$1" = inspect ]; then
  case "$*" in
    *"${MP}"*) case "${mpState}" in absent) echo "Error: No such object: ${MP}" >&2; exit 1;; *) echo "${mpState}";; esac;;
    *) echo none;;
  esac; exit 0
fi
if [ "$1" = exec ] && [ "$2" = ${OWNER} ]; then echo "postgresql://owner_role:S3CRETVALUE@db:5432/${ownerDb}"; exit 0; fi
q="\${@: -1}"
case "$q" in
  *"select table_name from information_schema.columns"*) echo orders;;
  *"count(*) from information_schema.columns"*) echo 1;;
  *"max("*) n=$(cat "${root}/n" 2>/dev/null || echo 0); echo $((n+1)) > "${root}/n"; ${wmFail ? `[ $((n+1)) = ${wmFail} ] && { echo 'psql: read failed' >&2; exit 1; }; ` : ''}${wm === 'moving' ? 'printf "2026-12-30 10:00:%02d.000\\n" "$((n+1))"' : 'echo "2026-12-30 09:00:00.000"'};;
  *) echo 0;;
esac`);
  writeFileSync(join(root, 'kxlib.sh'), 'KX_ENV=test; KX_DB_MODE=host\n');
  if (!memMissing) writeFileSync(join(root, 'meminfo'), `MemTotal: 8000000 kB\nMemAvailable: ${mem} kB\n`);
  if (snapshot) writeFileSync(join(root, 'sw', 'snapshot.ok'), 'verified_utc=2026-12-30 09:00:00\n');
  const envPath = join(root, 'marketplace-split.env');
  if (envFile) writeFileSync(envPath, 'DATABASE_URL=stub\n');
  writeFileSync(join(root, 'run.sh'), `${lib}\n${sh}`);
  const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, TMPDIR: join(root, 'tmp'), KX_LIB: join(root, 'kxlib.sh'), KX_DOCKER: join(bin, 'docker'), KX_LOCK: join(root, 'lock'), KX_RUN: join(root, 'run'), KX_MARKETPLACE_ENV_FILE: envPath, KX_MARKETPLACE_SWITCH_STATE: join(root, 'sw'), KX_MEMINFO: join(root, 'meminfo') } });
  const res = { status: r.status, out: `${r.stdout}${r.stderr}`, log: existsSync(join(root, 'docker.log')) ? readFileSync(join(root, 'docker.log'), 'utf8') : '', sw: readdirSync(join(root, 'sw')), runLeft: readdirSync(join(root, 'run')), envExists: existsSync(envPath) };
  rmSync(root, { recursive: true, force: true });
  return res;
}
const FINAL = /^switch_preflight_automated=(PASS|FAIL) passed=(\d+) failed=(\d+) total=(\d+)/m;

test('control: pre-switch healthy host passes every automated row, prints the manual rows as pending, exit 0', () => {
  const r = run();
  assert.equal(r.status, 0, r.out);
  const m = r.out.match(FINAL); assert.ok(m, r.out);
  assert.deepEqual([m[1], m[3]], ['PASS', '0']);
  assert.equal(Number(m[2]) + Number(m[3]), Number(m[4]));
  for (const row of ['host_is_test_host_mode', 'no_deploy_running', 'disk_free_root_gib', 'host_mem_available_mib', 'marketplace_env_file_absent', 'marketplace_container_state', 'owner_platform_api_running_on_platform', 'shared_copy_quiet']) assert.match(r.out, new RegExp(`^check ${row}: PASS`, 'm'), row);
  assert.match(r.out, /^manual_pending=.*b2_verify_all.*pay_owner_op/m);
  assert.doesNotMatch(r.out, /^switch_preflight=PASS/m, 'never a bare PASS while rows are manual');
});

test('read only at run time: no state marker, no stop/start/rm/kill call, run directory removed, no secret printed', () => {
  const r = run({ snapshot: true });
  assert.deepEqual(r.sw, ['snapshot.ok']);
  assert.doesNotMatch(r.log, /^(stop|start|restart|rm|kill|run|compose|cp) /m);
  assert.deepEqual(r.runLeft, []);
  assert.doesNotMatch(r.out, /S3CRETVALUE|owner_role:/);
  assert.match(r.out, /database=platform/);
});

for (const [name, opts, row] of [
  ['env file present', { envFile: true }, 'marketplace_env_file_absent'],
  ['container running', { mpState: 'running' }, 'marketplace_container_state'],
  ['container restarting', { mpState: 'restarting' }, 'marketplace_container_state'],
  ['container state unreadable (docker down) is a FAIL, never "absent"', { dockerDown: true }, 'marketplace_container_state'],
  ['Pay owner not on the platform database', { ownerDb: 'kiorly_marketplace' }, 'owner_platform_api_running_on_platform'],
  ['Pay owner database unreadable', { dockerDown: true }, 'owner_platform_api_running_on_platform'],
  ['disk at or below 8 GiB', { disk: 8 * 1024 * 1024 }, 'disk_free_root_gib'],
  ['memory below 1024 MiB', { mem: 1023 * 1024 }, 'host_mem_available_mib'],
  ['deploy lock held', { lockFree: false }, 'no_deploy_running'],
  ['shared copy moving', { wm: 'moving' }, 'shared_copy_quiet'],
  ['disk free unreadable (df prints nothing)', { dfBroken: true }, 'disk_free_root_gib'],
  ['memory unreadable (meminfo missing)', { memMissing: true }, 'host_mem_available_mib'],
  ['first watermark read fails', { wmFail: 1 }, 'shared_copy_quiet'],
  ['second watermark read fails', { wmFail: 2 }, 'shared_copy_quiet'],
]) {
  test(`FAIL closed: ${name}`, () => {
    const r = run(opts);
    assert.notEqual(r.status, 0, r.out);
    assert.match(r.out, new RegExp(`^check ${row}: FAIL`, 'm'));
    const m = r.out.match(FINAL); assert.ok(m, r.out);
    assert.equal(m[1], 'FAIL');
    assert.match(r.out, new RegExp(`blockers=.*${row}`));
    assert.doesNotMatch(r.out, /switch_preflight_automated=PASS/);
  });
}

test('a non-TEST host is refused by the lib before any row runs', () => {
  const root = mkdtempSync(join(tmpdir(), 'mpq833n-'));
  writeFileSync(join(root, 'kxlib.sh'), 'KX_ENV=live; KX_DB_MODE=host\n');
  mkdirSync(join(root, 'run'));
  const r = spawnSync('bash', ['-c', `${lib}\n${sh}`], { encoding: 'utf8', env: { PATH: process.env.PATH, KX_LIB: join(root, 'kxlib.sh'), KX_RUN: join(root, 'run') } });
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 2);
  assert.doesNotMatch(r.stdout, /switch_preflight_automated/);
});
