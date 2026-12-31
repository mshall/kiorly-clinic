// Shared helpers for the N7 retire/restore tests (not a test file: the node:test globs match *.test.mjs only). FIXTURE_TESTED only: synthetic roles and secrets, a throwaway local postgres container, no AWS, no real host.
// N7_ROLES_DIR (default: the real agent-roles directory) lets the mutant runner point the tests at a mutated copy.
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const ROLES_DIR = process.env.N7_ROLES_DIR || join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles');
export const rd = (n) => readFileSync(join(ROLES_DIR, n), 'utf8');
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');

export const LEGACY = ['platform', 'kiorly_provider', 'kiorly_marketplace'];
// jobsConsumer: true ONLY where a service connects as the jobs role today (platform-jobs). platform-provider and platform-marketplace run their jobs inside the process on the ONE runtime DATABASE_URL (open point O-J2).
export const SERVICES = [
  { db: 'platform', legacy: 'platform', mig: 'kiorly_platform_migrator', run: 'kiorly_platform_runtime', job: 'kiorly_platform_jobs', jobsConsumer: true },
  { db: 'kiorly_provider', legacy: 'kiorly_provider', mig: 'kiorly_provider_migrator', run: 'kiorly_provider_runtime', job: 'kiorly_provider_jobs', jobsConsumer: false },
  { db: 'kiorly_marketplace', legacy: 'kiorly_marketplace', mig: 'kiorly_marketplace_migrator', run: 'kiorly_marketplace_runtime', job: 'kiorly_marketplace_jobs', jobsConsumer: false },
];
export const INDEPENDENT = SERVICES.flatMap((s) => [s.mig, s.run, s.job]);
export const pwOf = (role) => `synthetic-${role}-secret`;

export function pins() {
  const tf = rd('n7-legacy-login.tf');
  const g = (k) => new RegExp(`${k}\\s*=\\s*"([^"]*)"`).exec(tf)?.[1];
  return { retire: g('n7_retire_sql_sha'), terminate: g('n7_terminate_sql_sha'), restore: g('n7_restore_sql_sha') };
}

// Mirrors the tofu replace() chain of n7-legacy-login.tf (the static test asserts the tf really performs these substitutions).
export function render(which, { action, pin = pins(), sql = {} } = {}) {
  const lib = rd('n7-legacy-login-lib.sh').replace(/\n$/, '');
  const f = (n) => (sql[n] ?? rd(n)).replace(/\n$/, '');
  let s;
  if (which === 'retire') {
    s = rd('n7-legacy-login-retire.sh');
    s = s.split('@@LIB@@').join(lib).split('@@RETIRE_SQL@@').join(f('n7-legacy-login-retire.sql')).split('@@TERMINATE_SQL@@').join(f('n7-legacy-login-terminate.sql'))
      .split('@@RETIRE_SHA@@').join(pin.retire).split('@@TERMINATE_SHA@@').join(pin.terminate);
  } else {
    s = rd('n7-legacy-login-restore.sh');
    s = s.split('@@LIB@@').join(lib).split('@@RESTORE_SQL@@').join(f('n7-legacy-login-restore.sql')).split('@@RESTORE_SHA@@').join(pin.restore);
  }
  return s.split('{{action}}').join(action);
}

export function dockerReady() {
  const i = spawnSync('docker', ['info'], { encoding: 'utf8' });
  if (i.status !== 0) return 'docker is not available';
  const im = spawnSync('docker', ['image', 'inspect', 'postgres:16'], { encoding: 'utf8' });
  if (im.status !== 0) return 'image postgres:16 is not present locally (no pull in a test)';
  return null;
}

const dk = (args, input) => spawnSync('docker', args, { encoding: 'utf8', input });

