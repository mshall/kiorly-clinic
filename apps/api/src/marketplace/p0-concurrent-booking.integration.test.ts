/**
 * P0-11 genuine concurrent booking: N parallel requests for ONE slot against a real Postgres, released together by a barrier
 * (no sleeps). Asserts exactly one winner, every loser carries the documented conflict code, no double booking, no orphaned holds.
 * Paths: marketplace hold, marketplace booking (no hold), hold-then-confirm, and marketplace racing the front desk.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, BillingInterval, Gender, ListingStatus, PlanKey, SubscriptionStatus, UserRole, VerificationStatus } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import type { PrismaService } from "../prisma/prisma.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { AppointmentOutboxService } from "../messaging/appointment-outbox.service";
import { AuditService } from "../audit/audit.service";
import type { AppointmentsService } from "../appointments/appointments.service";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import { SlotService } from "../scheduling/slot.service";
import { MarketplaceBookingService } from "./marketplace-booking.service";
import { NewPatientService } from "../patients/new-patient.service";
import { MarketplacePatientIntakeService } from "./marketplace-patient-intake.service";
import { SlotHoldService } from "./slot-hold.service";
import { MarketplaceAccessService } from "./marketplace-access.service";
import { emptyAvailabilityWeek } from "../scheduling/availability-week-schema";
import type { PlatformIntegrationPrincipal } from "./platform-integration-client.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import { buildThKit } from "../telehealth/th-test-kit";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const N = 12;

/** Barrier: every worker is constructed and parked first, then all are released in the same tick. */
async function raceAll<T>(workers: Array<() => Promise<T>>): Promise<PromiseSettledResult<T>[]> {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  let ready = 0;
  let allParked!: () => void;
  const allReady = new Promise<void>((r) => { allParked = r; });
  const parked = workers.map(async (w) => {
    ready += 1;
    if (ready === workers.length) allParked();
    await gate;
    return w();
  });
  await allReady;
  release();
  return Promise.allSettled(parked);
}
const codeOf = (r: PromiseRejectedResult) => JSON.stringify((r.reason as { getResponse?: () => unknown }).getResponse?.() ?? String(r.reason));

