import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { workforcePlan } from "@kiorly/engines";
import { attendanceFromShifts, localWindow, registrationsToCredentials, toMinor } from "./nurse-workforce.logic";

describe("nurse workforce logic (pure)", () => {
  it("localWindow uses the clinic zone and Sunday=0", () => {
    // 2026-12-13 is a Sunday; 08:00 UTC is 10:00 in Cairo (UTC+2 in winter).
    const w = localWindow(new Date("2026-12-13T08:00:00Z"), new Date("2026-12-13T09:00:00Z"), "Africa/Cairo");
    assert.deepEqual(w, { day: "2026-12-13", startMin: 600, endMin: 660, weekday: 0 });
  });
  it("a visit crossing local midnight is cut at midnight", () => {
    const w = localWindow(new Date("2026-12-13T21:30:00Z"), new Date("2026-12-13T23:30:00Z"), "Africa/Cairo");
    assert.equal(w.endMin, 24 * 60);
  });
  it("only VERIFIED registrations become valid credentials; pending and rejected do not", () => {
    const c = registrationsToCredentials(
      [
        { id: "a", status: "VERIFIED", registrationNumber: "1", expiresAt: new Date("2027-01-10T00:00:00Z") },
        { id: "b", status: "PENDING", registrationNumber: "2", expiresAt: null },
        { id: "c", status: "REJECTED", registrationNumber: "3", expiresAt: null },
      ],
      "Africa/Cairo",
    );
    assert.deepEqual(c.map((x) => x.status), ["VERIFIED", "UNVERIFIED", "UNVERIFIED"]);
    assert.equal(c[0]!.expiresOn, "2027-01-10");
  });
  it("attendance: worked minutes only from recorded check-in and check-out", () => {
    const a = attendanceFromShifts([
      { nurseId: "n1", durationHours: 8, checkInAt: new Date("2026-12-01T08:00:00Z"), checkOutAt: new Date("2026-12-01T16:30:00Z") },
      { nurseId: "n2", durationHours: 8, checkInAt: null, checkOutAt: new Date("2026-12-01T16:00:00Z") },
    ]);
    assert.deepEqual(a, [
      { staffId: "n1", approvedMinutes: 480, workedMinutes: 510 },
      { staffId: "n2", approvedMinutes: 480, workedMinutes: 0 },
    ]);
  });
  it("the shared payroll engine pays only approved minutes, flags the rest, and never pays out", () => {
    const [n1, n2] = attendanceFromShifts([
      { nurseId: "n1", durationHours: 8, checkInAt: new Date("2026-12-01T08:00:00Z"), checkOutAt: new Date("2026-12-01T16:30:00Z") },
      { nurseId: "n2", durationHours: 8, checkInAt: null, checkOutAt: new Date("2026-12-01T16:00:00Z") },
    ]);
    const d = workforcePlan.payrollDraft([n1!, n2!], { hourlyMinor: toMinor(50), overtimeAfterMinutes: Number.MAX_SAFE_INTEGER, overtimeBps: 15000 });
    assert.equal(d.status, "DRAFT");
    assert.equal(d.executesPayment, false);
    assert.equal(d.filesPayrollTax, false);
    assert.equal(d.lines[0]!.grossMinor, 8 * 5000); // 480 min paid, 30 min beyond shift flagged not paid
    assert.ok(d.lines[0]!.flags.some((f) => f.includes("beyond approved shift")));
    assert.ok(d.lines[1]!.flags.some((f) => f.includes("no recorded attendance")));
  });
  it("toMinor handles decimals and missing values", () => {
    assert.equal(toMinor("12.34"), 1234);
    assert.equal(toMinor(null), 0);
  });
});
