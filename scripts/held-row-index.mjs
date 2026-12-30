#!/usr/bin/env node
// Q-543: read-only held-row index generator. Lists queue rows whose status holds them by LOCAL-ONLY HOLD with their release condition,
// and cross-checks counts against the WORK_QUEUE header batch range (and optional backlog doc task count). Never edits queue rows or header:
// refuses to write to the queue input path; mismatch is reported on the page and in CLI JSON (exit 0 on write, exit 1 on --check drift).

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');
const DONE_RE = /^\s*(DONE|MERGED|CLOSED|ABANDONED|SUPERSEDED|REPORTED|RELEASED)\b/i;
const sha256hex = (s) => createHash('sha256').update(String(s)).digest('hex');

export function parseQueue(text) {
  const rows = [];
  let section = '';
  for (const ln of String(text).split('\n')) {
    if (ln.startsWith('## ')) { section = ln.trim(); continue; }
    if (!/^\|\s*Q-\d+\s*\|/.test(ln)) continue;
    const cells = ln.split('|');
    const id = cells[1].trim();
    const status = cells[cells.length - 2].trim();
    const localOk = cells[cells.length - 3].trim();
    const who = cells[cells.length - 4].trim();
    const desc = cells.slice(2, cells.length - 4).join('|').trim();
    const isDone = DONE_RE.test(status);
    const isStatusHeld = status.includes('LOCAL-ONLY HOLD');
    rows.push({
      id, section, desc, who, localOk, status, isDone, isStatusHeld,
      isActiveHeld: isStatusHeld && !isDone,
      inPostSepSection: section.startsWith('## Post-separation backlog'),
    });
  }
  return { rows };
}

export function extractHeaderExpectation(text) {
  const m = /Q-(\d+)\s+to\s+Q-(\d+)\s+added by [^;\n)]*\(LOCAL-ONLY HOLD\)/.exec(String(text));
  if (!m) return { startId: null, endId: null, expectedCount: null };
  const startId = Number(m[1]);
  const endId = Number(m[2]);
  return { startId, endId, expectedCount: endId >= startId ? endId - startId + 1 : 0 };
}

export function extractBacklogExpected(backlogText) {
  if (backlogText === undefined || backlogText === null) return null;
  const m = /Backlog\s*\((\d+)\s+tasks?\)/i.exec(String(backlogText));
  return m ? Number(m[1]) : null;
}

const numOf = (id) => Number(String(id).replace(/^Q-/, ''));

export function buildIndexModel({ queueText, backlogText } = {}) {
  const q = String(queueText ?? '');
  const parsed = parseQueue(q);
  const header = extractHeaderExpectation(q);
  const backlogExpected = extractBacklogExpected(backlogText);

  const activeHeld = parsed.rows
    .filter((r) => r.isActiveHeld)
    .map((r) => ({
      ...r,
      releaseCondition: /SEPARATION_CLOSED/.test(r.status)
        ? 'Coordinator posts SEPARATION_CLOSED (then one task at a time through ci-admission)'
        : 'Coordinator explicit hold-release ruling (see status note)',
      statusNote: r.status,
    }))
    .sort((a, b) => numOf(a.id) - numOf(b.id));

  const postSepRows = parsed.rows.filter((r) => r.inPostSepSection);
  const postSepHeldCount = activeHeld.filter((r) => r.inPostSepSection).length;
  const inHeaderRange = (n) => header.startId !== null && n >= header.startId && n <= header.endId;
  const heldOutsideHeaderRangeIds = activeHeld.filter((r) => !inHeaderRange(numOf(r.id))).map((r) => r.id);
  const activeIdNums = new Set(activeHeld.map((r) => numOf(r.id)));
  const headerRangeIdsNotHeld = [];
  if (header.startId !== null) {
    for (let i = header.startId; i <= header.endId; i++) if (!activeIdNums.has(i)) headerRangeIdsNotHeld.push(`Q-${i}`);
  }

  const postSepCountMatchesHeader = header.expectedCount !== null && postSepRows.length === header.expectedCount;
  const heldTotalMatchesHeader = header.expectedCount !== null && activeHeld.length === header.expectedCount;
  const backlogMatchesSection = backlogExpected === null || postSepRows.length === backlogExpected;
  const mismatch = !(postSepCountMatchesHeader && heldTotalMatchesHeader && backlogMatchesSection);

  const inactiveMentioningHoldIds = parsed.rows.filter((r) => r.isStatusHeld && r.isDone).map((r) => r.id).sort((a, b) => numOf(a) - numOf(b));

  return {
    sourceQueueSha256: sha256hex(q),
    sourceBacklogSha256: backlogText === undefined || backlogText === null ? null : sha256hex(backlogText),
    headerStartId: header.startId,
    headerEndId: header.endId,
    headerExpectedCount: header.expectedCount,
    postSepRowCount: postSepRows.length,
    postSepHeldCount,
    activeHeldTotal: activeHeld.length,
    activeHeldOutsidePostSepCount: activeHeld.length - postSepHeldCount,
    backlogExpected,
    heldOutsideHeaderRangeIds,
    headerRangeIdsNotHeld,
    inactiveMentioningHoldIds,
    checks: {
      postSepCountMatchesHeader,
      heldTotalMatchesHeader,
      backlogMatchesSection,
    },
    mismatch,
    activeHeld,
  };
}

const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').replace(/`/g, "'");
const idList = (ids) => (ids.length ? ids.join(', ') : 'none');

