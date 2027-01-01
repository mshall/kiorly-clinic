#!/usr/bin/env node
// AH-C2 task 6 (coordinator 20261227T1425Z, criterion 5 support): catalog-vs-ownership diff tool.
//
// Read-only tool. It compares a table catalog of ONE database (from SQL CREATE TABLE files, a Prisma schema table list, a plain
// table-name list, or a live loopback scratch database) against the ownership manifests:
//   - Marketplace apps/api/boundaries/table-database-map.json (models[m].db plus unmanagedTables), primary DB owner map;
//   - backend-components src/model-databases.json (model -> PLATFORM | MARKETPLACE | PROVIDER | ALL, spelled correctly below).
// When both manifests are given, table-database-map is the primary owner source and model-databases is reported in
// `manifestCrossCheck` (manifest-level key/owner differences and alternate-source catalog counts are never hidden).
//
// Independence rule: this file imports ONLY node: builtins and ./scratch-db-guard.mjs (local URL check + read-only transaction psql runner).
// It never imports or executes the schema-derive script, the C4 verifier or any other scanner, and runs no child process itself.
// Catalog SQL parsing, comment stripping and ownership matching below are written independently here.
//
// Rules:
//  - exact names only: identifiers must match ^[A-Za-z_][A-Za-z0-9_]*$; wildcards (*, ?, %) are impossible everywhere, including exceptions;
//  - 0 unmapped required: any catalog table absent from the primary owner map makes the run FAIL (exit 1);
//  - every non-owned table present is reported in `nonOwned` with its `owner`, `expiry` (from its matched exception, else null) and `rowCount`
//    (integer measured on a live scratch DB, null offline; offline null is NEVER reported as 0);
//  - pass (exit 0) requires unmappedCount === 0 AND nonOwnedUnexcusedCount === 0. A non-owned table is unexcused when it has no valid exception
//    for this database, OR when its measured rowCount > 0 and the exception did not explicitly set allowPopulated: true;
//  - exceptions file: strict JSON { "version": 1, "exceptions": [...] }, at most 50 entries, exact fields
//    table, database, owner, reason, expiresWhen (+ optional boolean allowPopulated). Exception owner must equal manifest owner; duplicate
//    (database, table) refused; entries for other databases are validated and reported unused for this run;
//  - _prisma_migrations is the exact Prisma migration ledger infrastructure table (not a domain model): excluded from domain tables and
//    listed verbatim in `excludedInfraTables`;
//  - this tool never proposes drops and never marks criterion 5 MET (`criterionClaim: 'NONE'`, `dropsProposed: false`).
//
// Exit codes: 0 PASS (report written to --out when given), 1 FAIL (report written to --out when given; findings in report), 2 bad usage / refused URL /
// invalid input (nothing written to --out). The scratch DB URL is read only from the environment variable NAMED by --url-env and is never written.
//
// Usage:
//   node scripts/separation/catalog-ownership-diff.mjs --db MARKETPLACE --table-map <table-database-map.json> --sql-dir <baseline dir> [--sql <extra.sql>] [--exceptions <ex.json>] [--out <report.json>]
//   node scripts/separation/catalog-ownership-diff.mjs --db PLATFORM --model-databases <model-databases.json> --schema <schema.prisma>
//   node scripts/separation/catalog-ownership-diff.mjs --db MARKETPLACE --table-map <map.json> --url-env SCRATCH_DB_URL
// Offline self-tests: node --test scripts/separation/catalog-ownership-diff.test.mjs
import { readFileSync, writeFileSync, chmodSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative, dirname, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { runReadOnlyPsql, assertLocalUrl } from './scratch-db-guard.mjs';

export const TOOL_VERSION = '1.0.0';
export const EXIT = Object.freeze({ OK: 0, FAIL: 1, USAGE: 2 });
export const OWNERS = Object.freeze(['PLATFORM', 'MARKETPLACE', 'PROVIDER', 'ALL']);
export const DBS = Object.freeze(['PLATFORM', 'MARKETPLACE', 'PROVIDER']);
export const INFRA_TABLES = Object.freeze(['_prisma_migrations']);
export const MAX_EXCEPTIONS = 50;
const SAFE_IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const INFRA_SET = new Set(INFRA_TABLES);
const NON_CLAIMS = Object.freeze([
  'This report never marks AH-C2 criterion 5 MET.',
  'This tool proposes no DROP or schema-change statements.',
  'Row counts are measured only on a loopback scratch database named by environment variable; offline catalogs carry rowCount null (unknown, never reported as 0).',
  'Ownership is taken from the primary manifest; cross-manifest differences are reported verbatim in manifestCrossCheck.',
]);

const redact = (s) => String(s ?? '').replace(/postgres(?:ql)?:\/\/[^\s'"]*/gi, '<url>');

export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
}
export function sha256hex(s) { return createHash('sha256').update(s).digest('hex'); }

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const bad = (msg) => { throw new Error(msg); };

function checkIdent(name, label) {
  if (typeof name !== 'string' || !SAFE_IDENT.test(name)) bad(`${label} must be an exact identifier with no wildcard or spaces: ${JSON.stringify(name).slice(0, 60)}`);
  return name;
}
function checkOwner(v, label) {
  if (!OWNERS.includes(v)) bad(`${label} must be one of ${OWNERS.join(', ')}`);
  return v;
}

/** Canonical sorted-key JSON text of report without its `digest` field, hashed; used by isValidReport and callers. */
export function reportDigest(m) {
  const { digest, ...body } = m;
  return sha256hex(canonical(body));
}
export function isValidReport(m) {
  if (!isObj(m) || m.tool !== 'catalog-ownership-diff' || m.version !== TOOL_VERSION) return false;
  if (typeof m.digest !== 'string' || !/^[0-9a-f]{64}$/.test(m.digest)) return false;
  if (m.criterionClaim !== 'NONE' || m.dropsProposed !== false) return false;
  if (!isObj(m.summary) || typeof m.summary.pass !== 'boolean') return false;
  return m.digest === reportDigest(m);
}

/** Removes SQL line (`--`) and block (`/* ... *\/`) comments while preserving quoted strings and dollar-quoted bodies intact. */
export function stripSqlComments(sql) {
  const s = String(sql ?? '');
  let out = '';
  let i = 0;
  while (i < s.length) {
    const c = s[i], next = s[i + 1];
    if (c === '-' && next === '-') {
      while (i < s.length && s[i] !== '\n') i++;
      if (i < s.length) { out += '\n'; i++; }
      continue;
    }
    if (c === '/' && next === '*') {
      i += 2;
      let closed = false;
      while (i < s.length) {
        if (s[i] === '*' && s[i + 1] === '/') { i += 2; closed = true; break; }
        if (s[i] === '\n') out += '\n'; else out += ' ';
        i++;
      }
      if (!closed) bad('unterminated SQL block comment');
      out += ' ';
      continue;
    }
    if (c === "'") {
      const start = i++;
      while (i < s.length) {
        if (s[i] === "'" && s[i + 1] === "'") { i += 2; continue; }
        if (s[i] === "'") { i++; break; }
        i++;
      }
      if (s[i - 1] !== "'") bad('unterminated SQL single-quoted string');
      out += s.slice(start, i);
      continue;
    }
    if (c === '"') {
      const start = i++;
      while (i < s.length) {
        if (s[i] === '"' && s[i + 1] === '"') { i += 2; continue; }
        if (s[i] === '"') { i++; break; }
        i++;
      }
      out += s.slice(start, i);
      continue;
    }
    if (c === '$') {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(s.slice(i, i + 80));
      if (m) {
        const tag = m[0];
        const end = s.indexOf(tag, i + tag.length);
        if (end < 0) bad('unterminated SQL dollar-quoted body');
        out += s.slice(i, end + tag.length);
        i = end + tag.length;
        continue;
      }
    }
    out += c;
    i++;
  }
  return out;
}

/** Replaces single-quoted and dollar-quoted string bodies with empty literals so table-looking text inside them is never parsed as DDL. */
function maskSqlStringBodies(sql) {
  let out = '', i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (c === "'") {
      i++;
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") { i += 2; continue; }
        if (sql[i] === "'") { i++; break; }
        i++;
      }
      out += "''";
      continue;
    }
    if (c === '$') {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i, i + 80));
      if (m) {
        const tag = m[0];
        const end = sql.indexOf(tag, i + tag.length);
        if (end < 0) bad('unterminated dollar string');
        out += tag + tag;
        i = end + tag.length;
        continue;
      }
    }
    out += c;
    i++;
  }
  return out;
}

