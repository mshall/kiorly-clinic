import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { asP360Locale, fieldValue, p360IsRtl, P360_LOCALES, P360_REVIEW_PENDING, P360_STRINGS } from "./patient-360-strings";

describe("patient 360 strings", () => {
  it("every locale has every key, non-empty; fr and es are marked review pending; only Arabic is RTL", () => {
    const keys = Object.keys(P360_STRINGS.en);
    for (const l of P360_LOCALES) {
      assert.deepEqual(Object.keys(P360_STRINGS[l]).sort(), [...keys].sort(), l);
      for (const k of keys) assert.ok((P360_STRINGS[l] as unknown as Record<string, string>)[k].trim().length > 0, `${l}.${k}`);
    }
    assert.deepEqual([...P360_REVIEW_PENDING], ["fr", "es"]);
    assert.ok(p360IsRtl("ar") && !p360IsRtl("en"));
    assert.equal(asP360Locale("ar-EG"), "ar"); assert.equal(asP360Locale("de"), "en");
    assert.notEqual(P360_STRINGS.ar.BALANCES, P360_STRINGS.en.BALANCES);
  });
  it("values render without markup or crashes", () => {
    assert.equal(fieldValue(["a", "b"]), "a; b"); assert.equal(fieldValue(null), "—"); assert.equal(fieldValue(5), "5");
  });
});
