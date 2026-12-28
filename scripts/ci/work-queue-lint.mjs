#!/usr/bin/env node
// Q-470: advisory lint for _docs/agent-queue/WORK_QUEUE.md (read-only, standard library only, no network).
// usage: node scripts/ci/work-queue-lint.mjs [file=_docs/agent-queue/WORK_QUEUE.md] [--summary] [--json] [--strict]
// Prints findings and exits 0; --strict exits 1 when there is any finding; usage errors exit 2.
// Not wired into any gate, workflow or hook (wiring is a separate decision).
// Allowed `who` names and the status vocabulary are read from the file header (`who` line, agents table,
// `Status values:` line); EXTENDED is the vocabulary proposed by Q-470, each entry needing an owner and a date or PR number.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RULES = ['duplicate-id', 'column-count', 'malformed-id', 'who-unknown', 'status-unknown', 'status-incomplete', 'hold-marker-missing', 'row-outside-table'];
export const EXTENDED = ['IN_PROGRESS', 'PR OPEN', 'REVIEW', 'PARTIAL', 'BUILT', 'BLOCKED'];
const IN_FLIGHT = new Set(['CLAIMED', 'IN_PROGRESS', 'PR OPEN', 'REVIEW', 'PARTIAL', 'BUILT']);
const DEFAULT_WHO = ['kimi', 'deepseek', 'cursor', 'claude', 'any'];
const DEFAULT_VOCAB = ['OPEN', 'CLAIMED', 'DONE'];
const HOLD = 'LOCAL-ONLY HOLD';
const COLUMNS = 5;
const ID_RE = /^Q-\d{3,}$/;
const DATE_RE = /(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)|(?<!\d)\d{4}Z(?!\w)|(?<!\d)\d{2}:\d{2}Z/;
const PR_RE = /\b(?:PR|MP|BC)\s*#?\d+\b|#\d+\b/i;
const BUCKETS = ['DONE', 'CLAIMED', 'OPEN_NOT_HELD', 'OPEN_HELD', 'BLOCKED', 'OTHER'];

// GitHub-flavoured split: every unescaped `|` is a cell boundary, even inside code spans.
export function splitCells(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { cur += '\\|'; i++; continue; }
    if (s[i] === '|') { cells.push(cur.trim()); cur = ''; continue; }
    cur += s[i];
  }
  cells.push(cur.trim());
  return cells;
}

