#!/usr/bin/env node
/**
 * Admin Control Center separation, phase A0 task 2: ownership inventory of the Marketplace administrative surface.
 *
 * Offline and deterministic: reads three checkouts from disk (no network, no git fetch, no timestamps, sorted output), so the same
 * inputs always give the same JSON. Static reads only (evidence labels in the output: CODE-READ for what the source shows,
 * MEASURED for counts the script computed, UNVERIFIED for judgement that needs runtime or owner confirmation).
 *
 * Inputs
 *   --marketplace <dir>  kiorly-marketplace checkout (origin/main)   -> apps/ops (@kiorly/admin-web), apps/api/src, boundaries, openapi, Docs
 *   --platform <dir>     kiorly-backend-components checkout at the pin in marketplace libs.lock.json (the Ops/Enterprise-Ops modules live there)
 *   --out <file>         JSON output (default: stdout; with --check: the committed file to compare against, default the committed inventory path)
 *   --summary            also print a short text summary to stderr
 *   --recount-md <file>  also write the generated A0 recount report (zone-read, Help mount, roles)
 *   --check              write nothing: regenerate in memory and byte-compare with --out (and --recount-md when given);
 *                        exit 0 only when byte-identical and 0 unclassified, exit 1 on drift, missing file or unclassified components
 * Classification tables live in inventory-ops.rules.mjs (data only, every rule carries its one-line justification).
 *
 * Rerun (detached read-only worktrees; the platform ref is the one pinned in marketplace libs.lock.json):
 *   git -C <marketplace> worktree add --detach <wt-mp> origin/main
 *   git -C <backend-components> worktree add --detach <wt-pk> $(node -p "require('<wt-mp>/libs.lock.json').platform.ref")
 *   node scripts/admin-separation/inventory-ops.mjs --marketplace <wt-mp> --platform <wt-pk> --out _docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json --summary
 * Exit code 1 with --strict when any component is UNCLASSIFIED (--check also exits 1 on any unclassified component).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { CLASSES, FILE_RULES, ROUTE_RULES, MODEL_RULES, MODEL_OVERRIDES, MODEL_DECISION_META, FRONTEND_RULES, DEPLOY_PATTERNS, SERVICE_TOKEN_OWNER, TYPE_OWNER_HINTS, MODEL_COORDINATOR_DECISIONS, MODEL_DECLARED_OWNERS, ROUTE_INCLUSION_SCOPE, EXTRA_ADMIN_FILE_RES, INT_TEST_RULES, INT_TEST_FILE_RE } from './inventory-ops.rules.mjs';

// ---------------------------------------------------------------- args
const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const MP = arg('--marketplace'); const PK = arg('--platform');
const CHECK = argv.includes('--check');
const OUT = arg('--out') ?? (CHECK ? '_docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json' : undefined);
if (!MP || !PK) { console.error('usage: inventory-ops.mjs --marketplace <dir> --platform <dir> [--out file] [--summary] [--recount-md file] [--strict] [--check]'); process.exit(2); }
if (CHECK && argv.includes('--recount-md') && !arg('--recount-md')) { console.error('--recount-md needs a file'); process.exit(2); }
const MPR = path.resolve(MP); const PKR = path.resolve(PK);

// ---------------------------------------------------------------- fs helpers (sorted, deterministic)
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'generated', 'coverage', 'playwright-report', 'test-results']);
function walk(dir, pred = () => true, out = []) {
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  ents.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p, pred, out); } else if (pred(p)) out.push(p);
  }
  return out;
}
const rd = (p) => fs.readFileSync(p, 'utf8');
const rel = (root, p) => path.relative(root, p).split(path.sep).join('/');
const sha = (dir) => { try { return execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
const lcFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const uniq = (a) => [...new Set(a)].sort();
function lineStarts(t) { const s = [0]; for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) === 10) s.push(i + 1); return s; }
// Comment stripper that keeps every offset and newline (comment characters become spaces), so line numbers stay exact; string and template literals are skipped so `//` inside them is not a comment
function stripComments(t) {
  let o = ''; let i = 0; const n = t.length;
  while (i < n) {
    const c = t[i]; const d = t[i + 1];
    if (c === '/' && d === '/') { while (i < n && t[i] !== '\n') { o += ' '; i++; } }
    else if (c === '/' && d === '*') { o += '  '; i += 2; while (i < n && !(t[i] === '*' && t[i + 1] === '/')) { o += t[i] === '\n' ? '\n' : ' '; i++; } if (i < n) { o += '  '; i += 2; } }
    else if (c === "'" || c === '"' || c === '`') { const q = c; o += c; i++; while (i < n && t[i] !== q) { if (t[i] === '\\' && i + 1 < n) { o += t[i] + t[i + 1]; i += 2; continue; } if (q !== '`' && t[i] === '\n') break; o += t[i]; i++; } if (i < n && t[i] === q) { o += q; i++; } }
    else { o += c; i++; }
  }
  return o;
}
function lineAt(starts, idx) { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= idx) lo = m; else hi = m - 1; } return lo + 1; }
function readJson(p) { return JSON.parse(rd(p)); }

// ---------------------------------------------------------------- shared reference data (CODE-READ from Marketplace boundaries)
const B = (f) => path.join(MPR, 'apps/api/boundaries', f);
const registry = readJson(B('ownership-registry.json'));
const tableMap = readJson(B('table-database-map.json'));
const tableOwn = readJson(B('table-ownership.json'));
const dataSplitAccess = readJson(B('data-split-access.json'));
const adminRouteInv = readJson(path.join(MPR, 'Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json'));
const libsLock = readJson(path.join(MPR, 'libs.lock.json'));
const registryDir = new Map(registry.entries.map((e) => [e.dir, e]));
const opsRegistry = registryDir.get('ops');

const schemaText = rd(path.join(MPR, 'apps/api/prisma/schema.prisma'));
const MODELS = []; const modelMap = new Map(); // delegate name -> model
{
  const re = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm; let m;
  while ((m = re.exec(schemaText))) {
    MODELS.push(m[1]); modelMap.set(lcFirst(m[1]), m[1]);
    const mp = /@@map\("([^"]+)"\)/.exec(m[2]); if (mp) modelMap.set(`table:${mp[1].toLowerCase()}`, m[1]);
    modelMap.set(`table:${m[1].toLowerCase()}`, m[1]);
  }
  MODELS.sort();
}
const modelLine = new Map(); {
  const sl = lineStarts(schemaText); const re = /^model\s+(\w+)\s*\{/gm; let m;
  while ((m = re.exec(schemaText))) modelLine.set(m[1], lineAt(sl, m.index));
}

// ---------------------------------------------------------------- backend scan
const WRITE_OPS = new Set(['create', 'createMany', 'createManyAndReturn', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany']);
const READ_OPS = new Set(['findMany', 'findFirst', 'findUnique', 'findUniqueOrThrow', 'findFirstOrThrow', 'count', 'aggregate', 'groupBy']);
const DELEGATE_RE = /\.([a-z]\w*)\.(findMany|findFirst|findUnique|findUniqueOrThrow|findFirstOrThrow|createManyAndReturn|createMany|create|updateMany|update|upsert|deleteMany|delete|count|aggregate|groupBy)\s*[<(]/g;
const ROUTE_DEC_RE = /@(Get|Post|Put|Patch|Delete)\(\s*(?:(['"`])([^'"`]*)\2)?/g;
const CONST_STR = new Map(); // NAME -> string literal (global, deterministic: first by sorted path wins)

function balanced(t, openIdx, open = '(', close = ')') {
  let d = 0, q = null;
  for (let i = openIdx; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === open) d++; else if (c === close) { d--; if (d === 0) return i; }
  }
  return -1;
}
function splitTop(s) {
  const out = []; let d = 0, q = null, cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === '\\') { cur += s[++i] ?? ''; } else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; cur += c; continue; }
    if ('([{<'.includes(c)) d++; else if (')]}>'.includes(c) && !(c === '>' && s[i - 1] === '=')) d--;
    if (c === ',' && d === 0) { out.push(cur); cur = ''; } else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out;
}
const strLits = (s) => [...s.matchAll(/(['"`])([^'"`\n]*)\1/g)].map((x) => x[2]);

function scanBackend(repo, root, abs) {
  const text = rd(abs); const p = rel(root, abs); const sl = lineStarts(text);
  const sp = p.startsWith('apps/api/src/') ? p.slice('apps/api/src/'.length) : p.startsWith('src/') ? p.slice(4) : p;
  const parts = sp.split('/'); const dir = parts.length > 1 ? parts[0] : '(root)';
  const isSpec = /\.(spec|test)\.ts$/.test(p);
  const f = {
    repo, path: p, dir, file: parts[parts.length - 1], spec: isSpec,
    loc: text.split('\n').filter((l) => l.trim() && !l.trim().startsWith('//')).length,
    classes: [], routes: [], imports: [], delegates: [], rawSql: [], transactions: [], schedulers: [], produce: [], consume: [],
    flags: [], audit: [], approvals: 0, stepUps: [], envs: [], http: [], module: null, ctor: [], zoneReadCalls: [],
  };
  if (isSpec) { f.testSubject = parts[parts.length - 1].replace(/\.(unit|int|e2e|fitness)?\.?(spec|test)\.ts$/, '').replace(/\.(unit|int)$/, ''); return { f, text, sl }; }

  // constants (for flag and event names)
  for (const m of text.matchAll(/(?:export\s+)?const\s+([A-Z][A-Z0-9_]{2,})\s*(?::\s*[\w<>[\]'" |]+)?=\s*(['"`])([^'"`\n$]{1,160})\2/g)) if (!CONST_STR.has(m[1])) CONST_STR.set(m[1], m[3]);

  // imports
  for (const m of text.matchAll(/import\s+(type\s+)?([^;]*?)\s+from\s+(['"])([^'"]+)\3/gs)) {
    f.imports.push({ spec: m[4], typeOnly: !!m[1], names: (m[2].match(/[A-Za-z_]\w*/g) ?? []).filter((n) => n !== 'type' && n !== 'as'), line: lineAt(sl, m.index) });
  }
  // classes
  const classRe = /^(?:@[\s\S]*?)?export\s+(?:abstract\s+)?class\s+(\w+)|^(?:abstract\s+)?class\s+(\w+)/gm;
  const clsIdx = [];
  for (const m of text.matchAll(/^(?:export\s+)?(?:abstract\s+)?class\s+(\w+)/gm)) clsIdx.push({ name: m[1], index: m.index, line: lineAt(sl, m.index) });
  void classRe;
  // class decorators: look back up to 14 lines from class line for @Controller/@Injectable/@Module/@Roles
  for (let ci = 0; ci < clsIdx.length; ci++) {
    const c = clsIdx[ci]; const prevEnd = ci > 0 ? clsIdx[ci - 1].index + 1 : 0;
    const decoStart = Math.max(prevEnd, c.index - 1800); const deco = text.slice(decoStart, c.index);
    // only decorators after the last blank-line-free closing brace: take from the last '\n}' to class start
    const cut = deco.lastIndexOf('\n}\n'); const decoText = cut >= 0 ? deco.slice(cut) : deco;
    const ctl = /@Controller\(\s*(?:(['"`])([^'"`]*)\1)?/.exec(decoText);
    const inj = /@Injectable\(/.test(decoText); const modAt = text.lastIndexOf('@Module(', c.index); const mod = modAt >= 0 && modAt >= prevEnd && !/\bclass\s/.test(text.slice(modAt, c.index));
    const roles = []; for (const rm of decoText.matchAll(/@Roles\(([^)]*)\)/g)) roles.push(...argTokens(rm[1]));
    const guards = [...decoText.matchAll(/@(OpsOnly|Public|UseGuards)\(([^)]*)\)/g)].map((g) => g[1] + (g[2] ? `(${g[2].trim()})` : ''));
    const body = text.slice(c.index, clsIdx[ci + 1]?.index ?? text.length);
    const implementsM = /^[^{]*\bimplements\s+([\w,\s<>]+?)\s*\{/.exec(body);
    f.classes.push({
      name: c.name, line: c.line, controller: ctl ? (ctl[2] ?? '') : null, injectable: inj, module: mod, roles: uniq(roles), guards,
      lifecycle: implementsM ? implementsM[1].split(',').map((x) => x.trim()).filter(Boolean) : [],
      start: c.index, end: clsIdx[ci + 1]?.index ?? text.length,
    });
    // constructor
    const cm = /\bconstructor\s*\(/.exec(body);
    if (cm) {
      const open = c.index + cm.index + cm[0].length - 1; const close = balanced(text, open);
      if (close > 0) {
        for (const prm of splitTop(text.slice(open + 1, close))) {
          const tok = /@Inject\(\s*([^)]+?)\s*\)/.exec(prm); const tm = /(\w+)\??\s*:\s*([A-Za-z_][\w.]*(?:<[^>]*>)?)/.exec(prm.replace(/@\w+\([^)]*\)/g, ''));
          if (tm) f.ctor.push({ cls: c.name, name: tm[1], type: tm[2].replace(/<.*$/, ''), token: tok ? tok[1].trim() : null, optional: /@Optional\(/.test(prm), line: lineAt(sl, open) });
        }
      }
    }
  }
  // routes (handler decorator zones)
  const decs = []; let rm;
  ROUTE_DEC_RE.lastIndex = 0;
  while ((rm = ROUTE_DEC_RE.exec(text))) decs.push({ method: rm[1].toUpperCase(), sub: rm[3] ?? '', index: rm.index, line: lineAt(sl, rm.index) });
  const sigs = [];
  for (const d of decs) {
    const rest = text.slice(d.index);
    const m = /\n[ \t]*(?:public\s+|async\s+|private\s+)*([A-Za-z_]\w*)\s*(?:<[^>]*>)?\(/.exec(rest.slice(1) ? rest : rest); // first non-decorator method signature line
    // skip decorator lines: find first line that starts (after indent) with an identifier and not '@'
    let idx = 0, name = null, sigIndex = d.index;
    const linesAfter = rest.split('\n'); let off = 0;
    for (let k = 0; k < Math.min(linesAfter.length, 30); k++) {
      const ln = linesAfter[k]; const t = ln.trim();
      if (k > 0 || !t.startsWith('@')) {
        const mm = /^(?:public\s+|async\s+|private\s+|protected\s+|static\s+)*([A-Za-z_]\w*)\s*(?:<[^>]*>)?\(/.exec(t.replace(/^(?:@\w+(?:\([^)]*\))?\s*)+/, ''));
        if (mm && !/^(if|for|while|switch|return|constructor)$/.test(mm[1]) && !t.startsWith('@')) { name = mm[1]; sigIndex = d.index + off; break; }
        if (k === 0) {
          const after = t.replace(/^(?:@\w+(?:\((?:[^()]|\([^()]*\))*\)\s*)?)+/, '').trim();
          const m2 = /^(?:public\s+|async\s+|private\s+)*([A-Za-z_]\w*)\s*(?:<[^>]*>)?\(/.exec(after);
          if (m2 && after.length < t.length) { name = m2[1]; sigIndex = d.index + off; break; }
        }
      }
      off += ln.length + 1;
    }
    void m; void idx;
    sigs.push({ ...d, handler: name, sigIndex });
  }
  for (let i = 0; i < sigs.length; i++) {
    const s = sigs[i]; const cls = f.classes.find((c) => s.index >= c.start && s.index < c.end);
    const zoneStart = i > 0 && sigs[i - 1].sigIndex > (cls?.start ?? 0) ? sigs[i - 1].sigIndex + 1 : (cls?.start ?? 0);
    const zone = text.slice(zoneStart, s.sigIndex + 1);
    const roles = []; for (const r of zone.matchAll(/@Roles\(([^)]*)\)/g)) roles.push(...argTokens(r[1]));
    const stepUp = /@StepUp\(/.test(zone); const pub = /@Public\(/.test(zone);
    const su = stepUp ? /@StepUp\(([^)]*)\)/.exec(zone)?.[1]?.trim() ?? '' : null;
    f.routes.push({ cls: cls?.name ?? null, method: s.method, sub: s.sub, line: s.line, handler: s.handler, roles: uniq(roles), stepUp: stepUp, stepUpArg: su, public: pub });
    if (stepUp) f.stepUps.push(s.line);
  }
  // module metadata
  for (const c of f.classes.filter((x) => x.module)) {
    const at = text.lastIndexOf('@Module(', c.start); if (at >= 0) {
      const open = text.indexOf('(', at); const close = balanced(text, open); const body = text.slice(open + 1, close);
      const take = (key) => { const km = new RegExp(`\\b${key}\\s*:\\s*\\[`).exec(body); if (!km) return []; const o = body.indexOf('[', km.index); const e = balanced(body, o, '[', ']'); return splitTop(body.slice(o + 1, e)).map((x) => x.trim()).filter(Boolean); };
      const ids = (arr) => arr.map((x) => { const pm = /provide\s*:\s*([\w.]+)/.exec(x); const um = /use(?:Class|Existing)\s*:\s*([\w.]+)/.exec(x); return pm ? { provide: pm[1], use: um ? um[1] : (/useFactory/.test(x) ? 'factory' : /useValue/.test(x) ? 'value' : null) } : (/^[\w.]+$/.test(x) ? x : x.replace(/\s+/g, ' ').slice(0, 80)); });
      f.module = { class: c.name, line: lineAt(sl, at), imports: ids(take('imports')), controllers: ids(take('controllers')), providers: ids(take('providers')), exports: ids(take('exports')) };
    }
  }
  // delegates
  DELEGATE_RE.lastIndex = 0; let dm;
  while ((dm = DELEGATE_RE.exec(text))) {
    const model = modelMap.get(dm[1]); if (!model) continue;
    f.delegates.push({ model, op: dm[2], write: WRITE_OPS.has(dm[2]), line: lineAt(sl, dm.index) });
  }
  // raw sql
  for (const m of text.matchAll(/\$(queryRawUnsafe|executeRawUnsafe|queryRaw|executeRaw)\b|Prisma\.sql`|\.\$queryRaw`|sql`/g)) {
    const seg = text.slice(m.index, m.index + 900); const tables = [];
    for (const t of seg.matchAll(/\b(?:from|join|into|update)\s+"?([A-Za-z_][\w]*)"?/gi)) { const mod = modelMap.get(`table:${t[1].toLowerCase()}`); if (mod) tables.push(mod); }
    f.rawSql.push({ kind: m[1] ?? 'sql', line: lineAt(sl, m.index), models: uniq(tables) });
  }
  for (const m of text.matchAll(/\$transaction\s*\(/g)) f.transactions.push(lineAt(sl, m.index));
  // ZoneReads.of('<Model>') foreign reads (comments stripped first; filtered against the Platform owner map after the scan, so an unrelated `.of('X')` never counts)
  for (const m of stripComments(text).matchAll(/\.of\(\s*(['"`])([A-Z]\w*)\1\s*\)/g)) f.zoneReadCalls.push({ model: m[2], line: lineAt(sl, m.index) });
  for (const m of text.matchAll(/@Cron\(|@Interval\(|setInterval\s*\(|\bcron\.schedule|\.every\(\s*\d/g)) f.schedulers.push({ kind: m[0].replace(/[\s(].*$/, '').replace('@', ''), line: lineAt(sl, m.index) });
  // events
  for (const m of text.matchAll(/\b(?:outbox|events|bus|emitter|eventBus)\w*\.(?:enqueue|emit|publish)\(|\.outboxEvent\.(?:create|createMany)\(/g)) {
    const seg = text.slice(m.index, m.index + 700); const tm = /\btype\s*:\s*(?:(['"`])([^'"`]+)\1|([A-Za-z_][\w.]*))/.exec(seg);
    f.produce.push({ type: tm ? (tm[2] ?? null) : null, typeRef: tm && tm[3] ? tm[3] : null, via: m[0].replace(/\($/, ''), line: lineAt(sl, m.index) });
  }
  for (const m of text.matchAll(/@OnEvent\(\s*(?:(['"`])([^'"`]+)\1)?|registerHandler\(\s*(?:(['"`])([^'"`]+)\3)?|\.subscribe\(\s*(?:(['"`])([^'"`]+)\5)/g)) f.consume.push({ type: m[2] ?? m[4] ?? m[6] ?? null, line: lineAt(sl, m.index) });
  // flags
  for (const m of text.matchAll(/(?:isEnabled|isOn|isFlagEnabled|requireFlag|assertFlag|getFlag)\(\s*(?:(['"`])([^'"`]+)\1|([A-Za-z_][\w.]*))/g)) f.flags.push({ flag: m[2] ?? (m[3] ? (CONST_STR.get(m[3]) ?? `\${${m[3]}}`) : null), line: lineAt(sl, m.index) });
  for (const m of text.matchAll(/@RequireFlag\(\s*(?:(['"`])([^'"`]+)\1|([A-Za-z_][\w.]*))/g)) f.flags.push({ flag: m[2] ?? CONST_STR.get(m[3]) ?? `\${${m[3]}}`, line: lineAt(sl, m.index) });
  // audit / approvals
  for (const m of text.matchAll(/\b(?:audit\w*|auditLog)\.(?:record|write|log|append|emit|create|seal)\w*\(|\bwriteAudit\w*\(|\brecordAudit\w*\(|AuditService\b/g)) f.audit.push(lineAt(sl, m.index));
  f.approvals = (text.match(/approval|maker.?checker|four.?eyes|governedAction|requiredApprovals/gi) ?? []).length;
  // env + http
  for (const m of text.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)|process\.env\[['"]([A-Z][A-Z0-9_]+)['"]\]/g)) f.envs.push(m[1] ?? m[2]);
  f.envs = uniq(f.envs);
  for (const m of text.matchAll(/\bfetch\s*\(|HttpService|axios\b|undici/g)) f.http.push(lineAt(sl, m.index));
  return { f, text, sl };
}
function argTokens(s) {
  const out = []; for (const x of splitTop(s)) { const t = x.trim(); if (!t) continue; const lits = strLits(t); if (t.startsWith('...')) out.push(t); else if (lits.length) out.push(...lits); else out.push(t); } return out;
}

// scan both backend roots
const allBackend = [];
for (const [repo, root, base] of [['marketplace', MPR, 'apps/api/src'], ['platform', PKR, 'src']]) {
  for (const abs of walk(path.join(root, base), (p) => p.endsWith('.ts') && !p.endsWith('.d.ts'))) {
    const r = scanBackend(repo, root, abs); allBackend.push(r.f);
  }
}
allBackend.sort((a, b) => (a.repo + a.path < b.repo + b.path ? -1 : 1));
for (const f of allBackend) for (const e of f.produce) if (!e.type && e.typeRef) e.type = CONST_STR.get(e.typeRef) ?? `\${${e.typeRef}}`;
const nonSpec = allBackend.filter((f) => !f.spec);
// ZoneReads owner map: the ONLY authority is the Platform source (the table the zone-read port itself routes by); nothing is copied by hand
const ZONE_MAP_SRC = 'src/common/ports/owner-port-catalogue.ts';
const ZONE_READ_OWNER = {};
{
  const t = rd(path.join(PKR, ZONE_MAP_SRC)).replace(/\/\/[^\n]*/g, ''); const at = t.indexOf('export const ZONE_READ_OWNER'); const open = at >= 0 ? t.indexOf('{', t.indexOf('=', at)) : -1; const close = open >= 0 ? balanced(t, open, '{', '}') : -1;
  if (close < 0) throw new Error(`ZONE_READ_OWNER not found in ${ZONE_MAP_SRC}`);
  for (const m of t.slice(open + 1, close).matchAll(/\b([A-Z]\w*)\s*:\s*'(PROVIDER|MARKETPLACE|PLATFORM)'/g)) ZONE_READ_OWNER[m[1]] = m[2];
  if (!Object.keys(ZONE_READ_OWNER).length) throw new Error(`ZONE_READ_OWNER in ${ZONE_MAP_SRC} yielded no models`);
}
const specsByDir = new Map(); for (const f of allBackend.filter((x) => x.spec)) { const k = f.repo + '|' + f.dir; if (!specsByDir.has(k)) specsByDir.set(k, []); specsByDir.get(k).push(f); }

// class name -> file index (first by repo order: platform wins when both define it; records duplicates)
const classIndex = new Map();
for (const f of nonSpec) for (const c of f.classes) { if (!classIndex.has(c.name)) classIndex.set(c.name, []); classIndex.get(c.name).push(f); }

// ---------------------------------------------------------------- writers per model across the whole code base
const modelWriters = new Map(); const modelReaders = new Map();
for (const f of nonSpec) {
  for (const d of f.delegates) {
    const m = d.write ? modelWriters : modelReaders; if (!m.has(d.model)) m.set(d.model, new Map());
    const k = `${f.repo}:${f.path}`; const e = m.get(d.model).get(k) ?? { repo: f.repo, path: f.path, dir: f.dir, lines: [] }; e.lines.push(d.line); m.get(d.model).set(k, e);
  }
}

// ---------------------------------------------------------------- the admin surface (backend)
// A file is in the admin surface when it lives in the Ops or Enterprise-Ops module, or declares a controller whose route is an admin/ops route,
// or is listed as the controller of an operation of the committed admin route inventory.
const ADMIN_PREFIX = ROUTE_INCLUSION_SCOPE.adminSurfaceControllerPrefixRe; // explicit route-inclusion scope rule (A0G-03), data in inventory-ops.rules.mjs
const invOps = adminRouteInv.operations;
const invControllers = new Set(invOps.map((o) => o.controller));
const opsDirs = new Set(['ops', 'enterprise-ops']);
const extraRes = EXTRA_ADMIN_FILE_RES.map((x) => ({ repo: x.repo, re: new RegExp(x.re) }));
const adminFiles = nonSpec.filter((f) => opsDirs.has(f.dir) || extraRes.some((x) => x.repo === f.repo && x.re.test(f.path)) || f.classes.some((c) => c.controller !== null && (ADMIN_PREFIX.test(c.controller) || invControllers.has(c.name))) || f.routes.some((r) => ADMIN_PREFIX.test(r.sub)));
const adminSet = new Set(adminFiles.map((f) => f.repo + ':' + f.path));
void SERVICE_TOKEN_OWNER;

// ---------------------------------------------------------------- classification
const ctxBase = { registryDir, tableOwn, tableMap, modelWriters };
function matchRule(rules, subject) {
  for (const r of rules) {
    const m = r.match ?? {};
    if (m.repo && m.repo !== subject.repo) continue;
    if (m.dir && !(Array.isArray(m.dir) ? m.dir : [m.dir]).includes(subject.dir)) continue;
    if (m.pathRe && !new RegExp(m.pathRe).test(subject.path)) continue;
    if (m.fileRe && !new RegExp(m.fileRe).test(subject.file ?? '')) continue;
    if (m.kind && m.kind !== subject.kind) continue;
    if (m.rp && m.rp !== subject.rp) continue;
    return r;
  }
  return null;
}
function fileKind(f) {
  const n = f.file;
  if (f.classes.some((c) => c.controller !== null)) return 'controller';
  if (f.module) return 'module';
  if (/\.job\.ts$|\.worker\.ts$|-job\.ts$/.test(n) || f.classes.some((c) => c.lifecycle.includes('OnModuleInit') && f.schedulers.length)) return 'worker';
  if (/\.guard\.ts$/.test(n)) return 'guard';
  if (/\.client\.ts$|\.adapter\.ts$/.test(n)) return 'client';
  if (/\.port\.ts$|-port\.ts$/.test(n)) return 'port';
  if (/\.service\.ts$/.test(n)) return 'service';
  if (/\.dto\.ts$|contracts?\.ts$|-contract\.ts$/.test(n)) return 'contract';
  if (f.classes.some((c) => c.injectable)) return 'service';
  return 'logic';
}
const evidenceFor = (f, rule) => {
  let line = null;
  if (rule?.evidenceRe) { const text = rd(path.join(f.repo === 'platform' ? PKR : MPR, f.path)); const m = new RegExp(rule.evidenceRe, 'm').exec(text); if (m) line = lineAt(lineStarts(text), m.index); }
  if (!line) line = f.classes[0]?.line ?? f.module?.line ?? f.delegates[0]?.line ?? f.routes[0]?.line ?? 1;
  return `${f.repo}:${f.path}:${line}`;
};

function ownerOfType(type, token) {
  if (token && SERVICE_TOKEN_OWNER[token]) return SERVICE_TOKEN_OWNER[token];
  for (const h of TYPE_OWNER_HINTS) if (h.re.test(type)) return h.owner;
  return null;
}

const components = []; const compById = new Map();
function addComponent(c) { components.push(c); compById.set(c.id, c); return c; }

for (const f of adminFiles) {
  const kind = fileKind(f);
  const subject = { ...f, kind };
  const rule = matchRule(FILE_RULES, subject);
  const cls = rule ? rule.class : 'UNCLASSIFIED';
  const injected = f.ctor.map((c) => ({ name: c.name, type: c.type, token: c.token, owner: ownerOfType(c.type, c.token) }));
  const writes = f.delegates.filter((d) => d.write); const reads = f.delegates.filter((d) => !d.write);
  addComponent({
    id: `be:${f.repo}:${f.path}`, kind: `backend-${kind}`, repo: f.repo, path: f.path, module: f.dir, name: f.classes.map((c) => c.name).join(',') || f.file,
    class: cls, ruleId: rule?.id ?? null, justification: rule?.why ?? 'no rule matched', evidence: evidenceFor(f, rule), label: rule?.label ?? 'UNVERIFIED',
    loc: f.loc, controllerPrefix: f.classes.find((c) => c.controller !== null)?.controller ?? null,
    routes: f.routes.length, injected, imports: uniq(f.imports.filter((i) => i.spec.startsWith('.')).map((i) => i.spec)),
    modelsWritten: uniq(writes.map((d) => d.model)), modelsRead: uniq(reads.map((d) => d.model)),
    rawSql: f.rawSql, transactions: f.transactions, schedulers: f.schedulers, eventsProduced: f.produce, eventsConsumed: f.consume,
    flags: uniq(f.flags.map((x) => x.flag).filter(Boolean)), auditCalls: f.audit.length, approvalMentions: f.approvals, stepUpRoutes: f.stepUps.length,
    envVars: f.envs, outboundHttpLines: f.http, nestModule: f.module, tests: [],
  });
}
// tests follow their subject
for (const f of allBackend.filter((x) => x.spec)) {
  const k = f.repo + '|' + f.dir; void k;
  const inAdmin = opsDirs.has(f.dir) || adminFiles.some((a) => a.dir === f.dir && a.repo === f.repo);
  if (!inAdmin) continue;
  const subjectFile = adminFiles.find((a) => a.repo === f.repo && a.dir === f.dir && a.file.replace(/\.ts$/, '') === f.testSubject);
  const comp = subjectFile ? compById.get(`be:${subjectFile.repo}:${subjectFile.path}`) : null;
  if (comp) comp.tests.push(f.path);
}
const testComponents = [];
for (const f of allBackend.filter((x) => x.spec)) {
  if (!(opsDirs.has(f.dir) || (f.repo === 'marketplace' && f.path.startsWith('apps/api/src/ops/')))) continue;
  const subjectFile = adminFiles.find((a) => a.repo === f.repo && a.dir === f.dir && a.file.replace(/\.ts$/, '') === f.testSubject);
  const sc = subjectFile ? compById.get(`be:${subjectFile.repo}:${subjectFile.path}`) : null;
  testComponents.push({ id: `bt:${f.repo}:${f.path}`, kind: 'backend-test', repo: f.repo, path: f.path, module: f.dir, name: f.file, class: sc ? sc.class : 'ADMIN_OWNED', ruleId: sc ? 'TEST_FOLLOWS_SUBJECT' : 'TEST_FITNESS_ADMIN', justification: sc ? `test follows its subject ${subjectFile.file}` : 'cross-cutting fitness/inventory test of the admin surface (no single subject file)', evidence: `${f.repo}:${f.path}:1`, label: 'CODE-READ', loc: f.loc });
}
for (const t of testComponents) addComponent(t);

// ---------------------------------------------------------------- API routes (996 admin operations joined with source)
const routeComps = [];
const normRoute = (r) => '/' + r.replace(/^\/?(?:api\/v1\/)?/, '').replace(/\/+$/, '');
const tmplRe = (r) => new RegExp('^' + normRoute(r).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:[A-Za-z_]\w*|\\\{[^}]*\\\}/g, '[^/]+') + '$');
const controllerRoutes = new Map(); // class name -> [{file, route}]
for (const f of adminFiles) for (const c of f.classes.filter((x) => x.controller !== null)) {
  for (const r of f.routes.filter((x) => x.cls === c.name)) { if (!controllerRoutes.has(c.name)) controllerRoutes.set(c.name, []); controllerRoutes.get(c.name).push({ f, c, r }); }
}
for (const o of (ROUTE_INCLUSION_SCOPE.includeCommittedAdminRouteInventory ? invOps : [])) {
  const cands = (classIndex.get(o.controller) ?? []).filter((f) => f.classes.some((c) => c.name === o.controller && c.controller !== null));
  const src = cands.find((f) => f.repo === 'platform') ?? cands[0] ?? null;
  const comp = src ? compById.get(`be:${src.repo}:${src.path}`) : null;
  const handlerHit = src ? src.routes.find((r) => r.handler === o.handler && r.cls === o.controller) : null;
  const subject = { repo: src?.repo ?? null, dir: src?.dir ?? null, path: src?.path ?? '', file: src?.file ?? '', route: o.route, controller: o.controller, handler: o.handler, kind: 'route' };
  let rule = null;
  for (const r of ROUTE_RULES) { if (r.routeRe && !new RegExp(r.routeRe).test(o.route)) continue; if (r.controllerRe && !new RegExp(r.controllerRe).test(o.controller)) continue; if (r.dir && r.dir !== subject.dir) continue; rule = r; break; }
  let cls, why, ruleId, label = 'CODE-READ';
  if (rule) { cls = rule.class; why = rule.why; ruleId = rule.id; label = rule.label ?? 'CODE-READ'; }
  else if (comp) { cls = comp.class; why = `follows its controller file ${src.file} (rule ${comp.ruleId}, see rules table)`; ruleId = `CONTROLLER_FILE:${comp.ruleId}`; }
  else { cls = 'UNCLASSIFIED'; why = 'controller source not found in the scanned roots'; ruleId = null; label = 'UNVERIFIED'; }
  routeComps.push({
    id: `api:${o.method} /${o.route}`, kind: 'admin-api-route', method: o.method, route: o.route, operationId: o.operationId,
    controller: o.controller, handler: o.handler, repo: src?.repo ?? null, path: src?.path ?? null, module: src?.dir ?? null,
    class: cls, ruleId, justification: why, label, evidence: src ? `${src.repo}:${src.path}:${handlerHit?.line ?? src.classes.find((c) => c.name === o.controller)?.line ?? 1}` : null,
    wsClass: o.class, domain: o.domain, requiredPermission: o.requiredPermission, mfa: o.mfaRequirement, approval: o.approvalRequirement, audit: o.auditRequirement, emergencyGate: o.emergencyGate,
    roles: handlerHit ? uniq([...handlerHit.roles, ...(src.classes.find((c) => c.name === o.controller)?.roles ?? [])]) : [], stepUp: handlerHit ? handlerHit.stepUp : null,
    regex: tmplRe(o.route).source,
  });
}
routeComps.sort((a, b) => (a.route + a.method < b.route + b.method ? -1 : a.route + a.method > b.route + b.method ? 1 : 0));
// controllers declared as admin/ops routes in source but absent from the committed inventory (drift check)
const inventoryClasses = new Set(invOps.map((o) => o.controller));
const sourceAdminControllers = adminFiles.flatMap((f) => f.classes.filter((c) => c.controller !== null && ADMIN_PREFIX.test(c.controller)).map((c) => ({ name: c.name, prefix: c.controller, f })));
const controllersMissingFromInventory = sourceAdminControllers.filter((c) => !inventoryClasses.has(c.name)).map((c) => `${c.f.repo}:${c.f.path}:${c.name} (${c.prefix})`).sort();

// source-only admin controllers (ops/... prefixes) that the committed route inventory does not list: synthesise their routes from source so nothing is silently dropped
for (const { name, prefix, f } of (ROUTE_INCLUSION_SCOPE.includeSourceScanAdminControllers ? sourceAdminControllers.filter((c) => !inventoryClasses.has(c.name)) : [])) {
  const cls = f.classes.find((c) => c.name === name); const comp = compById.get(`be:${f.repo}:${f.path}`);
  for (const r of f.routes.filter((x) => x.cls === name)) {
    const route = [prefix, r.sub].filter(Boolean).join('/').replace(/\/+/g, '/');
    const rr = ROUTE_RULES.find((x) => (!x.routeRe || new RegExp(x.routeRe).test(route)) && (!x.controllerRe || new RegExp(x.controllerRe).test(name)) && (x.routeRe || x.controllerRe));
    routeComps.push({ id: `api:${r.method} /${route}`, kind: 'admin-api-route', method: r.method, route, openapiPath: null, operationId: null, controller: name, handler: r.handler, repo: f.repo, path: f.path, module: f.dir, class: rr ? rr.class : comp.class, ruleId: rr ? rr.id : `CONTROLLER_FILE:${comp.ruleId}`, justification: rr ? rr.why : `follows its controller file ${f.file} (rule ${comp.ruleId}, see rules table)`, label: 'CODE-READ', evidence: `${f.repo}:${f.path}:${r.line}`, wsClass: null, domain: null, requiredPermission: null, mfa: r.stepUp ? 'step-up decorator present' : null, approval: null, audit: null, emergencyGate: null, roles: uniq([...r.roles, ...(cls?.roles ?? [])]), stepUp: r.stepUp, source: 'source-scan (not in the committed route inventory)', regex: tmplRe(route).source });
  }
}
routeComps.sort((a, b) => (a.route + a.method < b.route + b.method ? -1 : a.route + a.method > b.route + b.method ? 1 : 0));

// inbound in-process dependencies: Marketplace source importing the Ops / Enterprise-Ops package surface
const inboundToAdmin = [];
for (const f of nonSpec.filter((x) => x.repo === 'marketplace')) for (const i of f.imports) {
  const m = /^@kiorly\/platform\/(ops|enterprise-ops|help)\/([\w./-]+)$/.exec(i.spec); if (!m) continue;
  inboundToAdmin.push({ from: `${f.repo}:${f.path}:${i.line}`, fromModule: f.dir, target: `${m[1]}/${m[2]}`, names: i.names.slice(0, 12), typeOnly: i.typeOnly });
}
inboundToAdmin.sort((a, b) => (a.from < b.from ? -1 : 1));
const inboundByAdminModule = {}; for (const it of inboundToAdmin) { const k = it.target.split('/')[0]; inboundByAdminModule[k] = (inboundByAdminModule[k] ?? 0) + 1; }

// ---------------------------------------------------------------- frontend (apps/ops = @kiorly/admin-web)
const OPS = path.join(MPR, 'apps/ops');
const feFiles = walk(path.join(OPS, 'src'), (p) => /\.(tsx?|css|json|md)$/.test(p) && !p.endsWith('.d.ts') || p.endsWith('schema.d.ts'));
const feRel = (p) => rel(OPS, p);
const feText = new Map(); for (const p of feFiles) feText.set(feRel(p), rd(p));
const FE_SRC = new Set([...feText.keys()]);
function feResolve(fromRel, spec) {
  let base;
  if (spec.startsWith('@/')) base = 'src/' + spec.slice(2); else if (spec.startsWith('.')) base = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec)); else return null;
  for (const c of [base, base + '.ts', base + '.tsx', base + '/index.ts', base + '/index.tsx', base + '.json']) if (FE_SRC.has(c)) return c;
  return null;
}
function feImports(rp) {
  const t = feText.get(rp) ?? ''; const out = [];
  for (const m of t.matchAll(/import\s+(type\s+)?([^;'"]*?)\s*from\s*["']([^"']+)["']/gs)) {
    const target = feResolve(rp, m[3]); if (!target) { if (!m[3].startsWith('.') && !m[3].startsWith('@/')) out.push({ ext: m[3], typeOnly: !!m[1] }); continue; }
    const named = []; const nm = /\{([^}]*)\}/.exec(m[2]); if (nm) for (const x of nm[1].split(',')) { const n = x.trim().split(/\s+as\s+/)[0].replace(/^type\s+/, '').trim(); if (n) named.push(n); }
    const star = /\*\s+as\s+\w+/.test(m[2]); const def = /^\s*[A-Za-z_]\w*\s*(,|$)/.test(m[2]);
    out.push({ target, named, star, def, typeOnly: !!m[1] });
  }
  for (const m of t.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) { const target = feResolve(rp, m[1]); if (target) out.push({ target, named: [], star: false, def: true, lazy: true }); }
  return out;
}
const API_CALL_RE = /\b(?:api|client|apiClient)\.(GET|POST|PUT|PATCH|DELETE)\(\s*(["'`])([^"'`]+)\2/g;
const RAW_CALL_RE = /\brawApi(?:<[^>()]*(?:<[^>]*>)?[^>()]*>)?\(\s*(["'`])(GET|POST|PUT|PATCH|DELETE)\1\s*,\s*(?:(["'`])([^"'`]*)\3|([A-Za-z_]\w*))/g;
function templatesToParams(x) {
  let out = ''; for (let i = 0; i < x.length; i++) {
    if (x[i] === '$' && x[i + 1] === '{') { let d = 0, j = i + 1; for (; j < x.length; j++) { if (x[j] === '{') d++; else if (x[j] === '}') { d--; if (d === 0) break; } } if (j >= x.length) break; out += '{p}'; i = j; } else out += x[i];
  }
  return out;
}
const normFePath = (x) => templatesToParams(x).replace(/^\/api\/v1/, '').replace(/\?.*$/, '').replace(/([A-Za-z0-9_-])\{p\}.*$/, '$1').replace(/[)}\s,]+$/, '').replace(/\/\{p$/, '/{p}');
function feConsts(rp) { const t = feText.get(rp) ?? ''; const m = new Map(); for (const x of t.matchAll(/\bconst\s+(\w+)\s*=\s*(["'`])(\/[^"'`]*)\2/g)) m.set(x[1], x[3]); return m; }
function feCalls(rp, range) {
  const t = (feText.get(rp) ?? ''); const seg = range ? t.slice(range[0], range[1]) : t; const out = []; const consts = feConsts(rp);
  const sub = (str) => str.replace(/\$\{(\w+)\}/g, (_, n) => (consts.has(n) ? consts.get(n) : '${' + n + '}'));
  for (const m of seg.matchAll(API_CALL_RE)) out.push({ method: m[1], path: normFePath(sub(m[3])) });
  for (const m of seg.matchAll(RAW_CALL_RE)) { const raw = m[4] !== undefined ? sub(m[4]) : (consts.get(m[5]) ?? null); if (raw && raw.startsWith('/')) out.push({ method: m[2], path: normFePath(raw) }); }
  return out;
}
// export blocks of api modules
function exportBlocks(rp) {
  const t = feText.get(rp) ?? ''; const re = /^export\s+(?:async\s+)?(?:const|function|class)\s+(\w+)/gm; const idx = []; let m;
  while ((m = re.exec(t))) idx.push({ name: m[1], at: m.index });
  return idx.map((x, i) => ({ name: x.name, range: [x.at, idx[i + 1]?.at ?? t.length] }));
}
const blocksCache = new Map(); const blocksOf = (rp) => { if (!blocksCache.has(rp)) blocksCache.set(rp, exportBlocks(rp)); return blocksCache.get(rp); };
const SHELL_FILES = new Set(['src/components/OpsLayout.tsx', 'src/auth/AuthProvider.tsx', 'src/auth/StepUpProvider.tsx', 'src/auth/RequireOps.tsx', 'src/App.tsx', 'src/main.tsx']);
function pageClosure(entry) {
  // returns Map(file -> Set(names|'*')) of files reached from entry (depth <= 3 through local non-api files), api calls selected by imported names
  const seen = new Map(); const calls = []; const stack = [{ f: entry, depth: 0, names: ['*'] }];
  while (stack.length) {
    const { f, depth, names } = stack.pop(); const key = f + '|' + names.sort().join(',');
    if (seen.has(key)) continue; seen.set(key, true);
    const isApi = f.startsWith('src/api/') && f !== 'src/api/schema.d.ts';
    if (isApi) {
      const bl = blocksOf(f);
      if (names.includes('*')) calls.push(...feCalls(f).map((c) => ({ ...c, via: f })));
      else for (const b of bl) if (names.includes(b.name)) calls.push(...feCalls(f, b.range).map((c) => ({ ...c, via: f + '#' + b.name })));
      continue;
    }
    calls.push(...feCalls(f).map((c) => ({ ...c, via: f })));
    if (depth >= 3) continue;
    for (const imp of feImports(f)) {
      if (!imp.target || imp.typeOnly) continue;
      if (SHELL_FILES.has(imp.target) || imp.target.startsWith('src/i18n') || imp.target.endsWith('.json') || imp.target.endsWith('.css')) continue;
      if (imp.target.startsWith('src/components/ui/')) continue;
      stack.push({ f: imp.target, depth: depth + 1, names: imp.star ? ['*'] : (imp.target.startsWith('src/api/') ? [...imp.named] : ['*']) });
    }
  }
  const uk = new Map(); for (const c of calls) uk.set(`${c.method} ${c.path}`, c); return [...uk.values()].sort((a, b) => (a.path + a.method < b.path + b.method ? -1 : 1));
}
// routes from App.tsx
const appText = feText.get('src/App.tsx');
const appImports = feImports('src/App.tsx'); void appImports;
const nameToFile = new Map();
for (const m of appText.matchAll(/(?:const\s+(\w+)\s*=\s*lazy\(\s*\(\)\s*=>\s*import\(\s*["']([^"']+)["']\s*\))|(?:import\s+(\w+)\s+from\s+["']([^"']+)["'])|(?:import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["'])/g)) {
  if (m[1]) nameToFile.set(m[1], feResolve('src/App.tsx', m[2]));
  else if (m[3]) nameToFile.set(m[3], feResolve('src/App.tsx', m[4]));
  else if (m[5]) for (const x of m[5].split(',')) { const n = x.trim().split(/\s+as\s+/).pop().trim(); if (n) nameToFile.set(n, feResolve('src/App.tsx', m[6])); }
}
const appSl = lineStarts(appText); const routesFe = [];
{
  const stack = []; let i = 0;
  while (i < appText.length) {
    const rc = appText.indexOf('<Route', i); const cl = appText.indexOf('</Route>', i);
    if (rc < 0 && cl < 0) break;
    if (cl >= 0 && (rc < 0 || cl < rc)) { stack.pop(); i = cl + 8; continue; }
    if (!/[\s>/]/.test(appText[rc + 6] ?? '')) { i = rc + 6; continue; }
    // scan to end of tag
    let j = rc + 6, d = 0, q = null;
    for (; j < appText.length; j++) { const c = appText[j]; if (q) { if (c === q) q = null; continue; } if (c === '"' || c === "'" || c === '`') { q = c; continue; } if (c === '{') d++; else if (c === '}') d--; else if (c === '>' && d === 0) break; }
    const tag = appText.slice(rc, j + 1); const self = appText[j - 1] === '/';
    const pm = /\bpath="([^"]*)"/.exec(tag); const isIndex = /\bindex\b/.test(tag.replace(/element=\{[\s\S]*$/, ''));
    const pth = pm ? pm[1] : ''; const parent = stack.map((s) => s.path).filter(Boolean);
    const full = (pth.startsWith('/') ? pth : [...parent, pth].filter(Boolean).join('/')).replace(/\/+/g, '/');
    const elIdx = tag.indexOf('element={'); let element = null, comps = [], redirect = null;
    if (elIdx >= 0) { const e = balanced(tag, elIdx + 8, '{', '}'); element = tag.slice(elIdx + 9, e); comps = [...element.matchAll(/<([A-Z]\w*)/g)].map((x) => x[1]); const nv = /<Navigate[^>]*\bto="([^"]*)"/.exec(element); if (nv) redirect = nv[1]; }
    const pageComp = comps.find((c) => { const fl = nameToFile.get(c); return fl && (fl.startsWith('src/pages/')); }) ?? null;
    routesFe.push({ path: '/' + (isIndex && !pth ? (parent.join('/') || '') : full).replace(/^\//, ''), line: lineAt(appSl, rc), index: isIndex, element: comps, page: pageComp, file: pageComp ? nameToFile.get(pageComp) : null, redirect, layout: !pth && !isIndex, wrappers: comps.filter((c) => !pageComp || c !== pageComp) });
    if (!self) stack.push({ path: pth });
    i = j + 1;
  }
}
// path -> workspace from lib/workspaces.ts (CODE-READ mirror of the API table)
const wsText = feText.get('src/lib/workspaces.ts') ?? '';
const OPS_PATH_WORKSPACE = [...(wsText.slice(wsText.indexOf('OPS_PATH_WORKSPACE')).matchAll(/\[\s*"([^"]+)"\s*,\s*"(global|marketplace|business)"\s*\]/g))].map((m) => [m[1], m[2]]);
const ROLE_PRODUCT_SCOPE = Object.fromEntries([...(wsText.slice(wsText.indexOf('ROLE_PRODUCT_SCOPE'), wsText.indexOf('OPS_PATH_WORKSPACE')).matchAll(/(\w+):\s*"(global|marketplace|business)"/g))].map((m) => [m[1], m[2]]));
const workspaceOf = (p) => { let best = null; for (const [pre, ws] of OPS_PATH_WORKSPACE) if ((p === pre || p.startsWith(pre + '/')) && (!best || pre.length > best[0].length)) best = [pre, ws]; return best ? best[1] : null; };

// admin API route matcher
const routeMatchers = routeComps.map((r) => ({ r, re: new RegExp(r.regex.replace(/^\^\//, '^/')) }));
function matchBackend(method, p) {
  const norm = '/' + p.replace(/^\//, '').replace(/\{[^}]*\}/g, 'x').replace(/\?.*$/, '');
  const hits = routeMatchers.filter((m) => m.r.method === method && m.re.test(norm.replace(/\/x(?=\/|$)/g, '/x')));
  return hits.map((h) => h.r);
}

// frontend components
const pageFiles = new Map(); for (const r of routesFe) if (r.file) { if (!pageFiles.has(r.file)) pageFiles.set(r.file, []); pageFiles.get(r.file).push(r.path); }
const pageCalls = new Map(); for (const pf of pageFiles.keys()) pageCalls.set(pf, pageClosure(pf));
const serviceRouteMap = readJson(B('service-route-map.json'));
const providerRuleRes = serviceRouteMap.providerRules.map((r) => new RegExp(r.regex));
function backingOf(calls) {
  const owners = {}; let matched = 0; const unmatched = []; const ownersW = {}; const publicCalls = []; let viaProviderRule = 0;
  for (const c of calls) {
    const hits = matchBackend(c.method, c.path);
    let cls = null;
    if (hits.length) { cls = hits[0].class; matched++; }
    else if (providerRuleRes.some((re) => re.test('/api/v1' + c.path.replace(/\{p\}/g, 'x')))) { cls = 'PROVIDER_OWNED'; viaProviderRule++; }
    else if (!/^\/(admin|ops|identity)\b/.test(c.path)) { publicCalls.push(`${c.method} ${c.path}`); continue; }
    else { unmatched.push(`${c.method} ${c.path}`); continue; }
    owners[cls] = (owners[cls] ?? 0) + 1; if (c.method !== 'GET') ownersW[cls] = (ownersW[cls] ?? 0) + 1;
  }
  return { calls: calls.length, matched, matchedViaProviderRule: viaProviderRule, owners: sortObj(owners), writeOwners: sortObj(ownersW), publicOrNonAdminCalls: publicCalls.sort(), unmatched: unmatched.sort() };
}
function sortObj(o) { return Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))); }

const feComponents = [];
for (const [rp] of [...feText.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const isTest = /\.(test|spec)\.tsx?$|\/__tests__\//.test(rp) || rp.startsWith('src/test/');
  const subject = { repo: 'marketplace', path: 'apps/ops/' + rp, file: path.posix.basename(rp), rp, kind: isTest ? 'frontend-test' : 'frontend' };
  const rule = matchRule(FRONTEND_RULES, subject);
  const t = feText.get(rp); const loc = t.split('\n').filter((l) => l.trim()).length;
  const imps = feImports(rp);
  const c = { id: `fe:${rp}`, kind: isTest ? 'frontend-test' : rp.startsWith('src/pages/') ? 'frontend-page' : rp.startsWith('src/api/') ? 'frontend-api-module' : 'frontend-module', repo: 'marketplace', path: 'apps/ops/' + rp, name: path.posix.basename(rp), class: rule?.class ?? 'UNCLASSIFIED', ruleId: rule?.id ?? null, justification: rule?.why ?? 'no rule matched', evidence: `marketplace:apps/ops/${rp}:1`, label: rule?.label ?? 'CODE-READ', loc };
  if (rp.startsWith('src/api/') && rp !== 'src/api/schema.d.ts') { const calls = feCalls(rp); c.apiCalls = calls.length; const b = backingOf(calls); c.backingOwners = b.owners; }
  if (pageFiles.has(rp)) { const b = backingOf(pageCalls.get(rp)); c.routes = pageFiles.get(rp).sort(); c.backing = b; c.uiPackages = uniq(imps.filter((i) => i.ext && i.ext.startsWith('@kiorly/')).map((i) => i.ext)); }
  const ext = uniq(imps.filter((i) => i.ext).map((i) => i.ext)); c.externalImports = ext.filter((e) => e.startsWith('@kiorly/'));
  feComponents.push(c);
}
const frontendRoutes = routesFe.filter((r) => !r.layout).map((r) => {
  const pc = r.file ? feComponents.find((c) => c.id === 'fe:' + r.file) : null;
  const ws = workspaceOf(r.path);
  return { id: `fe-route:${r.path || '/'}`, kind: 'frontend-route', path: r.path || '/', workspace: ws, page: r.file ? 'apps/ops/' + r.file : null, element: r.element, redirect: r.redirect, class: 'ADMIN_OWNED', ruleId: 'FE_ROUTE_ADMIN_SHELL', justification: 'route of the admin console shell; the console is the management-plane UI (capability owners listed in backingOwners)', evidence: `marketplace:apps/ops/src/App.tsx:${r.line}`, label: 'CODE-READ', backingOwners: pc?.backing?.owners ?? {}, writeOwners: pc?.backing?.writeOwners ?? {}, apiCalls: pc?.backing?.calls ?? 0 };
});

// guide articles
const articlesDir = path.join(MPR, 'Docs/help/articles');
const articles = fs.existsSync(articlesDir) ? fs.readdirSync(articlesDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : [];
const featureMap = readJson(path.join(MPR, 'Docs/help/feature-map.json'));
const articleComps = articles.map((a) => { let meta = {}; try { meta = readJson(path.join(articlesDir, a, 'meta.json')); } catch { /* none */ } return { id: `guide:${a}`, kind: 'guide-article', repo: 'marketplace', path: `Docs/help/articles/${a}`, name: a, class: 'ADMIN_OWNED', ruleId: 'GUIDE_ADMIN_CONSOLE', justification: 'help article of the admin console (Help Center, apps/ops/src/help); moves with the console, content owner Admin', evidence: `marketplace:Docs/help/articles/${a}/meta.json:1`, label: 'CODE-READ', featureId: meta.featureId ?? null, locales: fs.readdirSync(path.join(articlesDir, a)).filter((x) => x.endsWith('.md')).map((x) => x.replace('.md', '')).sort() }; });

// deploy/infra/tooling references
const deployComps = [];
for (const dp of DEPLOY_PATTERNS) {
  for (const root of dp.roots) {
    const base = path.join(MPR, root); const files = fs.existsSync(base) && fs.statSync(base).isFile() ? [base] : walk(base, (p) => /\.(sh|mjs|cjs|js|ya?ml|json|tf|tfvars|snippet|md)$/.test(p) || /Caddyfile/.test(p));
    for (const fp of files) {
      const rp = rel(MPR, fp); if (rp.startsWith('apps/ops/') || rp.startsWith('Docs/help/articles')) continue; const t = rd(fp); const sl = lineStarts(t); const re = new RegExp(dp.re, 'g'); const lines = [];
      for (const m of t.matchAll(re)) lines.push(lineAt(sl, m.index));
      if (lines.length) deployComps.push({ id: `deploy:${rp}`, kind: dp.kind, repo: 'marketplace', path: rp, name: path.basename(rp), class: dp.class, ruleId: dp.id, justification: dp.why, evidence: `marketplace:${rp}:${lines[0]}`, label: 'CODE-READ', lines: uniq(lines.map(String)).map(Number).sort((a, b) => a - b).slice(0, 12) });
    }
  }
}
const seenDeploy = new Set(); const deployUniq = deployComps.filter((c) => (seenDeploy.has(c.id) ? false : seenDeploy.add(c.id))).sort((a, b) => (a.id < b.id ? -1 : 1));

// e2e / playwright configs / scripts
const feOtherComps = [];
for (const fp of walk(OPS, (p) => { const r = rel(OPS, p); return !r.startsWith('src/') && !r.startsWith('public/') && /\.(ts|tsx|mjs|js|json|html|cjs)$/.test(r); })) {
  const rp = rel(OPS, fp); const isE2e = rp.startsWith('e2e/') || /^playwright/.test(rp); const isCfg = !isE2e;
  feOtherComps.push({ id: `fe:${rp}`, kind: isE2e ? 'frontend-e2e-test' : rp.startsWith('scripts/') ? 'frontend-build-script' : 'frontend-config', repo: 'marketplace', path: 'apps/ops/' + rp, name: path.basename(rp), class: rp === 'scripts/gen-api.mjs' ? 'TEMPORARY_COMPATIBILITY' : 'ADMIN_OWNED', ruleId: rp === 'scripts/gen-api.mjs' ? 'FE_GEN_API_FROM_MP_OPENAPI' : isE2e ? 'FE_E2E_ADMIN' : 'FE_CONFIG_ADMIN', justification: rp === 'scripts/gen-api.mjs' ? 'generates src/api/schema.d.ts from the Marketplace-wide OpenAPI contract (../api/openapi); must move to an Admin-owned contract in A1' : isE2e ? 'end-to-end test of the admin console; runs against the Marketplace API today (A5 retargets)' : 'build/tooling config of the admin web app', evidence: `marketplace:apps/ops/${rp}:1`, label: 'CODE-READ' });
  void isCfg;
}
const publicDir = path.join(OPS, 'public'); const publicCount = walk(publicDir).length;

// B3: routes that are not an admin API (patient audience) are tagged so they are not counted as Admin operations
for (const r of routeComps) r.surface = ROUTE_INCLUSION_SCOPE.notAdminSurfaceRoutePrefixRe.test(r.route) ? 'NOT_ADMIN_SURFACE' : 'ADMIN_SURFACE';

// ---------------------------------------------------------------- route inclusion scope (A0G-03, explicit and counted)
const routeMapFile = path.join(MPR, 'apps/api/boundaries/service-route-map.json');
const routeMapData = readJson(routeMapFile) ?? {};
const kernelOwnerRules = (routeMapData.kernelOwnerRules ?? []).map((k) => ({ pattern: k.pattern, dirs: k.dirs ?? [], regex: k.regex }));
if (!kernelOwnerRules.length) throw new Error(`kernelOwnerRules missing in ${routeMapFile}`);
const concreteOf = (route) => '/api/v1/' + route.split('/').map((s) => (/^:[A-Za-z_]\w*$/.test(s) || /^\{.*\}$/.test(s) ? 'x' : s)).join('/');
const kernelMatch = (route) => kernelOwnerRules.find((k) => new RegExp(k.regex).test(concreteOf(route))) ?? null;
const kernelSeen = new Map();
for (const f of nonSpec.filter((x) => x.repo === 'platform')) for (const c of f.classes.filter((x) => x.controller !== null)) for (const r of f.routes.filter((x) => x.cls === c.name)) {
  const route = [c.controller, r.sub].filter(Boolean).join('/').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, ''); if (!route) continue;
  const kr = kernelMatch(route); if (!kr) continue;
  const key = `${r.method} ${route}`; if (!kernelSeen.has(key)) kernelSeen.set(key, { method: r.method, route, controller: c.name, file: `platform:${f.path}:${r.line}`, pattern: kr.pattern });
}
const kernelRoutes = [...kernelSeen.values()].sort((a, b) => (`${a.route} ${a.method}` < `${b.route} ${b.method}` ? -1 : 1));
const isExcludedKernel = (pattern) => ROUTE_INCLUSION_SCOPE.nonAdminKernelOwnerPatterns.includes(pattern);
const normRouteKey = (method, route) => `${String(method).toUpperCase()} ${route.replace(/\{[^}]+\}/g, 'x').replace(/:[A-Za-z_]\w*/g, 'x')}`;
const routeRowByKey = new Map(routeComps.map((r) => [normRouteKey(r.method, r.route), r]));
const kernelRouteRow = (x) => routeRowByKey.get(normRouteKey(x.method, x.route)) ?? null;
const kernelInRows = kernelRoutes.filter((x) => !isExcludedKernel(x.pattern) && kernelRouteRow(x) !== null);
const kernelMissingFromRows = kernelRoutes.filter((x) => !isExcludedKernel(x.pattern) && kernelRouteRow(x) === null);
const kernelExcluded = kernelRoutes.filter((x) => isExcludedKernel(x.pattern));
const kernelByPattern = {}; for (const x of kernelRoutes) kernelByPattern[x.pattern] = (kernelByPattern[x.pattern] ?? 0) + 1;
const adminSurfaceN = routeComps.filter((r) => r.surface === 'ADMIN_SURFACE').length;
const notAdminSurfaceN = routeComps.filter((r) => r.surface === 'NOT_ADMIN_SURFACE').length;
const routeScope = {
  ruleId: ROUTE_INCLUSION_SCOPE.id,
  rule: ROUTE_INCLUSION_SCOPE.rule,
  adminSurfaceControllerPrefixRe: String(ROUTE_INCLUSION_SCOPE.adminSurfaceControllerPrefixRe),
  notAdminSurfaceRoutePrefixRe: String(ROUTE_INCLUSION_SCOPE.notAdminSurfaceRoutePrefixRe),
  includeCommittedAdminRouteInventory: ROUTE_INCLUSION_SCOPE.includeCommittedAdminRouteInventory,
  includeSourceScanAdminControllers: ROUTE_INCLUSION_SCOPE.includeSourceScanAdminControllers,
  included: { committedAdminRouteInventory: invOps.length, sourceScanAdminControllers: routeComps.filter((r) => r.source).length, total: routeComps.length },
  surfaces: { adminSurfaceOperations: adminSurfaceN, notAdminSurfaceOperations: notAdminSurfaceN, sum: adminSurfaceN + notAdminSurfaceN, equalsRouteRows: adminSurfaceN + notAdminSurfaceN === routeComps.length },
  kernelOwnerRules: {
    source: 'marketplace:apps/api/boundaries/service-route-map.json kernelOwnerRules',
    patterns: kernelOwnerRules.map((k) => k.pattern),
    kernelOwnerClass: ROUTE_INCLUSION_SCOPE.kernelOwnerClass,
    platformControllerRoutesMatched: kernelRoutes.length,
    inA0RouteRows: kernelInRows.length,
    adminKernelRoutesMissingFromA0RouteRows: kernelMissingFromRows.map((x) => `${x.method} ${x.route} (pattern ${x.pattern})`),
    inA0RouteRowsNotKernelClass: kernelInRows.filter((x) => kernelRouteRow(x).class !== ROUTE_INCLUSION_SCOPE.kernelOwnerClass).map((x) => `${x.method} ${x.route} (${kernelRouteRow(x).class})`),
    excludedNonAdminSurface: {
      count: kernelExcluded.length,
      byPattern: Object.fromEntries(ROUTE_INCLUSION_SCOPE.nonAdminKernelOwnerPatterns.map((p) => [p, kernelExcluded.filter((x) => x.pattern === p).length])),
      routes: kernelExcluded.map((x) => `${x.method} ${x.route} (${x.controller}, pattern ${x.pattern}, owner ${ROUTE_INCLUSION_SCOPE.kernelOwnerClass})`),
      note: 'PLATFORM kernel-owned public/feed/inbox routes, NOT admin surface: excluded from the A0 admin route rows and counted here exactly; they are never ADMIN_OWNED and never adminSurfaceOperations.',
    },
    byPattern: kernelByPattern,
  },
};

// ---------------------------------------------------------------- models
const adminComps = components.filter((c) => c.kind.startsWith('backend-') && c.kind !== 'backend-test');
// model scope: the 57 registry models of the Ops module plus every model the Ops / Enterprise-Ops source reads or writes (other admin controllers belong to their own owners)
const adminModelsTouched = new Set(); for (const c of adminComps.filter((x) => opsDirs.has(x.module) && x.repo === 'platform')) for (const m of [...c.modelsWritten, ...c.modelsRead]) adminModelsTouched.add(m);
for (const m of opsRegistry.data.models) adminModelsTouched.add(m);
const modelComps = [];
const adminWriteFiles = (m) => [...(modelWriters.get(m)?.values() ?? [])];
for (const m of [...adminModelsTouched].sort()) {
  const w = adminWriteFiles(m); const rd_ = [...(modelReaders.get(m)?.values() ?? [])];
  // B1/N2: shared-library files (auth guard, ports) are NOT Admin; Help is an Admin module (internal staff only)
  const compClass = (e) => compById.get(`be:${e.repo}:${e.path}`)?.class ?? null;
  const isSharedLib = (e) => compClass(e) === 'SHARED_LIBRARY';
  const inAdmin = (e) => !isSharedLib(e) && (adminSet.has(e.repo + ':' + e.path) || (e.repo === 'platform' && e.dir === 'help'));
  const writersAdmin = w.filter(inAdmin); const writersOther = w.filter((e) => !inAdmin(e));
  const sharedLibWriters = w.filter(isSharedLib); const sharedLibReaders = rd_.filter(isSharedLib);
  const tm = tableMap.models[m] ?? null; const decl = tableOwn.decisions[m] ?? null;
  const inRegistry = opsRegistry.data.models.includes(m); const coord = MODEL_COORDINATOR_DECISIONS[m] ?? null; const ownerDecl = MODEL_DECLARED_OWNERS[m] ?? null; const adoptedOwner = ownerDecl !== null;
  const writerDirs = uniq(writersOther.map((e) => `${e.repo}:${e.dir}`));
  const ov = MODEL_OVERRIDES[m] ?? null; const payLedger = tableMap.payLedger.models.includes(m); const rule = ov || payLedger ? null : MODEL_RULES.find((r) => new RegExp(r.re).test(m)) ?? null;
  const decision = ov ?? (payLedger ? { class: 'PAY_OWNED', why: 'listed in table-database-map.json payLedger.models (Pay ledger and PSP records; no second ledger in Admin)', decision: null, id: 'MODEL_PAY_LEDGER', label: 'CODE-READ' } : rule ? { class: rule.class, why: rule.why, decision: rule.decision ?? null, id: rule.id } : { class: 'UNCLASSIFIED', why: 'no model rule matched', decision: null, id: null });
  modelComps.push({
    id: `model:${m}`, kind: 'prisma-model', name: m, class: decision.class, ruleId: ov ? 'MODEL_OVERRIDE' : decision.id, justification: decision.why, label: decision.label ?? (decision.decision ? 'UNVERIFIED' : 'CODE-READ'),
    evidence: `marketplace:apps/api/prisma/schema.prisma:${modelLine.get(m) ?? 1}`, inOpsRegistry: inRegistry, database: tm?.db ?? null, zone: tm?.zone ?? null, placementBasis: tm?.basis ?? null, declaredOwner: decision.declaredOwner ?? ownerDecl ?? decl?.owner ?? null, ownerPort: decision.ownerPort ?? null,
    writersAdminSurface: writersAdmin.map((e) => `${e.repo}:${e.path}:${e.lines[0]}`).sort(), writersOutsideAdmin: writersOther.map((e) => `${e.repo}:${e.path}:${e.lines[0]}`).sort(), writerModulesOutsideAdmin: writerDirs,
    readersCount: rd_.length, readersOutsideAdmin: rd_.filter((e) => !inAdmin(e)).length, readerModulesOutsideAdmin: uniq(rd_.filter((e) => !inAdmin(e)).map((e) => `${e.repo}:${e.dir}`)), sharedLibraryReaders: sharedLibReaders.map((e) => `${e.repo}:${e.path}:${e.lines[0]}`).sort(), sharedLibraryWriters: sharedLibWriters.map((e) => `${e.repo}:${e.path}:${e.lines[0]}`).sort(), crossAccess: dataSplitAccess.cross?.[m] ? { owner: dataSplitAccess.cross[m].owner, mode: dataSplitAccess.cross[m].mode, port: dataSplitAccess.cross[m].port } : null,
    needsDecision: coord ? null : decision.decision ?? null, openQuestion: coord ? decision.decision ?? null : null, coordinatorDecision: coord ?? null,
    decisionType: coord ? 'DECIDED' : adoptedOwner ? 'DECIDED' : decision.decision ? (MODEL_DECISION_META[m]?.type ?? 'CONTRACT_REQUIRED') : null, decider: coord ? 'coordinator (decided 2026-12-27)' : adoptedOwner ? 'coordinator (A0G-04 owner decision table, PR 814 merged 2026-12-27)' : decision.decision ? (MODEL_DECISION_META[m]?.decider ?? 'coordinator (claude-coordinator)') : null,
  });
}

// ---------------------------------------------------------------- couplings and DAG
const ownerOfDir = (repo, dir) => { const e = registryDir.get(dir); void repo; return e ? { zone: e.zone, product: e.product, sharedClass: e.sharedClass } : null; };
const DIR_OWNER = (dir) => { const rule = matchRule(FILE_RULES, { repo: 'any', dir, path: `${dir}/`, file: '', kind: 'dir' }); return rule ? rule.class : null; };
void ownerOfDir; void DIR_OWNER;
const modelClass = new Map(modelComps.map((m) => [m.name, m.class]));
const couplings = [];
for (const c of adminComps) {
  const foreignWrites = c.modelsWritten.filter((m) => modelClass.get(m) && !['ADMIN_OWNED'].includes(modelClass.get(m)) && modelClass.get(m) !== c.class && !(m === 'AuditLog'));
  const foreignInj = c.injected.filter((i) => i.owner && !['ADMIN_OWNED', 'SHARED_LIBRARY', 'TEMPORARY_COMPATIBILITY'].includes(i.owner) && i.owner !== c.class);
  const txForeign = c.transactions.length && foreignWrites.length ? c.transactions.length : 0;
  const rawForeign = c.rawSql.filter((r) => r.models.some((m) => modelClass.get(m) && modelClass.get(m) !== 'ADMIN_OWNED')).length;
  const foreignReads = c.modelsRead.filter((m) => modelClass.get(m) && modelClass.get(m) !== 'ADMIN_OWNED' && modelClass.get(m) !== c.class && !foreignWrites.includes(m));
  const score = foreignWrites.length * 5 + foreignInj.length * 3 + (txForeign ? 4 : 0) + rawForeign * 3 + Math.min(foreignReads.length, 10);
  if (score > 0) couplings.push({ id: c.id, path: c.path, repo: c.repo, class: c.class, score, foreignModelWrites: foreignWrites.map((m) => `${m}(${modelClass.get(m)})`), foreignInjected: foreignInj.map((i) => `${i.token && /^SVC\./.test(i.token) ? i.token : i.type}(${i.owner})`), transactionWithForeignWrite: !!txForeign, rawSqlOnForeignModels: rawForeign, foreignModelReads: foreignReads.length, evidence: c.evidence });
}
couplings.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));

// directory-level import graph for the admin dirs (prohibited synchronous cycles)
const dirEdges = new Map();
const addEdge = (a, b, why) => { if (a === b) return; const k = `${a}->${b}`; if (!dirEdges.has(k)) dirEdges.set(k, { from: a, to: b, count: 0, via: [] }); const e = dirEdges.get(k); e.count++; if (e.via.length < 3) e.via.push(why); };
const adminDirsSet = new Set(['ops', 'enterprise-ops']);
for (const f of nonSpec) {
  for (const i of f.imports) {
    if (!i.spec.startsWith('..') || i.typeOnly) continue;
    const m = /^\.\.\/([\w-]+)/.exec(i.spec); if (!m) continue; addEdge(f.dir, m[1], `${f.path}:${i.line}`);
  }
}
function scc(nodes, edges) {
  const adj = new Map(nodes.map((n) => [n, []])); for (const e of edges) if (adj.has(e.from) && adj.has(e.to)) adj.get(e.from).push(e.to);
  let idx = 0; const st = []; const on = new Set(); const ix = new Map(); const low = new Map(); const out = [];
  const go = (v) => { ix.set(v, idx); low.set(v, idx); idx++; st.push(v); on.add(v); for (const w of adj.get(v)) { if (!ix.has(w)) { go(w); low.set(v, Math.min(low.get(v), low.get(w))); } else if (on.has(w)) low.set(v, Math.min(low.get(v), ix.get(w))); } if (low.get(v) === ix.get(v)) { const comp = []; let w; do { w = st.pop(); on.delete(w); comp.push(w); } while (w !== v); if (comp.length > 1) out.push(comp.sort()); } };
  for (const n of [...adj.keys()].sort()) if (!ix.has(n)) go(n);
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
const allDirs = uniq([...dirEdges.values()].flatMap((e) => [e.from, e.to]));
const edgeList = [...dirEdges.values()].sort((a, b) => (`${a.from}->${a.to}` < `${b.from}->${b.to}` ? -1 : 1));
const cycles = scc(allDirs, edgeList);
const adminReach = (() => { const seen = new Set(adminDirsSet); const q = [...adminDirsSet]; while (q.length) { const v = q.pop(); for (const e of edgeList) if (e.from === v && !seen.has(e.to)) { seen.add(e.to); q.push(e.to); } } return seen; })();
const adminOut = edgeList.filter((e) => adminDirsSet.has(e.from) && !adminDirsSet.has(e.to));
const adminIn = edgeList.filter((e) => adminDirsSet.has(e.to) && !adminDirsSet.has(e.from));
const dirOwnerClass = (d) => {
  if (adminDirsSet.has(d)) return 'ADMIN_OWNED';
  for (const repo of ['platform', 'marketplace']) { const r = matchRule(FILE_RULES.filter((x) => x.dirDefault), { repo, dir: d, path: `src/${d}/x.ts`, file: 'x.ts', kind: 'dir' }); if (r) return r.class; }
  return null;
};

// ---------------------------------------------------------------- guide / feature / role data
const roleSet = new Set(); for (const r of routeComps) for (const x of r.roles) roleSet.add(x);

// ---------------------------------------------------------------- Marketplace integration tests and contract artifacts
const intTestComps = [];
{
  const dir = path.join(MPR, 'apps/api/test'); const re = new RegExp(INT_TEST_FILE_RE);
  for (const fp of walk(dir, (p) => /\.ts$/.test(p))) {
    const rp = rel(MPR, fp); if (!re.test(path.basename(rp))) continue;
    const rule = matchRule(INT_TEST_RULES, { repo: 'marketplace', path: rp, file: path.basename(rp), kind: 'test' });
    intTestComps.push({ id: `bt:marketplace:${rp}`, kind: 'backend-integration-test', repo: 'marketplace', path: rp, name: path.basename(rp), class: rule.class, ruleId: rule.id, justification: rule.why, evidence: `marketplace:${rp}:1`, label: 'CODE-READ', loc: rd(fp).split('\n').filter((l) => l.trim()).length });
  }
}
const openapi = readJson(path.join(MPR, 'apps/api/openapi/kiorly-api.v1.openapi.json'));
const openapiPaths = Object.keys(openapi.paths);
const adminOpenapiPaths = openapiPaths.filter((k) => /^\/api\/v1\/(admin|ops|identity)\b|\/ops\//.test(k));
const artifactComps = [
  { id: 'artifact:apps/api/openapi/kiorly-api.v1.openapi.json', kind: 'contract-artifact', repo: 'marketplace', path: 'apps/api/openapi/kiorly-api.v1.openapi.json', name: 'kiorly-api.v1.openapi.json', class: 'TEMPORARY_COMPATIBILITY', ruleId: 'ARTIFACT_MP_WIDE_OPENAPI', justification: `one Marketplace-wide OpenAPI file (${openapiPaths.length} paths, ${adminOpenapiPaths.length} admin/ops/identity paths) is the only contract the admin SPA generates from; Admin needs its own contract (A1)`, evidence: 'marketplace:apps/api/openapi/kiorly-api.v1.openapi.json:1', label: 'MEASURED', paths: openapiPaths.length, adminPaths: adminOpenapiPaths.length },
  { id: 'artifact:Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json', kind: 'contract-artifact', repo: 'marketplace', path: 'Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json', name: 'CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json', class: 'TEMPORARY_COMPATIBILITY', ruleId: 'ARTIFACT_ADMIN_ROUTE_INVENTORY', justification: `generated per-route security inventory (${invOps.length} operations, workspace classes ${JSON.stringify(adminRouteInv.counts)}); input of this inventory; moves with the Admin contract`, evidence: 'marketplace:Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json:1', label: 'MEASURED', operations: invOps.length },
  { id: 'artifact:apps/api/boundaries/ownership-registry.json', kind: 'contract-artifact', repo: 'marketplace', path: 'apps/api/boundaries/ownership-registry.json', name: 'ownership-registry.json', class: 'MARKETPLACE_OWNED', ruleId: 'ARTIFACT_OWNERSHIP_REGISTRY', justification: 'boundary registry that classes Ops as one SHARED service of 143 files (starting point of this inventory); Admin gets its own registry entry when extracted', evidence: 'marketplace:apps/api/boundaries/ownership-registry.json:1', label: 'CODE-READ' },
];

// ---------------------------------------------------------------- owner graph (class level) and prohibited synchronous cycles
const modelClassByName = new Map(modelComps.map((m) => [m.name, m.class]));
const ADMINISH = new Set(['ADMIN_OWNED', 'TEMPORARY_COMPATIBILITY']);
const ownerEdges = new Map();
const addOE = (from, to, kind, ev) => { const k = `${from}|${to}|${kind}`; if (!ownerEdges.has(k)) ownerEdges.set(k, { from, to, kind, count: 0, examples: [] }); const e = ownerEdges.get(k); e.count++; if (e.examples.length < 4 && !e.examples.includes(ev)) e.examples.push(ev); };
const SYNC_KINDS = new Set(['in-process-injection', 'in-process-import', 'direct-table-read', 'direct-table-write', 'zone-read']);
for (const c of adminComps.filter((x) => opsDirs.has(x.module) && x.repo === 'platform' && ADMINISH.has(x.class))) {
  for (const i of c.injected) if (i.owner && !['ADMIN_OWNED', 'SHARED_LIBRARY', 'TEMPORARY_COMPATIBILITY'].includes(i.owner)) addOE('ADMIN_OWNED', i.owner, /Client$|Reader$|^ActivitySignalPort$/.test(i.type) ? 'signed-http-client' : 'in-process-injection', `${c.path}: ${i.type}`);
  for (const imp of c.imports) { const m = /^\.\.\/([\w-]+)\//.exec(imp); if (!m) continue; const o = dirOwnerClass(m[1]); if (o && !['ADMIN_OWNED', 'SHARED_LIBRARY', 'TEMPORARY_COMPATIBILITY'].includes(o)) addOE('ADMIN_OWNED', o, 'in-process-import', `${c.path}: ${imp}`); }
  for (const m of c.modelsRead) { const o = modelClassByName.get(m); if (o && !ADMINISH.has(o)) addOE('ADMIN_OWNED', o, 'direct-table-read', `${c.path}: ${m}`); }
  for (const m of c.modelsWritten) { const o = modelClassByName.get(m); if (o && !ADMINISH.has(o)) addOE('ADMIN_OWNED', o, 'direct-table-write', `${c.path}: ${m}`); }
}
// zone-read edges: ZoneReads.of('<Model>') from the admin surface (Ops, Enterprise-Ops, Help and the other admin controllers) to the zone that owns the model (Platform source map)
const ZONE_CLASS = { PROVIDER: 'PROVIDER_OWNED', MARKETPLACE: 'MARKETPLACE_OWNED', PLATFORM: 'PLATFORM_OWNED' };
// Candidates are every non-spec Platform file (the zone-read port and owner map are Platform's) with a clean ZoneReads call (never pre-filtered to the admin set). Admin-owned = the Ops, Enterprise-Ops and Help module files whose component class is Admin-ish; every other caller is listed apart as zoneOutsideAdmin (class null = the file is not a classified component)
const zoneCandidates = nonSpec.filter((f) => f.repo === 'platform').map((f) => ({ f, calls: f.zoneReadCalls.filter((c) => ZONE_READ_OWNER[c.model]), cls: compById.get(`be:${f.repo}:${f.path}`)?.class ?? null })).filter((x) => x.calls.length);
const isAdminZoneFile = ({ f, cls }) => f.repo === 'platform' && (opsDirs.has(f.dir) || f.dir === 'help') && (cls === null || ADMINISH.has(cls));
const zoneFiles = zoneCandidates.filter(isAdminZoneFile);
const zoneOutsideAdmin = zoneCandidates.filter((x) => !isAdminZoneFile(x)).map(({ f, calls, cls }) => ({ path: `${f.repo}:${f.path}`, class: cls, calls: calls.length, models: uniq(calls.map((c) => c.model)) })).sort((a, b) => (a.path < b.path ? -1 : 1));
const zrByModel = {}; const zrByZone = {}; const zrByFile = [];
for (const { f, calls } of zoneFiles) {
  zrByFile.push({ path: `${f.repo}:${f.path}`, calls: calls.length, models: uniq(calls.map((c) => c.model)) });
  for (const c of calls) { zrByModel[c.model] = (zrByModel[c.model] ?? 0) + 1; zrByZone[ZONE_READ_OWNER[c.model]] = (zrByZone[ZONE_READ_OWNER[c.model]] ?? 0) + 1; addOE('ADMIN_OWNED', ZONE_CLASS[ZONE_READ_OWNER[c.model]], 'zone-read', `${f.path}:${c.line} ${c.model}`); }
}
// independent cross-check: a separate walk over every non-spec Platform .ts file, comment-stripped, counted with its own regex; must equal Admin + outside
const zoneCleanTotalPlatform = walk(path.join(PKR, 'src'), (p) => p.endsWith('.ts') && !p.endsWith('.d.ts') && !/\.(spec|test)\.ts$/.test(p)).reduce((a, fp) => a + [...stripComments(rd(fp)).matchAll(/\.of\(\s*(['"`])([A-Z]\w*)\1\s*\)/g)].filter((m) => ZONE_READ_OWNER[m[2]]).length, 0);
const zoneCandidateTotalPlatform = zoneCandidates.reduce((a, x) => a + x.calls.length, 0);
if (zoneCleanTotalPlatform !== zoneCandidateTotalPlatform) throw new Error(`zone-read denominator drift: direct clean total ${zoneCleanTotalPlatform} != candidates ${zoneCandidateTotalPlatform}`);
// Marketplace side: the same clean `.of('<model>')` calls in non-spec Marketplace files, listed apart and never counted in the Admin or Platform totals (the zone-read port is Platform's; these are Marketplace's own callers of an owner-map model)
const marketplaceSideFiles = nonSpec.filter((f) => f.repo === 'marketplace').map((f) => ({ path: `marketplace:${f.path}`, calls: f.zoneReadCalls.filter((c) => ZONE_READ_OWNER[c.model]) })).filter((x) => x.calls.length).map((x) => ({ path: x.path, calls: x.calls.length, models: uniq(x.calls.map((c) => c.model)) })).sort((a, b) => (a.path < b.path ? -1 : 1));
const marketplaceSideDirect = walk(path.join(MPR, 'apps/api/src'), (p) => p.endsWith('.ts') && !p.endsWith('.d.ts') && !/\.(spec|test)\.ts$/.test(p)).reduce((a, fp) => a + [...stripComments(rd(fp)).matchAll(/\.of\(\s*(['"`])([A-Z]\w*)\1\s*\)/g)].filter((m) => ZONE_READ_OWNER[m[2]]).length, 0);
if (marketplaceSideDirect !== marketplaceSideFiles.reduce((a, x) => a + x.calls, 0)) throw new Error('zone-read marketplaceSide drift');
zrByFile.sort((a, b) => (a.path < b.path ? -1 : 1));
const zoneReads = {
  note: 'ZoneReads.of(model) foreign reads from the admin surface; MEASURED. The model-to-zone owner map is read from the Platform source at the pinned ref (ownerMapSource), never copied. In-process today, so counted as a synchronous coupling.',
  ownerMapSource: `platform:${ZONE_MAP_SRC}`, ownerMapModels: Object.keys(ZONE_READ_OWNER).length,
  calls: Object.values(zrByModel).reduce((a, b) => a + b, 0), models: Object.keys(zrByModel).length, files: zrByFile.length,
  byOwnerZone: sortObj(zrByZone), byModel: sortObj(zrByModel), ownerOf: sortObj(Object.fromEntries(Object.keys(zrByModel).map((m) => [m, ZONE_READ_OWNER[m]]))), byFile: zrByFile,
  cleanTotalPlatform: zoneCleanTotalPlatform,
  marketplaceSide: { note: 'UNCOUNTED in every zone-read total above: clean .of(<owner-map model>) calls in non-spec Marketplace files, listed apart (comments stripped, same owner map); the zone-read port and the Admin edge are Platform-side, so these are not Admin or Platform couplings', calls: marketplaceSideFiles.reduce((a, x) => a + x.calls, 0), files: marketplaceSideFiles },
  outsideAdminOwned: { note: 'all other non-spec Platform files that call ZoneReads.of with a model in the owner map (comments excluded): domain services of other owners, shared-library files; not counted in the Admin total above. class is the component class, null where the file is not a classified component', calls: zoneOutsideAdmin.reduce((a, x) => a + x.calls, 0), files: zoneOutsideAdmin },
  modelsPerZone: sortObj(Object.keys(zrByModel).reduce((a, m) => { a[ZONE_READ_OWNER[m]] = (a[ZONE_READ_OWNER[m]] ?? 0) + 1; return a; }, {})),
};
for (const it of inboundToAdmin) { if (it.fromModule === '(root)') continue; const o = dirOwnerClass(it.fromModule); if (o && o !== 'ADMIN_OWNED') addOE(o, 'ADMIN_OWNED', 'in-process-import', `${it.from} -> ${it.target}`); }
for (const pc of feComponents.filter((x) => x.backing)) for (const [o, n] of Object.entries(pc.backing.owners)) if (o !== 'ADMIN_OWNED') for (let k = 0; k < n; k++) addOE('ADMIN_OWNED', o, 'http-api-call-from-spa', pc.path);
const ownerEdgeList = [...ownerEdges.values()].sort((a, b) => (`${a.from}|${a.to}|${a.kind}` < `${b.from}|${b.to}|${b.kind}` ? -1 : 1));
const syncPair = (a, b) => ownerEdgeList.filter((e) => e.from === a && e.to === b && SYNC_KINDS.has(e.kind));
const prohibitedCycles = [];
const clsList = Object.keys(CLASSES);
for (let i = 0; i < clsList.length; i++) for (let j = i + 1; j < clsList.length; j++) { const f = syncPair(clsList[i], clsList[j]); const r = syncPair(clsList[j], clsList[i]); if (f.length && r.length) prohibitedCycles.push({ between: [clsList[i], clsList[j]], forward: f.map((e) => ({ kind: e.kind, count: e.count, examples: e.examples })), backward: r.map((e) => ({ kind: e.kind, count: e.count, examples: e.examples })) }); }

// ---------------------------------------------------------------- aggregate views
const surface = adminComps.filter((c) => opsDirs.has(c.module) && c.repo === 'platform');
const flagMap = new Map(); for (const c of surface) for (const f of c.flags) { if (!flagMap.has(f)) flagMap.set(f, []); flagMap.get(f).push(c.path); }
const flagsSummary = [...flagMap.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([flag, files]) => ({ flag, files: uniq(files), note: flag.startsWith('${') ? 'flag name is computed at runtime (UNVERIFIED value)' : null }));
const events = { produced: surface.flatMap((c) => c.eventsProduced.map((e) => ({ type: e.type, at: `${c.repo}:${c.path}:${e.line}` }))), consumed: surface.flatMap((c) => c.eventsConsumed.map((e) => ({ type: e.type, at: `${c.repo}:${c.path}:${e.line}` }))), outboxWriters: surface.filter((c) => c.modelsWritten.includes('OutboxEvent')).map((c) => c.evidence), note: 'regex scan for outbox enqueue/emit/publish and handler registration; consumption of events by Admin is not found in the scanned source (UNVERIFIED: handlers may be registered through the outbox library)' };
const workers = surface.filter((c) => c.kind === 'backend-worker' || c.schedulers.length || false).map((c) => ({ path: c.path, evidence: c.evidence, kind: c.kind, schedulers: c.schedulers, class: c.class, injected: c.injected.map((i) => i.type) }));
const envMap = new Map(); for (const c of surface) for (const e of c.envVars) { if (!envMap.has(e)) envMap.set(e, []); envMap.get(e).push(c.path); }
const integrations = {
  clients: surface.filter((c) => c.kind === 'backend-client' || /Client$/.test(c.name)).map((c) => ({ path: c.path, evidence: c.evidence, class: c.class, name: c.name, outboundHttpLines: c.outboundHttpLines.slice(0, 4), envVars: c.envVars })),
  envVars: [...envMap.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, files]) => ({ name, files: uniq(files) })),
  externalUiPackages: uniq(feComponents.flatMap((c) => c.externalImports ?? [])), spaDependencies: Object.keys(readJson(path.join(OPS, 'package.json')).dependencies ?? {}),
};
const spaCallUnion = new Map();
for (const [pf, calls] of pageCalls) for (const c of calls) { const k = `${c.method} ${c.path}`; if (!spaCallUnion.has(k)) { const hits = matchBackend(c.method, c.path); const cls = hits.length ? hits[0].class : providerRuleRes.some((re) => re.test('/api/v1' + c.path.replace(/\{p\}/g, 'x'))) ? 'PROVIDER_OWNED' : /^\/(admin|ops|identity)\b/.test(c.path) ? 'UNRESOLVED' : 'PUBLIC_OR_NON_ADMIN'; spaCallUnion.set(k, { cls, pages: new Set() }); } spaCallUnion.get(k).pages.add(pf); }
const spaUniqueEndpointsByOwner = {}; for (const v of spaCallUnion.values()) spaUniqueEndpointsByOwner[v.cls] = (spaUniqueEndpointsByOwner[v.cls] ?? 0) + 1;
const secByClass = {};
for (const r of routeComps) { const k = r.class; secByClass[k] ??= { routes: 0, stepUpDecorated: 0, mfaRequired: 0, approvalRequired: 0, auditRequired: 0, emergencyGated: 0 }; const x = secByClass[k]; x.routes++; if (r.stepUp) x.stepUpDecorated++; if (r.mfa && r.mfa !== 'not_required') x.mfaRequired++; if (r.approval && r.approval !== 'not_required') x.approvalRequired++; if (r.audit?.required) x.auditRequired++; if (r.emergencyGate) x.emergencyGated++; }
const roleCounts = {}; for (const r of routeComps) for (const x of r.roles) roleCounts[x] = (roleCounts[x] ?? 0) + 1;
const consoleRolesFe = [...(feText.get('src/lib/roleAccess.ts') ?? '').slice((feText.get('src/lib/roleAccess.ts') ?? '').indexOf('CONSOLE_ROLES'), (feText.get('src/lib/roleAccess.ts') ?? '').indexOf('as const')).matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
// ---------------------------------------------------------------- A0 recount: console roles and the baseline of the committed inventory (PR 788, read from git history, so a rerun never compares the file with itself)
const BASELINE_REF = 'a1e545bd0'; const BASELINE_FILE = '_docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json';
const baseline = (() => { try { return JSON.parse(execFileSync('git', ['-C', path.dirname(new URL(import.meta.url).pathname), 'show', `${BASELINE_REF}:${BASELINE_FILE}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 })); } catch { return null; } })();
const platformRolesText = rd(path.join(PKR, 'src/auth/internal-roles.ts'));
const platformInternalRoles = uniq([...platformRolesText.slice(platformRolesText.indexOf('export const INTERNAL_ROLES'), platformRolesText.indexOf('export const INTERNAL_ROLE_NAMES')).matchAll(/\{\s*role:\s*'([a-z_]+)'/g)].map((m) => m[1]));
const spaRoles = uniq(consoleRolesFe); const spaScopeRoles = uniq(Object.keys(ROLE_PRODUCT_SCOPE)); const routeLiteralRoles = uniq([...roleSet].filter((r) => /^[a-z][a-z_]*$/.test(r)));
const setDiff = (a, b) => { const sb = new Set(b); return a.filter((x) => !sb.has(x)); };
const rolesRecount = {
  note: 'recount of the console roles from four sources, MEASURED: the Platform role table (src/auth/internal-roles.ts INTERNAL_ROLES), the SPA CONSOLE_ROLES, the SPA ROLE_PRODUCT_SCOPE keys and the literal strings in @Roles of the admin routes (constants and spreads are not resolved). drift lists are set differences; vsCommittedInventory compares with the PR 788 inventory read from git history.',
  baselineRef: baseline ? BASELINE_REF : null,
  platformInternalRoles, spaConsoleRoles: spaRoles, spaProductScopeRoles: spaScopeRoles, routeLiteralRoles,
  counts: { platformInternalRoles: platformInternalRoles.length, spaConsoleRoles: spaRoles.length, spaProductScopeRoles: spaScopeRoles.length, routeLiteralRoles: routeLiteralRoles.length },
  committedConsoleRolesInSpa: baseline ? baseline.views.consoleRolesInSpa.length : null,
  drift: {
    inSpaNotInPlatform: setDiff(spaRoles, platformInternalRoles), inPlatformNotInSpa: setDiff(platformInternalRoles, spaRoles),
    inSpaNotInProductScope: setDiff(spaRoles, spaScopeRoles), inProductScopeNotInSpa: setDiff(spaScopeRoles, spaRoles), routeLiteralNotInSpa: setDiff(routeLiteralRoles, spaRoles),
    vsCommittedInventory: baseline ? { spaConsoleRolesAdded: setDiff(spaRoles, baseline.views.consoleRolesInSpa), spaConsoleRolesRemoved: setDiff(baseline.views.consoleRolesInSpa, spaRoles), routeLiteralRolesAdded: setDiff(routeLiteralRoles, baseline.frontend.consoleRolesInRoutes), routeLiteralRolesRemoved: setDiff(baseline.frontend.consoleRolesInRoutes, routeLiteralRoles) } : null,
  },
};
const providerServedFromSpa = (() => { const set = new Map(); for (const c of feComponents.filter((x) => x.backing)) for (const call of pageCalls.get(c.path.replace('apps/ops/', '')) ?? []) { const hits = matchBackend(call.method, call.path); if (!hits.length && providerRuleRes.some((re) => re.test('/api/v1' + call.path.replace(/\{p\}/g, 'x')))) set.set(`${call.method} ${call.path}`, (set.get(`${call.method} ${call.path}`) ?? new Set()).add(c.name)); } return [...set.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([call, pages]) => ({ call, pages: [...pages].sort() })); })();

// ---------------------------------------------------------------- assemble
const allComps = [...components, ...intTestComps, ...artifactComps, ...routeComps, ...feComponents, ...frontendRoutes, ...feOtherComps, ...articleComps, ...deployUniq, ...modelComps];
for (const c of allComps) if (!(c.class in CLASSES) && c.class !== 'UNCLASSIFIED') throw new Error(`bad class ${c.class} on ${c.id}`);
allComps.sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const byClass = {}; const byKindClass = {};
for (const c of allComps) { byClass[c.class] = (byClass[c.class] ?? 0) + 1; byKindClass[c.kind] ??= {}; byKindClass[c.kind][c.class] = (byKindClass[c.kind][c.class] ?? 0) + 1; }
const unclassified = allComps.filter((c) => c.class === 'UNCLASSIFIED').map((c) => c.id);
const modelByClass = {}; for (const m of modelComps) modelByClass[m.class] = (modelByClass[m.class] ?? 0) + 1;
const opsLoc = adminFiles.filter((f) => f.dir === 'ops').reduce((s, f) => s + f.loc, 0);

const result = {
  schema: 'kiorly.admin-separation.ownership-inventory/1',
  generatedBy: 'scripts/admin-separation/inventory-ops.mjs (deterministic, offline; rules in inventory-ops.rules.mjs)',
  evidenceLabels: { 'CODE-READ': 'read from source by the script or by the rule author', MEASURED: 'counted by the script from the checked-out sources', UNVERIFIED: 'judgement that needs owner confirmation or runtime evidence' },
  inputs: {
    marketplace: { repo: 'mshall/kiorly-marketplace', head: sha(MPR), note: 'origin/main at generation time' },
    platform: { repo: 'mshall/kiorly-backend-components', head: sha(PKR), pinnedRef: libsLock.platform.ref, pinnedVersion: libsLock.platform.version, pinMatchesCheckout: sha(PKR) === libsLock.platform.ref },
    boundaryFiles: ['apps/api/boundaries/ownership-registry.json', 'apps/api/boundaries/table-database-map.json', 'apps/api/boundaries/table-ownership.json', 'apps/api/boundaries/data-split-access.json', 'apps/api/boundaries/service-route-map.json', 'Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json', 'apps/api/prisma/schema.prisma'],
  },
  classes: CLASSES,
  startingPoint: { source: 'apps/api/boundaries/ownership-registry.json dir "ops"', registryFiles: opsRegistry.files, registryLoc: opsRegistry.loc, registryModels: opsRegistry.data.models.length, registryZone: opsRegistry.zone, registryExtraction: opsRegistry.extraction.status, measuredNonSpecFilesInPlatformOps: adminFiles.filter((f) => f.dir === 'ops' && f.repo === 'platform').length, measuredNonSpecLocInPlatformOps: opsLoc, measuredSpecFilesInPlatformOps: allBackend.filter((f) => f.spec && f.repo === 'platform' && f.dir === 'ops').length, measuredMarketplaceOpsDir: { nonSpecFiles: nonSpec.filter((f) => f.repo === 'marketplace' && f.dir === 'ops').map((f) => f.path), specFiles: allBackend.filter((f) => f.spec && f.repo === 'marketplace' && f.dir === 'ops').length }, measuredAdminControllersInOpsModule: adminFiles.filter((f) => f.repo === 'platform' && f.dir === 'ops').flatMap((f) => f.classes.filter((c) => c.controller !== null)).length },
  counts: {
    components: allComps.length, byClass: sortObj(byClass), byKind: sortObj(Object.fromEntries(Object.entries(byKindClass).map(([k, v]) => [k, Object.values(v).reduce((a, b) => a + b, 0)]))), byKindAndClass: Object.fromEntries(Object.entries(byKindClass).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sortObj(v)])),
    adminOperations: routeComps.length, adminSurfaceOperations: routeComps.filter((r) => r.surface === "ADMIN_SURFACE").length, notAdminSurfaceOperations: routeComps.filter((r) => r.surface === "NOT_ADMIN_SURFACE").length, adminOwnedAdminSurfaceRoutes: routeComps.filter((r) => r.surface === "ADMIN_SURFACE" && r.class === "ADMIN_OWNED").length, adminControllers: new Set(routeComps.map((r) => r.controller)).size, backendAdminFiles: adminFiles.length, frontendFiles: feComponents.length, frontendRoutes: frontendRoutes.length, frontendPages: pageFiles.size, publicAssetFiles: publicCount, guideArticles: articleComps.length,
    models: { total: modelComps.length, byClass: sortObj(modelByClass), decidedByCoordinator: modelComps.filter((m) => m.decisionType === 'DECIDED').length, pendingOwnerDecision: modelComps.filter((m) => m.decisionType === 'OWNER_DECISION').length, needingContract: modelComps.filter((m) => m.decisionType === 'CONTRACT_REQUIRED').length, adminOwnedWithoutAnyDecisionFlag: modelComps.filter((m) => m.class === 'ADMIN_OWNED' && !m.coordinatorDecision && !m.needsDecision && !m.declaredOwner).length },
    unclassified: unclassified.length,
  },
  unclassified,
  routeScope,
  driftChecks: { adminControllersInSourceMissingFromCommittedInventory: controllersMissingFromInventory, routeCountCommittedInventory: invOps.length, workspaceClassCounts: adminRouteInv.counts },
  frontend: { workspaces: ['global', 'marketplace', 'business'], roleProductScope: sortObj(ROLE_PRODUCT_SCOPE), pathWorkspaceEntries: OPS_PATH_WORKSPACE.length, consoleRolesInRoutes: [...roleSet].filter((r) => !r.startsWith('...')).sort(), featureMapFeatures: (featureMap.features ?? []).length },
  couplings: couplings.slice(0, 40), couplingsTotal: couplings.length,
  ownerGraph: { note: 'class-level edges from the Admin side: in-process injection/import, direct table access and zone-read (ZoneReads.of) are synchronous couplings; signed-http-client and http-api-call-from-spa are network calls. CODE-READ.', edges: ownerEdgeList, prohibitedSynchronousCycles: prohibitedCycles },
  views: { flags: flagsSummary, events, workers, integrations, securityRequirementsByClass: sortObj(secByClass), roleUsageInAdminRoutes: sortObj(roleCounts), consoleRolesInSpa: consoleRolesFe, providerServedCallsFromSpa: providerServedFromSpa, spaUniqueEndpointsByOwner: sortObj(spaUniqueEndpointsByOwner), spaUniqueEndpoints: spaCallUnion.size, placementDecision: { id: 'ADMIN-DATA-PLACEMENT', text: 'All ADMIN_OWNED tables sit in the shared PLATFORM database today (table-database-map.json, basis inferred). Moving them to a logical kiorly_admin database is an additive expand-contract migration; the coordinator decides timing and who owns the DDL. Models flagged needsDecision need an owner decision first.', label: 'UNVERIFIED' } },
  inboundToAdmin: { note: 'Marketplace source importing the Ops / Enterprise-Ops / Help package surface in-process (reverse coupling the Admin extraction must cut; Help was added by the A0 recount). CODE-READ.', count: inboundToAdmin.length, byAdminModule: sortObj(inboundByAdminModule), items: inboundToAdmin },
  zoneReads,
  rolesRecount,
  dag: { note: 'directory-level static import graph of both backend roots (type-only imports excluded); CODE-READ. Cycles are strongly connected components with more than one directory.', adminDirs: [...adminDirsSet], adminOutgoing: adminOut.map((e) => ({ to: e.to, ownerClass: dirOwnerClass(e.to), count: e.count, via: e.via })), adminIncoming: adminIn.map((e) => ({ from: e.from, ownerClass: dirOwnerClass(e.from), count: e.count, via: e.via })), cyclesInvolvingAdmin: cycles.filter((c) => c.some((d) => adminDirsSet.has(d))), cyclesTotal: cycles.length, reachableFromAdmin: [...adminReach].sort() },
  components: allComps,
};
result.rules = [...FILE_RULES.map((r) => ({ set: 'backend-file', ...r })), ...ROUTE_RULES.map((r) => ({ set: 'route', ...r })), ...INT_TEST_RULES.map((r) => ({ set: 'backend-int-test', ...r })), ...FRONTEND_RULES.map((r) => ({ set: 'frontend', ...r })), ...MODEL_RULES.map((r) => ({ set: 'model', id: r.id, class: r.class, why: r.why })), ...DEPLOY_PATTERNS.map((r) => ({ set: 'deploy', id: r.id, class: r.class, why: r.why }))].map((r) => ({ set: r.set, id: r.id, class: r.class, why: r.why, label: r.label ?? 'CODE-READ' })).sort((a, b) => (`${a.set}|${a.id}` < `${b.set}|${b.id}` ? -1 : 1));
const { components: compsOut, ...head } = result;
const headJson = JSON.stringify(head, (k, v) => (k === 'regex' ? undefined : v), 1);
const json = headJson.slice(0, -2) + ',\n "components": [\n' + compsOut.map((c) => '  ' + JSON.stringify(c, (k, v) => (k === 'regex' ? undefined : v))).join(',\n') + '\n ]\n}';
const RECOUNT_MD = arg('--recount-md');
let recountText = null;
if (RECOUNT_MD) {
  const z = zoneReads; const r = rolesRecount; const bl = baseline; const L = (a) => (a.length ? a.map((x) => `\`${x}\``).join(', ') : 'none');
  const cyc = (x) => x.prohibitedSynchronousCycles ?? x;
  const out = [
    '# Admin separation A0 recount (zone-read edge, Help mount, console roles)', '',
    'Generated by `scripts/admin-separation/inventory-ops.mjs --recount-md` from the same inputs as the inventory JSON. Do not edit by hand; rerun the script. Evidence label MEASURED unless stated.', '',
    `Inputs: Marketplace \`${result.inputs.marketplace.head}\`; Platform \`${result.inputs.platform.head}\` (pin ${result.inputs.platform.pinMatchesCheckout ? 'matches' : 'does NOT match'} the checkout); baseline = committed inventory at \`${r.baselineRef ?? 'unavailable'}\`.`, '',
    '## 1. Zone-read edge kind (`ZoneReads.of`)', '',
    `Owner map authority: \`${z.ownerMapSource}\` (${z.ownerMapModels} models). Calls from the admin surface: **${z.calls}** over **${z.models}** models in **${z.files}** files. Calls by owning zone: ${Object.entries(z.byOwnerZone).map(([k, v]) => `${k} ${v}`).join(', ')}; models by zone: ${Object.entries(z.modelsPerZone).map(([k, v]) => `${k} ${v}`).join(', ')}.`, '',
    '| Model | Owner zone | Calls |', '|---|---|---|', ...Object.entries(z.byModel).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([m, n]) => `| \`${m}\` | ${z.ownerOf[m]} | ${n} |`), '',
    '| File | Calls | Models |', '|---|---|---|', ...z.byFile.map((f) => `| \`${f.path}\` | ${f.calls} | ${f.models.length} |`), '',
    `Marketplace side, uncounted in every total above (Marketplace files, not scanned as Admin or Platform callers): ${z.marketplaceSide.calls} calls in ${z.marketplaceSide.files.length} files: ${L(z.marketplaceSide.files.map((f) => `${f.path} (${f.calls})`))}.`, '',
    `Not counted (not Admin-owned): ${z.outsideAdminOwned.calls} calls in ${z.outsideAdminOwned.files.length} files: ${L(z.outsideAdminOwned.files.map((f) => `${f.path} (${f.class}, ${f.calls})`))}.`, '',
    '## 2. Marketplace-to-Admin in-process edges (Help mount)', '',
    `Inbound statements now **${inboundToAdmin.length}** (${Object.entries(inboundByAdminModule).map(([k, v]) => `${k} ${v}`).join(', ')}); baseline ${bl ? bl.inboundToAdmin.count : 'unavailable'}. Composition mounts at \`app.module.ts\`: ${L(inboundToAdmin.filter((i) => i.from.includes('apps/api/src/app.module.ts:')).map((i) => i.target))}.`, '',
    '## 3. Owner-graph edges by kind', '',
    '| From | To | Kind | Count | Baseline |', '|---|---|---|---|---|',
    ...ownerEdgeList.map((e) => `| ${e.from} | ${e.to} | ${e.kind} | ${e.count} | ${bl ? (bl.ownerGraph.edges.find((x) => x.from === e.from && x.to === e.to && x.kind === e.kind)?.count ?? 0) : 'n/a'} |`), '',
    `Prohibited synchronous cycles: now ${prohibitedCycles.length}, baseline ${bl ? cyc(bl.ownerGraph).length : 'n/a'}.`, '',
    '## 4. Console roles', '',
    `Platform role table ${r.counts.platformInternalRoles}; SPA \`CONSOLE_ROLES\` ${r.counts.spaConsoleRoles} (committed ${r.committedConsoleRolesInSpa ?? 'n/a'}); SPA product scope ${r.counts.spaProductScopeRoles}; literal route roles ${r.counts.routeLiteralRoles}.`, '',
    `- In the SPA, not in the Platform table: ${L(r.drift.inSpaNotInPlatform)}`, `- In the Platform table, not in the SPA: ${L(r.drift.inPlatformNotInSpa)}`,
    `- In the SPA, not in the SPA product scope: ${L(r.drift.inSpaNotInProductScope)}`, `- In the SPA product scope, not in the SPA list: ${L(r.drift.inProductScopeNotInSpa)}`,
    `- Literal route roles not in the SPA list: ${L(r.drift.routeLiteralNotInSpa)}`,
    `- Versus committed inventory: SPA roles added ${L(r.drift.vsCommittedInventory?.spaConsoleRolesAdded ?? [])}, removed ${L(r.drift.vsCommittedInventory?.spaConsoleRolesRemoved ?? [])}; literal route roles added ${L(r.drift.vsCommittedInventory?.routeLiteralRolesAdded ?? [])}, removed ${L(r.drift.vsCommittedInventory?.routeLiteralRolesRemoved ?? [])}.`, '',
  ];
  recountText = out.join('\n');
}
const jsonText = json + '\n';
if (CHECK) {
  let ok = true;
  const compare = (file, expected, what) => {
    let current = null; try { current = fs.readFileSync(file, 'utf8'); } catch { current = null; }
    if (current === null) { ok = false; console.error(`--check: ${what} missing: ${file}`); return; }
    if (current === expected) { console.error(`--check: ${what} byte-identical to a fresh deterministic regeneration: ${file}`); return; }
    ok = false; const a = current.split('\n'); const b = expected.split('\n'); let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
    console.error(`--check: ${what} differs from a fresh deterministic regeneration at line ${i + 1}: ${file}`);
    console.error(`  committed: ${(a[i] ?? '<eof>').slice(0, 200)}`); console.error(`  generated: ${(b[i] ?? '<eof>').slice(0, 200)}`);
  };
  compare(OUT, jsonText, 'inventory JSON');
  if (RECOUNT_MD) compare(RECOUNT_MD, recountText, 'A0 recount markdown');
  if (unclassified.length) { ok = false; console.error(`--check: ${unclassified.length} unclassified component(s): ${unclassified.slice(0, 5).join(', ')}`); }
  if (!ok) process.exit(1);
  console.error(`--check OK: ${allComps.length} components, 0 unclassified, no drift`);
  process.exit(0);
}
if (OUT) { fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true }); fs.writeFileSync(OUT, jsonText); } else process.stdout.write(jsonText);
if (RECOUNT_MD) fs.writeFileSync(RECOUNT_MD, recountText);
if (argv.includes('--summary')) {
  console.error(`components ${allComps.length}; ops ${routeComps.length}; unclassified ${unclassified.length}`);
  console.error(JSON.stringify(result.counts.byClass));
}
if (unclassified.length && argv.includes('--strict')) process.exit(1);
