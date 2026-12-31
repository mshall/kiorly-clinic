// Q-833 (AH-C2 gap map a-4): B3 pre-switch PREFLIGHT document `kiorly-test-marketplace-split-switch-preflight`. READ ONLY, TEST host only.
// Red-first. Pure file reads plus stubbed docker, df, flock, sleep and /proc/meminfo on a temp PATH: no AWS, no tofu, no database, no container.
// Scope of the automated document: rows 1 to 7, 14 and 19 of `_docs/separation/B3_PREFLIGHT_PROCEDURE_2026-12-31.md` section 4. Rows 8 to 13 and 15 to 18 need an unverified method
// (PF-2, PF-3) and stay manual: the document prints them as `manual_pending` and its final line is `switch_preflight_automated=PASS|FAIL`, never a bare PASS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { EXPECTED_ADD, EXPECTED_CHANGE, printTargets, checkAgentRolesPlan } from './agent-roles-plan-check.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const lib = rd('marketplacesplit-switch-lib.sh');
const tf = existsSync(join(dir, 'marketplacesplit-switch-preflight.tf')) ? rd('marketplacesplit-switch-preflight.tf') : '';
const sh = rd('marketplacesplit-switch-preflight.sh');
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');

const sw = rd('marketplacesplit-switch.tf');
const verify = rd('marketplacesplit-switch-verify.sh');
const checker = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'agent-roles-plan-check.mjs'), 'utf8');

