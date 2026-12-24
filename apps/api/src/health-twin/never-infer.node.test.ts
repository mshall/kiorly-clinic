/* G01 guard (S17: never infer a diagnosis, never display an unverified healthy state). Pure source guard, no database.
   The behaviour itself is proven by health-twin.integration.test.ts (no marks until a clinician confirms; an untouched tooth is never "normal");
   this file fails if the vocabulary or the shape of the answer is widened so that a diagnosis or a healthy state could be reported. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");
/** Code with comments removed: a comment may say "never normal"; a string or identifier may not. */
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const union = (src: string, field: string) => {
  const m = new RegExp(`${field}\\??:\\s*((?:"[a-z_-]+"\\s*\\|?\\s*)+);`).exec(src);
  assert.ok(m, `${field} union not found`);
  return [...m![1]!.matchAll(/"([a-z_-]+)"/g)].map((x) => x[1]).sort();
};
const FILES = ["health-twin.service.ts", "health-twin.controller.ts", "health-twin.dto.ts"];

describe("health twin never infers a diagnosis or a healthy state (S17-R014, S17-R015)", () => {
  it("a mark can only be attention, historical or not_assessed", () => {
    assert.deepEqual(union(code("health-twin.service.ts"), "status"), ["attention", "historical", "not_assessed"]);
  });

  it("a location is either coded by its source record or confirmed by a clinician, never guessed", () => {
    assert.deepEqual(union(code("health-twin.service.ts"), "confirmedBy"), ["clinician", "source-code"]);
  });

  it("no code path names a diagnosis, a normal state or an inference", () => {
    for (const f of FILES) {
      const hits = code(f).match(/\b(diagnos\w*|normal\w*|infer\w*|guess\w*|predict\w*|score\w*)\b/gi) ?? [];
      assert.deepEqual(hits, [], `${f} must not name ${hits.join(", ")}`);
    }
  });

  it("the column default HEALTHY is only ever used to exclude rows, so an untouched tooth is never reported", () => {
    const uses = FILES.flatMap((f) => code(f).match(/HEALTHY/g) ?? []);
    assert.equal(uses.length, 1);
    assert.ok(/status:\s*\{\s*not:\s*"HEALTHY"\s*\}/.test(code("health-twin.service.ts")), "the HEALTHY exclusion filter was removed");
  });

  it("only source records of the same patient and tenant can be placed on the body", () => {
    assert.ok(/That record does not belong to this patient/.test(read("health-twin.service.ts")));
  });
});
