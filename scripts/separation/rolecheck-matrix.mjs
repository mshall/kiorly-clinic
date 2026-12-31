#!/usr/bin/env node
// AH-C2 criterion 3 (negative permission tests), parametrised for three databases.
// W751, risk 2; Q-436: the Provider grant document and its embedded `providersplit-roles-check.sh` are updated together in the same PR (jobs PayWebhookInbox SELECT revoked).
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
//   node scripts/separation/rolecheck-matrix.mjs --grant-diff --baseline-dir <dir> --grant-doc <sql> [--db platform]   (offline dry run, no database)
//   node scripts/separation/rolecheck-matrix.mjs --scratch [--mutate] [--min-denials 123] [--others 9]
//   node scripts/separation/rolecheck-matrix.mjs --scratch-doc --db marketplace|platform --baseline-dir <dir> --grant-doc <sql> [--mutate <name>] [--image postgres:16] [--detail]   (real baseline + real grant document, scratch container)
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { scratchLabels, labelArgs } from '../ci/docker-scratch-gc.mjs';

export const SCRATCH_PREFIX = 'scratch-rolecheck-';
export const DEFAULT_MIN_DENIALS = 123; // Provider TEST measure (closure plan, criterion 3); enforced by verdict() callers that pass it

/** One entry per product database. `prefix` gives the four roles `${prefix}_owner|migrator|runtime|jobs`. */
export const CONFIGS = [
  { key: 'provider', db: 'kiorly_provider', prefix: 'kiorly_provider', sample: ['Provider', 'BookingIntent'],
    jobs: ['OutboxEvent', 'InboxEvent'], jobsReadDenied: ['PayWebhookInbox'], runtimeReadAllowed: ['PayWebhookInbox'], // Q-436: jobs SELECT on PayWebhookInbox revoked; runtime keeps read-only SELECT on money tables
    money: ['PaymentIntent', 'PaymentAttempt', 'PaymentDispute', 'PaymentMethodToken', 'Refund', 'Payout', 'LedgerTx', 'LedgerEntry', 'PayLink', 'PayLinkIssue', 'PayRoutingDecision', 'PayWebhookInbox', 'PspSettlementFile', 'PspSettlementLine'],
    // guarded by the Provider row trigger (migration 20271228900001) but not read-only for runtime in grant document 6b: only the migrator guard probe applies
    guardOnly: ['RefundDestinationChoice'] },
  // Marketplace is a NEW database (no old login role, no bridge membership); `sample` are two tables of the real split baseline that carry an `id` column (Q-148: `Order`/`Listing` do not exist there).
  { key: 'marketplace', db: 'kiorly_marketplace', prefix: 'kiorly_marketplace', sample: ['ActivationRedemption', 'LabPatientMerge'], newDatabase: true,
    jobs: ['OutboxEvent', 'InboxEvent'], money: [] },
  { key: 'platform', db: 'platform', prefix: 'kiorly_platform', oldLogin: 'platform', // A2: the real host login is `platform` (cfg.oldLogin; other databases: the prefix is the login); O-1: the kernel DATABASE is `platform`; `kiorly_platform` is only the role prefix (and today's login role)
    sample: ['PatientProfile', 'FlagValue'],
    jobs: ['OutboxEvent', 'InboxEvent'], jobsReadDenied: ['PayWebhookInbox'], money: [] },
];

/** The old LOGIN role of a database (bridge target): cfg.oldLogin when set (platform), else the prefix (provider). */
export const oldLoginOf = (cfg) => cfg.oldLogin ?? cfg.prefix;

export const rolesOf = (cfg) => ({
  owner: `${cfg.prefix}_owner`, migrator: `${cfg.prefix}_migrator`,
  runtime: `${cfg.prefix}_runtime`, jobs: `${cfg.prefix}_jobs`,
});
/** Tables carrying the Provider money row guard trigger: the read-only money tables plus the guard-only ones. */
export const guardedTables = (cfg) => [...cfg.money, ...(cfg.guardOnly ?? [])];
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
  }
  for (const t of guardedTables(cfg)) D(`mt-${t}`, 'migrator', 'P0001', `insert into ${q(t)} default values`); // row guard trigger, proven as the schema role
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
  // Q-436: tables that exist but are NOT jobs-readable: explicit negative SELECT cells (the catalog c13 and the sweep also deny them)
  (cfg.jobsReadDenied ?? []).forEach((t, i) => D(i ? `j08-${i + 1}` : 'j08', 'jobs', '42501', `select count(*) from ${q(t)}`));
  // positive read cell: the runtime keeps SELECT on the revoked table (read-only money table on the Provider)
  (cfg.runtimeReadAllowed ?? []).forEach((t, i) => A(i ? `r27-${i + 1}` : 'r27', 'runtime', `select count(*) from ${q(t)}`));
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
    { id: 'c13', kind: 'deny', db: cfg.db, exp: '0', sql: `select count(*) from pg_class c where ${pub} and c.relname not in (${jq}) and (has_table_privilege('${r.jobs}', c.oid, 'SELECT') or has_table_privilege('${r.jobs}', c.oid, 'INSERT') or has_table_privilege('${r.jobs}', c.oid, 'UPDATE') or has_table_privilege('${r.jobs}', c.oid, 'DELETE'))` },
    { id: 'c15', kind: 'deny', db: 'postgres', exp: '0', sql: `select count(*) from pg_database d, unnest(array['${r.migrator}','${r.runtime}','${r.jobs}']) r where not d.datistemplate and d.datname not in ('${cfg.db}','postgres') and has_database_privilege(r, d.datname, 'CONNECT')` },
    { id: 'c17', kind: 'deny', db: 'postgres', exp: '0', sql: `select count(*) from pg_auth_members m join pg_roles r on r.oid=m.member where r.rolname in ('${r.runtime}','${r.jobs}')` },
    ...(cfg.money.length ? [{ id: 'c26', kind: 'deny', db: cfg.db, exp: '0', sql: `select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relname in (${mq}) and (has_table_privilege('${r.runtime}', c.oid, 'INSERT') or has_table_privilege('${r.runtime}', c.oid, 'UPDATE') or has_table_privilege('${r.runtime}', c.oid, 'DELETE') or has_table_privilege('${r.runtime}', c.oid, 'TRUNCATE') or has_table_privilege('${r.jobs}', c.oid, 'INSERT') or has_table_privilege('${r.jobs}', c.oid, 'UPDATE'))` }] : []),
  ];
}

