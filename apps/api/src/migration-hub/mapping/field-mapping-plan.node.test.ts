import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEMO_PATIENT_TARGET_FIELDS,
  buildFieldMappingPlan,
  detectMappingConflicts,
  validateFieldMappingPlan,
} from "./field-mapping-plan.core";

test("builds plan from aliases with DEMO id", () => {
  const plan = buildFieldMappingPlan({
    id: "DEMO-MAP-001",
    entity: "patients",
    sourceColumns: ["Pat_Nm", "DOB", "mobile", "mystery"],
    targetFields: [...DEMO_PATIENT_TARGET_FIELDS],
  });
  assert.equal(plan.id, "DEMO-MAP-001");
  assert.ok(plan.mappings.some((m) => m.targetField === "fullName" && m.sourceColumn === "Pat_Nm"));
  assert.ok(plan.mappings.some((m) => m.targetField === "dateOfBirth"));
  assert.ok(plan.mappings.some((m) => m.targetField === "phone" && m.sourceColumn === "mobile"));
});

test("rejects non-DEMO plan ids", () => {
  assert.throws(
    () =>
      buildFieldMappingPlan({
        id: "LIVE-001",
        entity: "patients",
        sourceColumns: ["name"],
        targetFields: [{ name: "fullName", required: true }],
      }),
    /demo_prefixed/,
  );
});

test("conflict detection when two sources map to one target", () => {
  const conflicts = detectMappingConflicts([
    { sourceColumn: "a", targetField: "fullName" },
    { sourceColumn: "b", targetField: "fullName" },
  ]);
  assert.equal(conflicts.length, 1);
  assert.deepEqual(conflicts[0].sourceColumns.sort(), ["a", "b"]);
});

test("unmapped critical clinical/financial fields are blockers", () => {
  const plan = {
    id: "DEMO-MAP-002",
    entity: "patients",
    mappings: [
      { sourceColumn: "Pat_Nm", targetField: "fullName" },
      { sourceColumn: "DOB", targetField: "dateOfBirth" },
      { sourceColumn: "mobile", targetField: "phone" },
    ],
  };
  const result = validateFieldMappingPlan(plan, [...DEMO_PATIENT_TARGET_FIELDS], [
    "Pat_Nm",
    "DOB",
    "mobile",
  ]);
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((b) => b.includes("unmapped_critical_clinical")));
  assert.ok(result.blockers.some((b) => b.includes("unmapped_critical_financial")));
  assert.ok(result.unmappedCritical.some((c) => c.kind === "CLINICAL"));
  assert.ok(result.unmappedCritical.some((c) => c.kind === "FINANCIAL"));
});

test("valid plan with criticals mapped has no blockers", () => {
  const plan = buildFieldMappingPlan({
    id: "DEMO-MAP-003",
    entity: "patients",
    sourceColumns: [
      "Pat_Nm",
      "DOB",
      "mobile",
      "nid",
      "allergy",
      "dx",
      "invoice_total",
      "payment_total",
      "extra",
    ],
    targetFields: [...DEMO_PATIENT_TARGET_FIELDS],
  });
  const result = validateFieldMappingPlan(plan, [...DEMO_PATIENT_TARGET_FIELDS], [
    "Pat_Nm",
    "DOB",
    "mobile",
    "nid",
    "allergy",
    "dx",
    "invoice_total",
    "payment_total",
    "extra",
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.blockers.length, 0);
  assert.ok(result.warnings.some((w) => w.startsWith("unused_source:")));
});
