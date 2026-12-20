import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractPassportToken, secondsLeft } from "./passport-token";

describe("extractPassportToken", () => {
  it("accepts the bare token, a wrapped one, and nothing else", () => {
    assert.equal(extractPassportToken("kxhp1.AbC_d-1.sig-2"), "kxhp1.AbC_d-1.sig-2");
    assert.equal(extractPassportToken("  kxhp1.mock.valid.a.n1\n"), "kxhp1.mock.valid.a.n1");
    assert.equal(extractPassportToken("https://kiorly.example/p?c=kxhp1.payloadpart.sigpart&x=1"), "kxhp1.payloadpart.sigpart");
    assert.equal(extractPassportToken("https://example.com/"), null);
    assert.equal(extractPassportToken(""), null);
    assert.equal(extractPassportToken(undefined), null);
    assert.equal(extractPassportToken("x".repeat(3000)), null);
  });
  it("secondsLeft never goes negative", () => {
    assert.equal(secondsLeft("2030-01-01T00:00:10Z", Date.parse("2030-01-01T00:00:00Z")), 10);
    assert.equal(secondsLeft("2030-01-01T00:00:00Z", Date.parse("2030-01-01T00:01:00Z")), 0);
    assert.equal(secondsLeft("nonsense", 0), 0);
  });
});