// ---------------------------------------------------------------- R1 per-table catalog sweep (C3, coordinator ruling A7 item 4)
// The 123-denials threshold stays. The sweep adds one catalog cell per real (role, table, privilege) triple that a role document
// forbids, read from the catalog of the database under test (never a fixed list). Pure generator: same tables in, same cells out.
//   A  every foreign login role (migrator, runtime, jobs of the OTHER databases) x every table x SELECT   -> must be f
//   B  own jobs role x every table outside its inbox/outbox pair x SELECT -> must be f (Q-436: the pay inbox is outside the pair, no readable exception)
//   C  own runtime role x every table x TRUNCATE, and x _prisma_migrations x SELECT                         -> must be f
// Allow cells (grants, not counted as denials): runtime DML per table except the ledger, jobs DML on its own pair.
export const LEDGER = '_prisma_migrations';
export const SWEEP_ALLOW_PRIVS = ['SELECT', 'INSERT', 'UPDATE', 'DELETE'];

/** Login roles of the other databases (the roles a foreign service would hold). Sorted, never the own prefix. */
export function foreignLoginRoles(cfg, configs = CONFIGS) {
  return configs.filter((c) => c.key !== cfg.key).flatMap((c) => { const r = rolesOf(c); return [r.jobs, r.migrator, r.runtime]; }).sort();
}

/** tables = names of the public tables read from the catalog. Returns { denials, grants }, both sorted by id, ids unique. */
export function buildTableSweep(cfg, tables, configs = CONFIGS) {
  const T = [...new Set(tables)].sort(); const r = rolesOf(cfg);
  const deny = []; const grant = [];
  const D = (role, table, priv, rule) => deny.push({ id: `t:${role}:${table}:${priv}`, kind: 'deny', role, table, priv, rule, db: cfg.db, expect: 'f' });
  const G = (role, table, priv, rule) => grant.push({ id: `t:${role}:${table}:${priv}`, kind: 'grant', role, table, priv, rule, db: cfg.db, expect: 't' });
  for (const role of foreignLoginRoles(cfg, configs)) for (const t of T) D(role, t, 'SELECT', 'A');
  const jobsReads = new Set(cfg.jobs); // deliberately readable by jobs (matrix cells j01, j02); nothing else
  for (const t of T) if (!jobsReads.has(t)) D(r.jobs, t, 'SELECT', 'B');
  for (const t of T) D(r.runtime, t, 'TRUNCATE', 'C');
  if (T.includes(LEDGER)) D(r.runtime, LEDGER, 'SELECT', 'C');
  for (const t of T) if (t !== LEDGER) for (const p of SWEEP_ALLOW_PRIVS) if (!cfg.money.includes(t) || p === 'SELECT') G(r.runtime, t, p, 'runtime-dml');
  for (const t of cfg.jobs) if (T.includes(t)) for (const p of SWEEP_ALLOW_PRIVS) G(r.jobs, t, p, 'jobs-pair');
  const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return { denials: deny.sort(byId), grants: grant.sort(byId) };
}

const lit = (x) => `'${String(x).replace(/'/g, "''")}'`;
/** One read-only superuser query: one row `id|t` or `id|f` per cell. */
export function sweepCellsSql(cells) {
  if (cells.length === 0) return 'select 1 where false';
  const rows = cells.map((c) => `(${lit(c.id)},${lit(c.role)},${lit(c.table)},${lit(c.priv)})`).join(',\n');
  return `select v.id||'|'||has_table_privilege(v.r, format('public.%I', v.t), v.p)::text from (values\n${rows}\n) v(id,r,t,p)`;
}

