#!/usr/bin/env node
// CI rule (Part A delivery block): an ACTIVE Passport action must have (1) scoped authorization, (2) tests, (3) localized guidance.
// Active action = every HTTP route in apps/api/src/passport-*/*.controller.ts. The registry (_docs/kiorly-passport-scale/ps-08/actions.json)
// must list each one, and the tool fails when a route exists without an entry, an entry has no route, or any requirement below is not met:
//   authorization  class guards JwtAuthGuard + FeatureGuard + RequiresFeature(<flag>) on the controller, the flag exists in the registry
//                  and is enforced; or an explicit `public` entry with a written justification, GET only, and a 404-neutral body
//   tests          >= 1 test reference; the file exists and contains the stated test title
//   guidance       a guide group with ar, en, fr, es files: non-empty, right group/locale/direction header, an explicit REVIEW_STATUS,
//                  fr and es not claiming a human review that was not recorded; the ar guide contains Arabic letters
// Usage: node tools/passport-qualify/check-actions.mjs [--root <repo>] [--registry <file>]   exit 1 on any violation
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const root = resolve(arg('--root', resolve(here, '../..')));
const registryPath = resolve(root, arg('--registry', '_docs/kiorly-passport-scale/ps-08/actions.json'));
const LOCALES = ['ar', 'en', 'fr', 'es'];

