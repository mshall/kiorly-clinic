#!/usr/bin/env node
// NOT TEST EVIDENCE: this is a local fixture aggregate of operator-recorded results. It cannot satisfy an AH-C2 row; only the runbook window run on TEST and recorded can.
// AH-C2 criterion 8 aggregator (class A, risk 3). Pure and offline: reads ONE local JSON file holding the recorded results of the 7 window
// commands of `_docs/separation/C8_WINDOW_RUNBOOK_2026-12-28.md` (4 `verify` + 3 `orphans` of provider-group-sync.mjs) and derives the two
// metrics no tool emits (runbook section 5): databases_checked and bad_tables. No database, no network, no AWS. It never edits the manifest and
// never says MET (only the verifier does). Fail closed: a missing, duplicate, unknown or inconsistent line is a refusal.
// Input: { lines: [{ id, db, cmd: 'verify'|'orphans', exit, json: { status, bad?: string[], orphans?: number, fks?: [{ child, count }] } }] }
// Real `orphans` JSON (provider-services provider-group-sync.mjs): { status: CLEAN|ORPHANS, orphans, counts: [{ child, parent, columns, count }] }; legacy `fks` [{child,count}] still read.
// `REFUSED` status or exit 4 is a hard failure (HARD_REFUSED), never zero orphans. Marketplace `b2-verify.sh` prints text: a line may carry `text` with exactly one `orphan_rows=N` instead of `json`.
// Usage: node scripts/separation/c8-reconcile-aggregate.mjs --in results.json      Exit: 0 all clean, 1 refused or not clean, 2 unreadable input.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const DATABASES = ['kiorly_provider', 'kiorly_marketplace', 'platform'];
export const EXPECTED_LINES = [
  { id: 'p-verify', db: 'kiorly_provider', cmd: 'verify', status: 'VERIFIED' },
  { id: 'p-orphans', db: 'kiorly_provider', cmd: 'orphans', status: 'CLEAN' },
  { id: 'm-verify', db: 'kiorly_marketplace', cmd: 'verify', status: 'VERIFIED' },
  { id: 'm-orphans', db: 'kiorly_marketplace', cmd: 'orphans', status: 'CLEAN' },
  { id: 'k-orphans', db: 'platform', cmd: 'orphans', status: 'CLEAN' },
  { id: 'k-covered-p', db: 'platform', cmd: 'verify', status: 'VERIFIED' },
  { id: 'k-covered-m', db: 'platform', cmd: 'verify', status: 'VERIFIED' },
];
const CONN = /postgres(ql)?:\/\//i;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function aggregate(lines) {
  const refusals = [];
  const refuse = (code, message) => refusals.push({ code, message });
  const list = Array.isArray(lines) ? lines : [];
  if (CONN.test(JSON.stringify(list))) refuse('CONNECTION_STRING', 'input contains a connection string; remove it, never record URLs');
  const byId = new Map();
  for (const l of list) {
    if (!isObj(l) || typeof l.id !== 'string') { refuse('LINE_UNKNOWN', 'line without id'); continue; }
    if (!EXPECTED_LINES.some((e) => e.id === l.id)) { refuse('LINE_UNKNOWN', `unknown line ${l.id}`); continue; }
    if (byId.has(l.id)) { refuse('LINE_DUPLICATE', `duplicate line ${l.id}`); continue; }
    byId.set(l.id, l);
  }
  const bad = new Set();
  const okDbs = new Map(DATABASES.map((d) => [d, true]));
  for (const e of EXPECTED_LINES) {
    const l = byId.get(e.id);
    if (!l) { refuse('LINE_MISSING', `missing line ${e.id}`); okDbs.set(e.db, false); continue; }
    let clean = true;
    if (l.db !== e.db || l.cmd !== e.cmd) { refuse('DB_MISMATCH', `${e.id} must be ${e.cmd} on ${e.db}`); clean = false; }
    const j = isObj(l.json) ? l.json : {};
    if (l.exit !== 0) clean = false;
    if (l.exit === 4 || j.status === 'REFUSED') { refuse('HARD_REFUSED', `${e.id} was refused by the tool (exit ${l.exit}); nothing was counted`); okDbs.set(e.db, false); continue; }
    if (e.cmd === 'verify') {
      const b = Array.isArray(j.bad) ? j.bad.filter((x) => typeof x === 'string') : null;
      if (b === null) { refuse('BAD_MISSING', `${e.id} has no bad[]`); clean = false; }
      else { b.forEach((t) => bad.add(t)); if (b.length) { refuse('BAD_NOT_EMPTY', `${e.id} bad[] has ${b.length} table(s)`); clean = false; } }
    } else {
      const hasText = typeof l.text === 'string' && !isObj(l.json);
      if (hasText) {
        const m = [...l.text.matchAll(/(?:^|[\s(])orphan_rows=(\d+)\b/g)];
        if (m.length !== 1) { refuse('TEXT_UNPARSABLE', `${e.id} text needs exactly one orphan_rows=N`); clean = false; }
        else if (Number(m[0][1]) > 0) { bad.add(`<unknown:${e.id}>`); clean = false; }
      } else {
        const rows = Array.isArray(j.counts) ? j.counts : Array.isArray(j.fks) ? j.fks : [];
        // Fail closed: the real tool emits one counts[] row per foreign key; a CLEAN line with none is a vacuous scan (wrong --tables), never clean.
        if (rows.length === 0) { refuse('COUNTS_MISSING', `${e.id} has no counts[] rows (vacuous scan is not a clean scan)`); clean = false; }
        if (rows.some((f) => !isObj(f) || !Number.isInteger(f.count) || f.count < 0)) { refuse('COUNT_INVALID', `${e.id} has a counts[] row without a non-negative integer count`); clean = false; }
        const children = rows.filter((f) => isObj(f) && Number.isInteger(f.count) && f.count > 0);
        children.forEach((f) => bad.add(String(f.child)));
        if (!(j.orphans === 0) && children.length === 0) bad.add(`<unknown:${e.id}>`); // orphans reported without a child list: never zero
        if (j.orphans !== 0 || children.length) clean = false;
      }
    }
    if (l.exit === 0 && !(e.cmd === 'orphans' && typeof l.text === 'string' && !isObj(l.json)) && j.status !== e.status) { refuse('STATUS_MISMATCH', `${e.id} status ${j.status} is not ${e.status}`); clean = false; }
    if (!clean) okDbs.set(e.db, false);
  }
  const metrics = { databases_checked: [...okDbs.values()].filter(Boolean).length, bad_tables: bad.size };
  if (byId.size === 0) metrics.databases_checked = 0;
  const ok = refusals.length === 0 && metrics.databases_checked === 3 && metrics.bad_tables === 0;
  const summary = `${EXPECTED_LINES.map((e) => `${e.id}:${byId.get(e.id)?.exit ?? 'NA'}`).join(' ')} databases_checked=${metrics.databases_checked} bad_tables=${metrics.bad_tables} (local aggregate of operator-recorded results; not TEST evidence until the runbook window is run and recorded)`;
  return { ok, metrics, refusals, summary, kind: 'local_fixture_aggregate', notEvidence: true };
}

