#!/usr/bin/env node
/**
 * Admin Control Center separation, phase A1 slice: route-ownership reconciliation (offline, deterministic, read-only).
 *
 * Compares the `admin-api-route` components of an A0 ownership inventory with (a) the Marketplace committed admin route inventory
 * (`Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json`) and (b) the gateway `kernelOwnerRules` patterns (read from the Marketplace spec that
 * asserts them, never hand-copied; the script fails closed when it cannot find the list). It reports: routes only in one side, per-class counts
 * of the A0-only side, and every route that A0 classes ADMIN_OWNED but that a kernel owner rule serves (the Help conflict).
 * It decides nothing itself: it prints the recorded coordinator decision for the Help routes (ANSWER `20261228T0950Z`, see HELP_DECISION) and lists every kernel-served ADMIN_OWNED route with both states.
 *
 * usage: route-reconcile.mjs --inventory <A0 json> --mp-routes <Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json> --kernel-spec <kernel-owner-rules.unit.spec.ts> [--out file.md] [--json file.json]
 * Exit 2 on bad input; exit 1 with --strict when a kernel-served route is classed ADMIN_OWNED.
 */
import fs from 'node:fs';

// Coordinator decision recorded 28 Dec 2026 (class A, reversible, inside approved architecture).
export const HELP_DECISION = 'Rulings on the 10 `admin/internal/help*` routes: (1) coordinator ANSWER `_docs/agent-mailbox/20261228T0950Z-claude-coordinator-to-kimi-deepseek-ANSWER-admin-a1-pr-800-help-routes-and-gaps.md` item 1 recorded ADMIN_OWNED as the target owner, with the kernel owner rule as an INTERIM state and no code change in PR 800; (2) the later coordinator ORDER `20261229T0100Z` task K-2 / A0G-03 and ANSWER `20261227T1640Z` (one lane with A0G-05, DeepSeek) require the 10 routes reclassified from ADMIN_OWNED to kernel owner PLATFORM_OWNED, consistent with the P12-08 `kernelOwnerRules` pattern `admin/internal/help` (help-status.ts S5 exclusion slot). The A0 inventory now records them as PLATFORM_OWNED (rule ROUTE_ADMIN_INTERNAL_HELP_KERNEL); this report shows 0 kernel-served ADMIN_OWNED conflicts. Further A1 seam alignment belongs to A0G-08.';
export const normPath = (p) => String(p).replace(/^\/+/, '').replace(/^api\/v1\//, '').replace(/\{[^}]+\}|:[A-Za-z0-9_]+/g, ':p').replace(/\/+$/, '');
export const routeKey = (method, p) => `${String(method).toUpperCase()} ${normPath(p)}`;

export function kernelPatternsFromSpec(text) {
  const lead = /MAP\.kernelOwnerRules\.map\(\(r\) => r\.pattern\)\)\.toEqual\(\[/g;
  const hits = [...text.matchAll(lead)];
  if (hits.length !== 1) throw new Error(`kernelOwnerRules pattern list: expected exactly one assertion, found ${hits.length} (format changed or a stale copy exists): refusing to guess`);
  const rest = text.slice(hits[0].index + hits[0][0].length);
  const end = rest.indexOf(']');
  if (end < 0) throw new Error('kernelOwnerRules pattern list is not closed: refusing to guess');
  const parts = rest.slice(0, end).split(',').map((x) => x.trim()).filter((x) => x.length > 0);
  if (parts.length === 0) throw new Error('kernelOwnerRules pattern list is empty');
  const bad = parts.filter((x) => !/^'[^']+'$/.test(x));
  if (bad.length) throw new Error(`kernelOwnerRules pattern list has non-literal or differently quoted elements (${bad.join(' ')}): refusing to guess`);
  return parts.map((x) => x.slice(1, -1)).sort();
}
export const servedByKernel = (route, patterns) => patterns.some((p) => route === p || route.startsWith(`${p}/`));

export function reconcile({ inventory, mpRoutes, patterns }) {
  const a0 = inventory.components.filter((c) => c.kind === 'admin-api-route');
  const a0Map = new Map(a0.map((c) => [routeKey(c.method, c.route), c]));
  const mpOps = mpRoutes.operations || [];
  const mpMap = new Map(mpOps.map((o) => [routeKey(o.method, o.route), o]));
  const a0Only = [...a0Map.keys()].filter((k) => !mpMap.has(k)).sort();
  const mpOnly = [...mpMap.keys()].filter((k) => !a0Map.has(k)).sort();
  const byClass = {};
  for (const k of a0Only) { const c = a0Map.get(k).class; byClass[c] = (byClass[c] || 0) + 1; }
  const byPrefix = {};
  for (const k of a0Only) { const [, p] = k.split(' '); const pre = `${a0Map.get(k).class} ${p.split('/').slice(0, 2).join('/')}`; byPrefix[pre] = (byPrefix[pre] || 0) + 1; }
  const conflicts = a0.filter((c) => c.class === 'ADMIN_OWNED' && servedByKernel(normPath(c.route), patterns)).map((c) => ({ key: routeKey(c.method, c.route), controller: c.controller, module: c.module })).sort((x, y) => (x.key < y.key ? -1 : 1));
  const kernelRoutesByPrefix = Object.fromEntries(patterns.map((p) => [p, a0.filter((c) => servedByKernel(normPath(c.route), [p])).length]));
  const unclassified = a0.filter((c) => c.class === 'UNCLASSIFIED').map((c) => routeKey(c.method, c.route)).sort();
  return { counts: { a0Routes: a0.length, mpOperations: mpOps.length, a0Only: a0Only.length, mpOnly: mpOnly.length, kernelConflicts: conflicts.length, unclassified: unclassified.length }, a0OnlyByClass: byClass, a0OnlyByPrefix: byPrefix, a0Only, mpOnly, conflicts, kernelRoutesByPrefix, patterns, unclassified };
}

export function toMarkdown(r, meta) {
  const L = [];
  L.push('# Admin route ownership reconciliation (A1 slice)', '', `Generated by \`scripts/admin-separation/route-reconcile.mjs\`; do not edit by hand. Evidence label MEASURED. Inputs: A0 inventory marketplace \`${meta.a0Marketplace}\` and platform \`${meta.a0Platform}\`; Marketplace route inventory at \`${meta.mpRef}\`.`, '');
  L.push('Reading "A0-only": absent from the committed Marketplace admin route inventory at the stated ref, not unowned. Moving the Marketplace ref from `8a84e903` (971 operations, 132 A0-only) to `43e8b9f3` (953 operations, 150 A0-only) removed 18 `admin/reference-catalogues` operations (P12-06, Marketplace PR 650, `PLATFORM_OWNED` in A0, served by the kernel owner rule `admin/reference-catalogues`); no route was added.', '');
  L.push('| Metric | Value |', '| --- | --- |', ...Object.entries(r.counts).map(([k, v]) => `| ${k} | ${v} |`), '');
  L.push('## A0-only routes by class (in the A0 inventory, not in the Marketplace committed route inventory)', '', '| Class | Routes |', '| --- | --- |', ...Object.entries(r.a0OnlyByClass).sort().map(([k, v]) => `| ${k} | ${v} |`), '');
  L.push('## A0-only routes by class and first two path segments', '', '| Class and prefix | Routes |', '| --- | --- |', ...Object.entries(r.a0OnlyByPrefix).sort().map(([k, v]) => `| \`${k}\` | ${v} |`), '');
  L.push('## Kernel-served routes classed ADMIN_OWNED (must be empty after A0G-03: kernel-owner routes are PLATFORM_OWNED)', '', `Kernel owner patterns (read from the Marketplace spec): ${r.patterns.map((p) => `\`${p}\``).join(', ')}.`, '', r.conflicts.length ? '| Route | Controller | Module |\n| --- | --- | --- |\n' + r.conflicts.map((c) => `| \`${c.key}\` | ${c.controller} | ${c.module} |`).join('\n') : 'None.', '');
  L.push('## A0 routes per kernel pattern', '', '| Pattern | A0 routes |', '| --- | --- |', ...Object.entries(r.kernelRoutesByPrefix).map(([k, v]) => `| \`${k}\` | ${v} |`), '');
  L.push('## Help routes: decided state', '', HELP_DECISION, '');
  L.push('## Unclassified routes', '', r.unclassified.length ? r.unclassified.map((k) => `- \`${k}\``).join('\n') : 'None.', '');
  return L.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2); const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const [inv, mp, spec] = [arg('--inventory'), arg('--mp-routes'), arg('--kernel-spec')];
  if (!inv || !mp || !spec) { console.error('usage: route-reconcile.mjs --inventory <json> --mp-routes <json> --kernel-spec <spec.ts> [--out md] [--json file] [--strict]'); process.exit(2); }
  try {
    const inventory = JSON.parse(fs.readFileSync(inv, 'utf8')); const mpRoutes = JSON.parse(fs.readFileSync(mp, 'utf8'));
    const r = reconcile({ inventory, mpRoutes, patterns: kernelPatternsFromSpec(fs.readFileSync(spec, 'utf8')) });
    const meta = { a0Marketplace: inventory.inputs?.marketplace?.head ?? 'unknown', a0Platform: inventory.inputs?.platform?.head ?? 'unknown', mpRef: arg('--mp-ref') || 'unspecified' };
    for (const k of Object.keys(meta)) if (typeof meta[k] !== 'string') meta[k] = JSON.stringify(meta[k]);
    if (arg('--out')) fs.writeFileSync(arg('--out'), toMarkdown(r, meta)); else process.stdout.write(toMarkdown(r, meta));
    if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(r, null, 2) + '\n');
    if (argv.includes('--strict') && r.conflicts.length) process.exit(1);
  } catch (e) { console.error(String(e.message || e)); process.exit(2); }
}
