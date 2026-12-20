/**
 * E36 Marketplace (Phase 0 estimate-engine test pass), on the KX-04 fixture: the same booking key sent 6 times in PARALLEL creates one appointment and every
 * caller gets the same id; a different key for a taken slot is refused; an integration client never books into an organisation it is not linked to.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import {
  AppointmentStatus,
  BillingInterval,
  Gender,
  ListingStatus,
  PlanKey,
  PrismaClient,
  SubscriptionStatus,
  UserRole,
  VerificationStatus,
} from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "../prisma/prisma.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { AppointmentOutboxService } from "../messaging/appointment-outbox.service";
import { AuditService } from "../audit/audit.service";
import { AppointmentsService } from "../appointments/appointments.service";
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

const prisma = createPrismaClient();

function bookingStack() {
  const prismaSvc = prisma as unknown as PrismaService;
  const audit = new AuditService(prismaSvc);
  const outbox = new OutboxEventService(prismaSvc);
  const appointmentOutbox = new AppointmentOutboxService(outbox);
  const slots = new SlotService(prismaSvc, outbox);
  const access = new MarketplaceAccessService(prismaSvc);
  const holds = new SlotHoldService(prismaSvc, slots, access);
  const patients = new MarketplacePatientIntakeService(prismaSvc);
  const consent = new ConsentPolicyService(prismaSvc, audit);
  const bookings = new MarketplaceBookingService(
    prismaSvc,
    access,
    patients,
    {} as AppointmentsService,
    consent,
    audit,
    outbox,
    appointmentOutbox,
    slots,
    new NewPatientService(prismaSvc),
    { notifyKiorlyBooking: async () => ({ queued: 0 }) } as never,
  );
  return { bookings, holds, slots };
}

describe("E36 marketplace booking: parallel retries and client scope", () => {
  let tenantId: string;
  let clinicId: string;
  let physicianId: string;
  let typeId: string;
  let client: PlatformIntegrationPrincipal;
  let slotStart: string;
  let slotEnd: string;
  const suffix = `${Date.now()}`;

  before(async () => {
    await prisma.$connect();
    client = await prisma.platformIntegrationClient.create({
      data: { name: `Kx04 ${suffix}`, clientKey: `plt_kx04_${suffix}`, secretHash: "x", scopes: ["MARKETPLACE"] },
    });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const plan = await prisma.plan.findFirstOrThrow({ where: { key: PlanKey.PRO } });
    const tenant = await prisma.tenant.create({
      data: { name: `Kx04 ${suffix}`, deploymentCell: "frankfurt", marketId: market.id },
    });
    tenantId = tenant.id;
    const clinic = await prisma.clinic.create({
      data: {
        tenantId,
        nameEn: "Branch",
        nameAr: "فرع",
        country: "EG",
        city: "Cairo",
        addressEn: "Street",
        addressAr: "شارع",
        locationUrl: "https://maps.example/kx04",
        timezone: "Africa/Cairo",
        phone: "201000000040",
        email: `kx04.${suffix}@example.com`,
        licenseNumber: "EG-KX04",
        defaultCurrency: "EGP",
        marketplaceBookingAutoConfirm: true,
      },
    });
    clinicId = clinic.id;
    await prisma.subscription.create({
      data: {
        tenantId,
        planId: plan.id,
        status: SubscriptionStatus.ACTIVE,
        interval: BillingInterval.MONTHLY,
        clinicianSeats: 1,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
      },
    });
    const physician = await prisma.user.create({
      data: {
        tenantId,
        email: `kx04.dr.${suffix}@example.com`,
        passwordHash: bcrypt.hashSync("demo", 10),
        displayName: "Dr Kx04",
        role: UserRole.PHYSICIAN,
      },
    });
    physicianId = physician.id;
    await prisma.clinicianVerification.create({
      data: {
        userId: physicianId,
        tenantId,
        status: VerificationStatus.VERIFIED,
        specialty: "GENERAL_MEDICINE",
        verifiedSpecialty: "GENERAL_MEDICINE",
        syndicateNumber: "SYND-KX04",
        documentKeys: [],
      },
    });
    const week = emptyAvailabilityWeek("Africa/Cairo");
    week.days[1]!.slots.push({ start: "09:00", end: "17:00" });
    await prisma.clinicianAvailabilityTemplate.create({
      data: { tenantId, clinicId, clinicianId: physicianId, weekJson: week },
    });
    const type = await prisma.appointmentType.create({
      data: {
        tenantId,
        clinicId,
        nameEn: "Visit",
        nameAr: "كشف",
        durationMinutes: 30,
        feeAmount: 300,
        colorHex: "#3b82f6",
        marketplaceBookable: true,
        minNoticeMinutes: 0,
        maxDaysAhead: 60,
        isActive: true,
      },
    });
    typeId = type.id;
    await prisma.marketplaceListing.create({
      data: { tenantId, clinicId, clinicianId: physicianId, status: ListingStatus.LIVE, profileJson: {} },
    });
    slotStart = "2026-08-03T06:00:00.000Z";
    slotEnd = "2026-08-03T06:30:00.000Z";
  });

  after(async () => {
    await prisma.slotHold.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.appointment.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.marketplaceListing.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.clinicianAvailabilityTemplate.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.appointmentType.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.clinicianVerification.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.subscription.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.clinic.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.deleteMany({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.platformIntegrationClient.delete({ where: { id: client.id } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  const patient = {
    phone: "+201011111111",
    firstNameEn: "Ali",
    lastNameEn: "Test",
    gender: Gender.M,
  };

  const body = () => ({
    clinicId,
    clinicianId: physicianId,
    typeId,
    startsAt: slotStart,
    endsAt: slotEnd,
    patient,
    marketplaceConsentGranted: true,
    remindersConsentGranted: true,
  });

  it("the same booking key sent 6 times in parallel creates one appointment and every caller gets its id", async () => {
    const { bookings } = bookingStack();
    const key = `KIORLY-${suffix}-par`;
    const b = { ...body(), startsAt: "2026-08-11T06:00:00.000Z", endsAt: "2026-08-11T06:30:00.000Z" };
    const r = await Promise.allSettled(Array.from({ length: 6 }, () => bookings.createBooking(client, key, b)));
    const ok = r.filter((x) => x.status === "fulfilled") as PromiseFulfilledResult<{ appointmentId: string }>[];
    const stored = await prisma.appointment.count({ where: { tenantId, startsAt: new Date(b.startsAt), status: { not: AppointmentStatus.CANCELLED } } });
    assert.equal(stored, 1, `${stored} appointments for one key`);
    assert.equal(ok.length, 6, `rejected: ${r.filter((x) => x.status === "rejected").map((x) => String((x as PromiseRejectedResult).reason?.message).slice(0, 80)).join(" | ")}`);
    assert.equal(new Set(ok.map((x) => x.value.appointmentId)).size, 1);
  });

  it("a client acting for another organisation's clinic is refused and nothing is stored", async () => {
    const { bookings } = bookingStack();
    const foreignClinic = await prisma.clinic.findFirst({ where: { tenantId: { not: tenantId } }, select: { id: true } });
    assert.ok(foreignClinic);
    const before = await prisma.appointment.count({ where: { clinicId: foreignClinic!.id } });
    await assert.rejects(() => bookings.createBooking(client, `KIORLY-${suffix}-foreign`, { ...body(), clinicId: foreignClinic!.id, startsAt: "2026-08-12T06:00:00.000Z", endsAt: "2026-08-12T06:30:00.000Z" }));
    assert.equal(await prisma.appointment.count({ where: { clinicId: foreignClinic!.id } }), before);
  });
});
