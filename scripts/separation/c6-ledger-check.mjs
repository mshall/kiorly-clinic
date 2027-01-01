#!/usr/bin/env node
// C6 offline ledger checker (H3 candidate). Compares verbatim `_prisma_migrations` rows pasted from an operator read
// against sha256(migration.sql) of the pinned migration tree. Offline: no network, no AWS, no database, no spawn.
// It takes no password and no connection string. Fail closed: an empty or short ledger FAILS (an empty ledger must never
// report PASS, because "every row matches" is vacuously true).
//
// Input JSON: { "databases": { "<name>": {
//     "rows": "name|checksum|finished_at|rolled_back_at\n..." | ["name|checksum|finished_at|rolled_back_at", ...],
//     "tree": "<dir of migration directories, each with migration.sql>"   (relative to the input file)
//        or "expected": ["name|sha256", ...],
//     "expectRows": <int>, "notValid": <int> } } }
// Flags override the file: --expect-rows db=N (repeatable), --not-valid db=N (repeatable) or --not-valid N (all databases).
// Usage: node c6-ledger-check.mjs <input.json> [--expect-rows db=N]... [--not-valid db=N|N]... [--json]
// Exit: 0 all gates pass, 1 a gate fails, 2 malformed input.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, lstatSync, realpathSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export class InputError extends Error {}
const HEX64 = /^[0-9a-f]{64}$/;
const isTimestamp = (v) => {
  const m = TIMESTAMP.exec(v);
  if (!m) return false;
  if (OFFSET_MAX.test(v)) return false;
  const y = Number(v.slice(0, 4)), mo = Number(v.slice(5, 7)), d = Number(v.slice(8, 10));
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
};
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// finished_at must look like a date-time (ledger.read ISO, or a psql timestamptz paste); anything else is unfinished.
const TIMESTAMP = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[T ]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-](0\d|1[0-4])(:?[0-5]\d)?)?$/;
// Offsets: hours 00-14, minutes 00-59, and +-14 only with minutes 00 (max real offset is +-14:00).
const OFFSET_MAX = /[+-]14:?[0-5][1-9]$|[+-]14:?[1-5]0$/;
const isCount = (v) => Number.isInteger(v) && v >= 0;
export const sha256Hex = (buf) => createHash('sha256').update(buf).digest('hex');

export function parseRows(rows) {
  const lines = Array.isArray(rows) ? rows : typeof rows === 'string' ? rows.split(/\r?\n/) : null;
  if (!lines) throw new InputError('rows must be a string or an array of strings');
  const out = [];
  for (const raw of lines) {
    if (typeof raw !== 'string') throw new InputError('rows entries must be strings');
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const f = line.split('|').map((x) => x.trim());
    if (f.length !== 4 || f[0] === '') throw new InputError(`row needs exactly 4 fields name|checksum|finished_at|rolled_back_at: ${line.slice(0, 80)}`);
    out.push({ name: f[0], checksum: f[1].toLowerCase(), finishedAt: f[2], rolledBackAt: f[3] });
  }
  return out;
}

export function parseExpectedPairs(pairs) {
  if (!Array.isArray(pairs)) throw new InputError('expected must be an array of "name|sha256"');
  const map = new Map();
  for (const p of pairs) {
    const f = typeof p === 'string' ? p.trim().split('|').map((x) => x.trim()) : [];
    if (f.length !== 2 || f[0] === '' || !HEX64.test(f[1].toLowerCase())) throw new InputError(`bad expected pair: ${String(p).slice(0, 80)}`);
    if (map.has(f[0])) throw new InputError(`duplicate expected name: ${f[0]}`);
    map.set(f[0], f[1].toLowerCase());
  }
  return map;
}

export function readTree(dir) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new InputError(`tree is not a directory: ${dir}`);
  // Scope: only the final path component is refused; a symlinked ancestor (for example macOS /tmp) is accepted.
  if (lstatSync(dir).isSymbolicLink()) throw new InputError(`tree root is a symlink: ${dir}`);
  const map = new Map();
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isSymbolicLink()) throw new InputError(`symlink in migration tree: ${e.name}`);
    if (!e.isDirectory()) continue;
    const f = join(dir, e.name, 'migration.sql');
    if (!existsSync(f)) throw new InputError(`migration directory without migration.sql: ${e.name}`);
    try {
      if (!lstatSync(f).isFile()) throw new InputError(`migration.sql is not a regular file: ${e.name}`);
      map.set(e.name, sha256Hex(readFileSync(f)));
    } catch (x) { if (x instanceof InputError) throw x; throw new InputError(`cannot read ${e.name}/migration.sql: ${x.code ?? x.name}`); }
  }
  return map;
}

