#!/usr/bin/env node
// Computes the candidate fingerprints (contracts, flags, config, migrations, infrastructure) used for STALE detection.
// Content-addressed from git: sha256 over sorted "repo:path:blobSha" lines of `git ls-tree -r <sha>`, filtered by the
// heuristic path rules below. Any change to a matching file in any candidate repo changes the fingerprint.
//   node fingerprint.mjs --repo kiorly-clinic=/path/to/clone@<sha> [--repo ...] [--json]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RULES = {
  contracts: /(^|\/)(contracts?|openapi|schemas?)\/|openapi[^/]*\.json$|\.schema\.json$/,
  flags: /flags?[-_.a-z]*(catalog|catalogue|registry|definitions)[^/]*\.(json|ts|mjs)$|(^|\/)feature-flags?\//i,
  config: /(^|\/)(\.env\.example|env\.example)$|(^|\/)config\/[^/]+\.(json|ya?ml)$/,
  migrations: /(^|\/)(prisma\/migrations|migrations)\//,
  infrastructure: /^infra\/|(^|\/)\.github\/workflows\/|(^|\/)docker-compose[^/]*\.ya?ml$|(^|\/)Dockerfile[^/]*$/,
};
export function lsTree(dir, sha) {
  const r = spawnSync('git', ['-C', dir, 'ls-tree', '-r', sha], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ls-tree failed for ${dir}@${sha}: ${r.stderr.trim()}`);
  return r.stdout.split('\n').filter(Boolean).map((l) => { const m = /^\d+ blob ([0-9a-f]+)\t(.*)$/.exec(l); return m ? { blob: m[1], path: m[2] } : null; }).filter(Boolean);
}
// entries: [{name, files: [{blob, path}]}]; the same hashing as fingerprints(), for trees read from the GitHub API.
export function fingerprintsFromEntries(entries) {
  const lines = Object.fromEntries(Object.keys(RULES).map((k) => [k, []]));
  for (const r of entries) for (const f of r.files) for (const [k, re] of Object.entries(RULES)) if (re.test(f.path)) lines[k].push(`${r.name}:${f.path}:${f.blob}`);
  return Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, `sha256:${createHash('sha256').update(v.sort().join('\n')).digest('hex')}`]));
}
export function fingerprints(repos) { // repos: [{name, dir, sha}]
  return fingerprintsFromEntries(repos.map((r) => ({ name: r.name, files: lsTree(r.dir, r.sha) })));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), repos = [];
  for (let i = 0; i < a.length; i++) if (a[i] === '--repo') { const m = /^([^=]+)=(.+)@([0-9a-f]{7,40})$/.exec(a[++i] ?? ''); if (!m) { console.error('bad --repo (name=dir@sha)'); process.exit(2); } repos.push({ name: m[1], dir: m[2], sha: m[3] }); }
  if (!repos.length) { console.error('no --repo given'); process.exit(2); }
  console.log(JSON.stringify(fingerprints(repos), null, 2));
}
