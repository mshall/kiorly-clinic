/**
 * Depth Master slice C, T03: two patients (marketplace/widget) and reception ask for ONE slot. Real Postgres, real services.
 * Source of truth for an appointment is the Clinic `Appointment` row; a `SlotHold` is a short promise that is also checked on every write path.
 *   - marketplace booking x2 + front desk x2 at the same instant: exactly one live appointment (the three paths used three different locks before this slice)
 *   - a live hold blocks reception (409) unless the receptionist explicitly overrides with allowDoubleBook; the holder then books and is the one appointment
 *   - a lapsed hold never blocks anyone and a re-hold under the same reference is not a false SLOT_TAKEN
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, BillingInterval, Gender, ListingStatus, PlanKey, SubscriptionStatus, UserRole, VerificationStatus } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { AppointmentOutboxService } from "../messaging/appointment-outbox.service";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import { SlotService } from "./slot.service";
import { MarketplaceBookingService } from "../marketplace/marketplace-booking.service";
import { MarketplacePatientIntakeService } from "../marketplace/marketplace-patient-intake.service";
import { SlotHoldService } from "../marketplace/slot-hold.service";
import { MarketplaceAccessService } from "../marketplace/marketplace-access.service";
import { NewPatientService } from "../patients/new-patient.service";
import type { AppointmentsService } from "../appointments/appointments.service";
import { emptyAvailabilityWeek } from "./availability-week-schema";
import type { PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";
import type { JwtUser } from "../auth/jwt-user";
import { buildThKit } from "../telehealth/th-test-kit";
import { SLOT_CHANNEL } from "./slot-channel";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const suffix = `${Date.now()}`;

describe("T03 one slot, marketplace + widget + reception at once", () => {
  let tenantId: string, clinicId: string, physicianId: string, typeId: string, patientId: string;
  let client: PlatformIntegrationPrincipal;
  let admin: JwtUser;
  let nextWeek = 14;

  const stack = () => {
    const p = prisma as unknown as PrismaService;
    const audit = new AuditService(p);
    const outbox = new OutboxEventService(p);
    const slots = new SlotService(p, outbox);
    const access = new MarketplaceAccessService(p);
    const holds = new SlotHoldService(p, slots, access);
    const bookings = new MarketplaceBookingService(p, access, new MarketplacePatientIntakeService(p), {} as AppointmentsService, new ConsentPolicyService(p, audit), audit, outbox, new AppointmentOutboxService(outbox), slots, new NewPatientService(p), new Proxy({}, { get: () => async () => ({ queued: 0 }) }) as never);
    return { holds, bookings, slots, desk: buildThKit(prisma).appointments };
  };

  /** A Monday 08:00 UTC (10:00 or 11:00 Cairo, inside the 09:00-17:00 template) that no earlier test used. */
  const monday = () => {
    const d = new Date(Date.now() + nextWeek++ * 86_400_000);
    while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
    d.setUTCHours(8, 0, 0, 0);
    nextWeek += 7;
    return { startsAt: d.toISOString(), endsAt: new Date(d.getTime() + 30 * 60_000).toISOString() };
  };
  const live = (startsAt: string) => prisma.appointment.count({ where: { tenantId, clinicianId: physicianId, startsAt: new Date(startsAt), status: { not: AppointmentStatus.CANCELLED } } });
  const mkBody = (s: { startsAt: string; endsAt: string }, extra: object = {}) => ({ clinicId, clinicianId: physicianId, typeId, ...s, patient: { phone: "+201011111111", firstNameEn: "Ali", lastNameEn: "Test", gender: Gender.M }, marketplaceConsentGranted: true, remindersConsentGranted: true, ...extra });
  const deskDto = (s: { startsAt: string; endsAt: string }, extra: object = {}) => ({ clinicId, patientId, clinicianId: physicianId, startsAt: s.startsAt, endsAt: s.endsAt, ...extra });

  before(async () => {
    await prisma.$connect();
    client = await prisma.platformIntegrationClient.create({ data: { name: `T03 ${suffix}`, clientKey: `plt_t03_${suffix}`, secretHash: "x", scopes: ["MARKETPLACE"] } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const plan = await prisma.plan.findFirstOrThrow({ where: { key: PlanKey.PRO } });
    tenantId = (await prisma.tenant.create({ data: { name: `T03 ${suffix}`, deploymentCell: "frankfurt", marketId: market.id } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "Branch", nameAr: "فرع", country: "EG", city: "Cairo", addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/t03", timezone: "Africa/Cairo", phone: "201000000041", email: `t03.${suffix}@example.com`, licenseNumber: "EG-T03", defaultCurrency: "EGP", marketplaceBookingAutoConfirm: true } })).id;
    await prisma.subscription.create({ data: { tenantId, planId: plan.id, status: SubscriptionStatus.ACTIVE, interval: BillingInterval.MONTHLY, clinicianSeats: 1, currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000) } });
    physicianId = (await prisma.user.create({ data: { tenantId, email: `t03.dr.${suffix}@example.com`, passwordHash: bcrypt.hashSync("demo", 10), displayName: "Dr T03", role: UserRole.PHYSICIAN } })).id;
    const adminRow = await prisma.user.create({ data: { tenantId, email: `t03.admin.${suffix}@example.com`, passwordHash: "x", displayName: "Reception T03", role: UserRole.CLINIC_ADMIN } });
    await prisma.clinicAdminScope.create({ data: { tenantId, userId: adminRow.id, clinicId } });
    admin = { userId: adminRow.id, tenantId, email: adminRow.email, role: UserRole.CLINIC_ADMIN, additionalRoles: [], isTenantOwner: false };
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `T03-${suffix}`.slice(0, 20), firstNameEn: "Sara", lastNameEn: "Desk", gender: Gender.F, phone: `+2012${suffix.slice(-8)}` } })).id;
    await prisma.clinicianVerification.create({ data: { userId: physicianId, tenantId, status: VerificationStatus.VERIFIED, specialty: "GENERAL_MEDICINE", verifiedSpecialty: "GENERAL_MEDICINE", syndicateNumber: "SYND-T03", documentKeys: [] } });
    const week = emptyAvailabilityWeek("Africa/Cairo");
    week.days[1]!.slots.push({ start: "09:00", end: "17:00" });
    await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId, clinicId, clinicianId: physicianId, weekJson: week } });
    typeId = (await prisma.appointmentType.create({ data: { tenantId, clinicId, nameEn: "Visit", nameAr: "كشف", durationMinutes: 30, feeAmount: 300, colorHex: "#3b82f6", marketplaceBookable: true, minNoticeMinutes: 0, maxDaysAhead: 90, isActive: true } })).id;
    await prisma.marketplaceListing.create({ data: { tenantId, clinicId, clinicianId: physicianId, status: ListingStatus.LIVE, profileJson: {} } });
  });

  after(async () => {
    for (const q of [() => prisma.slotHold.deleteMany({ where: { tenantId } }), () => prisma.appointment.deleteMany({ where: { tenantId } }), () => prisma.marketplaceListing.deleteMany({ where: { tenantId } }),
      () => prisma.clinicianAvailabilityTemplate.deleteMany({ where: { tenantId } }), () => prisma.appointmentType.deleteMany({ where: { tenantId } }), () => prisma.clinicianVerification.deleteMany({ where: { tenantId } }),
      () => prisma.clinicAdminScope.deleteMany({ where: { tenantId } }), () => prisma.patient.deleteMany({ where: { tenantId } }), () => prisma.user.deleteMany({ where: { tenantId } }),
      () => prisma.subscription.deleteMany({ where: { tenantId } }), () => prisma.clinic.deleteMany({ where: { tenantId } }), () => prisma.tenant.deleteMany({ where: { id: tenantId } }),
      () => prisma.platformIntegrationClient.delete({ where: { id: client.id } })]) await q().catch(() => undefined);
    await prisma.$disconnect();
  });

  it("two marketplace bookings and two reception bookings at the same instant: exactly ONE live appointment, five rounds", async () => {
    const { bookings, desk } = stack();
    for (let round = 0; round < 5; round++) {
      const s = monday();
      const res = await Promise.allSettled([
        bookings.createBooking(client, `T03-${suffix}-${round}-m1`, mkBody(s)),
        bookings.createBooking(client, `T03-${suffix}-${round}-m2`, mkBody(s, { patient: { phone: "+201022222222", firstNameEn: "Mona", lastNameEn: "Other", gender: Gender.F } })),
        desk.create(tenantId, admin, deskDto(s)),
        desk.create(tenantId, admin, deskDto(s)),
      ]);
      assert.equal(await live(s.startsAt), 1, `round ${round}: ${res.map((r) => r.status).join(",")} but ${await live(s.startsAt)} live appointments`);
      assert.equal(res.filter((r) => r.status === "fulfilled").length, 1, `round ${round}: one winner`);
      for (const r of res) if (r.status === "rejected") assert.equal((r.reason as { status?: number }).status ?? 409, 409, String((r.reason as Error).message).slice(0, 100));
    }
  });

  it("a live marketplace hold keeps reception off the slot (409); the holder then books and is the one appointment; reception can still override on purpose", async () => {
    const { holds, bookings, desk } = stack();
    const s = monday();
    const hold = await holds.createHold(client, { clinicId, clinicianId: physicianId, typeId, ...s, externalRef: `T03-${suffix}-H1` });
    await assert.rejects(() => desk.create(tenantId, admin, deskDto(s)), (e: { status?: number }) => e.status === 409);
    assert.equal(await live(s.startsAt), 0);
    const booked = await bookings.createBooking(client, `T03-${suffix}-HB1`, mkBody(s, { holdId: hold.id }));
    assert.ok(booked.appointmentId);
    assert.equal(await live(s.startsAt), 1);
    assert.equal(await prisma.slotHold.count({ where: { tenantId, startsAt: new Date(s.startsAt) } }), 0, "the hold is consumed by the booking");
    // an explicit, audited override still works (existing behaviour of allowDoubleBook)
    const s2 = monday();
    await holds.createHold(client, { clinicId, clinicianId: physicianId, typeId, ...s2, externalRef: `T03-${suffix}-H2` });
    await desk.create(tenantId, admin, deskDto(s2, { allowDoubleBook: true }));
    assert.equal(await live(s2.startsAt), 1);
  });

  it("the slot list agrees with the writes: a held or booked slot is not offered to the next marketplace patient, and the loser is told the nearest alternatives", async () => {
    const { holds, slots } = stack();
    const s = monday();
    await holds.createHold(client, { clinicId, clinicianId: physicianId, typeId, ...s, externalRef: `T03-${suffix}-L1` });
    const day = await slots.getSlots({ tenantId, clinicId, clinicianId: physicianId, typeId, from: new Date(Date.parse(s.startsAt) - 3600_000), to: new Date(Date.parse(s.endsAt) + 3600_000), channel: SLOT_CHANNEL.MARKETPLACE });
    assert.ok(!day.slots.some((x) => x.startsAt === s.startsAt), "held slot must not be offered");
    const err = await holds.createHold(client, { clinicId, clinicianId: physicianId, typeId, ...s, externalRef: `T03-${suffix}-L2` }).then(() => null, (e: { getResponse?: () => { code?: string; alternatives?: unknown[] } }) => e.getResponse?.());
    assert.equal(err?.code, "SLOT_TAKEN");
    assert.ok((err?.alternatives?.length ?? 0) >= 1);
  });

  it("a lapsed hold never blocks anyone, and a patient who comes back with the same hold reference after it lapsed gets the slot again (not a false SLOT_TAKEN)", async () => {
    const { holds, desk } = stack();
    const s = monday();
    const ref = `T03-${suffix}-X1`;
    await holds.createHold(client, { clinicId, clinicianId: physicianId, typeId, ...s, externalRef: ref });
    await prisma.slotHold.updateMany({ where: { externalRef: ref }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const again = await holds.createHold(client, { clinicId, clinicianId: physicianId, typeId, ...s, externalRef: ref });
    assert.ok(again.id);
    await prisma.slotHold.updateMany({ where: { externalRef: ref }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await desk.create(tenantId, admin, deskDto(s)); // lapsed hold: reception books normally
    assert.equal(await live(s.startsAt), 1);
  });
});
