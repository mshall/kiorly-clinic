#!/usr/bin/env node
// Counts-only read helper for designated-TEST verification (gap R11: conditions C1, C5 and the schema check need a read path).
// Offline and fail closed. The tool NEVER opens a connection: it takes either an injected query runner (`collect(run, target)`, the caller owns
// the connection) or an `--input` JSON file of already-collected query output `{ target, queries: [{ sql, rows }] }`.
//
// Only a fixed allowlist of count and metadata queries is accepted (exact text match): table names, column names and types, constraint names,
// and one `SELECT COUNT(*) AS n FROM "<identifier>"` per table. Any other text (other SQL, stacked statements, comments) is refused. It never
// reads row contents. It refuses: an empty input or result, duplicate tables or queries, a result with an unexpected key or a value longer than a
// count or identifier (row-level data), a negative or non-integer count, a column named like a secret, password, token, e-mail, phone or personal
// name, a count missing for a listed table, and a target label that is not a plain label.
//
// Output: deterministic evidence `kiorly-counts-only-evidence/1` (no clock, sorted) with a sha256 digest and the target label. The console
// prints only the target, the digest and `table=count` pairs. Usage: node scripts/separation/counts-only-read.mjs --input in.json [--out new.json]
// Exit: 0 evidence built, 1 refused (nothing written), 2 usage. `--out` never overwrites an existing file.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SCHEMA = 'kiorly-counts-only-evidence/1';
export const TOOL = 'counts-only-read/1.0.0';
export const SQL = {
  tables: "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name",
  columns: "SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position",
  constraints: "SELECT table_name, constraint_name FROM information_schema.table_constraints WHERE table_schema = 'public' ORDER BY table_name, constraint_name",
};
const IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
const TYPE = /^[a-z][a-z0-9 ]{0,39}$/;
const TARGET = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const COUNT_SQL = /^SELECT COUNT\(\*\) AS n FROM "([A-Za-z_][A-Za-z0-9_]{0,62})"$/;
const SECRET_LIKE = /(pass(word|wd)?|secret|token|e-?mail|phone|mobile|name|ssn|credential|api_?key|private_?key|hash|salt|otp)/i;
export const sha256Hex = (b) => createHash('sha256').update(b).digest('hex');
export const countSql = (table) => `SELECT COUNT(*) AS n FROM "${table}"`;

function classify(sql) {
  if (typeof sql !== 'string') return null;
  for (const k of Object.keys(SQL)) if (sql === SQL[k]) return { kind: k };
  const m = COUNT_SQL.exec(sql);
  return m ? { kind: 'count', table: m[1] } : null;
}
const keysOnly = (row, keys) => row !== null && typeof row === 'object' && !Array.isArray(row)
  && Object.keys(row).length === keys.length && keys.every((k) => Object.hasOwn(row, k));
const ident = (v) => typeof v === 'string' && IDENT.test(v);
const parseCount = (v) => {
  if (typeof v === 'number') return Number.isSafeInteger(v) && v >= 0 ? v : null;
  if (typeof v === 'string' && /^(0|[1-9][0-9]{0,14})$/.test(v)) return Number(v);
  return null;
};

