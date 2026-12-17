#!/usr/bin/env node
/**
 * Dumps the SHIPPED label catalogues (what the browser's i18next actually serves) for ar/en/fr/es,
 * by loading the real app modules in a headless browser against a running Vite dev server.
 * No API is needed. Output: Docs/guides/clinic/inventory/labels.<locale>.json (flat dotted keys)
 * plus labels.nurse.<locale>.json (Nurse edition overrides) and held-critical key list.
 *
 * usage: node tools/guides/clinic/dump-labels.mjs --base http://127.0.0.1:5910
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const args = process.argv.slice(2);
const base = args[args.indexOf("--base") + 1] || "http://127.0.0.1:5910";
const out = path.join(root, "Docs/guides/clinic/inventory");
mkdirSync(out, { recursive: true });

function walk(dir, acc = []) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (/-i18n\.ts$/.test(f)) acc.push(p);
  }
  return acc;
}
const modules = walk(path.join(root, "apps/web/src/features")).map((p) => "/" + path.relative(path.join(root, "apps/web"), p).split(path.sep).join("/"));
modules.push("/src/features/nurse/nurse-setup-card.tsx", "/src/features/kiorly/kx-enrolment-code.tsx");

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(base + "/login", { waitUntil: "domcontentloaded" });
const result = await page.evaluate(async ({ modules }) => {
  const i18nMod = await import("/src/lib/i18n.ts");
  const i18n = i18nMod.default;
  const failed = [];
  for (const m of modules) { try { await import(/* @vite-ignore */ m); } catch (e) { failed.push(m + ": " + String(e).slice(0, 120)); } }
  const crit = await import("/src/lib/i18n-critical.ts");
  const edition = await import("/src/lib/edition.ts");
  const res = {};
  for (const lng of ["en", "ar", "fr", "es"]) {
    await i18n.changeLanguage(lng);
    await new Promise((r) => setTimeout(r, 300));
    res[lng] = i18n.getResourceBundle(lng, "translation");
  }
  const flat = (o, p = "", a = {}) => { for (const [k, v] of Object.entries(o || {})) { const q = p ? p + "." + k : k; if (v && typeof v === "object") flat(v, q, a); else a[q] = v; } return a; };
  const out = {};
  for (const l of Object.keys(res)) out[l] = flat(res[l]);
  const overlays = {};
  for (const l of ["en", "ar", "fr", "es"]) { overlays["nurse-solo." + l] = edition.editionOverrides("NURSE", "SOLO", l); overlays["nurse-agency." + l] = edition.editionOverrides("NURSE", "AGENCY", l); }
  const heldKeys = {};
  for (const l of ["fr", "es"]) heldKeys[l] = Object.keys(out.en).filter((k) => crit.isCriticalKey(k));
  return { labels: out, failed, overlays, heldKeys };
}, { modules });
for (const l of ["en", "ar", "fr", "es"]) writeFileSync(path.join(out, `labels.${l}.json`), JSON.stringify(result.labels[l], null, 1));
writeFileSync(path.join(out, "labels.overlays.json"), JSON.stringify(result.overlays, null, 1));
writeFileSync(path.join(out, "held-critical-keys.json"), JSON.stringify(result.heldKeys.fr, null, 0));
console.log("keys", Object.fromEntries(Object.entries(result.labels).map(([k, v]) => [k, Object.keys(v).length])), "failed modules:", result.failed);
await browser.close();
