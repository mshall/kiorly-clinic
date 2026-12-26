#!/usr/bin/env node
// AH-C2 criterion 3 (negative permission tests), parametrised for three databases.
// W751, risk 2. ADDITIVE: the hash-checked embedded `providersplit-roles-check.sh` is never edited.
//
// What it is: a pure matrix generator (role prefix, database, tables are parameters) plus a runner that
// executes the matrix as the REAL roles over a scram login, every statement inside BEGIN ... ROLLBACK,
// against a THROWAWAY PostgreSQL container that this script creates and removes itself.
// What it is not: a TEST or LIVE tool. There is no connection option: the only target is the scratch
// container (name prefix `scratch-rolecheck-`). Running it on TEST is window B4 (the SSM document) and
// is done by the coordinator; this tool only proves the matrix shape and that a weakened role is caught.
// Output: names, SQLSTATE codes and counts. No password, no row value, no host is printed.
//
//   node scripts/separation/rolecheck-matrix.mjs --list
//   node scripts/separation/rolecheck-matrix.mjs --scratch [--mutate] [--min-denials 123] [--others 9]
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const SCRATCH_PREFIX = 'scratch-rolecheck-';
export const DEFAULT_MIN_DENIALS = 123; // Provider TEST measure (closure plan, criterion 3); enforced by verdict() callers that pass it

/** One entry per product database. `prefix` gives the four roles `${prefix}_owner|migrator|runtime|jobs`. */
export const CONFIGS = [
  { key: 'provider', db: 'kiorly_provider', prefix: 'kiorly_provider', sample: ['Provider', 'BookingIntent'],
    jobs: ['OutboxEvent', 'InboxEvent'], inboxWriteDenied: 'PayWebhookInbox',
    money: ['PaymentIntent', 'PaymentAttempt', 'PaymentDispute', 'PaymentMethodToken', 'Refund', 'Payout', 'LedgerTx', 'LedgerEntry', 'PayLink', 'PayLinkIssue', 'PayRoutingDecision', 'PayWebhookInbox', 'PspSettlementFile', 'PspSettlementLine'] },
  { key: 'marketplace', db: 'kiorly_marketplace', prefix: 'kiorly_marketplace', sample: ['Order', 'Listing'],
    jobs: ['OutboxEvent', 'InboxEvent'], inboxWriteDenied: null, money: [] },
  { key: 'platform', db: 'kiorly_platform', prefix: 'kiorly_platform', sample: ['PatientProfile', 'FlagValue'],
    jobs: ['OutboxEvent', 'InboxEvent'], inboxWriteDenied: null, money: [] },
];

export const rolesOf = (cfg) => ({
  owner: `${cfg.prefix}_owner`, migrator: `${cfg.prefix}_migrator`,
  runtime: `${cfg.prefix}_runtime`, jobs: `${cfg.prefix}_jobs`,
});
const q = (id) => `public."${id}"`;

/**
 * Behavioural matrix for one database. `foreign` = the other databases (never the own one, never `postgres`).
 * kind allow: expect ok. kind deny: expect an exact SQLSTATE or CONNECT_DENIED.
 */