export const NOT_EVIDENCE_NOTE = 'NOTE: local fixture aggregate, NOT TEST evidence; it cannot satisfy an AH-C2 row.';

export const KIND_LINE = 'kind=local_fixture_aggregate';

// Single output helper: every path (valid, empty, exit 1, exit 2, unexpected failure) ends with KIND_LINE and NOT_EVIDENCE_NOTE via `finish`.
// A new path only returns an exit code from `run`; it cannot skip the marker lines.
function run(argv, say) {
  const i = argv.indexOf('--in');
  let input;
  try { if (i < 0) throw new Error('no --in'); input = JSON.parse(readFileSync(argv[i + 1], 'utf8')); } catch { say('usage: c8-reconcile-aggregate.mjs --in results.json (unreadable input)'); return 2; }
  const r = aggregate(input?.lines);
  say(r.summary);
  r.refusals.forEach((x) => say(`REFUSED ${x.code}: ${x.message}`));
  return r.ok ? 0 : 1;
}

export function main(argv, print = console.log) {
  const buf = [];
  let code;
  try { code = run(argv, (s) => buf.push(s)); } catch (e) { buf.push(`internal error: ${e?.message ?? e}`); code = 2; }
  const finish = (fn) => { buf.forEach((s) => fn(s)); fn(KIND_LINE); fn(NOT_EVIDENCE_NOTE); };
  finish(print);
  return code;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
