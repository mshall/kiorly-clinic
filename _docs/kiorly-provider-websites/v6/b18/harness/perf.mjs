import { chromium } from "playwright";
import { gzipSync, brotliCompressSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import http from "node:http";
const b = await chromium.launch(); const res = { weight: {}, load: {} };
const body = (path, host) => new Promise((ok) => http.get({ host: "127.0.0.1", port: 47312, path, headers: { host } }, (r) => { const c = []; r.on("data", (d) => c.push(d)); r.on("end", () => ok({ h: r.headers, b: Buffer.concat(c) })); }));
for (const l of ["ar", "en", "fr", "es"]) { const { h, b: buf } = await body(`/${l}`, "ocean.localhost"); const s = buf.toString();
  res.weight[l] = { bytes: buf.length, gzip: gzipSync(buf).length, brotli: brotliCompressSync(buf).length, contentEncoding: h["content-encoding"] ?? "none", css: [...s.matchAll(/<style>([\s\S]*?)<\/style>/g)].reduce((n, m) => n + Buffer.byteLength(m[1]), 0), script: Buffer.byteLength(/<script>([\s\S]*)<\/script><\/body>/.exec(s)?.[1] ?? "") }; }
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
for (const [label, net, cpu] of [["unthrottled", null, 1], ["slow4g-cpu4x (150ms, 1.6Mbps down)", { latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 }, 4], ["slow3g-cpu4x (400ms, 400kbps)", { latency: 400, downloadThroughput: 50000, uploadThroughput: 50000 }, 4]]) for (const l of ["ar", "en"]) {
  const runs = [];
  for (let i = 0; i < 5; i++) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
    if (net) { await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", { offline: false, ...net }); await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu }); }
    await p.addInitScript(() => { window.__m = { lcp: 0, cls: 0 }; new PerformanceObserver((e) => { for (const x of e.getEntries()) window.__m.lcp = x.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); new PerformanceObserver((e) => { for (const x of e.getEntries()) if (!x.hadRecentInput) window.__m.cls += x.value; }).observe({ type: "layout-shift", buffered: true }); });
    let requests = 0; p.on("request", () => requests++);
    const t0 = Date.now(); await p.goto(`http://ocean.localhost:47312/${l}`, { waitUntil: "load" }); await p.waitForSelector(".ps-menu button"); const journeyReady = Date.now() - t0; await p.waitForTimeout(500);
    runs.push({ ...(await p.evaluate(() => ({ fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0, lcp: window.__m.lcp, cls: window.__m.cls, load: performance.getEntriesByType("navigation")[0].loadEventEnd }))), journeyReady, requests }); await ctx.close();
  }
  res.load[`${label} ${l}`] = Object.fromEntries(Object.keys(runs[0]).map((k) => [k, +median(runs.map((r) => r[k])).toFixed(k === "cls" ? 3 : 0)]));
}
mkdirSync("shots", { recursive: true });
const shot = async (name, who, path, w, h, step, full = false) => { const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); await p.goto(`http://${who}.localhost:47312${path}`); await p.waitForSelector(".ps-menu button");
  if (step) { await p.click(".ps-menu button"); await p.click(".ps-choices button"); await p.click(".ps-times button"); await p.waitForSelector("#ps-name"); await p.click("button[type=submit]"); }
  await p.screenshot({ path: `shots/${name}.jpg`, type: "jpeg", quality: 55, fullPage: full }); await p.context().close(); };
for (const l of ["ar", "en", "fr", "es"]) await shot(`${l}-390`, "ocean", `/${l}`, 390, 844, false, true);
await shot("en-1280", "ocean", "/en", 1280, 800);
await shot("ar-form-errors-320", "ocean", "/ar", 320, 800, true, true);
await shot("en-night-form-390", "night", "/en", 390, 844, true, true);
await shot("long-text-320-after", "long", "/en", 320, 640);
await b.close(); writeFileSync("perf.json", JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1));