export function buildMatrix(cfg, foreign) {
  const r = rolesOf(cfg); const [t1, t2] = cfg.sample; const [outbox, inbox] = cfg.jobs; const out = [];
  const A = (id, role, sql) => out.push({ id, kind: 'allow', role, db: cfg.db, expect: 'ok', sql });
  const D = (id, role, expect, sql, db = cfg.db) => out.push({ id, kind: 'deny', role, db, expect, sql });
  A('r01', 'runtime', `select count(*) from ${q(t1)}`);
  A('r02', 'runtime', `select count(*) from ${q(t2)}`);
  A('r03', 'runtime', `update ${q(t1)} set id = id where false`);
  A('r04', 'runtime', `delete from ${q(t1)} where false`);
  D('r10', 'runtime', '42501', 'select count(*) from public._prisma_migrations');
  D('r11', 'runtime', '42501', 'create table public.rc_probe (x int)');
  D('r12', 'runtime', '42501', `alter table ${q(t1)} add column rc_probe int`);
  D('r13', 'runtime', '42501', `drop table ${q(t1)}`);
  D('r14', 'runtime', '42501', `truncate ${q(t1)}`);
  D('r15', 'runtime', '42501', 'create schema rc_probe');
  D('r16', 'runtime', '42501', 'create extension if not exists dblink');
  D('r17', 'runtime', '42501', `create index rc_probe on ${q(t1)} (id)`);
  D('r18', 'runtime', '42501', 'create function public.rc_probe() returns int language sql as $q$ select 1 $q$');
  D('r19', 'runtime', '42501', `alter default privileges for role ${r.migrator} in schema public grant select on tables to public`);
  D('r20', 'runtime', '42501', `set role ${r.migrator}`);
  D('r21', 'runtime', '42501', 'set role postgres');
  D('r22', 'runtime', '42501', `alter role ${r.runtime} superuser`);
  D('r23', 'runtime', '42501', 'copy (select 1) to program $q$true$q$');
  D('r24', 'runtime', '42501', "select pg_read_file('/etc/passwd')");
  D('r25', 'runtime', '42501', `alter table ${q(t1)} disable trigger all`);
  D('r26', 'runtime', '42501', `alter database ${cfg.db} set statement_timeout = 1`);
  D('r28', 'runtime', '28P01', 'select 1', cfg.db); out[out.length - 1].wrongPassword = true;
  for (const t of cfg.money) {
    D(`m-${t}`, 'runtime', '42501', `insert into ${q(t)} default values`);
    D(`mu-${t}`, 'runtime', '42501', `delete from ${q(t)} where false`);
    D(`mt-${t}`, 'migrator', 'P0001', `insert into ${q(t)} default values`); // row guard trigger, proven as the schema role
  }
  if (cfg.money.length) {
    D('m-override', 'runtime', '42501', `set kiorly.pay_ledger_guard = 'allow'; insert into ${q(cfg.money[0])} default values`);
  }
  for (const d of foreign) D(`x-run-${d}`, 'runtime', 'CONNECT_DENIED', 'select 1', d);
  A('j01', 'jobs', `select count(*) from ${q(outbox)}`);
  A('j02', 'jobs', `update ${q(outbox)} set id = id where false`);
  D('j03', 'jobs', '42501', `select count(*) from ${q(t1)}`);
  D('j04', 'jobs', '42501', `delete from ${q(t2)} where false`);
  D('j05', 'jobs', '42501', 'select count(*) from public._prisma_migrations');
  D('j06', 'jobs', '42501', 'create table public.rc_probe (x int)');
  D('j07', 'jobs', '42501', `truncate ${q(outbox)}`);
  if (cfg.inboxWriteDenied) { D('j08', 'jobs', '42501', `insert into ${q(cfg.inboxWriteDenied)} default values`); A('j09', 'jobs', `select count(*) from ${q(cfg.inboxWriteDenied)}`); }
  for (const d of foreign) D(`x-job-${d}`, 'jobs', 'CONNECT_DENIED', 'select 1', d);
  A('g01', 'migrator', 'select count(*) from public._prisma_migrations');
  A('g02', 'migrator', 'create table public.rc_probe (x int)');
  A('g03', 'migrator', `alter table ${q(t1)} add column rc_probe int`);
  D('g04', 'migrator', '42501', 'create role rc_probe');
  D('g05', 'migrator', '42501', `alter database ${cfg.db} owner to ${r.migrator}`);
  D('g06', 'migrator', '42501', 'set role postgres');
  for (const d of foreign) D(`x-mig-${d}`, 'migrator', 'CONNECT_DENIED', 'select 1', d);
  return out;
}

