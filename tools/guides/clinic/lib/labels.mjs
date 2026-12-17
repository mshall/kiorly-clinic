// Resolves the label a user actually SEES for a key, per locale, following the app's own fallback chain:
// fr/es -> en -> ar (held-critical T3 keys are not in the fr/es resource store, so they show English).
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const inv = path.join(root, "Docs/guides/clinic/inventory");
export const LOCALES = ["ar", "en", "fr", "es"];
const CHAIN = { ar: ["ar", "en"], en: ["en", "ar"], fr: ["fr", "en", "ar"], es: ["es", "en", "ar"] };
let cache = null;
export function catalogues() {
  if (cache) return cache;
  cache = {};
  for (const l of LOCALES) {
    const p = path.join(inv, `labels.${l}.json`);
    if (!existsSync(p)) throw new Error(`missing ${p}: run tools/guides/clinic/dump-labels.mjs against a running Vite dev server first`);
    cache[l] = JSON.parse(readFileSync(p, "utf8"));
  }
  const ov = path.join(inv, "labels.overlays.json");
  cache.overlays = existsSync(ov) ? JSON.parse(readFileSync(ov, "utf8")) : {};
  cache.held = new Set(existsSync(path.join(inv, "held-critical-keys.json")) ? JSON.parse(readFileSync(path.join(inv, "held-critical-keys.json"), "utf8")) : []);
  return cache;
}
/** edition: "clinic" | "nurse-solo" | "nurse-agency" */
export function label(key, locale, edition = "clinic") {
  const c = catalogues();
  for (const l of CHAIN[locale]) {
    const ov = edition !== "clinic" ? c.overlays[`${edition}.${l}`]?.[key] : undefined;
    if (ov) return { text: ov, from: l, held: c.held.has(key) && (locale === "fr" || locale === "es") };
    const v = c[l]?.[key];
    if (typeof v === "string") return { text: v, from: l, held: c.held.has(key) && (locale === "fr" || locale === "es") };
  }
  return null;
}
export const isHeld = (key) => catalogues().held.has(key);
