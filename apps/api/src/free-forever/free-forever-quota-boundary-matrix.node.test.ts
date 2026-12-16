import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { clinicMonth } from "../scheduling/clinic-day";
import { canCreate, limitState, usageStatus } from "./free-forever.core";
import { FREE_FOREVER_LIMITS } from "./free-forever.plan";
import { FreeForeverService } from "./free-forever.service";

/**
 * S01: Free Forever monthly-appointment quota around the Cairo local-month boundary.
 *
 * Pure surfaces asserted here:
 * - `clinicMonth(zone, at)` returns the half-open UTC window [from, to) of the clinic-local month.
 * - `canCreate` / `limitState` / `usageStatus` decide the monthly_appointments cap (60) from a count.
 *
 * `FreeForeverService.measureUsage(tenantId, at)` is the only production code that turns that window into
 * the `monthly_appointments` count. It is exercised with a fake in-memory appointment store that applies
 * the exact `where` clause the service passes to Prisma (`tenantId`, `startsAt: { gte: from, lt: to }`,
 * `status: { not: "CANCELLED" }`), so the real query semantics are what determine every count below.
 *
 * Not unit-testable here (no pure surface exists; production code is untouched):
 * - Reschedule: appointment update is a database-backed service method, not a pure function, and it does
 *   not call the Free Forever quota at all (the core rule is "Only creation is ever refused; reads and
 *   edits are never affected"). There is therefore no reschedule pure API to call. The reschedule test
 *   below only asserts the factual effect on measurement: changing an appointment's startsAt across the
 *   local month boundary moves it out of the old month's window and into the new month's window.
 * - Bulk edits: there is no appointment bulk-edit path in this unit, hence no pure function to test.
 * - Imports: `onboarding/imports/imports.service.ts` commits appointment rows with
 *   `appointment.createMany` and does not call `assertCanCreate("monthly_appointments")`; there is no
 *   pure import-quota function to unit-test, so no import assertion is made here.
 */

const CAIRO = "Africa/Cairo";
const CAP = FREE_FOREVER_LIMITS.monthly_appointments;
const tenantId = "t1";

type StoredAppointment = {
  id: string;
  tenantId: string;
  startsAt: Date;
  status: string;
};

type MonthWindow = { from: Date; to: Date };

function cairoMonthWindow(month: string): MonthWindow {
  const { from, to } = clinicMonth(CAIRO, month);
  return { from, to };
}

/**
 * Builds a FreeForeverService whose Prisma appointment.count filters an in-memory store using the
 * `where` clause the service itself supplies. The clinic resolves to Africa/Cairo, so measureUsage
 * computes the local month through clinicDayZone + clinicMonth exactly as in production.
 */
function serviceWith(appointments: StoredAppointment[]) {
  const windows: MonthWindow[] = [];
  const prisma = {
    patient: { count: async () => 0 },
    appointment: {
      count: async (args: {
        where: { tenantId: string; startsAt: { gte: Date; lt: Date }; status: { not: string } };
      }) => {
        const { tenantId: whereTenantId, startsAt, status } = args.where;
        windows.push({ from: startsAt.gte, to: startsAt.lt });
        return appointments.filter(
          (a) =>
            a.tenantId === whereTenantId &&
            a.status !== status.not &&
            a.startsAt.getTime() >= startsAt.gte.getTime() &&
            a.startsAt.getTime() < startsAt.lt.getTime(),
        ).length;
      },
    },
    clinic: {
      count: async () => 1,
      findFirst: async (args: { select?: Record<string, unknown> }) =>
        args?.select?.id ? { id: "c1" } : { timezone: CAIRO },
    },
    tenant: { findFirst: async () => ({ market: { defaultTimezone: CAIRO }, storageBytesUsed: 0n }) },
    user: { count: async () => 0 },
    employee: { findMany: async () => [] },
  };
  const flags = { isEnabled: async () => true, evaluate: async () => ({ effective: false }) };
  const entitlements = new EntitlementsService(prisma as never);
  const svc = new FreeForeverService(prisma as never, flags as never, entitlements);
  return { svc, windows };
}

/** True when an appointment instant falls in the half-open window [from, to). */
function inHalfOpen(at: Date, window: MonthWindow): boolean {
  return at.getTime() >= window.from.getTime() && at.getTime() < window.to.getTime();
}

/** Builds `count` SCHEDULED appointments inside the given Cairo month; the first is at `from`, the last at `to - 1ms`. */
function appointmentsInCairoMonth(month: string, count: number): StoredAppointment[] {
  const w = cairoMonthWindow(month);
  return Array.from({ length: count }, (_, i) => ({
    id: `${month}-${i}`,
    tenantId,
    startsAt: i === count - 1 ? new Date(w.to.getTime() - 1) : new Date(w.from.getTime() + i * 60_000),
    status: "SCHEDULED",
  }));
}

