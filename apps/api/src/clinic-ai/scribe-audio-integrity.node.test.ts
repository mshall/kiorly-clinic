import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assessScribeAudio } from "./scribe-audio-integrity";

describe("assessScribeAudio (W239)", () => {
  it("contiguous chunks are complete", () => {
    assert.deepEqual(assessScribeAudio([0, 1, 2]), { complete: true, received: 3, expected: null, missing: [], reason: "OK" });
  });
  it("matching expectedChunks is complete", () => {
    assert.equal(assessScribeAudio([2, 0, 1], 3).complete, true);
  });
  it("a gap is reported with the missing sequence numbers", () => {
    const r = assessScribeAudio([0, 1, 3, 5]);
    assert.equal(r.complete, false);
    assert.equal(r.reason, "GAPS");
    assert.deepEqual(r.missing, [2, 4]);
  });
  it("a missing tail is only detectable through expectedChunks", () => {
    assert.equal(assessScribeAudio([0, 1]).complete, true);
    const r = assessScribeAudio([0, 1], 4);
    assert.equal(r.reason, "TAIL_MISSING");
    assert.deepEqual(r.missing, [2, 3]);
  });
  it("no chunks is never complete, even with expectedChunks 0", () => {
    assert.equal(assessScribeAudio([]).reason, "NO_AUDIO");
    assert.equal(assessScribeAudio([], 0).complete, false);
  });
  it("invalid expectedChunks is ignored", () => {
    assert.equal(assessScribeAudio([0], -1).complete, true);
    assert.equal(assessScribeAudio([0], 1.5).complete, true);
  });
});
