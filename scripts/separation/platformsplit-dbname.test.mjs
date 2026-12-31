// AH-C2 O-1 (ruling of 28 Dec 2026): the kernel database stays `platform`. The platform role documents and wrappers take the database name
// as a parameter (psql variable kdb / KX_PLATFORM_DB, default `platform`), still accept the old name `kiorly_platform`, and refuse anything else.
// Static checks + stubbed wrapper runs always run. The SQL checks run against ONE scratch postgres:16 container this file creates and removes
// (labels kiorly.owner / kiorly.purpose, no published port, no volume); they are skipped when docker is unavailable. No TEST, no LIVE, no network target.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, mkdtempSync, writeFileSync, chmodSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const APPLY = readFileSync(join(dir, 'platformsplit-roles-apply.sql'), 'utf8');
const REVERSE = readFileSync(join(dir, 'platformsplit-roles-reverse.sql'), 'utf8');
const SPLIT = readFileSync(join(dir, 'platformsplit-roles-split.sh'), 'utf8');
const MIGRATE = readFileSync(join(dir, 'platformsplit-migrate.sh'), 'utf8');
const sql = (s) => s.replace(/--[^\n]*/g, '');

// ---------- static ----------
test('S1 apply and reverse hold no literal kiorly_platform DATABASE target (only the parameter)', () => {
  for (const d of [APPLY, REVERSE]) {
    assert.doesNotMatch(sql(d), /DATABASE\s+kiorly_platform\b/i);
    assert.doesNotMatch(sql(d), /datname\s*=\s*'kiorly_platform'/i);
    assert.match(sql(d), /ALTER DATABASE :"kdb" OWNER TO/);
  }
  assert.match(sql(APPLY), /REVOKE ALL ON DATABASE :"kdb" FROM PUBLIC;/);
});

test('S2 default is platform, accepted names are exactly platform and kiorly_platform, and the connected database must match', () => {
  for (const d of [APPLY, REVERSE]) {
    assert.match(d, /^\\set kdb platform$/m);
    assert.match(d, /:'kdb' IN \('platform', 'kiorly_platform'\) AND current_database\(\) = :'kdb'/);
    assert.ok(d.indexOf('kdb_ok') < d.search(/ALTER DATABASE|ALTER ROLE|CREATE ROLE|FOR r IN/), 'the guard comes before any change');
  }
});

test('S3 the wrappers default to platform and refuse every other name before any docker call', () => {
  assert.match(MIGRATE, /^DB="\$\{KX_PLATFORM_DB:-\}"$/m);
  assert.match(MIGRATE, /KX_PLATFORM_DB is required/);
  assert.doesNotMatch(MIGRATE, /KX_PLATFORM_DB:-platform/);
  for (const w of [SPLIT, MIGRATE]) {
    if (w === SPLIT) assert.match(w, /^DB="\$\{KX_PLATFORM_DB:-platform\}"$/m);
    assert.match(w, /case "\$DB" in platform\|kiorly_platform\) ;; \*\) echo "refused: database name not in the allowlist"; exit 2;; esac/);
    assert.ok(w.indexOf('allowlist') < w.indexOf('docker'), 'allowlist before the first docker call');
    assert.doesNotMatch(w, /^DB=kiorly_platform$/m);
  }
  assert.match(SPLIT, /-v kdb="\$DB"/);
});

