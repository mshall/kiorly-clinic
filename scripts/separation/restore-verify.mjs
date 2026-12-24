#!/usr/bin/env node
// AH-C2 WS4: verify a plain-SQL (pg_dump, gzip) backup restored into a PRIVATE scratch PostgreSQL container.
// Compares what the dump file CONTAINS (table, FK, COPY row counts, sequence positions) with what the restored database HOLDS, so the
// check needs no access to the source database. Prints counts only (never row contents). Scratch only: it never drops or creates anything.
//   node scripts/separation/restore-verify.mjs --dump platform.sql.gz --container <scratch-container> --db <restored-db> [--user postgres]
// Exit 0 = every check passed, 1 = a check failed, 2 = usage or execution error.
import { createReadStream } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export async function parseDumpLines(lines) {
  const copyRows = new Map();
  let current = null;
  let createTables = 0;
  let foreignKeys = 0;
  let notValid = 0;
  const setvals = new Map();
  for await (const line of lines) {
    if (current !== null) {
      if (line.startsWith('\\.')) current = null;
      else copyRows.set(current, copyRows.get(current) + 1);
      continue;
    }
    const copy = /^COPY (\S+) \(.*\) FROM stdin;/.exec(line);
    if (copy) {
      current = copy[1].replaceAll('"', '');
      copyRows.set(current, 0);
      continue;
    }
    if (line.startsWith('CREATE TABLE')) createTables += 1;
    if (line.includes('FOREIGN KEY')) foreignKeys += 1;
    if (line.includes('NOT VALID')) notValid += 1;
    const sv = /^SELECT pg_catalog\.setval\('([^']+)', (\d+)/.exec(line);
    if (sv) setvals.set(sv[1].replaceAll('"', ''), Number(sv[2]));
  }
  return { copyRows, createTables, foreignKeys, notValid, setvals };
}

function psql(container, user, db, sql) {
  const r = spawnSync('docker', ['exec', container, 'psql', '-U', user, '-d', db, '-Atq', '-F', '\t', '-c', sql], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`psql failed: ${(r.stderr || '').slice(0, 300)}`);
  return r.stdout.split('\n').filter(Boolean).map((l) => l.split('\t'));
}

const COUNTS = `select table_schema||'.'||table_name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text from information_schema.tables where table_type='BASE TABLE' and table_schema not in ('pg_catalog','information_schema') order by 1`;
const SEQS = `select s.seqrelid::regclass::text, d.refobjid::regclass::text, a.attname from pg_sequence s join pg_depend d on d.objid=s.seqrelid and d.deptype in ('a','i') join pg_attribute a on a.attrelid=d.refobjid and a.attnum=d.refobjsubid`;

export function compare(dump, db) {
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok, detail });
  add('tables: CREATE TABLE in dump = tables restored', dump.createTables === db.tables.length, `${dump.createTables} vs ${db.tables.length}`);
  const dumpTotal = [...dump.copyRows.values()].reduce((a, b) => a + b, 0);
  const dbTotal = db.tables.reduce((a, [, c]) => a + Number(c), 0);
  const mism = db.tables.filter(([t, c]) => (dump.copyRows.get(t) ?? 0) !== Number(c)).map(([t, c]) => `${t}: dump ${dump.copyRows.get(t) ?? 0}, restored ${c}`);
  add('rows: per-table COPY rows in dump = restored count', mism.length === 0 && dumpTotal === dbTotal, `${dumpTotal} vs ${dbTotal}${mism.length ? `; differing: ${mism.slice(0, 5).join('; ')}` : ''}`);
  add('foreign keys: in dump = restored', dump.foreignKeys === db.fk, `${dump.foreignKeys} vs ${db.fk}`);
  add('constraints not validated = NOT VALID declared in dump', db.unvalidated === dump.notValid, `${db.unvalidated} vs ${dump.notValid}`);
  add('invalid indexes = 0', db.invalidIndexes === 0, String(db.invalidIndexes));
  add('sequences at or above max(column)', db.seqBehind.length === 0, `${db.seqChecked} checked${db.seqBehind.length ? `; behind: ${db.seqBehind.join('; ')}` : ''}`);
  return checks;
}

export function readDb(container, user, dbName) {
  const tables = psql(container, user, dbName, COUNTS);
  const one = (sql) => Number(psql(container, user, dbName, sql)[0][0]);
  const seqs = psql(container, user, dbName, SEQS);
  const seqBehind = [];
  for (const [seq, table, col] of seqs) {
    const max = Number(psql(container, user, dbName, `select coalesce(max("${col}"),0) from ${table}`)[0][0]);
    const last = Number(psql(container, user, dbName, `select last_value from ${seq}`)[0][0]);
    if (last < max) seqBehind.push(`${seq} ${last} < ${max}`);
  }
  return {
    tables,
    fk: one(`select count(*) from pg_constraint where contype='f'`),
    unvalidated: one(`select count(*) from pg_constraint where not convalidated`),
    invalidIndexes: one(`select count(*) from pg_index where not indisvalid`),
    seqChecked: seqs.length,
    seqBehind,
  };
}

async function main() {
  const a = process.argv.slice(2);
  const get = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
  const dumpPath = get('--dump');
  const container = get('--container');
  const dbName = get('--db');
  if (!dumpPath || !container || !dbName) {
    console.error('usage: restore-verify.mjs --dump <file.sql.gz> --container <scratch container> --db <restored db> [--user postgres]');
    process.exit(2);
  }
  const rl = createInterface({ input: createReadStream(dumpPath).pipe(createGunzip()), crlfDelay: Infinity });
  const dump = await parseDumpLines(rl);
  const db = readDb(container, get('--user', 'postgres'), dbName);
  const checks = compare(dump, db);
  for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}  (${c.detail})`);
  process.exit(checks.every((c) => c.ok) ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(2);
  });
}
