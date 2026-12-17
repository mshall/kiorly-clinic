#!/usr/bin/env node
// authoring helper: node labels-of.mjs <file under apps/web/src> [locale]  -> every t("key") in the file with the shipped label
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const [file, loc = "en"] = process.argv.slice(2);
const L = JSON.parse(readFileSync(path.join(root, `Docs/guides/clinic/inventory/labels.${loc}.json`), "utf8"));
const src = readFileSync(path.join(root, "apps/web/src", file), "utf8");
const seen = new Set();
for (const m of src.matchAll(/\bt\(\s*["'`]([\w.]+)["'`](?:\s*,\s*["'`]([^"'`]*)["'`])?/g)) {
  if (seen.has(m[1])) continue; seen.add(m[1]);
  console.log(`${m[1]}  =>  ${L[m[1]] ?? "(fallback) " + (m[2] ?? "?")}`);
}
