import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planScribeApply } from "./scribe-apply";

describe("planScribeApply (W239)", () => {
  it("fills empty fields with the draft and reports no conflict", () => {
    const p = planScribeApply({ subjective: "  " }, { subjective: "pain", plan: "labs" }, ["subjective", "plan"]);
    assert.deepEqual(p.merged, { subjective: "pain", plan: "labs" });
    assert.deepEqual(p.conflicts, []);
  });

  it("never discards typed text: appends below it and flags the conflict", () => {
    const p = planScribeApply({ assessment: "Gastritis (my note)" }, { assessment: "Dyspepsia" }, ["assessment"]);
    assert.equal(p.merged.assessment, "Gastritis (my note)\n\nDyspepsia");
    assert.deepEqual(p.conflicts, ["assessment"]);
  });

  it("is idempotent when the draft text is already in the field", () => {
    const p = planScribeApply({ plan: "labs, US" }, { plan: "labs" }, ["plan"]);
    assert.equal(p.merged.plan, "labs, US");
    assert.deepEqual(p.conflicts, []);
  });

  it("touches only the selected fields and skips empty drafts", () => {
    const p = planScribeApply({ objective: "BP 120/80" }, { objective: "x", plan: "", subjective: "s" }, ["plan", "subjective"]);
    assert.deepEqual(p.merged, { subjective: "s" });
    assert.ok(!("objective" in p.merged));
  });
});
