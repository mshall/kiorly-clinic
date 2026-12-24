#!/usr/bin/env node
// Gate G01 traceability checker (V20.2 section 13): original requirements traced, critical work and ownership
// conflicts cleared, active contributors aligned. Deterministic: no network, no secrets, no clock, stable output.
// It only OBSERVES. It never sets a gate status and never writes an evidence record.
//   node check-traceability.mjs [--private-dir <dir>] [--spec <file>] [--json]
// Exit: 0 no gaps, 1 gaps found, 2 private ledger directory not available (cannot observe).
// Private inputs (outside the repo, never committed): the original prompts, the requirements ledger
// (passport-queue/requirements-ledger.json) and the broadcast receipt ledgers. Committed input: traceability/sources.json.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');

export const GAP = {
  SOURCE_MISSING: 'SOURCE_MISSING', SOURCE_BYTES_MISMATCH: 'SOURCE_BYTES_MISMATCH', SOURCE_DIGEST_MISMATCH: 'SOURCE_DIGEST_MISMATCH',
  LEDGER_MISSING: 'LEDGER_MISSING', LEDGER_UNREADABLE: 'LEDGER_UNREADABLE', SECTION_MISSING: 'SECTION_MISSING',
  SECTION_UNRECONCILED: 'SECTION_UNRECONCILED', CRITICAL_OPEN: 'CRITICAL_OPEN',
  RECEIPTS_MISSING: 'RECEIPTS_MISSING', CONTRIBUTOR_NOT_ACKNOWLEDGED: 'CONTRIBUTOR_NOT_ACKNOWLEDGED',
  CONFLICTS_NOT_RECORDED: 'CONFLICTS_NOT_RECORDED', CONFLICT_UNRESOLVED: 'CONFLICT_UNRESOLVED',
};

export const sectionIds = ({ first, last, prefix, width }) => Array.from({ length: last - first + 1 }, (_, i) => `${prefix}${String(first + i).padStart(width, '0')}`);

// ---- sources: every declared original exists privately with the recorded byte count and SHA-256
export function checkSources(spec, dir) {
  const gaps = [], items = [];
  for (const s of spec.sources) {
    const f = join(dir, s.file);
    if (!existsSync(f) || !statSync(f).isFile()) { gaps.push({ code: GAP.SOURCE_MISSING, ref: s.id, detail: `original ${s.id} not found in private storage` }); items.push({ id: s.id, state: 'SOURCE_MISSING' }); continue; }
    const buf = readFileSync(f);
    const sha = createHash('sha256').update(buf).digest('hex');
    if (buf.length !== s.bytes) gaps.push({ code: GAP.SOURCE_BYTES_MISMATCH, ref: s.id, detail: `${s.id} has ${buf.length} bytes, recorded ${s.bytes}` });
    if (sha !== s.sha256) gaps.push({ code: GAP.SOURCE_DIGEST_MISMATCH, ref: s.id, detail: `${s.id} sha256 differs from the recorded digest` });
    items.push({ id: s.id, state: buf.length === s.bytes && sha === s.sha256 ? 'VERIFIED' : 'MISMATCH' });
  }
  return { gaps, items, counts: { declared: spec.sources.length, verified: items.filter((i) => i.state === 'VERIFIED').length } };
}

