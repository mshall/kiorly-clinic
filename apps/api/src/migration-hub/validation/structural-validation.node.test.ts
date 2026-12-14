import assert from "node:assert/strict";
import { test } from "node:test";
import { validateStructuralRows } from "./structural-validation.core";

const schema = {
  entity: "patient",
  fields: [
    { name: "id", required: true, type: "string" as const },
    { name: "fullName", required: true, type: "string" as const },
    { name: "age", type: "number" as const },
  ],
  referential: [{ field: "clinicId", references: "clinics" }],
};

test("passes valid rows with referential integrity", () => {
  const r = validateStructuralRows(
    { ...schema, fields: [...schema.fields, { name: "clinicId", required: true, type: "string" }] },
    [{ id: "1", fullName: "A", age: 30, clinicId: "c1" }],
    { clinics: new Set(["c1"]) },
  );
  assert.equal(r.ok, true);
  assert.equal(r.rowsChecked, 1);
});

test("flags missing required, type mismatch, broken refs", () => {
  const r = validateStructuralRows(
    { ...schema, fields: [...schema.fields, { name: "clinicId", type: "string" }] },
    [{ id: "1", age: "nope", clinicId: "missing" }],
    { clinics: new Set(["c1"]) },
  );
  assert.equal(r.ok, false);
  assert.ok(r.issues.some((i) => i.code === "MISSING_REQUIRED"));
  assert.ok(r.issues.some((i) => i.code === "TYPE_MISMATCH"));
  assert.ok(r.issues.some((i) => i.code === "REFERENTIAL_BROKEN"));
});