const IDENT_PART = '(?:"[^"]+"|[A-Za-z_][A-Za-z0-9_]*)';
const QUALIFIED_NAME = new RegExp(`^\\s+(${IDENT_PART}(?:\\s*\\.\\s*${IDENT_PART})?)`);

function tableNameFromLastSegment(qualified) {
  // Split on dots outside double quotes (max two parts: optional schema, table).
  const parts = [];
  let cur = '', inQ = false;
  for (let i = 0; i < qualified.length; i++) {
    const ch = qualified[i];
    if (ch === '"') {
      if (inQ && qualified[i + 1] === '"') { cur += '""'; i++; continue; }
      inQ = !inQ; cur += ch; continue;
    }
    if (ch === '.' && !inQ) { parts.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  parts.push(cur.trim());
  if (parts.length < 1 || parts.length > 2 || parts.some((p) => !p)) bad(`unsupported table identifier form: ${qualified.slice(0, 40)}`);
  const last = parts[parts.length - 1];
  const name = last.startsWith('"') ? last.slice(1, -1).replace(/""/g, '"') : last.toLowerCase();
  return checkIdent(name, 'table name');
}

/** Own SQL parser over CREATE TABLE statements. Rejects DROP TABLE and non-parenthesised CREATE TABLE forms fail-closed. */
export function parseSqlCatalog(sqlText) {
  const code = maskSqlStringBodies(stripSqlComments(sqlText));
  if (/\bDROP\s+TABLE\b/i.test(code)) bad('DROP TABLE is not supported in SQL catalog input');
  const re = /\bCREATE\s+TABLE\b/gi;
  const names = new Set();
  let m;
  while ((m = re.exec(code)) !== null) {
    const after = code.slice(m.index + m[0].length);
    const q = QUALIFIED_NAME.exec(after);
    if (!q) bad('unsupported CREATE TABLE syntax (expected table name followed by "(")');
    const rest = after.slice(q[0].length).trimStart();
    if (!rest.startsWith('(')) bad('unsupported CREATE TABLE form (only CREATE TABLE name ( ... ) is accepted)');
    const table = tableNameFromLastSegment(q[1]);
    if (names.has(table)) bad(`duplicate CREATE TABLE for table ${table}`);
    names.add(table);
  }
  return [...names].sort();
}

export function parseSchemaModels(schemaText) {
  const s = String(schemaText ?? '').replace(/\/\/[^\n]*/g, '');
  const out = [];
  const re = /^model\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{([\s\S]*?)^\}/gm;
  let m;
  while ((m = re.exec(s)) !== null) {
    const mm = /@@map\("([^"]+)"\)/.exec(m[2]);
    const table = mm ? mm[1] : m[1];
    checkIdent(table, `physical table for model ${m[1]}`);
    out.push({ model: m[1], table });
  }
  const seen = new Set();
  for (const r of out) { if (seen.has(r.table)) bad(`duplicate physical table ${r.table}`); seen.add(r.table); }
  return out;
}

export function parseSchemaCatalog(schemaText) {
  return parseSchemaModels(schemaText).map((r) => r.table).sort();
}

export function parseTableListText(text) {
  const names = [];
  const seen = new Set();
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    checkIdent(line, 'table list line');
    if (seen.has(line)) bad(`duplicate table in table list: ${line}`);
    seen.add(line);
    names.push(line);
  }
  if (!names.length) bad('table list is empty');
  return names.sort();
}

