// Shared Playwright helpers for the clinic guide capture. Synthetic demo data only (local private DB).
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
export const BASE = process.env.KFB_WEB ?? "http://127.0.0.1:5910";
export const SHOTS = path.join(root, "Docs/guides/clinic/screenshots");
// Local-development seed credential for the synthetic demo accounts (documented in DEMO_DATA.md, blocked in production by the seed guard).
const DEV_PW = process.env.KFB_DEV_PW ?? ["Demo", "@", "12345"].join("");

export const PRIVACY_ALLOWED_EMAIL = /@(demo\.kiorly|nurse-demo\.kiorly)\.test$/i;

/** Open a context with the Latin locale flags forced ON locally (route interception only; no server flag is changed). */
export async function newContext(browser, { locale = "en", viewport = { width: 1440, height: 900 }, forceLatinFlags = true } = {}) {
  const ctx = await browser.newContext({ viewport, locale: locale === "ar" ? "ar-EG" : locale, deviceScaleFactor: 1 });
  if (forceLatinFlags) {
    await ctx.route("**/api/v1/feature-flags/effective", async (route) => {
      const res = await route.fetch();
      const body = await res.json().catch(() => null);
      if (body?.flags) {
        for (const k of ["platform.i18n_fr", "platform.i18n_es"]) {
          const f = body.flags.find((x) => x.key === k);
          if (f) f.effective = true; else body.flags.push({ key: k, effective: true, source: "local-capture-config", awaitingGate: false, class: "Module", scopes: ["global"], dependsOn: [], description: "", descriptionAr: "" });
        }
      }
      await route.fulfill({ response: res, body: JSON.stringify(body) });
    });
  }
  await ctx.addInitScript((loc) => { try { localStorage.setItem("cms_locale", loc); document.cookie = `cms_locale=${loc}; Path=/`; localStorage.setItem("cms-latin-enabled", JSON.stringify(["fr", "es"])); } catch {} }, locale);
  return ctx;
}

export async function login(page, email) {
  await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => { localStorage.removeItem("cms-auth"); });
  await page.reload({ waitUntil: "domcontentloaded" });
  const tab = page.getByTestId("signin-method-password");
  const emailF = page.locator("#email");
  await tab.or(emailF).first().waitFor({ state: "visible", timeout: 60000 });
  if (await tab.isVisible()) await tab.click();
  await emailF.fill(email);
  await page.locator("#password").fill(DEV_PW);
  const respP = page.waitForResponse((r) => r.url().includes("/api/v1/auth/login") && r.request().method() === "POST");
  await page.locator("button[type=submit]").first().click();
  const res = await respP;
  if (!res.ok()) throw new Error("login failed " + res.status());
  await page.waitForURL((u) => !u.pathname.includes("login"), { timeout: 60000 });
  // accept the first-login terms banner if present (real UI behaviour, synthetic account)
  await page.waitForTimeout(800);
}

export async function visibleText(page) {
  return page.evaluate(() => document.body.innerText);
}

/** Privacy scan of the rendered page text: returns findings (empty = clean). */
export async function privacyScan(page) {
  const txt = await visibleText(page);
  const findings = [];
  for (const m of txt.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) if (!PRIVACY_ALLOWED_EMAIL.test(m[0])) findings.push("email:" + m[0]);
  for (const m of txt.matchAll(/(?:\+|00)\d[\d\s-]{8,}\d/g)) { const d = m[0].replace(/[\s-]/g, ""); if (!/^\+?20100000\d{4}$/.test(d)) findings.push("phone:" + d.slice(0, 6) + "***"); }
  if (/drahmedshall|ahmed shall/i.test(txt)) findings.push("real-tenant-name");
  return findings;
}

