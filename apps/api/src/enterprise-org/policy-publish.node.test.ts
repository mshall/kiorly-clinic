import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalJson, policyRequestHash, validateIdempotencyKey } from "./policy-publish.core";

test("canonicalJson is key-order independent", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: 2, c: [1, { z: 1, y: 2 }] } }), canonicalJson({ a: { c: [1, { y: 2, z: 1 }], d: 2 }, b: 1 }));
});

test("policyRequestHash changes with any payload field and ignores key order", () => {
  const base = { kind: "APPROVAL_THRESHOLDS", scopeNodeId: null, rules: { refundAmountMinor: 100, discountPercentThreshold: 5 }, effectiveFrom: "2027-01-01T00:00:00.000Z" };
  assert.equal(policyRequestHash(base), policyRequestHash({ ...base, rules: { discountPercentThreshold: 5, refundAmountMinor: 100 } }));
  assert.notEqual(policyRequestHash(base), policyRequestHash({ ...base, rules: { refundAmountMinor: 101, discountPercentThreshold: 5 } }));
  assert.notEqual(policyRequestHash(base), policyRequestHash({ ...base, scopeNodeId: "n1" }));
  assert.notEqual(policyRequestHash(base), policyRequestHash({ ...base, effectiveFrom: "2027-01-02T00:00:00.000Z" }));
});

test("validateIdempotencyKey: absent is null, bad is invalid", () => {
  assert.equal(validateIdempotencyKey(undefined), null);
  assert.equal(validateIdempotencyKey("  "), null);
  assert.equal(validateIdempotencyKey("short"), "invalid");
  assert.equal(validateIdempotencyKey("has space inside"), "invalid");
  assert.equal(validateIdempotencyKey("a".repeat(201)), "invalid");
  assert.equal(validateIdempotencyKey(" key-12345678 "), "key-12345678");
});