function readJsonFile(path, label) {
  let txt;
  try { txt = readFileSync(path, 'utf8'); } catch { bad(`${label} file unreadable`); }
  try { return { value: JSON.parse(txt), text: txt }; } catch { bad(`${label} file is not valid JSON`); }
}

const setOwner = (map, table, owner) => {
  checkIdent(table, 'manifest table name');
  checkOwner(owner, 'manifest owner');
  if (map.has(table) && map.get(table) !== owner) bad(`conflicting owner entries for table ${table}`);
  map.set(table, owner);
};

/** Loads primary owner map (table name -> zone, with ALL for replicated kernel) and optional model-databases cross-check data. */
export function loadOwners({ tableMapPath, modelDatabasesPath, schemaText } = {}) {
  if (!tableMapPath && !modelDatabasesPath) bad('need --table-map or --model-databases ownership manifest');
  const modelToTable = new Map();
  if (schemaText) for (const r of parseSchemaModels(schemaText)) modelToTable.set(r.model, r.table);
  const tbl = (modelName) => modelToTable.get(modelName) ?? modelName;

  let tmRaw = null, tmText = null, tmModels = null, tmUnmanaged = [];
  if (tableMapPath) {
    const r = readJsonFile(tableMapPath, 'table-database-map');
    tmText = r.text; tmRaw = r.value;
    if (!isObj(tmRaw.models)) bad('table-database-map lacks models object');
    tmModels = tmRaw.models;
    if (tmRaw.unmanagedTables !== undefined) {
      const u = tmRaw.unmanagedTables;
      if (!isObj(u) || !Array.isArray(u.tables)) bad('unmanagedTables must have db and tables array');
      checkOwner(u.db, 'unmanagedTables.db');
      tmUnmanaged = u.tables;
    }
  }

  let mdMap = null, mdText = null;
  if (modelDatabasesPath) {
    const r = readJsonFile(modelDatabasesPath, 'model-databases');
    mdText = r.text;
    if (!isObj(r.value)) bad('model-databases must be an object');
    mdMap = r.value;
  }

  const owners = new Map();
  let alternateOwners = null;
  if (tableMapPath) {
    for (const [model, info] of Object.entries(tmModels)) {
      if (!isObj(info)) bad(`invalid model entry ${model}`);
      setOwner(owners, tbl(model), info.db);
    }
    for (const t of tmUnmanaged) setOwner(owners, t, tmRaw.unmanagedTables.db);
  } else {
    for (const [model, owner] of Object.entries(mdMap)) {
      if (model.startsWith('_')) continue;
      setOwner(owners, tbl(model), owner);
    }
  }

  let crossManifestBase = null;
  if (tableMapPath && modelDatabasesPath) {
    alternateOwners = new Map();
    for (const [model, owner] of Object.entries(mdMap)) {
      if (model.startsWith('_')) continue;
      setOwner(alternateOwners, tbl(model), owner);
    }
    const tmKeys = Object.keys(tmModels);
    const mdKeys = Object.keys(mdMap).filter((k) => !k.startsWith('_'));
    const tmSet = new Set(tmKeys), mdSet = new Set(mdKeys);
    const disagreements = [];
    for (const k of tmKeys) if (mdSet.has(k) && tmModels[k].db !== mdMap[k]) disagreements.push({ model: k, tableMapDb: tmModels[k].db, modelDatabasesOwner: mdMap[k] });
    disagreements.sort((a, b) => a.model.localeCompare(b.model));
    crossManifestBase = {
      modelsOnlyInTableMap: tmKeys.filter((k) => !mdSet.has(k)).sort(),
      modelsOnlyInModelDatabases: mdKeys.filter((k) => !tmSet.has(k)).sort(),
      ownerDisagreements: disagreements,
    };
  }

  return {
    owners,
    alternateOwners,
    crossManifestBase,
    ownerSource: tableMapPath ? 'table-database-map' : 'model-databases',
    tableMapSha256: tmText ? sha256hex(tmText) : null,
    modelDatabasesSha256: mdText ? sha256hex(mdText) : null,
    inputPaths: [tableMapPath, modelDatabasesPath].filter(Boolean).map((p) => resolve(p)),
  };
}