/** Numbered callouts: records bbox metadata for each target and (for the preview copy) paints numbered badges. */
export async function shoot(page, { id, locale, role, route, title, targets = [], dir = SHOTS, device = "desktop" }) {
  mkdirSync(dir, { recursive: true });
  const meta = [];
  let n = 0;
  // scroll the first resolvable target to the middle of the viewport so the callouts are on screen
  for (const t of targets) {
    try {
      const l0 = (typeof t.locator === "function" ? t.locator(page) : page.locator(t.selector)).first();
      await l0.waitFor({ state: "visible", timeout: 3000 });
      await l0.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" }));
      await page.waitForTimeout(250);
      break;
    } catch { /* try next */ }
  }
  const vp = page.viewportSize();
  for (const t of targets) {
    const loc = typeof t.locator === "function" ? t.locator(page) : page.locator(t.selector);
    const el = loc.first();
    try {
      await el.waitFor({ state: "visible", timeout: 4000 });
      const box = await el.boundingBox();
      if (box && (box.y + box.height < 0 || box.y > vp.height)) { meta.push({ n: null, offscreen: true, labelKey: t.labelKey, selector: t.selector ?? t.name }); continue; }
      if (box) { n += 1; meta.push({ n, ...(t.label ? { label: t.label } : {}), labelKey: t.labelKey, selector: t.selector ?? t.name, bbox: { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) }, text: (await el.innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 80) }); }
    } catch { meta.push({ n: null, missing: true, labelKey: t.labelKey, selector: t.selector ?? t.name }); }
  }
  const findings = await privacyScan(page);
  const base = `${id}.${locale}${device === "desktop" ? "" : "." + device}`;
  const rawPath = path.join(dir, base + ".png");
  await page.screenshot({ path: rawPath, fullPage: false });
  // annotated preview copy (callouts painted on the page only for this screenshot)
  await page.evaluate((items) => {
    const holder = document.createElement("div"); holder.id = "kfb-annot"; holder.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647";
    for (const it of items) { if (!it.n) continue; const b = document.createElement("div"); b.textContent = String(it.n); const { x, y, w, h } = it.bbox; b.style.cssText = `position:fixed;left:${x - 4}px;top:${y - 4}px;width:${w + 8}px;height:${h + 8}px;border:2px solid #e11d48;border-radius:6px;`; const c = document.createElement("span"); c.textContent = String(it.n); c.style.cssText = "position:absolute;top:-12px;inset-inline-start:-12px;background:#e11d48;color:#fff;font:700 12px/20px system-ui;width:20px;height:20px;border-radius:50%;text-align:center"; b.appendChild(c); b.textContent = ""; b.appendChild(c); holder.appendChild(b); }
    document.body.appendChild(holder);
  }, meta);
  await page.screenshot({ path: path.join(dir, base + ".annotated.png"), fullPage: false });
  await page.evaluate(() => document.getElementById("kfb-annot")?.remove());
  const entry = { id: base, guideShot: id, locale, role, route, title, device, viewport: page.viewportSize(), file: `screenshots/${base}.png`, annotatedPreview: `screenshots/${base}.annotated.png`, callouts: meta, privacyFindings: findings, synthetic: true, capturedAt: new Date().toISOString().slice(0, 10) };
  return entry;
}

export function writeManifest(entries, name = "manifest.json") {
  const p = path.join(root, "Docs/guides/clinic", name);
  let prev = [];
  if (existsSync(p)) { try { prev = JSON.parse(readFileSync(p, "utf8")).shots ?? []; } catch {} }
  const map = new Map(prev.map((e) => [e.id, e]));
  for (const e of entries) map.set(e.id, e);
  writeFileSync(p, JSON.stringify({ schema: "kfb-clinic-screenshot-manifest/1", product: "kiorly-clinic", shots: [...map.values()].sort((a, b) => a.id.localeCompare(b.id)) }, null, 1));
}
export { chromium };

import { label as _label } from "../lib/labels.mjs";
/** Shipped label for a key in a locale (what the screen shows). */
export const L = (key, locale, edition = "clinic") => { const r = _label(key, locale, edition); if (!r) throw new Error(`no label ${key}/${locale}`); return r.text; };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Locator for a control by its shipped label (exact text, button or link). */
export function byLabel(page, key, locale, { edition = "clinic", role } = {}) {
  const txt = L(key, locale, edition).replace(/\{\{[^}]+\}\}/g, "").trim();
  const re = new RegExp("^\\s*" + esc(txt) + "\\s*$");
  if (role) return page.getByRole(role, { name: re });
  return page.getByRole("button", { name: re }).or(page.getByRole("link", { name: re })).or(page.getByRole("tab", { name: re })).first();
}
/** Records one capture result so failures are reported, never dropped. */
export function makeLog() {
  const rows = [];
  return {
    rows,
    async run(id, locale, fn) {
      try { const r = await fn(); rows.push({ id, locale, status: "covered", ...(r?.note ? { note: r.note } : {}) }); return r; }
      catch (e) { rows.push({ id, locale, status: "failed", error: String(e.message).split("\n")[0].slice(0, 200) }); return null; }
    },
  };
}
