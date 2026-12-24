import { chromium, firefox } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const url = (who, p) => `http://${who}.localhost:47312${p}`;
const out = { axe: [], reflow: [], keyboard: {}, landmarks: {}, console: [] };
const b = await chromium.launch();
async function newPage(o = {}) { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, bypassCSP: false, ...o }); const p = await ctx.newPage(); p.on("console", (m) => { if (m.type() === "error") out.console.push(m.text().slice(0, 160)); }); p.on("pageerror", (e) => out.console.push(String(e).slice(0, 160))); return p; }
async function runAxe(p, label) {
  await p.evaluate(axe); // evaluated through the debugger, not subject to the page CSP
  const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] })).violations.map((v) => `${v.id}(${v.impact}) x${v.nodes.length}: ${v.nodes[0].target.join(" ")}`));
  out.axe.push({ label, violations: r });
}
async function toStep(p, to) {
  await p.waitForSelector("#ps-journey:not([hidden]) .ps-menu button");
  if (to === "menu") return;
  await p.click(".ps-menu button");
  await p.waitForSelector(".ps-choices button"); if (to === "catalog") return;
  await p.click(".ps-choices button");
  if (await p.locator("#ps-area").count() || await p.locator("#ps-qty").count()) await p.click(".ps-panel button.ps-btn");
  if (to === "form") { await p.waitForSelector("#ps-name, .ps-times button"); if (await p.locator(".ps-times button").count()) await p.click(".ps-times button"); await p.waitForSelector("#ps-name"); }
}
// 1. axe: 4 locales x pages, palettes, every journey step for every product
const p = await newPage();
for (const l of ["ar", "en", "fr", "es"]) for (const s of ["", "/about"]) { await p.goto(url("ocean", `/${l}${s}`)); await runAxe(p, `page ${l}${s}`);
  out.landmarks[`${l}${s}`] = await p.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, header: document.querySelectorAll("body>header").length, main: document.querySelectorAll("main").length, footer: document.querySelectorAll("body>footer").length, navs: [...document.querySelectorAll("nav")].map((n) => n.getAttribute("aria-label")), headings: [...document.querySelectorAll("h1,h2,h3")].filter((h) => h.offsetParent).map((h) => `${h.tagName}:${h.textContent.slice(0, 30)}`) })); }
for (const who of ["forest", "plum", "slate", "sand", "night", "long"]) { await p.goto(url(who, "/en")); await runAxe(p, `palette ${who}`); }
for (const who of ["ocean", "pharmacy", "lab", "dental", "radiology", "nursing", "night"]) for (const l of who === "ocean" || who === "night" ? ["ar", "en", "fr", "es"] : ["en"]) for (const step of ["menu", "catalog", "form"]) {
  const q = await newPage(); try { await q.goto(url(who, `/${l}`)); await toStep(q, step); await runAxe(q, `journey ${who} ${l} ${step}`); } catch (e) { out.axe.push({ label: `journey ${who} ${l} ${step}`, violations: ["STEP FAILED " + String(e).slice(0, 120)] }); } await q.context().close(); }
// 2. reflow. 1280px at 200% = 640 CSS px; at 400% = 320 CSS px (WCAG 1.4.10).
const overflow = () => ({ sw: document.documentElement.scrollWidth, iw: document.documentElement.clientWidth, wide: [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > document.documentElement.clientWidth + 1 || r.left < -1) && !e.classList.contains("ps-skip"); }).slice(0, 5).map((e) => `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().width)}`) });
for (const [zoom, w, h] of [["200%", 640, 400], ["400%/320px", 320, 256]]) for (const who of ["ocean", "long"]) for (const l of ["ar", "en", "fr", "es"]) for (const step of ["menu", "form"]) {
  const q = await newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1280 / w }); await q.goto(url(who, `/${l}`)); await toStep(q, step);
  out.reflow.push({ zoom, who, l, step, ...(await q.evaluate(overflow)) }); await q.context().close(); }
