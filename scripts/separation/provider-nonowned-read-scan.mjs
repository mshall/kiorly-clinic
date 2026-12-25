#!/usr/bin/env node
// W538 AH-C2 rehearsal: static scan of the Provider service code for every Prisma model/table it touches that the Provider does not own.
// Read-only. Usage: node provider-nonowned-read-scan.mjs --provider <provider-services checkout> [--include-platform-lib] [--json out.json]
// Sources: <provider>/apps/api/prisma/schema.prisma (models, tables, relations), <provider>/vendor/kiorly-platform/dist/model-databases.json (owner per model).
// Method (CODE-READ, heuristic where stated): (1) delegate calls `<x>.<model>.<op>(`; (2) relation names inside the call arguments (include/select) resolved to their target model
// (heuristic: a relation key in the argument text); (3) raw SQL strings: quoted identifiers that equal a table name. Specs and test fixtures are scanned separately (class "test").
import fs from 'node:fs';
import path from 'node:path';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const root = path.resolve(arg('--provider') ?? '.');
const outJson = arg('--json');
const withLib = process.argv.includes('--include-platform-lib');
const owners = JSON.parse(fs.readFileSync(path.join(root, 'vendor/kiorly-platform/dist/model-databases.json'), 'utf8'));
const schema = fs.readFileSync(path.join(root, 'apps/api/prisma/schema.prisma'), 'utf8');

