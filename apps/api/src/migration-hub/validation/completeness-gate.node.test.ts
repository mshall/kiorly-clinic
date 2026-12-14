import assert from "node:assert/strict";
import { test } from "node:test";
import { assertCanMarkCompleted, evaluateCompletenessGate } from "./completeness-gate.core";

const evidenceOk = {
  validationEvidencePresent: true,
  reconciliationVerified: true,
  authorizationRecordPresent: true,
  providerAccepted: true,
} as const;

test("cannot mark COMPLETED with critical clinical failures", () => {
  const r = assertCanMarkCompleted({
    stage: "POST_VERIFICATION",
    criticalClinicalFailures: 2,
    criticalFinancialFailures: 0,
    criticalInventoryFailures: 0,
    ...evidenceOk,
  });
  assert.equal(r.canComplete, false);
  assert.ok(r.blockers.some((b) => b.startsWith("critical_clinical_failures")));
});

test("cannot mark COMPLETED with financial or inventory critical failures", () => {
  const r = assertCanMarkCompleted({
    stage: "POST_VERIFICATION",
    criticalClinicalFailures: 0,
    criticalFinancialFailures: 1,
    criticalInventoryFailures: 1,
    ...evidenceOk,
  });
  assert.equal(r.canComplete, false);
  assert.equal(r.blockers.filter((b) => b.startsWith("critical_")).length, 2);
});

test("zero counters without validation evidence are UNKNOWN not PASS", () => {
  const r = evaluateCompletenessGate({
    stage: "POST_VERIFICATION",
    criticalClinicalFailures: 0,
    criticalFinancialFailures: 0,
    criticalInventoryFailures: 0,
    providerAccepted: true,
  });
  assert.equal(r.canComplete, false);
  assert.ok(r.blockers.includes("validation_evidence_missing"));
  assert.ok(r.blockers.includes("reconciliation_not_verified"));
  assert.ok(r.blockers.includes("authorization_record_missing"));
});

test("allows complete only with verified evidence and zero critical failures", () => {
  const r = evaluateCompletenessGate({
    stage: "POST_VERIFICATION",
    criticalClinicalFailures: 0,
    criticalFinancialFailures: 0,
    criticalInventoryFailures: 0,
    ...evidenceOk,
  });
  assert.equal(r.canComplete, true);
});

test("caller DRAFT reconciliation is not enough", () => {
  const r = assertCanMarkCompleted({
    stage: "POST_VERIFICATION",
    criticalClinicalFailures: 0,
    criticalFinancialFailures: 0,
    criticalInventoryFailures: 0,
    validationEvidencePresent: true,
    reconciliationVerified: false,
    authorizationRecordPresent: true,
    providerAccepted: true,
  });
  assert.equal(r.canComplete, false);
  assert.ok(r.blockers.includes("reconciliation_not_verified"));
});