/** Strict validation of the exceptions file; entries for other databases are returned too and filtered by caller. */
export function validateExceptions(jsonText, owners, targetDb) {
  checkOwner(targetDb, 'target database');
  let parsed;
  try { parsed = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText; } catch { bad('exceptions file is not valid JSON'); }
  if (!isObj(parsed) || parsed.version !== 1 || !Array.isArray(parsed.exceptions)) bad('exceptions file must be { "version": 1, "exceptions": [...] }');
  for (const k of Object.keys(parsed)) if (!['version', 'exceptions'].includes(k)) bad(`unknown field in exceptions file: ${k}`);
  if (parsed.exceptions.length > MAX_EXCEPTIONS) bad(`at most ${MAX_EXCEPTIONS} exceptions allowed`);
  const allowedKeys = new Set(['table', 'database', 'owner', 'reason', 'expiresWhen', 'allowPopulated']);
  const seen = new Set();
  const out = [];
  for (const e of parsed.exceptions) {
    if (!isObj(e)) bad('exception entry must be an object');
    for (const k of Object.keys(e)) if (!allowedKeys.has(k)) bad(`unknown field on exception entry: ${k}`);
    if (typeof e.table !== 'string' || !SAFE_IDENT.test(e.table)) bad('wildcard or invalid table name in exception');
    checkOwner(e.database, 'exception database');
    if (!DBS.includes(e.database)) bad('exception database must be PLATFORM, MARKETPLACE or PROVIDER');
    checkOwner(e.owner, 'exception owner');
    if (typeof e.reason !== 'string' || !e.reason.trim()) bad('exception reason must be non-empty');
    if (typeof e.expiresWhen !== 'string' || !e.expiresWhen.trim()) bad('exception expiresWhen must be non-empty');
    if (e.allowPopulated !== undefined && typeof e.allowPopulated !== 'boolean') bad('allowPopulated must be a boolean');
    if (!owners.has(e.table)) bad(`exception table ${e.table} is absent from the ownership manifest`);
    if (owners.get(e.table) !== e.owner) bad('exception owner does not match manifest owner');
    const key = `${e.database}|${e.table}`;
    if (seen.has(key)) bad(`duplicate exception for ${e.table} on ${e.database}`);
    seen.add(key);
    out.push({ table: e.table, database: e.database, owner: e.owner, reason: e.reason, expiresWhen: e.expiresWhen, allowPopulated: e.allowPopulated === true });
  }
  return out;
}