const models = new Map(); // model -> { table, fields: Map(name -> targetModel|null) }
const modelNames = new Set([...schema.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1]));
for (const m of schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
  const fields = new Map();
  for (const l of m[2].split('\n')) {
    const f = l.trim().match(/^(\w+)\s+(\w+)(\[\])?(\?)?(\s|$)/);
    if (f && modelNames.has(f[2])) fields.set(f[1], f[2]);
  }
  models.set(m[1], { table: m[2].match(/@@map\("([^"]+)"\)/)?.[1] ?? m[1], fields });
}
const ownerOf = (model) => owners[model] ?? 'UNKNOWN';
const isOwned = (model) => ['PROVIDER', 'ALL'].includes(ownerOf(model));
const lower = new Map([...models.keys()].map((k) => [k[0].toLowerCase() + k.slice(1), k]));
const tableToModel = new Map([...models].map(([k, v]) => [v.table, k]));
const READ = new Set(['findMany', 'findFirst', 'findUnique', 'findUniqueOrThrow', 'findFirstOrThrow', 'count', 'aggregate', 'groupBy']);
const WRITE = new Set(['create', 'createMany', 'createManyAndReturn', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany']);
const OPS = [...READ, ...WRITE].join('|');
const CALL = new RegExp(`\\.(\\w+)\\.(${OPS})\\s*(?:<[^>(]*>)?\\(`, 'g'); // any receiver, including `(x as any)`

const found = new Map(); // model -> { read:Set(file:op), write:Set, rel:Set, raw:Set }
const slot = (m) => { if (!found.has(m)) found.set(m, { read: new Set(), write: new Set(), rel: new Set(), raw: new Set() }); return found.get(m); };

const balanced = (t, i) => { let d = 0; for (let j = i; j < t.length && j < i + 6000; j++) { const c = t[j]; if (c === '(') d++; else if (c === ')') { d--; if (d === 0) return t.slice(i, j + 1); } } return t.slice(i, i + 6000); };

function scanText(text, file, cls) {
  for (const m of text.matchAll(CALL)) {
    const model = lower.get(m[1]);
    if (!model) continue;
    const op = m[2];
    slot(model)[READ.has(op) ? 'read' : 'write'].add(`${cls}:${file}:${op}`);
    // relation targets inside the arguments (include/select)
    const args = balanced(text, m.index + m[0].length - 1);
    const seen = new Set([model]);
    let frontier = [model];
    for (let depth = 0; depth < 4 && frontier.length; depth++) {
      const next = [];
      for (const cur of frontier) {
        for (const [rel, target] of models.get(cur).fields) {
          if (!new RegExp(`\\b${rel}\\s*:`).test(args)) continue;
          if (!seen.has(target)) { seen.add(target); next.push(target); }
          slot(target).rel.add(`${cls}:${file}:via ${cur}.${rel}`);
        }
      }
      frontier = next;
    }
  }
  // raw SQL: quoted identifiers equal to a table name inside a raw call or a pg client query
  for (const m of text.matchAll(/(\$queryRaw|\$executeRaw|queryRawUnsafe|executeRawUnsafe|\$queryRawUnsafe|\$executeRawUnsafe|\.query)\s*(?:<[^>(]*>)?\s*[`(]/g)) {
    const chunk = text.slice(m.index, m.index + 3000);
    for (const q of chunk.matchAll(/(?:"public"\.)?"(\w+)"/g)) { const model = tableToModel.get(q[1]); if (model) slot(model).raw.add(`${cls}:${file}:${m[1]}`); }
    for (const q of chunk.matchAll(/\b(?:from|join|into|update)\s+(?:public\.)?"?(\w+)"?/gi)) { const model = tableToModel.get(q[1]); if (model) slot(model).raw.add(`${cls}:${file}:${m[1]}`); }
  }
}

function walk(dir, cb) {
  for (const n of fs.readdirSync(dir)) {
    if (['node_modules', 'dist', 'gen', '.git'].includes(n)) continue;
    const p = path.join(dir, n); const s = fs.statSync(p);
    if (s.isDirectory()) walk(p, cb); else if (p.endsWith('.ts') || p.endsWith('.mjs')) cb(p);
  }
}
const rel = (p) => path.relative(root, p);
walk(path.join(root, 'apps/api/src'), (p) => {
  if (p.includes('/src/prisma/')) return;
  scanText(fs.readFileSync(p, 'utf8'), rel(p), /\.(spec|test)\.ts$/.test(p) ? 'test' : 'src');
});
if (fs.existsSync(path.join(root, 'apps/api/test'))) walk(path.join(root, 'apps/api/test'), (p) => scanText(fs.readFileSync(p, 'utf8'), rel(p), 'test'));
if (withLib) {
  // platform library modules that the provider imports (by @kiorly/platform/<sub> specifier)
  const used = new Set();
  walk(path.join(root, 'apps/api/src'), (p) => { for (const m of fs.readFileSync(p, 'utf8').matchAll(/@kiorly\/platform\/([\w-]+)/g)) used.add(m[1]); });
  for (const sub of used) { const d = path.join(root, 'vendor/kiorly-platform/src', sub); if (fs.existsSync(d) && fs.statSync(d).isDirectory()) walk(d, (p) => { if (!/\.(spec|test)\.ts$|testkit|test-kit/.test(p)) scanText(fs.readFileSync(p, 'utf8'), 'platform-lib/' + path.relative(path.join(root, 'vendor/kiorly-platform/src'), p), 'lib'); }); }
}

const rows = [];
for (const [model, f] of found) {
  const cls = (set, c) => [...set].filter((x) => x.startsWith(c + ':'));
  rows.push({ model, table: models.get(model).table, owner: ownerOf(model), owned: isOwned(model),
    srcRead: cls(f.read, 'src'), srcWrite: cls(f.write, 'src'), srcRel: cls(f.rel, 'src'), srcRaw: cls(f.raw, 'src'),
    libRead: cls(f.read, 'lib'), libWrite: cls(f.write, 'lib'), libRel: cls(f.rel, 'lib'), libRaw: cls(f.raw, 'lib'),
    testAny: [...cls(f.read, 'test'), ...cls(f.write, 'test'), ...cls(f.rel, 'test'), ...cls(f.raw, 'test')] });
}
rows.sort((a, b) => a.model.localeCompare(b.model));
const non = rows.filter((r) => !r.owned);
const srcTouch = non.filter((r) => r.srcRead.length || r.srcWrite.length || r.srcRel.length || r.srcRaw.length || r.libRead.length || r.libWrite.length || r.libRel.length || r.libRaw.length);
const summary = { models: models.size, ownedModels: [...models.keys()].filter(isOwned).length, nonOwnedModels: [...models.keys()].filter((m) => !isOwned(m)).length,
  nonOwnedTouchedBySrcOrLib: srcTouch.length, nonOwnedTouchedOnlyByTests: non.filter((r) => !srcTouch.includes(r)).length };
if (outJson) fs.writeFileSync(outJson, JSON.stringify({ summary, rows }, null, 1));
console.log(JSON.stringify(summary));
for (const r of srcTouch) {
  const k = (a) => new Set(a.map((x) => x.split(':')[1])).size;
  console.log(`${r.model.padEnd(36)} ${r.owner.padEnd(11)} srcR=${k(r.srcRead)} srcW=${k(r.srcWrite)} srcRel=${k(r.srcRel)} srcRaw=${k(r.srcRaw)} libR=${k(r.libRead)} libW=${k(r.libWrite)} libRel=${k(r.libRel)} libRaw=${k(r.libRaw)} test=${k(r.testAny)}`);
}
