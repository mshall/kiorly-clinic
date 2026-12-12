import assert from "node:assert/strict";
import { test } from "node:test";
import { RevenueStatus } from "@prisma/client";
import { positionOf } from "./money-position";

test("billed, collected, outstanding and refunded stay separate; billed = collected + outstanding; a refund is not a negative charge", () => {
  const p = positionOf([
    { status: RevenueStatus.POSTED, netAmount: 400.75 }, { status: RevenueStatus.POSTED, netAmount: 500 }, { status: RevenueStatus.RECEIVABLE, netAmount: 99.25 },
    { status: RevenueStatus.POSTED, netAmount: -100 }, { status: RevenueStatus.POSTED, netAmount: 250, rejectedTransfer: true },
  ], "EGP");
  assert.deepEqual([p.billed, p.collected, p.outstanding, p.refunded, p.netCollected], [1000, 900.75, 99.25, 100, 800.75]);
  assert.equal(p.balanced, true);
});
test("an empty range is zeros, not an error; cents stay exact", () => {
  assert.deepEqual(positionOf([], "EGP"), { currency: "EGP", billed: 0, collected: 0, outstanding: 0, refunded: 0, netCollected: 0, balanced: true, entryCount: 0 });
  assert.equal(positionOf([{ status: RevenueStatus.POSTED, netAmount: 33.33 }, { status: RevenueStatus.POSTED, netAmount: 33.33 }, { status: RevenueStatus.POSTED, netAmount: 33.34 }], "EGP").collected, 100);
});
