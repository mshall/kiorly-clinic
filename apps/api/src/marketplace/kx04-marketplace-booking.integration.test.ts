import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import {
  AppointmentStatus,
  BillingInterval,
  BookingSource,
  Gender,
  ListingStatus,
  PlanKey,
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
import { SlotCapacityService } from "./slot-capacity.service";
import { CONSENT_PURPOSE_MARKETPLACE } from "../compliance/consent-policy.constants";
import { emptyAvailabilityWeek } from "../scheduling/availability-week-schema";
import { SLOT_CHANNEL } from "../scheduling/slot-channel";
import type { PlatformIntegrationPrincipal } from "./platform-integration-client.service";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import { buildThKit } from "../telehealth/th-test-kit";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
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
    { notifyKiorexBooking: async () => ({ queued: 0 }) } as never,
  );
  return { bookings, holds, slots, capacity: new SlotCapacityService(prismaSvc, slots), consent };
}

describe("KX-04 marketplace booking", () => {
  let tenantId: string;
  let clinicId: string;
  let physicianId: string;
  let typeId: string;
  let client: PlatformIntegrationPrincipal;
  let reception: JwtUser;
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
    const desk = await prisma.user.create({
      data: {
        tenantId,
        email: `kx04.desk.${suffix}@example.com`,
        passwordHash: bcrypt.hashSync("demo", 10),
        displayName: "Reception Kx04",
        role: UserRole.RECEPTIONIST,
      },
    });
    reception = { userId: desk.id, tenantId, email: desk.email, role: UserRole.RECEPTIONIST, additionalRoles: [], isTenantOwner: false };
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

  it("two parallel holds for one slot: exactly one succeeds, the other is SLOT_TAKEN with alternatives (BK-04)", async () => {
    const { holds } = bookingStack();
    // the template opens Mondays 09:00-17:00 Cairo: take a Monday at least 10 days out
    const monday = new Date(Date.now() + 10 * 86_400_000);
    while (monday.getUTCDay() !== 1) monday.setUTCDate(monday.getUTCDate() + 1);
    monday.setUTCHours(8, 0, 0, 0);
    const start = monday.toISOString();
    const end = new Date(monday.getTime() + 30 * 60_000).toISOString();
    const mk = (n: string) => ({ clinicId, clinicianId: physicianId, typeId, startsAt: start, endsAt: end, externalRef: `HOLD-${suffix}-${n}` });
    const results = await Promise.allSettled([holds.createHold(client, mk("a")), holds.createHold(client, mk("b"))]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    assert.match(JSON.stringify((rejected.reason as { getResponse?: () => unknown }).getResponse?.()), /SLOT_TAKEN/);
    assert.equal(await prisma.slotHold.count({ where: { tenantId, startsAt: new Date(start) } }), 1);
    // a later hold on the now-held slot: SLOT_TAKEN must carry the nearest free slots, not an empty list
    const again = await holds.createHold(client, mk("c")).then(() => null, (e: { getResponse?: () => { alternatives?: unknown[] } }) => e.getResponse?.());
    assert.ok((again?.alternatives?.length ?? 0) >= 1 && (again?.alternatives?.length ?? 0) <= 3, "alternatives expected");
  });

  it("two parallel bookings for one slot: exactly one succeeds", async () => {
    const { bookings } = bookingStack();
    const parallelStart = "2026-08-10T06:00:00.000Z";
    const parallelEnd = "2026-08-10T06:30:00.000Z";
    const slotBody = () => ({ ...body(), startsAt: parallelStart, endsAt: parallelEnd });
    const results = await Promise.allSettled([
      bookings.createBooking(client, `KIOREX-${suffix}-p1`, slotBody()),
      bookings.createBooking(client, `KIOREX-${suffix}-p2`, slotBody()),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected");
    assert.equal(ok.length, 1);
    assert.equal(failed.length, 1);
    const count = await prisma.appointment.count({
      where: {
        tenantId,
        clinicianId: physicianId,
        startsAt: new Date(parallelStart),
        status: { not: AppointmentStatus.CANCELLED },
      },
    });
    assert.equal(count, 1);
  });

  it("retrying the same booking returns the same appointment", async () => {
    const { bookings } = bookingStack();
    const key = `KIOREX-${suffix}-1`;
    const first = await bookings.createBooking(client, key, body());
    const second = await bookings.createBooking(client, key, body());
    assert.equal(first.appointmentId, second.appointmentId);
  });

  /**
   * V4 first connected booking: synthetic marketplace hold → confirm creates a Clinic Appointment;
   * reception list (and a second list = reload) returns the same id/status; marketplace capacity no longer offers that slot.
   */
  it("hold → confirm → reception list sees the same appointment id/status after reload; capacity drops the slot", async () => {
    const { bookings, holds, slots, capacity } = bookingStack();
    const monday = new Date(Date.now() + 21 * 86_400_000);
    while (monday.getUTCDay() !== 1) monday.setUTCDate(monday.getUTCDate() + 1);
    monday.setUTCHours(8, 0, 0, 0);
    const startsAt = monday.toISOString();
    const endsAt = new Date(monday.getTime() + 30 * 60_000).toISOString();
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(monday);
    const openBefore = (await capacity.capacity({ from: day, to: day, clinicId, clinicianId: physicianId })).items[0]?.openSlots ?? 0;

    const hold = await holds.createHold(client, {
      clinicId,
      clinicianId: physicianId,
      typeId,
      startsAt,
      endsAt,
      externalRef: `HOLD-${suffix}-v4`,
    });
    const key = `KIOREX-${suffix}-v4`;
    const booked = await bookings.createBooking(client, key, {
      ...body(),
      startsAt,
      endsAt,
      holdId: hold.id,
    });
    assert.ok(booked.appointmentId);
    assert.equal(booked.status, AppointmentStatus.CONFIRMED);

    const desk = buildThKit(prisma).appointments;
    const page1 = await desk.list(
      tenantId,
      "1",
      "50",
      day,
      day,
      undefined,
      undefined,
      undefined,
      undefined,
      clinicId,
      undefined,
      undefined,
      undefined,
      BookingSource.KIOREX_MARKETPLACE,
      reception,
    );
    const row1 = page1.items.find((a: { id: string }) => a.id === booked.appointmentId);
    assert.ok(row1, "reception list must include the marketplace appointment");
    assert.equal(row1.status, AppointmentStatus.CONFIRMED);
    assert.equal(row1.bookingSource, BookingSource.KIOREX_MARKETPLACE);
    // SoT: Clinic Appointment.externalReference == marketplace idempotency key (Kiorly booking id)
    const sot = await prisma.appointment.findUniqueOrThrow({ where: { id: booked.appointmentId } });
    assert.equal(sot.externalReference, key);
    assert.equal(sot.status, AppointmentStatus.CONFIRMED);

    // reload: second reception list must return the same id and status (Postgres SoT, not a transient hold)
    const page2 = await desk.list(
      tenantId,
      "1",
      "50",
      day,
      day,
      undefined,
      undefined,
      undefined,
      undefined,
      clinicId,
      undefined,
      undefined,
      undefined,
      BookingSource.KIOREX_MARKETPLACE,
      reception,
    );
    const row2 = page2.items.find((a: { id: string }) => a.id === booked.appointmentId);
    assert.ok(row2);
    assert.equal(row2.id, row1.id);
    assert.equal(row2.status, row1.status);

    const offered = await slots.getSlots({
      tenantId,
      clinicId,
      clinicianId: physicianId,
      typeId,
      from: new Date(Date.parse(startsAt) - 3600_000),
      to: new Date(Date.parse(endsAt) + 3600_000),
      channel: SLOT_CHANNEL.MARKETPLACE,
    });
    assert.ok(!offered.slots.some((s) => s.startsAt === startsAt), "booked slot must leave marketplace capacity");
    const openAfter = (await capacity.capacity({ from: day, to: day, clinicId, clinicianId: physicianId })).items[0]?.openSlots ?? 0;
    assert.ok(openAfter <= openBefore, `capacity should not rise after booking (before=${openBefore} after=${openAfter})`);
    if (openBefore > 0) assert.equal(openAfter, openBefore - 1);
  });

  /**
   * J01 / L4 toward reception persistence: a hard-reload equivalent is a *new* AppointmentsService
   * instance (new HTTP request) listing from Postgres — not the in-memory page from the confirm call.
   */
  it("after confirm, a new reception list query (reload-equivalent) still returns the marketplace appointment", async () => {
    const { bookings, holds } = bookingStack();
    const monday = new Date(Date.now() + 28 * 86_400_000);
    while (monday.getUTCDay() !== 1) monday.setUTCDate(monday.getUTCDate() + 1);
    monday.setUTCHours(9, 0, 0, 0);
    const startsAt = monday.toISOString();
    const endsAt = new Date(monday.getTime() + 30 * 60_000).toISOString();
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(monday);
    const hold = await holds.createHold(client, {
      clinicId,
      clinicianId: physicianId,
      typeId,
      startsAt,
      endsAt,
      externalRef: `HOLD-${suffix}-reload`,
    });
    const key = `KIOREX-${suffix}-reload`;
    const booked = await bookings.createBooking(client, key, { ...body(), startsAt, endsAt, holdId: hold.id });
    assert.equal(booked.status, AppointmentStatus.CONFIRMED);

    const sot = await prisma.appointment.findUniqueOrThrow({ where: { id: booked.appointmentId } });
    assert.equal(sot.externalReference, key);
    assert.equal(sot.status, AppointmentStatus.CONFIRMED);

    const freshDesk = buildThKit(prisma).appointments;
    const page = await freshDesk.list(
      tenantId,
      "1",
      "50",
      day,
      day,
      undefined,
      undefined,
      undefined,
      undefined,
      clinicId,
      undefined,
      undefined,
      undefined,
      BookingSource.KIOREX_MARKETPLACE,
      reception,
    );
    const row = page.items.find((a: { id: string }) => a.id === booked.appointmentId);
    assert.ok(row, "reload-equivalent list must include the confirmed marketplace appointment");
    assert.equal(row.status, AppointmentStatus.CONFIRMED);
    assert.equal(row.bookingSource, BookingSource.KIOREX_MARKETPLACE);
  });

  it("withdrawing marketplace consent after booking publishes PatientConsentRevoked and require() fails", async () => {
    const { bookings, holds, consent } = bookingStack();
    const monday = new Date(Date.now() + 35 * 86_400_000);
    while (monday.getUTCDay() !== 1) monday.setUTCDate(monday.getUTCDate() + 1);
    monday.setUTCHours(10, 0, 0, 0);
    const startsAt = monday.toISOString();
    const endsAt = new Date(monday.getTime() + 30 * 60_000).toISOString();
    const hold = await holds.createHold(client, {
      clinicId,
      clinicianId: physicianId,
      typeId,
      startsAt,
      endsAt,
      externalRef: `HOLD-${suffix}-consent`,
    });
    const booked = await bookings.createBooking(client, `KIOREX-${suffix}-consent`, { ...body(), startsAt, endsAt, holdId: hold.id });
    const patientId = (await prisma.appointment.findUniqueOrThrow({ where: { id: booked.appointmentId }, select: { patientId: true } })).patientId;
    await consent.require(tenantId, patientId, CONSENT_PURPOSE_MARKETPLACE);
    await consent.capture(tenantId, patientId, CONSENT_PURPOSE_MARKETPLACE, { granted: false, source: "staff" });
    await assert.rejects(
      () => consent.require(tenantId, patientId, CONSENT_PURPOSE_MARKETPLACE),
      (e: { getResponse?: () => { errorCode?: string } }) => e.getResponse?.()?.errorCode === "PATIENT_CONSENT_MARKETPLACE_REQUIRED",
    );
    const revoked = await prisma.outboxEvent.findMany({
      where: { tenantId, type: "PatientConsentRevoked", payload: { path: ["patientId"], equals: patientId } },
    });
    assert.ok(revoked.length >= 1, "withdrawal must publish PatientConsentRevoked");
    assert.equal((revoked[0]!.payload as { purposeCode?: string }).purposeCode, "MARKETPLACE_SHARING");
  });
});