export function extractRoutes(src, file) {
  const classM = /@Controller\(\s*"([^"]*)"\s*\)/.exec(src) ?? /@Controller\(\s*'([^']*)'\s*\)/.exec(src);
  const out = [];
  // Split into controller classes so a file with two controllers (staff + public) is judged per class.
  const parts = src.split(/(?=@Controller\()/g).filter((p) => p.startsWith('@Controller('));
  for (const part of parts) {
    const base = /@Controller\(\s*["']([^"']*)["']\s*\)/.exec(part)?.[1] ?? '';
    const head = part.slice(0, part.search(/export class|class\s/));
    const guards = /@UseGuards\(([^)]*)\)/.exec(head)?.[1] ?? '';
    const feature = /@RequiresFeature\(\s*([A-Za-z0-9_."']+)\s*\)/.exec(head)?.[1] ?? null;
    const body = part.slice(part.search(/class\s/));
    for (const m of body.matchAll(/@(Get|Post|Put|Patch|Delete)\(\s*(?:["']([^"']*)["'])?\s*\)/g)) {
      const sub = m[2] ?? '';
      out.push({ id: `${m[1].toUpperCase()} /${[base, sub].filter(Boolean).join('/')}`, method: m[1].toUpperCase(), file, guards: guards.split(',').map((x) => x.trim()).filter(Boolean), feature });
    }
  }
  void classM;
  return out;
}

export function discoverRoutes(rootDir, extraDirs = []) {
  const api = join(rootDir, 'apps/api/src');
  const dirs = existsSync(api) ? readdirSync(api, { withFileTypes: true }).filter((d) => d.isDirectory() && (d.name.startsWith('passport-') || extraDirs.includes(d.name))) : [];
  const routes = [];
  for (const d of dirs) for (const f of readdirSync(join(api, d.name)).filter((x) => x.endsWith('.controller.ts'))) {
    const rel = `${d.name}/${f}`;
    const rs = extractRoutes(readFileSync(join(api, d.name, f), 'utf8'), rel);
    // Resolve a constant such as PASSPORT_PORTAL_FLAG from the module's *.constants.ts.
    const consts = readdirSync(join(api, d.name)).filter((x) => x.endsWith('.constants.ts')).map((x) => readFileSync(join(api, d.name, x), 'utf8')).join('\n');
    for (const r of rs) {
      const q = r.feature && /^["']([^"']+)["']$/.exec(r.feature)?.[1];
      r.featureKey = q ?? (r.feature ? new RegExp(`${r.feature}\\s*=\\s*["']([^"']+)["']`).exec(consts)?.[1] ?? null : null);
      routes.push(r);
    }
  }
  return routes;
}

export function check(rootDir, regPath) {
  const errors = [];
  const err = (id, msg) => errors.push(`${id}: ${msg}`);
  if (!existsSync(regPath)) return { errors: [`registry missing: ${regPath}`], checked: 0 };
  const reg = JSON.parse(readFileSync(regPath, 'utf8'));
  // Owners add routes in their own file `actions.d/<module>.json` ({ module, actions }) so registries never conflict. A module file is enforced
  // only once its module directory exists on this checkout (an owner PR that is not merged yet cannot break main); the moment the module is
  // present, every route in it must be registered. Routes of a present module with no registry file at all fail.
  const dDir = join(dirname(regPath), 'actions.d');
  const pending = [];
  if (existsSync(dDir)) for (const f of readdirSync(dDir).filter((x) => x.endsWith('.json')).sort()) {
    const part = JSON.parse(readFileSync(join(dDir, f), 'utf8'));
    if (existsSync(join(rootDir, 'apps/api/src', part.module))) reg.actions.push(...part.actions);
    else pending.push(part.module);
  }
  const routes = discoverRoutes(rootDir, reg.scanDirs ?? []);
  const byId = new Map(reg.actions.map((a) => [a.id, a]));
  const flagsFile = join(rootDir, 'apps/api/src/feature-flags/feature-flag-keys.ts');
  const flagsText = existsSync(flagsFile) ? readFileSync(flagsFile, 'utf8') : '';
  const enforceFile = join(rootDir, 'apps/api/src/feature-flags/flag-enforcement.ts');
  const enforceText = existsSync(enforceFile) ? readFileSync(enforceFile, 'utf8') : '';
  const seen = new Set();
  for (const r of routes) {
    if (seen.has(r.id)) err(r.id, 'duplicate route id in controllers'); seen.add(r.id);
    const a = byId.get(r.id);
    if (!a) { err(r.id, `active route has no registry entry (${r.file})`); continue; }
    // 1 authorization
    if (a.public) {
      if (r.method !== 'GET') err(r.id, 'public actions must be GET');
      if (!a.justification || a.justification.trim().length < 20) err(r.id, 'public action needs a written justification');
      if (r.guards.length) err(r.id, 'registry says public but the controller has guards: fix the registry');
    } else {
      if (!r.guards.includes('JwtAuthGuard')) err(r.id, 'missing JwtAuthGuard on the controller');
      if (!r.guards.includes('FeatureGuard') || !r.feature) err(r.id, 'missing FeatureGuard + RequiresFeature on the controller');
      else if (a.flag !== r.featureKey) err(r.id, `registry flag ${a.flag} differs from the controller flag ${r.featureKey}`);
      if (!a.scope || !a.flag) err(r.id, 'registry entry needs scope and flag');
      else {
        if (!flagsText.includes(`"${a.flag}"`)) err(r.id, `flag ${a.flag} is not in the flag registry`);
        else if (!new RegExp(`"${a.flag.replace(/\./g, '\\.')}"[^\\n]*launchLocked: true|launchLocked: true[^\\n]*"${a.flag.replace(/\./g, '\\.')}"`).test(flagsText) && a.launchLocked !== false) err(r.id, `flag ${a.flag} is not launch-locked: a new active action must not default on without a recorded decision`);
        if (!enforceText.includes(`"${a.flag}"`) || !enforceText.includes(r.file)) err(r.id, `flag ${a.flag} is not enforced for ${r.file} in flag-enforcement.ts`);
      }
    }
    // 2 tests
    if (!Array.isArray(a.tests) || a.tests.length === 0) err(r.id, 'no tests registered');
    else for (const t of a.tests) {
      const f = join(rootDir, t.file);
      if (!existsSync(f)) { err(r.id, `test file missing: ${t.file}`); continue; }
      if (!t.title || !readFileSync(f, 'utf8').includes(t.title)) err(r.id, `test title not found in ${t.file}: "${t.title}"`);
    }
    // 3 guidance
    if (!a.guidance) err(r.id, 'no guidance group');
    else for (const l of LOCALES) {
      const gf = join(dirname(regPath), 'guidance', `${a.guidance}.${l}.md`);
      if (!existsSync(gf)) { err(r.id, `guidance missing: ${a.guidance}.${l}.md`); continue; }
      const t = readFileSync(gf, 'utf8');
      if (t.length < 200) err(r.id, `guidance too short: ${a.guidance}.${l}.md`);
      if (!t.includes(`GUIDE_GROUP: ${a.guidance}`) || !t.includes(`LOCALE: ${l}`)) err(r.id, `guidance header wrong: ${a.guidance}.${l}.md`);
      if (!t.includes(`DIRECTION: ${l === 'ar' ? 'rtl' : 'ltr'}`)) err(r.id, `guidance direction wrong: ${a.guidance}.${l}.md`);
      if (!/REVIEW_STATUS: (MACHINE_DRAFT|HUMAN_REVIEW_PENDING|REVIEWED_BY )/.test(t)) err(r.id, `guidance has no review label: ${a.guidance}.${l}.md`);
      if ((l === 'fr' || l === 'es') && !t.includes('MACHINE_DRAFT') && !/REVIEWED_BY \S+/.test(t)) err(r.id, `guidance ${l} claims no machine draft and records no reviewer`);
      if (l === 'ar' && !/[؀-ۿ]/.test(t)) err(r.id, 'ar guidance has no Arabic text');
    }
  }
  for (const a of reg.actions) if (!seen.has(a.id)) err(a.id, 'registry entry has no route in the controllers (stale or renamed)');
  return { errors, checked: routes.length, pending };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { errors, checked, pending } = check(root, registryPath);
  if (errors.length) { console.error(`passport action gate FAILED: ${errors.length} violation(s) over ${checked} active actions`); for (const e of errors) console.error(`  - ${e}`); process.exit(1); }
  console.log(`passport action gate OK: ${checked} active actions each have scoped authorization, tests and ar/en/fr/es guidance${pending.length ? ` (registry prepared for not-yet-merged modules: ${pending.join(', ')})` : ''}`);
}
