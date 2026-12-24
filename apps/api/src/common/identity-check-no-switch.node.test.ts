/* G01 guard (G01 experience: no skipping identity checks for speed). Complements nurse/lab-sample.node.test.ts, which proves the two-identifier rule
   and that the pure safety file is flag-free. This file proves the rule cannot be switched off from outside: no flag exists that skips an identity check,
   and the collection service runs the check unconditionally (a flag may refuse the whole endpoint, never skip the check). Synthetic, no database. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { CLINIC_FLAG_DEFINITIONS } from "../feature-flags/feature-flag-keys";

const SKIP = /\b(skip|bypass|waive|override|disable|without|no[_ -]?check|fast[_ -]?track|quick)\w*/i;
const IDENTITY = /(identity|identifier|id[_ -]?check|wrong[_ -]?patient|patient[_ -]?verif)/i;

describe("identity checks cannot be skipped for speed (G01 experience)", () => {
  it("no feature flag key or description offers to skip, bypass or waive an identity check", () => {
    const offenders = CLINIC_FLAG_DEFINITIONS.filter((d) => SKIP.test(d.key) && IDENTITY.test(`${d.key} ${d.descriptionEn}`)).map((d) => d.key);
    assert.deepEqual(offenders, []);
  });

  it("the detector itself would catch such a flag", () => {
    assert.ok(SKIP.test("nurse.skip_identity_check") && IDENTITY.test("nurse.skip_identity_check"));
  });

  it("the sample collection runs verifyIdentifiers unconditionally, first, before any time or tube check", () => {
    const src = readFileSync(join(__dirname, "../nurse/lab-sample.service.ts"), "utf8");
    const at = src.indexOf("identifiers = verifyIdentifiers(order.patient, input.identifiers);");
    assert.ok(at > 0, "identity check call not found in the collection path");
    assert.ok(src.indexOf("collectedAt = parseCollectedAt", at) > at);
    const before = src.slice(src.lastIndexOf("try {", at), at);
    assert.ok(!/\bif\s*\(/.test(before), "the identity check must not sit behind a condition");
    assert.ok(!/\bif\s*\([^)]*(flag|isEnabled|feature)/i.test(src), "no condition on a flag may exist in the collection service");
  });
});