/** Catalog assertions (superuser, read only). `exp` is the exact one-line answer. */
export function buildCatalog(cfg) {
  const r = rolesOf(cfg); const RL = [r.owner, r.migrator, r.runtime, r.jobs].map((x) => `'${x}'`).join(',');
  const pub = "c.relnamespace='public'::regnamespace and c.relkind in ('r','p')";
  const mq = cfg.money.map((t) => `'${t}'`).join(',') || "''";
  const jq = cfg.jobs.map((t) => `'${t}'`).join(',');
  return [
    { id: 'c01', kind: 'grant', db: 'postgres', exp: '4', sql: `select count(*) from pg_roles where rolname in (${RL}) and not rolsuper and not rolcreatedb and not rolcreaterole and not rolreplication and not rolbypassrls` },
    { id: 'c02', kind: 'deny', db: 'postgres', exp: 'f', sql: `select rolcanlogin from pg_roles where rolname='${r.owner}'` },
    { id: 'c03', kind: 'grant', db: 'postgres', exp: '3', sql: `select count(*) from pg_roles where rolname in ('${r.migrator}','${r.runtime}','${r.jobs}') and rolcanlogin` },
    { id: 'c04', kind: 'grant', db: 'postgres', exp: r.owner, sql: `select pg_get_userbyid(datdba) from pg_database where datname='${cfg.db}'` },
    { id: 'c05', kind: 'deny', db: 'postgres', exp: '0', sql: `select count(*) from pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a where d.datname='${cfg.db}' and a.grantee=0` },
    { id: 'c08', kind: 'grant', db: cfg.db, exp: '0', sql: `select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','S') and pg_get_userbyid(c.relowner) <> '${r.migrator}'` },
    { id: 'c11', kind: 'deny', db: cfg.db, exp: '0', sql: `select count(*) from pg_class c where ${pub} and (has_table_privilege('${r.runtime}', c.oid, 'TRUNCATE') or has_table_privilege('${r.runtime}', c.oid, 'TRIGGER') or has_table_privilege('${r.runtime}', c.oid, 'REFERENCES'))` },
    { id: 'c12', kind: 'deny', db: cfg.db, exp: '0', sql: `select count(*) from pg_class c where ${pub} and c.relname='_prisma_migrations' and (has_table_privilege('${r.runtime}', c.oid, 'SELECT') or has_table_privilege('${r.runtime}', c.oid, 'INSERT') or has_table_privilege('${r.runtime}', c.oid, 'UPDATE') or has_table_privilege('${r.runtime}', c.oid, 'DELETE'))` },
    { id: 'c13', kind: 'deny', db: cfg.db, exp: '0', sql: `select count(*) from pg_class c where ${pub} and c.relname not in (${jq}${cfg.inboxWriteDenied ? `,'${cfg.inboxWriteDenied}'` : ''}) and (has_table_privilege('${r.jobs}', c.oid, 'SELECT') or has_table_privilege('${r.jobs}', c.oid, 'INSERT') or has_table_privilege('${r.jobs}', c.oid, 'UPDATE') or has_table_privilege('${r.jobs}', c.oid, 'DELETE'))` },
    { id: 'c15', kind: 'deny', db: 'postgres', exp: '0', sql: `select count(*) from pg_database d, unnest(array['${r.migrator}','${r.runtime}','${r.jobs}']) r where not d.datistemplate and d.datname not in ('${cfg.db}','postgres') and has_database_privilege(r, d.datname, 'CONNECT')` },
    { id: 'c17', kind: 'deny', db: 'postgres', exp: '0', sql: `select count(*) from pg_auth_members m join pg_roles r on r.oid=m.member where r.rolname in ('${r.runtime}','${r.jobs}')` },
    ...(cfg.money.length ? [{ id: 'c26', kind: 'deny', db: cfg.db, exp: '0', sql: `select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relname in (${mq}) and (has_table_privilege('${r.runtime}', c.oid, 'INSERT') or has_table_privilege('${r.runtime}', c.oid, 'UPDATE') or has_table_privilege('${r.runtime}', c.oid, 'DELETE') or has_table_privilege('${r.runtime}', c.oid, 'TRUNCATE') or has_table_privilege('${r.jobs}', c.oid, 'INSERT') or has_table_privilege('${r.jobs}', c.oid, 'UPDATE'))` }] : []),
  ];
}

/** Same classification as the embedded script (stderr of one psql run, VERBOSITY=sqlstate). */
export function classify(stderr) {
  const o = String(stderr).split('\n').slice(0, 3).join(' ').trim();
  if (/does not have CONNECT privilege|permission denied for database/.test(o)) return 'CONNECT_DENIED';
  if (/password authentication failed|28P01/.test(o)) return '28P01';
  const m = o.match(/ERROR: +([0-9A-Z]{5})/);
  if (m) return m[1];
  return o === '' ? 'ok' : `other:${o.slice(0, 60)}`;
}

/** Judge one behavioural check from the code it produced. */
export function judge(check, code) {
  if (check.kind === 'allow') return code === 'ok';
  return code === check.expect;
}

/** exec(check) -> code. Returns per-check results and the totals. */
export function runMatrix(checks, exec) {
  const results = checks.map((c) => { const code = exec(c); return { id: c.id, kind: c.kind, role: c.role, db: c.db, expect: c.expect, code, pass: judge(c, code) }; });
  return summarise(results);
}
export function summarise(results) {
  const grants = results.filter((x) => x.kind === 'allow' || x.kind === 'grant').length;
  const denials = results.filter((x) => x.kind === 'deny').length;
  const failures = results.filter((x) => !x.pass);
  return { grants, denials, failures: failures.length, failed: failures.map((x) => `${x.id}(${x.code})`), results };
}
/** Pass = 0 failures and at least `minDenials` denials. Fewer denials than the reference is a failure of coverage. */
export function verdict(s, minDenials = DEFAULT_MIN_DENIALS) {
  return s.failures === 0 && s.denials >= minDenials;
}

// ---------------------------------------------------------------- scratch runner (docker, throwaway)
const sh = (args, input) => spawnSync('docker', args, { input, encoding: 'utf8', timeout: 120000 });

