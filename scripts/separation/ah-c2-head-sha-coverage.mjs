#!/usr/bin/env node
// Q-497 (AH-C2 criterion 4): owner-app head SHA coverage check, READ-ONLY.
//
// What it does
//  - Reads `_docs/separation/ah-c2-manifest.json` (or --manifest) and an owner-app heads file (--heads): a flat
//    JSON object `{ "clinic": "<40hex>", "marketplace": "<40hex>", "provider-services": "<40hex>",
//    "backend-components": "<40hex>" }`, the same shape as the verifier's --remote-heads file.
//  - Checks that EVERY owner-app head SHA across the four repos appears in the manifest candidate block
//    (`candidate.repos.<repo>.sha`) under the right repo, and that the candidate block carries nothing else:
//      MISSING_SHA  candidate sha is null or the repo key is absent (head SHA missing from the manifest)
//      STALE_SHA    candidate sha is an older head of the same repo (matches no owner-app head)
//      WRONG_REPO   candidate sha equals the owner-app head of another repo
//      EXTRA_SHA    candidate sha for a repo outside the four owner-app repos
//      EXTRA_REPO   extra candidate repo with sha null (never silently ignored)
//      INVALID_SHA  candidate sha is not a 40-hex lowercase commit SHA or is a placeholder
//  - Never writes: no manifest edit, no evidence record, no gate change, no report file, no temp file, no backup.
//    It imports only read-side fs/path/url helpers. It has no child-process, network, clock or database code.
//  - Prints a deterministic Markdown report to stdout. EVERY result is labelled UNVERIFIED: this is a coverage
//    check over recorded SHAs, never a criterion MET verdict, and it never substitutes for `ah-c2-verify.mjs`.
//
// Usage: node scripts/separation/ah-c2-head-sha-coverage.mjs --heads <owner-app-heads.json> [--manifest <path>]
// Exit: 0 COVERED, 1 NOT_COVERED (findings listed in the report), 2 usage error or bad input (nothing claimed).
import { readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCHEMA = 'kiorly-ah-c2-head-sha-coverage/1';
export const TOOL = 'ah-c2-head-sha-coverage/1.0.0';
export const LABEL = 'UNVERIFIED';
// The four owner-app repos of the manifest candidate block, in manifest order (AH_C9_C10_CANDIDATE_HEAD_SET).
export const OWNER_APP_REPOS = Object.freeze(['clinic', 'marketplace', 'provider-services', 'backend-components']);
export const VERDICT_COVERED = 'COVERED';
export const VERDICT_NOT_COVERED = 'NOT_COVERED';
const HEX40 = /^[0-9a-f]{40}$/;
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const USAGE = 'usage: node scripts/separation/ah-c2-head-sha-coverage.mjs --heads <owner-app-heads.json> [--manifest <path>]\n';
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isCommitSha = (v) => typeof v === 'string' && HEX40.test(v) && !/^(.)\1{39}$/.test(v);

/** Validate an owner-app heads object without reading or changing anything. Returns [{code, message}] (empty = valid). */
export function validateHeads(heads) {
  if (!isObj(heads)) return [{ code: 'HEADS_NOT_OBJECT', message: 'owner-app heads must be a JSON object mapping repo to 40-hex SHA' }];
  const errs = [];
  const keys = Object.keys(heads);
  for (const repo of keys) {
    if (!OWNER_APP_REPOS.includes(repo)) errs.push({ code: 'HEADS_UNKNOWN_REPO', message: `${repo} is not one of the four owner-app repos` });
  }
  for (const repo of OWNER_APP_REPOS) {
    if (!Object.prototype.hasOwnProperty.call(heads, repo)) {
      errs.push({ code: 'HEADS_MISSING_REPO', message: `no owner-app head supplied for ${repo}` });
    } else if (!isCommitSha(heads[repo])) {
      errs.push({ code: 'HEADS_INVALID_SHA', message: `${repo}: owner-app head must be a 40-hex lowercase commit SHA, not a placeholder` });
    }
  }
  const seen = new Map();
  for (const repo of OWNER_APP_REPOS) {
    const sha = heads[repo];
    if (!isCommitSha(sha)) continue;
    if (seen.has(sha)) errs.push({ code: 'HEADS_DUPLICATE_SHA', message: `${repo} and ${seen.get(sha)} supply the same owner-app head ${sha}` });
    else seen.set(sha, repo);
  }
  return errs;
}

/**
 * Check that every owner-app head SHA in `heads` appears in the manifest candidate block under the right repo.
 * `heads` must already pass validateHeads; `manifest.candidate.repos` must be an object.
 * Returns { verdict, covered, total, matched, rows, findings }.
 */
export function checkHeadCoverage(manifest, heads) {
  const repos = manifest?.candidate?.repos;
  if (!isObj(repos)) throw new Error('MANIFEST_CANDIDATE_MISSING: manifest has no candidate.repos object');
  const headErrs = validateHeads(heads);
  if (headErrs.length) throw new Error(`INVALID_HEADS: ${headErrs[0].code}`);
  const rows = [];
  const findings = [];
  for (const repo of OWNER_APP_REPOS) {
    const headSha = heads[repo];
    const present = Object.prototype.hasOwnProperty.call(repos, repo);
    const entry = present ? repos[repo] : undefined;
    const hasEntry = present && isObj(entry);
    const manifestSha = hasEntry ? entry.sha : undefined;
    const state = !hasEntry || manifestSha === undefined ? 'absent' : manifestSha === null ? 'null' : 'set';
    let status;
    if (state === 'absent') {
      status = 'MISSING_SHA';
      findings.push({ code: 'MISSING_SHA', repo, headSha, manifestSha: null, message: `candidate.repos.${repo} is absent; owner-app head ${headSha} does not appear in the manifest` });
    } else if (state === 'null') {
      status = 'MISSING_SHA';
      findings.push({ code: 'MISSING_SHA', repo, headSha, manifestSha: null, message: `candidate.repos.${repo}.sha is null; owner-app head ${headSha} does not appear in the manifest` });
    } else if (!isCommitSha(manifestSha)) {
      status = 'INVALID_SHA';
      findings.push({ code: 'INVALID_SHA', repo, headSha, manifestSha, message: `candidate.repos.${repo}.sha is not a 40-hex lowercase commit SHA (or is a placeholder)` });
    } else if (manifestSha === headSha) {
      status = 'OK';
    } else {
      const actualRepo = OWNER_APP_REPOS.find((r) => r !== repo && heads[r] === manifestSha);
      if (actualRepo) {
        status = 'WRONG_REPO';
        findings.push({ code: 'WRONG_REPO', repo, headSha, manifestSha, actualRepo, message: `candidate.repos.${repo}.sha ${manifestSha} equals the owner-app head of ${actualRepo}, not ${repo}` });
      } else {
        status = 'STALE_SHA';
        findings.push({ code: 'STALE_SHA', repo, headSha, manifestSha, message: `candidate.repos.${repo}.sha ${manifestSha} is not the current owner-app head ${headSha} (stale candidate)` });
      }
    }
    rows.push({ repo, headSha, manifestSha: state === 'set' ? manifestSha : null, manifestState: state, status });
  }
  // Extra repos in the manifest candidate block are outside the four owner-app heads: fail closed, never ignore.
  for (const extra of Object.keys(repos)) {
    if (OWNER_APP_REPOS.includes(extra)) continue;
    const entry = repos[extra];
    const manifestSha = isObj(entry) ? entry.sha : undefined;
    if (manifestSha === null || manifestSha === undefined) {
      rows.push({ repo: extra, headSha: null, manifestSha: null, manifestState: manifestSha === null ? 'null' : 'absent', status: 'EXTRA_REPO' });
      findings.push({ code: 'EXTRA_REPO', repo: extra, headSha: null, manifestSha: null, message: `candidate.repos.${extra} has no SHA and is outside the four owner-app repos` });
    } else {
      rows.push({ repo: extra, headSha: null, manifestSha, manifestState: 'set', status: 'EXTRA_SHA' });
      findings.push({ code: 'EXTRA_SHA', repo: extra, headSha: null, manifestSha, message: `candidate.repos.${extra}.sha ${manifestSha} is an extra SHA outside the four owner-app repos` });
    }
  }
  const matched = rows.filter((r) => r.status === 'OK').length;
  const covered = findings.length === 0;
  return { verdict: covered ? VERDICT_COVERED : VERDICT_NOT_COVERED, covered, total: OWNER_APP_REPOS.length, matched, rows, findings };
}

const cell = (state, sha) => state === 'absent' ? '(absent)' : state === 'null' ? '(null)' : typeof sha === 'string' ? sha : JSON.stringify(sha);

/** Deterministic Markdown report: no clock, no absolute path, labelled UNVERIFIED. */
export function renderReport(result, { manifestLabel = '(manifest)', headsLabel = '(heads)' } = {}) {
  const lines = [];
  lines.push('# AH-C2 C4 owner-app head SHA coverage (read-only)');
  lines.push('');
  lines.push(`Label: ${LABEL} — coverage check over recorded SHAs only; this report never claims criterion 4 MET.`);
  lines.push(`Tool: ${TOOL} (${SCHEMA})`);
  lines.push(`Manifest: ${manifestLabel}`);
  lines.push(`Heads: ${headsLabel}`);
  lines.push(`Verdict: ${result.verdict} — ${result.matched} of ${result.total} owner-app head SHAs covered`);
  lines.push('');
  lines.push('| Repo | Owner-app head SHA | Manifest candidate SHA | Status |');
  lines.push('|---|---|---|---|');
  for (const r of result.rows) {
    lines.push(`| ${r.repo} | ${r.headSha ?? '(not an owner-app repo)'} | ${cell(r.manifestState, r.manifestSha)} | ${r.status} |`);
  }
  lines.push('');
  if (result.findings.length === 0) {
    lines.push('Findings (0): none');
    lines.push('');
    lines.push('All four owner-app head SHAs appear in the manifest candidate block under the right repo; no extra candidate SHA.');
  } else {
    lines.push(`Findings (${result.findings.length}):`);
    for (const f of result.findings) lines.push(`- ${f.code} ${f.repo}: ${f.message}`);
  }
  lines.push('');
  return `${lines.join('\n')}`;
}

/** CLI entry point. Returns the exit code; writes only the report to stdout and errors to stderr. */
export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  let manifestPath = DEFAULT_MANIFEST;
  let headsPath = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--manifest' || arg === '--heads') {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) { io.err(`usage error: ${arg} needs a value\n${USAGE}`); return 2; }
      if (arg === '--manifest') manifestPath = value; else headsPath = value;
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      io.out(USAGE);
      return 0;
    } else {
      io.err(`usage error: unknown argument ${arg}\n${USAGE}`);
      return 2;
    }
  }
  if (!headsPath) { io.err(`usage error: --heads is required\n${USAGE}`); return 2; }
  let manifest;
  let heads;
  try {
    manifest = JSON.parse(readFileSync(resolve(manifestPath), 'utf8'));
  } catch (e) {
    io.err(`input error: cannot read manifest JSON (${e.code ?? e.name ?? 'error'})\n`);
    return 2;
  }
  try {
    heads = JSON.parse(readFileSync(resolve(headsPath), 'utf8'));
  } catch (e) {
    io.err(`input error: cannot read heads JSON (${e.code ?? e.name ?? 'error'})\n`);
    return 2;
  }
  if (!isObj(manifest?.candidate?.repos)) {
    io.err('input error: MANIFEST_CANDIDATE_MISSING: manifest has no candidate.repos object\n');
    return 2;
  }
  const headErrs = validateHeads(heads);
  if (headErrs.length) {
    for (const e of headErrs) io.err(`REFUSED ${e.code}: ${e.message}\n`);
    io.err('no coverage verdict printed\n');
    return 2;
  }
  let result;
  try {
    result = checkHeadCoverage(manifest, heads);
  } catch (e) {
    io.err(`input error: ${e.message}\n`);
    return 2;
  }
  io.out(renderReport(result, { manifestLabel: basename(manifestPath), headsLabel: basename(headsPath) }));
  return result.covered ? 0 : 1;
}

// Realpaths on both sides: Node resolves symlinks in import.meta.url but not necessarily in process.argv[1]
// (macOS /tmp -> /private/tmp, a symlink to the script, a symlinked parent directory). An unresolvable invoked
// path is exit 2 (never a skipped check that exits 0, which would masquerade as COVERED).
export function entrypointState(argv1 = process.argv[1], moduleUrl = import.meta.url) {
  if (!argv1) return false;
  try {
    return realpathSync(argv1) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return null;
  }
}

const entry = entrypointState();
if (entry === null) {
  process.stderr.write('refused: the invoked script path cannot be resolved; the coverage check did not run\n');
  process.exitCode = 2;
} else if (entry) {
  process.exitCode = main();
}
