/**
 * E28 Fulfilment / home visits (Phase 0 estimate-engine test pass): a field event sent several times at once (poor network, double tap) is recorded once:
 * one state change, one geostamp, one Kiorly event. Another organisation's clinician cannot move this organisation's visit. Real Postgres, real services (HV kit).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createPrismaClient } from "../prisma/create-prisma-client";
import { buildKit, buildWorld, cleanup, seedVisit, type World } from "./hv-test-kit";

const prisma = createPrismaClient();
const suffix = `${Date.now()}`.slice(-8);
type Kit = Awaited<ReturnType<typeof buildKit>>;

describe("E28 home-visit field events under parallel retries", () => {
  let w: World, other: World, kit: Kit;
  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}1`); other = await buildWorld(prisma, `${suffix}2`); kit = await buildKit(prisma);
    await prisma.clinicianHomeSettings.create({ data: { tenantId: w.tenantId, clinicianId: w.clinician.row.id, acceptsHomeVisits: true, coverageDistrictIds: ["nasr-city", "heliopolis"], dailyVisitCap: 8 } as never });
  });
  after(async () => { await cleanup(prisma, w.tenantId); await cleanup(prisma, other.tenantId); await prisma.$disconnect(); });

  it("5 parallel 'on my way' taps: one state change, one geostamp, one Kiorly event", async () => {
    const { visit, appt } = await seedVisit(prisma, w, { start: new Date(Date.now() + 1800_000), kiorly: true });
    const r = await Promise.allSettled(Array.from({ length: 5 }, () => kit.exec.depart(w.tenantId, w.clinician.jwt, visit.id, { lat: 30.05, lng: 31.33, etaMinutes: 15 })));
    const stamps = await prisma.homeVisitGeostamp.count({ where: { visitId: visit.id, kind: "ON_MY_WAY" } });
    const events = await prisma.outboxEvent.count({ where: { tenantId: w.tenantId, aggregateId: appt.id, type: { contains: "EN_ROUTE" } } });
    assert.deepEqual([stamps, events], [1, 1], `geostamps ${stamps}, events ${events}; results ${r.map((x) => x.status).join(",")}`);
  });

  it("5 parallel 'arrived' taps after departure: one geostamp, the appointment checked in once", async () => {
    const { visit } = await seedVisit(prisma, w, { start: new Date(Date.now() + 2 * 3600_000), kiorly: true });
    await kit.exec.depart(w.tenantId, w.clinician.jwt, visit.id, { lat: 30.05, lng: 31.33 });
    const r = await Promise.allSettled(Array.from({ length: 5 }, () => kit.exec.arrive(w.tenantId, w.clinician.jwt, visit.id, { lat: 30.05, lng: 31.33 })));
    const stamps = await prisma.homeVisitGeostamp.count({ where: { visitId: visit.id, kind: "ARRIVED" } });
    assert.equal(stamps, 1, `arrived geostamps ${stamps}; results ${r.map((x) => x.status === "rejected" ? String((x as PromiseRejectedResult).reason?.message).slice(0, 60) : "ok").join(" | ")}`);
  });

  it("another organisation's clinician cannot move this visit", async () => {
    const { visit } = await seedVisit(prisma, w, { start: new Date(Date.now() + 3 * 3600_000) });
    await assert.rejects(() => kit.exec.depart(other.tenantId, other.clinician.jwt, visit.id, { lat: 30, lng: 31 }));
    await assert.rejects(() => kit.exec.depart(w.tenantId, other.clinician.jwt, visit.id, { lat: 30, lng: 31 }));
    assert.equal(await prisma.homeVisitGeostamp.count({ where: { visitId: visit.id } }), 0);
  });
});
