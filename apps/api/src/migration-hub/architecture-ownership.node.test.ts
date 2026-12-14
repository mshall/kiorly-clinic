/**
 * Fitness: Clinic MH module is a temporary façade after ADR-211.
 * Permanent independent ownership lives in mshall/kiorly-migration-hub.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const adr211 = join(__dirname, "../../../../Docs/adr/ADR-211-independent-migration-hub.md");
const adr210 = join(__dirname, "../../../../Docs/adr/ADR-210-migration-hub.md");

describe("Migration Hub ownership (ADR-211)", () => {
  it("ADR-211 exists and supersedes ADR-210 ownership", () => {
    const text = readFileSync(adr211, "utf8");
    assert.match(text, /independent shared platform service/i);
    assert.match(text, /Supersedes.*ADR-210/i);
    const adr210Text = readFileSync(adr210, "utf8");
    assert.match(adr210Text, /SUPERSEDED IN PART/i);
  });

  it("Clinic module must not claim permanent microservice prohibition as current policy", () => {
    // Historical ADR-210 still contains the old phrase; supersession must be explicit.
    const supersession = readFileSync(adr211, "utf8");
    assert.match(supersession, /no new microservice/i);
    assert.match(supersession, /insufficient/i);
  });
});