describe("P0-11 concurrent booking (real Postgres, barrier)", () => {
  let tenantId: string, clinicId: string, physicianId: string, typeId: string, deskId: string;
  let client: PlatformIntegrationPrincipal;
  const suffix = `${Date.now()}`;
  const stack = () => {
    const p = prisma as unknown as PrismaService;
    const audit = new AuditService(p);
    const outbox = new OutboxEventService(p);
    const slots = new SlotService(p, outbox);
    const access = new MarketplaceAccessService(p);
    return {
      holds: new SlotHoldService(p, slots, access),
      bookings: new MarketplaceBookingService(p, access, new MarketplacePatientIntakeService(p), {} as AppointmentsService, new ConsentPolicyService(p, audit), audit, outbox, new AppointmentOutboxService(outbox), slots, new NewPatientService(p), { notifyKiorexBooking: async () => ({ queued: 0 }) } as never),
    };
  };
  const monday = (daysOut: number) => {
    const d = new Date(Date.now() + daysOut * 86_400_000);
    while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
    d.setUTCHours(8, 0, 0, 0);
    return { startsAt: d.toISOString(), endsAt: new Date(d.getTime() + 30 * 60_000).toISOString() };
  };
  const bookBody = (s: { startsAt: string; endsAt: string }, n: number, extra: Record<string, unknown> = {}) => ({
    clinicId, clinicianId: physicianId, typeId, ...s,
    patient: { phone: `+2010000${String(n).padStart(5, "0")}`, firstNameEn: "Syn", lastNameEn: `Racer${n}`, gender: Gender.M },
    marketplaceConsentGranted: true, remindersConsentGranted: true, ...extra,
  });
  const active = (s: { startsAt: string }) => prisma.appointment.count({ where: { tenantId, clinicianId: physicianId, startsAt: new Date(s.startsAt), status: { not: AppointmentStatus.CANCELLED } } });

  before(async () => {
    await prisma.$connect();
    client = await prisma.platformIntegrationClient.create({ data: { name: `P0c ${suffix}`, clientKey: `plt_p0c_${suffix}`, secretHash: "x", scopes: ["MARKETPLACE"] } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const plan = await prisma.plan.findFirstOrThrow({ where: { key: PlanKey.PRO } });
    tenantId = (await prisma.tenant.create({ data: { name: `P0c ${suffix}`, deploymentCell: "frankfurt", marketId: market.id } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "Branch", nameAr: "فرع", country: "EG", city: "Cairo", addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/p0c", timezone: "Africa/Cairo", phone: "201000000041", email: `p0c.${suffix}@example.com`, licenseNumber: "EG-P0C", defaultCurrency: "EGP", marketplaceBookingAutoConfirm: true } })).id;
    await prisma.subscription.create({ data: { tenantId, planId: plan.id, status: SubscriptionStatus.ACTIVE, interval: BillingInterval.MONTHLY, clinicianSeats: 1, currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000) } });
    deskId = (await prisma.user.create({ data: { tenantId, email: `p0c.desk.${suffix}@example.com`, passwordHash: bcrypt.hashSync("demo", 10), displayName: "Reception P0c", role: UserRole.RECEPTIONIST } })).id;
    physicianId = (await prisma.user.create({ data: { tenantId, email: `p0c.dr.${suffix}@example.com`, passwordHash: bcrypt.hashSync("demo", 10), displayName: "Dr P0c", role: UserRole.PHYSICIAN } })).id;
    await prisma.clinicianVerification.create({ data: { userId: physicianId, tenantId, status: VerificationStatus.VERIFIED, specialty: "GENERAL_MEDICINE", verifiedSpecialty: "GENERAL_MEDICINE", syndicateNumber: "SYND-P0C", documentKeys: [] } });
    const week = emptyAvailabilityWeek("Africa/Cairo");
    week.days[1]!.slots.push({ start: "09:00", end: "17:00" });
    await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId, clinicId, clinicianId: physicianId, weekJson: week } });
    typeId = (await prisma.appointmentType.create({ data: { tenantId, clinicId, nameEn: "Visit", nameAr: "كشف", durationMinutes: 30, feeAmount: 300, colorHex: "#3b82f6", marketplaceBookable: true, minNoticeMinutes: 0, maxDaysAhead: 90, isActive: true } })).id;
    await prisma.marketplaceListing.create({ data: { tenantId, clinicId, clinicianId: physicianId, status: ListingStatus.LIVE, profileJson: {} } });
  });
  after(async () => {
    for (const m of ["slotHold", "appointment", "marketplaceListing", "clinicianAvailabilityTemplate", "appointmentType", "clinicianVerification", "user", "subscription", "clinic"] as const) {
      await (prisma[m] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }).deleteMany({ where: { tenantId } }).catch(() => undefined);
    }
    await prisma.tenant.deleteMany({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.platformIntegrationClient.delete({ where: { id: client.id } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it(`${N} parallel holds on one slot: one hold row, losers SLOT_TAKEN`, async () => {
    const { holds } = stack();
    const s = monday(14);
    const res = await raceAll(Array.from({ length: N }, (_, i) => () => holds.createHold(client, { clinicId, clinicianId: physicianId, typeId, ...s, externalRef: `H-${suffix}-a${i}` })));
    assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
    for (const r of res) if (r.status === "rejected") assert.match(codeOf(r), /SLOT_TAKEN/);
    assert.equal(await prisma.slotHold.count({ where: { tenantId, startsAt: new Date(s.startsAt) } }), 1, "exactly one hold row, none orphaned");
  });

  it(`${N} parallel bookings (no hold) on one slot: one appointment, losers SLOT_TAKEN, no holds left`, async () => {
    const { bookings } = stack();
    const s = monday(21);
    const res = await raceAll(Array.from({ length: N }, (_, i) => () => bookings.createBooking(client, `KX-${suffix}-b${i}`, bookBody(s, i) as never)));
    assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
    for (const r of res) if (r.status === "rejected") assert.match(codeOf(r), /SLOT_TAKEN/);
    assert.equal(await active(s), 1, "no double booking");
    assert.equal(await prisma.slotHold.count({ where: { tenantId, startsAt: new Date(s.startsAt) } }), 0);
  });

  it(`hold then ${N} parallel confirms (distinct keys): holder wins or exactly one appointment; hold consumed`, async () => {
    const { holds, bookings } = stack();
    const s = monday(28);
    const hold = await holds.createHold(client, { clinicId, clinicianId: physicianId, typeId, ...s, externalRef: `H-${suffix}-c` });
    const res = await raceAll(Array.from({ length: N }, (_, i) => () => bookings.createBooking(client, `KX-${suffix}-c${i}`, bookBody(s, 100 + i, i === 0 ? { holdId: hold.id } : {}) as never)));
    assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
    for (const r of res) if (r.status === "rejected") assert.match(codeOf(r), /SLOT_TAKEN/);
    assert.equal(await active(s), 1);
    assert.equal(await prisma.slotHold.count({ where: { tenantId, startsAt: new Date(s.startsAt), expiresAt: { gt: new Date() } } }), 0, "no live orphaned hold after confirm");
  });

  it("same idempotency key raced N times: one appointment, every caller gets the same id", async () => {
    const { bookings } = stack();
    const s = monday(35);
    const res = await raceAll(Array.from({ length: N }, () => () => bookings.createBooking(client, `KX-${suffix}-same`, bookBody(s, 200) as never)));
    const ok = res.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    assert.ok(ok.length >= 1);
    assert.equal(new Set(ok.map((v) => v.appointmentId)).size, 1);
    assert.equal(await active(s), 1);
    for (const r of res) if (r.status === "rejected") assert.match(codeOf(r), /SLOT_TAKEN|CONFLICT|IDEMPOT/i);
  });

  it("marketplace booking racing front-desk bookings of one slot: one winner overall, losers are 409", async () => {
    const { bookings } = stack();
    const s = monday(42);
    const desk = buildThKit(prisma).appointments;
    const patient = await prisma.patient.create({ data: { tenantId, mrn: `P0C-${suffix}`, firstNameEn: "Desk", lastNameEn: "Syn", phone: "+201099900001", gender: Gender.F } });
    const workers: Array<() => Promise<unknown>> = Array.from({ length: 4 }, (_, i) => () => bookings.createBooking(client, `KX-${suffix}-m${i}`, bookBody(s, 300 + i) as never));
    {
      const jwt = { userId: deskId, tenantId, email: "desk", role: UserRole.RECEPTIONIST, additionalRoles: [], isTenantOwner: false };
      for (let i = 0; i < 4; i += 1) workers.push(() => desk.create(tenantId, jwt as never, { clinicId, patientId: patient.id, clinicianId: physicianId, ...s } as never));
    }
    const res = await raceAll(workers);
    assert.equal(res.filter((r) => r.status === "fulfilled").length, 1, `winners: ${res.filter((r) => r.status === "fulfilled").length}`);
    for (const r of res) if (r.status === "rejected") assert.ok((r.reason as { status?: number }).status === 409 || /SLOT_TAKEN|SLOT_CONFLICT/.test(codeOf(r)), codeOf(r).slice(0, 200));
    assert.equal(await active(s), 1);
  });
});
