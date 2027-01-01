// Shared allowlist and pure evidence logic for the counts-only read (gap R11). Used by the offline helper scripts/separation/counts-only-read.mjs and by the
// demo seed Lambda op `demo.counts` (run.mjs). No I/O, no connection: the caller owns the connection. Only the fixed SQL text below is ever accepted.
// See scripts/separation/counts-only-read.mjs for the refusal rules (row data, duplicates, unknown keys, bad counts, plain-label target).
import { createHash } from 'node:crypto';

export const SCHEMA = 'kiorly-counts-only-evidence/1';
export const TOOL = 'counts-only-read/1.0.0';
export const SQL = {
  tables: "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name",
  columns: "SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position",
  constraints: "SELECT table_name, constraint_name FROM information_schema.table_constraints WHERE table_schema = 'public' ORDER BY table_name, constraint_name",
};
const IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
// information_schema.columns.data_type labels (explicit allowlist, exact match; not a loose pattern).
const TYPES = new Set(['USER-DEFINED', 'ARRAY', 'text', 'character varying', 'character', 'boolean', 'smallint', 'integer', 'bigint', 'numeric', 'real',
  'double precision', 'money', 'bytea', 'uuid', 'json', 'jsonb', 'date', 'time without time zone', 'time with time zone', 'timestamp without time zone',
  'timestamp with time zone', 'interval', 'inet', 'cidr', 'macaddr', 'bit', 'bit varying', 'tsvector', 'tsquery', 'xml', 'oid', 'name', '"char"']);
// Constraint names may start with a digit or underscore (PG 17 and older NOT NULL checks: <oid>_<oid>_<n>_not_null). Bounded to 63 chars.
const CONSTRAINT = /^[A-Za-z0-9_]{1,63}$/;
export const MAX_TABLES = 5000;
export const MAX_INPUT_BYTES = 16 * 1024 * 1024;
const TARGET = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const COUNT_SQL = /^SELECT COUNT\(\*\) AS n FROM "([A-Za-z_][A-Za-z0-9_]{0,62})"$/;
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
  if (typeof v === 'number') return Number.isSafeInteger(v) && v >= 0 && !Object.is(v, -0) ? v : null;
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
      if (names.length > MAX_TABLES) return refuse('TOO_LARGE', `${at} lists more than ${MAX_TABLES} tables`);
      parts.tables = names;
    } else if (c.kind === 'columns') {
      const cols = [];
      for (const r of q.rows) {
        if (!keysOnly(r, ['table_name', 'column_name', 'data_type']) || !ident(r.table_name) || !ident(r.column_name)
          || typeof r.data_type !== 'string' || !TYPES.has(r.data_type)) return bad('not a column-metadata row');
        cols.push({ table: r.table_name, name: r.column_name, type: r.data_type });
      }
      if (new Set(cols.map((c) => `${c.table}\u0000${c.name}`)).size !== cols.length) return refuse('DUPLICATE_COLUMN', `${at} lists a column twice in one table`);
      parts.columns = cols;
    } else {
      const cons = [];
      for (const r of q.rows) {
        if (!keysOnly(r, ['table_name', 'constraint_name']) || !ident(r.table_name) || typeof r.constraint_name !== 'string' || !CONSTRAINT.test(r.constraint_name)) return bad('not a constraint row');
        cons.push({ table: r.table_name, name: r.constraint_name });
      }
      if (new Set(cons.map((c) => `${c.table}\u0000${c.name}`)).size !== cons.length) return refuse('DUPLICATE_CONSTRAINT', `${at} lists a constraint twice in one table`);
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


// Extra fixed queries of the Lambda op (names, booleans and counts only). Exact text match, like SQL above.
export const EXTRA_SQL = {
  migrations: 'SELECT migration_name, finished_at IS NOT NULL AS applied, rolled_back_at IS NOT NULL AS rolled_back FROM _prisma_migrations ORDER BY migration_name',
  extensions: 'SELECT extname FROM pg_extension ORDER BY extname',
  params: 'SELECT name FROM pg_settings ORDER BY name',
  roles: "SELECT rolname FROM pg_roles WHERE rolname !~ '^pg_' ORDER BY rolname",
  syntheticTenants: "SELECT COUNT(*) AS n FROM \"Tenant\" WHERE name LIKE '[TEST]%' OR name LIKE '%(DEMO)%'",
  syntheticUsers: "SELECT COUNT(*) AS n FROM \"User\" WHERE email LIKE '%.test'",
};
/** True only for the exact allowlisted SQL text (fixed metadata, extra queries, or one count per plain identifier). Anything else is refused. */
export const isAllowedSql = (sql) => typeof sql === 'string' && (Object.values(SQL).includes(sql) || Object.values(EXTRA_SQL).includes(sql) || COUNT_SQL.test(sql));
export const isIdentifier = (v) => ident(v);
export const isCount = (v) => parseCount(v) !== null;
export const toCount = (v) => parseCount(v);