// text-only 200%: root font size doubled
for (const l of ["ar", "fr"]) { const q = await newPage({ viewport: { width: 1280, height: 800 } }); const cdp = await q.context().newCDPSession(q); await cdp.send("Page.enable"); await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } }); await q.goto(url("ocean", `/${l}`)); await toStep(q, "form"); out.reflow.push({ zoom: "text200", who: "ocean", l, step: "form", ...(await q.evaluate(overflow)), bodyFont: await q.evaluate(() => getComputedStyle(document.body).fontSize) }); await q.context().close(); }
// 3. keyboard only: full booking with Tab / Enter / Space, recording focus visibility
for (const l of ["en", "ar"]) {
  const q = await newPage(); await q.goto(url("ocean", `/${l}`)); await q.waitForSelector(".ps-menu button");
  const seen = []; const cur = () => q.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return { d: `${a.tagName}.${a.className}#${a.id}:${(a.textContent || "").trim().slice(0, 24)}`, ring: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0, top: Math.round(a.getBoundingClientRect().top), sel: a.matches(".ps-menu button, .ps-choice, #ps-name, #ps-phone, #ps-consent, button[type=submit]") }; });
  const tabTo = async (css) => { for (let i = 0; i < 40; i++) { await q.keyboard.press("Tab"); const c = await cur(); seen.push(c); if (await q.evaluate((c) => document.activeElement.matches(c), css)) return true; } return false; };
  const log = [];
  await q.keyboard.press("Tab"); const first = await cur(); seen.push(first); log.push(["first stop", first.d, "onscreen", first.top >= 0]);
  log.push(["reach product", await tabTo(".ps-menu button")]); await q.keyboard.press("Enter"); await q.waitForSelector(".ps-choices button"); log.push(["focus after menu", (await cur()).d]);
  log.push(["reach service", await tabTo(".ps-choices button")]); await q.keyboard.press("Enter"); await q.waitForSelector(".ps-times button, #ps-name"); log.push(["focus after service", (await cur()).d]);
  log.push(["reach time", await tabTo(".ps-times button")]); await q.keyboard.press("Enter"); await q.waitForSelector("#ps-name"); log.push(["focus after time", (await cur()).d]);
  log.push(["reach submit", await tabTo("button[type=submit]")]); await q.keyboard.press("Enter"); log.push(["focus on empty submit", (await cur()).d]);
  await q.keyboard.type("Demo Person"); await q.keyboard.press("Tab"); await q.keyboard.type("+201000000009"); await q.keyboard.press("Tab"); await q.keyboard.press("Space"); await q.keyboard.press("Tab"); await q.keyboard.press("Enter");
  await q.waitForTimeout(500); log.push(["focus after send", (await cur()).d]); log.push(["panel", (await q.locator(".ps-panel").innerText()).slice(0, 80)]);
  out.keyboard[l] = { log, noRing: seen.filter((s) => !s.ring).map((s) => s.d), stops: seen.length };
  const q2 = await newPage(); await q2.goto(url("ocean", `/${l}`)); await q2.keyboard.press("Tab"); await q2.keyboard.press("Enter"); await q2.keyboard.press("Tab"); out.keyboard[l].afterSkip = await q2.evaluate(() => ({ inMain: !!document.activeElement.closest("main"), el: document.activeElement.textContent.slice(0, 30) }));
}
await b.close();
writeFileSync(process.argv[2] ?? "audit.json", JSON.stringify(out, null, 1));
console.log("AXE", JSON.stringify(out.axe.filter((a) => a.violations.length)).slice(0, 3000), "of", out.axe.length);
console.log("REFLOW overflow", JSON.stringify(out.reflow.filter((r) => r.sw > r.iw + 1)).slice(0, 2500), "of", out.reflow.length);
console.log("KEY", JSON.stringify(out.keyboard, null, 0).slice(0, 3000));
console.log("LAND", JSON.stringify(out.landmarks.ar), JSON.stringify(out.landmarks["fr/about"]));
console.log("CONSOLE", [...new Set(out.console)].slice(0, 5));
