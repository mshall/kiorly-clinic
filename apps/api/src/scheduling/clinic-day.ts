import { DateTime } from "luxon";
import type { PrismaService } from "../prisma/prisma.service";
import { resolveClinicTimezone } from "./clinic-scheduling-timezone";

/**
 * The clinic's calendar day as a UTC window. "Today" belongs to the clinic, not the server: a UTC server
 * would still show yesterday for the first hours after midnight in Cairo.
 * `at` is an instant, or a "YYYY-MM-DD" calendar date already meant in the clinic's zone.
 */
export function clinicDay(zone: string, at: Date | string = new Date()): { start: Date; end: Date; date: string } {
  const read = (z: string) =>
    typeof at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(at)
      ? DateTime.fromISO(at, { zone: z })
      : DateTime.fromJSDate(new Date(at)).setZone(z);
  let day = read(zone);
  if (!day.isValid) day = read("UTC");
  const start = day.startOf("day");
  // The end is the next local midnight, not start + 24h: after a skipped midnight the day opens at 01:00,
  // so `start.plus({ days: 1 })` would keep 01:00 and overlap the next day. Snap to the next day's start.
  const end = start.plus({ days: 1 }).startOf("day");
  return { start: start.toJSDate(), end: end.toJSDate(), date: start.toISODate()! };
}

/**
 * The clinic's calendar month as a half-open UTC window [from, to). The month belongs to the clinic's zone:
 * 2027-01-01 00:30 Africa/Cairo (= 2026-12-31T22:30Z) is January, not December by UTC.
 * `at` is an instant, a "YYYY-MM-DD" date or a "YYYY-MM" month already meant in the clinic's zone.
 */
export function clinicMonth(zone: string, at: Date | string = new Date()): { from: Date; to: Date; month: string } {
  const read = (z: string) => {
    if (typeof at === "string") {
      if (/^\d{4}-\d{2}$/.test(at)) return DateTime.fromFormat(at, "yyyy-MM", { zone: z });
      if (/^\d{4}-\d{2}-\d{2}$/.test(at)) return DateTime.fromISO(at, { zone: z });
    }
    return DateTime.fromJSDate(new Date(at)).setZone(z);
  };
  let point = read(zone);
  if (!point.isValid) point = read("UTC");
  const start = point.startOf("month");
  return { from: start.toJSDate(), to: start.plus({ months: 1 }).toJSDate(), month: start.toFormat("yyyy-MM") };
}

/** The clinic's zone; without a clinic, the organisation's first clinic (then its market default). */
export async function clinicDayZone(prisma: PrismaService, tenantId: string, clinicId?: string): Promise<string> {
  const id = clinicId ?? (await prisma.clinic.findFirst({ where: { tenantId }, orderBy: { createdAt: "asc" }, select: { id: true } }))?.id;
  return resolveClinicTimezone(prisma, tenantId, id ?? "");
}
