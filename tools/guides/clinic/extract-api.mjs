#!/usr/bin/env node
/**
 * Static API action inventory (every HTTP handler of apps/api) with its authorization signals:
 * nav-tab view/mutate/delete assertion, role sets, feature-flag decorators, subscription-access decorators, nurse scope.
 * Output: Docs/guides/clinic/inventory/api-actions.json
 */
import ts from "typescript";
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const src = path.join(root, "apps/api/src");
const outDir = path.join(root, "Docs/guides/clinic/inventory");
mkdirSync(outDir, { recursive: true });
function walk(d, a = []) { for (const f of readdirSync(d)) { const p = path.join(d, f); if (statSync(p).isDirectory()) walk(p, a); else if (/\.controller\.ts$/.test(p)) a.push(p); } return a; }
const HTTP = new Set(["Get", "Post", "Put", "Patch", "Delete"]);
const out = [];
for (const file of walk(src)) {
  const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const rel = path.relative(src, file).split(path.sep).join("/");
  sf.forEachChild((node) => {
    if (!ts.isClassDeclaration(node)) return;
    const decos = ts.getDecorators(node) ?? [];
    const ctl = decos.find((d) => ts.isCallExpression(d.expression) && d.expression.expression.getText(sf) === "Controller");
    if (!ctl) return;
    const lit = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : n?.getText(sf));
    const call = ctl.expression;
    const base = call.arguments[0] && ts.isObjectLiteralExpression(call.arguments[0]) ? lit(call.arguments[0].properties.find((p) => p.name?.getText(sf) === "path")?.initializer) ?? "" : lit(call.arguments[0]) ?? "";
    const classDecoText = decos.map((d) => d.getText(sf)).join(" ");
    for (const m of node.members) {
      if (!ts.isMethodDeclaration(m)) continue;
      const md = ts.getDecorators(m) ?? [];
      const http = md.find((d) => ts.isCallExpression(d.expression) && HTTP.has(d.expression.expression.getText(sf)));
      if (!http) continue;
      const verb = http.expression.expression.getText(sf).toUpperCase();
      const sub = lit(http.expression.arguments[0]) ?? "";
      const op = md.find((d) => d.expression.getText(sf).startsWith("ApiOperation"));
      const summary = op ? /summary:\s*["'`]([^"'`]+)/.exec(op.getText(sf))?.[1] : undefined;
      const body = m.body?.getText(sf) ?? "";
      const signals = new Set();
      for (const mm of body.matchAll(/\.(assertViewTab|assertMutateTab|assertDeleteTab)\(\s*user,\s*"(\w+)"/g)) signals.add(`${mm[1].replace("assert", "").replace("Tab", "").toLowerCase()}:${mm[2]}`);
      for (const mm of body.matchAll(/\b(assert\w+|require\w+)\(/g)) if (!/^requireTenantId$/.test(mm[1])) signals.add(`call:${mm[1]}`);
      for (const mm of body.matchAll(/[A-Z_]+_(?:ROLES|ROLE_SET)\b/g)) signals.add(`roles:${mm[0]}`);
      const decoText = md.map((d) => d.getText(sf)).join(" ");
      const flags = [...(decoText + classDecoText).matchAll(/RequiresFeature\(\s*["']([^"']+)["']/g)].map((x) => x[1]);
      const sub2 = /RequiresSubscriptionAccess\(([^)]*)\)/.exec(decoText + " " + classDecoText)?.[1];
      const isPublic = /Public\(\)|SkipAuth|AllowAnonymous/.test(decoText + classDecoText) || !/JwtAuthGuard/.test(classDecoText + decoText);
      const p = ("/" + [base, sub].filter(Boolean).join("/")).replace(/\/+/g, "/");
      out.push({ id: `${verb} /api/v1${p}`, file: rel, controller: node.name?.text, handler: m.name.getText(sf), summary, auth: [...signals].slice(0, 8), flags: [...new Set(flags)], subscriptionAccess: sub2, public: isPublic });
    }
  });
}
writeFileSync(path.join(outDir, "api-actions.json"), JSON.stringify(out));
const top = {}; for (const o of out) { const k = o.file.split("/")[0]; top[k] = (top[k] ?? 0) + 1; }
console.log("api handlers", out.length, "modules", Object.keys(top).length, "public", out.filter((o) => o.public).length);
