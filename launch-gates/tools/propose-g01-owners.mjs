#!/usr/bin/env node
// W249: PROPOSE (never apply) owners and scope tags for UNASSIGNED rows of the private G01 requirements ledger.
// Read-only. It never edits the ledger, never changes a row's label, severity or critical flag, never sets a gate.
// The only files it writes are in an --out directory that must be OUTSIDE this repository (private findings).
//   node propose-g01-owners.mjs [--private-dir <dir>] [--map <file>] [--out <dir>] [--json]
// Exit: 0 ok, 2 ledger or map not available / unsafe --out.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');

export const loadMap = (f = join(ROOT, 'launch-gates/traceability/g01-lane-owner-map.proposed.json')) => JSON.parse(readFileSync(f, 'utf8'));

// Flatten the ledger into rows without touching it. A row is "open critical" when the ledger marks it critical and
// its label is not BUILT (same floor the ledger builder uses; the checker itself reads the stored per-section integer).
export function flatten(ledger) {
  const rows = [];
  for (const s of ledger.sections ?? []) for (const r of s.requirements ?? []) rows.push({ ...r, section: s.id });
  return rows;
}

export function classifyRow(row, map) {
  const sec = map.sections[row.section];
  if (!sec) return { lane: 'UNMAPPED', product: 'UNMAPPED', theme: 'UNMAPPED', scope: 'UNMAPPED', accountable: 'UNASSIGNED', responsible: 'UNASSIGNED', tier: 'NONE', basis: 'section not in map' };
  let lane = sec.lane, note = '';
  for (const rule of sec.titleRules ?? []) {
    const byKind = rule.kind && row.kind === rule.kind;
    const byTitle = rule.match && new RegExp(rule.match, 'i').test(row.title ?? '');
    if (byKind || byTitle) { lane = rule.lane; note = rule.note ?? ''; break; }
  }
  const L = map.lanes[lane];
  let scope = sec.scope;
  if (scope === 'DEFER_CANDIDATE' && row.kind === 'prohibition') scope = 'PROHIBITION_KEEP';
  return {
    lane, product: (row.repo && map.repoToProduct[row.repo]) || sec.product, theme: sec.theme, scope,
    accountable: L.accountable, responsible: L.responsible, tier: L.tier, basis: [L.basis, note].filter(Boolean).join('; '),
  };
}

const isOpenCritical = (r) => r.critical === true && r.label !== 'BUILT';

export function propose(ledger, map) {
  const rows = flatten(ledger);
  const un = rows.filter((r) => r.owner === 'UNASSIGNED');
  const out = un.map((r) => ({ id: r.id, section: r.section, kind: r.kind, label: r.label, critical: r.critical === true, openCritical: isOpenCritical(r), repo: r.repo ?? '', ...classifyRow(r, map) }));
  const by = (key, pred = () => true) => {
    const m = {};
    for (const o of out.filter(pred)) { const k = typeof key === 'function' ? key(o) : o[key]; m[k] = (m[k] ?? 0) + 1; }
    return Object.fromEntries(Object.entries(m).sort());
  };
  const crit = (o) => o.openCritical;
  const summary = {
    schemaVersion: 1, kind: 'g01-owner-proposal-summary', proposalOnly: true,
    ledger: { rows: rows.length, unassigned: un.length, criticalOpenAll: rows.filter(isOpenCritical).length, criticalOpenUnassigned: out.filter(crit).length },
    unassignedByScope: by('scope'), criticalOpenUnassignedByScope: by('scope', crit),
    unassignedByLane: by('lane'), criticalOpenUnassignedByLane: by('lane', crit),
    unassignedByProduct: by('product'), unassignedByKind: by('kind'),
    unassignedByAccountableResponsible: by((o) => `${o.accountable} > ${o.responsible}`),
    criticalOpenByAccountableResponsible: by((o) => `${o.accountable} > ${o.responsible}`, crit),
    unassignedByTier: by('tier'), criticalOpenUnassignedByTier: by('tier', crit),
    unassignedBySection: by('section'), criticalOpenUnassignedBySection: by('section', crit),
    unmapped: out.filter((o) => o.scope === 'UNMAPPED').length,
  };
  return { rows: out, summary };
}

export function toCsv(rows) {
  const cols = ['id', 'section', 'kind', 'label', 'critical', 'openCritical', 'repo', 'product', 'lane', 'theme', 'scope', 'accountable', 'responsible', 'tier', 'basis'];
  const q = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => q(r[c])).join(','))].join('\n') + '\n';
}

const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const spec = JSON.parse(readFileSync(join(ROOT, 'launch-gates/traceability/sources.json'), 'utf8'));
  const dir = arg('--private-dir') ?? process.env[spec.privateDirEnv] ?? resolve(ROOT, spec.privateDirDefault);
  const lf = join(dir, spec.ledgerFile);
  if (!existsSync(lf) || !statSync(lf).isFile()) { console.error('propose-g01-owners: private ledger not available (set KIORLY_PRIVATE_DIR or --private-dir)'); process.exit(2); }
  const before = sha(lf);
  const map = loadMap(arg('--map'));
  const { rows, summary } = propose(JSON.parse(readFileSync(lf, 'utf8')), map);
  const out = arg('--out');
  if (out) {
    const o = resolve(out), rel = relative(ROOT, o);
    if (!(rel.startsWith('..') || resolve(rel) === rel)) { console.error('propose-g01-owners: --out must be outside this repository (private findings only)'); process.exit(2); }
    mkdirSync(o, { recursive: true });
    writeFileSync(join(o, 'g01-owner-proposal-rows.csv'), toCsv(rows));
    writeFileSync(join(o, 'g01-owner-proposal-summary.json'), JSON.stringify(summary, null, 2) + '\n');
  }
  if (sha(lf) !== before) { console.error('propose-g01-owners: ledger changed during the run (it must never)'); process.exit(2); }
  console.log(JSON.stringify(summary, null, 2));
}
