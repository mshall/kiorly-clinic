#!/usr/bin/env node
// AH-C2 head registration chain (Q-476, coordinator ruling R1 of 28 Dec 2026, `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`).
// FIXTURE_TESTED only; nothing here is VERIFIED against the real four repositories.
//
// Rule (Clinic only): a later Clinic head T counts as "the candidate has not moved" only if (a) the registered candidate H0 is
// an ancestor of T, (b) every path in `git diff --name-only H0..T` is under `_docs/`, (c) the manifest at T and at H0, with
// `candidate.repos.*.sha` and every `rows[*].evidence` and `c15Prerequisites[*].evidence` removed, is canonical-JSON sha256 equal. The other repos stay strict.
//
// Two halves: this script (reads git, writes a chain JSON to stdout, a reviewer can re-run it with --verify) and the pure
// functions below, which the OFFLINE verifier (`ah-c2-verify.mjs --registration-chain file`) uses without spawning anything.
// No network, no gh, nothing is written except by shell redirect of the operator.
//
// Usage: node ah-c2-registration-chain.mjs --repo-dir <clinic checkout> --h0 <sha> --head <sha> [--manifest-path <path in repo>]
//        node ah-c2-registration-chain.mjs --repo-dir <clinic checkout> --verify chain.json
// Exit: 0 rule holds, 1 rule does not hold (the facts are still printed), 2 bad input.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CHAIN_VERSION = 'ah-c2-registration-chain/1';
export const DEFAULT_MANIFEST_PATH = '_docs/separation/ah-c2-manifest.json';
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Canonical JSON: sorted keys, no whitespace. Numbers, strings, booleans, null, arrays and objects only.
export function canonicalJson(v) {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

// The manifest with exactly the two registration fields removed: candidate.repos.*.sha and rows[*].evidence.
export function manifestSkeleton(manifest) {
  const m = JSON.parse(JSON.stringify(manifest));
  if (isObj(m.candidate?.repos)) for (const r of Object.values(m.candidate.repos)) if (isObj(r)) delete r.sha;
  if (Array.isArray(m.rows)) for (const row of m.rows) if (isObj(row)) delete row.evidence;
  // SEP-N7-H0 Option 2: the N7 C15-prerequisite evidence ref is registered after H0 like row evidence; its requirement text stays in the skeleton.
  if (Array.isArray(m.c15Prerequisites)) for (const p of m.c15Prerequisites) if (isObj(p)) delete p.evidence;
  return m;
}
export const skeletonSha256 = (manifest) => createHash('sha256').update(canonicalJson(manifestSkeleton(manifest))).digest('hex');

// A path is a docs path only if it is relative, normalised, and starts with `_docs/`. No traversal, no backslash, no look-alike prefix.
export function isDocsPath(p) {
  if (typeof p !== 'string' || p.length === 0 || p.includes('\\') || p.includes('\0')) return false;
  if (p.startsWith('/')) return false;
  const parts = p.split('/');
  if (parts.some((s) => s === '..' || s === '.' || s === '')) return false;
  return parts[0] === '_docs' && parts.length >= 2;
}

// ---- R1 point 2(d): the verifier input set (extension agnostic after N1; scripts outside `_docs/separation/` are no longer inputs by extension, ruling G-narrowing). Any changed path in it refuses the descendant,
// except the manifest, which point 2(c) governs. Reason code R1_INPUT_PATH_CHANGED.
export const R1_REASON = 'R1_INPUT_PATH_CHANGED';
// ---- R1 note N2: an existing mailbox file may not be modified or deleted between H0 and T (additions only).
export const R1_MAILBOX_REASON = 'R1_MAILBOX_RECORD_MUTATED';
export const MAILBOX_PREFIX = '_docs/agent-mailbox/';
export const INPUT_EXACT = Object.freeze([
  '_docs/separation/ah-c2-c14-declared.json',
  '_docs/separation/ah-c2-c14-declared-guards.json',
  '_docs/separation/AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md',
  '_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md',
]);
// R1 point 2(d) catch-all: every file under `_docs/separation/` (tools, declared, criteria, evidence area), extension agnostic.
export const INPUT_PREFIXES = Object.freeze(['_docs/separation/']);
const DOCS_TOKEN = /_docs\/[^\s'"`,;:()<>|&=\\]+/g;
const normDocs = (p) => (typeof p === 'string' ? p.replace(/^\.\//, '') : p);
const evidenceDir = (manifestPath) => manifestPath.split('/').slice(0, -1).join('/');

// `_docs/` paths an evidence record names as inputs: every `_docs/...` token of `command`, and every `inputs` entry (string, or an
// object's file/path). Whatever the extension.
export function namedInputsOf(record) {
  const out = new Set();
  if (!isObj(record)) return [];
  if (typeof record.command === 'string') for (const m of record.command.matchAll(DOCS_TOKEN)) out.add(m[0].replace(/[.,]+$/, ''));
  const ins = Array.isArray(record.inputs) ? record.inputs : record.inputs === undefined ? [] : [record.inputs];
  for (const i of ins) {
    const v = typeof i === 'string' ? i : isObj(i) ? (i.file ?? i.path) : undefined;
    if (typeof v === 'string' && v.length > 0) out.add(normDocs(v));
  }
  return [...out].sort();
}

// Pure: which changed paths are in the verifier input set? `inputSet` carries the facts read at H0 (and at the head):
// evidenceFiles (manifest-referenced evidence files at H0, repo-relative) and namedInputs (paths named by evidence records).
export function inputPathHits(changedPaths, inputSet) {
  const ev = new Set(inputSet.evidenceFiles.map(normDocs));
  const named = new Set(inputSet.namedInputs.map(normDocs));
  const added = new Set((inputSet.addedEvidenceFiles ?? []).map(normDocs));
  return changedPaths.filter((p) => {
    if (p === DEFAULT_MANIFEST_PATH) return false; // governed by point 2(c), the skeleton hash
    if (added.has(p)) return false; // ruling 2(d): a NEW evidence file the head manifest references from rows[*].evidence (added, not modified)
    return INPUT_EXACT.includes(p) || INPUT_PREFIXES.some((x) => p.startsWith(x)) || ev.has(p) || named.has(p);
  });
}

// Pure check of a chain's own claims (the offline half). `ok:false` carries the first reason.
export function chainOk(chain) {
  const no = (message) => ({ ok: false, message });
  if (!isObj(chain)) return no('chain must be an object');
  if (chain.version !== CHAIN_VERSION) return no(`chain version must be ${CHAIN_VERSION}`);
  if (chain.repo !== 'clinic') return no('chain repo must be clinic (the other repos stay strict)');
  if (!HEX40.test(chain.h0 ?? '') || !HEX40.test(chain.head ?? '')) return no('chain h0 and head must be 40 hex');
  if (chain.ancestor !== true) return no('H0 is not an ancestor of the head');
  if (!Array.isArray(chain.changedPaths) || !chain.changedPaths.every((p) => typeof p === 'string')) return no('changedPaths must be a string array');
  const outside = chain.changedPaths.filter((p) => !isDocsPath(p));
  if (outside.length > 0) return no(`path(s) outside _docs/: ${outside.slice(0, 5).map((p) => JSON.stringify(p)).join(', ')}`);
  // R1 2(d): fail closed without the input facts, and refuse when any changed path is in the verifier input set.
  const ce = chain.changedEntries; const is = chain.inputSet;
  const r1 = (message) => ({ ok: false, reasonCode: R1_REASON, message: `${R1_REASON}: ${message}` });
  if (!Array.isArray(ce) || !ce.every((e) => isObj(e) && typeof e.path === 'string' && typeof e.status === 'string')) return r1('chain has no changedEntries (input set cannot be checked)');
  if (!isObj(is) || !Array.isArray(is.evidenceFiles) || !Array.isArray(is.namedInputs) || ![...is.evidenceFiles, ...is.namedInputs].every((x) => typeof x === 'string')) return r1('chain has no inputSet (input set cannot be checked)');
  const a = [...new Set(ce.map((e) => e.path))].sort(); const b = [...new Set(chain.changedPaths)].sort();
  if (a.length !== b.length || a.some((x, i) => x !== b[i])) return r1('changedEntries and changedPaths disagree');
  const hits = inputPathHits(a, is);
  if (hits.length > 0) return r1(`changed path(s) are verifier inputs: ${hits.slice(0, 5).map((p) => JSON.stringify(p)).join(', ')}`);
  const mutated = ce.filter((e) => e.path.startsWith(MAILBOX_PREFIX) && e.status !== 'A').map((e) => e.path);
  if (mutated.length > 0) return { ok: false, reasonCode: R1_MAILBOX_REASON, message: `${R1_MAILBOX_REASON}: existing mailbox file(s) modified or deleted: ${mutated.slice(0, 5).map((p) => JSON.stringify(p)).join(', ')}` };
  const s = chain.skeletonSha256;
  if (!isObj(s) || !HEX64.test(s.h0 ?? '') || !HEX64.test(s.head ?? '')) return no('skeletonSha256.h0 and .head must be 64 hex');
  if (s.h0 !== s.head) return no('manifest skeleton differs between H0 and the head (a threshold, kind, environment, repo list, verifier requirement, founder gate or policy changed)');
  return { ok: true, message: 'registration-only descendant' };
}

// Offline verifier hook: does this chain justify accepting `remoteHead` as the unmoved Clinic candidate `candidateSha`?
export function clinicDescendantAccepted({ chain, candidateSha, remoteHead, manifest }) {
  const r = chainOk(chain);
  if (!r.ok) return r;
  if (chain.h0 !== candidateSha) return { ok: false, message: 'chain h0 is not the registered Clinic candidate' };
  if (chain.head !== remoteHead) return { ok: false, message: 'chain head is not the current Clinic remote head' };
  if (chain.skeletonSha256.h0 !== skeletonSha256(manifest)) return { ok: false, message: 'chain skeleton is not the skeleton of the manifest in use' };
  return { ok: true, message: r.message };
}

// ---------------------------------------------------------------- git half
// Scrubbed environment for every git subprocess of the collector and this chain: only PATH and HOME plus GIT_NO_REPLACE_OBJECTS, so a
// parent GIT_DIR, GIT_WORK_TREE, GIT_SHALLOW_FILE, GIT_GRAFT_FILE, GIT_REPLACE_REF_BASE, GIT_ALTERNATE_OBJECT_DIRECTORIES,
// GIT_OBJECT_DIRECTORY or GIT_CONFIG* variable cannot redirect or rewrite what `-C <dir>` reads.
export const scrubbedGitEnv = () => ({ PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', GIT_NO_REPLACE_OBJECTS: '1' });
function git(repoDir, args, { allowFail = false } = {}) {
  try { return execFileSync('git', ['-C', repoDir, ...args], { encoding: 'buffer', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024, env: scrubbedGitEnv() }); }
  catch (e) { if (allowFail) return null; throw new Error(`git ${args.join(' ')} failed: ${String(e.stderr ?? e.message).trim()}`); }
}
function blobAt(repoDir, sha, path) { const o = git(repoDir, ['show', `${sha}:${path}`], { allowFail: true }); return o === null ? null : o.toString('utf8'); }
function manifestAt(repoDir, sha, manifestPath) {
  const out = git(repoDir, ['show', `${sha}:${manifestPath}`]);
  return JSON.parse(out.toString('utf8'));
}

export function buildChain({ repoDir, h0, head, manifestPath = DEFAULT_MANIFEST_PATH }) {
  if (!HEX40.test(h0 ?? '') || !HEX40.test(head ?? '')) throw new Error('h0 and head must be 40 hex');
  const ancestor = git(repoDir, ['merge-base', '--is-ancestor', h0, head], { allowFail: true }) !== null;
  // --no-renames lists both sides of a rename; NUL separated so spaces and newlines in names survive.
  const raw = git(repoDir, ['diff', '--name-only', '--no-renames', '-z', `${h0}..${head}`]).toString('utf8');
  const changedPaths = raw.split('\0').filter((p) => p.length > 0);
  const ns = git(repoDir, ['diff', '--name-status', '--no-renames', '-z', `${h0}..${head}`]).toString('utf8').split('\0').filter((p) => p.length > 0);
  const changedEntries = [];
  for (let i = 0; i + 1 < ns.length; i += 2) changedEntries.push({ status: ns[i], path: ns[i + 1] });
  const m0 = manifestAt(repoDir, h0, manifestPath); const m1 = manifestAt(repoDir, head, manifestPath);
  const dir = evidenceDir(manifestPath);
  const refsOf = (m) => [...(Array.isArray(m.rows) ? m.rows.flatMap((r) => (Array.isArray(r?.evidence) ? r.evidence : [])) : []), ...(Array.isArray(m.c15Prerequisites) ? m.c15Prerequisites.flatMap((r) => (Array.isArray(r?.evidence) ? r.evidence : [])) : [])].map((e) => e?.file).filter((f) => typeof f === 'string').map((f) => posix.normalize(`${dir}/${f}`));
  const evidenceFiles = [...new Set(refsOf(m0))].sort();
  const named = new Set();
  for (const [sha, files] of [[h0, evidenceFiles], [head, [...new Set(refsOf(m1))]]]) {
    for (const f of files) {
      const body = blobAt(repoDir, sha, f);
      if (body === null) continue;
      let rec; try { rec = JSON.parse(body); } catch { continue; }
      for (const n of namedInputsOf(rec)) named.add(n);
    }
  }
  const headRefs = new Set(refsOf(m1));
  const addedEvidenceFiles = changedEntries.filter((e) => e.status === 'A' && headRefs.has(e.path)).map((e) => e.path).sort();
  return {
    version: CHAIN_VERSION, repo: 'clinic', h0, head, ancestor, changedPaths, changedEntries,
    inputSet: { evidenceFiles, namedInputs: [...named].sort(), addedEvidenceFiles },
    skeletonSha256: { h0: skeletonSha256(manifestAt(repoDir, h0, manifestPath)), head: skeletonSha256(manifestAt(repoDir, head, manifestPath)) },
  };
}

const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
function sortedForCompare(c) {
  return { ...c, changedPaths: Array.isArray(c.changedPaths) ? [...c.changedPaths].sort() : c.changedPaths,
    changedEntries: Array.isArray(c.changedEntries) ? [...c.changedEntries].sort(byPath) : c.changedEntries };
}
// Re-derive from git and compare with a stored chain file. Any difference is a refusal.
export function verifyChainFile({ repoDir, chain, manifestPath = DEFAULT_MANIFEST_PATH }) {
  if (!isObj(chain)) return { ok: false, message: 'chain must be an object' };
  let fresh;
  try { fresh = buildChain({ repoDir, h0: chain.h0, head: chain.head, manifestPath }); } catch (e) { return { ok: false, message: e.message }; }
  if (canonicalJson(sortedForCompare(fresh)) !== canonicalJson(sortedForCompare(chain))) {
    return { ok: false, message: 'stored chain differs from the chain re-derived from git' };
  }
  return chainOk(fresh);
}

function arg(name, argv) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; }
export function main(argv = process.argv.slice(2)) {
  const repoDir = arg('--repo-dir', argv);
  if (!repoDir) { console.error('--repo-dir is required'); return 2; }
  const manifestPath = arg('--manifest-path', argv) ?? DEFAULT_MANIFEST_PATH;
  try {
    const vf = arg('--verify', argv);
    if (vf) {
      const r = verifyChainFile({ repoDir: resolve(repoDir), chain: JSON.parse(readFileSync(resolve(vf), 'utf8')), manifestPath });
      console.log(`${r.ok ? 'OK' : 'REFUSED'}: ${r.message}`);
      return r.ok ? 0 : 1;
    }
    const chain = buildChain({ repoDir: resolve(repoDir), h0: arg('--h0', argv), head: arg('--head', argv), manifestPath });
    console.log(JSON.stringify(chain, null, 2));
    const r = chainOk(chain);
    if (!r.ok) console.error(`REFUSED: ${r.message}`);
    return r.ok ? 0 : 1;
  } catch (e) { console.error(`error: ${e.message}`); return 2; }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
