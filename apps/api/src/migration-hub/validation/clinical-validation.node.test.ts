import assert from "node:assert/strict";
import { test } from "node:test";
import { validateClinicalRows } from "./clinical-validation.core";

test("quarantines low-confidence rows", () => {
  const r = validateClinicalRows([
    { id: "1", patientRef: "p1", medicationName: "X", confidence: 0.5 },
    { id: "2", patientRef: "p1", medicationName: "Y", dosage: "10mg", confidence: 0.95 },
  ]);
  assert.equal(r.accepted.length, 1);
  assert.equal(r.quarantined.length, 1);
  assert.equal(r.quarantined[0].reason, "low_confidence");
});

test("never invents dosages — rejects invented dosage from absence", () => {
  const r = validateClinicalRows([
    {
      id: "1",
      patientRef: "p1",
      medicationName: "X",
      dosage: "5mg",
      dosageAbsentInSource: true,
      confidence: 0.99,
    },
  ]);
  assert.equal(r.inventedDosageRejected, true);
  assert.ok(r.criticalFailures >= 1);
});

test("inventMissingDosages option is prohibited", () => {
  const r = validateClinicalRows([{ id: "1", patientRef: "p1", confidence: 0.9 }], {
    inventMissingDosages: true,
  });
  assert.equal(r.inventedDosageRejected, true);
  assert.equal(r.accepted.length, 0);
});
