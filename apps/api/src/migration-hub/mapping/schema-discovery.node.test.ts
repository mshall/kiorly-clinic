import assert from "node:assert/strict";
import { test } from "node:test";
import { profileSchema } from "./schema-discovery.core";

test("profiles columns from sample rows", () => {
  const r = profileSchema([
    { fullName: "A", age: 10, active: true },
    { fullName: "B", age: 20, active: false },
    { fullName: null, age: 30, active: true },
  ]);
  assert.equal(r.rowCount, 3);
  const age = r.columns.find((c) => c.name === "age");
  assert.equal(age?.inferredType, "number");
  assert.equal(age?.distinctCount, 3);
  const name = r.columns.find((c) => c.name === "fullName");
  assert.equal(name?.nullCount, 1);
});
