// Shared local-only guard for the AH-C2 scratch-database harnesses (criteria 10 and 13).
// Same rules as the W737 ledger baseline guard (PR 758): postgres(ql) scheme only, a local scratch host only, NO query string or
// fragment at all (host, hostaddr, service, options, sslmode are all refused), nothing inherited from the PG* environment, and every
// read runs in one READ ONLY transaction. A TEST, LIVE or AWS host can never pass: the host must be localhost, 127.0.0.1 or ::1.
import { spawnSync } from 'node:child_process';

export const LOCAL_HOSTS = Object.freeze(['localhost', '127.0.0.1', '::1']);
export const MAX_PSQL_OUT = 256 * 1024 * 1024;

/** Returns {host, port, database, user, password}; throws with a message that never contains the URL. */
export function assertLocalUrl(url) {
  if (typeof url !== 'string' || url.includes('?') || url.includes('#')) throw new Error('refused: the database URL must have no query parameters');
  let u;
  try { u = new URL(url); } catch { throw new Error('database URL is not parseable'); }
  if (u.protocol !== 'postgres:' && u.protocol !== 'postgresql:') throw new Error('refused: scheme must be postgres or postgresql');
  if (u.search || u.hash) throw new Error('refused: the database URL must have no query parameters');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!LOCAL_HOSTS.includes(host)) throw new Error('refused: runs only against a local scratch database (localhost, 127.0.0.1, ::1)');
  return {
    host, port: u.port || '5432', database: decodeURIComponent(u.pathname.replace(/^\//, '')) || 'postgres',
    user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
  };
}

/** psql environment: HOME is not passed (psql then cannot read ~/.pgpass or ~/.pg_service.conf); no inherited PG* variable (PGHOST, PGHOSTADDR, PGSERVICE, PGOPTIONS, PGPASSFILE...); credentials only from the URL. */
export function cleanPsqlEnv(parts, base = process.env) {
  const env = {};
  for (const [k, v] of Object.entries(base)) if (['PATH', 'LANG', 'LC_ALL', 'TMPDIR'].includes(k)) env[k] = v;
  env.PGHOST = parts.host; env.PGPORT = parts.port; env.PGDATABASE = parts.database;
  if (parts.user) env.PGUSER = parts.user;
  if (parts.password) env.PGPASSWORD = parts.password;
  return env;
}

/** Wrap statements in the one READ ONLY REPEATABLE READ transaction (server-side enforcement: a write attempt fails the whole script). */
export function readOnlyScript(statements) {
  return ['BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;', ...statements, 'COMMIT;'].join('\n');
}

/** Run a script through psql against a guarded local URL. Error messages never carry the URL, a row or a credential. */
export function runReadOnlyPsql(url, statements, { maxBuffer = MAX_PSQL_OUT } = {}) {
  const parts = assertLocalUrl(url);
  const r = spawnSync('psql', ['-X', '-w', '-At', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
    input: readOnlyScript(statements), encoding: 'utf8', env: cleanPsqlEnv(parts), maxBuffer,
  });
  if (r.error && r.error.code === 'ENOBUFS') throw new Error(`psql output exceeded ${Math.round(maxBuffer / (1024 * 1024))} MiB: refusing to continue with truncated output; use a smaller copy or server-side aggregation`);
  if (r.error) throw new Error('could not run psql');
  if (r.status !== 0) throw new Error(`psql failed (exit ${r.status})`);
  return r.stdout;
}
