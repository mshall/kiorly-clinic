import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isResultReviewOutcome, labReferralRef, recallApprovalRef, recallInstructionData, resultReviewedData } from "./continuity-events";

describe("continuity events (06.07, 06.08): pure builders", () => {
  it("the lab reference is the one the Platform queue uses", () => assert.equal(labReferralRef("ord_1"), "lab:ord_1"));
  it("the outcome is a closed list", () => {
    for (const ok of ["NO_ACTION", "FOLLOW_UP_NEEDED", "PATIENT_CONTACTED", "ESCALATED"]) assert.equal(isResultReviewOutcome(ok), true);
    for (const bad of ["fine", "", undefined, 3, "no_action"]) assert.equal(isResultReviewOutcome(bad), false);
  });
  it("ResultReviewed carries ids, a closed outcome and times only", () => {
    const d = resultReviewedData({ orderId: "ord_1", version: 2, clinicId: "c1", reviewedAt: new Date("2027-03-06T10:00:00Z"), reviewerId: "u1", outcomeCode: "NO_ACTION" });
    assert.deepEqual(Object.keys(d).sort(), ["clinicId", "outcomeCode", "referralRef", "reviewedAt", "reviewedBy", "version"]);
    assert.deepEqual(d.reviewedBy, { id: "u1", team: "ORDERING" });
  });
  it("the recall approval reference is stable per encounter and bounded", () => {
    assert.equal(recallApprovalRef("enc_1"), recallApprovalRef("enc_1"));
    assert.ok(recallApprovalRef("x".repeat(200)).length <= 80);
    const d = recallInstructionData({ encounterId: "enc_1", clinicId: "c1", patientRef: "p1", dueAt: new Date("2027-04-01T00:00:00Z"), issuedAt: new Date("2027-03-06T10:00:00Z") });
    assert.equal(d.kind, "FOLLOW_UP");
    assert.deepEqual(Object.keys(d).sort(), ["approvalRef", "clinicId", "dueAt", "issuedAt", "kind", "patientRef"]);
  });
});
