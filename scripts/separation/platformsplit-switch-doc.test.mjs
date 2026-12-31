// A5 (31 Dec 2026, pre-H0): the platform SWITCH documents `kiorly-test-platform-split-switch-{write-env,remove-env,verify}` (platformsplit-switch*.sh, .sql, .tf). INERT, TEST only.
// Red-first: before this change none of these files exist, so every test below fails on the first read. Pure file reads plus a stubbed `docker`, `flock` on a temp PATH: no AWS, no tofu, no real database.
// The opt-in scratch run (PLATFORM_SWITCH_SCRATCH=1) uses a throwaway postgres:16 container with synthetic roles and the REAL roles apply SQL: no AWS, no credential, nothing outside the container.
// Exit-code contract of switch-verify (as the role checks): 0 clean, 1 findings, 2 could not check, fail closed; a connection error is never a pass. N7 (revocation) is neither performed nor scripted here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIGS, rolesOf, oldLoginOf, SCRATCH_PREFIX } from './rolecheck-matrix.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const lib = rd('platformsplit-switch-lib.sh');
const probeLibRaw = rd('platformsplit-switch-probe-lib.sh');
const probeSql = rd('platformsplit-switch-probe.sql');
const writeEnv = rd('platformsplit-switch-write-env.sh');
const removeEnv = rd('platformsplit-switch-remove-env.sh');
const verify = rd('platformsplit-switch-verify.sh');
const tf = rd('platformsplit-switch.tf');
const applySql = rd('platformsplit-roles-apply.sql');
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');
const cfg = CONFIGS.find((c) => c.key === 'platform');
const roles = rolesOf(cfg);
const sha = (s) => createHash('sha256').update(s).digest('hex');

// the documents exactly as `tofu plan` assembles them (same replacements as platformsplit-switch.tf)
const probeSha = sha(probeSql);
const probeLib = probeLibRaw.replace('@@PROBE_SQL@@', () => probeSql.replace(/\n$/, '')).replace('@@PROBE_SHA@@', () => probeSha);
const docs = {
  'write-env': `${lib}\n${probeLib}\n${writeEnv}`.trim(),
  'remove-env': `${lib}\n${removeEnv}`.trim(),
  verify: `${lib}\n${probeLib}\n${verify}`.trim(),
};

// ---------------------------------------------------------------- static: the document set, wiring, parameters
test('exactly three new T-11 documents under kiorly-test-platform-split-switch-*, no IAM resource, parameter allowlists, wired by file(), hash computed at plan time', () => {
  assert.deepEqual([...tf.matchAll(/resource "aws_ssm_document" "([a-z0-9_]+)"/g)].map((m) => m[1]).sort(), ['platform_split_switch_remove_env', 'platform_split_switch_verify', 'platform_split_switch_write_env']);
  assert.deepEqual([...tf.matchAll(/^\s+name\s{2,}=\s+"(kiorly-test-[^"]+)"/gm)].map((m) => m[1]).sort(),
    ['kiorly-test-platform-split-switch-remove-env', 'kiorly-test-platform-split-switch-verify', 'kiorly-test-platform-split-switch-write-env']);
  assert.equal((tf.match(/Purpose = "T-11"/g) ?? []).length, 3);
  assert.doesNotMatch(tf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission|aws_s3|aws_kms/);
  assert.equal((tf.match(/mode = \{ type = "String", description = "dry \| apply", allowedPattern = "\^\(dry\|apply\)\$", default = "dry" \}/g) ?? []).length, 2);
  assert.match(tf, /phase = \{ type = "String", .* allowedPattern = "\^\(preflight\|switched\)\$", default = "switched" \}/);
  for (const f of ['lib.sh', 'probe.sql', 'probe-lib.sh', 'write-env.sh', 'remove-env.sh', 'verify.sh']) assert.match(tf, new RegExp(`file\\("\\$\\{path\\.module\\}/platformsplit-switch-${f.replace('.', '\\.')}"\\)`));
  assert.match(tf, /platform_sw_probe_sha\s+= sha256\(local\.platform_sw_probe_sql\)/);
  assert.match(tf, /replace\(replace\(file\("\$\{path\.module\}\/platformsplit-switch-probe-lib\.sh"\), "@@PROBE_SQL@@", trimsuffix\(local\.platform_sw_probe_sql, "\\n"\)\), "@@PROBE_SHA@@", local\.platform_sw_probe_sha\)/);
  assert.match(tf, /runCommand = split\("\\n", trimspace\("\$\{local\.platform_sw_lib\}\\n\$\{local\.platform_sw_probe_lib\}\\n\$\{local\.platform_sw_script_write_env\}"\)\)/);
  assert.match(tf, /runCommand = split\("\\n", trimspace\("\$\{local\.platform_sw_lib\}\\n\$\{local\.platform_sw_script_remove_env\}"\)\)/);
  assert.match(tf, /runCommand = split\("\\n", trimspace\("\$\{local\.platform_sw_lib\}\\n\$\{local\.platform_sw_probe_lib\}\\n\$\{local\.platform_sw_script_verify\}"\)\)/);
  assert.equal(probeSql.endsWith('\n') && !probeSql.endsWith('\n\n'), true, 'the probe file ends with exactly one newline (heredoc embedding keeps the hash equal)');
  assert.match(sha(probeSql), /^[0-9a-f]{64}$/);
});

