#!/usr/bin/env node
// Copies (or verifies) the guard bundle into another repo at scripts/launch-block/.
// The bundle is: launch-guard.mjs, launch-eval.mjs, launch-manifest.schema.json, guard-policy.json, live-evidence.mjs (routine-LIVE evidence builder).
//   node sync-block.mjs --to <repo-dir>      write the bundle
//   node sync-block.mjs --check <repo-dir>   exit 1 if any file differs (drift) or is missing
import { copyFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export const FILES = ['launch-guard.mjs', 'launch-eval.mjs', 'launch-manifest.schema.json', 'guard-policy.json', 'live-evidence.mjs'];
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sum = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
export function check(repoDir) {
  const dest = join(repoDir, 'scripts', 'launch-block');
  return FILES.map((f) => ({ file: f, ok: existsSync(join(dest, f)) && sum(join(dest, f)) === sum(join(SRC, f)) }));
}
export function write(repoDir) {
  const dest = join(repoDir, 'scripts', 'launch-block'); mkdirSync(dest, { recursive: true });
  for (const f of FILES) copyFileSync(join(SRC, f), join(dest, f));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  if (a[0] === '--to' && a[1]) { write(a[1]); console.log(`bundle written to ${a[1]}/scripts/launch-block`); }
  else if (a[0] === '--check' && a[1]) { const r = check(a[1]); for (const x of r) console.log(`${x.ok ? 'ok   ' : 'DRIFT'} ${x.file}`); process.exit(r.every((x) => x.ok) ? 0 : 1); }
  else { console.error('usage: --to <repo> | --check <repo>'); process.exit(2); }
}
