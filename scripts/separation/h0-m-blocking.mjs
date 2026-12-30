#!/usr/bin/env node
// Q-383 step G1 / F0: compute M_blocking (open PRs that would break the registration chain or strict head equality after H0).
// Read-only (gh api list calls only). Classification is pure and reuses the chain's own path rules, so it cannot drift from them.
// Usage: node h0-m-blocking.mjs [--deferred repo#n[@headsha],...]      repo in clinic|marketplace|provider-services|backend-components
// Exit: 0 M_blocking empty, 1 non-empty, 2 bad input. Fail closed: an unreadable file list or unknown repo counts as in M.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isDocsPath, inputPathHits, MAILBOX_PREFIX } from './ah-c2-registration-chain.mjs';

export const KEYS = Object.freeze(['clinic', 'marketplace', 'provider-services', 'backend-components']);
const REPO_OF = (k) => `mshall/kiorly-${k}`;
const HEX40 = /^[0-9a-f]{40}$/;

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
  const mutated = pr.files.filter((x) => (x.filename.startsWith(MAILBOX_PREFIX) || (x.previous_filename ?? '').startsWith(MAILBOX_PREFIX)) && x.status !== 'added').map((x) => x.filename);
  if (mutated.length) reasons.push(`existing mailbox file changed (R1_MAILBOX_RECORD_MUTATED): ${mutated.slice(0, 5).join(', ')}`);
  return { ...base, inM: reasons.length > 0, reasons };
}

// deferred entries: `repo#n` (any head) or `repo#n@<40 hex>` (only that head).
export function parseDeferred(list) {
  return list.map((s) => {
    const m = /^(clinic|marketplace|provider-services|backend-components)#(\d+)(?:@([0-9a-f]{40}))?$/.exec(s);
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

const gh = (args) => JSON.parse(execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
export function listOpenPrs() {
  const out = [];
  for (const repo of KEYS) {
    const prs = gh(['pr', 'list', '-R', REPO_OF(repo), '--state', 'open', '--limit', '300', '--json', 'number,isDraft,headRefOid']);
    for (const p of prs) {
      let files;
      if (repo === 'clinic') {
        try { files = gh(['api', '--paginate', `repos/${REPO_OF(repo)}/pulls/${p.number}/files`]); } catch { files = undefined; }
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
  let e;
  try { e = evaluate(list(), { deferred }); } catch (err) { write(`bad input: ${err.message}`); return 2; }
  for (const b of e.blocking) write(`BLOCKING ${b.repo}#${b.number}${HEX40.test(b.headRefOid ?? '') ? `@${b.headRefOid}` : ''}${b.isDraft ? ' (draft)' : ''}: ${b.reasons.join('; ')}`);
  write(`M_blocking count: ${e.blocking.length} (in M: ${e.inM.length})`);
  return e.blocking.length === 0 ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(run(process.argv.slice(2)));
