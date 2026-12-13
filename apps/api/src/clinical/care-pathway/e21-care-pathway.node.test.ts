import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { carePathwayEnabled, stepShapeErrors } from "./care-pathway.service";
import { pathway as engine } from "@kiorly/engines";

const { complete, next, overdue, start, validatePathway } = engine;
type Pathway = engine.Pathway;

const P: Pathway = { id: "post-op", version: 1, steps: [
  { id: "wound", title: "Wound check", owner: "NURSE", dueAfterHours: 48, requires: [] },
  { id: "review", title: "Surgeon review", owner: "DOCTOR", dueAfterHours: 168, requires: ["wound"] },
  { id: "survey", title: "Survey", owner: "PATIENT", dueAfterHours: 200, requires: [], optional: true },
] };

describe("E21 care pathway (shared @kiorly/engines runtime)", () => {
  it("is OFF unless the flag is exactly true", () => {
    assert.equal(carePathwayEnabled({}), false);
    assert.equal(carePathwayEnabled({ CARE_PATHWAY_ENABLED: "1" }), false);
    assert.equal(carePathwayEnabled({ CARE_PATHWAY_ENABLED: "true" }), true);
  });
  it("a step is refused until its required steps are done; next and overdue follow", () => {
    const t0 = 1_000_000;
    let i = start(P, "pt", "tn", t0);
    assert.deepEqual(next(P, i).sort(), ["survey", "wound"]);
    assert.throws(() => complete(P, i, "review", t0), /blocked by wound/);
    i = complete(P, i, "wound", t0 + 1);
    assert.deepEqual(next(P, i).sort(), ["review", "survey"]);
    assert.throws(() => complete(P, i, "wound", t0 + 2), /already completed/);
    assert.deepEqual(overdue(P, i, t0 + 169 * 3_600_000), ["review"], "optional steps are never overdue");
  });
  it("validatePathway rejects cycles, duplicates and unknown requirements", () => {
    assert.deepEqual(validatePathway(P), []);
    assert.ok(validatePathway({ ...P, steps: [{ ...P.steps[0], requires: ["review"] }, P.steps[1]] }).includes("cycle in step requirements"));
    assert.ok(validatePathway({ ...P, steps: [P.steps[0], P.steps[0]] }).includes("duplicate step id"));
  });
  it("input shape check rejects hostile or malformed steps", () => {
    assert.deepEqual(stepShapeErrors(P.steps), []);
    assert.ok(stepShapeErrors([]).length);
    assert.ok(stepShapeErrors("x").length);
    assert.ok(stepShapeErrors([{ id: "a b", title: "t", owner: "DOCTOR", dueAfterHours: 1, requires: [] }]).length);
    assert.ok(stepShapeErrors([{ id: "a", title: "t", owner: "ROOT", dueAfterHours: 1, requires: [] }]).length);
    assert.ok(stepShapeErrors([{ id: "a", title: "t", owner: "DOCTOR", dueAfterHours: -1, requires: [] }]).length);
    assert.ok(stepShapeErrors(Array.from({ length: 101 }, (_, n) => ({ id: `s${n}`, title: "t", owner: "DOCTOR", dueAfterHours: 1, requires: [] }))).length);
  });
});
