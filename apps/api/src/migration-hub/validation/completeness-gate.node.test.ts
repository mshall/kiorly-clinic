import assert from "node:assert/strict";
import { test } from "node:test";
import { assertCanMarkCompleted, evaluateCompletenessGate } from "./completeness-gate.core";

test("cannot mark COMPLETED with critical clinical failures", () => {
  const r = assertCanMarkCompleted({
    stage: "POST_VERIFICATION",
    criticalClinicalFailures: 2,
    criticalFinancialFailures: 0,
    criticalInventoryFailures: 0,
    providerAccepted: true,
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
    providerAccepted: true,
  });
  assert.equal(r.canComplete, false);
  assert.equal(r.blockers.length, 2);
});

test("allows complete when all critical counters are zero", () => {
  const r = evaluateCompletenessGate({
    stage: "POST_VERIFICATION",
    criticalClinicalFailures: 0,
    criticalFinancialFailures: 0,
    criticalInventoryFailures: 0,
    providerAccepted: true,
  });
  assert.equal(r.canComplete, true);
});