// Pure check for one database. `expected` is Map(name -> sha256). Returns metrics and a list of failure reasons.
export function checkDatabase({ rows, expected, expectRows, notValid }) {
  const fails = [];
  const seen = new Set();
  let duplicates = 0, unknown = 0, mismatches = 0, unfinished = 0;
  for (const r of rows) {
    if (seen.has(r.name)) { duplicates++; continue; }
    seen.add(r.name);
    if (!isTimestamp(r.finishedAt) || r.rolledBackAt !== '') unfinished++;
    const want = expected.get(r.name);
    if (want === undefined) { unknown++; continue; }
    if (!HEX64.test(r.checksum) || r.checksum !== want) mismatches++;
  }
  const missing = [...expected.keys()].filter((n) => !seen.has(n)).length;
  const ledgerRows = rows.length;
  if (ledgerRows === 0) fails.push('ledger is empty');
  if (ledgerRows !== expectRows) fails.push(`ledger_rows ${ledgerRows} != expected ${expectRows}`);
  if (expected.size !== expectRows) fails.push(`tree has ${expected.size} directories, expected ${expectRows}`);
  if (duplicates > 0) fails.push(`${duplicates} duplicate name(s)`);
  if (unknown > 0) fails.push(`${unknown} row(s) not in the tree`);
  if (missing > 0) fails.push(`${missing} tree directory(ies) have no ledger row`);
  if (unfinished > 0) fails.push(`${unfinished} unfinished or rolled-back row(s)`);
  if (mismatches > 0) fails.push(`${mismatches} checksum mismatch(es)`);
  if (notValid !== 0) fails.push(`not_valid ${notValid} != 0`);
  // dirs_per_database: 1 only when exactly this tree explains the whole, non-empty ledger.
  const explained = ledgerRows > 0 && duplicates === 0 && unknown === 0 && mismatches === 0;
  return { metrics: { ledger_rows: ledgerRows, unfinished, checksum_mismatches: mismatches + unknown + duplicates, not_valid: notValid, dirs_per_database: explained ? 1 : null }, fails, pass: fails.length === 0 };
}

export function parseFlags(argv) {
  const f = { file: null, expectRows: new Map(), notValid: new Map(), notValidAll: null, json: false };
  const kv = (s, flag) => { const m = /^([^=\s]+)=(\d+)$/.exec(s ?? ''); if (!m) throw new InputError(`${flag} needs db=N`); return [m[1], Number(m[2])]; };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') f.json = true;
    else if (a === '--expect-rows') { const [k, v] = kv(argv[++i], a); f.expectRows.set(k, v); }
    else if (a === '--not-valid') {
      const v = argv[++i];
      if (/^\d+$/.test(v ?? '')) f.notValidAll = Number(v); else { const [k, n] = kv(v, a); f.notValid.set(k, n); }
    } else if (a.startsWith('--')) throw new InputError(`unknown flag ${a}`);
    else if (f.file === null) f.file = a;
    else throw new InputError('only one input file');
  }
  if (!f.file) throw new InputError('input file required');
  return f;
}

export function runCheck(input, baseDir, flags = { expectRows: new Map(), notValid: new Map(), notValidAll: null }) {
  if (!isObj(input) || !isObj(input.databases) || Object.keys(input.databases).length === 0) throw new InputError('databases object required');
  const names = new Set(Object.keys(input.databases));
  for (const k of [...flags.expectRows.keys(), ...flags.notValid.keys()]) if (!names.has(k)) throw new InputError(`flag names unknown database ${k}`);
  const result = {};
  for (const [name, db] of Object.entries(input.databases)) {
    if (!isObj(db)) throw new InputError(`${name}: must be an object`);
    if (!('rows' in db)) throw new InputError(`${name}: rows required`);
    const rows = parseRows(db.rows);
    if ((db.tree === undefined) === (db.expected === undefined)) throw new InputError(`${name}: give exactly one of tree or expected`);
    const expected = db.tree !== undefined ? (typeof db.tree === 'string' ? readTree(resolve(baseDir, db.tree)) : (() => { throw new InputError(`${name}: tree must be a path`); })()) : parseExpectedPairs(db.expected);
    const expectRows = flags.expectRows.get(name) ?? db.expectRows;
    const notValid = flags.notValid.get(name) ?? flags.notValidAll ?? db.notValid;
    if (!isCount(expectRows)) throw new InputError(`${name}: expectRows required (non-negative integer)`);
    if (!isCount(notValid)) throw new InputError(`${name}: not_valid count required (non-negative integer)`);
    result[name] = checkDatabase({ rows, expected, expectRows, notValid });
  }
  return { pass: Object.values(result).every((r) => r.pass), databases: result };
}

export function main(argv, out = console.log, err = console.error) {
  let res;
  try {
    const flags = parseFlags(argv);
    let input;
    try { input = JSON.parse(readFileSync(flags.file, 'utf8')); } catch (e) { throw new InputError(`cannot read input JSON: ${e.code ?? e.name}`); }
    res = runCheck(input, dirname(resolve(flags.file)), flags);
    if (flags.json) out(JSON.stringify(res, null, 2));
    else {
      for (const [n, r] of Object.entries(res.databases)) {
        out(`${n}: ${Object.entries(r.metrics).map(([k, v]) => `${k}=${v}`).join(' ')} ${r.pass ? 'PASS' : 'FAIL'}`);
        for (const x of r.fails) out(`  - ${x}`);
      }
      out(res.pass ? 'C6 LEDGER CHECK: PASS' : 'C6 LEDGER CHECK: FAIL');
    }
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    err(`c6-ledger-check: malformed input: ${e.message}`);
    return 2;
  }
  return res.pass ? 0 : 1;
}

// CLI guard compares real paths so a symlinked invocation still runs main.
const isCli = () => {
  if (!process.argv[1]) return false;
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]); } catch { return import.meta.url === pathToFileURL(process.argv[1]).href; }
};
if (isCli()) process.exitCode = main(process.argv.slice(2));
