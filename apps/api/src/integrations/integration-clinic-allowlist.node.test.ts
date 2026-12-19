import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALL_CLINICS_SCOPE,
  clinicAllowlistFilter,
  findInvalidClinicAllowlistIds,
  isClinicAllowed,
  normalizeAllowedClinicIds,
} from "./integration-clinic-allowlist";

describe("integration clinic allowlist", () => {
  it("dedupes and trims clinic ids", () => {
    assert.deepEqual(normalizeAllowedClinicIds([" a ", "a", "", "b"]), ["a", "b"]);
    assert.deepEqual(normalizeAllowedClinicIds(undefined), []);
    assert.deepEqual(normalizeAllowedClinicIds(null), []);
  });

  it("detects ids outside tenant", () => {
    const valid = new Set(["c1", "c2"]);
    assert.deepEqual(findInvalidClinicAllowlistIds(["c1"], valid), []);
    assert.deepEqual(findInvalidClinicAllowlistIds(["c1", "x"], valid), ["x"]);
  });
});

describe("D-50 fail-closed clinic scope", () => {
  it("empty allowedClinicIds denies access and lists no clinics", () => {
    assert.equal(isClinicAllowed([], "clinic-a"), false);
    assert.deepEqual(clinicAllowlistFilter([]), { mode: "none" });
  });

  it("missing / undefined / blank-only scope denies access", () => {
    assert.equal(isClinicAllowed(undefined, "clinic-a"), false);
    assert.equal(isClinicAllowed(null, "clinic-a"), false);
    assert.equal(isClinicAllowed(["", "   "], "clinic-a"), false);
    assert.deepEqual(clinicAllowlistFilter(undefined), { mode: "none" });
    assert.deepEqual(clinicAllowlistFilter(["  "]), { mode: "none" });
  });

  it("explicit wildcard allows every clinic but still rejects a blank clinic id", () => {
    assert.equal(ALL_CLINICS_SCOPE, "*");
    assert.equal(isClinicAllowed(["*"], "clinic-a"), true);
    assert.equal(isClinicAllowed([" * "], "clinic-b"), true);
    assert.deepEqual(clinicAllowlistFilter(["*"]), { mode: "all" });
    assert.equal(isClinicAllowed(["*"], ""), false);
    assert.equal(isClinicAllowed(["*"], "   "), false);
    assert.equal(isClinicAllowed(["*"], undefined), false);
  });

  it("a valid scoped list allows only the listed clinics", () => {
    assert.equal(isClinicAllowed(["clinic-a", "clinic-b"], "clinic-a"), true);
    assert.equal(isClinicAllowed(["clinic-a", "clinic-b"], "clinic-b"), true);
    assert.equal(isClinicAllowed(["clinic-a"], "clinic-b"), false);
    assert.equal(isClinicAllowed(["clinic-a"], "clinic-a"), true);
    assert.deepEqual(clinicAllowlistFilter(["clinic-a", "clinic-b"]), {
      mode: "ids",
      ids: ["clinic-a", "clinic-b"],
    });
  });
});