/** rows: Map id -> 't'|'f' (from the query). A missing row is a failure ('MISSING'), never a pass. Returns result objects like runMatrix. */
export function judgeSweep(cells, rows) {
  return cells.map((c) => { const code = rows.get(c.id) ?? 'MISSING'; return { id: c.id, kind: c.kind, role: c.role, db: c.db, expect: c.expect, code, pass: code === c.expect }; });
}
export function parseSweepRows(out) {
  const m = new Map();
  for (const line of String(out).split('\n')) { const i = line.lastIndexOf('|'); if (i > 0) m.set(line.slice(0, i), line.slice(i + 1).trim() === 'true' ? 't' : 'f'); }
  return m;
}
/** Tables of the public schema from the catalog (query for superuser). */
export const TABLES_SQL = "select relname from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p') order by relname";
/** Offline plan: tables from baseline CREATE TABLE plus the ledger, so the denial count can be shown without a database. */
export function sweepPlan(cfg, baselineSqlTexts, configs = CONFIGS) {
  const tables = [...new Set([...baselineSqlTexts.flatMap(parseCreateTables), LEDGER])].sort();
  const s = buildTableSweep(cfg, tables, configs);
  return { db: cfg.db, tables: tables.length, sweepDenials: s.denials.length, sweepGrants: s.grants.length };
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


// ---------------------------------------------------------------- grant dry run against a generated baseline (V22.5 kernel B1)
// Offline and pure: no database, no container, no connection option. Reads the K3/A3 generated baseline migrations
// (CREATE TABLE statements) and one grant document, and reports what the document would grant, per role, on a fresh
// install of that baseline. It never executes SQL. Findings are failures; a clean run means the parsed statements equal the expected per-role matrix; PL/pgSQL loop predicates and statement order are not evaluated.
const stripSqlComments = (text) => { // string-aware: `--` and `/* */` inside a single-quoted literal are kept
  const t = String(text); let out = ''; let i = 0; let q = false;
  while (i < t.length) {
    const c = t[i]; const n = t[i + 1];
    if (q) { out += c; if (c === "'") { if (n === "'") { out += n; i += 2; continue; } q = false; } i++; continue; }
    if (c === "'") { q = true; out += c; i++; continue; }
    if (c === '-' && n === '-') { while (i < t.length && t[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { const e = t.indexOf('*/', i + 2); i = e < 0 ? t.length : e + 2; out += ' '; continue; }
    out += c; i++;
  }
  return out;
};

/** Table names created by CREATE TABLE statements (quoted or plain, schema prefix `public.` allowed). Sorted, unique. */
export function parseCreateTables(sql) {
  const names = new Set();
  for (const m of stripSqlComments(sql).matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?public"?\.)?"?([A-Za-z_][A-Za-z0-9_]*)"?\s*\(/gi)) names.add(m[1]);
  return [...names].sort();
}


// Privilege matrix: every GRANT / REVOKE / OWNER / membership / default-privilege / role statement (also inside EXECUTE format strings
// and the FOREACH array) becomes entries `op|object|role -> privileges`. Static set comparison: statement order and PL/pgSQL loop
// predicates are NOT evaluated. Fail closed: a GRANT/REVOKE/ALTER DEFAULT PRIVILEGES/OWNER/role statement the parser cannot read is a
// finding (g15), and an IF condition other than `to_regclass(..) IS NOT NULL` is a finding (g16).
const DML = 'DELETE,INSERT,SELECT,UPDATE';
const normPrivs = (x) => { const u = String(x).toUpperCase().replace(/\s+/g, ' ').trim(); if (u === 'ALL' || u === 'ALL PRIVILEGES') return 'ALL'; return [...new Set(u.split(',').map((p) => p.trim()).filter(Boolean))].sort().join(','); };
const objName = (x) => String(x).trim().replace(/^"?public"?\./i, '').replace(/"/g, '');
const unq = (x) => String(x).trim().replace(/^"|"$/g, '');
/** Grantee text -> { list, opt }: handles TO GROUP, WITH GRANT/ADMIN OPTION, GRANTED BY, CASCADE/RESTRICT, newlines. */
const grantees = (x) => {
  let s = String(x).trim(); let opt = '';
  s = s.replace(/\s+(CASCADE|RESTRICT)\s*$/i, '').replace(/\s+GRANTED\s+BY\s+\S+\s*$/i, '');
  const o = /\s+WITH\s+(GRANT|ADMIN)\s+OPTION\s*$/i.exec(s); if (o) { opt = `+${o[1].toUpperCase()} OPTION`; s = s.slice(0, o.index); }
  const list = s.split(',').map((r) => unq(r.replace(/^\s*GROUP\s+/i, ''))).filter(Boolean).map((r) => (r.toUpperCase() === 'PUBLIC' ? 'PUBLIC' : r));
  return { list, opt };
};
const plainList = (x) => String(x).split(',').map(unq).filter(Boolean);
const ROLE_ATTRS = { SUPERUSER: ['SUPERUSER', 'on'], NOSUPERUSER: ['SUPERUSER', 'off'], CREATEDB: ['CREATEDB', 'on'], NOCREATEDB: ['CREATEDB', 'off'], CREATEROLE: ['CREATEROLE', 'on'], NOCREATEROLE: ['CREATEROLE', 'off'], REPLICATION: ['REPLICATION', 'on'], NOREPLICATION: ['REPLICATION', 'off'], BYPASSRLS: ['BYPASSRLS', 'on'], NOBYPASSRLS: ['BYPASSRLS', 'off'], LOGIN: ['LOGIN', 'on'], NOLOGIN: ['LOGIN', 'off'], INHERIT: ['INHERIT', 'on'], NOINHERIT: ['INHERIT', 'off'] };
const snippet = (t, i) => t.slice(i, i + 80).replace(/\s+/g, ' ').trim();

/** Returns { map: Map<key, privs>, publicGrants, unparsed: string[], conditions: string[], roleTargets: string[] } from comment-free SQL text. */
export function parseGrantEntries(t, jobsTables = []) {
  const map = new Map(); let publicGrants = 0; const unparsed = []; const conditions = []; const roleTargets = new Set();
  const add = (key, privs) => { const cur = map.get(key); map.set(key, cur && cur !== privs ? normPrivs(`${cur},${privs}`) : privs); };
  const pub = (w) => { if (w === 'PUBLIC') publicGrants++; };
  let rest = String(t);
  // role statements: attributes per role (final state wins); the name may be %I with the names as quoted literals on the same line
  const attrState = new Map();
  for (const m of [...rest.matchAll(/\b(CREATE|ALTER)\s+(ROLE|USER)\s+(%I|"?[A-Za-z_][\w$]*"?)([^;'\n]*)/gi)]) {
    let names = [unq(m[3])];
    if (m[3] === '%I') {
      const ls = rest.lastIndexOf('\n', m.index) + 1; const le = rest.indexOf('\n', m.index); const line = rest.slice(ls, le < 0 ? rest.length : le).replace(/:'\w+'/g, '');
      names = [...new Set([...line.matchAll(/'([A-Za-z_]\w*)'/g)].map((x) => x[1]))];
      if (names.length === 0) unparsed.push(`role statement with %I and no role literal: ${snippet(rest, m.index)}`);
    }
    for (const n of names) roleTargets.add(n);
    for (const tok of m[4].match(/[A-Za-z_]+/g) ?? []) {
      const u = tok.toUpperCase();
      if (u === 'WITH' || u === 'ENCRYPTED' || u === 'UNENCRYPTED') continue;
      for (const n of names) {
        if (ROLE_ATTRS[u]) { const [a, v] = ROLE_ATTRS[u]; attrState.set(`${n}|${a}`, v); } else if (u === 'PASSWORD') attrState.set(`${n}|PASSWORD`, 'set');
        else unparsed.push(`role attribute not modelled: ${u} (${snippet(rest, m.index)})`);
      }
    }
  }
  for (const [k, v] of attrState) { const [n, a] = k.split('|'); add(`ROLEATTR|${n}|${a}`, v); }
  rest = rest.replace(/\b(CREATE|ALTER)\s+(ROLE|USER)\s+(%I|"?[A-Za-z_][\w$]*"?)([^;'\n]*)/gi, ' ');
  // IF conditions: only `to_regclass(...) IS NOT NULL` is modelled; any other predicate may narrow a grant or an ownership statement
  for (const m of rest.matchAll(/(?<!END\s)\bIF\s+(.+?)\s+THEN\b/gi)) if (!/^to_regclass\(.*\)\s+IS\s+NOT\s+NULL$/i.test(m[1].trim())) conditions.push(m[1].trim().slice(0, 80));
  for (const m of rest.matchAll(/\b(ELSIF|ELSEIF|CASE\s+WHEN)\b/gi)) conditions.push(`${m[1]} (${snippet(rest, m.index)})`);
  // default privileges (several roles and schemas allowed, FOR ROLE optional)
  rest = rest.replace(/ALTER\s+DEFAULT\s+PRIVILEGES\s+(?:FOR\s+(?:ROLE|USER)\s+([^;']*?)\s+)?(?:IN\s+SCHEMA\s+([^;']*?)\s+)?(GRANT|REVOKE)\s+([^;']*?)\s+ON\s+(TABLES|SEQUENCES|FUNCTIONS|ROUTINES|TYPES|SCHEMAS)\s+(TO|FROM)\s+([^;']+)/gi, (_m, forRole, schema, op, privs, kind, _d, who) => {
    const g = grantees(who);
    for (const fr of (forRole ? plainList(forRole) : ['*'])) for (const sc of (schema ? plainList(schema) : ['*'])) for (const w of g.list) { add(`DEF${op.toUpperCase()}|for=${fr}|schema=${sc}|${kind.toLowerCase()}|${w}`, normPrivs(privs) + g.opt); if (op.toUpperCase() === 'GRANT') pub(w); }
    return ' ';
  });
  // ownership: `OWNER` = generated from a catalog loop (placeholders) or a single database/schema; `OWNER:static` = one literal object
  rest = rest.replace(/ALTER\s+(DATABASE|SCHEMA|TABLE|SEQUENCE|TYPE|FUNCTION|VIEW|MATERIALIZED\s+VIEW|PROCEDURE|ROUTINE|DOMAIN)\s+([^;'\n]*?)\s+OWNER\s+TO\s+("?[\w$]+"?)/gi, (_m, kind, obj, role) => {
    const k = kind.toLowerCase().replace(/\s+/g, ' '); add(`OWNER|${k}|${unq(role)}`, /DATABASE|SCHEMA/i.test(k) || /%/.test(obj) ? 'OWNER' : 'OWNER:static'); return ' ';
  });
  // GRANT / REVOKE ... ON <object> TO|FROM <grantees>
  rest = rest.replace(/\b(GRANT|REVOKE)\s+([^;']*?)\s+ON\s+([^;']*?)\s+(TO|FROM)\s+([^;']+)/gi, (m0, op, privs, objRaw, _d, who) => {
    const o = objRaw.replace(/\s+/g, ' ').trim(); const P = normPrivs(privs.replace(/^GRANT\s+OPTION\s+FOR\s+/i, '')); const g = grantees(who); let objs; let x;
    if ((x = /^ALL (TABLES|SEQUENCES|FUNCTIONS|PROCEDURES|ROUTINES) IN SCHEMA (.+)$/i.exec(o))) objs = x[2].split(',').map((s) => `${x[1].toLowerCase()}:*@${unq(s)}`);
    else if ((x = /^(DATABASE|SCHEMA) (.+)$/i.exec(o))) objs = x[2].split(',').map((s) => `${x[1].toLowerCase()}:${unq(s)}`);
    else if ((x = /^(FUNCTION|PROCEDURE|ROUTINE) (.+)$/i.exec(o))) objs = [x[2].trim() === '%s' ? 'function:each' : `${x[1].toLowerCase()}:${x[2].trim()}`];
    else if ((x = /^(SEQUENCE|TYPE|DOMAIN|LANGUAGE|TABLESPACE|FOREIGN DATA WRAPPER|FOREIGN SERVER|LARGE OBJECT|PARAMETER) (.+)$/i.exec(o))) objs = x[2].split(',').map((s) => `${x[1].toLowerCase()}:${objName(s)}`);
    else { const names = o.replace(/^TABLE\s+/i, '').split(',').map((s) => objName(s)).filter(Boolean); objs = names.flatMap((n) => (n === '%I' ? jobsTables.map((j) => `table:${j}`) : [`table:${n}`])); }
    for (const ob of objs) for (const w of g.list) { add(`${op.toUpperCase()}|${ob}|${w}`, P + g.opt); if (op.toUpperCase() === 'GRANT') pub(w); }
    return ' ';
  });
  // role membership: GRANT role[, role] TO grantee[, ...]  (any role, predefined roles and PUBLIC included)
  rest = rest.replace(/\b(GRANT|REVOKE)\s+([^;']+?)\s+(TO|FROM)\s+([^;']+)/gi, (_m, op, roles, _d, who) => {
    const g = grantees(who);
    for (const r of roles.split(',').map(unq).filter(Boolean)) for (const w of g.list) { add(`${op.toUpperCase() === 'GRANT' ? 'MEMBER' : 'REVOKEMEMBER'}|${r}|${w}`, `MEMBER${g.opt}`); if (op.toUpperCase() === 'GRANT') pub(w); }
    return ' ';
  });
  // fail closed: anything privilege-shaped that is still in the text was not understood
  for (const m of rest.matchAll(/\b(GRANT|REVOKE)\b|ALTER\s+DEFAULT\s+PRIVILEGES|\bOWNER\s+TO\b|\bREASSIGN\s+OWNED\b|\bDROP\s+OWNED\b|\bSET\s+(?:SESSION\s+AUTHORIZATION|LOCAL\s+ROLE|ROLE)\b|\b(?:CREATE|ALTER|DROP)\s+(?:ROLE|USER|GROUP)\b|\bALTER\s+SYSTEM\b/gi)) unparsed.push(`unparsed statement: ${snippet(rest, m.index)}`);
  return { map, publicGrants, unparsed, conditions, roleTargets: [...roleTargets].sort() };
}

/** The matrix a platform-style grant document must produce (roles from rolesOf, tables from the config). */
export function expectedEntries(cfg) {
  const r = rolesOf(cfg); const m = new Map(); const e = (k, p) => m.set(k, p); const db = `database:${cfg.db}`;
  for (const x of [r.owner, r.migrator, r.runtime, r.jobs]) { for (const a of ['SUPERUSER', 'CREATEDB', 'CREATEROLE', 'REPLICATION', 'BYPASSRLS']) e(`ROLEATTR|${x}|${a}`, 'off'); e(`ROLEATTR|${x}|LOGIN`, x === r.owner ? 'off' : 'on'); if (x !== r.owner) e(`ROLEATTR|${x}|PASSWORD`, 'set'); }
  e(`REVOKE|${db}|PUBLIC`, 'ALL'); for (const x of [r.migrator, r.runtime, r.jobs]) { e(`REVOKE|${db}|${x}`, 'ALL'); e(`GRANT|${db}|${x}`, 'CONNECT'); }
  e('REVOKE|schema:public|PUBLIC', 'ALL'); e(`GRANT|schema:public|${r.migrator}`, 'CREATE,USAGE'); e(`GRANT|schema:public|${r.runtime}`, 'USAGE'); e(`GRANT|schema:public|${r.jobs}`, 'USAGE');
  e(`OWNER|database|${r.owner}`, 'OWNER'); e(`OWNER|schema|${r.owner}`, 'OWNER'); for (const k of ['table', 'sequence', 'type', 'function']) e(`OWNER|${k}|${r.migrator}`, 'OWNER');
  if (!cfg.newDatabase) e(`MEMBER|${r.migrator}|${oldLoginOf(cfg)}`, 'MEMBER');
  e(`GRANT|tables:*@public|${r.runtime}`, DML); e(`GRANT|sequences:*@public|${r.runtime}`, 'SELECT,USAGE'); e(`REVOKE|table:_prisma_migrations|${r.runtime}`, 'ALL');
  for (const t of cfg.jobs) e(`GRANT|table:${t}|${r.jobs}`, DML);
  // new database: jobs gets only the sequences its two tables own (granted per sequence in a loop), not every sequence
  if (cfg.newDatabase) e('GRANT|sequence:%s|' + r.jobs, 'SELECT,USAGE'); else e(`GRANT|sequences:*@public|${r.jobs}`, 'SELECT,USAGE');
  e('REVOKE|functions:*@public|PUBLIC', 'EXECUTE'); for (const x of [r.runtime, r.jobs, r.migrator]) e(`GRANT|function:each|${x}`, 'EXECUTE');
  // new database: only the migrator creates objects, so default privileges are written for it alone and the document sets no default function privileges (recorded in NEW_DATABASE_DEVIATIONS)
  for (const f of (cfg.newDatabase ? [r.migrator] : [r.migrator, oldLoginOf(cfg)])) {
    e(`DEFGRANT|for=${f}|schema=public|tables|${r.runtime}`, DML); e(`DEFGRANT|for=${f}|schema=public|sequences|${r.runtime}`, 'SELECT,USAGE');
    if (cfg.newDatabase) continue;
    e(`DEFREVOKE|for=${f}|schema=*|functions|PUBLIC`, 'EXECUTE'); for (const x of [r.runtime, r.jobs]) e(`DEFGRANT|for=${f}|schema=public|functions|${x}`, 'EXECUTE');
  }
  return m;
}

/** Documented, deliberate differences of a new-database grant document from the platform-shaped matrix. Reported in the plan so they are not silent. */
export const NEW_DATABASE_DEVIATIONS = [
  'no old login role and no bridge membership (new database)',
  'jobs holds USAGE and SELECT only on the sequences owned by its two tables, not on every sequence',
  'no default function privileges: functions created later by the migrator stay executable by PUBLIC (the document says so; only the own logins can connect)',
];

/** missing, extra and altered entries of an actual matrix against an expected one. */
export function diffEntries(actual, expected) {
  const missing = [], extra = [], altered = [];
  for (const [k, v] of expected) { if (!actual.has(k)) missing.push({ key: k, expected: v }); else if (actual.get(k) !== v) altered.push({ key: k, expected: v, actual: actual.get(k) }); }
  for (const [k, v] of actual) if (!expected.has(k)) extra.push({ key: k, actual: v });
  return { missing, extra, altered };
}

/** Facts read from a grant document (comments removed). */
export function parseGrantDoc(sql) {
  // the platform documents take the database name as a psql variable (`:"kdb"`, default set by `\set kdb <name>`); resolve it to the default so the checks below see the real name
  const kdbDefault = /^\\set\s+kdb\s+([A-Za-z_][A-Za-z0-9_]*)\s*$/m.exec(String(sql))?.[1];
  // the same for the old LOGIN role (`:"old"`, default set by `\set old <name>`, A2)
  const oldDefault = /^\\set\s+old\s+([A-Za-z_][A-Za-z0-9_]*)\s*$/m.exec(String(sql))?.[1];
  const t = stripSqlComments(sql).replace(/:"kdb"/g, kdbDefault ?? ':"kdb"').replace(/:"old"/g, oldDefault ?? ':"old"');
  const roleNames = [...new Set([...t.matchAll(/\bkiorly_[a-z0-9_]+\b/g)].map((m) => m[0]))].sort();
  const dbNames = [...new Set([...t.matchAll(/(?:ALTER\s+DATABASE|ON\s+DATABASE)\s+([A-Za-z_][A-Za-z0-9_]*)/gi)].map((m) => m[1]))].sort();
  const jobsTables = [...t.matchAll(/FOREACH\s+\w+\s+IN\s+ARRAY\s+ARRAY\[([^\]]*)\]/gi)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])).sort();
  const entries = parseGrantEntries(t, jobsTables);
  const publicGrants = entries.publicGrants;
  const ledgerRevoke = /REVOKE\s+ALL\s+ON\s+TABLE\s+public\._prisma_migrations\s+FROM\s+(\w+)/i.exec(t)?.[1] ?? null;
  const runtimeDmlAll = /GRANT\s+SELECT,\s*INSERT,\s*UPDATE,\s*DELETE\s+ON\s+ALL\s+TABLES\s+IN\s+SCHEMA\s+public\s+TO\s+(\w+)/i.exec(t)?.[1] ?? null;
  const moneyRevoke = /REVOKE\s+[^;]*\bON\s+TABLE\s+public\."?(?:PaymentIntent|LedgerTx)/i.test(t);
  return { roleNames, dbNames, jobsTables, publicGrants, ledgerRevoke, runtimeDmlAll, moneyRevoke, entries: entries.map, unparsed: entries.unparsed, conditions: entries.conditions, roleTargets: entries.roleTargets };
}

/** baselineSqlTexts: array of migration.sql texts. Returns { tables, findings, plan, ok }. */
export function grantDryRun(cfg, baselineSqlTexts, grantDocSql) {
  const tables = [...new Set(baselineSqlTexts.flatMap(parseCreateTables))].sort();
  const doc = parseGrantDoc(grantDocSql); const r = rolesOf(cfg);
  const ledger = '_prisma_migrations';
  const baseTables = [...tables.filter((x) => x !== ledger), ledger].sort(); // the ledger is created by migrate, never by a CREATE TABLE of the pair
  const f = [];
  const need = (cond, id, msg) => { if (!cond) f.push({ id, msg }); };
  const own = new Set(Object.values(r));
  const foreignRoles = doc.roleNames.filter((n) => n !== cfg.prefix && n !== oldLoginOf(cfg) && !own.has(n));
  need(foreignRoles.length === 0, 'g01', `role or database name outside the ${cfg.prefix} prefix: ${foreignRoles.join(',')}`);
  need(doc.dbNames.length > 0 && doc.dbNames.every((d) => d === cfg.db), 'g02', `database names in the document: ${doc.dbNames.join(',') || 'none'} (expected only ${cfg.db})`);
  need(doc.publicGrants === 0, 'g03', `${doc.publicGrants} GRANT ... TO PUBLIC statement(s)`);
  need(JSON.stringify(doc.jobsTables) === JSON.stringify([...cfg.jobs].sort()), 'g04', `jobs table list ${JSON.stringify(doc.jobsTables)} differs from the config ${JSON.stringify(cfg.jobs)}`);
  const missingJobs = doc.jobsTables.filter((x) => !tables.includes(x));
  need(missingJobs.length === 0, 'g05', `jobs tables absent from the baseline: ${missingJobs.join(',')}`);
  const missingSample = cfg.sample.filter((x) => !tables.includes(x));
  need(missingSample.length === 0, 'g06', `matrix sample tables absent from the baseline: ${missingSample.join(',')}`);
  need(doc.ledgerRevoke === r.runtime, 'g07', `ledger revoke targets ${doc.ledgerRevoke} (expected ${r.runtime})`);
  need(doc.runtimeDmlAll === r.runtime, 'g08', `table-wide DML grant targets ${doc.runtimeDmlAll} (expected ${r.runtime})`);
  need(tables.length > 0, 'g09', 'baseline holds no CREATE TABLE');
  const diff = diffEntries(doc.entries, expectedEntries(cfg));
  for (const x of diff.missing) f.push({ id: 'g10', msg: `missing grant: ${x.key} (${x.expected})` });
  for (const x of diff.extra) f.push({ id: 'g11', msg: `extra grant: ${x.key} (${x.actual})` });
  for (const x of diff.altered) f.push({ id: 'g12', msg: `altered grant: ${x.key} expected ${x.expected} found ${x.actual}` });
  const ownRoles = new Set([...Object.values(r)]);
  for (const n of doc.roleTargets) if (!ownRoles.has(n)) f.push({ id: 'g13', msg: `CREATE/ALTER ROLE for a role outside ${cfg.prefix}_owner|migrator|runtime|jobs: ${n}` });
  for (const x of doc.unparsed) f.push({ id: 'g15', msg: `fail closed, ${x}` });
  for (const x of doc.conditions) f.push({ id: 'g16', msg: `fail closed, PL/pgSQL condition not modelled (may narrow a grant or an ownership statement): ${x}` });
  const priv = (role, cls) => [...doc.entries].filter(([k]) => k.startsWith('GRANT|') && k.split('|')[2] === role && k.split('|')[1].startsWith(cls)).map(([, v]) => v).join(',');
  const has = (role, cls, p) => priv(role, cls).split(',').some((x) => x === p || x === 'ALL');
  const money = (CONFIGS.find((c) => c.key === 'provider')?.money ?? []).filter((x) => tables.includes(x));
  const tableOf = (role) => [...new Set([...doc.entries].filter(([k]) => k.startsWith('GRANT|table:') && k.split('|')[2] === role).map(([k]) => k.split('|')[1].slice(6)))].sort();
  const wideTables = (role) => doc.entries.has(`GRANT|tables:*@public|${role}`);
  const ledgerRev = doc.entries.get(`REVOKE|table:${ledger}|${r.runtime}`) === 'ALL';
  const ledgerGranted = doc.entries.has(`GRANT|table:${ledger}|${r.runtime}`);
  const ownKind = (k) => { const v = doc.entries.get(`OWNER|${k}|${r.migrator}`); return v === 'OWNER' ? 'catalog loop (placeholders)' : v === 'OWNER:static' ? 'static single object' : 'absent'; };
  const plan = {
    db: cfg.db, roles: r, baselineTables: tables.length, tablesWithLedger: baseTables.length,
    runtime: { dmlTables: wideTables(r.runtime) ? baseTables.length - (ledgerRev ? 1 : 0) : tableOf(r.runtime).length, ledger: ledgerRev && !ledgerGranted ? 'revoked' : (ledgerGranted ? 'granted' : 'not revoked'), truncate: has(r.runtime, 'table', 'TRUNCATE') ? 'granted' : 'none' },
    jobs: { dmlTables: tableOf(r.jobs).filter((x) => tables.includes(x)), dmlTablesNote: 'taken from the statements and the FOREACH array; loop and IF predicates are not evaluated (g16 fails closed on other conditions)', allOtherTables: wideTables(r.jobs) ? 'privilege on all tables' : 'no privilege', truncate: has(r.jobs, 'table', 'TRUNCATE') ? 'granted' : 'none' },
    migrator: { ownership: { table: ownKind('table'), sequence: ownKind('sequence'), type: ownKind('type'), function: ownKind('function') }, coverage: 'ownership statements found; per-object coverage inside the loops is not proven (loop predicates are not evaluated)' },
    moneyNamedTablesPresent: money.length, moneyRevokeInDocument: doc.moneyRevoke,
    deviations: cfg.newDatabase ? NEW_DATABASE_DEVIATIONS : [],
    matrix: { expected: expectedEntries(cfg).size, found: doc.entries.size, missing: diff.missing.length, extra: diff.extra.length, altered: diff.altered.length },
  };
  return { tables, findings: f, plan, ok: f.length === 0 };
}

function readSqlDir(dir) {
  const out = [];
  const walk = (d) => { for (const n of readdirSync(d).sort()) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n.endsWith('.sql')) out.push(readFileSync(p, 'utf8')); } };
  walk(dir); return out;
}

// ---------------------------------------------------------------- scratch runner (docker, throwaway)
const sh = (args, input) => spawnSync('docker', args, { input, encoding: 'utf8', timeout: 120000 });

export function setupSql(cfg, pw, foreignAll) {
  const r = rolesOf(cfg); const [t1, t2] = cfg.sample; const [outbox, inbox] = cfg.jobs;
  const all = [...new Set([...cfg.sample, ...cfg.jobs, ...guardedTables(cfg), ...(cfg.jobsReadDenied ?? []), ...(cfg.runtimeReadAllowed ?? [])])];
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
  if (guardedTables(cfg).length) {
    s.push("create function public.rc_guard() returns trigger language plpgsql as $f$ begin raise exception 'guard' using errcode='P0001'; end $f$;");
    for (const t of guardedTables(cfg)) s.push(`create trigger rc_guard_${t.toLowerCase()} before insert on ${q(t)} for each row execute function public.rc_guard();`);
  }
  s.push('reset role;');
  // runtime: DML on everything except the money tables (read only there)
  const dml = all.filter((t) => !cfg.money.includes(t));
  s.push(`grant select, insert, update, delete on ${dml.map(q).join(', ')} to ${r.runtime};`);
  if (cfg.money.length) s.push(`grant select on ${cfg.money.map(q).join(', ')} to ${r.runtime};`);
  s.push(`grant select, insert, update, delete on ${q(outbox)}, ${q(inbox)} to ${r.jobs};`);
  return s.join('\n');
}

/** Run the behavioural and catalog matrix of one config against the scratch container. Returns the summary row plus every check (id, kind, role, db, expected, got, pass). */
export function evaluate({ cfg, dbs, ip, name, pw, su, minDenials, log, sweep = false }) {
  const foreign = dbs.filter((d) => d !== cfg.db); const roles = rolesOf(cfg);
  const exec = (c) => {
    const password = c.wrongPassword ? `wrong-${pw[c.role]}` : pw[c.role];
    const x = sh(['exec', '-i', '-e', `PGPASSWORD=${password}`, '-e', 'PGCONNECT_TIMEOUT=8', name, 'psql', '-h', ip, '-U', roles[c.role], '-d', c.db, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate'], `BEGIN;\n${c.sql};\nROLLBACK;\n`);
    return classify(x.stderr);
  };
  const beh = runMatrix(buildMatrix(cfg, foreign), exec);
  const cat = buildCatalog(cfg).map((c) => { let got = ''; try { got = su(c.db, c.sql).split('\n')[0]; } catch (e) { got = 'ERR'; } return { id: c.id, kind: c.kind, role: 'catalog', db: c.db, expect: c.exp, code: got, pass: got === c.exp }; });
  let swp = [];
  if (sweep) {
    const tables = su(cfg.db, TABLES_SQL).split('\n').filter(Boolean); const sw = buildTableSweep(cfg, tables); const cells = [...sw.denials, ...sw.grants];
    swp = judgeSweep(cells, parseSweepRows(su(cfg.db, sweepCellsSql(cells))));
    log(`${cfg.key}: sweep_tables=${tables.length} sweep_denials=${sw.denials.length} sweep_grants=${sw.grants.length}`);
  }
  const catS = summarise([...cat, ...swp]);
  const total = { grants: beh.grants + catS.grants, denials: beh.denials + catS.denials, failures: beh.failures + catS.failures, failed: [...beh.failed, ...catS.failed] };
  const report = { db: cfg.key, foreign: foreign.length, ...total, pass: verdict(total, minDenials) };
  log(`${cfg.key}: foreign_databases=${foreign.length} grants=${total.grants} denials=${total.denials} failures=${total.failures}${total.failed.length ? ' failed=' + total.failed.join(',') : ''} ${report.pass ? 'PASS' : 'FAIL'}`);
  return { report, checks: [...beh.results, ...cat, ...swp] };
}

/** Table-wide privilege sweep (superuser, read only): per role and privilege, how many public tables and which names when at most 5. */
export const SWEEP_PRIVS = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES'];
export function sweepSql(cfg) {
  const r = rolesOf(cfg); const out = [];
  for (const role of [r.runtime, r.jobs, r.migrator]) for (const p of SWEEP_PRIVS) {
    out.push(`select '${role}|${p}|' || count(*) || '|' || coalesce((select string_agg(relname, ',' order by relname) from pg_class c2 where c2.relnamespace='public'::regnamespace and c2.relkind in ('r','p') and has_table_privilege('${role}', c2.oid, '${p}') and (select count(*) from pg_class c3 where c3.relnamespace='public'::regnamespace and c3.relkind in ('r','p') and has_table_privilege('${role}', c3.oid, '${p}')) <= 5), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and has_table_privilege('${role}', c.oid, '${p}')`);
  }
  return out;
}

/** A deliberate weakening per mutation, applied to the first config; every one must turn the matrix red. */
export const MUTATIONS = {
  runtime_truncate: (cfg) => `grant truncate on ${q(cfg.sample[0])} to ${rolesOf(cfg).runtime};`,
  runtime_ledger_read: (cfg) => `grant select on public._prisma_migrations to ${rolesOf(cfg).runtime};`,
  jobs_reads_sample: (cfg) => `grant select on ${q(cfg.sample[0])} to ${rolesOf(cfg).jobs};`,
  jobs_reads_pay_inbox: (cfg) => `grant select on ${q('PayWebhookInbox')} to ${rolesOf(cfg).jobs};`, // Q-436: re-granting jobs SELECT on the pay inbox must turn the matrix red (cell j08)
  foreign_reads_sample: (cfg, other) => `grant select on ${q(cfg.sample[0])} to ${rolesOf(other).runtime};`, // sweep cell class A must catch it
  runtime_connects_foreign: (cfg, other) => `grant connect on database ${other.db} to ${rolesOf(cfg).runtime};`,
};
/** No behavioural or catalog cell names a foreign role: without the per-table sweep these mutations always "survive". */
export const SWEEP_ONLY_MUTATIONS = ['foreign_reads_sample'];
export function sweepWanted(argv) {
  const i = argv.indexOf('--mutate');
  return argv.includes('--sweep') || (i >= 0 && SWEEP_ONLY_MUTATIONS.includes(argv[i + 1]));
}

function scratch({ mutate, others, minDenials, log, sweep }) {
  const name = `${SCRATCH_PREFIX}${randomBytes(4).toString('hex')}`;
  const adminPw = randomBytes(12).toString('hex');
  const created = sh(['run', '-d', '--rm', ...labelArgs(scratchLabels('rolecheck-matrix', 1)), '--tmpfs', '/var/lib/postgresql', '--name', name, '-e', `POSTGRES_PASSWORD=${adminPw}`, '-e', 'POSTGRES_HOST_AUTH_METHOD=scram-sha-256', 'postgres:18']);
  if (created.status !== 0) throw new Error(`docker run failed: ${String(created.stderr).slice(0, 200)}`);
  const stop = () => sh(['rm', '-fv', name]);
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
    for (const cfg of CONFIGS) report.push(evaluate({ cfg, dbs, ip, name, pw: pws[cfg.key], su, minDenials, log, sweep }).report);
    return report;
  } finally { stop(); }
}

/**
 * Q-148: the same matrix against the REAL split baseline and the REAL grant document of one database, in a throwaway container.
 * Baseline migrations are applied as superuser, the grant document is applied twice (B1 then B2 shape; the ACL digest must not change),
 * then the matrix runs as the real roles over scram. Output: counts, check ids, SQLSTATE codes; no password, no row, no host.
 */
export function scratchDoc({ key, baselineDir, grantDoc, others, minDenials, mutate, image, detail, log, sweep }) {
  const cfg = CONFIGS.find((c) => c.key === key);
  if (!cfg) throw new Error('unknown --db');
  const texts = readSqlDir(baselineDir); const tables = new Set(texts.flatMap(parseCreateTables));
  const missing = [...cfg.sample, ...cfg.jobs].filter((t) => !tables.has(t));
  if (missing.length) throw new Error(`tables absent from the baseline: ${missing.join(',')}`);
  const doc = readFileSync(grantDoc, 'utf8');
  const name = `${SCRATCH_PREFIX}${randomBytes(4).toString('hex')}`; const adminPw = randomBytes(12).toString('hex');
  const created = sh(['run', '-d', '--rm', ...labelArgs(scratchLabels('rolecheck-matrix-doc', 1)), '--tmpfs', '/var/lib/postgresql', '--name', name, '-e', `POSTGRES_PASSWORD=${adminPw}`, '-e', 'POSTGRES_HOST_AUTH_METHOD=scram-sha-256', image]);
  if (created.status !== 0) throw new Error(`docker run failed: ${String(created.stderr).slice(0, 200)}`);
  const stop = () => sh(['rm', '-fv', name]); // images up to postgres:17 declare VOLUME /var/lib/postgresql/data below the tmpfs: without -v that anonymous volume is left dangling
  try {
    for (let i = 0; i < 60; i++) { if (sh(['exec', name, 'pg_isready', '-U', 'postgres', '-h', '127.0.0.1']).status === 0 && sh(['exec', name, 'psql', '-U', 'postgres', '-tAc', 'select 1']).status === 0) break; spawnSync('sleep', ['1']); }
    const pw = { migrator: randomBytes(10).toString('hex'), runtime: randomBytes(10).toString('hex'), jobs: randomBytes(10).toString('hex') };
    const su = (db, sql, vars = []) => { const a = ['exec', '-i', name, 'psql', '-U', 'postgres', '-d', db, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1']; for (const v of vars) a.push('-v', v); const x = sh(a, sql); if (x.status !== 0) throw new Error(`SQL failed (${db}): ${String(x.stderr).split('\n')[0].slice(0, 160)}`); return x.stdout.trim(); };
    const version = su('postgres', 'show server_version');
    for (const c of CONFIGS) su('postgres', `create database ${c.db}; revoke all on database ${c.db} from public;`);
    for (let i = 0; i < Math.max(0, others - (CONFIGS.length - 1)); i++) su('postgres', `create database scratch_other_${i}; revoke all on database scratch_other_${i} from public;`);
    if (!cfg.newDatabase) su('postgres', `create role ${oldLoginOf(cfg)} login nosuperuser;`); // today's login of an existing database (bridge target of the document)
    if (sweep) for (const role of foreignLoginRoles(cfg)) su('postgres', `create role ${role} login nosuperuser;`); // the other services' logins exist cluster-wide on TEST; here they hold no grant
    for (const t of texts) su(cfg.db, t);
    su(cfg.db, 'create table if not exists public._prisma_migrations (id text);'); // Prisma creates the ledger; the baselines do not
    // C3 provider probe fix: the money row guard (migration 20271225900001) raises P0001 only when the database default kiorly.pay_ledger_guard is 'deny' (what `provider-migrate --apply` sets on an own database; unset = allowed by design).
    // Without it the migrator probe `insert ... default values` is not refused by the guard and hits a NOT NULL column (23502). Set as superuser, exactly as the PROVIDER_MIGRATE runbook prescribes; the guard itself is untouched.
    if (cfg.money.length) su('postgres', `alter database ${cfg.db} set kiorly.pay_ledger_guard = 'deny';`);
    const vars = [`pw_mig=${pw.migrator}`, `pw_run=${pw.runtime}`, `pw_jobs=${pw.jobs}`];
    const acl = () => su(cfg.db, "select md5(string_agg(c.relname||':'||pg_get_userbyid(c.relowner)||':'||coalesce(c.relacl::text,''), ';' order by c.relname)) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','S')");
    su(cfg.db, doc, vars); const acl1 = acl(); su(cfg.db, doc, vars); const acl2 = acl();
    log(`${cfg.key}: server=${version} baseline_tables=${tables.size} doc_applied_twice acl_digest_equal=${acl1 === acl2}`);
    if (mutate) { const other = CONFIGS.find((c) => c !== cfg); su(mutate === 'runtime_connects_foreign' ? 'postgres' : cfg.db, MUTATIONS[mutate](cfg, other)); }
    const dbs = su('postgres', "select datname from pg_database where not datistemplate and datname<>'postgres' order by datname").split('\n').filter(Boolean);
    const ip = sh(['inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', name]).stdout.trim();
    const { report, checks } = evaluate({ cfg, dbs, ip, name, pw, su, minDenials, log, sweep });
    const privSweep = sweepSql(cfg).map((q) => su(cfg.db, q).split('\n')[0]).filter(Boolean);
    if (detail) { for (const c of checks) log(`check|${c.id}|${c.kind}|${c.role}|${c.db}|expected=${c.kind === 'allow' ? 'ok' : c.expect}|measured=${c.code}|${c.pass ? 'pass' : 'FAIL'}`); for (const l of privSweep) log(`sweep|${l}`); }
    return { ...report, idempotent: acl1 === acl2, sweep: privSweep, checks };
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
  if (has('--sweep-plan')) {
    const dirs = { marketplace: val('--marketplace-dir', null), platform: val('--platform-dir', null) };
    for (const [k, d] of Object.entries(dirs)) { if (!d) continue; console.log(JSON.stringify(sweepPlan(CONFIGS.find((c) => c.key === k), readSqlDir(d)))); }
    return 0;
  }
  if (has('--grant-diff')) {
    const cfg = CONFIGS.find((c) => c.key === val('--db', 'platform'));
    const dir = val('--baseline-dir', null); const doc = val('--grant-doc', null);
    if (!cfg || !dir || !doc) { console.error('usage: rolecheck-matrix.mjs --grant-diff --baseline-dir <baseline/<db>/migrations> --grant-doc <roles-apply.sql> [--db platform|marketplace|provider]'); return 2; }
    let res;
    try { res = grantDryRun(cfg, readSqlDir(dir), readFileSync(doc, 'utf8')); } catch (e) { console.error(`cannot read --baseline-dir or --grant-doc: ${e.code ?? e.message}`); return 2; }
    console.log(JSON.stringify({ mode: 'grant-dry-run', label: 'FIXTURE_TESTED static privilege-matrix comparison (set based, statement order not simulated), nothing executed', plan: res.plan, findings: res.findings, ok: res.ok }, null, 2));
    return res.ok ? 0 : 1;
  }
  if (has('--scratch-doc')) {
    const baselineDir = val('--baseline-dir', null); const grantDoc = val('--grant-doc', null); const key = val('--db', null);
    if (!key || !baselineDir || !grantDoc) { console.error('usage: rolecheck-matrix.mjs --scratch-doc --db marketplace|platform --baseline-dir <dir> --grant-doc <sql> [--mutate <name>] [--min-denials N] [--others N] [--image postgres:16] [--detail]'); return 2; }
    const mutate = val('--mutate', null);
    if (mutate && !MUTATIONS[mutate]) { console.error(`unknown mutation; one of ${Object.keys(MUTATIONS).join(', ')}`); return 2; }
    let res;
    try { res = scratchDoc({ key, baselineDir, grantDoc, others, minDenials, mutate, image: val('--image', 'postgres:18'), detail: has('--detail'), sweep: sweepWanted(argv), log: (l) => console.log(l) }); } catch (e) { console.error(`scratch-doc failed: ${String(e.message).slice(0, 200)}`); return 2; }
    const ok = res.pass && res.idempotent;
    if (mutate) { console.log(ok ? `MUTATION ${mutate} SURVIVED (the matrix did not catch it)` : `MUTATION ${mutate} KILLED`); return ok ? 1 : 0; }
    console.log(ok ? 'RESULT PASS (scratch with the real baseline and grant document, MEASURED-SCRATCH; no criterion is marked MET)' : 'RESULT FAIL');
    return ok ? 0 : 1;
  }
  if (!has('--scratch')) { console.error('usage: rolecheck-matrix.mjs --list | --scratch-doc ... | --grant-diff --baseline-dir <dir> --grant-doc <sql> [--db key] | --scratch [--mutate <name>] [--min-denials N] [--others N]'); return 2; }
  const mutate = val('--mutate', null);
  if (mutate && !MUTATIONS[mutate]) { console.error(`unknown mutation; one of ${Object.keys(MUTATIONS).join(', ')}`); return 2; }
  const report = scratch({ mutate, others, minDenials, sweep: sweepWanted(argv), log: (l) => console.log(l) });
  const allPass = report.every((x) => x.pass);
  if (mutate) { console.log(allPass ? `MUTATION ${mutate} SURVIVED (the matrix did not catch it)` : `MUTATION ${mutate} KILLED`); return allPass ? 1 : 0; }
  console.log(allPass ? 'RESULT PASS (scratch, FIXTURE_TESTED; no criterion is marked MET)' : 'RESULT FAIL');
  return allPass ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main(process.argv.slice(2)));
