#!/usr/bin/env node
// Q-383 step G1 / F0: compute M_blocking (open PRs that would break the registration chain or strict head equality after H0).
// Read-only (gh api list calls only). Classification is pure and reuses the chain's own path rules, so it cannot drift from them.
// Usage: node h0-m-blocking.mjs [--deferred repo#n[@headsha],...]      repo in clinic|marketplace|provider-services|backend-components
// Exit: 0 M_blocking empty AND every PR known, 1 non-empty (includes any UNKNOWN_FILES PR, which --deferred can never remove), 2 bad input, 3 ERROR (any gh failure, non-JSON, truncation, partial result). Fail closed: never prints an empty/OK blocker list on error.
// Draft rule (documented): drafts are NOT exempt; a draft PR is classified like any other and counts in M unless deferred in writing.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { posix } from 'node:path';
import { isDocsPath, inputPathHits, namedInputsOf, MAILBOX_PREFIX, INPUT_EXACT, INPUT_PREFIXES, DEFAULT_MANIFEST_PATH } from './ah-c2-registration-chain.mjs';

// The single declared repo list (tests assert it exactly; the deferral regex and the lister both derive from it).
export const REPOS = Object.freeze({
  clinic: 'mshall/kiorly-clinic',
  marketplace: 'mshall/kiorly-marketplace',
  'provider-services': 'mshall/kiorly-provider-services',
  'backend-components': 'mshall/kiorly-backend-components',
});
export const KEYS = Object.freeze(Object.keys(REPOS));
export const PR_LIMIT = 300; // pr list --limit; a result with length >= PR_LIMIT is treated as truncated (ERROR)
export const FILES_API_CAP = 3000; // GitHub's pulls/files hard cap; a list this long may be truncated (ERROR)
const HEX40 = /^[0-9a-f]{40}$/;

// The ONE declared list of Clinic paths whose change puts a PR in M (doc section 1.1; tests assert the doc names each).
// The manifest is listed explicitly: inputPathHits exempts it (the skeleton hash governs it after H0), so the chain alone would miss it.
export const M_PATH_RULES = Object.freeze({
  exact: Object.freeze([...new Set([...INPUT_EXACT, DEFAULT_MANIFEST_PATH])]),
  prefixes: Object.freeze([...INPUT_PREFIXES]),
  mailboxPrefix: MAILBOX_PREFIX,
});

// pr = { repo, number, isDraft?, headRefOid?, changedFiles?, unknownFiles?, inputSet?, files?: [{ filename, status, previous_filename? }] }
// inputSet / extra = optional { evidenceFiles, namedInputs, addedEvidenceFiles } (manifest-referenced evidence read from main; extra wins).
// UNKNOWN_FILES (fail closed): the file list cannot be trusted (changed_files missing or disagreeing with the listing, e.g. an empty listing for a PR that changes files).
export function classifyPr(pr, extra = {}) {
  const base = { repo: pr.repo, number: pr.number, headRefOid: pr.headRefOid, isDraft: pr.isDraft === true };
  if (!KEYS.includes(pr.repo)) return { ...base, inM: true, reasons: [`unknown repo key ${JSON.stringify(pr.repo)} (fail closed)`] };
  if (pr.repo !== 'clinic') return { ...base, inM: true, reasons: ['non-Clinic key: strict head equality at F11'] };
  if (!Array.isArray(pr.files)) return { ...base, inM: true, reasons: ['no file list (fail closed)'] };
  const want = pr.changedFiles;
  // A rename without a string previous_filename hides the old path (the chain's --no-renames view deletes it), so the list cannot be trusted.
  const badRename = pr.files.find((x) => x?.status === 'renamed' && typeof x.previous_filename !== 'string');
  const unknown = pr.unknownFiles ?? (Number.isInteger(want) && want !== pr.files.length ? `listed ${pr.files.length} file(s) but changed_files is ${want}` : undefined)
    ?? (badRename ? `renamed file ${JSON.stringify(badRename.filename)} has no previous_filename` : undefined);
  if (unknown) return { ...base, inM: true, unknown: true, reasons: [`UNKNOWN_FILES: ${unknown} (fail closed, treated as blocking, not deferrable)`] };
  const paths = [...new Set(pr.files.flatMap((x) => [x.filename, x.previous_filename].filter((p) => typeof p === 'string')))];
  const reasons = [];
  const outside = paths.filter((p) => !isDocsPath(p));
  if (outside.length) reasons.push(`outside _docs/: ${outside.slice(0, 5).join(', ')}`);
  const inputs = { evidenceFiles: [], namedInputs: [], addedEvidenceFiles: [], ...pr.inputSet, ...extra };
  const hits = inputPathHits(paths.filter((p) => isDocsPath(p)), inputs);
  if (hits.length) reasons.push(`verifier input path (R1_INPUT_PATH_CHANGED): ${hits.slice(0, 5).join(', ')}`);
  const manifestHits = paths.filter((p) => M_PATH_RULES.exact.includes(p));
  if (manifestHits.length) reasons.push(`pinned input or manifest changed (${DEFAULT_MANIFEST_PATH} is governed by the skeleton hash after H0): ${manifestHits.slice(0, 5).join(', ')}`);
  // The chain diffs with --no-renames: a rename is a DELETE of the old path plus an ADD of the new path (a copy is an ADD).
  const entries = pr.files.flatMap((x) => {
    if (x.status === 'renamed') return [{ path: x.filename, status: 'added' }, ...(typeof x.previous_filename === 'string' ? [{ path: x.previous_filename, status: 'removed' }] : [])];
    if (x.status === 'copied') return [{ path: x.filename, status: 'added' }];
    return [{ path: x.filename, status: x.status }];
  });
  const mutated = entries.filter((e) => e.path.startsWith(MAILBOX_PREFIX) && e.status !== 'added').map((e) => e.path);
  if (mutated.length) reasons.push(`existing mailbox file changed (R1_MAILBOX_RECORD_MUTATED): ${mutated.slice(0, 5).join(', ')}`);
  return { ...base, inM: reasons.length > 0, reasons };
}