describe("Free Forever monthly appointment quota — local month boundary matrix", () => {
  describe("the quota's local month window is half-open at every Cairo month edge", () => {
    const cases: ReadonlyArray<{ label: string; previous: string; next: string; boundaryUtc: string }> = [
      { label: "New Year 2026-12 -> 2027-01", previous: "2026-12", next: "2027-01", boundaryUtc: "2026-12-31T22:00:00.000Z" },
      { label: "Egypt DST starts 2027-03 -> 2027-04", previous: "2027-03", next: "2027-04", boundaryUtc: "2027-03-31T22:00:00.000Z" },
      { label: "Egypt DST ends 2027-09 -> 2027-10", previous: "2027-09", next: "2027-10", boundaryUtc: "2027-09-30T21:00:00.000Z" },
      { label: "Post-DST 2027-10 -> 2027-11", previous: "2027-10", next: "2027-11", boundaryUtc: "2027-10-31T22:00:00.000Z" },
      { label: "Non-leap February 2027-02 -> 2027-03", previous: "2027-02", next: "2027-03", boundaryUtc: "2027-02-28T22:00:00.000Z" },
      { label: "Leap February 2028-02 -> 2028-03", previous: "2028-02", next: "2028-03", boundaryUtc: "2028-02-29T22:00:00.000Z" },
      { label: "Ordinary mid-year 2027-06 -> 2027-07", previous: "2027-06", next: "2027-07", boundaryUtc: "2027-06-30T21:00:00.000Z" },
    ];

    for (const c of cases) {
      it(`${c.label}: an appointment one millisecond before the edge is in ${c.previous}; at the edge it is in ${c.next}`, () => {
        const previous = cairoMonthWindow(c.previous);
        const next = cairoMonthWindow(c.next);
        const boundary = new Date(c.boundaryUtc);
        const lastMsOfPrevious = new Date(boundary.getTime() - 1);

        // The windows join exactly at the boundary: previous.to === next.from === boundary.
        assert.equal(previous.to.getTime(), boundary.getTime(), `${c.label}: previous.to is the boundary`);
        assert.equal(next.from.getTime(), boundary.getTime(), `${c.label}: next.from is the boundary`);
        assert.equal(previous.to.toISOString(), c.boundaryUtc);
        assert.equal(next.from.toISOString(), c.boundaryUtc);
        assert.ok(previous.from.getTime() < boundary.getTime(), `${c.label}: previous window is non-empty`);

        // [from, to): the last instant of the previous month is inside previous and outside next.
        assert.equal(inHalfOpen(lastMsOfPrevious, previous), true, `${c.label}: to - 1ms belongs to previous`);
        assert.equal(inHalfOpen(lastMsOfPrevious, next), false, `${c.label}: to - 1ms does not belong to next`);
        assert.equal(clinicMonth(CAIRO, lastMsOfPrevious).month, c.previous);

        // [from, to): the boundary instant itself is outside previous and inside next.
        assert.equal(inHalfOpen(boundary, previous), false, `${c.label}: the boundary is excluded from previous`);
        assert.equal(inHalfOpen(boundary, next), true, `${c.label}: the boundary is included in next`);
        assert.equal(clinicMonth(CAIRO, boundary).month, c.next);

        // One millisecond after the boundary is only in next.
        const firstMsAfterBoundary = new Date(boundary.getTime() + 1);
        assert.equal(inHalfOpen(firstMsAfterBoundary, previous), false);
        assert.equal(inHalfOpen(firstMsAfterBoundary, next), true);
        assert.equal(clinicMonth(CAIRO, firstMsAfterBoundary).month, c.next);
      });
    }

    it("the quota boundary is Cairo's local month, not UTC's: 2026-12-31T22:00Z is January in Cairo but still December in UTC", () => {
      const boundary = new Date("2026-12-31T22:00:00.000Z");
      const cairo = clinicMonth(CAIRO, boundary);
      const utc = clinicMonth("UTC", boundary);
      assert.equal(cairo.month, "2027-01");
      assert.equal(cairo.from.toISOString(), "2026-12-31T22:00:00.000Z");
      assert.equal(utc.month, "2026-12");
      assert.equal(utc.to.toISOString(), "2027-01-01T00:00:00.000Z");
      // Under Cairo this instant is already in January; under UTC it would still be counted in December.
      assert.equal(inHalfOpen(boundary, cairoMonthWindow("2027-01")), true);
      assert.equal(inHalfOpen(boundary, cairoMonthWindow("2026-12")), false);
      assert.equal(inHalfOpen(boundary, { from: utc.from, to: utc.to }), true);
    });
  });

  describe("measureUsage counts appointments by startsAt in the half-open Cairo month containing `at`", () => {
    it("puts appointments at the exact window edges in exactly one month and excludes CANCELLED and other tenants", async () => {
      const novLastMs = new Date("2026-11-30T21:59:59.999Z");
      const decFrom = new Date("2026-11-30T22:00:00.000Z");
      const decLastMs = new Date("2026-12-31T21:59:59.999Z");
      const janFrom = new Date("2026-12-31T22:00:00.000Z");
      const janTo = new Date("2027-01-31T22:00:00.000Z");
      const janLastMs = new Date("2027-01-31T21:59:59.999Z");

      const appointments: StoredAppointment[] = [
        { id: "nov-last-ms", tenantId, startsAt: novLastMs, status: "SCHEDULED" },
        { id: "dec-from", tenantId, startsAt: decFrom, status: "SCHEDULED" },
        { id: "dec-last-ms", tenantId, startsAt: decLastMs, status: "SCHEDULED" },
        { id: "dec-last-ms-cancelled", tenantId, startsAt: decLastMs, status: "CANCELLED" },
        { id: "jan-from", tenantId, startsAt: janFrom, status: "SCHEDULED" },
        { id: "jan-from-cancelled", tenantId, startsAt: janFrom, status: "CANCELLED" },
        { id: "jan-last-ms", tenantId, startsAt: janLastMs, status: "SCHEDULED" },
        { id: "other-tenant-at-jan-from", tenantId: "t2", startsAt: janFrom, status: "SCHEDULED" },
      ];
      const { svc, windows } = serviceWith(appointments);

      // November sees only its own last millisecond; the Dec 1 00:00 Cairo instant is outside November.
      const nov = await svc.measureUsage(tenantId, new Date("2026-11-15T12:00:00.000Z"));
      assert.equal(nov.monthly_appointments, 1);
      assert.equal(windows.at(-1)!.to.toISOString(), decFrom.toISOString());

      // December includes its first instant (decFrom) and its last millisecond, excludes Jan 1 00:00 Cairo and CANCELLED.
      const dec = await svc.measureUsage(tenantId, new Date("2026-12-15T12:00:00.000Z"));
      assert.equal(dec.monthly_appointments, 2);
      assert.deepEqual(windows.at(-1), { from: decFrom, to: janFrom });

      // The same December window is chosen when `at` is the last millisecond of the month.
      const decAtEdge = await svc.measureUsage(tenantId, decLastMs);
      assert.equal(decAtEdge.monthly_appointments, 2);
      assert.deepEqual(windows.at(-1), { from: decFrom, to: janFrom });

      // January includes its first instant (the boundary) and its last millisecond; the t2 row is not this tenant's.
      const jan = await svc.measureUsage(tenantId, new Date("2027-01-15T12:00:00.000Z"));
      assert.equal(jan.monthly_appointments, 2);
      assert.deepEqual(windows.at(-1), { from: janFrom, to: janTo });

      // `at` equal to the boundary already selects January, never December.
      const janAtBoundary = await svc.measureUsage(tenantId, janFrom);
      assert.equal(janAtBoundary.monthly_appointments, 2);
      assert.deepEqual(windows.at(-1), { from: janFrom, to: janTo });
    });

    it("uses the exact Cairo UTC bounds for the window handed to the appointment count", async () => {
      const { svc, windows } = serviceWith([]);
      await svc.measureUsage(tenantId, new Date("2026-12-31T21:59:59.999Z"));
      await svc.measureUsage(tenantId, new Date("2026-12-31T22:00:00.000Z"));
      assert.equal(windows[0]!.from.toISOString(), "2026-11-30T22:00:00.000Z");
      assert.equal(windows[0]!.to.toISOString(), "2026-12-31T22:00:00.000Z");
      assert.equal(windows[1]!.from.toISOString(), "2026-12-31T22:00:00.000Z");
      assert.equal(windows[1]!.to.toISOString(), "2027-01-31T22:00:00.000Z");
    });
  });

  describe("the 60-appointment cap follows the Cairo local month", () => {
    it("Free Forever's monthly appointment limit is 60", () => {
      assert.equal(CAP, 60);
    });

    it("a month holding 60 appointments is AT_LIMIT and refuses the next creation; one millisecond later the new Cairo month is empty and allows it", async () => {
      const decLastMs = new Date("2026-12-31T21:59:59.999Z");
      const janFirstMs = new Date("2026-12-31T22:00:00.000Z");
      const { svc } = serviceWith(appointmentsInCairoMonth("2026-12", CAP));

      const decUsage = await svc.measureUsage(tenantId, decLastMs);
      assert.equal(decUsage.monthly_appointments, CAP);
      const decStatus = usageStatus(decUsage).find((r) => r.resource === "monthly_appointments");
      assert.deepEqual(decStatus, { resource: "monthly_appointments", used: CAP, limit: CAP, state: "AT_LIMIT" });
      assert.equal(limitState(decUsage.monthly_appointments!, CAP), "AT_LIMIT");
      assert.deepEqual(canCreate("monthly_appointments", decUsage.monthly_appointments!), {
        allowed: false,
        code: "FREE_FOREVER_LIMIT_REACHED",
        resource: "monthly_appointments",
        used: CAP,
        limit: CAP,
        upgradeIntentPath: "/free-forever/upgrade-intent",
      });

      // One millisecond later it is January 2027 in Cairo, so the same organisation has 0/60 again.
      const janUsage = await svc.measureUsage(tenantId, janFirstMs);
      assert.equal(janUsage.monthly_appointments, 0);
      assert.equal(limitState(janUsage.monthly_appointments!, CAP), "OK");
      assert.deepEqual(canCreate("monthly_appointments", janUsage.monthly_appointments!), { allowed: true });
    });

    it("60 appointments in January fill January (including the boundary instant) but do not count against December", async () => {
      const janAppointments = appointmentsInCairoMonth("2027-01", CAP);
      // The helper places i=0 exactly at January's `from`, which is 2026-12-31T22:00:00.000Z.
      assert.equal(janAppointments[0]!.startsAt.toISOString(), "2026-12-31T22:00:00.000Z");
      assert.equal(janAppointments.at(-1)!.startsAt.toISOString(), "2027-01-31T21:59:59.999Z");
      const { svc } = serviceWith(janAppointments);

      const janAtBoundary = await svc.measureUsage(tenantId, new Date("2026-12-31T22:00:00.000Z"));
      assert.equal(janAtBoundary.monthly_appointments, CAP);
      assert.equal(canCreate("monthly_appointments", janAtBoundary.monthly_appointments!).allowed, false);

      const decAtLastMs = await svc.measureUsage(tenantId, new Date("2026-12-31T21:59:59.999Z"));
      assert.equal(decAtLastMs.monthly_appointments, 0);
      assert.equal(canCreate("monthly_appointments", decAtLastMs.monthly_appointments!).allowed, true);

      // 59 is still under the cap: exactly one more appointment may be created.
      assert.equal(canCreate("monthly_appointments", CAP - 1).allowed, true);
      assert.equal(canCreate("monthly_appointments", CAP - 1, 2).allowed, false);
    });
  });

  describe("rescheduling an appointment across a local month boundary (measurement-level only)", () => {
    it("moving one appointment from December to January releases the old month's count and takes the new one", async () => {
      const appointments = appointmentsInCairoMonth("2026-12", CAP);
      const { svc } = serviceWith(appointments);
      const midDecember = new Date("2026-12-15T12:00:00.000Z");
      const midJanuary = new Date("2027-01-15T12:00:00.000Z");

      assert.equal((await svc.measureUsage(tenantId, midDecember)).monthly_appointments, CAP);
      assert.equal((await svc.measureUsage(tenantId, midJanuary)).monthly_appointments, 0);
      assert.equal(canCreate("monthly_appointments", CAP).allowed, false);

      // No reschedule pure function exists. Simulate the stored effect of a PATCH startsAt that moves the
      // last December appointment (currently at December's `to - 1ms`) to January's first millisecond.
      const moved = appointments[appointments.length - 1]!;
      moved.startsAt = new Date("2026-12-31T22:00:00.000Z");

      const decAfterMove = (await svc.measureUsage(tenantId, midDecember)).monthly_appointments!;
      const janAfterMove = (await svc.measureUsage(tenantId, midJanuary)).monthly_appointments!;
      assert.equal(decAfterMove, CAP - 1);
      assert.equal(janAfterMove, 1);
      assert.equal(limitState(decAfterMove, CAP), "OK");
      assert.equal(canCreate("monthly_appointments", decAfterMove).allowed, true);

      // Moving it back across the boundary restores December to the cap and releases January to 0.
      moved.startsAt = new Date("2026-12-31T21:59:59.999Z");
      assert.equal((await svc.measureUsage(tenantId, midDecember)).monthly_appointments, CAP);
      assert.equal((await svc.measureUsage(tenantId, midJanuary)).monthly_appointments, 0);
    });
  });
});
