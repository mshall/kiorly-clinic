#!/usr/bin/env node
// Queue-versus-claims drift report (Q-541). Read-only and offline: no writes, no gh calls, no network.
// Lists claims rows (from _docs/LLM_HANDOFF.md section 0b, via the same parser as scripts/claims-check.mjs)
// whose PR is merged while the queue row (in _docs/agent-queue/WORK_QUEUE.md) that the claim names is still OPEN.
//
// Usage: node scripts/claims-drift-report.mjs [--claims FILE] [--queue FILE] [--merged FILE] [--json] [--fail-on-drift]
//   --claims  default _docs/LLM_HANDOFF.md
//   --queue   default _docs/agent-queue/WORK_QUEUE.md
//   --merged  optional JSON snapshot of merged PRs, either
//               [ {"repo": "kiorly-clinic", "number": 123}, ... ] or { "kiorly-clinic": [123, {"number": 124}], ... }
//             A PR counts as merged when the claims row says `MERGED` next to the PR reference (not "not merged")
//             or the snapshot lists it. Checks are scoped by repo: a PR of another repo never matches a queue row.
//   --json, --fail-on-drift (exit 1 when drift is found), --help
// Exit: 0 report produced, 1 drift found with --fail-on-drift, 2 usage or read/parse error.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseClaims, sectionOf } from './claims-check.mjs';

const REPO_ALIASES = new Map([
  ['clinic', 'clinic'], ['kiorly-clinic', 'clinic'],
  ['marketplace', 'marketplace'], ['mp', 'marketplace'], ['kiorly-marketplace', 'marketplace'],
  ['workspace', 'workspace'], ['kiorly-workspace', 'workspace'],
  ['provider-services', 'provider-services'], ['provider services', 'provider-services'], ['provider_services', 'provider-services'], ['ps', 'provider-services'], ['kiorly-provider-services', 'provider-services'],
  ['backend-components', 'backend-components'], ['backend components', 'backend-components'], ['backend_components', 'backend-components'], ['bc', 'backend-components'], ['kiorly-backend-components', 'backend-components'],
  ['migration-hub', 'migration-hub'], ['migration hub', 'migration-hub'], ['hub', 'migration-hub'], ['kiorly-migration-hub', 'migration-hub'],
  ['pharmacy', 'pharmacy'], ['kiorly-pharmacy', 'pharmacy'],
  ['lab', 'lab'], ['kiorly-lab', 'lab'],
  ['dental', 'dental'], ['kiorly-dental', 'dental'],
  ['radiology', 'radiology'], ['kiorly-radiology', 'radiology'],
  ['account', 'account'], ['kiorly-account', 'account'],
  ['provider-sites', 'provider-sites'], ['kiorly-provider-sites', 'provider-sites'],
]);

