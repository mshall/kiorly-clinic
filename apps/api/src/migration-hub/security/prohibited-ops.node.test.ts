import assert from "node:assert/strict";
import { test } from "node:test";
import { assertProhibitedOpsRejected, evaluateProhibitedOp, PROHIBITED_OPS_LIST } from "./prohibited-ops.core";

test("rejects password crack and MFA bypass", () => {
  assert.equal(evaluateProhibitedOp({ op: "PASSWORD_CRACK" }).allowed, false);
  assert.equal(evaluateProhibitedOp({ op: "mfa-bypass" }).allowed, false);
});

test("all listed prohibited ops are rejected", () => {
  assert.doesNotThrow(() => assertProhibitedOpsRejected([...PROHIBITED_OPS_LIST]));
});

test("allows non-prohibited lawful export", () => {
  const r = evaluateProhibitedOp({ op: "READ_ONLY_EXPORT" });
  assert.equal(r.allowed, true);
});
