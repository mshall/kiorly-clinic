import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { approvedLeaveDays, isOnApprovedLeave, licenseBlocksAssignment } from "./workforce-availability.core";

describe("Enterprise §13 workforce availability (pure)", () => {
  const leaves = [
    { staffId: "n1", from: "2027-04-10", to: "2027-04-12", status: "APPROVED" as const },
    { staffId: "n2", from: "2027-04-11", to: "2027-04-11", status: "PENDING" as const },
  ];

  it("ENT-WF-001: approved leave blocks a calendar day", () => {
    assert.equal(isOnApprovedLeave("2027-04-11", "n1", leaves), true);
    assert.equal(isOnApprovedLeave("2027-04-11", "n2", leaves), false);
  });

  it("ENT-WF-002: approved leave days enumerate inclusively", () => {
    assert.deepEqual(approvedLeaveDays("n1", leaves), ["2027-04-10", "2027-04-11", "2027-04-12"]);
  });

  it("ENT-WF-003: expired licence blocks assignment", () => {
    assert.equal(licenseBlocksAssignment("2027-06-01", { staffId: "n1", status: "EXPIRED", expiresOn: "2027-05-01" }), true);
    assert.equal(licenseBlocksAssignment("2027-04-01", { staffId: "n1", status: "VERIFIED", expiresOn: "2027-12-01" }), false);
  });
});