/** Validate already-collected output. Returns { ok: true, evidence } or { ok: false, refusals } (messages never echo values). */
export function buildEvidence(input) {
  const refusals = [];
  const refuse = (code, message) => refusals.push({ code, message });
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return { ok: false, refusals: [{ code: 'EMPTY_INPUT', message: 'input is empty or not an object' }] };
  if (typeof input.target !== 'string' || !TARGET.test(input.target)) refuse('BAD_TARGET', 'target must be a plain label');
  if (!Array.isArray(input.queries) || input.queries.length === 0) { refuse('EMPTY_INPUT', 'no query results'); return { ok: false, refusals }; }
  const seen = new Set();
  const parts = { tables: null, columns: null, constraints: null };
  const counts = new Map();
  input.queries.forEach((q, i) => {
    const at = `query ${i + 1}`;
    const c = q && typeof q === 'object' ? classify(q.sql) : null;
    if (!c) { refuse('QUERY_NOT_ALLOWED', `${at} is not an allowlisted query`); return; }
    const id = c.kind === 'count' ? `count:${c.table}` : c.kind;
    if (seen.has(id)) { refuse('DUPLICATE_QUERY', `${at} repeats an earlier query`); return; }
    seen.add(id);
    if (!Array.isArray(q.rows) || q.rows.length === 0) { refuse('EMPTY_RESULT', `${at} returned no rows`); return; }
    const bad = (why) => refuse('ROW_DATA', `${at}: ${why}`);
    if (c.kind === 'count') {
      if (q.rows.length !== 1) return bad('a count must be exactly one row');
      if (!keysOnly(q.rows[0], ['n'])) return bad('unexpected key in a count row');
      const n = parseCount(q.rows[0].n);
      if (n === null) return refuse('BAD_COUNT', `${at}: count is not a non-negative integer`);
      counts.set(c.table, n);
    } else if (c.kind === 'tables') {
      const names = [];
      for (const r of q.rows) {
        if (!keysOnly(r, ['table_name']) || !ident(r.table_name)) return bad('not a table-name row');
        names.push(r.table_name);
      }
      if (new Set(names).size !== names.length) return refuse('DUPLICATE_TABLE', `${at} lists a table twice`);
      parts.tables = names;
    } else if (c.kind === 'columns') {
      const cols = [];
      for (const r of q.rows) {
        if (!keysOnly(r, ['table_name', 'column_name', 'data_type']) || !ident(r.table_name) || !ident(r.column_name)
          || typeof r.data_type !== 'string' || !TYPE.test(r.data_type)) return bad('not a column-metadata row');
        if (SECRET_LIKE.test(r.column_name)) return refuse('SECRET_LIKE_COLUMN', `${at} lists a secret-like column; capture refused`);
        cols.push({ table: r.table_name, name: r.column_name, type: r.data_type });
      }
      parts.columns = cols;
    } else {
      const cons = [];
      for (const r of q.rows) {
        if (!keysOnly(r, ['table_name', 'constraint_name']) || !ident(r.table_name) || typeof r.constraint_name !== 'string' || !IDENT.test(r.constraint_name)) return bad('not a constraint row');
        cons.push({ table: r.table_name, name: r.constraint_name });
      }
      parts.constraints = cons;
    }
  });
  for (const k of Object.keys(parts)) if (parts[k] === null && !refusals.some((r) => r.code === 'EMPTY_RESULT' || r.code === 'QUERY_NOT_ALLOWED')) refuse('MISSING_QUERY', `no ${k} result`);
  if (parts.tables) {
    const known = new Set(parts.tables);
    for (const t of parts.tables) if (!counts.has(t)) refuse('MISSING_COUNT', `no count for table ${t}`);
    for (const t of counts.keys()) if (!known.has(t)) refuse('UNKNOWN_TABLE', `count for unlisted table ${t}`);
    for (const x of [...(parts.columns || []), ...(parts.constraints || [])]) if (!known.has(x.table)) { refuse('UNKNOWN_TABLE', `metadata for unlisted table ${x.table}`); break; }
  }
  if (refusals.length) return { ok: false, refusals };
  const tables = [...parts.tables].sort().map((name) => ({
    name,
    count: counts.get(name),
    columns: parts.columns.filter((c) => c.table === name).map((c) => ({ name: c.name, type: c.type })),
    constraints: parts.constraints.filter((c) => c.table === name).map((c) => c.name).sort(),
  }));
  const body = { schema: SCHEMA, tool: TOOL, target: input.target, tableCount: tables.length, tables };
  return { ok: true, evidence: { ...body, digest: sha256Hex(JSON.stringify(body)) } };
}

/** Run the allowlisted queries through an injected runner `async (sql) => rows`. The runner owns any connection. */
export async function collect(run, target) {
  const queries = [];
  try {
    for (const k of ['tables', 'columns', 'constraints']) queries.push({ sql: SQL[k], rows: await run(SQL[k]) });
    const tables = queries[0].rows;
    if (Array.isArray(tables)) for (const r of tables) {
      if (!r || !ident(r.table_name)) return buildEvidence({ target, queries });
      queries.push({ sql: countSql(r.table_name), rows: await run(countSql(r.table_name)) });
    }
  } catch {
    return { ok: false, refusals: [{ code: 'RUNNER_ERROR', message: 'the injected runner failed' }] };
  }
  return buildEvidence({ target, queries });
}

export function main(argv, io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i];
    if (!['--input', '--out'].includes(k) || argv[i + 1] === undefined || k in args) { io.err('usage: counts-only-read.mjs --input in.json [--out new.json]\n'); return 2; }
    args[k] = argv[i + 1];
  }
  if (!args['--input']) { io.err('usage: counts-only-read.mjs --input in.json [--out new.json]\n'); return 2; }
  let input;
  try { input = JSON.parse(readFileSync(args['--input'], 'utf8')); } catch { io.err('REFUSED: input unreadable or not JSON\n'); return 1; }
  const r = buildEvidence(input);
  if (!r.ok) { for (const x of r.refusals) io.err(`REFUSED ${x.code}: ${x.message}\n`); return 1; }
  const json = `${JSON.stringify(r.evidence, null, 2)}\n`;
  if (args['--out']) {
    if (existsSync(args['--out'])) { io.err('REFUSED: output file already exists\n'); return 1; }
    writeFileSync(args['--out'], json, { flag: 'wx' });
  }
  io.out(`target=${r.evidence.target} digest=${r.evidence.digest}\n${r.evidence.tables.map((t) => `${t.name}=${t.count}`).join('\n')}\n`);
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
