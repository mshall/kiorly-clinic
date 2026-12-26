import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stringLeaksLocation } from "./hv-payload-privacy";

describe("stringLeaksLocation (HVEXE01-03 payload privacy matcher)", () => {
  it("does not match ISO timestamps, whatever the clock reads", () => {
    for (const ts of ["2026-12-26T13:55:31.317Z", "2026-12-26T13:55:30.045Z", "2026-12-26T13:30:31.3Z", "2026-12-26T13:55:31.399+02:00"]) {
      assert.equal(stringLeaksLocation(ts), false, ts);
    }
  });
  it("matches leaked coordinates and addresses", () => {
    for (const s of ["30.05, 31.33", "lat 30.0612", "31.3345", "(30.0561,31.3301)", "at 12 Example St", "visit 2026-12-26T13:55:31.317Z near 30.0612"]) {
      assert.equal(stringLeaksLocation(s), true, s);
    }
  });
  it("does not match digits that are part of another number or reference", () => {
    for (const s of ["ref 130.05", "ref 1.30.05", "abc-def"]) {
      assert.equal(stringLeaksLocation(s), false, s);
    }
  });
});