function collectMigrationSqlFiles(dirPath) {
  let st;
  try { st = statSync(dirPath); } catch { bad(`--sql-dir not found`); }
  if (!st.isDirectory()) bad('--sql-dir is not a directory');
  const out = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.isFile() && entry.name === 'migration.sql') out.push(p);
    }
  };
  walk(dirPath);
  return out.sort((a, b) => relative(dirPath, a).localeCompare(relative(dirPath, b)));
}

function fetchLiveTables(url, runPsql) {
  const out = runPsql(url, ["SELECT 'tbl:' || table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name;"]);
  // psql without -q also prints command tags BEGIN / COMMIT on stdout; only lines with our exact row prefix are table rows.
  const names = String(out ?? '').split('\n').map((l) => l.trim()).filter((l) => l.startsWith('tbl:')).map((l) => l.slice(4));
  const uniq = new Set();
  for (const n of names) { checkIdent(n, 'scratch catalog table name'); uniq.add(n); }
  return [...uniq].sort();
}

function measureRowCounts(url, tableNames, runPsql) {
  const res = new Map();
  if (!tableNames.length) return res;
  const statements = tableNames.map((t) => {
    checkIdent(t, 'row count table');
    return `SELECT '${t}' AS t, count(*)::text AS n FROM public."${t}";`;
  });
  const out = runPsql(url, statements);
  for (const rawLine of String(out ?? '').split('\n')) {
    const line = rawLine.trim();
    if (!line || line === 'BEGIN' || line === 'COMMIT') continue; // ignore psql command tags on stdout
    const idx = line.lastIndexOf('|');
    if (idx <= 0) bad('unexpected row-count output line');
    const name = line.slice(0, idx), n = Number(line.slice(idx + 1));
    if (!Number.isSafeInteger(n) || n < 0) bad('non-integer row count returned');
    res.set(name, n);
  }
  for (const t of tableNames) if (!res.has(t)) bad(`row count missing for table ${t}`);
  return res;
}

