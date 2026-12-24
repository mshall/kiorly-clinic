/**
 * G01 product-nursing, prohibition "no continuous off-duty tracking" (runtime half; the static half is g01-nursing-no-offduty-tracking.node.test.ts).
 * Real Postgres, synthetic data. A position is stored only as part of a lifecycle step of a visit the nurse is assigned to, and only while that visit is
 * in the right state: nothing before the nurse leaves, nothing after the visit ends, nothing for another person's visit, nothing for a replayed tap.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PlanKey } from "@prisma/client";
import { buildKit, buildWorld, cleanup, seedVisit, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";

const prisma = createPrismaClient();
const suffix = `${Date.now()}`.slice(-9);
const code = (e: unknown) => (e as { getResponse?: () => { code?: string } }).getResponse?.().code;
const geo = { lat: 30.056123, lng: 31.330987 };

describe("G01 nursing: positions are stored only inside a visit lifecycle (runtime guard)", () => {
  let w: World; let kit: Awaited<ReturnType<typeof buildKit>>;
  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}t`, { edition: "NURSE", kind: "AGENCY", plan: PlanKey.NURSE_PRO });
    kit = await buildKit(prisma);
  });
  after(async () => {
    await prisma.homeVisit.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
    await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });
  const stamps = (visitId: string) => prisma.homeVisitGeostamp.findMany({ where: { visitId }, orderBy: { recordedAt: "asc" } });

  it("off duty: no stamp before the nurse leaves, none for someone else's visit, none from a refused tap", async () => {
    const { visit } = await seedVisit(prisma, w, { start: new Date(Date.now() + 3 * 3600_000), state: "CONFIRMED" });
    await assert.rejects(() => kit.exec.sos(w.tenantId, w.clinician.jwt, visit.id, geo), (e) => code(e) === "SOS_NOT_AVAILABLE");
    await assert.rejects(() => kit.exec.arrive(w.tenantId, w.clinician.jwt, visit.id, geo), (e) => code(e) === "ILLEGAL_TRANSITION");
    await assert.rejects(() => kit.exec.finish(w.tenantId, w.clinician.jwt, visit.id, geo), (e) => code(e) === "ILLEGAL_TRANSITION");
    await assert.rejects(() => kit.exec.depart(w.tenantId, w.other.jwt, visit.id, geo), /not assigned to you/);
    await assert.rejects(() => kit.exec.depart(w.tenantId, w.admin.jwt, visit.id, geo), /not assigned to you/);
    assert.equal((await stamps(visit.id)).length, 0, "nothing stored while off duty");
  });

  it("on duty: exactly one coarse stamp per lifecycle step, replays add nothing, and nothing is stored after the visit ended", async () => {
    const { visit } = await seedVisit(prisma, w, { start: new Date(Date.now() + 3 * 3600_000), state: "CONFIRMED" });
    await kit.exec.depart(w.tenantId, w.clinician.jwt, visit.id, geo);
    await kit.exec.depart(w.tenantId, w.clinician.jwt, visit.id, geo); // replayed tap
    await kit.exec.arrive(w.tenantId, w.clinician.jwt, visit.id, geo);
    await kit.exec.arrive(w.tenantId, w.clinician.jwt, visit.id, geo);
    await kit.exec.finish(w.tenantId, w.clinician.jwt, visit.id, geo);
    const rows = await stamps(visit.id);
    assert.deepEqual(rows.map((r) => r.kind), ["ON_MY_WAY", "ARRIVED", "FINISHED"]);
    for (const r of rows) assert.ok(r.lat === 30.06 && r.lng === 31.33, "coarse, never the exact point");
    // after the visit: no SOS, no new departure, no new stamp
    await assert.rejects(() => kit.exec.sos(w.tenantId, w.clinician.jwt, visit.id, geo), (e) => code(e) === "SOS_NOT_AVAILABLE");
    await assert.rejects(() => kit.exec.depart(w.tenantId, w.clinician.jwt, visit.id, geo), (e) => code(e) === "ILLEGAL_TRANSITION");
    assert.equal((await stamps(visit.id)).length, 3, "the trail ends with the visit");
  });

  it("visit activity stores no position in shifts or verifications and nothing beyond the lifecycle stamps", async () => {
    const shifts = await prisma.shiftBooking.count({ where: { tenantId: w.tenantId, OR: [{ checkInLat: { not: null } }, { checkOutLat: { not: null } }] } });
    assert.equal(shifts, 0, "no shift was checked in by this test, so no position exists there");
    const verifications = await prisma.visitVerification.count({ where: { tenantId: w.tenantId, OR: [{ startLat: { not: null } }, { endLat: { not: null } }] } });
    assert.equal(verifications, 0);
    const total = await prisma.homeVisitGeostamp.count({ where: { tenantId: w.tenantId } });
    assert.equal(total, 3, "three stamps for one visited visit, none for the off-duty attempts");
  });
});
