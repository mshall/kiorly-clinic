/**
 * /vertical/v1 writes on Kiorly Clinic for Nurse and Physio organisations (real Postgres, the Clinic marketplace hold and booking rules):
 *  S01 hold (idempotent on holdRef; a second hold on the same time is 409 SLOT_UNAVAILABLE; home services refused here) and confirm (books the linked patient
 *      once); S03 outcome questionnaire as a form and its submission (digest checked, scored, idempotent); S16 plan acceptance (409 PLAN_CHANGED on a stale
 *      digest, idempotent). A general clinic answers 404 on all of them.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { ListingStatus, PlanKey } from "@prisma/client";
import { DateTime } from "luxon";
import { AuditService } from "../audit/audit.service";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import type { AppointmentsService } from "../appointments/appointments.service";
import { buildKit, buildWorld, cleanup, type World } from "../home-visits/hv-test-kit";
import { MarketplaceAccessService } from "../marketplace/marketplace-access.service";
import { MarketplaceBookingService } from "../marketplace/marketplace-booking.service";
import { MarketplacePatientIntakeService } from "../marketplace/marketplace-patient-intake.service";
import type { PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";
import { SlotHoldService } from "../marketplace/slot-hold.service";
import { AppointmentOutboxService } from "../messaging/appointment-outbox.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { NewPatientService } from "../patients/new-patient.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { emptyAvailabilityWeek } from "../scheduling/availability-week-schema";
import { SlotService } from "../scheduling/slot.service";
import { canonicalJson, VerticalV1Service } from "./vertical-v1.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const code = async (x: Promise<unknown>) => {
  try {
    await x;
    return "OK";
  } catch (e) {
    const r = (e as { getResponse?: () => { code?: string } | string }).getResponse?.();
    return (typeof r === "object" && r?.code) || (e as { status?: number }).status || String(e);
  }
};

describe("/vertical/v1 writes: S01 holds, S03 form submission, S16 plan acceptance (Nurse and Physio only)", () => {
  let physio: World, general: World;
  let v: VerticalV1Service;
  let client: PlatformIntegrationPrincipal;
  let typeId: string;
  let ownMarketId = "";
  const pref = (w: World) => `kxpr_${w.tenantId.slice(-10)}`;
  const slot = DateTime.now().setZone("Africa/Cairo").plus({ weeks: 1 }).startOf("week").set({ hour: 10 });

  before(async () => {
    await prisma.$connect();
    // a private copy of the Egypt market with physiotherapy direct access: never edit the shared EG row (other test files read it in parallel)
    const eg = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const own = await prisma.market.create({
      data: { code: `VW${suffix}`.slice(0, 12), nameEn: `VW ${suffix}`, hostCell: eg.hostCell, defaultCurrency: eg.defaultCurrency, defaultLocale: eg.defaultLocale, defaultTimezone: eg.defaultTimezone, weekendDays: eg.weekendDays as never, enabledLanguages: eg.enabledLanguages as never, defaultPhoneRegion: eg.defaultPhoneRegion, clinicalConfig: { ...((eg.clinicalConfig as object | null) ?? {}), physioDirectAccess: true } },
    });
    ownMarketId = own.id;
    physio = await buildWorld(prisma, `${suffix}wp`, { marketId: own.id });
    general = await buildWorld(prisma, `${suffix}wg`, { plan: PlanKey.ENTERPRISE });
    await prisma.tenantEntitlementOverride.create({ data: { tenantId: physio.tenantId, key: "pack_physio", valueJson: true, reason: "test", createdBy: physio.admin.row.id } });
    for (const w of [physio, general]) await prisma.patientExternalRef.create({ data: { tenantId: w.tenantId, patientId: w.patient.id, system: "kiorly-passport", value: pref(w) } });
    const week = emptyAvailabilityWeek("Africa/Cairo");
    for (const d of Object.values(week.days)) d.slots.push({ start: "09:00", end: "17:00" });
    await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId: physio.tenantId, clinicId: physio.clinicId, clinicianId: physio.clinician.row.id, weekJson: week } });
    const type = await prisma.appointmentType.create({ data: { tenantId: physio.tenantId, clinicId: physio.clinicId, nameEn: "Physio session", nameAr: "جلسة", durationMinutes: 30, feeAmount: 400, marketplaceBookable: true, minNoticeMinutes: 0, maxDaysAhead: 60, isActive: true, serviceLocation: "IN_CLINIC" } });
    typeId = type.id;
    await prisma.marketplaceListing.create({ data: { tenantId: physio.tenantId, clinicId: physio.clinicId, clinicianId: physio.clinician.row.id, status: ListingStatus.LIVE, profileJson: {} } });
    await prisma.clinic.update({ where: { id: physio.clinicId }, data: { marketplaceBookingAutoConfirm: true } });
    client = (await prisma.platformIntegrationClient.create({ data: { name: `VW ${suffix}`, clientKey: `plt_vw_${suffix}`, secretHash: "x", scopes: ["MARKETPLACE"] } })) as unknown as PlatformIntegrationPrincipal;
    const kit = await buildKit(prisma);
    const audit = new AuditService(p);
    const outbox = new OutboxEventService(p);
    const slots = new SlotService(p, outbox);
    const access = new MarketplaceAccessService(p);
    const holds = new SlotHoldService(p, slots, access);
    const bookings = new MarketplaceBookingService(p, access, new MarketplacePatientIntakeService(p), {} as AppointmentsService, new ConsentPolicyService(p, audit), audit, outbox, new AppointmentOutboxService(outbox), slots, new NewPatientService(p), { notifyKiorlyBooking: async () => ({ queued: 0 }) } as never);
    v = new VerticalV1Service(p, slots, audit, kit.flags, holds, bookings, outbox);
  });
  after(async () => {
    await prisma.slotHold.deleteMany({ where: { tenantId: physio.tenantId } }).catch(() => undefined);
    for (const w of [physio, general]) await cleanup(prisma, w.tenantId);
    await prisma.market.delete({ where: { id: ownMarketId } }).catch(() => undefined);
    await prisma.platformIntegrationClient.deleteMany({ where: { clientKey: `plt_vw_${suffix}` } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("S01: hold is idempotent on holdRef; the same time cannot be held twice; confirm books the linked patient exactly once", async () => {
    const body = { holdRef: `hold-${suffix}`, product: "PHYSIO", orgRef: physio.tenantId, clinicianRef: physio.clinician.row.id, serviceRef: typeId, startsAt: slot.toUTC().toISO()!, endsAt: slot.plus({ minutes: 30 }).toUTC().toISO()!, channel: "KIORLY_APP", patientRef: pref(physio) };
    const h = await v.createHold(client, physio.tenantId, body);
    assert.equal(h.status, "HELD");
    assert.equal((await v.createHold(client, physio.tenantId, body)).holdId, h.holdId);
    assert.equal(await code(v.createHold(client, physio.tenantId, { ...body, holdRef: `hold2-${suffix}` })), "SLOT_UNAVAILABLE");
    assert.equal(await code(v.createHold(client, physio.tenantId, { ...body, product: "NURSE", holdRef: `x-${suffix}` })), "PRODUCT_MISMATCH");
    const c1 = await v.confirmHold(client, physio.tenantId, h.holdId);
    assert.equal(c1.status, "CONFIRMED");
    assert.ok(c1.bookingRef);
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: c1.bookingRef! } });
    assert.equal(appt.patientId, physio.patient.id);
    assert.equal((await v.confirmHold(client, physio.tenantId, h.holdId)).bookingRef, c1.bookingRef);
    assert.equal(await prisma.appointment.count({ where: { tenantId: physio.tenantId, startsAt: appt.startsAt, status: { not: "CANCELLED" } } }), 1);
    const home = await prisma.appointmentType.create({ data: { tenantId: physio.tenantId, clinicId: physio.clinicId, nameEn: "Home physio", nameAr: "منزلي", durationMinutes: 30, feeAmount: 500, marketplaceBookable: true, isActive: true, serviceLocation: "HOME" } });
    assert.equal(await code(v.createHold(client, physio.tenantId, { ...body, holdRef: `home-${suffix}`, serviceRef: home.id })), "HOME_ADDRESS_REQUIRED");
    assert.equal(await code(v.createHold(client, general.tenantId, { ...body, orgRef: general.tenantId, holdRef: `g-${suffix}` })), "ORG_NOT_FOUND");
  });

  it("S03: the outcome questionnaire as a form; the submission is digest-checked, scored once and stored as patient-completed", async () => {
    const t = await v.formTemplate(physio.tenantId, "instrument:PSFS");
    assert.equal(t.status, "PUBLISHED");
    assert.equal(t.authoredBy, "PROVIDER");
    assert.ok(t.fields.some((f) => f.id === "activities_1_rating"));
    assert.equal(await code(v.formTemplate(physio.tenantId, "instrument:GCS")), "TEMPLATE_NOT_FOUND", "clinician-only scales are not patient forms");
    const answers = { activities_1_name: "Stairs", activities_1_rating: 4, activities_2_name: "Lifting", activities_2_rating: 6 };
    const sha = createHash("sha256").update(canonicalJson(answers)).digest("hex");
    const sub = { submissionId: `sub-${suffix}`, templateRef: "instrument:PSFS", templateVersion: 1, orgRef: physio.tenantId, patientRef: pref(physio), channel: "PATIENT_APP", answers, answersSha256: sha, submittedAt: new Date().toISOString() };
    assert.equal(await code(v.submitForm(physio.tenantId, "instrument:PSFS", { ...sub, answersSha256: "0".repeat(64) })), "ANSWERS_DIGEST_MISMATCH");
    const r = await Promise.all([v.submitForm(physio.tenantId, "instrument:PSFS", sub), v.submitForm(physio.tenantId, "instrument:PSFS", sub)]);
    assert.equal(r[0].answersSha256, sha);
    const scores = await prisma.physioOutcomeScore.findMany({ where: { tenantId: physio.tenantId, completedBy: "PATIENT" } });
    assert.equal(scores.length, 1, "scored once under parallel replays");
    assert.equal(Number(scores[0]!.score), 5);
    assert.equal(await code(v.submitForm(general.tenantId, "instrument:PSFS", { ...sub, orgRef: general.tenantId })), "ORG_NOT_FOUND");
  });

  it("S16: acceptance needs the version and estimate digest the patient read; idempotent; a stale digest is PLAN_CHANGED", async () => {
    const plan = await prisma.physioTreatmentPlan.create({ data: { tenantId: physio.tenantId, patientId: physio.patient.id, clinicianId: physio.clinician.row.id, sessionCount: 6, frequencyPerWeek: 2 } });
    const view = (await v.plans(physio.tenantId, pref(physio))).items.find((x) => x.planRef === plan.id)!;
    const body = { planVersion: view.version, estimateSha256: view.estimateSha256, acceptedAt: new Date().toISOString(), patientRef: pref(physio) };
    assert.equal(await code(v.acceptPlan(physio.tenantId, plan.id, { ...body, estimateSha256: "f".repeat(64) })), "PLAN_CHANGED");
    await Promise.all([v.acceptPlan(physio.tenantId, plan.id, body), v.acceptPlan(physio.tenantId, plan.id, body)]);
    assert.equal(await prisma.verticalPlanAcceptance.count({ where: { planRef: plan.id } }), 1);
    assert.equal(await code(v.acceptPlan(physio.tenantId, plan.id, { ...body, patientRef: undefined })), "PATIENT_REF_REQUIRED");
  });
});
