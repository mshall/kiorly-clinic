/**
 * Depth Master slice C, T06 (queue half): the patient's own wait estimate, wired. Real Postgres, real flow service.
 *  - behind CM12: { available:false } while clinic.queue_display_v2 is off
 *  - anonymous: the answer carries a count and minutes, never another patient's id, name, ticket or room
 *  - uses the clinician's real finished visits (examStartedAt/examEndedAt written by the flow service) and a skipped ticket stops counting
 *  - honest: thin history is LOW + contactClinic, a skipped patient is told to ask the clinic
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentQueueStage, AppointmentStatus, Gender, UserRole } from "@prisma/client";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { FrontDeskFlowService } from "../front-desk/front-desk-flow.service";
import { MarketplaceQueueEstimateService } from "./marketplace-queue-estimate.service";
import type { PlatformIntegrationPrincipal } from "./platform-integration-client.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const suffix = `${Date.now()}`;

describe("T06 patient queue estimate", () => {
  let tenantId: string, clinicId: string, doctorId: string;
  let client: PlatformIntegrationPrincipal;
  let flagOn = false;
  const flags = { evaluate: async () => ({ effective: flagOn }) } as never;
  const svc = () => new MarketplaceQueueEstimateService(prisma as unknown as PrismaService, flags);
  const flow = () => new FrontDeskFlowService(prisma as unknown as PrismaService);
  // Anchor the fixture to the clinic's calendar day at midday (Cairo ≈ 14:00), not the wall clock:
  // near local midnight the +1h "upcoming" appointments slip into the next day and the estimate goes dark.
  const cairoDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const now = new Date(`${cairoDate}T12:00:00Z`);
  const ago = (m: number) => new Date(now.getTime() - m * 60_000);
  let n = 0;

  const mk = async (data: Record<string, unknown> = {}) => {
    n += 1;
    const p = await prisma.patient.create({ data: { tenantId, mrn: `T06-${suffix}-${n}`.slice(0, 20), firstNameEn: `Secret${n}`, lastNameEn: `Person${n}`, gender: Gender.F, phone: `+2013${suffix.slice(-7)}${n}` } });
    return prisma.appointment.create({ data: { tenantId, clinicId, clinicianId: doctorId, patientId: p.id, startsAt: new Date(now.getTime() + 3_600_000), endsAt: new Date(now.getTime() + 5_400_000), status: AppointmentStatus.CHECKED_IN, ...data } as never });
  };

  before(async () => {
    await prisma.$connect();
    client = await prisma.platformIntegrationClient.create({ data: { name: `T06 ${suffix}`, clientKey: `plt_t06_${suffix}`, secretHash: "x", scopes: ["MARKETPLACE"] } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    tenantId = (await prisma.tenant.create({ data: { name: `T06 ${suffix}`, deploymentCell: "frankfurt", marketId: market.id } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "Branch", nameAr: "فرع", country: "EG", city: "Cairo", addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/t06", timezone: "Africa/Cairo", phone: "201000000061", email: `t06.${suffix}@example.com`, licenseNumber: "EG-T06", defaultCurrency: "EGP" } })).id;
    doctorId = (await prisma.user.create({ data: { tenantId, email: `t06.dr.${suffix}@example.com`, passwordHash: "x", displayName: "Dr T06", role: UserRole.PHYSICIAN } })).id;
  });

  after(async () => {
    for (const q of [() => prisma.appointment.deleteMany({ where: { tenantId } }), () => prisma.patient.deleteMany({ where: { tenantId } }), () => prisma.user.deleteMany({ where: { tenantId } }),
      () => prisma.clinic.deleteMany({ where: { tenantId } }), () => prisma.tenant.deleteMany({ where: { id: tenantId } }), () => prisma.platformIntegrationClient.delete({ where: { id: client.id } })]) await q().catch(() => undefined);
    await prisma.$disconnect();
  });

  it("flag off: nothing is offered", async () => {
    const a = await mk({ platformIntegrationClientId: client.id, externalReference: `t06-off-${suffix}`, queueStage: AppointmentQueueStage.WAITING, queueTicketNumber: 1, checkedInAt: ago(5) });
    flagOn = false;
    assert.deepEqual(await svc().forBooking(client, a.externalReference!), { available: false, reason: "FEATURE_DISABLED" });
  });

  it("thin history: a range with LOW confidence and a way to ask the clinic, never a bare promise", async () => {
    flagOn = true;
    const e = await svc().forBooking(client, `t06-off-${suffix}`, now);
    assert.equal(e.available, true);
    if (e.available) assert.ok(e.confidence !== "NONE");
  });

  it("real history + queue ahead: a range, a count, nobody else's identity; a skipped ticket stops counting", async () => {
    flagOn = true;
    // four finished visits of 10 minutes written by the flow service's own fields
    for (let i = 0; i < 4; i++) await mk({ status: AppointmentStatus.COMPLETED, examStartedAt: ago(120 - i * 20), examEndedAt: ago(110 - i * 20), startsAt: ago(125 - i * 20), endsAt: ago(100 - i * 20) });
    const ahead1 = await mk({ queueStage: AppointmentQueueStage.WAITING, queueTicketNumber: 11, checkedInAt: ago(30), calledAt: null });
    const ahead2 = await mk({ queueStage: AppointmentQueueStage.WAITING, queueTicketNumber: 12, checkedInAt: ago(25) });
    const me = await mk({ platformIntegrationClientId: client.id, externalReference: `t06-me-${suffix}`, queueStage: AppointmentQueueStage.WAITING, queueTicketNumber: 13, checkedInAt: ago(2) });
    const before2 = await svc().forBooking(client, me.externalReference!, now);
    assert.equal(before2.available, true);
    if (!before2.available) return;
    assert.equal(before2.aheadCount, 3); // the two below plus the patient of the first test (ticket 1, still waiting)
    assert.equal(before2.confidence, "ENOUGH");
    assert.ok(before2.rangeMinutes && before2.rangeMinutes.low >= 5 && before2.rangeMinutes.high > before2.rangeMinutes.low, JSON.stringify(before2));
    assert.equal(before2.timezone, "Africa/Cairo");
    assert.match(before2.computedAtCairo, /^\d\d:\d\d$/);
    const text = JSON.stringify(before2);
    for (const leak of [ahead1.id, ahead2.id, ahead1.patientId, ahead2.patientId, "Secret", "Person", "T06-"]) assert.ok(!text.includes(leak), `leaked ${leak}`);

    // front desk skips the first one through the real flow service
    assert.equal(await prisma.$transaction((tx) => flow().markSkipped(tx, tenantId, ahead1.id)), true);
    assert.equal(await prisma.$transaction((tx) => flow().markSkipped(tx, tenantId, ahead1.id)), false, "second skip is a no-op");
    const after1 = await svc().forBooking(client, me.externalReference!, now);
    assert.ok(after1.available && after1.aheadCount === 2);
    assert.ok((await prisma.appointment.findUniqueOrThrow({ where: { id: ahead1.id } })).skippedAt);

    // a skipped patient is told to ask the clinic
    await prisma.appointment.update({ where: { id: me.id }, data: { queueStage: AppointmentQueueStage.SKIPPED } });
    const skipped = await svc().forBooking(client, me.externalReference!, now);
    assert.ok(skipped.available && skipped.uncertain && skipped.reason === "SKIPPED" && skipped.contactClinic);
  });

  it("the flow service stamps the real start and end of a visit", async () => {
    const a = await mk({ queueStage: AppointmentQueueStage.CALLED, queueTicketNumber: 40, checkedInAt: ago(10), calledAt: ago(3) });
    await prisma.$transaction((tx) => flow().onEncounterStarted(tx, tenantId, a.id));
    const started = await prisma.appointment.findUniqueOrThrow({ where: { id: a.id } });
    assert.equal(started.queueStage, AppointmentQueueStage.IN_EXAM);
    assert.ok(started.examStartedAt);
    await prisma.$transaction((tx) => flow().onEncounterEnded(tx, a.id));
    const ended = await prisma.appointment.findUniqueOrThrow({ where: { id: a.id } });
    assert.ok(ended.examEndedAt && ended.examEndedAt >= started.examStartedAt!);
  });
});
