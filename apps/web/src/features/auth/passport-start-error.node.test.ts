import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPassportUnavailable } from "./passport-start-error";

describe("isPassportUnavailable", () => {
  it("recognises the fail-closed 503 code (flat or nested body)", () => {
    assert.equal(isPassportUnavailable({ status: 503, body: { code: "PASSPORT_SIGN_IN_UNAVAILABLE", message: "x" } }), true);
    assert.equal(isPassportUnavailable({ status: 503, body: { message: { code: "PASSPORT_SIGN_IN_UNAVAILABLE" } } }), true);
  });
  it("does not treat other failures as Passport being down", () => {
    assert.equal(isPassportUnavailable({ status: 500, body: { code: "PASSPORT_SIGN_IN_UNAVAILABLE" } }), false);
    assert.equal(isPassportUnavailable({ status: 503, body: { code: "OTHER" } }), false);
    assert.equal(isPassportUnavailable(new Error("boom")), false);
    assert.equal(isPassportUnavailable(null), false);
  });
});