test('B1 (PR 1053 review): NO new aws_ssm_document: the preflight rides in the approved switch-verify slot, the standalone .tf is gone, the document set stays at five', () => {
  assert.equal(existsSync(join(dir, 'marketplacesplit-switch-preflight.tf')), false, 'no standalone preflight .tf');
  assert.doesNotMatch(tf, /./, 'the preflight .tf file reads as empty');
  assert.deepEqual([...sw.matchAll(/resource "aws_ssm_document" "([a-z0-9_]+)"/g)].map((m) => m[1]).sort(),
    ['marketplace_split_switch_freeze', 'marketplace_split_switch_remove_env', 'marketplace_split_switch_snapshot', 'marketplace_split_switch_verify', 'marketplace_split_switch_write_env']);
  assert.doesNotMatch(sw + rd('marketplacesplit-roles.tf'), /switch[-_]preflight"/, 'no document named switch-preflight');
  assert.equal((sw.match(/Purpose = "T-11"/g) ?? []).length, 5);
  assert.doesNotMatch(sw, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
  // the verify document is an approved name in the saved-plan checker
  assert.match(checker, /'marketplace_split_switch_verify'/);
});

test('verify document: allow-listed parameter check=state|preflight (default state), preflight script wired by file(), dispatch after the lib, both views read only', () => {
  assert.match(sw, /check = \{ type = "String", description = "state \| preflight", allowedPattern = "\^\(state\|preflight\)\$", default = "state" \}/);
  assert.match(sw, /file\("\$\{path\.module\}\/marketplacesplit-switch-preflight\.sh"\)/);
  assert.match(sw, /file\("\$\{path\.module\}\/marketplacesplit-switch-verify\.sh"\)/);
  assert.match(sw, /mp_sw_verify_lines = "\$\{local\.mp_sw_lib\}\\nCHK=\\"\{\{check\}\}\\"\\nif \[ \\"\$CHK\\" = preflight \]/);
  assert.match(sw, /runCommand = split\("\\n", trimspace\(local\.mp_sw_verify_lines\)\)/);
});

function assembled(check) { // what SSM runs: lib, CHK, dispatch (the tf string, unescaped)
  const m = sw.match(/mp_sw_verify_lines = "(.*)"\n/)[1].replace(/\\n/g, '\n').replace(/\\"/g, '"')
    .replace('${local.mp_sw_lib}', () => lib).replace('${local.mp_sw_script_preflight}', () => sh).replace('${local.mp_sw_script_verify}', () => verify).replace('{{check}}', () => check);
  return m;
}
test('assembled verify document parses with bash -n for both check values', () => {
  for (const c of ['state', 'preflight']) execFileSync('bash', ['-n'], { input: assembled(c) });
});

test('N1: manual rows are keyed by the spec row numbers and names (10 rows, 8-13 and 15-18), the row-16 sub-ops are a separate list', () => {
  const spec = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../_docs/separation/B3_PREFLIGHT_PROCEDURE_2026-12-31.md'), 'utf8');
  const specRows = new Map([...spec.matchAll(/^\| (\d+) \| `([^`]+)`/gm)].map((m) => [Number(m[1]), m[2]]));
  const line = (k) => (sh.match(new RegExp(`^echo "${k}=([^"]*)"`, 'm')) ?? [])[1];
  const rows = line('manual_pending_rows').split(',').map(Number);
  assert.deepEqual(rows, [8, 9, 10, 11, 12, 13, 15, 16, 17, 18]);
  const names = line('manual_pending').split(',');
  assert.equal(names.length, 10);
  names.forEach((n, i) => assert.equal(specRows.get(rows[i]).replace(/\.<op>$/, ''), n, `row ${rows[i]}`));
  assert.deepEqual(line('row16_subops').split(','), ['getIntent', 'createIntent', 'refund', 'release', 'capture', 'hold', 'requestPayout', 'createPayLink']);
  const auto = [...sh.matchAll(/row ([a-z_]+) (?:PASS|FAIL)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(auto)].map((n) => [...specRows].find(([, v]) => v === n)?.[0]).sort((x, y) => x - y), [1, 2, 3, 4, 5, 6, 7, 14]);
  assert.equal(specRows.get(19), 'restore_point');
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
function run({ mpState = 'absent', ownerDb = 'platform', envFile = false, disk = 50000000, mem = 4000000, lockFree = true, wm = 'stable', snapshot = false, dockerDown = false, dfBroken = false, memMissing = false, wmFail = 0, check = 'preflight' } = {}) {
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
  writeFileSync(join(root, 'run.sh'), assembled(check));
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

test('check=state still runs the verify view and never the preflight rows', () => {
  const r = run({ check: 'state' });
  assert.match(r.out, /switch_verify=DONE/);
  assert.doesNotMatch(r.out, /switch_preflight_automated|^check /m);
});

test('B1 proof: the checker and the G-2 permission set stay at 33 names (includes b4-verify from PR 1056 and the 3 platform switch documents from PR 1115); the resource set this PR defines passes checkAgentRolesPlan strict', () => {
  assert.equal(printTargets().length, 33);
  assert.equal(printTargets().some((t) => t.includes('preflight') && t.includes('marketplace')), false);
  const names = [...rd('marketplacesplit-switch.tf').matchAll(/resource "aws_ssm_document" "([a-z0-9_]+)"/g)].map((m) => m[1]);
  assert.ok(names.every((n) => EXPECTED_ADD.includes(n) || EXPECTED_CHANGE.includes(n)), 'every document this PR touches is already one of the 33');
  const rc = (n, a) => ({ address: `aws_ssm_document.${n}`, type: 'aws_ssm_document', change: { actions: [a], before: {}, after: {} } });
  const plan = JSON.stringify({ resource_changes: [...EXPECTED_ADD.map((n) => rc(n, 'create')), ...EXPECTED_CHANGE.map((n) => rc(n, 'update'))] });
  const ok = checkAgentRolesPlan(plan, { planSha256: 'c'.repeat(64) });
  assert.equal(ok.verdict, 'PASS'); assert.deepEqual(ok.counts, { add: 19, change: 14, destroy: 0, noop: 0, other: 0 });
  const extra = JSON.stringify({ resource_changes: [...JSON.parse(plan).resource_changes, rc('marketplace_split_switch_preflight', 'create')] });
  assert.equal(checkAgentRolesPlan(extra, { planSha256: 'c'.repeat(64) }).verdict, 'STOP', 'an extra create/update outside the expected add/change split STOPs');
});
