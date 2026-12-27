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
//   node scripts/separation/rolecheck-matrix.mjs --grant-diff --baseline-dir <dir> --grant-doc <sql> [--db platform]   (offline dry run, no database)
//   node scripts/separation/rolecheck-matrix.mjs --scratch [--mutate] [--min-denials 123] [--others 9]
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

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


// ---------------------------------------------------------------- grant dry run against a generated baseline (V22.5 kernel B1)
// Offline and pure: no database, no container, no connection option. Reads the K3/A3 generated baseline migrations
// (CREATE TABLE statements) and one grant document, and reports what the document would grant, per role, on a fresh
// install of that baseline. It never executes SQL. Findings are failures; a clean run is evidence of shape only.
const stripSqlComments = (t) => String(t).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*--.*$/gm, '').replace(/\s--[^\n']*$/gm, '');

/** Table names created by CREATE TABLE statements (quoted or plain, schema prefix `public.` allowed). Sorted, unique. */
export function parseCreateTables(sql) {
  const names = new Set();
  for (const m of stripSqlComments(sql).matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?public"?\.)?"?([A-Za-z_][A-Za-z0-9_]*)"?\s*\(/gi)) names.add(m[1]);
  return [...names].sort();
}


// Privilege matrix: every GRANT / REVOKE / OWNER / membership / default-privilege statement (also inside EXECUTE format strings
// and the FOREACH array) becomes entries `op|object|role -> privileges`. Static set comparison: statement order is not simulated.
const DML = 'DELETE,INSERT,SELECT,UPDATE';
const normPrivs = (x) => { const u = String(x).toUpperCase().replace(/\s+/g, ' ').trim(); if (u === 'ALL' || u === 'ALL PRIVILEGES') return 'ALL'; return [...new Set(u.split(',').map((p) => p.trim()).filter(Boolean))].sort().join(','); };
const roleList = (x) => String(x).split(',').map((r) => r.trim().replace(/^"|"$/g, '')).filter(Boolean).map((r) => (r.toUpperCase() === 'PUBLIC' ? 'PUBLIC' : r));
const objName = (x) => String(x).replace(/^public\./i, '').replace(/"/g, '');

/** Returns { map: Map<key, privs>, publicGrants } from comment-free SQL text. */
export function parseGrantEntries(t, jobsTables = []) {
  const map = new Map(); let publicGrants = 0;
  const add = (key, privs) => { const cur = map.get(key); map.set(key, cur ? normPrivs(`${cur},${privs}`) : privs); };
  let rest = String(t);
  rest = rest.replace(/ALTER\s+DEFAULT\s+PRIVILEGES\s+FOR\s+ROLE\s+(\w+)\s+(?:IN\s+SCHEMA\s+(\w+)\s+)?(GRANT|REVOKE)\s+([A-Za-z, ]+?)\s+ON\s+(TABLES|SEQUENCES|FUNCTIONS)\s+(?:TO|FROM)\s+([^;'\n]+)/gi, (_m, forRole, schema, op, privs, kind, who) => {
    for (const w of roleList(who)) { add(`DEF${op.toUpperCase()}|for=${forRole}|schema=${schema ?? '*'}|${kind.toLowerCase()}|${w}`, normPrivs(privs)); if (op.toUpperCase() === 'GRANT' && w === 'PUBLIC') publicGrants++; }
    return ' ';
  });
  rest = rest.replace(/ALTER\s+(DATABASE|SCHEMA|TABLE|SEQUENCE|TYPE|FUNCTION)\s+[^;'\n]*?\s+OWNER\s+TO\s+(\w+)/gi, (_m, kind, role) => { add(`OWNER|${kind.toLowerCase()}|${role}`, 'OWNER'); return ' '; });
  rest = rest.replace(/\b(GRANT|REVOKE)\s+([A-Za-z, ]+?)\s+ON\s+(ALL\s+(?:TABLES|SEQUENCES|FUNCTIONS)\s+IN\s+SCHEMA\s+\w+|DATABASE\s+\w+|SCHEMA\s+\w+|(?:TABLE|SEQUENCE|FUNCTION)\s+\S+)\s+(TO|FROM)\s+([^;'\n]+)/gi, (_m, op, privs, obj, _d, who) => {
    const o = obj.replace(/\s+/g, ' '); const P = normPrivs(privs); const users = roleList(who); let objs;
    let m;
    if ((m = /^ALL (TABLES|SEQUENCES|FUNCTIONS) IN SCHEMA (\w+)$/i.exec(o))) objs = [`${m[1].toLowerCase()}:*@${m[2]}`];
    else if ((m = /^(DATABASE|SCHEMA) (\w+)$/i.exec(o))) objs = [`${m[1].toLowerCase()}:${m[2]}`];
    else { m = /^(TABLE|SEQUENCE|FUNCTION) (\S+)$/i.exec(o); const n = objName(m[2]); objs = m[1].toUpperCase() === 'FUNCTION' ? ['function:each'] : (n === '%I' ? jobsTables.map((x) => `table:${x}`) : [`${m[1].toLowerCase()}:${n}`]); }
    for (const ob of objs) for (const w of users) { add(`${op.toUpperCase()}|${ob}|${w}`, P); if (op.toUpperCase() === 'GRANT' && w === 'PUBLIC') publicGrants++; }
    return ' ';
  });
  rest.replace(/\bGRANT\s+(kiorly_[a-z_]+)\s+TO\s+([^;'\n]+)/gi, (_m, role, who) => { for (const w of roleList(who)) { add(`MEMBER|${role}|${w}`, 'MEMBER'); if (w === 'PUBLIC') publicGrants++; } return ' '; });
  return { map, publicGrants };
}

/** The matrix a platform-style grant document must produce (roles from rolesOf, tables from the config). */
export function expectedEntries(cfg) {
  const r = rolesOf(cfg); const m = new Map(); const e = (k, p) => m.set(k, p); const db = `database:${cfg.db}`;
  e(`REVOKE|${db}|PUBLIC`, 'ALL'); for (const x of [r.migrator, r.runtime, r.jobs]) { e(`REVOKE|${db}|${x}`, 'ALL'); e(`GRANT|${db}|${x}`, 'CONNECT'); }
  e('REVOKE|schema:public|PUBLIC', 'ALL'); e(`GRANT|schema:public|${r.migrator}`, 'CREATE,USAGE'); e(`GRANT|schema:public|${r.runtime}`, 'USAGE'); e(`GRANT|schema:public|${r.jobs}`, 'USAGE');
  e(`OWNER|database|${r.owner}`, 'OWNER'); e(`OWNER|schema|${r.owner}`, 'OWNER'); for (const k of ['table', 'sequence', 'type', 'function']) e(`OWNER|${k}|${r.migrator}`, 'OWNER');
  e(`MEMBER|${r.migrator}|${cfg.prefix}`, 'MEMBER');
  e(`GRANT|tables:*@public|${r.runtime}`, DML); e(`GRANT|sequences:*@public|${r.runtime}`, 'SELECT,USAGE'); e(`REVOKE|table:_prisma_migrations|${r.runtime}`, 'ALL');
  for (const t of cfg.jobs) e(`GRANT|table:${t}|${r.jobs}`, DML);
  e(`GRANT|sequences:*@public|${r.jobs}`, 'SELECT,USAGE');
  e('REVOKE|functions:*@public|PUBLIC', 'EXECUTE'); for (const x of [r.runtime, r.jobs, r.migrator]) e(`GRANT|function:each|${x}`, 'EXECUTE');
  for (const f of [r.migrator, cfg.prefix]) {
    e(`DEFGRANT|for=${f}|schema=public|tables|${r.runtime}`, DML); e(`DEFGRANT|for=${f}|schema=public|sequences|${r.runtime}`, 'SELECT,USAGE');
    e(`DEFREVOKE|for=${f}|schema=*|functions|PUBLIC`, 'EXECUTE'); for (const x of [r.runtime, r.jobs]) e(`DEFGRANT|for=${f}|schema=public|functions|${x}`, 'EXECUTE');
  }
  return m;
}

/** missing, extra and altered entries of an actual matrix against an expected one. */
export function diffEntries(actual, expected) {
  const missing = [], extra = [], altered = [];
  for (const [k, v] of expected) { if (!actual.has(k)) missing.push({ key: k, expected: v }); else if (actual.get(k) !== v) altered.push({ key: k, expected: v, actual: actual.get(k) }); }
  for (const [k, v] of actual) if (!expected.has(k)) extra.push({ key: k, actual: v });
  return { missing, extra, altered };
}

/** Facts read from a grant document (comments removed). */
export function parseGrantDoc(sql) {
  const t = stripSqlComments(sql);
  const roleNames = [...new Set([...t.matchAll(/\bkiorly_[a-z_]+\b/g)].map((m) => m[0]))].sort();
  const dbNames = [...new Set([...t.matchAll(/(?:ALTER\s+DATABASE|ON\s+DATABASE)\s+([A-Za-z_][A-Za-z0-9_]*)/gi)].map((m) => m[1]))].sort();
  const jobsTables = [...t.matchAll(/FOREACH\s+\w+\s+IN\s+ARRAY\s+ARRAY\[([^\]]*)\]/gi)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])).sort();
  const entries = parseGrantEntries(t, jobsTables);
  const publicGrants = entries.publicGrants;
  const ledgerRevoke = /REVOKE\s+ALL\s+ON\s+TABLE\s+public\._prisma_migrations\s+FROM\s+(\w+)/i.exec(t)?.[1] ?? null;
  const runtimeDmlAll = /GRANT\s+SELECT,\s*INSERT,\s*UPDATE,\s*DELETE\s+ON\s+ALL\s+TABLES\s+IN\s+SCHEMA\s+public\s+TO\s+(\w+)/i.exec(t)?.[1] ?? null;
  const moneyRevoke = /REVOKE\s+[^;]*\bON\s+TABLE\s+public\."?(?:PaymentIntent|LedgerTx)/i.test(t);
  return { roleNames, dbNames, jobsTables, publicGrants, ledgerRevoke, runtimeDmlAll, moneyRevoke, entries: entries.map };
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
  const foreignRoles = doc.roleNames.filter((n) => n !== cfg.prefix && !own.has(n));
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
  const priv = (role, cls) => [...doc.entries].filter(([k]) => k.startsWith('GRANT|') && k.split('|')[2] === role && k.split('|')[1].startsWith(cls)).map(([, v]) => v).join(',');
  const has = (role, cls, p) => priv(role, cls).split(',').some((x) => x === p || x === 'ALL');
  const money = (CONFIGS.find((c) => c.key === 'provider')?.money ?? []).filter((x) => tables.includes(x));
  const tableOf = (role) => [...new Set([...doc.entries].filter(([k]) => k.startsWith('GRANT|table:') && k.split('|')[2] === role).map(([k]) => k.split('|')[1].slice(6)))].sort();
  const wideTables = (role) => doc.entries.has(`GRANT|tables:*@public|${role}`);
  const ledgerRev = doc.entries.get(`REVOKE|table:${ledger}|${r.runtime}`) === 'ALL';
  const owned = [...doc.entries.keys()].some((k) => k === `OWNER|table|${r.migrator}`);
  const plan = {
    db: cfg.db, roles: r, baselineTables: tables.length, tablesWithLedger: baseTables.length,
    runtime: { dmlTables: wideTables(r.runtime) ? baseTables.length - (ledgerRev ? 1 : 0) : tableOf(r.runtime).length, ledger: ledgerRev ? 'revoked' : 'not revoked', truncate: has(r.runtime, 'table', 'TRUNCATE') ? 'granted' : 'none' },
    jobs: { dmlTables: tableOf(r.jobs).filter((x) => tables.includes(x)), allOtherTables: wideTables(r.jobs) ? 'privilege on all tables' : 'no privilege', truncate: has(r.jobs, 'table', 'TRUNCATE') ? 'granted' : 'none' },
    migrator: { owns: owned ? baseTables.length : 0, note: owned ? 'owner of every table, sequence, type and function after the ownership loop' : 'no ownership statement found' },
    moneyNamedTablesPresent: money.length, moneyRevokeInDocument: doc.moneyRevoke,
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
  if (has('--grant-diff')) {
    const cfg = CONFIGS.find((c) => c.key === val('--db', 'platform'));
    const dir = val('--baseline-dir', null); const doc = val('--grant-doc', null);
    if (!cfg || !dir || !doc) { console.error('usage: rolecheck-matrix.mjs --grant-diff --baseline-dir <baseline/<db>/migrations> --grant-doc <roles-apply.sql> [--db platform|marketplace|provider]'); return 2; }
    let res;
    try { res = grantDryRun(cfg, readSqlDir(dir), readFileSync(doc, 'utf8')); } catch (e) { console.error(`cannot read --baseline-dir or --grant-doc: ${e.code ?? e.message}`); return 2; }
    console.log(JSON.stringify({ mode: 'grant-dry-run', label: 'FIXTURE_TESTED static privilege-matrix comparison (set based, statement order not simulated), nothing executed', plan: res.plan, findings: res.findings, ok: res.ok }, null, 2));
    return res.ok ? 0 : 1;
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
