import assert from "node:assert/strict";
import { test } from "node:test";
import { reconcileInventory } from "./inventory-reconciliation.core";

test("matches quantities without inventing expiry", () => {
  const r = reconcileInventory(
    [{ productSku: "A", batchId: "b1", quantity: 10 }],
    [{ productSku: "A", batchId: "b1", quantity: 10 }],
  );
  assert.equal(r.ok, true);
  assert.equal(r.inventedExpiryRejected, false);
});

test("rejects invented expiry on target when source has none", () => {
  const r = reconcileInventory(
    [{ productSku: "A", batchId: "b1", quantity: 5 }],
    [{ productSku: "A", batchId: "b1", quantity: 5, expiryDate: "2030-01-01" }],
  );
  assert.equal(r.ok, false);
  assert.equal(r.inventedExpiryRejected, true);
});

test("allowInventedExpiry option is always rejected", () => {
  const r = reconcileInventory([], [], { allowInventedExpiry: true });
  assert.equal(r.ok, false);
  assert.equal(r.inventedExpiryRejected, true);
});
