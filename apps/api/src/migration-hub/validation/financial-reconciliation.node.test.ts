import assert from "node:assert/strict";
import { test } from "node:test";
import { reconcileFinancials } from "./financial-reconciliation.core";

test("passes matching invoice and payment totals", () => {
  const r = reconcileFinancials(
    {
      invoices: [{ currency: "EGP", amountMinor: 10000 }],
      payments: [{ currency: "EGP", amountMinor: 10000 }],
    },
    {
      invoices: [{ currency: "EGP", amountMinor: 10000 }],
      payments: [{ currency: "EGP", amountMinor: 10000 }],
    },
  );
  assert.equal(r.ok, true);
  assert.equal(r.criticalFailures, 0);
});

test("never fabricates — mismatch is a critical failure", () => {
  const r = reconcileFinancials(
    { invoices: [{ currency: "EGP", amountMinor: 5000 }], payments: [] },
    { invoices: [{ currency: "EGP", amountMinor: 0 }], payments: [] },
  );
  assert.equal(r.ok, false);
  assert.ok(r.criticalFailures >= 1);
});

test("rejects non-finite amounts instead of inventing zeros", () => {
  const r = reconcileFinancials(
    { invoices: [{ currency: "EGP", amountMinor: Number.NaN }], payments: [] },
    { invoices: [], payments: [] },
  );
  assert.equal(r.ok, false);
});
