#!/usr/bin/env node
// W717 AH-C2 criterion 4 (non-owned models accounted): INDEPENDENT recomputation.
// Own parser over a service schema.prisma, the owner map (model -> PLATFORM|MARKETPLACE|PROVIDER|ALL) and an optional source tree with a zone map.
// It does NOT import, spawn or read the output of the derive script, the W538 scan, the T-A8 report or ah-c2-verify. Offline, read-only, no network.
// Prints counts and digests only (model names only with --names, and only the ones that differ). It never prints MET: the strongest verdict is
// ELIGIBLE_FOR_COORDINATOR, reached only with a matching record from a different model family (the author family is `claude`).
// Usage: node ah-c2-c4-independent.mjs --schema <schema.prisma> --owners <model-databases.json> [--service PROVIDER] --claimed <table.md>
//          [--claimed-count N] [--src <dir> --zones <zones.json> [--zone-set MARKETPLACE,SHARED] [--reach-service MARKETPLACE] [--claimed-reach N]]
//          [--verifier-record <json>] [--json <out>] [--names]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const TOOL = 'ah-c2-c4-independent/0.1.0';
export const AUTHOR_FAMILY = 'claude';
export const OWNERS = ['PLATFORM', 'MARKETPLACE', 'PROVIDER', 'ALL'];

export const sha256Hex = (s) => createHash('sha256').update(s).digest('hex');
export const digestOf = (names) => sha256Hex([...names].sort().join('\n'));

