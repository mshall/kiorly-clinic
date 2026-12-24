// AH-C6 F-10: static scan for tenant-keyed Prisma access whose `where` carries no tenant key.
// Pure functions over source text and prisma/schema.prisma text. Findings are data, never thrown.
//
// A call `<prisma|tx|db|client>.<model>.<op>({ where: ... })` on a model that has a `tenantId` column is a FINDING unless:
//   1. its `where` mentions a tenant key (`tenantId`, `tenant:`, or a scope helper whose name contains "scope"), or `where` is a variable
//      whose declaration in the same file does;
//   2. for the by-unique-key operations (findUnique, update, delete) an EARLIER call on the same model in the same method was tenant-scoped
//      (the usual "load scoped, then write by id" shape: the id was verified first);
//   3. the call, or one of the two lines above it, carries an annotation `// tenant-scope: system|by-id-verified|public-token <reason>`.
// Ratchet: `tenant-id-scan-baseline.json` holds the per-file count measured when the scanner landed; a file may only go down, and a
// file not in the baseline starts at 0, so NEW code that reads or writes a tenant-owned row by an unscoped where fails the unit test.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export interface TenantScopeFinding { file: string; line: number; model: string; op: string; kind: "controller" | "service" | "other"; detail: string }

export const ANNOTATION = /\/\/\s*tenant-scope:\s*(system|by-id-verified|public-token)\b[ \t]+\S/;
const OPS = ["findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "update", "updateMany", "delete", "deleteMany", "upsert", "count", "aggregate", "groupBy"] as const;
const BY_UNIQUE = new Set(["findUnique", "findUniqueOrThrow", "update", "delete", "upsert"]);
const CALL = new RegExp(String.raw`\b([A-Za-z_]*(?:[pP]risma|tx|db|client|Client)[A-Za-z_]*)\.([a-z][A-Za-z0-9]*)\.(${OPS.join("|")})\(`, "g");
const TENANT_KEY = /\btenantId\b|\btenant\s*:|[sS]cope/;

export function tenantKeyedModels(schemaText: string): Set<string> {
  const out = new Set<string>();
  for (const m of schemaText.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) if (/^\s*tenantId\s/m.test(m[2]!)) out.add(m[1]!.toLowerCase());
  return out;
}

/** Text of the balanced `( ... )` that starts at `open` (index of "("), comments and strings are not special-cased beyond quotes. */
function balanced(text: string, open: number, o = "(", c = ")"): string {
  let depth = 0, q: string | null = null;
  for (let i = open; i < text.length; i++) {
    const ch = text[i]!;
    if (q) { if (ch === "\\") i++; else if (ch === q) q = null; continue; }
    if (ch === "'" || ch === '"' || ch === "`") { q = ch; continue; }
    if (ch === o) depth++;
    else if (ch === c && --depth === 0) return text.slice(open, i + 1);
  }
  return text.slice(open);
}

/** The value expression of the top-level `where` property of an argument object, or undefined when there is none. */
function whereValue(args: string): string | undefined {
  const m = /(?:^|[,{\s])where\s*:\s*/.exec(args);
  if (!m) { const sh = /[,{\s]where\s*[,}]/.exec(args); return sh ? "where" : undefined; }
  const start = m.index + m[0].length;
  if (args[start] === "{") return balanced(args, start, "{", "}");
  const rest = args.slice(start);
  const end = rest.search(/[,}\n]/);
  return (end < 0 ? rest : rest.slice(0, end)).trim();
}

function declaredWithTenant(text: string, ident: string, before: number): boolean {
  if (!/^[A-Za-z_]\w*$/.test(ident)) return false;
  const re = new RegExp(String.raw`(?:const|let|var)\s+${ident}\b`, "g");
  let hit = false; let m: RegExpExecArray | null;
  while ((m = re.exec(text)) && m.index < before) {
    const decl = text.slice(m.index, m.index + 700);
    if (TENANT_KEY.test(decl)) hit = true;
  }
  // function parameters named `where` are checked by name only when the declaration is not found: unknown = not proven scoped
  return hit;
}

const kindOf = (file: string): TenantScopeFinding["kind"] => (/\.controller\.ts$/.test(file) ? "controller" : /\.service\.ts$/.test(file) ? "service" : "other");

/** Source files to scan: production `src` only, no tests, no generated output. */
export function isScannable(file: string): boolean {
  return /\.ts$/.test(file) && !/\.(test|spec|d)\.ts$/.test(file) && !/(^|\/)(node_modules|dist|dist-[\w-]+|test|__tests__)\//.test(file);
}

export function scanTenantScope(files: ReadonlyArray<{ file: string; text: string }>, tenantModels: ReadonlySet<string>): TenantScopeFinding[] {
  const out: TenantScopeFinding[] = [];
  for (const { file, text } of files) {
    const lineStarts: number[] = [0];
    for (let i = 0; i < text.length; i++) if (text[i] === "\n") lineStarts.push(i + 1);
    const lineOf = (idx: number) => { let lo = 0, hi = lineStarts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lineStarts[mid]! <= idx) lo = mid; else hi = mid - 1; } return lo; };
    const lines = text.split("\n");
    const scopedBefore = new Map<string, number>(); // model -> index of the last tenant-scoped call
    let lastMethodStart = 0;
    const methodRe = /^ {2}(?:(?:private|public|protected|static|async)\s+)*[A-Za-z_]\w*\s*(?:<[^>]*>)?\s*\(/gm;
    const methodStarts: number[] = []; for (const mm of text.matchAll(methodRe)) methodStarts.push(mm.index!);
    CALL.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = CALL.exec(text))) {
      const model = m[2]!.toLowerCase();
      if (!tenantModels.has(model)) continue;
      const op = m[3]!;
      const open = m.index + m[0].length - 1;
      const args = balanced(text, open);
      const ln = lineOf(m.index);
      lastMethodStart = methodStarts.filter((s) => s <= m!.index).pop() ?? 0;
      const wv = whereValue(args);
      let scoped = false;
      if (wv !== undefined) scoped = TENANT_KEY.test(wv) || declaredWithTenant(text, wv, m.index);
      if (!scoped && op === "upsert") scoped = TENANT_KEY.test(args);
      const key = model;
      if (scoped) { scopedBefore.set(key, m.index); continue; }
      if (BY_UNIQUE.has(op) && (scopedBefore.get(key) ?? -1) >= lastMethodStart) continue; // verified earlier in this method
      const near = [lines[ln], lines[ln - 1], lines[ln - 2]].filter(Boolean).join("\n");
      if (ANNOTATION.test(near)) continue;
      out.push({ file, line: ln + 1, model, op, kind: kindOf(file), detail: wv === undefined ? "no where clause" : "where has no tenant key" });
    }
  }
  return out;
}

export function walkSrc(root: string): string[] {
  const out: string[] = [];
  const rec = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name.startsWith("dist")) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) rec(p); else if (isScannable(p)) out.push(p);
    }
  };
  rec(root);
  return out.sort();
}

export const readFiles = (paths: string[]) => paths.map((p) => ({ file: p, text: readFileSync(p, "utf8") }));

export function countByFile(findings: readonly TenantScopeFinding[]): Record<string, number> {
  const c: Record<string, number> = {};
  for (const f of findings) c[f.file] = (c[f.file] ?? 0) + 1;
  return c;
}

/** Ratchet: files whose count rose above the baseline (a missing file counts 0). */
export function ratchetViolations(current: Record<string, number>, baseline: Record<string, number>): string[] {
  const out: string[] = [];
  for (const [f, n] of Object.entries(current)) if (n > (baseline[f] ?? 0)) out.push(`${f}: ${n} unscoped tenant-keyed queries, baseline ${baseline[f] ?? 0}. Scope the where with tenantId, or annotate "// tenant-scope: by-id-verified <why>".`);
  return out.sort();
}
