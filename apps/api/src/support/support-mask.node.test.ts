import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { maskMrn, maskName, maskNationalId, maskPhone } from "./support-mask";

describe("support default-view PHI masking (S22-R028)", () => {
  it("masks English and Arabic names so the raw name never survives", () => {
    assert.equal(maskName("Sara"), "S***");
    assert.equal(maskName("Hassan"), "H***");
    assert.equal(maskName("سارة"), "س***");
    assert.equal(maskName("حسن"), "ح***");
    for (const raw of ["Sara", "Hassan", "سارة", "حسن"]) {
      assert.equal(maskName(raw)?.includes(raw), false, `masked name leaked "${raw}"`);
    }
    // A single-character name is fully masked: showing its only character would be the name.
    assert.equal(maskName("A"), "***");
    assert.equal(maskName("  Sara  "), "S***");
    assert.equal(maskName(""), null);
    assert.equal(maskName("   "), null);
    assert.equal(maskName(null), null);
    assert.equal(maskName(undefined), null);
  });

  it("masks MRN keeping at most the last 4 characters", () => {
    assert.equal(maskMrn("MRN-PA04-123456"), "***3456");
    assert.equal(maskMrn("12345678"), "***5678");
    assert.equal(maskMrn("1234"), "***");
    assert.equal(maskMrn("12"), "***");
    assert.equal(maskMrn(""), null);
    assert.equal(maskMrn("   "), null);
    assert.equal(maskMrn(null), null);
    assert.equal(maskMrn(undefined), null);
    assert.equal(maskMrn("MRN-PA04-123456")?.includes("MRN-PA04"), false);
  });

  it("keeps existing phone and national-id masking behavior", () => {
    assert.equal(maskPhone("+201001234567"), "***4567");
    assert.equal(maskPhone("+20 100 123 4567"), "***4567");
    assert.equal(maskPhone("123"), "***");
    assert.equal(maskPhone(""), null);
    assert.equal(maskPhone(null), null);
    assert.equal(maskPhone(undefined), null);

    assert.equal(maskNationalId("29801011234567"), `${"*".repeat(10)}4567`);
    assert.equal(maskNationalId("1234"), "****");
    assert.equal(maskNationalId(""), null);
    assert.equal(maskNationalId(null), null);
    assert.equal(maskNationalId(undefined), null);
  });
});
