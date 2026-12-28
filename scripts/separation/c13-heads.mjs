#!/usr/bin/env node
// AH-C2 C13-M7 helper: writes the candidate heads file `restore-evidence.mjs --heads` reads. READS GIT REFS ONLY (`git rev-parse --verify <ref>^{commit}`):
// no fetch, no network, no checkout, no write to any repo. The COORDINATOR chooses the refs; this tool never decides the candidate, it only resolves
// the refs it is given and refuses anything it cannot prove (fail closed, nothing written on any refusal).
// Required repos come from manifest row 13 (`applicableRepos`), not from this file. Unknown, missing or duplicate repos, unresolved refs and
// placeholder shas (forty identical characters) are refused. The output file is created with flag `wx` (never overwritten).
// Usage: node scripts/separation/c13-heads.mjs --spec clinic=<repo dir>:<ref> --spec marketplace=<dir>:<ref> --spec provider-services=<dir>:<ref> --out heads.json [--manifest m.json]
// Exit: 0 written, 1 refused (nothing written), 2 usage error.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const HEX40 = /^[0-9a-f]{40}$/;

export function row13Repos(manifest) {
  const row = Array.isArray(manifest?.rows) ? manifest.rows.find((r) => r.id === 13) : undefined;
  if (!row || !Array.isArray(row.applicableRepos) || row.applicableRepos.length === 0) throw new Error('manifest has no usable row 13');
  return row.applicableRepos;
}

/** Default resolver: git rev-parse only. Returns the 40-hex commit or null. */
export function gitResolve(dir, ref) {
  if (!ref || ref.startsWith('-')) return null;
  const r = spawnSync('git', ['-C', dir, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** specs: [{repo, dir, ref}]. Returns {ok, heads} or {ok:false, refusals[]}. */
export function buildHeads(specs, repos, resolveRef = gitResolve) {
  const refusals = [];
  const refuse = (code, message) => refusals.push({ code, message });
  const seen = new Set();
  const heads = {};
  for (const s of specs) {
    if (!repos.includes(s.repo)) { refuse('UNKNOWN_REPO', `${s.repo} is not a row 13 repo`); continue; }
    if (seen.has(s.repo)) { refuse('DUPLICATE_REPO', `${s.repo} given twice`); continue; }
    seen.add(s.repo);
    const sha = resolveRef(s.dir, s.ref);
    if (typeof sha !== 'string' || !HEX40.test(sha) || /^(.)\1{39}$/.test(sha)) refuse('REF_UNRESOLVED', `${s.repo}: ref "${s.ref}" did not resolve to a commit`);
    else heads[s.repo] = sha;
  }
  for (const r of repos) if (!seen.has(r)) refuse('REPO_MISSING', `no spec for ${r}`);
  return refusals.length ? { ok: false, refusals } : { ok: true, heads: Object.fromEntries(repos.map((r) => [r, heads[r]])) };
}

export function parseSpec(text) {
  const m = /^([a-z0-9-]+)=(.+):([^:]+)$/.exec(text ?? '');
  return m ? { repo: m[1], dir: m[2], ref: m[3] } : null;
}

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }, resolveRef = gitResolve) {
  const specs = [];
  let out; let manifestPath = DEFAULT_MANIFEST;
  for (let i = 0; i < argv.length; i += 2) {
    if (argv[i] === '--spec') { const s = parseSpec(argv[i + 1]); if (!s) { io.err('usage error: --spec must be <repo>=<dir>:<ref>\n'); return 2; } specs.push(s); }
    else if (argv[i] === '--out') out = argv[i + 1];
    else if (argv[i] === '--manifest') manifestPath = argv[i + 1];
    else { io.err(`usage error: unknown argument ${argv[i]}\n`); return 2; }
  }
  if (!out || specs.length === 0) { io.err('usage: c13-heads.mjs --spec <repo>=<dir>:<ref> ... --out heads.json [--manifest m.json]\n'); return 2; }
  let repos;
  try { repos = row13Repos(JSON.parse(readFileSync(resolve(manifestPath), 'utf8'))); } catch (e) { io.err(`usage error: ${e.message}\n`); return 2; }
  const r = buildHeads(specs, repos, resolveRef);
  if (!r.ok) { for (const x of r.refusals) io.err(`REFUSED ${x.code}: ${x.message}\n`); io.err('no heads file written\n'); return 1; }
  try { writeFileSync(resolve(out), `${JSON.stringify(r.heads, null, 2)}\n`, { flag: 'wx' }); } catch (e) { io.err(`refused: cannot create output (${e.code ?? e.message})\n`); return 1; }
  io.out(`wrote heads for ${repos.join(', ')}\nstatus FIXTURE_TESTED tool; the coordinator chose the refs\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
