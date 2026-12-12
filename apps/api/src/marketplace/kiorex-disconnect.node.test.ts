import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { summariseDisconnect } from "./kiorex-disconnect.logic";

describe("disconnect summary (T11)", () => {
  it("nothing open: clean, records kept, exports still listed", () => {
    const s = summariseDisconnect({ upcomingMarketplaceAppointments: 0, openCommissionCharges: 0, heldKiorlyPayDeposits: 0, listingsToWithdraw: 0 });
    assert.equal(s.clean, true); assert.deepEqual(s.obligations, []); assert.equal(s.recordsKept, true); assert.ok(s.exports.length >= 2);
  });
  it("lists only what is open, with counts and an action, and never anything personal", () => {
    const s = summariseDisconnect({ upcomingMarketplaceAppointments: 3, openCommissionCharges: 2, heldKiorlyPayDeposits: 0, listingsToWithdraw: 1 });
    assert.equal(s.clean, false);
    assert.deepEqual(s.obligations.map((x) => [x.key, x.count]), [["upcoming_appointments", 3], ["commission_charges", 2], ["listings", 1]]);
    assert.ok(!JSON.stringify(s.obligations).match(/patient|phone|name/i));
  });
  it("negative or fractional counts cannot invent or hide an obligation", () => {
    const s = summariseDisconnect({ upcomingMarketplaceAppointments: -4, openCommissionCharges: 1.9, heldKiorlyPayDeposits: 0, listingsToWithdraw: 0 });
    assert.deepEqual(s.obligations.map((x) => [x.key, x.count]), [["commission_charges", 1]]);
  });
});
