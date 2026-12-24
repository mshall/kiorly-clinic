import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { blockFor, guidesForRole, inlineSegments, isRtlLocale, safeDeepLink, searchGuides, toKfbLocale, type KfbGuide } from "./kfb-guides";
// The model itself is unit tested in `@kiorly/ui-components` (test/guides.test.tsx); these tests pin the Clinic role map and the authored data.

const dir = path.resolve(import.meta.dirname, "../../../../../Docs/guides/clinic/guides");
const guides: KfbGuide[] = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "index.json").map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")));

describe("KFB guide viewer model", () => {
  it("loads the authored guides with all four locales and safe deep links", () => {
    assert.ok(guides.length >= 10);
    for (const g of guides) {
      for (const l of ["ar", "en", "fr", "es"] as const) assert.ok(g.locales[l]?.steps.length, `${g.guideId} ${l}`);
      assert.ok(safeDeepLink(g.deepLink), g.guideId);
    }
  });
  it("maps language to a supported locale with RTL for Arabic only", () => {
    assert.equal(toKfbLocale("ar-EG"), "ar");
    assert.equal(toKfbLocale("fr"), "fr");
    assert.equal(toKfbLocale("de"), "en");
    assert.equal(isRtlLocale("ar"), true);
    assert.equal(isRtlLocale("es"), false);
  });
  it("filters by role persona; admins see all, sales sees none", () => {
    assert.equal(guidesForRole(guides, "clinic_admin").length, guides.length);
    assert.equal(guidesForRole(guides, "sales_rep").length, 0);
    const rec = guidesForRole(guides, "receptionist");
    assert.ok(rec.length > 0 && rec.length < guides.length);
    assert.ok(rec.every((g) => g.personas.some((p) => ["receptionist", "callCenter", "cashier"].includes(p))));
  });
  it("falls back to English and searches in the chosen locale", () => {
    const g = guides[0]!;
    const partial: KfbGuide = { ...g, locales: { en: g.locales.en } };
    assert.equal(blockFor(partial, "fr")?.usedLocale, "en");
    const title = g.locales.fr!.title.split(" ")[0]!;
    assert.ok(searchGuides(guides, title, "fr").some((x) => x.guideId === g.guideId));
    assert.equal(searchGuides(guides, "zzzz-nope", "en").length, 0);
  });
  it("rejects external or protocol-relative deep links", () => {
    for (const bad of ["https://evil.test/x", "//evil.test", "javascript:alert(1)", "/a\\b", "", undefined]) assert.equal(safeDeepLink(bad), null);
    assert.equal(safeDeepLink("/front-desk/board"), "/front-desk/board");
  });
  it("splits bold markers without injecting HTML", () => {
    assert.deepEqual(inlineSegments("Open **Board** now <b>x</b>"), [
      { text: "Open ", bold: false }, { text: "Board", bold: true }, { text: " now <b>x</b>", bold: false },
    ]);
  });
});
