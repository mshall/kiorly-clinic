#!/usr/bin/env node
// Counts-only read helper for designated-TEST verification (gap R11: conditions C1, C5 and the schema check need a read path).
// Offline and fail closed. The tool NEVER opens a connection: it takes either an injected query runner (`collect(run, target)`, the caller owns
// the connection) or an `--input` JSON file of already-collected query output `{ target, queries: [{ sql, rows }] }`.
//
// Only a fixed allowlist of count and metadata queries is accepted (exact text match): table names, column names and types, constraint names,
// and one `SELECT COUNT(*) AS n FROM "<identifier>"` per table. Any other text (other SQL, stacked statements, comments) is refused. It never
// reads row contents. It refuses: an empty input or result, duplicate tables or queries, a result with an unexpected key or a value longer than a
// count or identifier (row-level data), a negative or non-integer count, a count missing for a listed table (column, table and constraint names are schema identifiers, accepted when they match the strict identifier pattern; guards are on values and query text), and a target label that is not a plain label.
//
// Output: deterministic evidence `kiorly-counts-only-evidence/1` (no clock, sorted) with a sha256 digest and the target label. The console
// prints only the target, the digest and `table=count` pairs. Usage: node scripts/separation/counts-only-read.mjs --input in.json [--out new.json]
// Exit: 0 evidence built, 1 refused (nothing written), 2 usage. `--out` never overwrites an existing file.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { SCHEMA, TOOL, SQL, MAX_TABLES, MAX_INPUT_BYTES, sha256Hex, countSql, buildEvidence, collect } from '../../infra/lambda/demo-seed/counts-allowlist.mjs';
export { SCHEMA, TOOL, SQL, MAX_TABLES, MAX_INPUT_BYTES, sha256Hex, countSql, buildEvidence, collect };

export function main(argv, io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i];
    if (!['--input', '--out'].includes(k) || argv[i + 1] === undefined || k in args) { io.err('usage: counts-only-read.mjs --input in.json [--out new.json]\n'); return 2; }
    args[k] = argv[i + 1];
  }
  if (!args['--input']) { io.err('usage: counts-only-read.mjs --input in.json [--out new.json]\n'); return 2; }
  let input;
  try { if (statSync(args['--input']).size > MAX_INPUT_BYTES) { io.err('REFUSED: input too large\n'); return 1; } } catch { io.err('REFUSED: input unreadable or not JSON\n'); return 1; }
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