// ---------- stubbed wrapper runs (no docker, no host) ----------
function runWrapper(script, repl, env) {
  const root = mkdtempSync(join(tmpdir(), 'kdb-wrap-'));
  try {
    const bin = join(root, 'bin'); mkdirSync(bin); mkdirSync(join(root, 'run'));
    const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
    put('flock', 'exit 0');
    put('sha256sum', 'exec shasum -a 256 "$@"'); // macOS has no sha256sum; Linux hosts do
    put('df', 'printf "F 1 1 1 1%% /\\n/dev/x 99999999 1 99999998 1%% /\\n"');
    put('docker', `echo "$*" >> "${join(root, 'docker.log')}"; case "$1" in exec) cat >/dev/null; echo 1;; network) printf "ID NAME\\n1 kx-test_default\\n";; run) echo "sha  x";; esac`);
    writeFileSync(join(root, 'lib.sh'), 'KX_ENV=test\nKX_DB_MODE=host\nKX_REGISTRY_URL=reg\nkx_registry_login() { :; }\nkx_secret_get() { echo \'{"kiorly_platform_migrator_password":"x"}\'; }\n');
    let s = script; for (const [k, v] of Object.entries(repl)) s = s.split(k).join(v);
    writeFileSync(join(root, 'run.sh'), s);
    const r = spawnSync('/bin/bash', [join(root, 'run.sh')], { encoding: 'utf8', env: { PATH: `${bin}:/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin`, KX_LIB: join(root, 'lib.sh'), KX_LOCK: join(root, 'lock'), KX_RUN: join(root, 'run'), ...env } });
    let log = ''; try { log = readFileSync(join(root, 'docker.log'), 'utf8'); } catch { /* no docker call */ }
    return { ...r, log };
  } finally { rmSync(root, { recursive: true, force: true }); }
}
const sha = (x) => createHash('sha256').update(x).digest('hex');
const splitRepl = (action) => ({ '{{action}}': action, '@@APPLY_SQL@@': APPLY.replace(/\n$/, ''), '@@REVERSE_SQL@@': REVERSE.replace(/\n$/, ''), '@@APPLY_SHA@@': sha(APPLY), '@@REVERSE_SHA@@': sha(REVERSE) });

test('W1 roles-split dry run with no override targets database platform and passes kdb=platform to psql', () => {
  const r = runWrapper(SPLIT, splitRepl('dry'), {});
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /sql_hashes=match/);
  assert.match(r.log, /psql -U postgres -d platform .*-v kdb=platform/);
  assert.doesNotMatch(r.log, /-d kiorly_platform/);
});

test('W2 roles-split still accepts the old name explicitly (backward compatible)', () => {
  const r = runWrapper(SPLIT, splitRepl('dry'), { KX_PLATFORM_DB: 'kiorly_platform' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.log, /-d kiorly_platform .*-v kdb=kiorly_platform/);
});

test('W3 roles-split refuses nonsense names with exit 2 and no docker call', () => {
  for (const bad of ['postgres', 'kiorly_provider', 'platform;drop', "x' or '1'='1", '', 'Platform', 'platform ']) {
    const r = runWrapper(SPLIT, splitRepl('dry'), { KX_PLATFORM_DB: bad });
    if (bad === '') { assert.equal(r.status, 0, 'empty falls back to the default'); continue; }
    assert.equal(r.status, 2, `${JSON.stringify(bad)}: ${r.stdout}`);
    assert.match(r.stdout, /refused: database name not in the allowlist/);
    assert.equal(r.log, '', 'no docker call');
  }
});

test('W4 migrate wrapper REQUIRES KX_PLATFORM_DB: unset or empty is refused (exit 2, no docker call)', () => {
  const R = { '{{action}}': 'status', '{{tag}}': '', '@@MIGRATE_SHA@@': 'a'.repeat(64) };
  for (const env of [{}, { KX_PLATFORM_DB: '' }]) {
    const r = runWrapper(MIGRATE, R, env);
    assert.equal(r.status, 2);
    assert.match(r.stdout, /refused: KX_PLATFORM_DB is required/);
    assert.equal(r.log, '');
  }
});

test('W5 migrate wrapper accepts explicit platform and kiorly_platform and uses that database', () => {
  const R = { '{{action}}': 'status', '{{tag}}': '', '@@MIGRATE_SHA@@': 'a'.repeat(64) };
  for (const db of ['platform', 'kiorly_platform']) {
    const r = runWrapper(MIGRATE, R, { KX_PLATFORM_DB: db });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.log, new RegExp(`-d ${db} `));
  }
});