test('the assembled documents parse with bash -n, and the only double braces are the SSM parameters (mode, phase)', () => {
  for (const [k, d] of Object.entries(docs)) {
    execFileSync('bash', ['-n'], { input: d });
    const braces = [...d.matchAll(/\{\{[^}]*\}\}/g)].map((m) => m[0]);
    assert.deepEqual([...new Set(braces)], [k === 'verify' ? '{{phase}}' : '{{mode}}'], k);
  }
  assert.doesNotMatch(probeSql, /\{\{/);
});

test('N7 untouched: nothing here revokes, locks out, terminates, drops, rotates or grants (code lines of every new file)', () => {
  for (const [n, s] of Object.entries({ lib, probeLibRaw, writeEnv, removeEnv, verify, probeSql })) {
    const c = code(s);
    assert.doesNotMatch(c, /ALTER\s+(ROLE|USER|DATABASE)|\bREVOKE\b|\bDROP\s+\w+|CREATE\s+(ROLE|USER)|pg_terminate_backend|\bGRANT\s+\w+(\s*,\s*\w+)*\s+(ON|TO)\b|\bPASSWORD\s+'|rolcanlogin\s*=\s*false/i, n);
    assert.doesNotMatch(c, /kx_secret_put|kx_secret_set|openssl rand/, `${n}: no secret is written or generated`);
  }
  // the only rolcanlogin reference is the READ of the old login state by remove-env (rollback target guard)
  assert.match(code(removeEnv), /select rolcanlogin from pg_roles where rolname = '\$OLD'/);
  assert.doesNotMatch(code(writeEnv + verify + lib), /rolcanlogin/);
  assert.match(verify, /old_login_untouched=yes/);
});

test('the old login is never used as a connection identity: no psql -U $OLD, no old-login password key, comparison only', () => {
  for (const s of [lib, probeLibRaw, writeEnv, removeEnv, verify]) {
    const c = code(s);
    assert.doesNotMatch(c, /-U "?\$OLD"?|-U "?platform"?\b|-U "?kiorly_platform"?\b|\.platform_password|\.kiorly_platform_password|platform_password|kiorly_platform_password/);
  }
  assert.match(code(probeLibRaw), /-U "\$role"/);
  assert.match(code(lib), /svc_role\(\) \{ case "\$1" in api\) echo kiorly_platform_runtime;; jobs\) echo kiorly_platform_jobs;; \*\) return 1;; esac; \}/);
  assert.match(code(lib), /svc_key\(\) \{ printf '%s_password' "\$\(svc_role "\$1"\)"; \}/);
  assert.equal(roles.runtime, 'kiorly_platform_runtime'); assert.equal(roles.jobs, 'kiorly_platform_jobs');
  assert.equal(oldLoginOf(cfg), 'platform');
  assert.match(lib, /^OLD="\$\{KX_PLATFORM_OLD_LOGIN:-platform\}"$/m);
  assert.match(lib, /case "\$OLD" in platform\|kiorly_platform\) ;; \*\) echo "refused: old login name not in the allowlist"; exit 2;; esac/);
});

test('probe SQL: writes are WHERE false only, tables and grants are exactly those of the roles apply SQL and the matrix config (no grant assumed beyond it)', () => {
  const stmts = code(probeSql).split(';').map((x) => x.trim().replace(/\s+/g, ' ')).filter((x) => /^(UPDATE|DELETE|INSERT|TRUNCATE|CREATE|ALTER|DROP)/i.test(x));
  assert.ok(stmts.length === 4, `four write statements, got ${stmts.length}`);
  for (const s of stmts) assert.match(s, /^(UPDATE public\."[A-Za-z]+" SET id = id|DELETE FROM public\."[A-Za-z]+") WHERE false$/, s);
  assert.doesNotMatch(code(probeSql), /\bINSERT\b|\bTRUNCATE\b|\bCOMMIT\b/im);
  const [apiPart, jobsPart] = code(probeSql).slice(code(probeSql).indexOf('\\if :is_api')).split(/^\\else$/m);
  for (const t of cfg.sample) assert.match(apiPart, new RegExp(`public\\."${t}"`), `api probes ${t}`);
  for (const t of cfg.jobs) assert.match(jobsPart, new RegExp(`public\\."${t}"`), `jobs probes ${t}`);
  for (const t of ['PatientProfile', 'FlagValue', ...cfg.jobsReadDenied]) assert.doesNotMatch(jobsPart, new RegExp(`public\\."${t}"`), `jobs never touches ${t}`);
  assert.match(applySql, /FOREACH t IN ARRAY ARRAY\['OutboxEvent','InboxEvent'\]/);
  assert.match(applySql, /GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kiorly_platform_runtime/);
  assert.match(probeSql, /old_member=/);
  assert.equal((probeSql.match(/probe step=/g) ?? []).length, 8, 'four steps per service');
  assert.match(code(probeLibRaw), /PROBE_STEPS=4/);
});

