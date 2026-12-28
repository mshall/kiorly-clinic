#!/usr/bin/env node
// C7 (AH-C2 criterion 7) for Clinic: `prisma migrate diff` gate. Clinic equivalent of the Provider scripts/migrate-diff-gate.mjs.
//
// Compares the migrated database (migration ledger applied) with apps/api/prisma/schema.prisma and fails unless every difference statement is documented, one by one, in
// scripts/separation/clinic-migrate-diff-exceptions.json (exact normalised statement + sha256 + owner + reason + removal + expiry). Fails closed on:
// an undocumented statement, a stale entry (documented but no longer reported), a duplicate, a hash that does not match its statement, an expired entry or list, a count
// assertion mismatch, an entry count above CEILING, a list that differs from PINNED_LIST_DIGEST, an empty or unreadable diff, a failed prisma run.
// No ignore flag, no pattern, no wildcard: exact statements only. The list may only shrink (CEILING, digest).
// CHECK constraints (`migrate diff` does not model them, Provider PR 190): the migrated database's CHECKs (table, name, definition, validated flag) and its NOT VALID
// constraints of any type must equal scripts/separation/fixtures/clinic-migrate-check-constraints-expected.json exactly (golden copy, no allowlist).
//
//   DATABASE_URL=<migrated scratch db> node scripts/separation/clinic-migrate-diff-gate.mjs     runs `prisma migrate diff` in apps/api, reads the CHECKs, judges both
//   DATABASE_URL=<EMPTY local scratch db> node scripts/separation/clinic-migrate-diff-gate.mjs --deploy
//                                                   runs `prisma migrate deploy` first (refused unless the host is local and the database holds no relation), then
//                                                   requires every migration directory applied exactly once in the ledger
//   node scripts/separation/clinic-migrate-diff-gate.mjs --diff-file <f>                          judges a saved diff script (offline tests)
//   options: --exceptions <file>  --check-fixture <file>  --checks-file <json rows>  --not-valid-file <json rows> (offline)  --today YYYY-MM-DD (tests only; default UTC date)
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertLocalUrl } from './scratch-db-guard.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
// Raising a number needs an edit of this file. The list can only shrink.
export const CEILING = 20;
// SHA-256 over the sorted entry hashes of the approved list. A same-size swap of one statement fails. When the list shrinks, update it in the same reviewed change
// (the gate prints the computed value on a mismatch).
export const PINNED_LIST_DIGEST = 'd6c32be3cb4e85cdcebbb209f72e4a3fdffbe80542f05b59aab2a9b83b7758b2';
const ENTRY_FIELDS = ['id', 'statement', 'sha256', 'kind', 'owner', 'reason', 'removal'];
const TOP_KEYS = new Set(['$comment', 'version', 'owner', 'expires', 'expectedCount', 'entries']);

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const normalise = (s) => s.replace(/\s+/g, ' ').trim();

/** Split a `migrate diff --script` text into normalised statements (comment lines removed). */
export function statementsOf(text) {
  if (typeof text !== 'string' || text.trim() === '') throw new Error('empty diff output (not the empty-migration marker): refusing to treat it as "no difference"');
  const sql = text.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').trim();
  if (sql === '') return [];
  return sql.split(/;\s*(?:\n|$)/).map(normalise).filter(Boolean);
}

function validDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Validate the exception file; returns { errors, byHash, digest }. */
export function loadExceptions(raw, today, pinned = PINNED_LIST_DIGEST) {
  const errors = [];
  const byHash = new Map();
  let e;
  try { e = JSON.parse(raw); } catch (err) { return { errors: [`exception file is not valid JSON: ${err.message}`], byHash, digest: '' }; }
  if (!e || typeof e !== 'object' || Array.isArray(e)) return { errors: ['exception file must be a JSON object'], byHash, digest: '' };
  for (const k of Object.keys(e)) if (!TOP_KEYS.has(k)) errors.push(`unknown key "${k}" in the exception file (no ignore flags or patterns are allowed)`);
  if (typeof e.owner !== 'string' || e.owner.trim() === '') errors.push('owner is missing');
  if (!validDate(e.expires)) errors.push(`expires must be a real YYYY-MM-DD date (got ${JSON.stringify(e.expires)})`);
  else if (today > e.expires) errors.push(`the exception list expired on ${e.expires} (today ${today}): fix the drift or renew with the coordinator, never silently`);
  const entries = Array.isArray(e.entries) ? e.entries : (errors.push('entries must be an array'), []);
  if (e.expectedCount !== entries.length) errors.push(`count assertion failed: file declares ${e.expectedCount}, list has ${entries.length}`);
  if (entries.length > CEILING) errors.push(`list is above the ceiling ${CEILING} (${entries.length}): the list may only shrink`);
  const ids = new Set();
  for (const [i, ent] of entries.entries()) {
    const where = `entries[${i}]`;
    if (!ent || typeof ent !== 'object' || Array.isArray(ent)) { errors.push(`${where} must be an object`); continue; }
    for (const k of Object.keys(ent)) if (!ENTRY_FIELDS.includes(k)) errors.push(`${where}: unknown field "${k}"`);
    for (const k of ENTRY_FIELDS) if (typeof ent[k] !== 'string' || ent[k].trim().length < 3) errors.push(`${where}: missing ${k}`);
    if (typeof ent.statement !== 'string') continue;
    if (/[*%]|\.\.\./.test(ent.statement)) errors.push(`${where}: statement contains a wildcard or pattern character`);
    if (normalise(ent.statement) !== ent.statement) errors.push(`${where} (${ent.id}): statement is not in normalised form (single spaces, trimmed)`);
    const h = sha256(ent.statement);
    if (ent.sha256 !== h) errors.push(`${where} (${ent.id}): sha256 does not match the statement (computed ${h})`);
    if (ids.has(ent.id)) errors.push(`duplicate id ${ent.id}`); ids.add(ent.id);
    if (byHash.has(h)) errors.push(`duplicate statement ${ent.id}`);
    byHash.set(h, ent);
  }
  const digest = sha256([...byHash.keys()].sort().join('\n'));
  if (digest !== pinned) errors.push(`the statement list differs from the pinned digest (computed ${digest}); a changed or swapped statement needs a reviewed edit of PINNED_LIST_DIGEST in this script`);
  return { errors, byHash, digest };
}

/** Judge a diff text against the exception file text. Returns { ok, errors, matched }. */
export function judge(diffText, exceptionsRaw, today, pinned = PINNED_LIST_DIGEST) {
  const { errors, byHash } = loadExceptions(exceptionsRaw, today, pinned);
  let stmts = [];
  try { stmts = statementsOf(diffText); } catch (err) { errors.push(err.message); }
  const seen = new Map();
  for (const s of stmts) {
    const h = sha256(s);
    seen.set(h, (seen.get(h) || 0) + 1);
    if (!byHash.has(h)) errors.push(`undocumented difference: ${s.slice(0, 200)}`);
  }
  for (const [h, n] of seen) if (n > 1) errors.push(`duplicate difference reported ${n} times: ${byHash.get(h)?.id ?? h}`);
  for (const [h, ent] of byHash) if (!seen.has(h)) errors.push(`stale exception (the diff no longer reports it, delete it from the list and shrink the digest): ${ent.id}`);
  return { ok: errors.length === 0, errors, matched: errors.length === 0 ? byHash.size : 0, undocumented: errors.filter((x) => x.startsWith('undocumented')).length, statements: stmts.length };
}

export const CHECK_SQL = `SELECT c.relname AS "table", con.conname AS name, pg_get_constraintdef(con.oid) AS definition, con.convalidated AS validated
  FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE con.contype = 'c' AND n.nspname = 'public' ORDER BY 1, 2`;
// Every constraint type (CHECK, FOREIGN KEY, NOT NULL on Postgres 18, domain constraints), not only CHECKs.
export const NOT_VALID_SQL = `SELECT COALESCE(c.relname, '(domain)') AS "table", con.conname AS name, con.contype::text AS type
  FROM pg_constraint con JOIN pg_namespace n ON n.oid = con.connamespace LEFT JOIN pg_class c ON c.oid = con.conrelid
  WHERE NOT con.convalidated AND n.nspname = 'public' ORDER BY 1, 2`;
export const USER_RELATIONS_SQL = `SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%' AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')`;
export const LEDGER_SQL = `SELECT migration_name AS name, (finished_at IS NOT NULL AND rolled_back_at IS NULL) AS applied FROM _prisma_migrations ORDER BY 1`;
const normDef = (d) => String(d).replace(/\s+/g, ' ').trim();

function parseFixture(fixtureRaw) {
  try { return { fx: JSON.parse(fixtureRaw) }; } catch (err) { return { error: `CHECK fixture is not valid JSON: ${err.message}` }; }
}