test('W6 migrate wrapper refuses every other name with exit 2 and no docker call', () => {
  const R = { '{{action}}': 'dry', '{{tag}}': 'abcd1234-platform-migrate', '@@MIGRATE_SHA@@': 'a'.repeat(64) };
  for (const bad of ['postgres', 'kiorly_provider', 'Platform', 'platform ', 'platform;drop']) {
    const r = runWrapper(MIGRATE, R, { KX_PLATFORM_DB: bad });
    assert.equal(r.status, 2, bad);
    assert.match(r.stdout, /refused: database name not in the allowlist/);
    assert.equal(r.log, '');
  }
});

// ---------- scratch postgres:16 ----------
const docker = spawnSync('docker', ['info'], { encoding: 'utf8' }).status === 0;
const NAME = `scratch-kerneldb-${randomBytes(4).toString('hex')}`;
const owner = process.env.KIORLY_SCRATCH_OWNER ?? 'claude';
const purpose = process.env.KIORLY_SCRATCH_PURPOSE ?? 'kernel-dbname';
const sh = (args, input) => spawnSync('docker', args, { encoding: 'utf8', input });
const su = (db, q) => sh(['exec', '-i', NAME, 'psql', '-U', 'postgres', '-d', db, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', q]);
const val = (db, q) => su(db, q).stdout.trim();
const pw = () => randomBytes(12).toString('hex');
function runDoc(db, doc, vars = {}, mode = 'commit') {
  const v = Object.entries({ pw_mig: pw(), pw_run: pw(), pw_jobs: pw(), ...vars }).flatMap(([k, x]) => ['-v', `${k}=${x}`]);
  return sh(['exec', '-i', NAME, 'psql', '-U', 'postgres', '-d', db, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', ...v], `BEGIN;\n${doc}\n${mode === 'commit' ? 'COMMIT;' : 'ROLLBACK;'}\n`);
}
const T = { skip: docker ? false : 'docker unavailable' };

before(() => {
  if (!docker) return;
  const r = sh(['run', '-d', '--rm', '--name', NAME, '--label', `kiorly.owner=${owner}`, '--label', `kiorly.purpose=${purpose}`, '-e', `POSTGRES_PASSWORD=${pw()}`, 'postgres:16']);
  assert.equal(r.status, 0, r.stderr);
  for (let i = 0; i < 60; i++) { if (su('postgres', 'select 1').status === 0 && val('postgres', 'select count(*) from pg_database') !== '') break; spawnSync('sleep', ['1']); }
  // the init phase restarts the server once: wait until it is stable
  for (let i = 0; i < 30; i++) { if (su('postgres', 'select 1').status === 0) { spawnSync('sleep', ['2']); if (su('postgres', 'select 1').status === 0) break; } spawnSync('sleep', ['1']); }
  for (const q of ['create role platform login', 'create role kiorly_platform login', 'create database platform', 'create database kiorly_platform', 'create database bystander', 'create database platform2', 'revoke all on database bystander from public']) assert.equal(su('postgres', q).status, 0, q);
  for (const d of ['platform', 'kiorly_platform']) assert.equal(su(d, 'create table "OutboxEvent" (id int); create table "InboxEvent" (id int); create table "PatientProfile" (id int); create function public.f() returns int language sql as $$ select 1 $$').status, 0);
});
after(() => { if (docker) { sh(['rm', '-fv', NAME]); } });

test('D1 scratch server is PostgreSQL 16', T, () => { assert.match(val('postgres', 'show server_version'), /^16\./); });

test('D2 apply with no parameter on a database named platform exits 0 and makes the four roles', T, () => {
  const r = runDoc('platform', APPLY);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(val('postgres', "select count(*) from pg_roles where rolname in ('kiorly_platform_owner','kiorly_platform_migrator','kiorly_platform_runtime','kiorly_platform_jobs')"), '4');
  assert.equal(val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='platform'"), 'kiorly_platform_owner');
});

test('D3 the database named platform loses PUBLIC connect and only the three logins connect (the guard did not widen anything)', T, () => {
  assert.equal(val('postgres', "select count(*) from pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a where d.datname='platform' and a.grantee=0"), '0');
  for (const role of ['kiorly_platform_migrator', 'kiorly_platform_runtime', 'kiorly_platform_jobs']) {
    assert.equal(val('postgres', `select has_database_privilege('${role}','platform','CONNECT')`), 't', role);
    assert.equal(val('postgres', `select has_database_privilege('${role}','bystander','CONNECT')`), 'f', `${role} must not reach another database`);
  }
});

test('D4 apply is idempotent on platform (second run exit 0) and runtime has DML only', T, () => {
  const r = runDoc('platform', APPLY);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(val('platform', `select has_table_privilege('kiorly_platform_runtime','public."PatientProfile"','TRUNCATE')`), 'f');
  assert.equal(val('platform', `select has_table_privilege('kiorly_platform_runtime','public."PatientProfile"','UPDATE')`), 't');
  assert.equal(val('platform', `select has_table_privilege('kiorly_platform_jobs','public."PatientProfile"','SELECT')`), 'f');
});

test('D5 explicit -v kdb=platform behaves like the default; the dry run (ROLLBACK) leaves the owner unchanged', T, () => {
  assert.equal(runDoc('platform', APPLY, { kdb: 'platform' }).status, 0);
  const before = val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='platform2'");
  const r = runDoc('platform2', APPLY, { kdb: 'platform' }, 'rollback');
  assert.notEqual(r.status, 0, 'connected to platform2 while kdb=platform is a mismatch');
  assert.equal(val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='platform2'"), before);
});

test('D6 backward compatible: the old name is still accepted when it is the connected database', T, () => {
  const r = runDoc('kiorly_platform', APPLY, { kdb: 'kiorly_platform' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='kiorly_platform'"), 'kiorly_platform_owner');
});

test('D7 nonsense names are refused and nothing changes (bystander keeps its owner)', T, () => {
  const owner0 = val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='bystander'");
  for (const bad of ['bystander', 'postgres', 'kiorly_provider', '', 'PLATFORM', 'platform ', 'platform"; DROP DATABASE bystander; --', "x'; select 1; --"]) {
    for (const doc of [APPLY, REVERSE]) {
      const r = runDoc('bystander', doc, { kdb: bad });
      assert.notEqual(r.status, 0, `${JSON.stringify(bad)} must be refused`);
      assert.match(r.stderr + r.stdout, /refused: kdb must be platform or kiorly_platform|division by zero|syntax error/i);
    }
  }
  assert.equal(val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='bystander'"), owner0);
  assert.equal(val('postgres', "select count(*) from pg_database where datname='bystander'"), '1');
});

test('D8 a valid name that is not the connected database is refused (no apply to the wrong database)', T, () => {
  const r = runDoc('bystander', APPLY, { kdb: 'platform' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /refused: kdb must be platform|division by zero/i);
  assert.equal(val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='bystander'"), 'postgres', 'bystander is untouched');
  assert.equal(val('postgres', "select count(*) from pg_roles where rolname = 'kiorly_platform_migrator' and rolcanlogin"), val('postgres', "select count(*) from pg_roles where rolname = 'kiorly_platform_migrator'"));
});

test('D9 reverse on platform exits 0: ownership returns to the old login, new roles lose LOGIN, none is dropped', T, () => {
  const r = runDoc('platform', REVERSE);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='platform'"), 'platform'); // A2: the old login defaults to the real host login `platform`
  assert.equal(val('postgres', "select count(*) from pg_roles where rolname in ('kiorly_platform_migrator','kiorly_platform_runtime','kiorly_platform_jobs') and rolcanlogin"), '0');
  assert.equal(val('postgres', "select count(*) from pg_roles where rolname like 'kiorly_platform\\_%'"), '4');
});

test('D10 apply again after the reverse (rollback then re-apply) works on platform', T, () => {
  const r = runDoc('platform', APPLY);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='platform'"), 'kiorly_platform_owner');
  assert.equal(val('postgres', "select count(*) from pg_roles where rolname in ('kiorly_platform_migrator','kiorly_platform_runtime','kiorly_platform_jobs') and rolcanlogin"), '3');
});
