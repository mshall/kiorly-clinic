import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseResource, validateItems } from "./consent-engine.core";
import { PURPOSES } from "./passport-consent.constants";

const purpose = PURPOSES[0];

/** AH-C6: a malformed request line is a validation problem (a 400 at the route), never an unhandled error (a 500). */
describe("consent request items: malformed lines are problems, not crashes", () => {
  it("a line without a resource, a null line and a non-array list all return problems", () => {
    assert.ok(validateItems([{}] as never, purpose).length > 0);
    assert.ok(validateItems([null] as never, purpose).includes("each item must be an object"));
    assert.ok(validateItems("x" as never, purpose).includes("at least one item is required"));
    assert.equal(parseResource(undefined as never), null);
  });
  it("valid lines are unchanged", () => {
    assert.deepEqual(validateItems([{ resource: "REPORT", actions: ["VIEW"] }] as never, purpose).filter((p) => p.startsWith("unknown resource") || p.includes("object")), []);
  });
});