export function runDiff(options = {}, deps = {}) {
  const runPsql = deps.runPsql ?? runReadOnlyPsql;
  try {
    const db = options.db;
    if (!DBS.includes(db)) bad('--db must be PLATFORM, MARKETPLACE or PROVIDER');

    const sqlFilesIn = Array.isArray(options.sqlFiles) ? options.sqlFiles.filter(Boolean) : [];
    const sqlDirsIn = Array.isArray(options.sqlDirs) ? options.sqlDirs.filter(Boolean) : [];
    const expandedSql = [...sqlFilesIn.map((p) => resolve(p)), ...sqlDirsIn.flatMap((d) => collectMigrationSqlFiles(resolve(d)))];
    const sqlFiles = [...new Set(expandedSql)].sort();
    const hasSql = sqlFiles.length > 0 || sqlDirsIn.length > 0;
    if (sqlDirsIn.length > 0 && sqlFiles.length === 0) bad('--sql-dir contains no migration.sql files');
    if (hasSql && sqlFiles.length === 0) bad('no SQL files given');

    const kinds = (hasSql ? 1 : 0) + (options.schemaPath ? 1 : 0) + (options.tablesPath ? 1 : 0) + (options.urlEnv ? 1 : 0);
    if (kinds !== 1) bad('exactly one catalog source required (--sql/--sql-dir, --schema, --tables or --url-env)');

    const ownerData = loadOwners({ tableMapPath: options.tableMapPath, modelDatabasesPath: options.modelDatabasesPath, schemaText: options.schemaPath ? safeReadText(options.schemaPath, 'schema file') : undefined });
    const inputPaths = new Set([...ownerData.inputPaths]);
    for (const f of sqlFiles) inputPaths.add(resolve(f));
    if (options.schemaPath) inputPaths.add(resolve(options.schemaPath));
    if (options.tablesPath) inputPaths.add(resolve(options.tablesPath));

    let exRawText = null, exceptions = [];
    if (options.exceptionsPath) {
      const ep = resolve(options.exceptionsPath);
      inputPaths.add(ep);
      exRawText = safeReadText(ep, 'exceptions file');
    }
    exceptions = exRawText !== null ? validateExceptions(exRawText, ownerData.owners, db) : [];

    const outAbs = options.outPath ? resolve(options.outPath) : null;
    if (outAbs && inputPaths.has(outAbs)) bad('--out must not overwrite an input file');

    let rawTables = [], catalogSource = null, isLive = false, liveUrl = null;
    if (hasSql) {
      const collected = [];
      const perFile = [];
      for (const f of sqlFiles) {
        const text = safeReadText(f, 'SQL file');
        const names = parseSqlCatalog(text);
        perFile.push({ name: basename(f), sha256: sha256hex(text), tables: names.length });
        for (const n of names) {
          if (collected.includes(n)) bad(`table ${n} is created in more than one input SQL file`);
          collected.push(n);
        }
      }
      rawTables = collected.sort();
      catalogSource = { kind: 'sql', files: perFile.map((f) => ({ name: f.name, sha256: f.sha256 })) };
    } else if (options.schemaPath) {
      const text = safeReadText(options.schemaPath, 'schema file');
      rawTables = parseSchemaCatalog(text);
      catalogSource = { kind: 'prisma-schema', file: basename(options.schemaPath), sha256: sha256hex(text) };
    } else if (options.tablesPath) {
      const text = safeReadText(options.tablesPath, 'tables file');
      rawTables = parseTableListText(text);
      catalogSource = { kind: 'table-list', file: basename(options.tablesPath), sha256: sha256hex(text) };
    } else {
      if (!ENV_NAME.test(options.urlEnv)) bad('--url-env must be a valid environment variable NAME, never a URL');
      liveUrl = (options.env ?? process.env)[options.urlEnv];
      if (!liveUrl) bad(`missing environment variable ${options.urlEnv}`);
      assertLocalUrl(liveUrl); // loopback-only precondition checked here too so injected runners never bypass it
      rawTables = fetchLiveTables(liveUrl, runPsql);
      isLive = true;
      catalogSource = { kind: 'scratch-db', urlEnvName: options.urlEnv };
    }

    const excludedInfraTables = [...new Set(rawTables.filter((t) => INFRA_SET.has(t)))].sort();
    const tables = [...new Set(rawTables.filter((t) => !INFRA_SET.has(t)))].sort();
    if (!tables.length) bad('catalog is empty: refusing a vacuous check');

    const ownedDirect = [], replicatedAll = [], nonOwnedNames = [], unmappedTables = [];
    const nonOwnedOwner = new Map();
    for (const t of tables) {
      if (!ownerData.owners.has(t)) { unmappedTables.push(t); continue; }
      const o = ownerData.owners.get(t);
      if (o === 'ALL') replicatedAll.push(t);
      else if (o === db) ownedDirect.push(t);
      else { nonOwnedNames.push(t); nonOwnedOwner.set(t, o); }
    }
    unmappedTables.sort();
    ownedDirect.sort(); replicatedAll.sort(); nonOwnedNames.sort();

    const rowCounts = isLive ? measureRowCounts(liveUrl, nonOwnedNames, runPsql) : new Map();
    const applicableExc = new Map();
    for (const e of exceptions) if (e.database === db) applicableExc.set(e.table, e);

    const nonOwned = nonOwnedNames.map((t) => {
      const exc = applicableExc.get(t) ?? null;
      const rowCount = isLive ? rowCounts.get(t) : null;
      const unexcused = !exc || (isLive && rowCount > 0 && !exc.allowPopulated);
      return {
        table: t,
        owner: nonOwnedOwner.get(t),
        rowCount,
        excused: !unexcused,
        expiry: exc ? exc.expiresWhen : null,
        reason: exc ? exc.reason : null,
        allowPopulated: exc ? exc.allowPopulated : false,
      };
    });

    const nonOwnedUnexcused = nonOwned.filter((e) => !e.excused).length;
    const pass = unmappedTables.length === 0 && nonOwnedUnexcused === 0;

    let manifestCrossCheck = null;
    if (ownerData.crossManifestBase) {
      let altNonOwned = 0, altUnmapped = 0;
      for (const t of tables) {
        if (!ownerData.alternateOwners.has(t)) { altUnmapped++; continue; }
        const ao = ownerData.alternateOwners.get(t);
        if (ao !== 'ALL' && ao !== db) altNonOwned++;
      }
      manifestCrossCheck = { ...ownerData.crossManifestBase, alternateCatalog: { unmappedCount: altUnmapped, nonOwnedPresentCount: altNonOwned } };
    }

    const summary = {
      pass,
      tablesPresent: tables.length,
      ownedDirectCount: ownedDirect.length,
      replicatedAllCount: replicatedAll.length,
      nonOwnedPresentCount: nonOwned.length,
      nonOwnedUnexcusedCount: nonOwnedUnexcused,
      nonOwnedExcusedCount: nonOwned.length - nonOwnedUnexcused,
      unmappedCount: unmappedTables.length,
      populationMeasured: isLive,
      nonOwnedWithRowsCount: isLive ? nonOwned.filter((e) => e.rowCount > 0).length : null,
      unusedExceptionCount: [...applicableExc.keys()].filter((t) => !nonOwnedNames.includes(t)).length,
    };

    const report = {
      tool: 'catalog-ownership-diff',
      version: TOOL_VERSION,
      db,
      verdict: pass ? 'PASS' : 'FAIL',
      pass,
      criterionClaim: 'NONE',
      dropsProposed: false,
      nonClaims: [...NON_CLAIMS],
      ownerSource: ownerData.ownerSource,
      catalogSource,
      manifestSha256: { tableMap: ownerData.tableMapSha256, modelDatabases: ownerData.modelDatabasesSha256 },
      manifestCrossCheck,
      exceptionsSummary: exRawText !== null ? { fileSha256: sha256hex(exRawText), validatedEntries: exceptions.length, unusedForDbCount: summary.unusedExceptionCount } : null,
      summary,
      replicatedAllTables: replicatedAll,
      nonOwned,
      unmappedTables,
      excludedInfraTables,
    };
    report.digest = reportDigest(report);
    const text = `${JSON.stringify(report, null, 2)}\n`;
    if (outAbs) {
      mkdirSync(dirname(outAbs), { recursive: true, mode: 0o700 });
      writeFileSync(outAbs, text, { mode: 0o600 });
      chmodSync(outAbs, 0o600);
    }
    return { code: pass ? EXIT.OK : EXIT.FAIL, report, text };
  } catch (e) {
    return { code: EXIT.USAGE, error: redact(String(e?.message ?? e).slice(0, 400)) };
  }
}