// ---- sections S00-S32 reconciled against the requirements ledger; unresolved critical items must be 0
export function checkLedger(spec, dir) {
  const ids = sectionIds(spec.sections);
  const f = join(dir, spec.ledgerFile);
  const counts = { expectedSections: ids.length, reconciledSections: 0, unresolvedCritical: 0 };
  if (!existsSync(f)) return { gaps: [{ code: GAP.LEDGER_MISSING, ref: spec.ledgerFile, detail: `requirements ledger not found; ${ids.length} sections (${ids[0]}-${ids[ids.length - 1]}) cannot be reconciled` }], counts };
  let led; try { led = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { return { gaps: [{ code: GAP.LEDGER_UNREADABLE, ref: spec.ledgerFile, detail: 'requirements ledger is not valid JSON' }], counts }; }
  const byId = new Map((Array.isArray(led.sections) ? led.sections : []).map((s) => [s.id, s]));
  const gaps = [];
  for (const id of ids) {
    const s = byId.get(id);
    if (!s) { gaps.push({ code: GAP.SECTION_MISSING, ref: id, detail: `${id} absent from the ledger` }); continue; }
    const evid = Array.isArray(s.evidence) && s.evidence.length > 0;
    if (s.reconciled !== true || !evid) { gaps.push({ code: GAP.SECTION_UNRECONCILED, ref: id, detail: `${id} ${s.reconciled !== true ? 'not marked reconciled' : 'has no evidence links'}` }); }
    else counts.reconciledSections++;
    const open = Number.isInteger(s.criticalOpen) ? s.criticalOpen : 0;
    counts.unresolvedCritical += open;
    if (open > 0) gaps.push({ code: GAP.CRITICAL_OPEN, ref: id, detail: `${id} has ${open} unresolved critical item(s)` });
    else if (!Number.isInteger(s.criticalOpen)) gaps.push({ code: GAP.SECTION_UNRECONCILED, ref: id, detail: `${id} criticalOpen is not an integer` });
  }
  return { gaps, counts };
}

// ---- contributors: every receipt row must be ACKNOWLEDGED (a mailbox file proves POSTED only)
export function parseReceipts(md) {
  const rows = [];
  for (const line of md.split('\n')) {
    if (!line.startsWith('|')) continue;
    const c = line.split('|').slice(1, -1).map((x) => x.trim());
    if (c.length < 2 || /^-+$/.test(c[0].replace(/[:\s]/g, '')) || /^agent/i.test(c[0])) continue;
    rows.push({ contributor: c[0], status: c[1] });
  }
  // later bullet lines "- <first word of contributor>...: STATUS ..." update that contributor (latest line wins)
  for (const line of md.split('\n')) {
    const m = /^- (\S+)[^:]*:\s*([A-Z_]+)\b/.exec(line);
    if (!m) continue;
    const row = rows.find((r) => r.contributor.startsWith(m[1]));
    if (row) row.status = m[2];
  }
  return rows;
}
export function checkContributors(spec, dir) {
  const gaps = [], counts = { contributors: 0, acknowledged: 0 };
  for (const rel of spec.contributorReceipts) {
    const f = join(dir, rel);
    if (!existsSync(f)) { gaps.push({ code: GAP.RECEIPTS_MISSING, ref: rel, detail: 'broadcast receipt ledger not found' }); continue; }
    for (const r of parseReceipts(readFileSync(f, 'utf8'))) {
      counts.contributors++;
      if (/^ACKNOWLEDGED\b/.test(r.status)) counts.acknowledged++;
      else gaps.push({ code: GAP.CONTRIBUTOR_NOT_ACKNOWLEDGED, ref: `${rel.split('/')[1]}:${r.contributor}`, detail: `status ${r.status.split(/[ ,;(]/)[0]}` });
    }
  }
  return { gaps, counts };
}

// ---- ownership conflicts: recorded in the requirements ledger as ownershipConflicts[{id, resolved}]; all must be resolved.
// (A text overlap heuristic over the claims table was tried and rejected: wording, repos and statuses vary, so it only produced noise.)
export function checkConflicts(spec, dir) {
  const f = join(dir, spec.ledgerFile);
  const counts = { recorded: 0, unresolved: 0 };
  let led; try { led = JSON.parse(readFileSync(f, 'utf8')); } catch { return { gaps: [], counts, unobserved: true }; }
  if (!Array.isArray(led.ownershipConflicts)) return { gaps: [{ code: GAP.CONFLICTS_NOT_RECORDED, ref: 'ownershipConflicts', detail: 'ledger has no ownershipConflicts list (ownership state unknown)' }], counts };
  const gaps = [];
  for (const c of led.ownershipConflicts) { counts.recorded++; if (c.resolved !== true) { counts.unresolved++; gaps.push({ code: GAP.CONFLICT_UNRESOLVED, ref: String(c.id), detail: `ownership conflict ${c.id} unresolved` }); } }
  return { gaps, counts };
}

export function run({ spec, privateDir }) {
  const sources = checkSources(spec, privateDir), ledger = checkLedger(spec, privateDir), contributors = checkContributors(spec, privateDir), conflicts = checkConflicts(spec, privateDir);
  const gaps = [...sources.gaps, ...ledger.gaps, ...contributors.gaps, ...conflicts.gaps];
  const byCode = {}; for (const g of gaps) byCode[g.code] = (byCode[g.code] ?? 0) + 1;
  return {
    schemaVersion: 1, gate: 'G01', ok: gaps.length === 0, gapCount: gaps.length, gapsByCode: Object.fromEntries(Object.entries(byCode).sort()),
    counts: { sources: sources.counts, ledger: ledger.counts, contributors: contributors.counts, conflicts: conflicts.counts }, gaps,
  };
}

export function resolvePrivateDir(spec, argDir, env = process.env) {
  const d = argDir ?? env[spec.privateDirEnv] ?? resolve(ROOT, spec.privateDirDefault);
  return existsSync(d) && statSync(d).isDirectory() ? resolve(d) : null;
}
export const loadSpec = (f = join(ROOT, 'launch-gates/traceability/sources.json')) => JSON.parse(readFileSync(f, 'utf8'));

function arg(n) { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; }
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const spec = loadSpec(arg('--spec'));
  const dir = resolvePrivateDir(spec, arg('--private-dir'));
  if (!dir) { console.error('G01 traceability: private ledger directory not available (set KIORLY_PRIVATE_DIR or --private-dir); cannot observe'); process.exit(2); }
  const res = run({ spec, privateDir: dir });
  if (process.argv.includes('--json')) console.log(JSON.stringify(res, null, 2));
  else {
    console.log(`G01 traceability: ${res.ok ? 'OK' : 'GAPS'} (${res.gapCount})`);
    console.log(`sources ${res.counts.sources.verified}/${res.counts.sources.declared} verified; sections ${res.counts.ledger.reconciledSections}/${res.counts.ledger.expectedSections} reconciled, critical open ${res.counts.ledger.unresolvedCritical}; contributors ${res.counts.contributors.acknowledged}/${res.counts.contributors.contributors} acknowledged; ownership conflicts ${res.counts.conflicts.unresolved} unresolved of ${res.counts.conflicts.recorded} recorded`);
    for (const g of res.gaps) console.log(`  ${g.code} ${g.ref}: ${g.detail}`);
  }
  process.exit(res.ok ? 0 : 1);
}
