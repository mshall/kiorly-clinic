/* G01 lane L18, S26 "never whitelist a new regression": pins the remaining allow-lists that repo-hygiene-ratchets.node.test.ts does not cover
   (host literals, revenue creators and mutators, role-check files, the disabled-flag row list, the certification-claims list, the document-capture fitness list).
   Ceilings are today's sizes: an allow-list may shrink freely (lower the ceiling in the same edit), growth fails here and needs a visible, reviewed edit of the ceiling.
   Scope limit (stated, not hidden): the ceilings live in this file, so one PR can raise a list and its ceiling together; review of that edit is the control. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const ROOT = join(__dirname, "..", "..", "..", "..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

/** Body of the first top-level literal that follows `marker`, up to its matching close bracket. Returns null when the marker or the literal is missing. */
export function literalBody(src: string, marker: string): string | null {
  const at = src.indexOf(marker);
  if (at < 0) return null;
  const open = src.slice(at).search(/[\[{]/);
  if (open < 0) return null;
  let depth = 0;
  for (let i = at + open; i < src.length; i++) {
    const c = src[i];
    if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") { depth--; if (depth === 0) return src.slice(at + open + 1, i); }
  }
  return null;
}
/** Entries = lines that start with a quoted string (set member or object key). */
export const entryCount = (body: string): number => body.split("\n").filter((l) => /^\s*["'`][^"'`]+["'`]\s*(?:,|:)/.test(l)).length;

const PINNED: Array<{ name: string; file: string; marker: string; ceiling: number; quoted?: boolean }> = [
  { name: "host literal allowed files", file: "apps/api/src/config/host-literals.node.test.ts", marker: "export const ALLOWED_FILES", ceiling: 4 },
  { name: "revenue creators", file: "apps/api/src/compliance/revenue-single-path.node.test.ts", marker: "const ALLOWED_REVENUE_CREATORS", ceiling: 2, quoted: true },
  { name: "revenue mutators (own entries, creators are spread)", file: "apps/api/src/compliance/revenue-single-path.node.test.ts", marker: "const ALLOWED_REVENUE_MUTATORS", ceiling: 5 },
  { name: "role-check allowed files", file: "apps/api/src/common/rbac-role-check.node.test.ts", marker: "const ALLOWLIST", ceiling: 2 },
  { name: "disabled flag rows", file: "apps/api/src/feature-flags/ff-new-flag-default-enabled.node.test.ts", marker: "const DISABLED_ROW_ALLOWLIST", ceiling: 1, quoted: true },
];

describe("allow-lists never grow (G01 never whitelist a new regression)", () => {
  for (const p of PINNED) {
    it(`${p.name}: at most ${p.ceiling} entries, and the list is found`, () => {
      const body = literalBody(read(p.file), p.marker);
      assert.ok(body !== null, `${p.marker} not found in ${p.file}: the pin must be moved with the list, never dropped`);
      const n = p.quoted ? (body!.match(/"[^"]+"/g) ?? []).length : entryCount(body!);
      assert.ok(n > 0, `${p.name}: counted 0 entries, the counter no longer reads this list`);
      assert.ok(n <= p.ceiling, `${p.name}: ${n} entries > ceiling ${p.ceiling}`);
    });
  }
  it("certification-claims allow-list stays empty", () => assert.ok((JSON.parse(read("apps/api/src/common/certification-claims-allowlist.json")) as unknown[]).length <= 0));
  it("document-capture fitness allow-list stays at or below 31 entries", () => {
    const n = (JSON.parse(read("scripts/ci/document-capture-allowlist.json")) as { entries: unknown[] }).entries.length;
    assert.ok(n > 0 && n <= 31, `${n} entries > 31`);
  });
});

describe("the counter itself", () => {
  const src = 'const X = new Set([\n  "a.ts",\n  "b.ts",\n]);\nconst Y: Record<string,string> = {\n  "k1": "v",\n  "k2": "v",\n};';
  it("reads a set and an object literal", () => {
    assert.equal(entryCount(literalBody(src, "const X")!), 2);
    assert.equal(entryCount(literalBody(src, "const Y")!), 2);
  });
  it("a grown list is counted larger and a missing marker is null", () => {
    assert.equal(entryCount(literalBody(src.replace('"b.ts",', '"b.ts",\n  "c.ts",'), "const X")!), 3);
    assert.equal(literalBody(src, "const Z"), null);
  });
});
