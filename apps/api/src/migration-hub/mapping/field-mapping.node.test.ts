import assert from "node:assert/strict";
import { test } from "node:test";
import { applyDeterministicMapping, suggestFieldMappings } from "./field-mapping.core";

test("maps Pat_Nm → fullName with synonym confidence", () => {
  const r = suggestFieldMappings(["Pat_Nm", "DOB", "mystery"], ["fullName", "dateOfBirth", "phone"]);
  assert.ok(r.suggestions.some((s) => s.sourceField === "Pat_Nm" && s.targetField === "fullName" && s.method === "SYNONYM"));
  assert.ok(r.suggestions.some((s) => s.sourceField === "DOB" && s.targetField === "dateOfBirth"));
  assert.ok(r.unmappedSource.includes("mystery"));
});

test("AI stub never invents target field values", () => {
  const r = suggestFieldMappings(["weird_col"], ["fullName"], { useAiStub: true });
  assert.equal(r.aiStubInvoked, true);
  const stub = r.suggestions.find((s) => s.method === "AI_STUB");
  assert.ok(stub);
  assert.equal(stub!.targetField, "");
  assert.equal(stub!.confidence, 0);
  const applied = applyDeterministicMapping({ weird_col: "secret" }, r.suggestions);
  assert.deepEqual(applied, {});
});
