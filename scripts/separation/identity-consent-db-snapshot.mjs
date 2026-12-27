#!/usr/bin/env node
// AH-C2 criterion 10, database mode (W772). Reads the 38 identity and consent models plus the replica table from a LOCAL SCRATCH PostgreSQL
// (a restored copy or a dry split) in one READ ONLY transaction, builds the same dataset shape the in-memory harness uses, and calls the same
// `snapshot()` of `identity-consent-reconcile.mjs`. The output file is therefore comparable with `identity-consent-reconcile.mjs compare`.
//
// Output carries counts and digests only (never a row value, subject id, phone or name; the privacy scan below checks the written text).
// LABELS: BUILT and FIXTURE_TESTED. A run on a scratch copy proves nothing about TEST or LIVE; criterion 10 is NEVER marked MET here.
//
// Usage:
//   node scripts/separation/identity-consent-db-snapshot.mjs snapshot --url-env NAME [--label L] [--scope-file f] [--out file]   NAME holds a local scratch URL
//   node scripts/separation/identity-consent-db-snapshot.mjs plan                                  print the SQL (no database touched)
//   node scripts/separation/identity-consent-reconcile.mjs compare before.json after.json           exit 0 equal, 1 differences, 2 usage
// --scope-file {Model:[ids]} limits the 'source without replica' count to those ids; the default is STRICT (every replicated source row needs a replica).
// Exit: 0 snapshot written and every in-snapshot check clean, 1 snapshot written but a check failed (orphans, replica drift, duplicate pk), 2 usage, refused URL or missing model.
import { writeFileSync, readFileSync, chmodSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { snapshot, missingModels, checkFailures, HARNESS_VERSION } from './identity-consent-reconcile.mjs';
import { loadModels } from './identity-consent-seed.mjs';
import { runReadOnlyPsql } from './scratch-db-guard.mjs';

export const DB_TOOL_VERSION = '1.0.0-w772';
const IDENT = /^[A-Za-z][A-Za-z0-9_]*$/;

/** Statements for every model name plus the replica table. A table that does not exist emits nothing (reported as missing, exit 2). */
export function buildStatements(models = loadModels()) {
  const names = [...models.models.map((m) => m.name), models.replicaTable.name];
  return names.map((n) => {
    if (!IDENT.test(n)) throw new Error('unsafe table name in the fixture');
    return `SELECT format($q$SELECT 'R|%1$s|' || coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb)::text FROM public.%1$I t$q$, '${n}') WHERE to_regclass('public."${n}"') IS NOT NULL \\gexec`;
  });
}

export function parseRows(stdout, models = loadModels()) {
  const known = new Set([...models.models.map((m) => m.name), models.replicaTable.name]);
  const tables = {};
  for (const line of stdout.split('\n')) {
    const m = /^R\|([A-Za-z][A-Za-z0-9_]*)\|(.*)$/.exec(line);
    if (!m || !known.has(m[1])) continue;
    try { tables[m[1]] = JSON.parse(m[2]); } catch { throw new Error('unparseable psql output'); }
  }
  return tables;
}

export function snapshotFromDatabase(url, { label = 'scratch', models = loadModels(), scope = undefined } = {}) {
  const tables = parseRows(runReadOnlyPsql(url, buildStatements(models)), models);
  const snap = snapshot({ tables, meta: { seed: null, replicationScope: scope } }, { models });
  snap.harness = { name: 'identity-consent-reconcile', version: HARNESS_VERSION, dbMode: DB_TOOL_VERSION };
  snap.label = `SCRATCH_RUN (${label}): counts and digests of a local scratch PostgreSQL; not TEST, not LIVE, criterion 10 not MET`;
  return { snap, tables };
}

/** Reject an output that carries a quoted string value from the rows (defence in depth: the snapshot is digests and counts only). */
export function assertNoRowValues(text, tables) {
  for (const rows of Object.values(tables)) for (const r of rows) for (const k of ['sub', 'phone', 'email', 'name']) {
    const v = r?.[k];
    if (typeof v === 'string' && v.length >= 6 && text.includes(v)) throw new Error('privacy scan failed: a row value reached the output');
  }
}

const arg = (argv, n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }, env = process.env) {
  const [cmd] = argv;
  if (cmd === 'plan') { io.out(`${buildStatements().join('\n')}\n`); return 0; }
  if (cmd === 'snapshot') {
    const name = arg(argv, '--url-env');
    if (!name || !env[name]) { io.err('usage: snapshot --url-env NAME [--label L] [--out file]  (NAME must be an environment variable holding a local scratch URL)\n'); return 2; }
    let snap; let tables;
    let scope;
    const sf = arg(argv, '--scope-file');
    if (sf) { try { scope = JSON.parse(readFileSync(sf, 'utf8')); } catch { io.err('usage error: cannot read or parse --scope-file\n'); return 2; } }
    try { ({ snap, tables } = snapshotFromDatabase(env[name], { label: arg(argv, '--label') ?? 'scratch', scope })); } catch (e) { io.err(`${String(e.message).replace(/postgres(ql)?:\/\/\S+/g, '<url>')}\n`); return 2; }
    if (missingModels(snap).length) { io.err(`manifest model missing from the database: ${missingModels(snap).join(', ')}\n`); return 2; }
    const text = `${JSON.stringify(snap, null, 2)}\n`;
    try { assertNoRowValues(text, tables); } catch (e) { io.err(`${e.message}\n`); return 2; }
    const out = arg(argv, '--out');
    if (out) { writeFileSync(out, text); chmodSync(out, 0o600); } else io.out(text);
    return checkFailures(snap).length ? 1 : 0;
  }
  io.err('usage: identity-consent-db-snapshot.mjs snapshot --url-env NAME [--label L] [--out file] | plan\n');
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