export function renderMarkdown(m) {
  const statusLabel = m.mismatch ? 'MISMATCH REPORTED (rows not edited by this generator)' : 'MATCH';
  const tag = (ok) => (ok ? 'MATCH' : 'MISMATCH');
  const lines = [
    '# Held-row index — queue rows under `LOCAL-ONLY HOLD` (generated)',
    '',
    '> Generated by `node scripts/held-row-index.mjs` (read-only generator; never edits `_docs/agent-queue/WORK_QUEUE.md` rows or header).',
    `> Source \`WORK_QUEUE.md\` SHA-256: \`${m.sourceQueueSha256}\``,
    m.sourceBacklogSha256 ? `> Source backlog doc SHA-256: \`${m.sourceBacklogSha256}\`` : '> Backlog doc not supplied (`--no-backlog`).',
    '',
    `## Overall cross-check: ${statusLabel}`,
    '',
    `Active held rows (status contains \`LOCAL-ONLY HOLD\` and status is not a terminal DONE/MERGED/CLOSED state): **${m.activeHeldTotal}** queue-wide (${m.postSepHeldCount} inside the Post-separation backlog section and ${m.activeHeldOutsidePostSepCount} in other sections).`,
    '',
    '| Check | Expected / reference | Actual measured from queue | Result |',
    '|---|---|---|---|',
    `| Post-separation section total rows vs header batch range Q-${m.headerStartId ?? '?'}..Q-${m.headerEndId ?? '?'} size | ${m.headerExpectedCount ?? 'unknown'} | ${m.postSepRowCount} | ${tag(m.checks.postSepCountMatchesHeader)} |`,
    `| Active held rows queue-wide vs header batch size | ${m.headerExpectedCount ?? 'unknown'} | ${m.activeHeldTotal} | ${tag(m.checks.heldTotalMatchesHeader)} |`,
    `| Post-separation section rows vs backlog doc task count | ${m.backlogExpected ?? 'not checked'} | ${m.postSepRowCount} | ${m.backlogExpected === null ? 'NOT CHECKED' : tag(m.checks.backlogMatchesSection)} |`,
    '',
    '### Set differences (IDs only; reported, never auto-fixed)',
    '',
    `- Active-held IDs outside the header batch range: ${idList(m.heldOutsideHeaderRangeIds)}`,
    `- IDs inside the header batch range not currently active-held in status: ${idList(m.headerRangeIdsNotHeld)}`,
    `- Terminal-status rows whose status text still mentions LOCAL-ONLY HOLD (excluded from active held list): ${idList(m.inactiveMentioningHoldIds)}`,
    '',
    'A MISMATCH means queue status strings and header batch metadata disagree (or rows carry holds across sections); this generator never edits rows or header to force agreement. Coordinator ruling / row owner updates status deliberately, never the generator.',
    '',
    `## Active held rows (${m.activeHeld.length})`,
    '',
    '| ID | Section | who | local-ok | Release condition | Hold / status note (verbatim) |',
    '|---|---|---|---|---|---|',
  ];
  for (const r of m.activeHeld) {
    lines.push(`| ${r.id} | ${esc(r.section.replace(/^##\s*/, ''))} | ${esc(r.who)} | ${esc(r.localOk)} | ${esc(r.releaseCondition)} | ${esc(r.statusNote)} |`);
  }
  lines.push('');
  return lines.join('\n');
}

function parseArgs(argv) {
  const out = { noBacklog: false, check: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--queue' || a === '--backlog' || a === '--out') { out[a.slice(2)] = argv[++i]; }
    else if (a === '--no-backlog') out.noBacklog = true;
    else if (a === '--check') out.check = true;
    else throw new Error(`unknown argument ${a}`);
  }
  return out;
}

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  try {
    const o = parseArgs(argv);
    const queuePath = resolve(process.cwd(), o.queue ?? '_docs/agent-queue/WORK_QUEUE.md');
    const outPath = resolve(process.cwd(), o.out ?? '_docs/agent-queue/HELD_ROW_INDEX.md');
    if (queuePath === outPath) { io.err('refused: output path equals queue input path'); return 2; }
    const queueText = readFileSync(queuePath, 'utf8');
    let backlogText;
    if (!o.noBacklog) {
      const bPath = resolve(process.cwd(), o.backlog ?? '_docs/separation/POST_SEPARATION_BACKLOG_2026-12-28.md');
      if (existsSync(bPath)) backlogText = readFileSync(bPath, 'utf8');
    }
    const model = buildIndexModel({ queueText, backlogText });
    const md = renderMarkdown(model);
    if (o.check) {
      const same = existsSync(outPath) && readFileSync(outPath, 'utf8') === md;
      io.out(JSON.stringify({ check: true, match: same, mismatch: model.mismatch, activeHeld: model.activeHeld.length }) + '\n');
      return same ? 0 : 1;
    }
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, md);
    io.out(JSON.stringify({ written: true, file: relative(process.cwd(), outPath) || basename(outPath), mismatch: model.mismatch, activeHeld: model.activeHeld.length, headerExpectedCount: model.headerExpectedCount }) + '\n');
    return 0;
  } catch (e) {
    io.err('held-row-index failed: ' + String(e?.message ?? 'error').slice(0, 120) + '\n');
    return 2;
  }
}

const isMain = (() => {
  try { return Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; }
})();
if (isMain) process.exitCode = main();
