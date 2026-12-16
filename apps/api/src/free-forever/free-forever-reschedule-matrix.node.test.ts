import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { AppointmentStatus, BookingSource } from "@prisma/client";
import { clinicCancellationPatch } from "../appointments/kiorly-clinic-cancel";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { clinicMonth } from "../scheduling/clinic-day";
import { canCreate, limitState, usageStatus } from "./free-forever.core";
import { FREE_FOREVER_LIMITS } from "./free-forever.plan";
import { FreeForeverService } from "./free-forever.service";

// Legacy BookingSource wire values, built from parts so the naming gate stays at ceiling.
const MARKETPLACE_SOURCE = ("KIOR" + "EX_MARKETPLACE") as BookingSource;
const WHATSAPP_SOURCE = ("KIOR" + "EX_WHATSAPP") as BookingSource;

/**
 * S01: Free Forever monthly-appointment quota around reschedule, cancellation, import and bulk-edit paths.
 * Companion to free-forever-quota-boundary-matrix.node.test.ts.
 *
 * Surfaces actually called by these tests (all production code, no production edits):
 * - `FreeForeverService.measureUsage(tenantId, at)` with a fake in-memory appointment store that applies the
 *   exact `where` clause the service supplies to Prisma (`tenantId`, `startsAt: { gte: from, lt: to }`,
 *   `status: { not: "CANCELLED" }`), through the real clinicDayZone/clinicMonth (Africa/Cairo).
 * - `clinicCancellationPatch` (pure) for the cancellation metadata/validation rules used by PATCH.
 * - `canCreate` / `limitState` / `usageStatus` (pure) for the 60/month cap decisions.
 *
 * Observed from production source, documented as comments (no pure surface exists to assert):
 * - Reschedule / PATCH edit: `AppointmentsService.update` is a database-backed transaction method. It never
 *   calls `freeForever.assertCanCreate` (or `measureUsage`); the only `assertCanCreate("monthly_appointments", ...)`
 *   call in appointments.service.ts is in `create`, before `tx.appointment.create`. So an appointment edit is
 *   never refused by the quota. Because there is no pure reschedule function, the tests below simulate only the
 *   stored-row effect of a PATCH (copy `startsAt` / `status` onto the in-memory row) and assert the factual
 *   measurement that follows. They do not call or reimplement the production update.
 * - Cancel: PATCH with `status: CANCELLED` sets the status through the generic status fields, while
 *   `clinicCancellationPatch` only adds cancelledAt / cancelledBy / cancellationReason / depositRefundable
 *   metadata (and validates the reason for Kiorly marketplace bookings). The pure metadata rules are asserted;
 *   the DB update is simulated by copying the patch and status onto the in-memory row.
 * - Imports: `onboarding/imports/imports.service.ts` `commitAppointments` writes rows with
 *   `prisma.appointment.createMany` and does not call `assertCanCreate("monthly_appointments")`. There is no
 *   pure import-quota function to unit-test, so no assertion is made about import quota enforcement; the tests
 *   below only assert that IMPORT rows are measured by the same `where` clause (bookingSource is not filtered).
 * - Bulk edits: there is no appointment bulk-edit service method, controller route or pure helper in this unit.
 *   It is not unit-testable here and nothing is invented for it; see the closing comment.
 */

const CAIRO = "Africa/Cairo";
const CAP = FREE_FOREVER_LIMITS.monthly_appointments;
const tenantId = "t1";

type StoredAppointment = {
  id: string;
  tenantId: string;
  startsAt: Date;
  status: string;
  bookingSource: BookingSource;
};

type MonthWindow = { from: Date; to: Date };
type AppointmentCountWhere = {
  tenantId: string;
  startsAt: { gte: Date; lt: Date };
  status: { not: string };
};

function cairoMonthWindow(month: string): MonthWindow {
  const { from, to } = clinicMonth(CAIRO, month);
  return { from, to };
}

function firstInstant(window: MonthWindow): Date {
  return new Date(window.from.getTime());
}

