#!/usr/bin/env node
// Claims checker (AH-V8). Read-only. Parses the "Active claims" table in section 0b of _docs/LLM_HANDOFF.md.
// Usage: scripts/claims-check.sh [--file F] [--now ISO] [--stale-hours N] [--all] <path> [<path> ...]
//   Reports (1) claims whose paths overlap the given paths, (2) stale claims (no dated status within N hours, default 24).
// Exit: 0 clean, 1 overlap with an active claim, 3 stale claim only, 2 usage/parse error.
import { readFileSync } from 'node:fs';

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const INACTIVE = /^\s*\**\s*(DONE|MERGED|REPORTED|CLOSED|ABANDONED|REMOVED|SUPERSEDED|RELEASED)\b/i;

export function sectionOf(text, marker = '## 0b') {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(marker));
  if (start < 0) throw new Error(`section "${marker}" not found`);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) if (/^## /.test(lines[i])) { end = i; break; }
  return lines.slice(start, end);
}

export function parseClaims(text) {
  const rows = [];
  const seen = new Map();
  for (const line of sectionOf(text)) {
    if (!line.startsWith('|')) continue;
    const cells = line.replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim());
    if (cells.length < 6 || /^-+$/.test(cells[0].replace(/[:\s]/g, '')) || /^agent$/i.test(cells[0])) continue;
    const [agent, area, pathsCell, branches, , ...rest] = cells;
    const status = rest.join('|');
    const key = `${agent}\u0000${pathsCell}`;
    const row = { agent, area, pathsCell, branches, status, paths: extractPaths(pathsCell), active: !INACTIVE.test(status), lastUpdate: lastDate(status) };
    if (seen.has(key)) {
      // Some agents repeated a row: identical-path rows are the same claim. The first row keeps its place, but a later ACTIVE row
      // (an agent re-claiming after an ABANDONED or DONE row) must not be hidden behind an inactive one (W450).
      const i = seen.get(key);
      if (row.active && !rows[i].active) rows[i] = row;
      continue;
    }
    seen.set(key, rows.length);
    rows.push(row);
  }
  return rows;
}

export function extractPaths(cell) {
  const out = new Set();
  const ticks = [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  for (const t of ticks) for (const part of t.split(/[\s,;]+/)) if (/[\/*.]/.test(part)) out.add(normalize(part));
  return [...out].filter(Boolean);
}

// Normalize to a segment-aware prefix: strip globs after the first wildcard, brace groups, trailing slashes.
export function normalize(p) {
  let s = p.trim().replace(/^\.\//, '');
  const w = s.search(/[*{[?]/);
  if (w >= 0) {
    s = s.slice(0, w);
    if (!s.endsWith('/')) s = s.slice(0, s.lastIndexOf('/') + 1); // partial segment before a glob: keep whole directories only
  }
  return s.replace(/\/+$/, '');
}

export function overlaps(a, b) {
  if (!a || !b) return false;
  return a === b || a.startsWith(b + '/') || b.startsWith(a + '/');
}

export function lastDate(status, year = 2026) {
  let best = null;
  const take = (d) => { if (!isNaN(d) && (best === null || d > best)) best = d; };
  for (const m of status.matchAll(/(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::\d{2})?Z?)?/g)) {
    take(m[4] ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : Date.UTC(+m[1], +m[2] - 1, +m[3], 23, 59));
  }
  for (const m of status.matchAll(/\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b/gi)) {
    take(Date.UTC(year, MONTHS[m[2].toLowerCase()], +m[1], 23, 59)); // date only: count to end of that day, avoids false stale
  }
  return best;
}

function pushUniq(arr, o) { if (!arr.some((x) => x.agent === o.agent && x.wanted === o.wanted && x.claimed === o.claimed)) arr.push(o); }

export function check(rows, wanted, now, staleHours = 24, all = false) {
  const want = wanted.map(normalize).filter(Boolean);
  const overlapsFound = [];
  for (const r of rows) {
    if (!r.active && !all) continue;
    for (const w of want) for (const p of r.paths) if (overlaps(w, p)) pushUniq(overlapsFound, { agent: r.agent, wanted: w, claimed: p, status: r.status.slice(0, 120) });
  }
  const limit = staleHours * 3600 * 1000;
  const stale = [];
  const relevant = new Set(overlapsFound.map((o) => o.agent));
  for (const r of rows) {
    if (!r.active) continue;
    if (want.length && !relevant.has(r.agent)) continue;
    if (stale.some((x) => x.agent === r.agent)) continue;
    if (r.lastUpdate === null) stale.push({ agent: r.agent, ageHours: null, reason: 'undated status' });
    else if (now - r.lastUpdate > limit) stale.push({ agent: r.agent, ageHours: Math.round((now - r.lastUpdate) / 3600000), reason: 'older than limit' });
  }
  return { overlaps: overlapsFound, stale };
}

function main(argv) {
  let file = '_docs/LLM_HANDOFF.md', now = Date.now(), staleHours = 24, all = false;
  const paths = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--file') file = argv[++i];
    else if (a === '--now') now = Date.parse(argv[++i]);
    else if (a === '--stale-hours') staleHours = Number(argv[++i]);
    else if (a === '--all') all = true;
    else if (a.startsWith('--')) { console.error(`unknown arg ${a}`); return 2; }
    else paths.push(a);
  }
  if (isNaN(now) || isNaN(staleHours)) { console.error('bad --now or --stale-hours'); return 2; }
  let rows;
  try { rows = parseClaims(readFileSync(file, 'utf8')); } catch (e) { console.error(`claims-check: ${e.message}`); return 2; }
  if (!rows.length) { console.error('claims-check: no claim rows parsed'); return 2; }
  const res = check(rows, paths, now, staleHours, all);
  console.log(`[claims] ${rows.length} claim rows (${rows.filter((r) => r.active).length} active), ${paths.length} path(s) checked`);
  for (const o of res.overlaps) console.log(`OVERLAP  ${o.wanted}  vs  ${o.agent}: ${o.claimed}  [${o.status}]`);
  for (const s of res.stale) console.log(`STALE    ${s.agent}: ${s.ageHours === null ? s.reason : `${s.ageHours}h since last dated status`}  (ask via mailbox REQUEST, do not edit their paths)`);
  if (!res.overlaps.length && !res.stale.length) console.log('CLEAN: no overlap, no stale claim');
  if (res.overlaps.length) { console.log('Action: path is claimed. Send a mailbox REQUEST to the owner; stale owner: wait for the deadline, then use an additive file.'); return 1; }
  return res.stale.length ? 3 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main(process.argv.slice(2)));