// deferred entries: `repo#n` (any head) or `repo#n@<40 hex>` (only that head).
export function parseDeferred(list) {
  return list.map((s) => {
    const m = new RegExp(`^(${KEYS.join('|')})#(\\d+)(?:@([0-9a-f]{40}))?$`).exec(s);
    if (!m) throw new Error(`bad deferral ${JSON.stringify(s)}`);
    return { repo: m[1], number: Number(m[2]), head: m[3] };
  });
}
export function evaluate(prs, { deferred = [], extra = {} } = {}) {
  const d = parseDeferred(deferred);
  const classified = prs.map((p) => classifyPr(p, extra));
  const inM = classified.filter((c) => c.inM);
  // UNKNOWN_FILES is never deferrable: a deferral names a PR whose content is known and accepted; an unknown list cannot be accepted.
  const blocking = inM.filter((c) => c.unknown || !d.some((x) => x.repo === c.repo && x.number === c.number && (!x.head || x.head === c.headRefOid)));
  const ignoredDeferrals = inM.filter((c) => c.unknown && d.some((x) => x.repo === c.repo && x.number === c.number && (!x.head || x.head === c.headRefOid)));
  return { inM, blocking, ignoredDeferrals };
}

export class ListError extends Error { constructor(msg, notFound = false) { super(msg); this.notFound = notFound; } }
// Real gh (execFileSync) reports the HTTP status on err.stderr as `gh: Not Found (HTTP 404)`; the message holds only `Command failed: ...`. Only that exact status is a genuine 404.
const isGh404 = (err) => /\(HTTP 404\)/.test(String(err?.stderr ?? ''));

// Default runner: returns raw stdout; throws on non-zero exit (rate limit, auth, network).
export const defaultGh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

function parseJson(text, what) {
  try { return JSON.parse(text); } catch { throw new ListError(`${what}: gh output is not JSON`); }
}

// Evidence facts at Clinic main (read only): the manifest's evidence files and the `_docs/` paths their records name (the same
// derivation as buildChain). A 404 evidence file or a non-JSON record is skipped like the chain does; any other failure is an ERROR.
// addedEvidenceFiles stays empty (conservative: a new evidence file a PR registers is counted as blocking, never exempt).
function loadInputSet(call) {
  const raw = (path, what) => call(['api', '-H', 'Accept: application/vnd.github.raw', `repos/${REPOS.clinic}/contents/${path}?ref=main`], what);
  const mText = raw(DEFAULT_MANIFEST_PATH, 'manifest');
  let m; try { m = JSON.parse(mText); } catch { throw new ListError('manifest: gh output is not JSON'); }
  if (!m || typeof m !== 'object' || Array.isArray(m) || !Array.isArray(m.rows)) throw new ListError('manifest: unexpected shape (no rows array)');
  const dir = posix.dirname(DEFAULT_MANIFEST_PATH);
  const refs = (Array.isArray(m?.rows) ? m.rows.flatMap((r) => (Array.isArray(r?.evidence) ? r.evidence : [])) : []).map((e) => e?.file).filter((f) => typeof f === 'string').map((f) => posix.normalize(`${dir}/${f}`));
  const evidenceFiles = [...new Set(refs)].sort(); const named = new Set();
  for (const f of evidenceFiles) {
    let body;
    try { body = raw(f, `evidence ${f}`); } catch (err) { if (err instanceof ListError && err.notFound) continue; throw err; }
    let rec; try { rec = JSON.parse(body); } catch { continue; }
    for (const n of namedInputsOf(rec)) named.add(n);
  }
  return { evidenceFiles, namedInputs: [...named].sort(), addedEvidenceFiles: [] };
}

