#!/usr/bin/env node
// C7 (AH-C2 criterion 7) for Clinic: `prisma migrate diff` gate. Clinic equivalent of the Provider scripts/migrate-diff-gate.mjs.
//
// Compares the migrated database (migration ledger applied) with apps/api/prisma/schema.prisma and fails unless every difference statement is documented, one by one, in
// scripts/separation/clinic-migrate-diff-exceptions.json (exact normalised statement + sha256 + owner + reason + removal + expiry). Fails closed on:
// an undocumented statement, a stale entry (documented but no longer reported), a duplicate, a hash that does not match its statement, an expired entry or list, a count
// assertion mismatch, an entry count above CEILING, a list that differs from PINNED_LIST_DIGEST, an empty or unreadable diff, a failed prisma run.
// No ignore flag, no pattern, no wildcard: exact statements only. The list may only shrink (CEILING, digest).
//
//   DATABASE_URL=<migrated scratch db> node scripts/separation/clinic-migrate-diff-gate.mjs     runs `prisma migrate diff` in apps/api and judges it
//   node scripts/separation/clinic-migrate-diff-gate.mjs --diff-file <f>                          judges a saved diff script (offline tests)
//   options: --exceptions <file>  --today YYYY-MM-DD (tests only; default is the UTC date)
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  return { ok: errors.length === 0, errors, matched: errors.length === 0 ? byHash.size : 0, undocumented: errors.filter((x) => x.startsWith('undocumented')).length };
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

function main() {
  const excPath = arg('--exceptions') || path.join(HERE, 'clinic-migrate-diff-exceptions.json');
  const today = arg('--today') || new Date().toISOString().slice(0, 10);
  const diffFile = arg('--diff-file');
  let diffText;
  if (diffFile) { try { diffText = fs.readFileSync(diffFile, 'utf8'); } catch (err) { fail([`cannot read ${diffFile}: ${err.message}`]); } }
  else { try { diffText = obtainDiff(); } catch (err) { fail([err.message]); } }
  let raw;
  try { raw = fs.readFileSync(excPath, 'utf8'); } catch (err) { fail([`cannot read ${excPath}: ${err.message}`]); }
  const res = judge(diffText, raw, today);
  if (!res.ok) fail(res.errors);
  console.log(`clinic-migrate-diff-gate: OK, the diff equals the ${res.matched} documented statements and nothing else (undocumented 0, list expires ${JSON.parse(raw).expires}).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