/** Compare actual CHECK rows ({table,name,definition,validated}) with the golden fixture text. Exact: missing, extra, changed definition, changed validated flag and a changed count all fail. */
export function judgeChecks(actualRows, fixtureRaw) {
  const errors = [];
  const { fx, error } = parseFixture(fixtureRaw);
  if (error) return [error];
  if (!fx || !Array.isArray(fx.constraints)) return ['CHECK fixture has no constraints array'];
  if (fx.count !== fx.constraints.length) errors.push(`CHECK fixture count assertion failed: declares ${fx.count}, lists ${fx.constraints.length}`);
  if (!Array.isArray(actualRows)) return [...errors, 'CHECK rows could not be read (fail closed)'];
  const keyOfCheck = (r) => `${r.table}.${r.name}`;
  const want = new Map();
  for (const r of fx.constraints) { const k = keyOfCheck(r); if (want.has(k)) errors.push(`CHECK fixture duplicate entry ${k}`); want.set(k, r); }
  const got = new Map();
  for (const r of actualRows) { const k = keyOfCheck(r); if (got.has(k)) errors.push(`duplicate CHECK in the database: ${k}`); got.set(k, r); }
  for (const [k, r] of got) {
    const w = want.get(k);
    if (!w) { errors.push(`unlisted CHECK constraint: ${k} (${normDef(r.definition).slice(0, 120)}, validated=${r.validated})`); continue; }
    if (normDef(r.definition) !== normDef(w.definition)) errors.push(`CHECK definition drift on ${k}: database has ${normDef(r.definition).slice(0, 160)}, expected ${normDef(w.definition).slice(0, 160)}`);
    if (Boolean(r.validated) !== Boolean(w.validated)) errors.push(`CHECK validated flag drift on ${k}: database validated=${Boolean(r.validated)}, expected ${Boolean(w.validated)}`);
  }
  for (const k of want.keys()) if (!got.has(k)) errors.push(`missing CHECK constraint (in the fixture, not in the database): ${k}`);
  return errors;
}

/** Compare the database's NOT VALID constraints ({table,name,type}) with fixture.notValid. Exact set, count asserted; an unreadable set fails closed. */
export function judgeNotValid(actualRows, fixtureRaw) {
  const errors = [];
  const { fx, error } = parseFixture(fixtureRaw);
  if (error) return [error];
  if (!fx || !Array.isArray(fx.notValid)) return ['CHECK fixture has no notValid array'];
  if (fx.notValidCount !== fx.notValid.length) errors.push(`NOT VALID count assertion failed: fixture declares ${fx.notValidCount}, lists ${fx.notValid.length}`);
  if (!Array.isArray(actualRows)) return [...errors, 'NOT VALID rows could not be read (fail closed)'];
  const key = (r) => `${r.type}:${r.table}.${r.name}`;
  const want = new Set(fx.notValid.map(key));
  const got = new Set(actualRows.map(key));
  for (const k of got) if (!want.has(k)) errors.push(`unlisted NOT VALID constraint: ${k}`);
  for (const k of want) if (!got.has(k)) errors.push(`NOT VALID constraint in the fixture is validated or gone in the database: ${k} (update the fixture in a reviewed change)`);
  return errors;
}

/** Migration directory names under `dir` (a directory holding migration.sql). */
export function migrationDirs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'migration.sql'))).map((d) => d.name).sort();
}

/** Ledger rows ({name, applied}) must hold every migration directory exactly once, applied, and nothing else. */
export function judgeLedger(rows, dirs) {
  if (!Array.isArray(rows)) return ['migration ledger could not be read (fail closed)'];
  if (!Array.isArray(dirs) || dirs.length === 0) return ['no migration directories found (fail closed)'];
  const errors = [];
  const seen = new Map();
  for (const r of rows) seen.set(r.name, (seen.get(r.name) || 0) + 1);
  for (const [n, c] of seen) if (c > 1) errors.push(`ledger holds ${n} ${c} times`);
  for (const r of rows) if (!r.applied) errors.push(`ledger row ${r.name} is unfinished or rolled back`);
  const want = new Set(dirs);
  for (const n of seen.keys()) if (!want.has(n)) errors.push(`ledger row ${n} has no migration directory`);
  for (const d of dirs) if (!seen.has(d)) errors.push(`migration ${d} is not in the ledger`);
  if (rows.length !== dirs.length) errors.push(`ledger rows ${rows.length} != migration directories ${dirs.length}`);
  return errors;
}

/** Run prisma migrate deploy (the caller has already proven the database empty and local). Fail closed like obtainDiff. */
export function deployFresh({ spawn = spawnSync, env = process.env, cwd = path.join(ROOT, 'apps', 'api') } = {}) {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL (an empty local scratch database) is required for --deploy');
  const r = spawn('npx', ['prisma', 'migrate', 'deploy'], { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`prisma migrate deploy could not run: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`prisma migrate deploy failed (exit ${r.status})\n${(r.stderr || '').slice(-4000)}`);
  return r.stdout;
}

/** Run prisma migrate diff. `spawn` is injectable for tests; any failure to run is an error (fail closed). */
export function obtainDiff({ spawn = spawnSync, env = process.env, cwd = path.join(ROOT, 'apps', 'api') } = {}) {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL (a migrated scratch database) is required');
  const r = spawn('npx', ['prisma', 'migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--script'], { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`prisma migrate diff could not run: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`prisma migrate diff failed (exit ${r.status})\n${r.stderr || ''}`);
  return r.stdout;
}

function arg(name) { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : undefined; }
const fail = (lines) => { console.error('clinic-migrate-diff-gate: FAIL'); for (const l of lines) console.error(`  - ${l}`); process.exit(1); };

async function connect(url) {
  const pg = createRequire(import.meta.url)('pg');
  const u = new URL(url); for (const k of ['schema', 'sslmode', 'connection_limit']) u.searchParams.delete(k);
  const client = new pg.Client({ connectionString: u.toString() });
  await client.connect();
  return client;
}

const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (err) { return { error: `cannot read ${file}: ${err.message}` }; } };