const isDelimiter = (line) => /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line.trim());
const startsWith = (s, word) => s === word || (s.startsWith(word) && /[\s:(]/.test(s[word.length]));
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function parseHeader(lines) {
  const vocab = new Set();
  const who = new Set();
  const statusLine = lines.find((l) => /^Status values:/.test(l));
  if (statusLine) for (const m of statusLine.matchAll(/`([^`]+)`/g)) vocab.add(m[1].trim().split(/\s+/)[0]);
  const whoLine = lines.find((l) => /^`who`:/.test(l));
  if (whoLine) {
    const list = whoLine.replace(/^`who`:\s*/, '').split(/\.\s|\.$/)[0];
    for (const n of list.split(',')) if (n.trim()) who.add(n.trim().toLowerCase());
  }
  const agentsAt = lines.findIndex((l) => /^##\s+agents\s*$/i.test(l));
  if (agentsAt >= 0) {
    for (let i = agentsAt + 1; i < lines.length && !/^##\s/.test(lines[i]); i++) {
      const l = lines[i];
      if (!l.trim().startsWith('|') || isDelimiter(l)) continue;
      const name = splitCells(l)[0].toLowerCase();
      if (name && name !== 'agent') who.add(name);
    }
  }
  return {
    vocab: vocab.size ? vocab : new Set(DEFAULT_VOCAB),
    who: who.size ? [...who] : [...DEFAULT_WHO],
  };
}

export function parseQueue(text) {
  const lines = text.split(/\r?\n/);
  const header = parseHeader(lines);
  const rows = [];
  let section = '';
  let block = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^##\s/.test(line)) section = line.replace(/^##\s+/, '');
    if (!line.trim().startsWith('|')) { block = null; continue; }
    if (!block) {
      const valid = i + 1 < lines.length && isDelimiter(lines[i + 1]);
      block = { valid, first: valid ? splitCells(line)[0].toLowerCase() : '', start: i + 1 };
      if (valid) { i++; continue; }
    }
    if (isDelimiter(line)) continue;
    const cells = splitCells(line);
    const queueTable = block.valid && block.first === 'id';
    if (!queueTable && !/^q/i.test(cells[0])) continue;
    rows.push({ line: i + 1, id: cells[0], cells, section, inTable: block.valid, block: block.start });
  }
  return { header, rows };
}

function agentTokens(whoCell) {
  return whoCell
    .replace(/\([^)]*\)/g, '')
    .split(',')
    .map((e) => e.trim().split(/\s+/)[0].toLowerCase())
    .filter(Boolean);
}

function makeIsAllowed(allowed) {
  const set = new Set(allowed);
  return (name) => set.has(name) || (set.has('claude') && /^claude-[a-z0-9-]+$/.test(name));
}

function ownerRe(allowed) {
  const names = allowed.filter((n) => n !== 'any').map(escapeRe);
  return new RegExp(`(?<![\\w-])(?:${[...names, 'claude-[a-z0-9-]+'].join('|')})(?![\\w-])`, 'i');
}

export function classifyStatus(status, vocab) {
  const s = status.trim();
  for (const w of vocab) if (startsWith(s, w)) return { kind: 'header', word: w };
  for (const e of EXTENDED) if (startsWith(s, e)) return { kind: 'extended', word: e };
  return { kind: 'unknown', word: s.split(/\s+/)[0] || '' };
}

// A row is held when its section heading says so or its leading `[...]` tag does; prose mentions do not count.
const isHoldRow = (r) => r.section.includes(HOLD) || /^\[[^\]]*LOCAL-ONLY HOLD[^\]]*\]/.test(r.cells[1] || '');

function bucket(cls, status, holdRow) {
  if (cls.kind === 'unknown') return 'OTHER';
  if (cls.word === 'DONE') return 'DONE';
  if (cls.word === 'BLOCKED') return 'BLOCKED';
  if (cls.word === 'OPEN') return holdRow || status.includes(HOLD) ? 'OPEN_HELD' : 'OPEN_NOT_HELD';
  if (IN_FLIGHT.has(cls.word)) return 'CLAIMED';
  return 'OTHER';
}

export function lint(text) {
  const { header, rows } = parseQueue(text);
  const isAllowed = makeIsAllowed(header.who);
  const owner = ownerRe(header.who);
  const findings = [];
  const add = (rule, r, message) => findings.push({ rule, line: r.line, id: r.id, message });
  const firstSeen = new Map();
  const vocabulary = { header: header.vocab, outsideHeader: 0, outsideHeaderLastCell: 0, extended: 0, unknown: 0 };
  const loose = new Map();
  for (const r of rows) if (!r.inTable) loose.set(r.block, (loose.get(r.block) || 0) + 1);

  for (const r of rows) {
    if (!r.inTable && loose.has(r.block)) {
      const n = loose.get(r.block);
      loose.delete(r.block);
      add('row-outside-table', r, `${n} row${n === 1 ? '' : 's'} from here on not under a table header and delimiter (blank line or paragraph above), so they do not render as table rows`);
    }
    if (classifyStatus(r.cells[r.cells.length - 1], header.vocab).kind !== 'header') vocabulary.outsideHeaderLastCell++;
    if (!ID_RE.test(r.id)) add('malformed-id', r, `id "${r.id}" does not match Q-<3+ digits>`);
    if (firstSeen.has(r.id)) add('duplicate-id', r, `id ${r.id} repeated (first at line ${firstSeen.get(r.id)})`);
    else firstSeen.set(r.id, r.line);
    if (r.cells.length !== COLUMNS) add('column-count', r, `${r.cells.length} columns, expected ${COLUMNS} (an unescaped | splits a cell)`);

    if (r.cells.length >= 3) {
      const tokens = agentTokens(r.cells[2]);
      if (!tokens.length) add('who-unknown', r, '`who` is empty');
      const bad = tokens.filter((t) => !isAllowed(t));
      if (bad.length) add('who-unknown', r, `\`who\` names outside the allowed list: ${bad.join(', ')} (allowed: ${header.who.join(', ')}, claude-*)`);
    }
    if (r.cells.length < COLUMNS) continue;

    const status = r.cells[COLUMNS - 1];
    const cls = classifyStatus(status, header.vocab);
    if (cls.kind !== 'header') vocabulary.outsideHeader++;
    if (cls.kind === 'extended') vocabulary.extended++;
    if (cls.kind === 'unknown') {
      vocabulary.unknown++;
      add('status-unknown', r, `status "${status.slice(0, 60)}" is outside the header vocabulary (${[...header.vocab].join(', ')}) and the proposed extension (${EXTENDED.join(', ')})`);
    }
    if (cls.kind === 'extended' || cls.word === 'CLAIMED') {
      if (!owner.test(status)) add('status-incomplete', r, `${cls.word} status names no owner (an allowed agent)`);
      const refOk = cls.word === 'CLAIMED' ? DATE_RE.test(status) : DATE_RE.test(status) || PR_RE.test(status);
      if (!refOk) add('status-incomplete', r, cls.word === 'CLAIMED' ? 'CLAIMED status has no UTC date or time' : `${cls.word} status has no date or PR number`);
    }
    if (cls.word === 'DONE' && status.trim() === 'DONE') add('status-incomplete', r, 'DONE status carries no evidence');
    if (isHoldRow(r) && cls.word !== 'DONE' && !status.includes(HOLD)) add('hold-marker-missing', r, `row is under ${HOLD} but its status lacks the "${HOLD}" marker`);
  }
  const counts = Object.fromEntries(RULES.map((k) => [k, findings.filter((f) => f.rule === k).length]));
  return { rows: rows.length, findings, counts, vocabulary, allowedWho: header.who };
}