/** Prisma models: name -> { table }. Own line parser (no Prisma dependency). */
export function parseModels(schemaText) {
  const out = new Map();
  for (const m of schemaText.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    out.set(m[1], { table: m[2].match(/@@map\("([^"]+)"\)/)?.[1] ?? m[1] });
  }
  return out;
}

/** Claimed table: rows `| Model | OWNER | class | [expires_when] |`. Header and separator rows are skipped (owner must be a known token). */
export function parseClaimTable(md) {
  const rows = [];
  for (const line of md.split('\n')) {
    const c = line.trim().replace(/^\||\|$/g, '').split('|').map((x) => x.trim());
    if (c.length < 3 || !/^\w+$/.test(c[0]) || !OWNERS.includes(c[1])) continue;
    rows.push({ model: c[0], owner: c[1], cls: c[2], expiry: c[3] ?? '' });
  }
  return rows;
}

/** Non-owned set of one service: models in its schema whose owner is neither the service nor ALL. Models absent from the owner map are `unmapped`, never counted as owned. */
export function computeNonOwned(models, owners, service) {
  const ownedBy = new Set([service, 'ALL']);
  const nonOwned = new Set(); const unmapped = new Set(); let owned = 0;
  for (const name of models.keys()) {
    const o = owners[name];
    if (o === undefined) { unmapped.add(name); continue; }
    if (ownedBy.has(o)) owned += 1; else nonOwned.add(name);
  }
  return { nonOwned, unmapped, owned };
}

export function diffSets(a, b) {
  const onlyA = [...a].filter((x) => !b.has(x)).sort();
  const onlyB = [...b].filter((x) => !a.has(x)).sort();
  const common = [...a].filter((x) => b.has(x)).length;
  return { onlyA, onlyB, common };
}

/** dir -> zone from either a classification.json (`modules: { dir: { zone } }`) or a module-zones.json (`{ Module: { dir, zone } }`). */
export function loadDirZones(json) {
  const dz = {};
  if (json && json.modules) for (const [dir, v] of Object.entries(json.modules)) dz[dir] = v.zone;
  else for (const v of Object.values(json ?? {})) if (v && typeof v === 'object' && v.dir && v.zone) dz[v.dir] ??= v.zone;
  return dz;
}

const OPS = 'findMany|findFirst|findUnique|findUniqueOrThrow|findFirstOrThrow|count|aggregate|groupBy|create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany';
const DELEGATE = new RegExp(`\\.\\s*([a-z]\\w*)\\s*\\.\\s*(?:${OPS})\\s*(?:<[^>(]*>)?\\(`, 'g');
const RAW = /(?:from|join|into|update)\s+(?:"public"\.)?"(\w+)"/gi;
const isTestFile = (p) => /\.(spec|test|e2e-spec|int\.spec)\.[tj]sx?$/.test(p) || /(^|\/)(test|__tests__|fixtures?)\//.test(p);

/** Static reach: which models are named by non-test files, grouped by the zone of the file's top-level module directory. */
export function reachByZone(files, dirZones, universe, zones) {
  const zoneSet = new Set(zones);
  const lower = new Map([...universe].map((m) => [m[0].toLowerCase() + m.slice(1), m]));
  const reached = new Map(); // model -> Set(zone)
  const filesByZone = {}; let skippedTests = 0; let unclassifiedFiles = 0;
  for (const f of files) {
    if (isTestFile(f.path)) { skippedTests += 1; continue; }
    const dir = f.path.split('/')[0];
    const zone = dirZones[dir];
    if (zone === undefined) { unclassifiedFiles += 1; continue; }
    if (!zoneSet.has(zone)) continue;
    filesByZone[zone] = (filesByZone[zone] ?? 0) + 1;
    const names = new Set();
    for (const m of f.text.matchAll(DELEGATE)) { const mod = lower.get(m[1]); if (mod) names.add(mod); }
    for (const m of f.text.matchAll(RAW)) if (universe.has(m[1])) names.add(m[1]);
    for (const n of names) { if (!reached.has(n)) reached.set(n, new Set()); reached.get(n).add(zone); }
  }
  return { reached, filesByZone, skippedTests, unclassifiedFiles };
}

function foreignRecord(rec, ownDigest) {
  if (!rec || typeof rec !== 'object') return { ok: false, why: 'no record' };
  const fam = String(rec.family ?? '').toLowerCase();
  if (!fam) return { ok: false, why: 'record has no family' };
  if (fam === AUTHOR_FAMILY) return { ok: false, why: 'same family as the author' };
  if (!/^[0-9a-f]{40}$/.test(String(rec.sha ?? ''))) return { ok: false, why: 'record has no commit sha' };
  if (rec.nonOwnedDigest !== ownDigest) return { ok: false, why: 'record digest differs from the recomputed digest' };
  return { ok: true, why: 'foreign-family record with matching digest' };
}

export function verify(inp) {
  const models = parseModels(inp.schemaText);
  const nonOwned = computeNonOwned(models, inp.owners, inp.service);
  const claimRows = parseClaimTable(inp.claimText);
  const claimed = new Set(claimRows.map((r) => r.model));
  const d = diffSets(nonOwned.nonOwned, claimed);
  const withoutExpiry = claimRows.filter((r) => !r.expiry).length;
  const claimedCount = inp.claimedCount ?? claimRows.length;
  const digest = digestOf(nonOwned.nonOwned);
  const reasons = [];
  if (nonOwned.nonOwned.size !== claimedCount) reasons.push(`count ${nonOwned.nonOwned.size} != claimed ${claimedCount}`);
  if (d.onlyA.length) reasons.push(`${d.onlyA.length} non-owned model(s) absent from the claimed table`);
  if (d.onlyB.length) reasons.push(`${d.onlyB.length} claimed model(s) no longer non-owned`);
  if (nonOwned.unmapped.size) reasons.push(`${nonOwned.unmapped.size} schema model(s) missing from the owner map`);
  if (withoutExpiry) reasons.push(`${withoutExpiry} claimed row(s) without owner-and-expiry`);
  const aligned = reasons.length === 0;
  const rec = foreignRecord(inp.record, digest);
  const report = {
    tool: TOOL, label: 'FIXTURE_TESTED tool; measurement is CODE-READ of the inputs given', service: inp.service,
    schemaModels: models.size, owned: nonOwned.owned,
    recomputed: { nonOwned: nonOwned.nonOwned.size, unmapped: nonOwned.unmapped.size, digest },
    claimed: { rows: claimRows.length, claimedCount, digest: digestOf(claimed), rowsWithoutExpiry: withoutExpiry },
    diff: { common: d.common, recomputedOnly: d.onlyA.length, claimedOnly: d.onlyB.length },
    reasons,
    record: inp.record ? { accepted: rec.ok, why: rec.why } : { accepted: false, why: 'no record' },
    criterion4: aligned ? (rec.ok ? 'ELIGIBLE_FOR_COORDINATOR' : 'AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD') : 'NOT_MET',
  };
  if (inp.names) report.names = { recomputedOnly: d.onlyA, claimedOnly: d.onlyB, unmapped: [...nonOwned.unmapped].sort() };
  if (inp.reach) {
    const universe = new Set(Object.keys(inp.owners));
    const r = reachByZone(inp.reach.files, inp.reach.dirZones, universe, inp.reach.zones);
    const ownedBy = new Set([inp.reach.service, 'ALL']);
    const nonOwnedReached = [...r.reached.keys()].filter((m) => !ownedBy.has(inp.owners[m]));
    const perZone = {};
    for (const [m, zs] of r.reached) if (!ownedBy.has(inp.owners[m])) for (const z of zs) perZone[z] = (perZone[z] ?? 0) + 1;
    report.reach = {
      label: 'CODE-READ, lower bound (static delegate calls and quoted table names in raw SQL)', service: inp.reach.service, zones: [...inp.reach.zones],
      nonOwnedReached: nonOwnedReached.length, perZone, digest: digestOf(nonOwnedReached), filesByZone: r.filesByZone,
      skippedTestFiles: r.skippedTests, unclassifiedFiles: r.unclassifiedFiles,
      claimed: inp.claimedReach ?? null, matchesClaim: inp.claimedReach == null ? null : nonOwnedReached.length === inp.claimedReach,
    };
    if (inp.names) report.names.reached = nonOwnedReached.sort();
  }
  return report;
}

function walk(root, rel = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== 'dist') out.push(...walk(root, p)); }
    else if (/\.[tj]sx?$/.test(e.name)) out.push({ path: p, text: fs.readFileSync(path.join(root, p), 'utf8') });
  }
  return out;
}

export function main(argv = process.argv.slice(2)) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const need = (k) => { const v = arg(k); if (!v) { console.error(`missing ${k}`); process.exit(2); } return v; };
  const inp = {
    schemaText: fs.readFileSync(need('--schema'), 'utf8'),
    owners: JSON.parse(fs.readFileSync(need('--owners'), 'utf8')),
    service: arg('--service') ?? 'PROVIDER',
    claimText: fs.readFileSync(need('--claimed'), 'utf8'),
    claimedCount: arg('--claimed-count') ? Number(arg('--claimed-count')) : undefined,
    names: argv.includes('--names'),
    record: arg('--verifier-record') ? JSON.parse(fs.readFileSync(arg('--verifier-record'), 'utf8')) : undefined,
  };
  if (arg('--src')) {
    inp.reach = {
      files: walk(arg('--src')), dirZones: loadDirZones(JSON.parse(fs.readFileSync(need('--zones'), 'utf8'))),
      zones: (arg('--zone-set') ?? 'MARKETPLACE,SHARED').split(','), service: arg('--reach-service') ?? 'MARKETPLACE',
    };
    inp.claimedReach = arg('--claimed-reach') ? Number(arg('--claimed-reach')) : undefined;
  }
  const report = verify(inp);
  if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  return report.criterion4 === 'NOT_MET' ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.exitCode = main();
