import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  authorisedView,
  preservedOriginal,
  releaseCorrection,
  releaseInitial,
} from "./lab-report-versions.core";

describe("§04 Lab report version lineage (administrative)", () => {
  it("v1 released, v2 correction supersedes, original preserved, authorised view is v2", () => {
    let L = releaseInitial("ord-1", "2026-12-14T10:00:00Z");
    assert.equal(authorisedView(L).version, 1);
    L = releaseCorrection(L, "2026-12-14T12:00:00Z", "administrative correction — synthetic");
    assert.equal(L.currentVersion, 2);
    assert.equal(authorisedView(L).version, 2);
    const orig = preservedOriginal(L);
    assert.ok(orig);
    assert.equal(orig!.version, 1);
    assert.equal(orig!.status, "SUPERSEDED");
    assert.equal(L.versions.length, 2);
  });
});