// One count per distinct agent named in `who` (claude-* folded into claude); TOTAL counts each row once.
export function summarize(text) {
  const { header, rows } = parseQueue(text);
  const isAllowed = makeIsAllowed(header.who);
  const empty = () => Object.fromEntries(BUCKETS.map((b) => [b, 0]));
  const out = {};
  for (const n of header.who) out[n.startsWith('claude-') ? 'claude' : n] ??= empty();
  out.TOTAL = empty();
  for (const r of rows) {
    if (r.cells.length < COLUMNS) continue;
    const status = r.cells[COLUMNS - 1];
    const b = bucket(classifyStatus(status, header.vocab), status, isHoldRow(r));
    out.TOTAL[b]++;
    const agents = new Set(agentTokens(r.cells[2]).filter(isAllowed).map((t) => (t.startsWith('claude-') ? 'claude' : t)));
    for (const a of agents) (out[a] ??= empty())[b]++;
  }
  return out;
}

export function formatSummary(s) {
  const head = ['agent', 'DONE', 'CLAIMED', 'OPEN not-held', 'OPEN held', 'BLOCKED', 'OTHER'];
  const body = Object.entries(s).map(([a, c]) => [a, ...BUCKETS.map((b) => String(c[b]))]);
  const w = head.map((h, i) => Math.max(h.length, ...body.map((r) => r[i].length)));
  const fmt = (r) => r.map((c, i) => c.padEnd(w[i])).join('  ').trimEnd();
  return [fmt(head), ...body.map(fmt)].join('\n');
}

function main(argv) {
  const flags = new Set(argv.filter((a) => a.startsWith('--')));
  const unknown = [...flags].filter((f) => !['--strict', '--summary', '--json'].includes(f));
  const files = argv.filter((a) => !a.startsWith('--'));
  if (unknown.length || files.length > 1) {
    console.error(`usage: work-queue-lint.mjs [file] [--summary] [--json] [--strict]${unknown.length ? ` (unknown: ${unknown.join(' ')})` : ''}`);
    return 2;
  }
  const file = files[0] || '_docs/agent-queue/WORK_QUEUE.md';
  if (!existsSync(file)) { console.error(`work-queue-lint: no such file: ${file}`); return 2; }
  const text = readFileSync(file, 'utf8');
  const res = lint(text);
  const summary = flags.has('--summary') ? summarize(text) : undefined;
  if (flags.has('--json')) {
    console.log(JSON.stringify({ file, ...res, vocabulary: { ...res.vocabulary, header: [...res.vocabulary.header] }, summary }, null, 2));
  } else {
    console.log(`work-queue-lint (advisory): ${file}: ${res.rows} rows, ${res.findings.length} findings`);
    for (const f of res.findings) console.log(`  L${f.line} ${f.id} ${f.rule}: ${f.message}`);
    console.log('findings by rule:');
    for (const k of RULES) console.log(`  ${k.padEnd(20)} ${res.counts[k]}`);
    const v = res.vocabulary;
    console.log(`status vocabulary: ${v.outsideHeader} rows outside the header vocabulary (${[...v.header].join(', ')}): ${v.extended} extended (${EXTENDED.join(', ')}), ${v.unknown} unknown`);
    console.log(`  reading the last cell instead of column ${COLUMNS}: ${v.outsideHeaderLastCell} (differs on column-count rows)`);
    if (summary) console.log(`\nper-owner summary (one count per agent named in \`who\`):\n${formatSummary(summary)}`);
  }
  return flags.has('--strict') && res.findings.length ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
