import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

// Link previews of Clinic links (public booking, payment, prescription, forms ...): crawlers run no script and the app keeps the language in a cookie,
// so the shell carries one honest bilingual preview and the full brand icon set.
const web = path.resolve(import.meta.dirname, "../..");
const html = readFileSync(path.join(web, "index.html"), "utf8");

describe("Clinic shell head: favicon set and link preview", () => {
  it("links the SVG, ICO and touch icon, and the files exist", () => {
    for (const href of ["/favicon.svg", "/favicon.ico", "/apple-touch-icon.png", "/og-image.png"]) {
      assert.ok(html.includes(href), href);
      assert.ok(existsSync(path.join(web, "public", href)), href);
    }
    assert.ok(html.includes('name="theme-color" content="#3730A3"'));
  });
  it("has title, short description, og and twitter tags with Arabic and English text and no legacy brand word", () => {
    for (const t of ["og:type", "og:site_name", "og:title", "og:description", "og:locale", "og:locale:alternate", "og:image", "og:image:alt"]) assert.match(html, new RegExp(`property="${t}"`), t);
    for (const t of ["twitter:card", "twitter:title", "twitter:description", "description"]) assert.match(html, new RegExp(`name="${t}"`), t);
    assert.match(/<meta name="description" content="([^"]*)"/.exec(html)![1]!, /[؀-ۿ]/);
    assert.ok(/<meta name="description" content="([^"]*)"/.exec(html)![1]!.length <= 170);
    assert.doesNotMatch(html, new RegExp(["ki", "orex"].join(""), "i"));
  });
});
