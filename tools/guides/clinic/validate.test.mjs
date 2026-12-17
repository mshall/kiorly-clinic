import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(new URL("../../../Docs/guides/clinic", import.meta.url).pathname);
const LOC = ["ar", "en", "fr", "es"];
const guides = fs.readdirSync(path.join(root, "guides")).filter((f) => f.endsWith(".json") && f !== "index.json").map((f) => JSON.parse(fs.readFileSync(path.join(root, "guides", f), "utf8")));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8")).shots;
test("every guide has an article in every locale with 9 parts and no leftover tokens", () => {
  assert.ok(guides.length >= 20);
  for (const g of guides) for (const l of LOC) {
    const t = fs.readFileSync(path.join(root, "articles", l, g.guideId + ".md"), "utf8");
    assert.equal((t.match(/^## [\d\u0660-\u0669]+\. /gm) ?? []).length, 9, `${g.guideId} ${l}`);
    assert.ok(!t.includes("{{"), `${g.guideId} ${l} unresolved token`);
    assert.match(t, l === "fr" || l === "es" ? /status: MACHINE_DRAFT/ : /status: AUTHORED_UNREVIEWED/);
  }
});
test("risky guides are flagged for native review", () => {
  for (const g of guides) if (g.riskTier !== "standard") assert.ok(g.needsNativeReview, g.guideId);
});
test("Arabic reschedule title is the agreed one", () => {
  const t = fs.readFileSync(path.join(root, "articles/ar/clinic.reception.reschedule-appointment.md"), "utf8");
  assert.ok(t.includes("إزاي تغيّر موعد مريض؟"));
});
test("captured screenshots exist, carry callout metadata and no privacy findings", () => {
  assert.ok(manifest.length > 0);
  for (const s of manifest) {
    assert.ok(fs.existsSync(path.join(root, s.file)), s.file);
    assert.ok(Array.isArray(s.callouts) && s.callouts.length, s.id);
    assert.deepEqual(s.privacyFindings ?? [], [], s.id);
  }
});
test("published text has no emails, internal URLs or non-synthetic phones", () => {
  for (const l of LOC) for (const f of fs.readdirSync(path.join(root, "articles", l))) {
    const t = fs.readFileSync(path.join(root, "articles", l, f), "utf8");
    assert.ok(!/@[a-z0-9-]+\.(com|net|org)\b/i.test(t), f);
    assert.ok(!/https?:\/\/(?!claude\.com)/.test(t), f);
    for (const m of t.match(/\+\d[\d\s-]{8,}\d/g) ?? []) assert.ok(/^\+20100000\d{4}$/.test(m.replace(/[\s-]/g, "")), `${f} ${m}`);
  }
});