// gh is injectable: gh(args) -> stdout string (throws on failure). Any failure throws ListError (fail closed, never an empty list).
export function listOpenPrs(gh = defaultGh) {
  const call = (args, what) => { try { return gh(args); } catch (err) { throw new ListError(`${what}: gh failed (${String(err?.message ?? err).split('\n')[0].slice(0, 200)})`, isGh404(err)); } };
  const out = [];
  let inputSet; // evidence facts read once from Clinic main, only if a Clinic PR exists
  for (const repo of KEYS) {
    const prs = parseJson(call(['pr', 'list', '-R', REPOS[repo], '--state', 'open', '--limit', String(PR_LIMIT), '--json', 'number,isDraft,headRefOid,state,changedFiles'], `${repo} pr list`), `${repo} pr list`);
    if (!Array.isArray(prs)) throw new ListError(`${repo} pr list: not an array`);
    if (prs.length >= PR_LIMIT) throw new ListError(`${repo} pr list: ${prs.length} >= limit ${PR_LIMIT}, possibly truncated`);
    for (const p of prs) {
      if (!p || !Number.isInteger(p.number) || p.state !== 'OPEN') throw new ListError(`${repo} pr list: unexpected item ${JSON.stringify(p)} (want state OPEN)`);
      let files; let unknownFiles; let facts;
      if (repo === 'clinic') {
        inputSet ??= loadInputSet(call);
        facts = inputSet;
        const what = `${repo}#${p.number} files`;
        const raw = parseJson(call(['api', '--paginate', '--slurp', `repos/${REPOS[repo]}/pulls/${p.number}/files`], what), what);
        if (!Array.isArray(raw)) throw new ListError(`${what}: not an array`);
        files = raw.flat(); // --slurp yields one array per page
        if (files.length >= FILES_API_CAP) throw new ListError(`${what}: ${files.length} files reaches the API cap ${FILES_API_CAP}, possibly truncated`);
        if (!files.every((x) => x && typeof x.filename === 'string')) throw new ListError(`${what}: malformed file entry`);
        if (!Number.isInteger(p.changedFiles) || p.changedFiles < 0) unknownFiles = `changed_files missing or not a count (${JSON.stringify(p.changedFiles)})`;
      }
      out.push({ repo, number: p.number, isDraft: p.isDraft, headRefOid: p.headRefOid, changedFiles: p.changedFiles, files, ...(unknownFiles ? { unknownFiles } : {}), ...(facts ? { inputSet: facts } : {}) });
    }
  }
  return out;
}

export function run(argv, list = listOpenPrs, write = console.log) {
  const i = argv.indexOf('--deferred');
  let deferred = [];
  if (i >= 0) deferred = (argv[i + 1] ?? '').split(',').filter(Boolean);
  try { parseDeferred(deferred); } catch (err) { write(`bad input: ${err.message}`); return 2; }
  let e;
  try { e = evaluate(list(), { deferred }); } catch (err) { write(`ERROR: cannot compute M_blocking, failing closed: ${err.message}`); return 3; }
  for (const b of e.blocking) write(`BLOCKING ${b.repo}#${b.number}${HEX40.test(b.headRefOid ?? '') ? `@${b.headRefOid}` : ''}${b.isDraft ? ' (draft)' : ''}: ${b.reasons.join('; ')}`);
  for (const b of e.ignoredDeferrals) write(`NOTE deferral ignored for ${b.repo}#${b.number}: UNKNOWN_FILES is not deferrable`);
  write(`M_blocking count: ${e.blocking.length} (in M: ${e.inM.length})`);
  return e.blocking.length === 0 && !e.inM.some((c) => c.unknown) ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(run(process.argv.slice(2)));