export function startPg() {
  const name = `n7test-${randomBytes(4).toString('hex')}`;
  const r = dk(['run', '-d', '--rm', '--name', name, '-e', 'POSTGRES_PASSWORD=synthetic-superuser', 'postgres:16']);
  if (r.status !== 0) throw new Error(`container start failed: ${r.stderr.slice(0, 200)}`);
  for (let i = 0; i < 90; i += 1) {
    const q = dk(['exec', name, 'psql', '-U', 'postgres', '-tAc', 'select 1']);
    if (q.status === 0 && q.stdout.trim() === '1') {
      // the entrypoint restarts the server once after init; wait for a second consecutive answer
      spawnSync('sleep', ['2']);
      if (dk(['exec', name, 'psql', '-U', 'postgres', '-tAc', 'select 1']).stdout.trim() === '1') break;
    }
    spawnSync('sleep', ['1']);
  }
  const ip = dk(['inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', name]).stdout.trim();
  const pg = {
    name, ip,
    su(sql, db = 'postgres') {
      const x = dk(['exec', '-i', name, 'psql', '-U', 'postgres', '-d', db, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1'], sql);
      if (x.status !== 0) throw new Error(`psql failed: ${x.stderr.slice(0, 300)}`);
      return x.stdout.trim();
    },
    stop() { spawnSync('docker', ['rm', '-f', name], { encoding: 'utf8' }); },
  };
  seed(pg);
  return pg;
}

function seed(pg) {
  const lines = [];
  for (const s of SERVICES) lines.push(`CREATE DATABASE ${s.db};`);
  for (const s of SERVICES) lines.push(`REVOKE CONNECT ON DATABASE ${s.db} FROM PUBLIC;`);
  for (const r of [...LEGACY, ...INDEPENDENT]) lines.push(`CREATE ROLE ${r} LOGIN PASSWORD '${pwOf(r)}';`);
  for (const s of SERVICES) lines.push(`GRANT CONNECT ON DATABASE ${s.db} TO ${s.legacy}, ${s.mig}, ${s.run}, ${s.job};`);
  for (const s of SERVICES) lines.push(`GRANT ${s.mig} TO ${s.legacy};`);
  pg.su(lines.join('\n'));
  for (const s of SERVICES) pg.su(`CREATE TABLE public.t (id int); ALTER TABLE public.t OWNER TO ${s.mig};`, s.db);
}

// back to the bridge state: every role LOGIN with its synthetic secret, no extra CONNECT grant, tables owned by the migrators, no session of any service role
export function reset(pg) {
  const lines = [];
  for (const r of [...LEGACY, ...INDEPENDENT]) lines.push(`ALTER ROLE ${r} LOGIN PASSWORD '${pwOf(r)}';`);
  for (const s of SERVICES) for (const o of SERVICES) if (o.db !== s.db) lines.push(`REVOKE CONNECT ON DATABASE ${o.db} FROM ${s.mig}, ${s.run}, ${s.job}, ${s.legacy};`);
  pg.su(lines.join('\n'));
  for (const s of SERVICES) pg.su(`ALTER TABLE public.t OWNER TO ${s.mig}; DROP TABLE IF EXISTS public.n7_legacy_owned;`, s.db);
  pg.su(`SELECT count(*) FILTER (WHERE pg_terminate_backend(pid)) FROM pg_stat_activity WHERE usename IN (${[...LEGACY, ...INDEPENDENT].map((r) => `'${r}'`).join(',')}) AND pid <> pg_backend_pid();`);
  spawnSync('sleep', ['1']);
}

export function roleState(pg) {
  return pg.su(`select string_agg(rolname||':'||case when rolcanlogin then 'login' else 'nologin' end, ',' order by rolname) from pg_roles where rolname in (${LEGACY.map((r) => `'${r}'`).join(',')})`);
}
export const secretFingerprint = (pg) => pg.su(`select string_agg(rolname||':'||md5(rolpassword), ',' order by rolname) from pg_authid where rolname in (${[...LEGACY, ...INDEPENDENT].map((r) => `'${r}'`).join(',')})`);
export const sessionCount = (pg, role) => Number(pg.su(`select count(*) from pg_stat_activity where usename='${role}'`));

// a held client session (stdin kept open); resolves once the first statement answered
// appName: a service session carries its own application_name; a session opened by hand with psql keeps the default 'psql' (the gates ignore those)
export const SERVICE_APP = 'n7-sim-service';
export function openSession(pg, role, db, { sleepSecs = 0, appName = null } = {}) {
  return new Promise((resolve, reject) => {
    const c = spawn('docker', ['exec', '-i', '-e', `PGPASSWORD=${pwOf(role)}`, ...(appName ? ['-e', `PGAPPNAME=${appName}`] : []), pg.name, 'psql', '-h', pg.ip, '-U', role, '-d', db, '-X', '-q', '-t', '-A'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = ''; let err = '';
    const t = setTimeout(() => reject(new Error(`session ${role} did not open: ${err.slice(0, 200)}`)), 20000);
    c.stdout.on('data', (d) => { out += d; if (out.includes('1')) { clearTimeout(t); resolve({ close() { try { c.stdin.end(); } catch { /* already closed */ } } }); } });
    c.stderr.on('data', (d) => { err += d; });
    c.on('error', reject);
    c.stdin.write('select 1;\n');
    if (sleepSecs) c.stdin.write(`select pg_sleep(${sleepSecs});\n`);
  });
}
// a session as a service process would hold it (not a psql session)
export const openService = (pg, role, db, o = {}) => openSession(pg, role, db, { ...o, appName: SERVICE_APP });
// the normal service state TODAY: one runtime session per database, and a jobs session only where a jobs consumer exists (platform-jobs). Nothing connects as kiorly_provider_jobs or kiorly_marketplace_jobs.
export async function openServices(pg) {
  const all = [];
  for (const s of SERVICES) { all.push(await openService(pg, s.run, s.db)); if (s.jobsConsumer) all.push(await openService(pg, s.job, s.db)); }
  return all;
}
// a throwaway container that holds a database URL or PGUSER in its environment (label n7test=<tag>, nothing is ever connected); returns { name, stop }
export function startEnvContainer(tag, env) {
  const name = `n7env-${randomBytes(4).toString('hex')}`;
  const args = ['run', '-d', '--rm', '--name', name, '--label', `n7test=${tag}`, ...Object.entries(env).flatMap(([k, v]) => ['-e', `${k}=${v}`]), '--entrypoint', 'sleep', 'postgres:16', '600'];
  const r = spawnSync('docker', args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`env container start failed: ${r.stderr.slice(0, 200)}`);
  return { name, stop() { spawnSync('docker', ['rm', '-f', name], { encoding: 'utf8' }); } };
}

let shims;
function shimDir() {
  if (shims) return shims;
  shims = mkdtempSync(join(tmpdir(), 'n7-shims-'));
  // the real host is Linux (flock, sha256sum); a macOS developer machine has neither
  writeFileSync(join(shims, 'flock'), '#!/bin/bash\n[ "${N7_TEST_LOCK_HELD:-0}" = 1 ] && exit 1\nexit 0\n');
  writeFileSync(join(shims, 'sha256sum'), '#!/bin/bash\nshasum -a 256 "$@"\n');
  chmodSync(join(shims, 'flock'), 0o755); chmodSync(join(shims, 'sha256sum'), 0o755);
  return shims;
}

// defaults for the tests: a 2-sample window one second apart, 2 verifier samples, and a container filter that matches no container (the developer machine runs other containers); a test that needs containers overrides KX_N7_CTR_FILTER
const TEST_ENV = { KX_N7_WINDOW_SAMPLES: '2', KX_N7_WINDOW_SECS: '1', KX_N7_VERIFY_SAMPLES: '2', KX_N7_VERIFY_SECS: '1', KX_N7_CTR_FILTER: 'label=n7test=none' };
export function makeHost(pg, bagOverride = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'n7-host-'));
  mkdirSync(join(dir, 'run'));
  const bag = { ...Object.fromEntries([...LEGACY, ...INDEPENDENT].map((r) => [`${r}_password`, pwOf(r)])), ...bagOverride };
  for (const k of Object.keys(bag)) if (bag[k] === null) delete bag[k];
  writeFileSync(join(dir, 'bag.json'), JSON.stringify(bag));
  writeFileSync(join(dir, 'kx-lib.sh'), `KX_ENV="\${N7_TEST_ENV:-test}"\nKX_DB_MODE=host\nkx_secret_get() { cat "${join(dir, 'bag.json')}"; }\n`);
  const envOf = (extraEnv) => ({ PATH: `${shimDir()}:${process.env.PATH}`, HOME: process.env.HOME, KX_LIB: join(dir, 'kx-lib.sh'), KX_PG_CONTAINER: pg.name, KX_PG_HOST: pg.ip, KX_LOCK: join(dir, 'lock'), KX_RUN: join(dir, 'run'), KX_N7_RECENT_SECS: '1', ...TEST_ENV, ...extraEnv });
  return {
    dir,
    run(scriptText, extraEnv = {}, args = []) {
      const f = join(dir, `s-${randomBytes(3).toString('hex')}.sh`);
      writeFileSync(f, scriptText); chmodSync(f, 0o700);
      const r = spawnSync('bash', [f, ...args], { encoding: 'utf8', timeout: 180000, env: envOf(extraEnv) });
      return { status: r.status, out: `${r.stdout}${r.stderr}` };
    },
    // the same run, asynchronous: the test can open or close sessions while the script samples
    runAsync(scriptText, extraEnv = {}, args = []) {
      const f = join(dir, `s-${randomBytes(3).toString('hex')}.sh`);
      writeFileSync(f, scriptText); chmodSync(f, 0o700);
      return new Promise((resolve) => {
        const c = spawn('bash', [f, ...args], { env: envOf(extraEnv) });
        let out = '';
        c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
        c.on('close', (status) => resolve({ status, out }));
      });
    },
  };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