async function main() {
  const excPath = arg('--exceptions') || path.join(HERE, 'clinic-migrate-diff-exceptions.json');
  const today = arg('--today') || new Date().toISOString().slice(0, 10);
  const diffFile = arg('--diff-file');
  const deploy = process.argv.includes('--deploy');
  if (deploy && diffFile) fail(['--deploy and --diff-file cannot be combined']);
  const metrics = {};
  const errors = [];
  let checkFixture;
  try { checkFixture = fs.readFileSync(arg('--check-fixture') || path.join(HERE, 'fixtures', 'clinic-migrate-check-constraints-expected.json'), 'utf8'); } catch (err) { fail([`cannot read the CHECK fixture: ${err.message}`]); }
  let client = null;
  if (!diffFile) {
    if (!process.env.DATABASE_URL) fail(['DATABASE_URL (a migrated scratch database) is required']);
    if (deploy) { try { assertLocalUrl(process.env.DATABASE_URL); } catch (err) { fail([`--deploy ${err.message}`]); } }
    try { client = await connect(process.env.DATABASE_URL); } catch (err) { fail([`database connection failed (fail closed): ${err.message}`]); }
  }
  try {
    if (deploy) {
      const n = Number((await client.query(USER_RELATIONS_SQL)).rows[0]?.n);
      if (n !== 0) fail([`--deploy needs an EMPTY scratch database: found ${Number.isFinite(n) ? n : 'an unknown number of'} relation(s); refusing to migrate it`]);
      try { deployFresh(); } catch (err) { fail([err.message]); }
      const dirs = migrationDirs(path.join(ROOT, 'apps', 'api', 'prisma', 'migrations'));
      const ledger = (await client.query(LEDGER_SQL)).rows;
      Object.assign(metrics, { ledger_rows: ledger.length, migration_dirs: dirs.length });
      errors.push(...judgeLedger(ledger, dirs));
    }
    let diffText;
    if (diffFile) { try { diffText = fs.readFileSync(diffFile, 'utf8'); } catch (err) { fail([`cannot read ${diffFile}: ${err.message}`]); } }
    else { try { diffText = obtainDiff(); } catch (err) { fail([err.message]); } }
    let raw;
    try { raw = fs.readFileSync(excPath, 'utf8'); } catch (err) { fail([`cannot read ${excPath}: ${err.message}`]); }
    const res = judge(diffText, raw, today);
    Object.assign(metrics, { statements: res.statements, documented: res.matched, undocumented: res.undocumented });
    errors.push(...res.errors);
    let checkRows = null; let notValidRows = null;
    if (client) {
      checkRows = (await client.query(CHECK_SQL)).rows;
      notValidRows = (await client.query(NOT_VALID_SQL)).rows;
    } else {
      const cf = arg('--checks-file'); const nf = arg('--not-valid-file');
      if (cf) { const j = readJson(cf); if (j?.error) errors.push(j.error); else checkRows = j; }
      if (nf) { const j = readJson(nf); if (j?.error) errors.push(j.error); else notValidRows = j; }
    }
    const checksJudged = Boolean(client || arg('--checks-file') || arg('--not-valid-file'));
    if (checksJudged) {
      errors.push(...judgeChecks(checkRows, checkFixture), ...judgeNotValid(notValidRows, checkFixture));
      Object.assign(metrics, { checks: Array.isArray(checkRows) ? checkRows.length : null, not_valid: Array.isArray(notValidRows) ? notValidRows.length : null });
    }
    console.log(`clinic-migrate-diff-gate: METRICS ${JSON.stringify(metrics)}`);
    if (errors.length) fail(errors);
    console.log(`clinic-migrate-diff-gate: OK, the diff equals the ${res.matched} documented statements and nothing else (undocumented 0, list expires ${JSON.parse(raw).expires})${checksJudged ? `; CHECK constraints equal the golden fixture (${metrics.checks}) and NOT VALID constraints ${metrics.not_valid}` : ''}${deploy ? `; fresh deploy applied ${metrics.ledger_rows} of ${metrics.migration_dirs} migrations` : ''}.`);
  } catch (err) {
    fail([`gate could not complete (fail closed): ${err.message}`]);
  } finally {
    if (client) await client.end().catch(() => {});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
