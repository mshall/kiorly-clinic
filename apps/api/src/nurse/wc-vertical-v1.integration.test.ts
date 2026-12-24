/**
 * contracts 1.57.0 `/vertical/v1` on Kiorly Clinic (real Postgres): providers, services, slots, forms-due, plans, programmes, adherence and the family view.
 *  - a general clinic is never a provider (404 on every organisation route, absent from /providers) even on a plan that includes pack_physio;
 *  - patients are addressed only by the Kiorly pseudonym; another organisation's patient is unknown;
 *  - physiotherapy is self-bookable only where the market allows direct access; adherence ticks are idempotent and refused outside today/yesterday or above
 *    the daily rounds; the family view needs an active grant (409 GRANT_NOT_ACTIVE otherwise) and carries no clinical content.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PlanKey } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { buildKit, buildWorld, cleanup, seedVisit, type World } from "../home-visits/hv-test-kit";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { SlotService } from "../scheduling/slot.service";
import { canonicalJson, VerticalV1Service } from "./vertical-v1.service";
import { clinicDayWindow } from "../../test/helpers/clock-anchor";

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

describe("contracts 1.57.0 /vertical/v1 on Kiorly Clinic (Nurse and Physio only)", () => {
  let nurse: World, physio: World, general: World;
  let v: VerticalV1Service;
  const ref = (w: World) => `kxpr_${w.tenantId.slice(-10)}`;

  before(async () => {
    await prisma.$connect();
    nurse = await buildWorld(prisma, `${suffix}vn`, { edition: "NURSE", kind: "AGENCY", plan: PlanKey.NURSE_AGENCY });
    physio = await buildWorld(prisma, `${suffix}vp`);
    general = await buildWorld(prisma, `${suffix}vg`, { plan: PlanKey.ENTERPRISE });
    await prisma.tenantEntitlementOverride.create({ data: { tenantId: physio.tenantId, key: "pack_physio", valueJson: true, reason: "test", createdBy: physio.admin.row.id } });
    for (const w of [nurse, physio, general]) await prisma.patientExternalRef.create({ data: { tenantId: w.tenantId, patientId: w.patient.id, system: "kiorly-passport", value: ref(w) } });
    const kit = await buildKit(prisma);
    v = new VerticalV1Service(p, new SlotService(p, new OutboxEventService(p)), new AuditService(p), kit.flags);
  });
  after(async () => {
    for (const w of [nurse, physio, general]) await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("providers lists Nurse and physiotherapy organisations only; a general clinic answers 404 on every organisation route", async () => {
    const n = await v.providers("NURSE");
    assert.ok(n.items.some((x) => x.orgRef === nurse.tenantId));
    assert.ok(!n.items.some((x) => x.orgRef === general.tenantId || x.orgRef === physio.tenantId));
    assert.equal(n.items.find((x) => x.orgRef === nurse.tenantId)!.homeVisits, true);
    const ph = await v.providers("PHYSIO");
    assert.ok(ph.items.some((x) => x.orgRef === physio.tenantId));
    assert.ok(!ph.items.some((x) => x.orgRef === general.tenantId), "Enterprise includes the pack but never enabled it");
    assert.equal(await code(v.providers("DENTAL")), 400);
    const g = general.tenantId;
    const results = await Promise.all([() => v.services(g), () => v.freeSlots(g, {}), () => v.formsDue(g, ref(general)), () => v.plans(g, ref(general)), () => v.programmes(g, ref(general)), () => v.familyView(g, ref(general), "kx_cf_x")].map((f) => code(f())));
    assert.deepEqual(results, Array(6).fill("ORG_NOT_FOUND"));
    assert.equal(await code(v.services(undefined)), "ORG_REF_REQUIRED");
  });

  it("services: prices in minor units; physiotherapy is self-bookable only where the market allows direct access", async () => {
    const s = await v.services(nurse.tenantId);
    const home = s.items.find((x) => x.serviceRef === nurse.homeType.id)!;
    assert.equal(home.atHome, true);
    assert.equal(home.priceMinor, 30000);
    const ps = await v.services(physio.tenantId);
    assert.ok(ps.items.every((x) => x.selfBookable === false), "no direct access in the default market");
    assert.equal(await code(v.freeSlots(nurse.tenantId, { serviceRef: nurse.homeType.id, from: clinicDayWindow(1, 40).from.toISOString(), to: clinicDayWindow(1, 40).to.toISOString() })), 400);
    const slots = await v.freeSlots(nurse.tenantId, { serviceRef: nurse.homeType.id, from: clinicDayWindow(1, 7).from.toISOString(), to: clinicDayWindow(1, 7).to.toISOString() });
    assert.ok(Array.isArray(slots.items));
  });

  it("plans, programmes and adherence: the patient's own; ticks idempotent and refused outside today/yesterday or above the daily rounds", async () => {
    assert.equal(await code(v.plans(physio.tenantId, ref(nurse))), "PATIENT_NOT_FOUND", "another organisation's patient is unknown");
    const plan = await prisma.physioTreatmentPlan.create({ data: { tenantId: physio.tenantId, patientId: physio.patient.id, clinicianId: physio.clinician.row.id, sessionCount: 8, sessionsCompleted: 3, frequencyPerWeek: 2, homeProgramme: [{ ref: "ex1", nameEn: "Bridge", nameAr: "الجسر", sets: 3, reps: 10, timesPerDay: 2 }] } });
    const pl = await v.plans(physio.tenantId, ref(physio));
    const item = pl.items.find((x) => x.planRef === plan.id)!;
    assert.equal(item.state, "IN_PROGRESS");
    assert.equal(item.phases[0]!.items[0]!.sessionsDone, 3);
    assert.equal(item.estimate.totalMinor, null, "never an invented price");
    assert.equal(item.estimateSha256.length, 64);
    assert.equal(canonicalJson({ b: 1, a: [2, { d: undefined, c: 3 }] }), '{"a":[2,{"c":3}],"b":1}');
    const pr = await v.programmes(physio.tenantId, ref(physio));
    assert.equal(pr.items[0]!.exercises[0]!.perDay, 2);
    const tz = pr.items[0]!.timezone;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
    const tick = { patientRef: ref(physio), date: today, exerciseRef: "ex1", done: 1, tickRef: "t1" };
    await Promise.all([v.logAdherence(physio.tenantId, plan.id, "idem-key-1", tick), v.logAdherence(physio.tenantId, plan.id, "idem-key-1", tick)]);
    await v.logAdherence(physio.tenantId, plan.id, "idem-key-2", { ...tick, done: 2, tickRef: "t2" });
    const rows = await prisma.hepAdherenceLog.findMany({ where: { planId: plan.id } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.rounds, 2);
    assert.equal(await code(v.logAdherence(physio.tenantId, plan.id, "idem-key-3", { ...tick, done: 3 })), "TICK_REFUSED");
    assert.equal(await code(v.logAdherence(physio.tenantId, plan.id, "idem-key-4", { ...tick, date: "2020-01-01" })), "TICK_REFUSED");
    assert.equal(await code(v.logAdherence(physio.tenantId, plan.id, "idem-key-5", { ...tick, exerciseRef: "nope" })), "TICK_REFUSED");
    assert.equal(await code(v.logAdherence(physio.tenantId, plan.id, "short", tick)), "IDEMPOTENCY_KEY_REQUIRED");
    assert.equal((await v.programmes(physio.tenantId, ref(physio))).items[0]!.log[0]!.done, 2);
    assert.equal(await code(v.programmes(nurse.tenantId, ref(nurse))), "NOT_A_PHYSIO_PROVIDER");
  });

  it("forms-due lists the outcome questionnaires the physio asked for, with the patient's own scores", async () => {
    await prisma.physioOutcomeInvite.create({ data: { tenantId: physio.tenantId, patientId: physio.patient.id, instrument: "PSFS", tokenHash: `h-${suffix}`, expiresAt: new Date(Date.now() + 86_400_000), createdById: physio.clinician.row.id } });
    await prisma.physioOutcomeScore.create({ data: { tenantId: physio.tenantId, patientId: physio.patient.id, instrument: "PSFS", instrumentVersion: 1, answersJson: {}, score: 3.5, band: "SEVERE", completedBy: "CLINICIAN" } });
    const f = await v.formsDue(physio.tenantId, ref(physio));
    assert.equal(f.items[0]!.templateRef, "instrument:PSFS");
    assert.equal(f.items[0]!.kind, "OUTCOME");
    assert.deepEqual(f.items[0]!.scores.map((s) => [s.score, s.max]), [[3.5, 10]]);
    assert.deepEqual((await v.formsDue(nurse.tenantId, ref(nurse))).items, []);
  });

  it("family view: 409 without an active grant; with one, schedule, care plan title, family summaries (tasks done only) and invoice totals; each read audited", async () => {
    assert.equal(await code(v.familyView(nurse.tenantId, ref(nurse), "kx_cf_wrong")), "GRANT_NOT_ACTIVE");
    v.setFamilyGrantVerifierForTests({ verify: async (g) => ({ active: g.grantRef === "kx_cf_ok" && g.patientRef === ref(nurse) }) });
    const { appt } = await seedVisit(prisma, nurse, { start: new Date(Date.now() + 3_600_000) });
    await prisma.visitRecord.create({ data: { tenantId: nurse.tenantId, appointmentId: appt.id, patientId: nurse.patient.id, nurseId: nurse.clinician.row.id, checklistJson: [{ task: "Dressing changed", done: true }, { task: "Not done", done: false }], assessment: "Wound infected, antibiotics", status: "SIGNED", signedAt: new Date(), lockedAt: new Date() } });
    const fv = await v.familyView(nurse.tenantId, ref(nurse), "kx_cf_ok");
    assert.ok(fv.schedule.some((s) => s.ref === appt.id && s.kind === "VISIT"));
    assert.match(fv.visitSummaries[0]!.summary, /Dressing changed/);
    assert.doesNotMatch(JSON.stringify(fv), /antibiotics|infected|Not done|Test|Patient/, "no clinical notes, no names");
    assert.equal(await code(v.familyView(physio.tenantId, ref(physio), "kx_cf_ok")), "NOT_A_NURSE_PROVIDER");
    assert.ok(await prisma.auditLog.findFirst({ where: { tenantId: nurse.tenantId, action: "family_view.read" } }));
  });
});