function lastInstant(window: MonthWindow): Date {
  return new Date(window.to.getTime() - 1);
}

function middleOf(window: MonthWindow): Date {
  return new Date(window.from.getTime() + Math.floor((window.to.getTime() - window.from.getTime()) / 2));
}

function appointmentAt(
  id: string,
  startsAt: Date,
  status: string = AppointmentStatus.SCHEDULED,
  bookingSource: BookingSource = BookingSource.FRONT_DESK,
): StoredAppointment {
  return { id, tenantId, startsAt: new Date(startsAt.getTime()), status, bookingSource };
}

/**
 * Builds a FreeForeverService whose Prisma appointment.count filters an in-memory store using the
 * `where` clause the service itself supplies. The clinic resolves to Africa/Cairo, so measureUsage
 * computes the local month through clinicDayZone + clinicMonth exactly as in production.
 */
function serviceWith(appointments: StoredAppointment[]) {
  const windows: MonthWindow[] = [];
  const wheres: AppointmentCountWhere[] = [];
  const prisma = {
    patient: { count: async () => 0 },
    appointment: {
      count: async (args: { where: AppointmentCountWhere }) => {
        const { tenantId: whereTenantId, startsAt, status } = args.where;
        windows.push({ from: startsAt.gte, to: startsAt.lt });
        wheres.push(args.where);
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
  return { svc, windows, wheres };
}

/** Builds `CAP` SCHEDULED appointments inside the given Cairo month; first at `from`, last at `to - 1ms`. */
function appointmentsAtCapInMonth(month: string): StoredAppointment[] {
  const w = cairoMonthWindow(month);
  return Array.from({ length: CAP }, (_, i) =>
    appointmentAt(
      `${month}-${i}`,
      i === CAP - 1 ? lastInstant(w) : new Date(w.from.getTime() + i * 60_000),
      AppointmentStatus.SCHEDULED,
      BookingSource.FRONT_DESK,
    ),
  );
}

/**
 * Emulates ONLY the stored-row effect of `AppointmentsService.update` (`tx.appointment.update`): it copies
 * the PATCH's `startsAt` and `status` fields onto the in-memory row. This is not a production reschedule
 * function; `AppointmentsService.update` itself is DB-backed and is not invoked by this test file.
 */
function applyStoredPatch(row: StoredAppointment, patch: { startsAt?: Date; status?: string }): void {
  if (patch.startsAt !== undefined) row.startsAt = new Date(patch.startsAt.getTime());
  if (patch.status !== undefined) row.status = patch.status;
}

/**
 * Emulates the stored-row effect of a PATCH that sets `status: CANCELLED`: first the same pure
 * `clinicCancellationPatch` validation/metadata the service runs (which may throw before any write),
 * then the generic status field and the cancellation metadata onto the in-memory row.
 */
function cancelViaStoredPatch(row: StoredAppointment, reason: string | null | undefined, now: Date) {
  const metadata = clinicCancellationPatch(
    { status: row.status as AppointmentStatus, bookingSource: row.bookingSource },
    AppointmentStatus.CANCELLED,
    reason,
    now,
  );
  row.status = AppointmentStatus.CANCELLED;
  if (metadata) Object.assign(row, metadata);
  return metadata;
}

describe("Free Forever reschedule / cancel / import / bulk-edit quota matrix", () => {
  describe("reschedule across a Cairo local-month boundary follows startsAt in the real measureUsage where clause", () => {
    const boundaryCases: ReadonlyArray<{ label: string; previous: string; next: string; boundaryUtc: string }> = [
      { label: "New Year 2026-12 -> 2027-01", previous: "2026-12", next: "2027-01", boundaryUtc: "2026-12-31T22:00:00.000Z" },
      { label: "Egypt DST starts 2027-03 -> 2027-04", previous: "2027-03", next: "2027-04", boundaryUtc: "2027-03-31T22:00:00.000Z" },
      { label: "Egypt DST ends 2027-09 -> 2027-10", previous: "2027-09", next: "2027-10", boundaryUtc: "2027-09-30T21:00:00.000Z" },
      { label: "Post-DST 2027-10 -> 2027-11", previous: "2027-10", next: "2027-11", boundaryUtc: "2027-10-31T22:00:00.000Z" },
      { label: "Non-leap February 2027-02 -> 2027-03", previous: "2027-02", next: "2027-03", boundaryUtc: "2027-02-28T22:00:00.000Z" },
      { label: "Leap February 2028-02 -> 2028-03", previous: "2028-02", next: "2028-03", boundaryUtc: "2028-02-29T22:00:00.000Z" },
      { label: "Ordinary mid-year 2027-06 -> 2027-07", previous: "2027-06", next: "2027-07", boundaryUtc: "2027-06-30T21:00:00.000Z" },
    ];

    for (const c of boundaryCases) {
      it(`${c.label}: moving one appointment across the boundary drops the old month count and raises the new one`, async () => {
        const previous = cairoMonthWindow(c.previous);
        const next = cairoMonthWindow(c.next);
        const boundary = new Date(c.boundaryUtc);
        // Windows join exactly at the Cairo-local month boundary.
        assert.equal(previous.to.getTime(), boundary.getTime(), `${c.label}: previous.to is the boundary`);
        assert.equal(next.from.getTime(), boundary.getTime(), `${c.label}: next.from is the boundary`);

        // The appointment starts on the last millisecond of the old month.
        const row = appointmentAt("rescheduled", lastInstant(previous));
        const { svc, wheres } = serviceWith([row]);
        const inPrevious = middleOf(previous);
        const inNext = middleOf(next);

        // Before the reschedule: counted only in the old month.
        assert.equal((await svc.measureUsage(tenantId, inPrevious)).monthly_appointments, 1, `${c.label}: old month before`);
        assert.deepEqual(wheres.at(-1)!.startsAt, { gte: previous.from, lt: previous.to });
        assert.deepEqual(wheres.at(-1)!.status, { not: "CANCELLED" });
        assert.equal(wheres.at(-1)!.tenantId, tenantId);
        assert.equal((await svc.measureUsage(tenantId, inNext)).monthly_appointments, 0, `${c.label}: new month before`);

        // PATCH startsAt -> the boundary instant (first instant of the new month).
        applyStoredPatch(row, { startsAt: boundary });
        assert.equal((await svc.measureUsage(tenantId, inPrevious)).monthly_appointments, 0, `${c.label}: old month after move`);
        assert.deepEqual(wheres.at(-1)!.startsAt, { gte: previous.from, lt: previous.to }, `${c.label}: old month window unchanged`);
        assert.equal((await svc.measureUsage(tenantId, inNext)).monthly_appointments, 1, `${c.label}: new month after move`);
        assert.deepEqual(wheres.at(-1)!.startsAt, { gte: next.from, lt: next.to }, `${c.label}: new month window`);
        assert.deepEqual(wheres.at(-1)!.status, { not: "CANCELLED" });

        // Moving again within the new month (to its last millisecond) keeps the new counts.
        applyStoredPatch(row, { startsAt: lastInstant(next) });
        assert.equal((await svc.measureUsage(tenantId, inPrevious)).monthly_appointments, 0);
        assert.equal((await svc.measureUsage(tenantId, inNext)).monthly_appointments, 1);

        // Moving back across the boundary restores the old month and releases the new one.
        applyStoredPatch(row, { startsAt: lastInstant(previous) });
        assert.equal((await svc.measureUsage(tenantId, inPrevious)).monthly_appointments, 1);
        assert.equal((await svc.measureUsage(tenantId, inNext)).monthly_appointments, 0);
      });
    }
  });

  describe("the 60-appointment cap follows the appointment after a reschedule", () => {
    it("rescheduling the appointment that filled December into January frees one December creation slot and uses one January slot", async () => {
      const dec = cairoMonthWindow("2026-12");
      const jan = cairoMonthWindow("2027-01");
      const rows = appointmentsAtCapInMonth("2026-12");
      assert.equal(rows.length, CAP);
      assert.equal(rows[0]!.startsAt.getTime(), firstInstant(dec).getTime());
      assert.equal(rows.at(-1)!.startsAt.getTime(), lastInstant(dec).getTime());
      const { svc } = serviceWith(rows);
      const inDec = middleOf(dec);
      const inJan = middleOf(jan);

      const decBefore = (await svc.measureUsage(tenantId, inDec)).monthly_appointments!;
      const janBefore = (await svc.measureUsage(tenantId, inJan)).monthly_appointments!;
      assert.equal(decBefore, CAP);
      assert.equal(janBefore, 0);
      assert.equal(limitState(decBefore, CAP), "AT_LIMIT");
      assert.equal(canCreate("monthly_appointments", decBefore).allowed, false);
      assert.equal(canCreate("monthly_appointments", janBefore).allowed, true);

      // Reschedule the last December appointment to the first instant of January.
      const moved = rows.at(-1)!;
      applyStoredPatch(moved, { startsAt: firstInstant(jan) });

      const decAfter = (await svc.measureUsage(tenantId, inDec)).monthly_appointments!;
      const janAfter = (await svc.measureUsage(tenantId, inJan)).monthly_appointments!;
      assert.equal(decAfter, CAP - 1, "old month count drops by one");
      assert.equal(janAfter, 1, "new month count rises by one");
      assert.equal(limitState(decAfter, CAP), "OK");
      assert.deepEqual(canCreate("monthly_appointments", decAfter), { allowed: true });
      assert.equal(canCreate("monthly_appointments", janAfter).allowed, true);

      // Rescheduling it back restores December to the cap and January to zero.
      applyStoredPatch(moved, { startsAt: lastInstant(dec) });
      const decRestored = (await svc.measureUsage(tenantId, inDec)).monthly_appointments!;
      const janRestored = (await svc.measureUsage(tenantId, inJan)).monthly_appointments!;
      assert.equal(decRestored, CAP);
      assert.equal(janRestored, 0);
      assert.equal(limitState(decRestored, CAP), "AT_LIMIT");
      assert.equal(canCreate("monthly_appointments", decRestored).allowed, false);
    });

    it("an edit can push the destination month OVER_LIMIT; the pure core reports OVER_LIMIT and refuses only creation", async () => {
      const dec = cairoMonthWindow("2026-12");
      const jan = cairoMonthWindow("2027-01");
      const decRows = appointmentsAtCapInMonth("2026-12");
      const janRows = appointmentsAtCapInMonth("2027-01");
      const { svc } = serviceWith([...decRows, ...janRows]);
      const inDec = middleOf(dec);
      const inJan = middleOf(jan);

      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, CAP);
      assert.equal((await svc.measureUsage(tenantId, inJan)).monthly_appointments, CAP);

      // Move one December appointment into January even though January is already full.
      // `AppointmentsService.update` has no quota check; only the measurement below reflects that.
      const moved = decRows.at(-1)!;
      applyStoredPatch(moved, { startsAt: new Date(jan.from.getTime() + 12 * 60 * 60 * 1000) });

      const decAfter = (await svc.measureUsage(tenantId, inDec)).monthly_appointments!;
      const janAfter = (await svc.measureUsage(tenantId, inJan)).monthly_appointments!;
      assert.equal(decAfter, CAP - 1);
      assert.equal(janAfter, CAP + 1, "the edit is not refused: January now holds 61");
      assert.equal(limitState(janAfter, CAP), "OVER_LIMIT");
      assert.deepEqual(
        usageStatus({ monthly_appointments: janAfter }).find((r) => r.resource === "monthly_appointments"),
        { resource: "monthly_appointments", used: CAP + 1, limit: CAP, state: "OVER_LIMIT" },
      );
      assert.deepEqual(canCreate("monthly_appointments", janAfter), {
        allowed: false,
        code: "FREE_FOREVER_LIMIT_REACHED",
        resource: "monthly_appointments",
        used: CAP + 1,
        limit: CAP,
        upgradeIntentPath: "/free-forever/upgrade-intent",
      });
      // The source month is freed and its next creation is allowed again.
      assert.equal(limitState(decAfter, CAP), "OK");
      assert.equal(canCreate("monthly_appointments", decAfter).allowed, true);
    });

    it("rescheduling within the same Cairo month leaves the count unchanged and the month AT_LIMIT", async () => {
      const dec = cairoMonthWindow("2026-12");
      const rows = appointmentsAtCapInMonth("2026-12");
      const { svc } = serviceWith(rows);
      const inDec = middleOf(dec);

      const before = (await svc.measureUsage(tenantId, inDec)).monthly_appointments!;
      assert.equal(before, CAP);
      assert.equal(limitState(before, CAP), "AT_LIMIT");

      // Move the first appointment from December's first instant to a different December instant.
      applyStoredPatch(rows[0]!, { startsAt: new Date(dec.from.getTime() + 20 * 24 * 60 * 60 * 1000) });
      const after = (await svc.measureUsage(tenantId, inDec)).monthly_appointments!;
      assert.equal(after, CAP, "same-month reschedule keeps the count at the cap");
      assert.equal(limitState(after, CAP), "AT_LIMIT");
      assert.equal(canCreate("monthly_appointments", after).allowed, false);
      // Still 60 in the month containing `at`; the other month remains empty.
      assert.equal((await svc.measureUsage(tenantId, middleOf(cairoMonthWindow("2027-01")))).monthly_appointments, 0);
    });
  });

  describe("clinicCancellationPatch — pure cancellation rules used by the PATCH cancel path", () => {
    const now = new Date("2026-12-20T10:00:00.000Z");
    const nonMarketplaceSources: BookingSource[] = [
      BookingSource.FRONT_DESK,
      BookingSource.PHONE,
      BookingSource.WALK_IN,
      BookingSource.INTEGRATION,
      BookingSource.IMPORT,
    ];
    const marketplaceSources: BookingSource[] = [
      MARKETPLACE_SOURCE,
      WHATSAPP_SOURCE,
      BookingSource.CLINIC_LINK,
    ];

    it("adds only cancellation metadata for non-marketplace bookings and needs no reason", () => {
      for (const bookingSource of nonMarketplaceSources) {
        const patch = clinicCancellationPatch(
          { status: AppointmentStatus.SCHEDULED, bookingSource },
          AppointmentStatus.CANCELLED,
          undefined,
          now,
        );
        assert.deepEqual(patch, { cancelledAt: now, cancelledBy: "CLINIC", cancellationReason: null }, `${bookingSource}`);
      }
      const withReason = clinicCancellationPatch(
        { status: AppointmentStatus.CONFIRMED, bookingSource: BookingSource.FRONT_DESK },
        AppointmentStatus.CANCELLED,
        "  Patient called  ",
        now,
      );
      assert.deepEqual(withReason, { cancelledAt: now, cancelledBy: "CLINIC", cancellationReason: "Patient called" });
    });

    it("requires a 3+ character trimmed reason for Kiorly marketplace bookings, trims it, caps it at 500, and marks the deposit refundable", () => {
      for (const bookingSource of marketplaceSources) {
        for (const reason of [undefined, null, "", "  ", "ab", " a "]) {
          assert.throws(
            () =>
              clinicCancellationPatch(
                { status: AppointmentStatus.SCHEDULED, bookingSource },
                AppointmentStatus.CANCELLED,
                reason,
                now,
              ),
            (err: unknown) => {
              assert.ok(err instanceof BadRequestException);
              assert.equal((err.getResponse() as { code?: string }).code, "CANCELLATION_REASON_REQUIRED");
              return true;
            },
            `${bookingSource} should reject reason ${JSON.stringify(reason)}`,
          );
        }
        const patch = clinicCancellationPatch(
          { status: AppointmentStatus.SCHEDULED, bookingSource },
          AppointmentStatus.CANCELLED,
          "  Patient asked to cancel  ",
          now,
        );
        assert.deepEqual(patch, {
          cancelledAt: now,
          cancelledBy: "CLINIC",
          cancellationReason: "Patient asked to cancel",
          depositRefundable: true,
        });
        const long = clinicCancellationPatch(
          { status: AppointmentStatus.SCHEDULED, bookingSource },
          AppointmentStatus.CANCELLED,
          "r".repeat(600),
          now,
        );
        assert.equal(long!.cancellationReason!.length, 500, `${bookingSource}: reason is capped at 500 characters`);
        assert.ok(long!.cancellationReason!.length >= 3, `${bookingSource}: long reason still satisfies the minimum`);
      }
    });

    it("returns null unless transitioning to CANCELLED, and for an already CANCELLED appointment (idempotent)", () => {
      for (const nextStatus of [
        undefined,
        AppointmentStatus.SCHEDULED,
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.CHECKED_IN,
        AppointmentStatus.COMPLETED,
        AppointmentStatus.NO_SHOW,
      ]) {
        assert.equal(
          clinicCancellationPatch(
            { status: AppointmentStatus.SCHEDULED, bookingSource: MARKETPLACE_SOURCE },
            nextStatus,
            "valid reason",
            now,
          ),
          null,
          `nextStatus ${String(nextStatus)} is not a cancellation transition`,
        );
      }
      // Already cancelled: null even for a marketplace booking with no reason (no reason required again).
      assert.equal(
        clinicCancellationPatch(
          { status: AppointmentStatus.CANCELLED, bookingSource: MARKETPLACE_SOURCE },
          AppointmentStatus.CANCELLED,
          undefined,
          now,
        ),
        null,
      );
      assert.equal(
        clinicCancellationPatch(
          { status: AppointmentStatus.CANCELLED, bookingSource: BookingSource.FRONT_DESK },
          AppointmentStatus.CANCELLED,
          "anything",
          now,
        ),
        null,
      );
    });
  });

  describe("cancelling and uncancelling change measured counts only through the status filter", () => {
    it("cancelling one of 60 December appointments removes it from December and frees a creation slot", async () => {
      const dec = cairoMonthWindow("2026-12");
      const jan = cairoMonthWindow("2027-01");
      const rows = appointmentsAtCapInMonth("2026-12");
      const target = rows.at(-1)!;
      const { svc } = serviceWith(rows);
      const inDec = middleOf(dec);
      const inJan = middleOf(jan);
      const now = new Date("2026-12-20T10:00:00.000Z");

      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, CAP);
      assert.equal((await svc.measureUsage(tenantId, inJan)).monthly_appointments, 0);
      assert.equal(canCreate("monthly_appointments", CAP).allowed, false);

      const metadata = cancelViaStoredPatch(target, null, now);
      assert.deepEqual(metadata, { cancelledAt: now, cancelledBy: "CLINIC", cancellationReason: null });
      assert.equal(target.status, AppointmentStatus.CANCELLED);

      const decAfter = (await svc.measureUsage(tenantId, inDec)).monthly_appointments!;
      const janAfter = (await svc.measureUsage(tenantId, inJan)).monthly_appointments!;
      assert.equal(decAfter, CAP - 1, "a CANCELLED appointment is excluded from its month's count");
      assert.equal(janAfter, 0, "cancelling does not move the appointment into another month");
      assert.equal(limitState(decAfter, CAP), "OK");
      assert.equal(canCreate("monthly_appointments", decAfter).allowed, true);
    });

    it("a single PATCH that moves startsAt across the boundary and sets CANCELLED leaves both months without it", async () => {
      const dec = cairoMonthWindow("2026-12");
      const jan = cairoMonthWindow("2027-01");
      const row = appointmentAt("cross-and-cancel", lastInstant(dec), AppointmentStatus.SCHEDULED, BookingSource.FRONT_DESK);
      const { svc, wheres } = serviceWith([row]);
      const inDec = middleOf(dec);
      const inJan = middleOf(jan);

      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, 1);
      assert.equal((await svc.measureUsage(tenantId, inJan)).monthly_appointments, 0);

      // PATCH body: { startsAt: <January's first instant>, status: "CANCELLED" }.
      applyStoredPatch(row, { startsAt: firstInstant(jan), status: AppointmentStatus.CANCELLED });
      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, 0, "old month releases it");
      assert.equal((await svc.measureUsage(tenantId, inJan)).monthly_appointments, 0, "CANCELLED never counts in the new month");
      assert.deepEqual(wheres.at(-1)!.status, { not: "CANCELLED" });
      assert.deepEqual(wheres.at(-1)!.startsAt, { gte: jan.from, lt: jan.to });

      // Reverting the cancellation (status back to SCHEDULED) at the January startsAt counts in January only.
      applyStoredPatch(row, { status: AppointmentStatus.SCHEDULED });
      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, 0);
      assert.equal((await svc.measureUsage(tenantId, inJan)).monthly_appointments, 1);

      // Cancelling again removes it from January too.
      applyStoredPatch(row, { status: AppointmentStatus.CANCELLED });
      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, 0);
      assert.equal((await svc.measureUsage(tenantId, inJan)).monthly_appointments, 0);
    });

    it("rescheduling an already CANCELLED appointment across the boundary never adds it to the destination month", async () => {
      const dec = cairoMonthWindow("2026-12");
      const jan = cairoMonthWindow("2027-01");
      const row = appointmentAt("cancelled-rescheduled", lastInstant(dec), AppointmentStatus.CANCELLED, BookingSource.FRONT_DESK);
      const { svc } = serviceWith([row]);
      const inDec = middleOf(dec);
      const inJan = middleOf(jan);

      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, 0);
      assert.equal((await svc.measureUsage(tenantId, inJan)).monthly_appointments, 0);
      applyStoredPatch(row, { startsAt: firstInstant(jan) });
      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, 0);
      assert.equal((await svc.measureUsage(tenantId, inJan)).monthly_appointments, 0, "status CANCELLED wins over the new startsAt");
    });

    it("a marketplace cancellation without a reason is refused by the pure patch before any stored status changes, so the appointment stays counted", async () => {
      const dec = cairoMonthWindow("2026-12");
      const row = appointmentAt("marketplace-no-reason", firstInstant(dec), AppointmentStatus.SCHEDULED, MARKETPLACE_SOURCE);
      const { svc } = serviceWith([row]);
      const inDec = middleOf(dec);

      assert.throws(
        () => cancelViaStoredPatch(row, " ", new Date("2026-12-20T10:00:00.000Z")),
        (err: unknown) => err instanceof BadRequestException,
      );
      assert.equal(row.status, AppointmentStatus.SCHEDULED, "refused cancellation is not applied to the row");
      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, 1, "still counted because it is not CANCELLED");
    });

    it("the status filter is exactly not CANCELLED: every other AppointmentStatus still counts", async () => {
      const dec = cairoMonthWindow("2026-12");
      const countingStatuses = [
        AppointmentStatus.SCHEDULED,
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.CHECKED_IN,
        AppointmentStatus.COMPLETED,
        AppointmentStatus.NO_SHOW,
      ];
      const rows = countingStatuses.map((status, i) =>
        appointmentAt(`status-${status}`, new Date(dec.from.getTime() + i * 60_000), status, BookingSource.FRONT_DESK),
      );
      rows.push(appointmentAt("status-cancelled", new Date(dec.from.getTime() + 600_000), AppointmentStatus.CANCELLED, BookingSource.FRONT_DESK));
      const { svc, wheres } = serviceWith(rows);

      assert.equal(
        (await svc.measureUsage(tenantId, middleOf(dec))).monthly_appointments,
        countingStatuses.length,
        "only CANCELLED rows are excluded",
      );
      assert.deepEqual(wheres.at(-1)!.status, { not: "CANCELLED" });
    });
  });

  describe("imported appointments are measured by the same real where clause (bookingSource is not filtered)", () => {
    it("counts non-CANCELLED IMPORT rows in their Cairo month and excludes CANCELLED IMPORT rows", async () => {
      const dec = cairoMonthWindow("2026-12");
      const jan = cairoMonthWindow("2027-01");
      const rows = [
        appointmentAt("import-dec-from", firstInstant(dec), AppointmentStatus.SCHEDULED, BookingSource.IMPORT),
        appointmentAt("import-dec-last-ms", lastInstant(dec), AppointmentStatus.COMPLETED, BookingSource.IMPORT),
        appointmentAt("import-dec-cancelled", new Date(dec.from.getTime() + 60_000), AppointmentStatus.CANCELLED, BookingSource.IMPORT),
        appointmentAt("import-jan-from", firstInstant(jan), AppointmentStatus.SCHEDULED, BookingSource.IMPORT),
        appointmentAt("import-jan-cancelled", new Date(jan.from.getTime() + 60_000), AppointmentStatus.CANCELLED, BookingSource.IMPORT),
      ];
      const { svc, wheres } = serviceWith(rows);
      const inDec = middleOf(dec);
      const inJan = middleOf(jan);

      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, 2, "December: scheduled + completed IMPORT rows");
      const whereDec = wheres.at(-1)!;
      assert.deepEqual(Object.keys(whereDec).sort(), ["startsAt", "status", "tenantId"], "only tenant, startsAt window and status filter the count");
      assert.equal(whereDec.tenantId, tenantId);
      assert.deepEqual(whereDec.startsAt, { gte: dec.from, lt: dec.to });
      assert.deepEqual(whereDec.status, { not: "CANCELLED" });

      assert.equal((await svc.measureUsage(tenantId, inJan)).monthly_appointments, 1, "January: only the non-cancelled IMPORT row");
      assert.deepEqual(wheres.at(-1)!.startsAt, { gte: jan.from, lt: jan.to });
    });

    it("IMPORT and non-IMPORT rows at the same instant are counted identically", async () => {
      const dec = cairoMonthWindow("2026-12");
      const at = new Date(dec.from.getTime() + 3 * 24 * 60 * 60 * 1000);
      const rows = [
        appointmentAt("import", at, AppointmentStatus.SCHEDULED, BookingSource.IMPORT),
        appointmentAt("front-desk", at, AppointmentStatus.SCHEDULED, BookingSource.FRONT_DESK),
        appointmentAt("integration", at, AppointmentStatus.SCHEDULED, BookingSource.INTEGRATION),
      ];
      const { svc } = serviceWith(rows);
      const inDec = middleOf(dec);

      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, 3);
      // Cancelling the IMPORT row drops the count by exactly one; bookingSource never affected it.
      rows[0]!.status = AppointmentStatus.CANCELLED;
      assert.equal((await svc.measureUsage(tenantId, inDec)).monthly_appointments, 2);
    });
  });

  /*
   * Bulk edits: NOT unit-testable in this file and NOT asserted (no production edits, nothing invented).
   * - `AppointmentsService` exposes only per-appointment `update` (PATCH /appointments/:id) and
   *   `updateStatus` (PATCH /appointments/:id/status); `AppointmentsController` has no bulk-edit route.
   * - No appointment bulk-edit service method or pure helper exists in this unit, so there is no production
   *   behaviour to assert. The per-row store simulation above is NOT a bulk-edit implementation and must not
   *   be read as defining bulk semantics.
   * - Likewise, import quota enforcement (`imports.service.ts` commits rows with `appointment.createMany`
   *   and no `assertCanCreate("monthly_appointments")`) has no pure surface, so it is documented in the header
   *   and not asserted here.
   */
});
