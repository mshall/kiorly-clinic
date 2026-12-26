#!/usr/bin/env node
// AH-C2 criterion 10 (W772): prints SQL that loads the SYNTHETIC identity and consent dataset (same seed generator as the in-memory harness)
// into a throwaway scratch PostgreSQL, one table per model, so the database mode can be run and mutation-tested without any real data.
// Synthetic only: pattern-generated names, phones and subject ids. It never connects anywhere; pipe the output into YOUR OWN scratch container:
//   node scripts/separation/identity-consent-db-fixture.mjs | docker exec -i <scratch> psql -U postgres -v ON_ERROR_STOP=1
import { pathToFileURL } from 'node:url';
import { generateDataset, DEFAULT_SEED } from './identity-consent-seed.mjs';

const ty = (v) => (v !== null && typeof v === 'object' ? 'jsonb' : typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? 'integer' : 'text');
const lit = (v, t) => (v === undefined || v === null ? 'NULL' : t === 'jsonb' ? `'${JSON.stringify(v).replaceAll("'", "''")}'::jsonb` : typeof v === 'string' ? `'${v.replaceAll("'", "''")}'` : String(v));

export function buildFixtureSql(seed = DEFAULT_SEED) {
  const ds = generateDataset({ seed });
  const out = ['BEGIN;'];
  const names = Object.keys(ds.tables).map((n) => `'${n}'`).join(',');
  out.push(`DO $w772$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN (${names})) THEN RAISE EXCEPTION 'w772 fixture: this scratch database already holds fixture tables; use a fresh container or run: DROP SCHEMA public CASCADE; CREATE SCHEMA public;'; END IF; END $w772$;`);
  for (const [name, rows] of Object.entries(ds.tables)) {
    const cols = new Map();
    for (const r of rows) for (const [k, v] of Object.entries(r)) { const t = ty(v); if (!cols.has(k)) cols.set(k, t); else if (cols.get(k) !== t) cols.set(k, 'jsonb'); }
    const keys = [...cols.keys()];
    out.push(`CREATE TABLE public."${name}" (${keys.map((k) => `"${k}" ${cols.get(k)}`).join(', ')});`);
    for (const r of rows) out.push(`INSERT INTO public."${name}" (${keys.map((k) => `"${k}"`).join(',')}) VALUES (${keys.map((k) => lit(r[k], cols.get(k))).join(',')});`);
  }
  out.push('COMMIT;');
  return { sql: out.join('\n'), scope: ds.meta.replicationScope };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { sql, scope } = buildFixtureSql();
  if (process.argv.includes('--scope')) process.stdout.write(`${JSON.stringify(scope)}\n`); else process.stdout.write(`${sql}\n`);
}