function safeReadText(path, label) {
  try { return readFileSync(path, 'utf8'); } catch { bad(`${label} unreadable`); }
}

const USAGE = 'usage: node scripts/separation/catalog-ownership-diff.mjs --db PLATFORM|MARKETPLACE|PROVIDER [--table-map FILE] [--model-databases FILE] (--sql FILE [--sql FILE...] | --sql-dir DIR | --schema FILE | --tables FILE | --url-env ENV_NAME) [--exceptions FILE] [--out FILE]';

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }, deps = {}) {
  const valueOpts = new Set(['--db', '--sql', '--sql-dir', '--schema', '--tables', '--url-env', '--table-map', '--model-databases', '--exceptions', '--out']);
  try {
    if (argv.includes('--help') || argv.length === 0) { io.out(`${USAGE}\n`); return argv.length === 0 ? EXIT.USAGE : EXIT.OK; }
    const opts = { sqlFiles: [], sqlDirs: [] };
    const seenSingle = new Set();
    for (let i = 0; i < argv.length; i++) {
      const a = argv[i];
      if (a === '--sql') { const v = argv[++i]; if (!v || v.startsWith('--')) bad('--sql needs a value'); opts.sqlFiles.push(v); continue; }
      if (a === '--sql-dir') { const v = argv[++i]; if (!v || v.startsWith('--')) bad('--sql-dir needs a value'); opts.sqlDirs.push(v); continue; }
      if (!valueOpts.has(a)) {
        if (a.startsWith('--')) bad(`unknown option ${a}`);
        bad('unexpected positional argument');
      }
      if (seenSingle.has(a)) bad(`option repeated: ${a}`);
      seenSingle.add(a);
      const v = argv[++i];
      if (!v || v.startsWith('--')) bad(`${a} needs a value`);
      if (a === '--db') opts.db = v;
      else if (a === '--schema') opts.schemaPath = v;
      else if (a === '--tables') opts.tablesPath = v;
      else if (a === '--url-env') opts.urlEnv = v;
      else if (a === '--table-map') opts.tableMapPath = v;
      else if (a === '--model-databases') opts.modelDatabasesPath = v;
      else if (a === '--exceptions') opts.exceptionsPath = v;
      else if (a === '--out') opts.outPath = v;
    }
    const r = runDiff(opts, deps);
    if (r.error) { io.err(`${redact(r.error)}\n`); return r.code; }
    io.out(r.text);
    return r.code;
  } catch (e) {
    io.err(`${redact(String(e?.message ?? e).slice(0, 300))}\n${USAGE}\n`);
    return EXIT.USAGE;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