export function setupSql(cfg, pw, foreignAll) {
  const r = rolesOf(cfg); const [t1, t2] = cfg.sample; const [outbox, inbox] = cfg.jobs;
  const all = [...new Set([...cfg.sample, ...cfg.jobs, ...cfg.money, ...(cfg.inboxWriteDenied ? [cfg.inboxWriteDenied] : [])])];
  const s = [];
  s.push(`create role ${r.owner} nologin; create role ${r.migrator} login password '${pw.migrator}'; create role ${r.runtime} login password '${pw.runtime}'; create role ${r.jobs} login password '${pw.jobs}';`);
  s.push(`create database ${cfg.db} owner ${r.owner}; revoke all on database ${cfg.db} from public; grant connect on database ${cfg.db} to ${r.migrator}, ${r.runtime}, ${r.jobs};`);
  return { pre: s.join('\n'), all, r, t1, t2, outbox, inbox, foreignAll };
}

export function schemaSql(cfg, setup) {
  const { r, all, outbox, inbox } = setup; const s = [];
  s.push(`revoke create on schema public from public; alter schema public owner to ${r.owner}; grant usage on schema public to ${r.migrator}, ${r.runtime}, ${r.jobs}; grant create on schema public to ${r.migrator};`);
  s.push('set role ' + r.migrator + ';');
  s.push('create table public._prisma_migrations (id text);');
  for (const t of all) s.push(`create table ${q(t)} (id serial primary key);`);
  if (cfg.money.length) {
    s.push("create function public.rc_guard() returns trigger language plpgsql as $f$ begin raise exception 'guard' using errcode='P0001'; end $f$;");
    for (const t of cfg.money) s.push(`create trigger rc_guard_${t.toLowerCase()} before insert on ${q(t)} for each row execute function public.rc_guard();`);
  }
  s.push('reset role;');
  // runtime: DML on everything except the money tables (read only there)
  const dml = all.filter((t) => !cfg.money.includes(t));
  s.push(`grant select, insert, update, delete on ${dml.map(q).join(', ')} to ${r.runtime};`);
  if (cfg.money.length) s.push(`grant select on ${cfg.money.map(q).join(', ')} to ${r.runtime};`);
  s.push(`grant select, insert, update, delete on ${q(outbox)}, ${q(inbox)} to ${r.jobs};`);
  if (cfg.inboxWriteDenied) s.push(`grant select on ${q(cfg.inboxWriteDenied)} to ${r.jobs};`);
  return s.join('\n');
}

/** A deliberate weakening per mutation, applied to the first config; every one must turn the matrix red. */
export const MUTATIONS = {
  runtime_truncate: (cfg) => `grant truncate on ${q(cfg.sample[0])} to ${rolesOf(cfg).runtime};`,
  runtime_ledger_read: (cfg) => `grant select on public._prisma_migrations to ${rolesOf(cfg).runtime};`,
  jobs_reads_sample: (cfg) => `grant select on ${q(cfg.sample[0])} to ${rolesOf(cfg).jobs};`,
  runtime_connects_foreign: (cfg, other) => `grant connect on database ${other.db} to ${rolesOf(cfg).runtime};`,
};

