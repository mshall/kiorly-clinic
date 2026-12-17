#!/usr/bin/env node
/**
 * Static UI action inventory for Kiorly Clinic web (Clinic + Nurse editions).
 * Parses every .tsx under apps/web/src with the TypeScript compiler and records each interactive control
 * (Button, button, Link, NavLink, a[href], DropdownMenuItem, TabsTrigger, SelectItem-free) plus dialog titles,
 * with the i18n keys of its visible label. Denominators are computed from code, not from the guides.
 * Output: Docs/guides/clinic/inventory/ui-actions.json, routes.json
 */
import ts from "typescript";
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const web = path.join(root, "apps/web/src");
const outDir = path.join(root, "Docs/guides/clinic/inventory");
mkdirSync(outDir, { recursive: true });

const ACTION_TAGS = new Set(["Button", "button", "Link", "NavLink", "a", "DropdownMenuItem", "TabsTrigger", "MenuItem", "CreateActionButton", "DropdownMenuCheckboxItem"]);
const DIALOG_TAGS = new Set(["DialogTitle", "AlertDialogTitle", "SheetTitle"]);

function walk(dir, acc = []) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (p.endsWith(".tsx") && !/\.(node\.)?test\.tsx$/.test(p)) acc.push(p);
  }
  return acc;
}

function strLit(n) {
  if (!n) return null;
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  if (ts.isJsxExpression(n) && n.expression) return strLit(n.expression);
  return null;
}
function collectKeys(node, sf, acc = { keys: [], fallbacks: [], literals: [] }) {
  const visit = (n) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "t" && n.arguments.length) {
      const k = strLit(n.arguments[0]);
      if (k) { acc.keys.push(k); const fb = strLit(n.arguments[1]); if (fb) acc.fallbacks.push(fb); }
    }
    if (ts.isJsxText(n)) { const tx = n.text.replace(/\s+/g, " ").trim(); if (tx && /[A-Za-z؀-ۿ]/.test(tx)) acc.literals.push(tx); }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return acc;
}
function attrs(opening, sf) {
  const o = {};
  for (const a of opening.attributes.properties) {
    if (!ts.isJsxAttribute(a)) continue;
    const name = a.name.getText(sf);
    if (["data-testid", "to", "href", "type", "variant", "disabled", "onClick", "onSelect", "aria-label", "title", "value"].includes(name)) {
      if (!a.initializer) o[name] = true;
      else if (ts.isStringLiteral(a.initializer)) o[name] = a.initializer.text;
      else {
        const k = collectKeys(a.initializer, sf);
        o[name] = k.keys.length ? { keys: k.keys } : a.initializer.getText(sf).slice(0, 120);
      }
    }
  }
  return o;
}

const actions = [];
for (const file of walk(web)) {
  const rel = path.relative(web, file).split(path.sep).join("/");
  const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const feature = rel.startsWith("features/") ? rel.split("/")[1] : rel.startsWith("components/") ? "components" : rel.split("/")[0];
  let n = 0;
  const visit = (node) => {
    let opening = null; let elem = null;
    if (ts.isJsxElement(node)) { opening = node.openingElement; elem = node; }
    else if (ts.isJsxSelfClosingElement(node)) { opening = node; elem = node; }
    if (opening) {
      const tag = opening.tagName.getText(sf);
      const isAction = ACTION_TAGS.has(tag) && !(tag === "a" && !opening.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText(sf) === "href"));
      const isDialog = DIALOG_TAGS.has(tag);
      if (isAction || isDialog) {
        const at = attrs(opening, sf);
        const lab = ts.isJsxElement(elem) ? collectKeys(elem, sf) : { keys: [], fallbacks: [], literals: [] };
        for (const k of ["aria-label", "title"]) if (at[k]?.keys) lab.keys.push(...at[k].keys);
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        actions.push({ id: `${rel}:${line}`, file: rel, line, feature, tag, kind: isDialog ? "dialog" : "control", testid: typeof at["data-testid"] === "string" ? at["data-testid"] : (at["data-testid"]?.keys ? "dyn" : undefined), to: typeof at.to === "string" ? at.to : typeof at.href === "string" ? at.href : undefined, hasHandler: Boolean(at.onClick || at.onSelect) || at.type === "submit", labelKeys: [...new Set(lab.keys)], fallbackText: lab.fallbacks[0] ?? lab.literals[0] });
        n++;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}
writeFileSync(path.join(outDir, "ui-actions.json"), JSON.stringify(actions));

// routes
const rsrc = readFileSync(path.join(web, "app/router.tsx"), "utf8");
const routes = [];
for (const m of rsrc.matchAll(/path:\s*"([^"]+)"[^\n]*?(?:element:\s*(.*))?$/gm)) {
  const line = m[0];
  const tab = /NavGate tab="(\w+)"(?: orTab="(\w+)")?/.exec(line);
  const page = /defer\((\w+)\)|<(\w+Page)\s*\/>|<(\w+Gate)/.exec(line);
  routes.push({ path: m[1], navTab: tab?.[1] ?? null, orTab: tab?.[2] ?? null, component: page ? (page[1] || page[2] || page[3]) : null, protected: !/^\/(login|signup|marketing|pricing|switch|migration|legal|r\/|v\/|pay|b\/|register|kiosk|q\/|rx|lab-order|f\/|outcome|hep|form|check-in|dev|invite|forgot|reset|auth)/.test("/" + m[1]) });
}
writeFileSync(path.join(outDir, "routes.json"), JSON.stringify(routes, null, 1));
console.log("ui actions", actions.length, "routes", routes.length);
const byF = {}; for (const a of actions) byF[a.feature] = (byF[a.feature] ?? 0) + 1;
console.log(JSON.stringify(Object.entries(byF).sort((a, b) => b[1] - a[1])));
