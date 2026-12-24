#!/usr/bin/env node
// AH-F1 experiment K helper: are the Prisma migrations between two provider commits ADDITIVE ONLY? Read-only (git diff/show), writes nothing.
// Usage: k-migration-check.mjs <git-dir> <old-ref> <new-ref> [migrations-glob-dir (default: auto-detect "*/migrations")]
// Rules: an existing migration file must not be modified, renamed or deleted; an added .sql file must not contain a destructive or old-code-breaking statement.
// Exit: 0 additive only, 1 violations, 2 usage. Evidence label: BUILT (logic FIXTURE_TESTED by k-migration-check.test.mjs).
import { execFileSync } from 'node:child_process';

export const DESTRUCTIVE = [
  [/\bDROP\s+(TABLE|COLUMN|INDEX|CONSTRAINT|TYPE|SCHEMA)\b/i, 'DROP'],
  [/\bRENAME\b/i, 'RENAME'],
  [/\bTRUNCATE\b/i, 'TRUNCATE'],
  [/\bDELETE\s+FROM\b/i, 'DELETE FROM'],
  [/\bALTER\s+COLUMN\b[^;]*\bTYPE\b/i, 'ALTER COLUMN TYPE'],
  [/\bALTER\s+COLUMN\b[^;]*\bSET\s+NOT\s+NULL\b/i, 'SET NOT NULL on an existing column'],
  [{ test: (sql) => sql.split(';').some((st) => /\bADD\s+COLUMN\b/i.test(st) && /\bNOT\s+NULL\b/i.test(st) && !/\bDEFAULT\b/i.test(st)) }, 'ADD COLUMN NOT NULL without DEFAULT (old code cannot insert)'],
];

// entries: [{status:'A'|'M'|'D'|'R', path, content?}]
export function checkMigrations(entries) {
  const violations = [];
  for (const e of entries) {
    if (e.status !== 'A') { violations.push({ path: e.path, why: `existing migration ${e.status === 'M' ? 'modified' : e.status === 'D' ? 'deleted' : 'renamed'}` }); continue; }
    if (!/\.sql$/i.test(e.path)) continue;
    for (const [re, label] of DESTRUCTIVE) if (re.test(e.content ?? '')) violations.push({ path: e.path, why: label });
  }
  return { additive: violations.length === 0, violations, added: entries.filter((e) => e.status === 'A').map((e) => e.path) };
}

function git(dir, ...args) { return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); }

export function collect(dir, oldRef, newRef) {
  const out = git(dir, 'diff', '--name-status', '--no-renames', `${oldRef}..${newRef}`, '--', ':(glob)**/migrations/**');
  return out.split('\n').filter(Boolean).map((l) => {
    const [status, path] = l.split('\t');
    return { status: status[0], path, content: status[0] === 'A' && /\.sql$/i.test(path) ? git(dir, 'show', `${newRef}:${path}`) : undefined };
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, o, n] = process.argv.slice(2);
  if (!dir || !o || !n) { console.error('usage: k-migration-check.mjs <git-dir> <old-ref> <new-ref>'); process.exit(2); }
  const r = checkMigrations(collect(dir, o, n));
  console.log(JSON.stringify({ additive: r.additive, added: r.added.length, violations: r.violations }));
  process.exit(r.additive ? 0 : 1);
}