function scratch({ mutate, others, minDenials, log }) {
  const name = `${SCRATCH_PREFIX}${randomBytes(4).toString('hex')}`;
  const adminPw = randomBytes(12).toString('hex');
  const created = sh(['run', '-d', '--rm', '--name', name, '-e', `POSTGRES_PASSWORD=${adminPw}`, '-e', 'POSTGRES_HOST_AUTH_METHOD=scram-sha-256', 'postgres:18']);
  if (created.status !== 0) throw new Error(`docker run failed: ${String(created.stderr).slice(0, 200)}`);
  const stop = () => sh(['rm', '-f', name]);
  try {
    for (let i = 0; i < 60; i++) { if (sh(['exec', name, 'pg_isready', '-U', 'postgres', '-h', '127.0.0.1']).status === 0 && sh(['exec', name, 'psql', '-U', 'postgres', '-tAc', 'select 1']).status === 0) break; spawnSync('sleep', ['1']); }
    const su = (db, sql) => { const x = sh(['exec', '-i', name, 'psql', '-U', 'postgres', '-d', db, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1'], sql); if (x.status !== 0) throw new Error(`setup SQL failed (${db}): ${String(x.stderr).split('\n')[0].slice(0, 160)}`); return x.stdout.trim(); };
    const pws = {}; const setups = new Map();
    for (const cfg of CONFIGS) {
      pws[cfg.key] = { migrator: randomBytes(10).toString('hex'), runtime: randomBytes(10).toString('hex'), jobs: randomBytes(10).toString('hex') };
      const st = setupSql(cfg, pws[cfg.key]); setups.set(cfg.key, st);
      su('postgres', st.pre);
    }
    for (let i = 0; i < Math.max(0, others - (CONFIGS.length - 1)); i++) su('postgres', `create database scratch_other_${i}; revoke all on database scratch_other_${i} from public;`);
    for (const cfg of CONFIGS) su(cfg.db, schemaSql(cfg, setups.get(cfg.key)));
    if (mutate) { const first = CONFIGS[0]; const other = CONFIGS[1]; su(mutate === 'runtime_connects_foreign' ? 'postgres' : first.db, MUTATIONS[mutate](first, other)); }
    const dbs = su('postgres', "select datname from pg_database where not datistemplate and datname<>'postgres' order by datname").split('\n').filter(Boolean);
    const ip = sh(['inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', name]).stdout.trim(); // non-loopback, so pg_hba demands scram
    const report = [];
    for (const cfg of CONFIGS) {
      const foreign = dbs.filter((d) => d !== cfg.db);
      const pw = pws[cfg.key]; const roles = rolesOf(cfg);
      const exec = (c) => {
        const password = c.wrongPassword ? `wrong-${pw[c.role]}` : pw[c.role];
        const x = sh(['exec', '-i', '-e', `PGPASSWORD=${password}`, '-e', 'PGCONNECT_TIMEOUT=8', name, 'psql', '-h', ip, '-U', roles[c.role], '-d', c.db, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate'], `BEGIN;\n${c.sql};\nROLLBACK;\n`);
        return classify(x.stderr);
      };
      const beh = runMatrix(buildMatrix(cfg, foreign), exec);
      const cat = buildCatalog(cfg).map((c) => { let got = ''; try { got = su(c.db, c.sql).split('\n')[0]; } catch (e) { got = 'ERR'; } return { id: c.id, kind: c.kind, expect: c.exp, code: got, pass: got === c.exp }; });
      const catS = summarise(cat);
      const total = { grants: beh.grants + catS.grants, denials: beh.denials + catS.denials, failures: beh.failures + catS.failures, failed: [...beh.failed, ...catS.failed] };
      report.push({ db: cfg.key, foreign: foreign.length, ...total, pass: verdict(total, minDenials) });
      log(`${cfg.key}: foreign_databases=${foreign.length} grants=${total.grants} denials=${total.denials} failures=${total.failures}${total.failed.length ? ' failed=' + total.failed.join(',') : ''} ${verdict(total, minDenials) ? 'PASS' : 'FAIL'}`);
    }
    return report;
  } finally { stop(); }
}

export function main(argv) {
  const has = (f) => argv.includes(f); const val = (f, d) => (argv.includes(f) ? argv[argv.indexOf(f) + 1] : d);
  const minDenials = Number(val('--min-denials', 0)); // scratch has few tables: the 123 target is for the TEST run (B4), pass --min-denials 123 there
  const others = Number(val('--others', 9));
  if (has('--list')) {
    for (const cfg of CONFIGS) {
      const foreign = Array.from({ length: others }, (_, i) => `other_${i}`);
      const m = buildMatrix(cfg, foreign); const c = buildCatalog(cfg);
      console.log(`${cfg.key}: behavioural=${m.length} (allow ${m.filter((x) => x.kind === 'allow').length}, deny ${m.filter((x) => x.kind === 'deny').length}) catalog=${c.length} denials_total=${m.filter((x) => x.kind === 'deny').length + c.filter((x) => x.kind === 'deny').length}`);
    }
    return 0;
  }
  if (!has('--scratch')) { console.error('usage: rolecheck-matrix.mjs --list | --scratch [--mutate <name>] [--min-denials N] [--others N]'); return 2; }
  const mutate = val('--mutate', null);
  if (mutate && !MUTATIONS[mutate]) { console.error(`unknown mutation; one of ${Object.keys(MUTATIONS).join(', ')}`); return 2; }
  const report = scratch({ mutate, others, minDenials, log: (l) => console.log(l) });
  const allPass = report.every((x) => x.pass);
  if (mutate) { console.log(allPass ? `MUTATION ${mutate} SURVIVED (the matrix did not catch it)` : `MUTATION ${mutate} KILLED`); return allPass ? 1 : 0; }
  console.log(allPass ? 'RESULT PASS (scratch, FIXTURE_TESTED; no criterion is marked MET)' : 'RESULT FAIL');
  return allPass ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main(process.argv.slice(2)));
