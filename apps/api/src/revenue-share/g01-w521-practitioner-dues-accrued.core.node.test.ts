/** G01 S15 FG-05 (W521): the accrued practitioner share for one month, pure rules, hand-computed. No database. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ShareLine, ShareRule } from "./revenue-share-engine";
import { accruedForMonth } from "./g01-w521-practitioner-dues-accrued.core";

const rule = (o: Partial<ShareRule> & { id: string }): ShareRule => ({
  clinicianId: null, clinicId: null, appointmentTypeId: null, revenueCategory: null, payerKey: null, ruleType: "PERCENT", percent: null, fixedAmount: null,
  roomRental: false, priority: 0, createdAt: new Date("2027-01-01T00:00:00Z"), ...o,
});
const line = (id: string, clinicianId: string, net: number, o: Partial<ShareLine> = {}): ShareLine => ({
  id, clinicianId, clinicId: "c1", appointmentTypeId: null, category: "VISIT_FEE", payerKey: "PATIENT", visitKey: o.visitKey ?? id, gross: net, net, ...o,
});

const RULES: ShareRule[] = [
  rule({ id: "a40", clinicianId: "A", percent: 40 }),
  rule({ id: "a50", clinicianId: "A", appointmentTypeId: "proc", percent: 50 }),
  rule({ id: "b-rent", clinicianId: "B", ruleType: "ROOM_RENTAL", fixedAmount: 2000 }),
  rule({ id: "c150", clinicianId: "C", ruleType: "FIXED_PER_VISIT", fixedAmount: 150 }),
];
const LINES: ShareLine[] = [
  line("a1", "A", 500, { visitKey: "va1" }), line("a1r", "A", -100, { visitKey: "va1" }), line("a2", "A", 1000, { visitKey: "va2", appointmentTypeId: "proc" }),
  line("b1", "B", 3000),
  line("c1", "C", 500), line("c2", "C", 400, { visitKey: "vc2" }), line("c2r", "C", -400, { visitKey: "vc2" }),
  line("d1", "D", 200),
];
// A: 40% of (500 - 100) = 160 + 50% of 1000 = 500 -> 660.00 ; B: 3000 kept less 2000 rental -> 1000.00 ; C: one visit with positive net -> 150.00 ; D: no rule, the clinic keeps 200 -> 0

describe("W521 accrued practitioner share (collected basis)", () => {
  it("with nothing on a statement it is the sum of every doctor's live share, in minor units", () => {
    const r = accruedForMonth(LINES, RULES, []);
    assert.equal(r.totalMinor, 181000);
    assert.deepEqual(r.doctors.map((d) => [d.clinicianId, d.liveShareMinor, d.accruedMinor, d.state]), [
      ["A", 66000, 66000, "NOT_ON_STATEMENT"], ["B", 100000, 100000, "NOT_ON_STATEMENT"], ["C", 15000, 15000, "NOT_ON_STATEMENT"], ["D", 0, 0, "NOT_ON_STATEMENT"],
    ]);
    assert.equal(r.unmatchedNetMinor, 20000, "the 200 collected for the doctor with no rule is reported, never invented into a share");
  });

  it("a draft statement does not take a doctor out of the accrued figure; an approved or paid one does", () => {
    const draft = accruedForMonth(LINES, RULES, [{ clinicianId: "A", status: "DRAFT", totalsJson: { doctorShare: 660 } }]);
    assert.equal(draft.totalMinor, 181000);
    assert.equal(draft.doctors.find((d) => d.clinicianId === "A")!.state, "DRAFT");
    const approved = accruedForMonth(LINES, RULES, [{ clinicianId: "A", status: "APPROVED", totalsJson: { doctorShare: 660 } }]);
    assert.equal(approved.totalMinor, 115000);
    assert.equal(approved.doctors.find((d) => d.clinicianId === "A")!.state, "LOCKED_MATCHED");
    const paid = accruedForMonth(LINES, RULES, [{ clinicianId: "A", status: "PAID", totalsJson: { doctorShare: 660 } }, { clinicianId: "B", status: "APPROVED", totalsJson: { doctorShare: 1000 } }]);
    assert.equal(paid.totalMinor, 15000);
  });

  it("collections after the approval count as accrued (the difference only); a locked share above the live one is never netted off other doctors", () => {
    const more = accruedForMonth(LINES, RULES, [{ clinicianId: "A", status: "APPROVED", totalsJson: { doctorShare: 620 } }]);
    const a = more.doctors.find((d) => d.clinicianId === "A")!;
    assert.deepEqual([a.state, a.accruedMinor], ["LOCKED_BEHIND", 4000]);
    assert.equal(more.totalMinor, 100000 + 15000 + 4000);
    const above = accruedForMonth(LINES, RULES, [{ clinicianId: "A", status: "APPROVED", totalsJson: { doctorShare: 700 } }]);
    const a2 = above.doctors.find((d) => d.clinicianId === "A")!;
    assert.deepEqual([a2.state, a2.accruedMinor], ["LOCKED_ABOVE_LIVE", 0]);
    assert.equal(above.lockedAboveLive, 1);
    assert.equal(above.totalMinor, 115000, "no negative amount offsets another doctor");
  });

  it("an unreadable locked share fails closed for that doctor and says so", () => {
    for (const bad of [null, {}, { doctorShare: "660" }, { doctorShare: NaN }]) {
      const r = accruedForMonth(LINES, RULES, [{ clinicianId: "A", status: "APPROVED", totalsJson: bad }]);
      assert.equal(r.doctors.find((d) => d.clinicianId === "A")!.state, "LOCKED_UNREADABLE");
      assert.equal(r.doctors.find((d) => d.clinicianId === "A")!.accruedMinor, 0);
      assert.equal(r.lockedUnreadable, 1);
      assert.equal(r.totalMinor, 115000);
    }
  });

  it("a doctor whose refunds exceed collections accrues nothing, never a negative", () => {
    const r = accruedForMonth([line("x1", "A", 100), line("x2", "A", -300)], RULES, []);
    assert.equal(r.doctors[0].liveShareMinor, -8000);
    assert.equal(r.doctors[0].accruedMinor, 0);
    assert.equal(r.totalMinor, 0);
  });

  it("a doctor with a locked statement and no lines this month still appears and accrues nothing", () => {
    const r = accruedForMonth([], RULES, [{ clinicianId: "Z", status: "PAID", totalsJson: { doctorShare: 50 } }]);
    assert.deepEqual(r.doctors.map((d) => [d.clinicianId, d.accruedMinor, d.state]), [["Z", 0, "LOCKED_ABOVE_LIVE"]]);
  });

  it("no lines and no statements is a real zero with no doctors", () => {
    assert.deepEqual(accruedForMonth([], RULES, []), { totalMinor: 0, doctors: [], unmatchedNetMinor: 0, lockedAboveLive: 0, lockedUnreadable: 0 });
  });
});
