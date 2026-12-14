import assert from "node:assert/strict";
import { test } from "node:test";
import { assertNoInventedValues, previewTransform } from "./transform-preview.core";

test("dry-run maps present values and nulls missing with warnings", () => {
  const mappings = [
    { sourceColumn: "Pat_Nm", targetField: "fullName" },
    { sourceColumn: "DOB", targetField: "dateOfBirth" },
    { sourceColumn: "allergy", targetField: "allergyNote" },
  ];
  const source = [
    { Pat_Nm: "DEMO Patient A", DOB: "1990-01-01", allergy: "" },
    { Pat_Nm: "DEMO Patient B" },
  ];
  const preview = previewTransform(source, mappings, {
    allTargetFields: ["fullName", "dateOfBirth", "allergyNote", "nationalId"],
  });
  assert.equal(preview.rowCount, 2);
  assert.equal(preview.rows[0].fullName, "DEMO Patient A");
  assert.equal(preview.rows[0].allergyNote, null);
  assert.equal(preview.rows[1].dateOfBirth, null);
  assert.equal(preview.rows[0].nationalId, null);
  assert.ok(preview.warnings.some((w) => w.code === "EMPTY_VALUE" && w.targetField === "allergyNote"));
  assert.ok(preview.warnings.some((w) => w.code === "SOURCE_NOT_IN_ROW" && w.targetField === "dateOfBirth"));
  assert.ok(preview.warnings.some((w) => w.code === "UNMAPPED_TARGET" && w.targetField === "nationalId"));
  assert.doesNotThrow(() => assertNoInventedValues(source, mappings, preview));
});

test("never invents PHI when source empty", () => {
  const mappings = [{ sourceColumn: "nid", targetField: "nationalId" }];
  const source = [{ nid: "" }, {}];
  const preview = previewTransform(source, mappings);
  assert.equal(preview.rows[0].nationalId, null);
  assert.equal(preview.rows[1].nationalId, null);
  assert.ok(preview.warnings.every((w) => w.code === "EMPTY_VALUE" || w.code === "SOURCE_NOT_IN_ROW"));
});