test('no password reaches stdout: no echo or printf of a password variable, no set -x, no account or host shape', () => {
  for (const s of [lib, probeLibRaw, writeEnv, removeEnv, verify]) {
    const c = code(s);
    assert.doesNotMatch(c, /set -x|\b\d{12}\b|arn:aws|(AKIA|ASIA)[A-Z0-9]{12,}/);
    assert.doesNotMatch(c, /echo[^\n|>]*\$\{?pw\b|echo[^\n|>]*\$PGBAG|printf[^\n]*\$\{?pw\}?[^\n>]*(\n|$)(?![^\n]*>)/);
  }
  // the only place a password is expanded into a string: the env file body, redirected to the 0600 file
  const lines = code(writeEnv).split('\n').filter((l) => /"\$pw"|\$pw\b/.test(l));
  for (const l of lines) assert.match(l, /pw="\$\(jq -r|> "\$f\.new"/, l);
});

// ---------------------------------------------------------------- behavioural harness (stubbed docker and flock)
const FAKE_DOCKER = readFileSync(join(here, 'fixtures/platformsplit-switch-fake-docker.sh'), 'utf8');

const goodBag = { kiorly_platform_runtime_password: 'run-secret-Q9x', kiorly_platform_jobs_password: 'jobs-secret-Z7y', platform_password: 'old-secret-L3k' };
const cenvApi = (role = 'kiorly_platform_runtime', migrate = 'false') => JSON.stringify([`DATABASE_URL=postgresql://${role}:xx@postgres:5432/platform`, 'NODE_ENV=production', ...(migrate === null ? [] : [`PRISMA_MIGRATE_ON_BOOT=${migrate}`])]);
const cenvJobs = (role = 'kiorly_platform_jobs') => JSON.stringify([`DATABASE_URL=postgresql://${role}:xx@postgres:5432/platform`, 'JOBS_ENABLED=true']);

function harness(kind, params, { bag = goodBag, env = 'test', extra = {}, files = {}, docOverride, preState = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'a5sw-'));
  const bin = join(root, 'bin'); mkdirSync(bin);
  const put = (n, body) => { writeFileSync(join(bin, n), body.startsWith('#!') ? body : `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
  put('docker', FAKE_DOCKER);
  put('flock', 'exit "${STUB_FLOCK:-0}"');
  const envDir = join(root, 'env'); mkdirSync(envDir);
  writeFileSync(join(envDir, 'platform.env'), 'DATABASE_URL=postgresql://platform:old-secret-L3k@postgres:5432/platform\n');
  for (const [n, c] of Object.entries(files)) { writeFileSync(join(envDir, n), c); chmodSync(join(envDir, n), n.endsWith('.bad') ? 0o644 : 0o600); }
  writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=${env}\nKX_DB_MODE=host\nkx_secret_get() { printf '%s' '${typeof bag === 'string' ? bag : JSON.stringify(bag)}'; }\n`);
  let t = docOverride ?? docs[kind];
  for (const [k, v] of Object.entries(params)) t = t.replaceAll(`{{${k}}}`, v);
  writeFileSync(join(root, 'run.sh'), t);
  const sw = join(root, 'state'); const run = join(root, 'run'); mkdirSync(run);
  const r = spawnSync('bash', [join(root, 'run.sh')], {
    encoding: 'utf8',
    env: { PATH: `${bin}:${process.env.PATH}`, KX_LIB: join(root, 'kxlib.sh'), KX_PG_CONTAINER: 'stubpg', KX_LOCK: join(root, 'lock'), KX_RUN: run, KX_PLATFORM_SWITCH_STATE: sw,
      KX_PLATFORM_API_ENV_FILE: join(envDir, 'platform-database.env'), KX_PLATFORM_JOBS_ENV_FILE: join(envDir, 'platform-jobs-database.env'), KX_PLATFORM_ENV: join(envDir, 'platform.env'),
      STUB_LOG: join(root, 'docker.log'), STUB_CENV_kx_test_platform_api_1: cenvApi(), STUB_CENV_kx_test_platform_jobs_1: cenvJobs(), ...extra },
  });
  const log = existsSync(join(root, 'docker.log')) ? readFileSync(join(root, 'docker.log'), 'utf8') : '';
  const out = `${r.stdout}${r.stderr}`;
  const after = { envFiles: readdirSync(envDir).sort(), state: existsSync(sw) ? readdirSync(sw).sort() : [], run: readdirSync(run) };
  const read = (n) => (existsSync(join(envDir, n)) ? readFileSync(join(envDir, n), 'utf8') : null);
  const mode = (n) => (existsSync(join(envDir, n)) ? (statSync(join(envDir, n)).mode & 0o777).toString(8) : null);
  const platformEnv = read('platform.env');
  const apiFile = read('platform-database.env'), jobsFile = read('platform-jobs-database.env');
  const apiMode = mode('platform-database.env'), jobsMode = mode('platform-jobs-database.env');
  rmSync(root, { recursive: true, force: true });
  return { status: r.status, out, log, after, apiFile, jobsFile, apiMode, jobsMode, platformEnv };
}
const V = (phase, o = {}) => harness('verify', { phase }, { ...o, files: { 'platform-database.env': 'DATABASE_URL=postgresql://kiorly_platform_runtime:run-secret-Q9x@postgres:5432/platform\n', 'platform-jobs-database.env': 'DATABASE_URL=postgresql://kiorly_platform_jobs:jobs-secret-Z7y@postgres:5432/platform\n', ...(o.files ?? {}) } });
const rowOf = (out, re) => out.split('\n').filter((l) => re.test(l)).map((l) => l.replace(/ {2,}/g, ' '));
const noSecrets = (r) => { for (const s of ['run-secret-Q9x', 'jobs-secret-Z7y', 'old-secret-L3k']) assert.ok(!r.out.includes(s), `password ${s.slice(0, 4)}.. never printed`); };

// ---------------------------------------------------------------- verify: the proof
test('verify switched, everything on the independent logins: PASS per service, exit 0, RESULT PASS, nothing printed that is a password, nothing written', () => {
  const r = V('switched');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /^service api verdict=PASS$/m); assert.match(r.out, /^service jobs verdict=PASS$/m);
  assert.match(r.out, /^RESULT PASS$/m);
  assert.match(r.out, /^SUMMARY phase=switched services=2 checks=\d+ findings=0 could_not_check=0 old_login_untouched=yes$/m);
  for (const n of ['api_login_probe', 'api_env_file', 'api_effective_login', 'api_migrate_on_boot', 'jobs_login_probe', 'jobs_env_file', 'jobs_effective_login']) assert.equal(rowOf(r.out, new RegExp(`^${n} +PASS`)).length, 1, n);
  assert.match(r.out, /info platform_env_login=platform database=platform/);
  noSecrets(r);
  assert.deepEqual(r.after.envFiles, ['platform-database.env', 'platform-jobs-database.env', 'platform.env']); assert.deepEqual(r.after.state, []); assert.deepEqual(r.after.run, [], 'run directory cleaned');
  assert.doesNotMatch(r.log, /\b(rm|stop|start|restart|kill|pause|update|run)\b .*kx-test/, 'read only: no container is changed');
  assert.doesNotMatch(r.log, /-U postgres/, 'verify never uses the superuser');
  for (const l of r.log.split('\n').filter((x) => x.includes('psql'))) assert.match(l, /-U (kiorly_platform_runtime|kiorly_platform_jobs) /, l.replace(/PGPASSWORD=\S+/, 'PGPASSWORD=<>'));
});

test('verify connects as the INDEPENDENT login of each service and never as the old login', () => {
  const r = V('switched');
  const conns = r.log.split('\n').filter((x) => x.includes('psql -h postgres'));
  assert.equal(conns.length, 2);
  assert.match(conns[0], /-U kiorly_platform_runtime -d platform .*svc=api/); assert.match(conns[1], /-U kiorly_platform_jobs -d platform .*svc=jobs/);
  assert.ok(conns.every((c) => !/-U platform\b|-U kiorly_platform /.test(c)));
});

test('NEGATIVE old login selected: a container whose effective DATABASE_URL still names the old login is a FINDING naming it (exit 1), per service', () => {
  const r = V('switched', { extra: { STUB_CENV_kx_test_platform_api_1: cenvApi('platform') } });
  assert.equal(r.status, 1, r.out);
  assert.match(rowOf(r.out, /^api_effective_login/)[0], /FAIL .*runs on the OLD login platform, not kiorly_platform_runtime/);
  assert.match(r.out, /^service api verdict=FAIL findings=1$/m); assert.match(r.out, /^service jobs verdict=PASS$/m);
  assert.match(r.out, /^RESULT FAIL$/m);
  const j = V('switched', { extra: { STUB_CENV_kx_test_platform_jobs_1: cenvJobs('kiorly_platform') } });
  assert.equal(j.status, 1); assert.match(rowOf(j.out, /^jobs_effective_login/)[0], /OLD login kiorly_platform/);
});

test('NEGATIVE old login in the per-service env file, a file with another role, and a wrong file mode are findings; an absent file is a finding when switched and information in preflight', () => {
  let r = V('switched', { files: { 'platform-database.env': 'DATABASE_URL=postgresql://platform:old-secret-L3k@postgres:5432/platform\n' } });
  assert.equal(r.status, 1, r.out); assert.match(rowOf(r.out, /^api_env_file/)[0], /FAIL \(the file names the OLD login platform\)/); noSecrets(r);
  r = V('switched', { files: { 'platform-jobs-database.env': 'DATABASE_URL=postgresql://kiorly_platform_runtime:x@postgres:5432/platform\n' } });
  assert.equal(r.status, 1); assert.match(rowOf(r.out, /^jobs_env_file/)[0], /FAIL \(role=kiorly_platform_runtime database=platform mode600=yes, expected kiorly_platform_jobs/);
  r = V('switched', { files: { 'platform-database.env': 'DATABASE_URL=postgresql://kiorly_platform_runtime:x@postgres:5432/kiorly_provider\n' } });
  assert.equal(r.status, 1); assert.match(rowOf(r.out, /^api_env_file/)[0], /database=kiorly_provider/);
  r = harness('verify', { phase: 'switched' }, { files: {} });
  assert.equal(r.status, 1, r.out); assert.match(rowOf(r.out, /^api_env_file/)[0], /FAIL \(absent/);
  r = harness('verify', { phase: 'preflight' }, { files: {} });
  assert.equal(r.status, 0, r.out); assert.match(rowOf(r.out, /^api_env_file/)[0], /INFO \(absent: not switched yet\)/);
});

test('NEGATIVE missing independent credential key: exit 2 (could not check), RESULT INCOMPLETE, never 0, never a login attempt for that service, no password in the output', () => {
  for (const k of ['kiorly_platform_runtime_password', 'kiorly_platform_jobs_password']) {
    const bag = { ...goodBag }; delete bag[k];
    const r = V('switched', { bag });
    assert.equal(r.status, 2, r.out);
    assert.match(r.out, /RESULT INCOMPLETE/); assert.doesNotMatch(r.out, /RESULT PASS/);
    assert.match(r.out, /CNC +\(could not check: credential-key-missing\)/);
    assert.match(r.out, /verdict=INCOMPLETE/);
    const role = k.replace('_password', '');
    assert.equal(r.log.split('\n').filter((l) => l.includes(`-U ${role} `)).length, 0, 'no connection attempt without the key');
    noSecrets(r);
  }
  // the old login password in the bag must NOT stand in for a missing independent key
  const r = V('switched', { bag: { platform_password: 'old-secret-L3k' } });
  assert.equal(r.status, 2, r.out); assert.equal(r.log.split('\n').filter((l) => l.includes('psql -h postgres')).length, 0);
  assert.equal(V('switched', { bag: 'not json at all' }).status, 2);
});

test('NEGATIVE connection error is never a pass: server down, timeout, docker down, no answer, cut output all exit 2 with RESULT INCOMPLETE', () => {
  for (const ex of [{ STUB_LOGIN_kiorly_platform_runtime: 'down' }, { STUB_LOGIN_kiorly_platform_jobs: 'timeout' }, { STUB_LOGIN_kiorly_platform_runtime: 'nothing' }, { STUB_DOCKER_DOWN: '1' }, { STUB_NODONE: '1' }, { STUB_STEPS: '3' }]) {
    const r = V('switched', { extra: ex });
    assert.equal(r.status, 2, `${JSON.stringify(ex)}\n${r.out}`);
    assert.match(r.out, /RESULT INCOMPLETE/); assert.doesNotMatch(r.out, /RESULT PASS/);
  }
  const p = V('preflight', { extra: { STUB_DOCKER_DOWN: '1' } });
  assert.equal(p.status, 2, 'preflight is also fail closed'); assert.doesNotMatch(p.out, /RESULT PASS/);
});

test('NEGATIVE a definite refusal by the server is a FINDING (exit 1): NOLOGIN, wrong password, missing grant; with the SQLSTATE named', () => {
  let r = V('switched', { extra: { STUB_LOGIN_kiorly_platform_runtime: '28000' } });
  assert.equal(r.status, 1, r.out); assert.match(rowOf(r.out, /^api_login_probe/)[0], /FAIL .*sqlstate=28000/);
  r = V('switched', { extra: { STUB_LOGIN_kiorly_platform_jobs: '28P01' } });
  assert.equal(r.status, 1); assert.match(rowOf(r.out, /^jobs_login_probe/)[0], /sqlstate=28P01/); assert.match(r.out, /^service jobs verdict=FAIL/m); assert.match(r.out, /^service api verdict=PASS/m);
  r = V('switched', { extra: { STUB_LOGIN_kiorly_platform_jobs: '42501' } });
  assert.equal(r.status, 1); assert.match(rowOf(r.out, /^jobs_login_probe/)[0], /sqlstate=42501/);
});

test('NEGATIVE the probe must run as the independent role: another user, another database or membership of the old login is a finding', () => {
  let r = V('switched', { extra: { STUB_IDENT_USER: 'platform' } });
  assert.equal(r.status, 1, r.out); assert.match(rowOf(r.out, /^api_login_probe/)[0], /FAIL \(probe ran as user=platform/);
  r = V('switched', { extra: { STUB_IDENT_DB: 'kiorly_provider' } }); assert.equal(r.status, 1);
  r = V('switched', { extra: { STUB_OLDM: 't' } }); assert.equal(r.status, 1, r.out); assert.match(rowOf(r.out, /^api_login_probe/)[0], /old_member=t/);
});

test('switched: container absent or unreadable is could-not-check (exit 2); no DATABASE_URL in its environment likewise; api must not migrate on boot with the runtime login', () => {
  for (const st of ['absent', 'unreadable']) {
    const r = V('switched', { extra: { STUB_STATE_kx_test_platform_api_1: st } });
    assert.equal(r.status, 2, r.out); assert.match(rowOf(r.out, /^api_effective_login/)[0], new RegExp(`CNC .*is ${st}`));
  }
  let r = V('switched', { extra: { STUB_CENV_kx_test_platform_jobs_1: '["NODE_ENV=production"]' } });
  assert.equal(r.status, 2, r.out); assert.match(rowOf(r.out, /^jobs_effective_login/)[0], /CNC .*no DATABASE_URL/);
  for (const m of ['true', null]) {
    r = V('switched', { extra: { STUB_CENV_kx_test_platform_api_1: cenvApi('kiorly_platform_runtime', m) } });
    assert.equal(r.status, 1, r.out); assert.match(rowOf(r.out, /^api_migrate_on_boot/)[0], /FAIL \(PRISMA_MIGRATE_ON_BOOT=(true|unset)/);
  }
});

test('switched: only a RUNNING container can pass; exited, restarting, dead, created, paused are findings (exit 1), preflight stays informational', () => {
  for (const svc of ['api', 'jobs']) {
    const key = `STUB_STATE_kx_test_platform_${svc}_1`;
    const ok = V('switched', { extra: { [key]: 'running' } });
    assert.equal(ok.status, 0, ok.out);
    for (const st of ['exited', 'restarting', 'dead', 'created', 'paused']) {
      const r = V('switched', { extra: { [key]: st } });
      assert.equal(r.status, 1, `${svc} ${st}\n${r.out}`);
      assert.match(rowOf(r.out, new RegExp(`^${svc}_effective_login`))[0], new RegExp(`FAIL .*state=${st}, not running`));
      assert.match(r.out, /^RESULT FAIL$/m); assert.doesNotMatch(r.out, /RESULT PASS/);
      const p = V('preflight', { extra: { [key]: st } });
      assert.equal(p.status, 0, p.out); assert.match(rowOf(p.out, new RegExp(`^${svc}_effective_login`))[0], /INFO/);
    }
    for (const st of ['absent', 'unreadable']) assert.equal(V('switched', { extra: { [key]: st } }).status, 2, `${svc} ${st}`);
  }
});

test('the probe is rolled back: the pipeline is exactly BEGIN, the probe, ROLLBACK; no COMMIT or END anywhere in the probe lib, verify script or probe SQL; no password in argv', () => {
  const pc = code(probeLibRaw);
  const pipes = pc.split('\n').filter((l) => l.includes('PROBE_SQL"') && l.includes('BEGIN'));
  assert.equal(pipes.length, 1);
  assert.match(pipes[0], /\{ echo 'BEGIN;'; cat "\$PROBE_SQL"; echo 'ROLLBACK;'; \} \| PGPASSWORD="\$pw" "\$DK" exec -i -e PGPASSWORD -e /);
  assert.equal((pc.match(/echo '[A-Z]+;'/g) ?? []).join(' '), "echo 'BEGIN;' echo 'ROLLBACK;'");
  assert.doesNotMatch(code(probeSql), /\bCOMMIT\b|\bABORT\b|\bSAVEPOINT\b|^\s*END\s*;|\\set\s+AUTOCOMMIT|autocommit/im);
  for (const [n, x] of Object.entries({ probeLibRaw, verify, writeEnv, lib })) assert.doesNotMatch(code(x), /(?<!\\)\b(COMMIT|ABORT|SAVEPOINT)\b|\\set\s+AUTOCOMMIT|autocommit/i, n);
  assert.doesNotMatch(code(probeLibRaw), /-e PGPASSWORD=/);
  // mutant: ROLLBACK -> COMMIT must turn the static assertion red
  const mut = probeLibRaw.replace("echo 'ROLLBACK;'", "echo 'COMMIT;'");
  assert.notEqual(mut, probeLibRaw);
  assert.notEqual((code(mut).match(/echo '[A-Z]+;'/g) ?? []).join(' '), "echo 'BEGIN;' echo 'ROLLBACK;'");
});

test('preflight: logins are required, env file and effective connection are information (a not-yet-switched host passes with the old login still effective)', () => {
  const r = harness('verify', { phase: 'preflight' }, { files: {}, extra: { STUB_CENV_kx_test_platform_api_1: cenvApi('platform', 'true'), STUB_CENV_kx_test_platform_jobs_1: cenvJobs('platform'), STUB_STATE_kx_test_platform_jobs_1: 'absent' } });
  assert.equal(r.status, 0, r.out);
  assert.match(rowOf(r.out, /^api_effective_login/)[0], /INFO .*role=platform .*not required to be independent/); assert.match(rowOf(r.out, /^jobs_effective_login/)[0], /INFO \(container .* is absent\)/);
  assert.match(r.out, /RESULT PASS/); assert.match(r.out, /phase=preflight/);
  const bad = harness('verify', { phase: 'preflight' }, { files: {}, extra: { STUB_LOGIN_kiorly_platform_runtime: '42501' } });
  assert.equal(bad.status, 1, 'a failing independent login blocks even the preflight');
});

test('refusals before any docker call: unknown phase, non-TEST host, non-host database mode, foreign database name, foreign old-login name', () => {
  let r = harness('verify', { phase: 'x;rm -rf /' }); assert.equal(r.status, 2); assert.match(r.out, /refused: unknown phase/); assert.equal(r.log, '');
  r = harness('verify', { phase: 'switched' }, { env: 'live' }); assert.equal(r.status, 2); assert.match(r.out, /refused: not the TEST host/); assert.equal(r.log, '');
  r = harness('verify', { phase: 'switched' }, { extra: { KX_PLATFORM_DB: 'kiorly_provider' } }); assert.equal(r.status, 2); assert.match(r.out, /database name not in the allowlist/); assert.equal(r.log, '');
  r = harness('verify', { phase: 'switched' }, { extra: { KX_PLATFORM_OLD_LOGIN: 'postgres' } }); assert.equal(r.status, 2); assert.match(r.out, /old login name not in the allowlist/); assert.equal(r.log, '');
});

test('hash gate: a probe SQL that differs from the reviewed constant refuses before any connection (exit 6)', () => {
  const tampered = docs.verify.replace('SELECT \'probe done svc=\'', 'SELECT \'probe done svc=\' || \'x\' --\'');
  assert.notEqual(tampered, docs.verify);
  for (const [kind, doc, params] of [['verify', tampered, { phase: 'switched' }]]) {
    const r = harness(kind, params, { docOverride: doc });
    assert.equal(r.status, 6, r.out); assert.match(r.out, /refused: probe sql hash differs from the reviewed constant/); assert.equal(r.log, '');
  }
  const w = docs['write-env'].replace(/DELETE FROM public\."OutboxEvent" WHERE false;/, 'DELETE FROM public."OutboxEvent";');
  assert.notEqual(w, docs['write-env']);
  const r = harness('write-env', { mode: 'apply' }, { docOverride: w });
  assert.equal(r.status, 6); assert.equal(r.log, ''); assert.deepEqual(r.after.envFiles, ['platform.env']);
});

// ---------------------------------------------------------------- write-env
test('write-env dry: all checks, nothing written, nothing started; the plan names the two files and DATABASE_URL only', () => {
  const r = harness('write-env', { mode: 'dry' });
  assert.equal(r.status, 0, r.out); assert.match(r.out, /switch_write_env=DRY_READY/);
  assert.match(r.out, /would_write=.*platform-database\.env and .*platform-jobs-database\.env \(0600\), one name each: DATABASE_URL/);
  assert.deepEqual(r.after.envFiles, ['platform.env']); assert.deepEqual(r.after.state, []);
  assert.doesNotMatch(r.log, /\b(rm|stop|start|restart|kill)\b/); noSecrets(r);
});

test('write-env apply: two files, 0600, one DATABASE_URL each with the INDEPENDENT role on platform, state marker, no password in the output, platform.env untouched, no container touched', () => {
  const r = harness('write-env', { mode: 'apply' });
  assert.equal(r.status, 0, r.out); assert.match(r.out, /switch_write_env=APPLIED/);
  assert.equal(r.apiFile, 'DATABASE_URL=postgresql://kiorly_platform_runtime:run-secret-Q9x@postgres:5432/platform\n');
  assert.equal(r.jobsFile, 'DATABASE_URL=postgresql://kiorly_platform_jobs:jobs-secret-Z7y@postgres:5432/platform\n');
  assert.equal(r.apiMode, '600'); assert.equal(r.jobsMode, '600');
  assert.equal(r.platformEnv, 'DATABASE_URL=postgresql://platform:old-secret-L3k@postgres:5432/platform\n');
  assert.deepEqual(r.after.state, ['env.state']);
  assert.match(r.out, /env_file=written service=api mode=600 role=kiorly_platform_runtime database=platform names: DATABASE_URL/);
  assert.match(r.out, /PRISMA_MIGRATE_ON_BOOT=false/);
  noSecrets(r);
  assert.doesNotMatch(r.log, /\b(rm|stop|start|restart|kill|pause|run)\b .*kx-test/);
  assert.deepEqual(r.after.run, []);
});

test('write-env refuses (writes nothing): a file already exists (7), missing independent key (5), a refused or silent login (5), a deploy lock (75), the old login password never stands in', () => {
  let r = harness('write-env', { mode: 'apply' }, { files: { 'platform-database.env': 'DATABASE_URL=x\n' } });
  assert.equal(r.status, 7, r.out); assert.match(r.out, /switch_write_env=REFUSED blockers=.*api_env_file_absent/); assert.equal(r.jobsFile, null); assert.equal(r.apiFile, 'DATABASE_URL=x\n');
  r = harness('write-env', { mode: 'apply' }, { bag: { platform_password: 'old-secret-L3k', kiorly_platform_runtime_password: 'run-secret-Q9x' } });
  assert.equal(r.status, 5, r.out); assert.match(r.out, /jobs_independent_login: REFUSED \(could not check: credential-key-missing\)/); assert.equal(r.apiFile, null); assert.equal(r.jobsFile, null); noSecrets(r);
  for (const ex of [{ STUB_LOGIN_kiorly_platform_jobs: '28000' }, { STUB_LOGIN_kiorly_platform_runtime: 'down' }, { STUB_LOGIN_kiorly_platform_runtime: '42501' }, { STUB_IDENT_USER: 'platform' }]) {
    r = harness('write-env', { mode: 'apply' }, { extra: ex }); assert.equal(r.status, 5, `${JSON.stringify(ex)}\n${r.out}`); assert.equal(r.apiFile, null); assert.equal(r.jobsFile, null); assert.deepEqual(r.after.state, []);
  }
  r = harness('write-env', { mode: 'apply' }, { extra: { STUB_FLOCK: '1' } });
  assert.equal(r.status, 75, r.out); assert.equal(r.apiFile, null);
  r = harness('write-env', { mode: 'bogus' }); assert.equal(r.status, 2); assert.equal(r.log, '');
  r = harness('write-env', { mode: 'dry' }, { extra: { STUB_LOGIN_kiorly_platform_jobs: '28000' } });
  assert.equal(r.status, 0); assert.match(r.out, /switch_write_env=DRY_NOT_READY blockers=.*jobs_independent_login/);
});

// ---------------------------------------------------------------- remove-env
test('remove-env: dry plans, apply deletes both files and only them; platform.env and the old login are untouched; absent files are fine', () => {
  const f = { 'platform-database.env': 'DATABASE_URL=a\n', 'platform-jobs-database.env': 'DATABASE_URL=b\n' };
  let r = harness('remove-env', { mode: 'dry' }, { files: f });
  assert.equal(r.status, 0, r.out); assert.match(r.out, /switch_remove_env=DRY_READY/); assert.deepEqual(r.after.envFiles, ['platform-database.env', 'platform-jobs-database.env', 'platform.env']);
  r = harness('remove-env', { mode: 'apply' }, { files: f });
  assert.equal(r.status, 0, r.out); assert.match(r.out, /switch_remove_env=APPLIED/); assert.deepEqual(r.after.envFiles, ['platform.env']); assert.deepEqual(r.after.state, ['rollback.state']);
  assert.equal(r.platformEnv, 'DATABASE_URL=postgresql://platform:old-secret-L3k@postgres:5432/platform\n');
  assert.doesNotMatch(r.log, /\b(rm|stop|start|restart|kill)\b .*kx-test/);
  r = harness('remove-env', { mode: 'apply' });
  assert.equal(r.status, 0); assert.match(r.out, /switch_remove_env=NOTHING_TO_DO/);
  r = harness('remove-env', { mode: 'apply' }, { files: { 'platform-jobs-database.env': 'DATABASE_URL=b\n' } });
  assert.equal(r.status, 0); assert.deepEqual(r.after.envFiles, ['platform.env']);
});

test('remove-env refuses when the rollback target is dead or unknown (old login NOLOGIN: 8, unreadable: 9) and during a deploy (75); nothing is deleted', () => {
  const f = { 'platform-database.env': 'DATABASE_URL=a\n', 'platform-jobs-database.env': 'DATABASE_URL=b\n' };
  let r = harness('remove-env', { mode: 'apply' }, { files: f, extra: { STUB_OLD_CANLOGIN: 'f' } });
  assert.equal(r.status, 8, r.out); assert.match(r.out, /rollback_target: REFUSED \(the old login platform is NOLOGIN/); assert.equal(r.after.envFiles.length, 3);
  r = harness('remove-env', { mode: 'apply' }, { files: f, extra: { STUB_OLD_CANLOGIN: 'unreadable' } });
  assert.equal(r.status, 9, r.out); assert.equal(r.after.envFiles.length, 3);
  r = harness('remove-env', { mode: 'apply' }, { files: f, extra: { STUB_FLOCK: '1' } });
  assert.equal(r.status, 75, r.out); assert.equal(r.after.envFiles.length, 3);
  r = harness('remove-env', { mode: 'dry' }, { files: f, extra: { STUB_OLD_CANLOGIN: 'f' } });
  assert.equal(r.status, 0); assert.match(r.out, /DRY_NOT_READY blockers=.*rollback_target/);
});

// ---------------------------------------------------------------- mutants: each is one change to the verify document and must change the outcome of its scenario
const mutants = {
  'a could-not-check probe counted as a pass': { from: '*) row "${s}_login_probe" CNC "(could not check: $PR_CODE)";;', to: '*) row "${s}_login_probe" PASS "(skipped)";;', args: { extra: { STUB_LOGIN_kiorly_platform_runtime: 'down' } }, status: 2 },
  'the effective-login check removed (old login accepted)': { from: 'elif [ "$er" = "$r" ] && [ "$ed" = "$DB" ]; then row "${s}_effective_login" PASS', to: 'elif true; then row "${s}_effective_login" PASS', args: { extra: { STUB_CENV_kx_test_platform_api_1: cenvApi('platform') } }, status: 1 },
  'findings no longer fail the document': { from: 'if [ "$NF" -gt 0 ]; then echo "RESULT FAIL"; exit 1; fi', to: 'if [ "$NF" -gt 0 ]; then echo "RESULT FAIL"; fi', args: { extra: { STUB_LOGIN_kiorly_platform_jobs: '28P01' } }, status: 1 },
  'could-not-check no longer fails the document': { from: 'if [ "$NC" -gt 0 ]; then echo "RESULT INCOMPLETE"; exit 2; fi', to: 'if [ "$NC" -gt 0 ]; then echo "RESULT INCOMPLETE"; fi', args: { extra: { STUB_DOCKER_DOWN: '1' } }, status: 2 },
  'a missing credential key falls back to the old login password': { from: 'if [ -z "$pw" ]; then PR_CODE="credential-key-missing"; return 0; fi', to: 'if [ -z "$pw" ]; then pw="$(jq -r \'.platform_password // empty\' <<<"$PGBAG")"; fi', args: { bag: { platform_password: 'old-secret-L3k' } }, status: 2 },
  'the probe identity is not compared (any user accepted)': { from: 'if [ "$PR_USER" = "$r" ] && [ "$PR_DB" = "$DB" ] && [ "$PR_OLDM" != t ]; then row "${s}_login_probe" PASS', to: 'if true; then row "${s}_login_probe" PASS', args: { extra: { STUB_IDENT_USER: 'platform' } }, status: 1 },
};
for (const [name, m] of Object.entries(mutants)) {
  test(`mutant killed: ${name}`, () => {
    assert.ok(docs.verify.includes(m.from), `the mutation target exists: ${m.from.slice(0, 60)}`);
    const clean = V('switched', m.args);
    assert.equal(clean.status, m.status, `the real document follows the contract\n${clean.out}`);
    const mutated = docs.verify.replace(m.from, () => m.to);
    assert.notEqual(mutated, docs.verify);
    const r = V('switched', { ...m.args, docOverride: mutated });
    assert.notEqual(r.status, m.status, `the mutant changes the exit code (${r.status}); the scenario kills it`);
  });
}

// ---------------------------------------------------------------- opt-in scratch run: real PostgreSQL in a throwaway container, the REAL roles apply SQL, the REAL probe through the assembled document
// PLATFORM_SWITCH_SCRATCH=1 node --test scripts/separation/platformsplit-switch-doc.test.mjs
const scratchOn = process.env.PLATFORM_SWITCH_SCRATCH === '1';
const dk = (args, input) => spawnSync('docker', args, { input, encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 28 });

function scratch(fn) {
  const name = `${SCRATCH_PREFIX}a5sw-${Math.random().toString(16).slice(2, 10)}`;
  const adminPw = Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);
  const pw = { migrator: `m${Math.random().toString(16).slice(2, 12)}`, runtime: `r${Math.random().toString(16).slice(2, 12)}`, jobs: `j${Math.random().toString(16).slice(2, 12)}` };
  const made = dk(['run', '-d', '--rm', '--tmpfs', '/var/lib/postgresql', '--name', name, '-e', `POSTGRES_PASSWORD=${adminPw}`, '-e', 'POSTGRES_HOST_AUTH_METHOD=scram-sha-256', process.env.PLATFORM_SWITCH_IMAGE ?? 'postgres:16']);
  assert.equal(made.status, 0, String(made.stderr).slice(0, 200));
  let root;
  try {
    for (let i = 0; i < 60; i++) { if (dk(['exec', name, 'psql', '-U', 'postgres', '-tAc', 'select 1']).status === 0) break; spawnSync('sleep', ['1']); }
    const su = (db, sql, vars = []) => { const a = ['exec', '-i', name, 'psql', '-U', 'postgres', '-d', db, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1']; for (const v of vars) a.push('-v', v); const x = dk(a, sql); assert.equal(x.status, 0, String(x.stderr).slice(0, 400)); return x.stdout; };
    const ip = dk(['inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', name]).stdout.trim();
    assert.equal(dk(['exec', '-u', 'root', name, 'sh', '-c', `echo "${ip} postgres" >> /etc/hosts`]).status, 0);
    su('postgres', 'create database platform; revoke all on database platform from public; create role platform login password \'old-scratch\' nosuperuser;');
    su('platform', ['PatientProfile', 'FlagValue', 'OutboxEvent', 'InboxEvent', 'PayWebhookInbox', 'InboundEventInbox'].map((t) => `create table public."${t}" (id text primary key);`).join('\n') + 'create table public._prisma_migrations (id text);');
    su('platform', `begin;\n${applySql}\ncommit;`, [`pw_mig=${pw.migrator}`, `pw_run=${pw.runtime}`, `pw_jobs=${pw.jobs}`, 'kdb=platform', 'old=platform']);
    root = mkdtempSync(join(tmpdir(), 'a5sw-scratch-'));
    const envDir = join(root, 'env'); mkdirSync(envDir);
    const bagOf = (o = {}) => JSON.stringify({ kiorly_platform_runtime_password: pw.runtime, kiorly_platform_jobs_password: pw.jobs, platform_password: 'old-scratch', ...o });
    const run = (phase, { bag = bagOf(), kind = 'verify', params } = {}) => {
      writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=test\nKX_DB_MODE=host\nkx_secret_get() { printf '%s' '${bag}'; }\n`);
      let t = docs[kind]; for (const [k, v] of Object.entries(params ?? { phase })) t = t.replaceAll(`{{${k}}}`, v);
      writeFileSync(join(root, 'run.sh'), t);
      const bin = join(root, 'bin'); mkdirSync(bin, { recursive: true }); writeFileSync(join(bin, 'flock'), '#!/bin/bash\nexit 0\n'); chmodSync(join(bin, 'flock'), 0o755);
      const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', maxBuffer: 1 << 28, env: { PATH: `${bin}:${process.env.PATH}`, KX_LIB: join(root, 'kxlib.sh'), KX_PG_CONTAINER: name, KX_RUN: root, KX_LOCK: join(root, 'lock'), KX_PLATFORM_SWITCH_STATE: join(root, 'st'),
        KX_PLATFORM_API_ENV_FILE: join(envDir, 'platform-database.env'), KX_PLATFORM_JOBS_ENV_FILE: join(envDir, 'platform-jobs-database.env'), KX_PLATFORM_ENV: join(envDir, 'platform.env'), KX_PLATFORM_API_CTR: 'a5-none-api', KX_PLATFORM_JOBS_CTR: 'a5-none-jobs' } });
      return { status: r.status, out: r.stdout + r.stderr };
    };
    return fn({ su, run, pw, envDir, dk, name });
  } finally { dk(['rm', '-fv', name]); if (root) rmSync(root, { recursive: true, force: true }); }
}

test('scratch (real PostgreSQL, real roles apply SQL): preflight PASSES on the real grants, a missing grant, NOLOGIN, a wrong password and a stopped server are caught, and the old login is untouched throughout', { skip: !scratchOn }, () => {
  scratch(({ su, run, pw, envDir, dk: d, name }) => {
    const oldLogin = () => su('postgres', "select rolcanlogin || '/' || (rolpassword is not null) from pg_roles where rolname='platform'").trim();
    const before = oldLogin();
    let r = run('preflight');
    console.log(`SCRATCH preflight status=${r.status}\n${r.out.split('\n').filter((l) => /probe|RESULT|SUMMARY|service/.test(l)).join('\n')}`);
    assert.equal(r.status, 0, r.out); assert.match(r.out, /^api_login_probe +PASS .*4 of 4/m); assert.match(r.out, /^jobs_login_probe +PASS .*4 of 4/m);
    // switched with no container and no files: findings/could-not-check, never a pass
    r = run('switched'); assert.notEqual(r.status, 0, r.out); assert.doesNotMatch(r.out, /RESULT PASS/);
    // write-env dry on the real database
    r = run('x', { kind: 'write-env', params: { mode: 'dry' } }); assert.equal(r.status, 0, r.out); assert.match(r.out, /DRY_READY/);
    r = run('x', { kind: 'write-env', params: { mode: 'apply' } }); assert.equal(r.status, 0, r.out); assert.match(r.out, /APPLIED/);
    assert.match(readFileSync(join(envDir, 'platform-database.env'), 'utf8'), /^DATABASE_URL=postgresql:\/\/kiorly_platform_runtime:[^@]+@postgres:5432\/platform\n$/);
    assert.match(readFileSync(join(envDir, 'platform-jobs-database.env'), 'utf8'), /^DATABASE_URL=postgresql:\/\/kiorly_platform_jobs:[^@]+@postgres:5432\/platform\n$/);
    assert.ok(!r.out.includes(pw.runtime) && !r.out.includes(pw.jobs));
    // the jobs role really has no grant outside the pair: grant check through the probe of the api against jobs is impossible, so mutate: revoke the jobs grant
    su('platform', 'revoke update on public."InboxEvent" from kiorly_platform_jobs;');
    r = run('preflight'); assert.equal(r.status, 1, r.out); assert.match(r.out, /^jobs_login_probe +FAIL .*sqlstate=42501/m); assert.match(r.out, /^service jobs verdict=FAIL/m); assert.match(r.out, /^service api verdict=PASS/m);
    su('platform', 'grant update on public."InboxEvent" to kiorly_platform_jobs;');
    su('postgres', 'alter role kiorly_platform_runtime nologin;');
    r = run('preflight'); assert.equal(r.status, 1, r.out); assert.match(r.out, /^api_login_probe +FAIL .*sqlstate=28000/m);
    su('postgres', 'alter role kiorly_platform_runtime login;');
    r = run('preflight', { bag: JSON.stringify({ kiorly_platform_runtime_password: 'wrong', kiorly_platform_jobs_password: pw.jobs }) }); assert.equal(r.status, 1, r.out); assert.match(r.out, /sqlstate=28P01/);
    r = run('preflight', { bag: JSON.stringify({ kiorly_platform_jobs_password: pw.jobs }) }); assert.equal(r.status, 2, r.out);
    r = run('preflight'); assert.equal(r.status, 0, r.out);
    // remove-env sees a live rollback target and deletes the two files; with the old login NOLOGIN it refuses (8)
    su('postgres', 'alter role platform nologin;');
    r = run('x', { kind: 'remove-env', params: { mode: 'apply' } }); assert.equal(r.status, 8, r.out); assert.ok(existsSync(join(envDir, 'platform-database.env')));
    su('postgres', 'alter role platform login;');
    r = run('x', { kind: 'remove-env', params: { mode: 'apply' } }); assert.equal(r.status, 0, r.out); assert.ok(!existsSync(join(envDir, 'platform-database.env')));
    // the server stops answering: could not check, never a pass
    assert.equal(d(['pause', name]).status, 0);
    try { r = run('preflight'); } finally { d(['unpause', name]); }
    assert.equal(r.status, 2, r.out); assert.doesNotMatch(r.out, /RESULT PASS/);
    assert.equal(oldLogin(), before, 'the old login was never altered by any document');
  });
});