/** Normalise a repo name to its short form (kiorly-clinic / mshall/kiorly-clinic -> clinic). */
export function normalizeRepo(name) {
  let s = String(name ?? '').trim().toLowerCase().replace(/^mshall\//, '');
  if (REPO_ALIASES.has(s)) return REPO_ALIASES.get(s);
  s = s.replace(/^kiorly-/, '');
  return REPO_ALIASES.get(s) ?? s;
}

/** True when a queue row status is still open (OPEN, OPEN; REASSIGNED..., OPEN (released), OPEN CLAIMED...). */
export function isOpenStatus(status) {
  return /^OPEN\b/.test(String(status ?? '').trim());
}

/** Repos named by a queue row (kiorly-* tokens in its description/status), normalised and unique. */
export function queueRowRepos(row) {
  const text = `${row?.desc ?? ''} ${row?.status ?? ''}`;
  const set = new Set();
  for (const m of text.matchAll(/kiorly-[a-z][a-z-]*/gi)) set.add(normalizeRepo(m[0]));
  return [...set];
}

/** Parse WORK_QUEUE.md rows (`| Q-nnn | desc | who | local-ok | status |`). Tolerant of extra `|` in the status cell. */
export function parseQueue(text) {
  const rows = [];
  const seen = new Set();
  for (const line of String(text ?? '').split('\n')) {
    if (!line.startsWith('| Q-')) continue;
    const cells = line.replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim());
    if (cells.length < 5) continue;
    const [id, desc, who, localOk, ...rest] = cells;
    if (!/^Q-\d{3}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    const row = { id, desc, who, localOk, status: rest.join(' | ').trim() };
    row.open = isOpenStatus(row.status);
    row.repos = queueRowRepos(row);
    rows.push(row);
  }
  return rows;
}

const REPO_WORD = 'clinic|marketplace|workspace|provider[ -]services|backend[ -]components|migration[ -]hub|hub|pharmacy|lab|dental|radiology|account|provider[ -]sites|bc|mp|ps';
const RE_QUALIFIED = new RegExp(`\\b(${REPO_WORD})\\b\\s*(?:(?:PRs?|#)\\s*#?|#?)(\\d{2,5})\\b(?!-\\d)`, 'gi');
const RE_UNQUALIFIED = /\bPRs?\s*#?\s*(\d{2,5})\b/gi;
const RE_KX = /\bkiorly-([a-z][a-z-]*)\s*#\s*(\d{2,5})\b/gi;
const RE_URL = /https?:\/\/github\.com\/mshall\/kiorly-([a-z][a-z-]*)\/pull\/(\d{2,5})/gi;

/** Extract PR references from text: [{ repo|null, number, index }]. Repo-qualified forms win over bare `PR N`. */
export function extractPrRefs(text) {
  const src = String(text ?? '');
  const refs = [];
  const seen = new Set();
  const add = (repo, number, index, end) => {
    const key = `${repo ?? ''}\u0000${number}\u0000${index}`;
    if (seen.has(key)) return;
    seen.add(key);
    refs.push({ repo: repo ? normalizeRepo(repo) : null, number, index, end });
  };
  for (const m of src.matchAll(RE_URL)) add(m[1], Number(m[2]), m.index, m.index + m[0].length);
  for (const m of src.matchAll(RE_KX)) add(m[1], Number(m[2]), m.index, m.index + m[0].length);
  for (const m of src.matchAll(RE_QUALIFIED)) add(m[1], Number(m[2]), m.index, m.index + m[0].length);
  for (const m of src.matchAll(RE_UNQUALIFIED)) {
    const idx = m.index;
    // Skip a bare "PR N" that is already the tail of a repo-qualified reference captured above.
    const qualified = refs.some((r) => r.index !== undefined && Math.abs(r.index - idx) <= 40 && r.number === Number(m[1]));
    if (!qualified) add(null, Number(m[1]), idx, idx + m[0].length);
  }
  return refs.sort((a, b) => a.index - b.index || a.number - b.number);
}

/** True when the words before one MERGED occurrence negate it or make it future/hypothetical. */
function mergedIsNegatedOrFuture(beforeLower) {
  const b = String(beforeLower ?? '');
  if (/\b(?:not|never|nothing|no)\b(?:\s+[a-z0-9_`-]+){0,4}\s+$/.test(b)) return true;
  if (/\b(?:will|would|shall|should|may|might|can|could)\s+be\s+$/.test(b)) return true;
  if (/\bto\s+be\s+$/.test(b)) return true;
  return false;
}

/**
 * True when the given text reports a merge. Negated or future wording is rejected: "not merged",
 * "not yet merged", "has not been merged", "never merged", "nothing merged", "will be MERGED",
 * "to be merged" (and similar "would/should/can be merged"). "unmerged"/"NOT_MERGED" never match \bMERGED\b.
 */
export function hasMergedWording(window) {
  const w = String(window ?? '');
  for (const m of w.matchAll(/\bMERGED\b/gi)) {
    if (mergedIsNegatedOrFuture(w.slice(Math.max(0, m.index - 48), m.index).toLowerCase())) continue;
    return true;
  }
  return false;
}

/** Cues that the PR after them is a dependency (or a later step), not this claim's own PR. */
const DEPENDENCY_CUE = /\b(?:depends?\s+(?:on|upon)|blocked\s+(?:by|on)|waiting\s+(?:on|for)|awaiting|stacked\s+on|on\s+top\s+of|based\s+on|requires?|needs?|following|behind|after|prerequisite)\b/i;

/**
 * Evidence that belongs to ONE PR reference: MERGED is bound to the text AFTER the reference (up to the next
 * reference or delimiter: `;`, `|`, newline, comma or sentence period), so a previous PR's MERGED never leaks
 * into the next reference when they are joined by a comma or `and`. Preceding wording counts only when adjacent
 * (`merged PR N`). Also returns the text before the reference (since the previous reference/delimiter) for the
 * dependency cue.
 */
export function refEvidence(text, refs, i) {
  const src = String(text ?? '');
  const ref = refs[i];
  const next = refs[i + 1];
  let end = next ? next.index : src.length;
  const after = src.slice(ref.end, end);
  let cut = -1;
  for (const c of [';', '|', '\n', ',']) { const k = after.indexOf(c); if (k >= 0 && (cut < 0 || k < cut)) cut = k; }
  const dm = /\.(?=\s|$)/.exec(after);
  if (dm && (cut < 0 || dm.index < cut)) cut = dm.index;
  if (cut >= 0) end = ref.end + cut;
  const afterText = src.slice(ref.end, end);

  let start = refs[i - 1] ? refs[i - 1].end : 0;
  const rawBefore = src.slice(start, ref.index);
  let cutB = -1;
  for (const c of [';', '|', '\n', ',']) { const k = rawBefore.lastIndexOf(c); if (k > cutB) cutB = k; }
  for (const m of rawBefore.matchAll(/\.(?=\s|$)/g)) if (m.index > cutB) cutB = m.index;
  if (cutB >= 0) start = start + cutB + 1;
  const before = src.slice(start, ref.index);
  return { afterText, before };
}

/** True when the text reports a merge for this reference: after it, or directly "merged PR N" before it. */
export function referenceIsMerged(text, refs, i) {
  const { afterText, before } = refEvidence(text, refs, i);
  if (hasMergedWording(afterText)) return true;
  // Adjacent preceding form only: "... MERGED PR N" / "... MERGED Clinic PR N".
  if (/(?:^|\s)MERGED\s+$/i.test(before)) {
    const low = before.toLowerCase();
    const idx = low.lastIndexOf('merged');
    if (idx >= 0 && !mergedIsNegatedOrFuture(low.slice(Math.max(0, idx - 48), idx))) return true;
  }
  return false;
}

/** The queue row(s) a claims row owns: explicit "queue row Q-nnn" / "row Q-nnn" first, else its first Q-id. */
export function owningQids(claim) {
  const rowText = [claim.agent, claim.area, claim.pathsCell, claim.branches, claim.status].join(' | ');
  const explicit = [...new Set([...rowText.matchAll(/(?:queue[ -]row|row)\s+`?(Q-\d{3})`?/gi)].map((m) => m[1]))];
  if (explicit.length) return explicit;
  const first = /\bQ-\d{3}\b/.exec(rowText);
  return first ? [first[0]] : [];
}

const RE_REPO_MENTION = new RegExp(`\\b(${REPO_WORD})\\b|kiorly-([a-z][a-z-]*)`, 'gi');

/** For a bare `PR N` reference, infer its repo from the nearest repo mention (backwards, then forwards). */
export function inferRepo(text, index, windowBack = 400, windowFwd = 140) {
  const src = String(text ?? '');
  const before = src.slice(Math.max(0, index - windowBack), index);
  let best = null;
  for (const m of before.matchAll(RE_REPO_MENTION)) best = normalizeRepo(m[1] ?? m[2]);
  if (best) return best;
  const fwd = new RegExp(`\\b(${REPO_WORD})\\b|kiorly-([a-z][a-z-]*)`, 'i').exec(src.slice(index, index + windowFwd));
  return fwd ? normalizeRepo(fwd[1] ?? fwd[2]) : null;
}

/** Build repo -> Map(number -> record) from the --merged snapshot (array or object keyed by repo). */
export function normalizeMergedSnapshot(input) {
  const map = new Map();
  const push = (repo, number, record) => {
    if (!Number.isFinite(number)) return;
    const r = repo ? normalizeRepo(repo) : '*';
    if (!map.has(r)) map.set(r, new Map());
    map.get(r).set(number, record ?? { number });
  };
  const takeList = (repo, list) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (typeof item === 'number') push(repo, item, { number: item });
      else if (item && typeof item === 'object') {
        const n = Number(item.number);
        push(repo ?? item.repo ?? null, n, { ...item, number: n });
      }
    }
  };
  if (Array.isArray(input)) takeList(null, input);
  else if (input && typeof input === 'object') {
    for (const [repo, list] of Object.entries(input)) {
      if (Array.isArray(list)) takeList(repo === '*' ? null : repo, list);
      else if (typeof list === 'number') push(repo === '*' ? null : repo, list, { number: list });
    }
  }
  return map;
}

function snapshotRecord(snapshot, repo, number) {
  if (!snapshot) return null;
  if (repo && snapshot.has(repo) && snapshot.get(repo).has(number)) return snapshot.get(repo).get(number);
  if (snapshot.has('*') && snapshot.get('*').has(number)) return snapshot.get('*').get(number);
  return null;
}

function refMatchesQueueRepo(ref, queueRepos) {
  if (!ref.repo) return true; // unqualified: accept, repo shown from the queue row
  if (queueRepos.length === 0) return true; // queue row names no repo
  return queueRepos.includes(ref.repo);
}

/**
 * Detect drift: claims rows whose PR is merged while a queue row they name (by Q-id) is still OPEN.
 * Returns { stats, drift }. drift entries: { qid, queueStatus, queueRepos, claimAgent, claimActive, claimStatus, prs }.
 */
export function detectDrift({ claimsText, queueText, merged = null }) {
  const claims = parseClaims(String(claimsText ?? ''));
  const queue = parseQueue(queueText);
  const byId = new Map(queue.map((r) => [r.id, r]));
  const snapshot = merged ? normalizeMergedSnapshot(merged) : new Map();
  const open = queue.filter((r) => r.open);
  const referencedOpen = new Set();
  const drift = [];
  const seen = new Set();

  for (const claim of claims) {
    const qids = owningQids(claim);
    if (qids.length === 0) continue;
    const fullText = [claim.agent, claim.area, claim.pathsCell, claim.branches, claim.status].join(' | ');
    const statusAt = fullText.lastIndexOf(claim.status);
    const refs = extractPrRefs(claim.status).map((ref) => ({
      ...ref,
      repo: ref.repo ?? inferRepo(fullText, statusAt + ref.index),
    }));
    if (refs.length === 0) continue;
    for (const qid of qids) {
      const qrow = byId.get(qid);
      if (!qrow) continue;
      if (!qrow.open) continue;
      referencedOpen.add(qid);
      const mergedForRow = new Map();
      let ownRefs = 0;
      let unmergedOwn = 0;
      for (let ri = 0; ri < refs.length; ri++) {
        const ref = refs[ri];
        if (!refMatchesQueueRepo(ref, qrow.repos)) continue;
        const { before } = refEvidence(claim.status, refs, ri);
        if (DEPENDENCY_CUE.test(before)) continue; // a dependency PR is not the claim's own PR
        ownRefs++;
        const evidence = [];
        if (referenceIsMerged(claim.status, refs, ri)) evidence.push('claim-status');
        const snap = snapshotRecord(snapshot, ref.repo, ref.number);
        if (snap) evidence.push('merged-snapshot');
        if (evidence.length === 0) { unmergedOwn++; continue; }
        const repo = ref.repo ?? (qrow.repos.length === 1 ? qrow.repos[0] : null);
        const key = `${repo ?? ''}#${ref.number}`;
        const prev = mergedForRow.get(key);
        if (prev) {
          for (const ev of evidence) if (!prev.evidence.includes(ev)) prev.evidence.push(ev);
          continue;
        }
        mergedForRow.set(key, {
          repo,
          number: ref.number,
          evidence,
          ...(snap && snap.title ? { title: snap.title } : {}),
          ...(snap && snap.mergedAt ? { mergedAt: snap.mergedAt } : {}),
        });
      }
      // A claims row is drift only when EVERY PR it owns is merged; an open PR keeps the queue row legitimately OPEN.
      if (ownRefs === 0 || unmergedOwn > 0) continue;
      const mergedList = [...mergedForRow.values()];
      if (mergedList.length === 0) continue;
      const key = `${qid}\u0000${claim.agent}\u0000${claim.status}`;
      if (seen.has(key)) continue;
      seen.add(key);
      drift.push({
        qid,
        queueStatus: qrow.status,
        queueRepos: qrow.repos,
        claimAgent: claim.agent,
        claimActive: claim.active,
        claimStatus: claim.status,
        prs: mergedList,
      });
    }
  }

  return {
    stats: {
      claimsRows: claims.length,
      queueRows: queue.length,
      openQueueRows: open.length,
      openQueueRowsReferencedByClaims: referencedOpen.size,
      mergedSnapshotRepos: [...snapshot.keys()].filter((r) => r !== '*').length,
      driftRows: drift.length,
    },
    drift,
  };
}

/** Human or JSON report. */
export function formatReport(report, { json = false } = {}) {
  if (json) return JSON.stringify(report, null, 2);
  const s = report.stats;
  const lines = [];
  lines.push(`claims rows ${s.claimsRows}; queue rows ${s.queueRows}; open queue rows ${s.openQueueRows}; open queue rows referenced by a claims row ${s.openQueueRowsReferencedByClaims}${s.mergedSnapshotRepos ? `; merged snapshot repos ${s.mergedSnapshotRepos}` : ''}`);
  lines.push(`DRIFT (claims row whose PR is merged while its queue row is still OPEN): ${s.driftRows}`);
  for (const d of report.drift) {
    const prs = d.prs.map((p) => `${p.repo ?? '?'}#${p.number} [${p.evidence.join('+')}]`).join(', ');
    lines.push(`DRIFT ${d.qid} (queue ${d.queueStatus.slice(0, 60)}): ${d.claimAgent.slice(0, 80)} — ${prs} — claim: ${d.claimStatus.replace(/\s+/g, ' ').slice(0, 150)}`);
  }
  return lines.join('\n');
}

export function parseArgs(argv) {
  const args = { claims: '_docs/LLM_HANDOFF.md', queue: '_docs/agent-queue/WORK_QUEUE.md', merged: null, json: false, failOnDrift: false, help: false, bad: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') args.json = true;
    else if (a === '--fail-on-drift') args.failOnDrift = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--claims' || a === '--queue' || a === '--merged') {
      if (i + 1 >= argv.length) { args.bad.push(`${a} needs a value`); continue; }
      const v = argv[++i];
      if (a === '--claims') args.claims = v;
      else if (a === '--queue') args.queue = v;
      else args.merged = v;
    } else args.bad.push(a);
  }
  return args;
}

const USAGE = 'usage: node scripts/claims-drift-report.mjs [--claims FILE] [--queue FILE] [--merged FILE] [--json] [--fail-on-drift]';

export function main(argv = process.argv.slice(2), cwd = process.cwd()) {
  const args = parseArgs(argv);
  if (args.help) { console.log(USAGE); return 0; }
  if (args.bad.length) { console.error(`${USAGE}\nunknown/incomplete argument: ${args.bad[0]}`); return 2; }
  let report;
  try {
    const claimsText = readFileSync(resolve(cwd, args.claims), 'utf8');
    const queueText = readFileSync(resolve(cwd, args.queue), 'utf8');
    let merged = null;
    if (args.merged) merged = JSON.parse(readFileSync(resolve(cwd, args.merged), 'utf8'));
    // Fail early with a readable message when the handoff has no section 0b.
    sectionOf(claimsText);
    report = detectDrift({ claimsText, queueText, merged });
  } catch (e) {
    console.error(`error: ${e.message}`);
    return 2;
  }
  console.log(formatReport(report, { json: args.json }));
  return args.failOnDrift && report.stats.driftRows > 0 ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
