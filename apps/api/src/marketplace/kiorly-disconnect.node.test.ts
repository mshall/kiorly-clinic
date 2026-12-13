import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { disconnectSummaryCsv, summariseDisconnect } from "./kiorly-disconnect.logic";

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

describe("disconnect export", () => {
  const at = new Date("2026-12-12T10:00:00Z");
  it("is a CSV with one row per open obligation, or one explicit row when nothing is open", () => {
    const some = disconnectSummaryCsv(summariseDisconnect({ upcomingMarketplaceAppointments: 2, openCommissionCharges: 1, heldKiorlyPayDeposits: 0, listingsToWithdraw: 0 }), at);
    assert.equal(some.trim().split("\r\n").length, 3); assert.match(some, /upcoming_appointments,2,keep_or_reschedule/);
    const none = disconnectSummaryCsv(summariseDisconnect({ upcomingMarketplaceAppointments: 0, openCommissionCharges: 0, heldKiorlyPayDeposits: 0, listingsToWithdraw: 0 }), at);
    assert.match(none, /none,0,nothing_open/);
  });
});
