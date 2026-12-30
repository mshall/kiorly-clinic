#!/usr/bin/env node
// Q-383 step G1 / F0: compute M_blocking (open PRs that would break the registration chain or strict head equality after H0).
// Read-only (gh api list calls only). Classification is pure and reuses the chain's own path rules, so it cannot drift from them.
// Usage: node h0-m-blocking.mjs [--deferred repo#n[@headsha],...]      repo in clinic|marketplace|provider-services|backend-components
// Exit: 0 M_blocking empty, 1 non-empty, 2 bad input, 3 ERROR (any gh failure, non-JSON, truncation, partial result). Fail closed: never prints an empty/OK blocker list on error.
// Draft rule (documented): drafts are NOT exempt; a draft PR is classified like any other and counts in M unless deferred in writing.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isDocsPath, inputPathHits, MAILBOX_PREFIX, INPUT_EXACT, INPUT_PREFIXES, DEFAULT_MANIFEST_PATH } from './ah-c2-registration-chain.mjs';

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

// pr = { repo, number, isDraft?, headRefOid?, files?: [{ filename, status, previous_filename? }] }
// extra = optional { evidenceFiles, namedInputs, addedEvidenceFiles } (manifest-referenced evidence; empty by default).
export function classifyPr(pr, extra = {}) {
  const base = { repo: pr.repo, number: pr.number, headRefOid: pr.headRefOid, isDraft: pr.isDraft === true };
  if (!KEYS.includes(pr.repo)) return { ...base, inM: true, reasons: [`unknown repo key ${JSON.stringify(pr.repo)} (fail closed)`] };
  if (pr.repo !== 'clinic') return { ...base, inM: true, reasons: ['non-Clinic key: strict head equality at F11'] };
  if (!Array.isArray(pr.files)) return { ...base, inM: true, reasons: ['no file list (fail closed)'] };
  const paths = [...new Set(pr.files.flatMap((x) => [x.filename, x.previous_filename].filter((p) => typeof p === 'string')))];
  const reasons = [];
  const outside = paths.filter((p) => !isDocsPath(p));
  if (outside.length) reasons.push(`outside _docs/: ${outside.slice(0, 5).join(', ')}`);
  const inputs = { evidenceFiles: [], namedInputs: [], addedEvidenceFiles: [], ...extra };
  const hits = inputPathHits(paths.filter((p) => isDocsPath(p)), inputs);
  if (hits.length) reasons.push(`verifier input path (R1_INPUT_PATH_CHANGED): ${hits.slice(0, 5).join(', ')}`);
  const manifestHits = paths.filter((p) => M_PATH_RULES.exact.includes(p));
  if (manifestHits.length) reasons.push(`pinned input or manifest changed (${DEFAULT_MANIFEST_PATH} is governed by the skeleton hash after H0): ${manifestHits.slice(0, 5).join(', ')}`);
  const mutated = pr.files.filter((x) => (x.filename.startsWith(MAILBOX_PREFIX) || (x.previous_filename ?? '').startsWith(MAILBOX_PREFIX)) && x.status !== 'added').map((x) => x.filename);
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
  const blocking = inM.filter((c) => !d.some((x) => x.repo === c.repo && x.number === c.number && (!x.head || x.head === c.headRefOid)));
  return { inM, blocking };
}

export class ListError extends Error {}

// Default runner: returns raw stdout; throws on non-zero exit (rate limit, auth, network).
export const defaultGh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

function parseJson(text, what) {
  try { return JSON.parse(text); } catch { throw new ListError(`${what}: gh output is not JSON`); }
}

// gh is injectable: gh(args) -> stdout string (throws on failure). Any failure throws ListError (fail closed, never an empty list).
export function listOpenPrs(gh = defaultGh) {
  const call = (args, what) => { try { return gh(args); } catch (err) { throw new ListError(`${what}: gh failed (${String(err?.message ?? err).split('\n')[0].slice(0, 200)})`); } };
  const out = [];
  for (const repo of KEYS) {
    const prs = parseJson(call(['pr', 'list', '-R', REPOS[repo], '--state', 'open', '--limit', String(PR_LIMIT), '--json', 'number,isDraft,headRefOid,state'], `${repo} pr list`), `${repo} pr list`);
    if (!Array.isArray(prs)) throw new ListError(`${repo} pr list: not an array`);
    if (prs.length >= PR_LIMIT) throw new ListError(`${repo} pr list: ${prs.length} >= limit ${PR_LIMIT}, possibly truncated`);
    for (const p of prs) {
      if (!p || !Number.isInteger(p.number) || p.state !== 'OPEN') throw new ListError(`${repo} pr list: unexpected item ${JSON.stringify(p)} (want state OPEN)`);
      let files;
      if (repo === 'clinic') {
        const what = `${repo}#${p.number} files`;
        const raw = parseJson(call(['api', '--paginate', '--slurp', `repos/${REPOS[repo]}/pulls/${p.number}/files`], what), what);
        if (!Array.isArray(raw)) throw new ListError(`${what}: not an array`);
        files = raw.flat(); // --slurp yields one array per page
        if (files.length >= FILES_API_CAP) throw new ListError(`${what}: ${files.length} files reaches the API cap ${FILES_API_CAP}, possibly truncated`);
        if (!files.every((x) => x && typeof x.filename === 'string')) throw new ListError(`${what}: malformed file entry`);
      }
      out.push({ repo, number: p.number, isDraft: p.isDraft, headRefOid: p.headRefOid, files });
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
  write(`M_blocking count: ${e.blocking.length} (in M: ${e.inM.length})`);
  return e.blocking.length === 0 ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(run(process.argv.slice(2)));
