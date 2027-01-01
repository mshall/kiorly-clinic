#!/usr/bin/env node
// C05 task 1: merge the Marketplace table-database-map with the provider-only owner rows into one map for the
// PROVIDER catalog-ownership-diff run (--table-map <merged>). Pure local script: no DB, no network, no child process.
// Fail-closed: any collision, malformed row, non-PROVIDER row or empty provider set refuses (nothing written).
// Usage: node scripts/separation/c05-merge-owner-map.mjs --marketplace-map FILE --provider-only FILE --out FILE
// Exit: 0 written (prints tableMapSha256=<sha256 of written bytes>), 2 refused.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const bad = (m) => { throw new Error(m); };

export function mergeOwnerMaps(marketplace, providerOnly) {
  if (!isObj(marketplace) || !isObj(marketplace.models)) bad('marketplace map lacks models object');
  if (!isObj(providerOnly) || !isObj(providerOnly.models)) bad('provider-only file lacks models object');
  const pKeys = Object.keys(providerOnly.models);
  if (pKeys.length === 0) bad('no provider rows to merge');
  const usedTables = new Set();
  for (const [k, v] of Object.entries(marketplace.models)) usedTables.add(isObj(v) && typeof v.table === 'string' ? v.table : k);
  const unmanaged = marketplace.unmanagedTables;
  if (unmanaged !== undefined) {
    if (!isObj(unmanaged) || !Array.isArray(unmanaged.tables)) bad('marketplace unmanagedTables malformed');
    for (const t of unmanaged.tables) usedTables.add(t);
  }
  const models = { ...marketplace.models };
  for (const k of pKeys.slice().sort()) {
    const row = providerOnly.models[k];
    if (!IDENT.test(k)) bad(`model identifier invalid: ${JSON.stringify(k).slice(0, 40)}`);
    if (!isObj(row)) bad(`provider entry ${k} is not an object`);
    if (row.db !== 'PROVIDER') bad(`provider entry ${k} must have db PROVIDER`);
    const table = row.table === undefined ? k : row.table;
    if (typeof table !== 'string' || !IDENT.test(table)) bad(`table identifier invalid for ${k}`);
    if (Object.hasOwn(marketplace.models, k)) bad(`model collision: ${k}`);
    if (usedTables.has(table)) bad(`table collision: ${table}`);
    usedTables.add(table);
    models[k] = row;
  }
  const out = { ...marketplace, models: Object.fromEntries(Object.keys(models).sort().map((k) => [k, models[k]])) };
  return out;
}

function readJson(p, label) {
  let t; try { t = readFileSync(p, 'utf8'); } catch { bad(`cannot read ${label}`); }
  try { return JSON.parse(t); } catch { bad(`${label} is not valid JSON`); }
}

export function run(argv, io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  try {
    const o = {};
    for (let i = 0; i < argv.length; i++) {
      const a = argv[i];
      if (!['--marketplace-map', '--provider-only', '--out'].includes(a)) bad(`unknown option ${a}`);
      const v = argv[++i]; if (!v || v.startsWith('--')) bad(`${a} needs a value`);
      o[a] = v;
    }
    for (const r of ['--marketplace-map', '--provider-only', '--out']) if (!o[r]) bad(`missing ${r}`);
    const out = resolve(o['--out']);
    if (out === resolve(o['--marketplace-map']) || out === resolve(o['--provider-only'])) bad('--out must not overwrite an input file');
    if (existsSync(out)) bad('--out already exists; refusing to overwrite');
    const merged = mergeOwnerMaps(readJson(o['--marketplace-map'], 'marketplace map'), readJson(o['--provider-only'], 'provider-only file'));
    const text = `${JSON.stringify(merged, null, 2)}\n`;
    writeFileSync(out, text, { flag: 'wx' });
    io.out(`tableMapSha256=${createHash('sha256').update(text).digest('hex')} models=${Object.keys(merged.models).length}\n`);
    return 0;
  } catch (e) { io.err(`c05-merge-owner-map: ${e.message}\n`); return 2; }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = run(process.argv.slice(2));
