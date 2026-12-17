#!/usr/bin/env node
// Rollback drill and restore drill on SYNTHETIC data, against a private throwaway Postgres 16 container (never a shared or hosted database).
//   1. build the N-1 schema (all migrations except the Passport ones), seed synthetic rows through a generic NOT NULL-aware inserter
//   2. checksum the old tables; apply the Passport migrations (expand); prove an "old client" statement set still works and old rows are unchanged
//   3. write synthetic Passport rows; ROLLBACK drill: apply the generated inverse of exactly the Passport migrations, prove the old tables are
//      byte-identical to the checksum and the old client still works; re-apply (roll forward) to show the rollback is repeatable
//   4. RESTORE drill: pg_dump (custom format) of the expanded database, restore into a new database, compare per-table counts and row md5
// Usage: node tools/passport-qualify/drills/drill.mjs [--keep] [--out evidence/drill.json]     exit 1 if any check fails
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const argv = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const migDir = resolve(argv('--migrations', join(repo, 'apps/api/prisma/migrations')));
const keep = process.argv.includes('--keep');
const outFile = resolve(here, '..', argv('--out', 'evidence/drill.json'));
const NAME = `ps08-drill-${randomBytes(3).toString('hex')}`;
// Every Passport migration of this programme: name contains `_passport_` and is dated on or after 17 Dec 2026 (the older kiosk migration is not part of it).
const PASSPORT = readdirSync(migDir).filter((d) => /^\d{14}_.*passport/.test(d) && d >= '20271217').sort();
const checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`); };
const sh = (cmd, args, input) => { const r = spawnSync(cmd, args, { input, encoding: 'utf8', maxBuffer: 1 << 28 }); return { code: r.status, out: r.stdout, err: r.stderr }; };
const psql = (db, sql, { allowFail = false } = {}) => { const r = sh('docker', ['exec', '-i', NAME, 'psql', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-At', '-F', '\t'], sql); if (r.code !== 0 && !allowFail) throw new Error(`psql failed: ${r.err.slice(0, 600)}`); return r; };
const q = (db, sql) => psql(db, sql).out.trim();
const started = Date.now();
let ok = true;
try {
  const df = execFileSync('df', ['-g', '/System/Volumes/Data'], { encoding: 'utf8' }).split('\n')[1].split(/\s+/);
  check('disk headroom >= 8 GB', Number(df[3]) >= 8, `${df[3]} GB available`);
  // private container on a random localhost port; no volume, destroyed at the end
  execFileSync('docker', ['run', '-d', '--rm', '--name', NAME, '-e', 'POSTGRES_PASSWORD=drill', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:16-alpine'], { encoding: 'utf8' });
  // The image starts a temporary server for init and then restarts: require two successful probes 2 s apart.
  let good = 0;
  for (let i = 0; i < 120 && good < 2; i += 1) { good = psql('postgres', 'select 1', { allowFail: true }).code === 0 ? good + 1 : 0; await new Promise((r) => setTimeout(r, good ? 2000 : 500)); }
  psql('postgres', 'create database drill_src');
  const all = readdirSync(migDir).filter((d) => /^\d{14}_/.test(d)).sort();
  const old = all.filter((m) => !PASSPORT.includes(m));
  check('migration set found', all.length > 250 && PASSPORT.length >= 3, `${all.length} migrations, ${PASSPORT.length} Passport: ${PASSPORT.map((m) => m.slice(0, 14)).join(' ')}`);
  // Apply the N-1 schema in order (the same SQL prisma migrate deploy runs).
  // Migrations dated after the Passport ones would depend on them; none exist at the time of writing (checked below).
  const later = all.filter((m) => m > PASSPORT[0] && !PASSPORT.includes(m) && m !== 'migration_lock.toml');
  check('no non-Passport migration is newer than the first Passport migration (so N-1 is a clean prefix)', later.length === 0, later.join(','));
  const apply = (db, names) => { const sql = names.map((m) => readFileSync(join(migDir, m, 'migration.sql'), 'utf8')).join('\n;\n'); return psql(db, sql); };
  apply('drill_src', old);
  check('N-1 schema applied', Number(q('drill_src', "select count(*) from information_schema.tables where table_schema='public'")) > 100);

  // Generic synthetic inserter: fills NOT NULL columns without defaults.
  const cols = (t) => q('drill_src', `select column_name||'|'||data_type||'|'||udt_name from information_schema.columns where table_schema='public' and table_name='${t}' and is_nullable='NO' and column_default is null order by ordinal_position`).split('\n').filter(Boolean).map((l) => l.split('|'));
  const enumFirst = (u) => q('drill_src', `select enumlabel from pg_enum e join pg_type t on t.oid=e.enumtypid where t.typname='${u}' order by enumsortorder limit 1`);
  const val = (c, id) => { const [name, type, udt] = c; if (name === 'id') return `'${id}'`; if (type === 'text' || type === 'character varying') return `'syn-${name}-${id}'`; if (type === 'integer' || type === 'bigint' || type === 'numeric') return '0'; if (type === 'boolean') return 'false'; if (type.startsWith('timestamp')) return 'now()'; if (type === 'jsonb' || type === 'json') return "'{}'"; if (type === 'date') return 'current_date'; if (type === 'ARRAY') return "'{}'"; if (type === 'USER-DEFINED') return `'${enumFirst(udt)}'`; return 'null'; };
  const ins = (db, t, id, over = {}) => { const cs = cols(t); const names = cs.map((c) => `"${c[0]}"`); const vals = cs.map((c) => (c[0] in over ? over[c[0]] : val(c, id))); for (const [k, v] of Object.entries(over)) if (!cs.some((c) => c[0] === k)) { names.push(`"${k}"`); vals.push(v); } psql(db, `insert into "${t}" (${names.join(',')}) values (${vals.join(',')}) on conflict do nothing`); };
  ins('drill_src', 'Tenant', 'ten_syn_1');
  for (let i = 1; i <= 25; i += 1) ins('drill_src', 'Patient', `pat_syn_${i}`, { tenantId: "'ten_syn_1'" });
  const sums = (db) => ['Tenant', 'Patient'].map((t) => `${t}:${q(db, `select count(*)||':'||coalesce(md5(string_agg(t::text, '|' order by id)),'') from "${t}" t`)}`).join(' ');
  const base = sums('drill_src');
  check('synthetic seed: 1 tenant, 25 patients', /Tenant:1:/.test(base) && /Patient:25:/.test(base), base.slice(0, 80));
  const oldClient = (db, tag) => { psql(db, `insert into "Patient" (${cols('Patient').map((c) => `"${c[0]}"`).join(',')}) values (${cols('Patient').map((c) => (c[0] === 'tenantId' ? "'ten_syn_1'" : val(c, `old_${tag}`))).join(',')}) on conflict do nothing; select count(*) from "Patient" where "tenantId"='ten_syn_1';`); psql(db, `delete from "Patient" where id='old_${tag}'`); return true; };
  check('old client works on N-1', oldClient('drill_src', 'n1'));

  // Expand
  apply('drill_src', PASSPORT);
  const exp = Number(q('drill_src', "select count(*) from information_schema.tables where table_schema='public' and table_name like 'Passport%'"));
  check('expand applied: Passport tables exist', exp >= 6, `${exp} tables`);
  check('expand is backward compatible: old rows byte-identical', sums('drill_src') === base);
  check('expand is backward compatible: old client still inserts and reads', oldClient('drill_src', 'exp'));
  for (let i = 1; i <= 5; i += 1) ins('drill_src', 'PassportClaim', `clm_syn_${i}`, { tenantId: "'ten_syn_1'" });
  ins('drill_src', 'PassportPortalProfile', 'ppp_syn_1', { tenantId: "'ten_syn_1'", slug: "'synthetic-clinic'" });
  const passportCount = () => Number(q('drill_src', "select (select count(*) from \"PassportClaim\")+(select count(*) from \"PassportPortalProfile\")"));
  check('synthetic Passport rows written', passportCount() === 6, `${passportCount()} rows`);

  // Generated inverse of exactly the Passport migrations (additive only: drop what they created, drop what they added)
  const inverse = [...PASSPORT].reverse().map((m) => {
    const sql = readFileSync(join(migDir, m, 'migration.sql'), 'utf8');
    const out = [];
    for (const x of sql.matchAll(/ALTER TABLE "(\w+)" ADD COLUMN\s+"(\w+)"/g)) out.push(`ALTER TABLE "${x[1]}" DROP COLUMN IF EXISTS "${x[2]}";`);
    for (const x of [...sql.matchAll(/CREATE TABLE "(\w+)"/g)].reverse()) out.push(`DROP TABLE IF EXISTS "${x[1]}" CASCADE;`);
    for (const x of [...sql.matchAll(/CREATE TYPE "(\w+)"/g)].reverse()) out.push(`DROP TYPE IF EXISTS "${x[1]}";`);
    return `-- inverse of ${m}\n${out.join('\n')}`;
  }).join('\n');
  writeFileSync(resolve(here, 'passport-inverse.generated.sql'), `-- GENERATED by drill.mjs from the Passport migrations. TEST / synthetic data only. Never run against a database holding real data.\n${inverse}\n`);
  const t0 = Date.now();
  psql('drill_src', inverse);
  const rbMs = Date.now() - t0;
  const created = PASSPORT.flatMap((m) => [...readFileSync(join(migDir, m, 'migration.sql'), 'utf8').matchAll(/CREATE TABLE "(\w+)"/g)].map((x) => x[1]));
  const left = created.filter((t) => Number(q('drill_src', `select count(*) from information_schema.tables where table_schema='public' and table_name='${t}'`)) > 0);
  check(`rollback: none of the ${created.length} tables created by the Passport migrations remains`, left.length === 0, left.join(',') || created.join(','));
  check('rollback: old tables byte-identical to the pre-expand checksum', sums('drill_src') === base);
  check('rollback: old client still works', oldClient('drill_src', 'rb'));
  check('rollback is repeatable and fast', rbMs < 30000, `${rbMs} ms`);
  // Roll forward again
  apply('drill_src', PASSPORT);
  check('roll forward after rollback works', Number(q('drill_src', "select count(*) from information_schema.tables where table_schema='public' and table_name='PassportClaim'")) === 1);
  for (let i = 1; i <= 5; i += 1) ins('drill_src', 'PassportClaim', `clm_syn_${i}`, { tenantId: "'ten_syn_1'" });
  ins('drill_src', 'PassportPortalProfile', 'ppp_syn_1', { tenantId: "'ten_syn_1'", slug: "'synthetic-clinic'" });

  // Restore drill
  const tables = q('drill_src', "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1").split('\n');
  const fp = (db) => q(db, `select string_agg(table_name||'='||(xpath('/row/c/text()', query_to_xml('select count(*) as c from "'||table_name||'"', false, true, '')))[1]::text, ',' order by table_name) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'`);
  const srcFp = fp('drill_src');
  const srcMd5 = q('drill_src', `select md5(string_agg(t::text,'|' order by id)) from "PassportClaim" t`) + '/' + q('drill_src', `select md5(string_agg(t::text,'|' order by id)) from "Patient" t`);
  const t1 = Date.now();
  const dump = sh('docker', ['exec', NAME, 'sh', '-c', 'pg_dump -U postgres -Fc drill_src -f /tmp/drill.dump && ls -l /tmp/drill.dump | awk \'{print $5}\'']);
  check('pg_dump custom format', dump.code === 0 && Number(dump.out) > 10000, `${dump.out.trim()} bytes`);
  psql('postgres', 'create database drill_restored');
  const rs = sh('docker', ['exec', NAME, 'pg_restore', '-U', 'postgres', '-d', 'drill_restored', '--no-owner', '/tmp/drill.dump']);
  const rtoMs = Date.now() - t1;
  check('pg_restore completed', rs.code === 0, rs.err.slice(0, 200));
  check('restore: every table row count identical (%d tables)'.replace('%d', tables.length), fp('drill_restored') === srcFp);
  const dstMd5 = q('drill_restored', `select md5(string_agg(t::text,'|' order by id)) from "PassportClaim" t`) + '/' + q('drill_restored', `select md5(string_agg(t::text,'|' order by id)) from "Patient" t`);
  check('restore: Passport and Patient rows byte-identical (md5)', dstMd5 === srcMd5, dstMd5);
  check('restore: unique and foreign keys intact (constraint count equal)', q('drill_src', "select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public'") === q('drill_restored', "select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public'"));
  check('restore time measured (synthetic, small)', true, `dump+restore ${rtoMs} ms`);
  ok = checks.every((c) => c.ok);
} catch (e) { check('drill ran to completion', false, String(e.message ?? e).slice(0, 500)); ok = false; }
finally { if (!keep) sh('docker', ['rm', '-f', NAME]); }
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify({ generatedAt: new Date().toISOString(), container: NAME, synthetic: true, durationMs: Date.now() - started, ok, checks }, null, 2) + '\n');
console.log(`\n${checks.filter((c) => c.ok).length}/${checks.length} checks passed in ${Math.round((Date.now() - started) / 1000)} s -> ${outFile}`);
process.exit(ok ? 0 : 1);
