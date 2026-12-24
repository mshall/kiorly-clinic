/**
 * wc-staff-app field changes on Kiorly Clinic (real Postgres):
 *  (1) bootstrap: `clinic.field` module and `org.packs` for NURSE-edition / pack_physio organisations, flags evaluated with orgScope; a general clinic's
 *      modules are unchanged and its flags are OFF;
 *  (2) GET /clinical/physio/patients/:id/plans (pack_physio only);
 *  (3) visit photos: consent required, kind WOUND|OTHER, stored outside the database, replay by Idempotency-Key, field scope only;
 *  (4) offline replay: vitals by Idempotency-Key with recordedAt; record writes idempotent with expectedRev (409 RECORD_CHANGED when stale, also for two
 *      parallel writers); signing replayed with the same key returns the signed record.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PlanKey } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { buildKit, buildWorld, cleanup, seedVisit, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { LocalUploadBlobStorage } from "../storage/local-upload-blob.storage";
import { PhysioService } from "../clinical/physio.service";
import { NurseWcShouldService } from "../nurse/nurse-wc-should.service";
import { ShiftService } from "../nurse/shift.service";
import { VisitRecordService } from "../nurse/visit-record.service";
import { MobileAlertsService } from "./mobile-alerts.service";
import { MobileEntitlementService } from "./mobile-entitlement.service";
import { MobilePushService } from "./mobile-push.service";
import { MobileUpgradeService } from "./mobile-upgrade.service";
import { MobileService } from "./mobile.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const root = mkdtempSync(join(tmpdir(), "wc-field-"));
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0]), Buffer.alloc(100, 7), Buffer.from([0xff, 0xd9])]);
const code = async (x: Promise<unknown>) => {
  try {
    await x;
    return "OK";
  } catch (e) {
    const r = (e as { getResponse?: () => { code?: string } | string }).getResponse?.();
    return (typeof r === "object" && r?.code) || (e as { status?: number }).status || String(e);
  }
};

describe("wc-staff-app field changes (bootstrap, physio plans, visit photos, offline replay)", () => {
  let nurse: World, physio: World, general: World;
  let mobile: MobileService;
  let should: NurseWcShouldService;
  let records: VisitRecordService;
  let physioSvc: PhysioService;

  before(async () => {
    await prisma.$connect();
    nurse = await buildWorld(prisma, `${suffix}fn`, { edition: "NURSE", kind: "AGENCY", plan: PlanKey.NURSE_AGENCY });
    physio = await buildWorld(prisma, `${suffix}fp`);
    general = await buildWorld(prisma, `${suffix}fg`, { plan: PlanKey.ENTERPRISE });
    await prisma.tenantEntitlementOverride.create({ data: { tenantId: physio.tenantId, key: "pack_physio", valueJson: true, reason: "test", createdBy: physio.admin.row.id } });
    const kit = await buildKit(prisma);
    const audit = new AuditService(p);
    const ent = new MobileEntitlementService(p, new EntitlementsService(p), kit.snaps ?? (undefined as never));
    const push = new MobilePushService(p);
    mobile = new MobileService(p, audit, ent, push, new MobileAlertsService(p, audit), {} as never, {} as never, {} as never, new MobileUpgradeService(p, audit, ent, push), kit.flags);
    should = new NurseWcShouldService(p, audit, { queueMessage: async () => ({ id: "m", status: "QUEUED" }) } as never, new ShiftService(p, kit.flags, { isEntitled: async () => true } as never, audit), new LocalUploadBlobStorage(root), kit.flags);
    const encounters = { finalize: async () => ({}) };
    records = new VisitRecordService(p, encounters as never, audit);
    physioSvc = new PhysioService(p, audit, {} as never, kit.flags);
  });
  after(async () => {
    for (const w of [nurse, physio, general]) await cleanup(prisma, w.tenantId);
    rmSync(root, { recursive: true, force: true });
    await prisma.$disconnect();
  });

  it("(1) bootstrap: clinic.field and packs for Nurse and physio organisations; a general clinic unchanged with every field flag OFF", async () => {
    const n = await mobile.bootstrap(nurse.clinician.jwt);
    assert.ok(n.modules.some((m) => m.key === "clinic.field"));
    assert.deepEqual(n.org.packs, []);
    assert.equal(n.flags["nurse.visit_verification"], true);
    assert.equal(n.flags["clinic.physio_hep_app"], false);
    const ph = await mobile.bootstrap(physio.clinician.jwt);
    assert.ok(ph.modules.some((m) => m.key === "clinic.field"));
    assert.deepEqual(ph.org.packs, ["pack_physio"]);
    assert.equal(ph.flags["clinic.physio_hep_app"], true);
    assert.equal(ph.flags["nurse.visit_verification"], false);
    const g = await mobile.bootstrap(general.clinician.jwt);
    assert.ok(!g.modules.some((m) => m.key === "clinic.field"), "general clinic: no field module");
    assert.ok(Object.entries(g.flags).filter(([k]) => !k.startsWith("kuxf.")).every(([, v]) => v === false), "every field flag is OFF for a general clinic (the kuxf.* kill switches are default ON, see kuxf-bootstrap-flags.integration.test.ts)");
    assert.equal((await mobile.bootstrap(nurse.admin.jwt)).modules.filter((m) => m.key === "clinic.field").length, 0, "managers are not field staff by role alone");
  });

  it("(2) physio plans list: pack_physio only, with hasHomeProgramme", async () => {
    await prisma.physioTreatmentPlan.create({ data: { tenantId: physio.tenantId, patientId: physio.patient.id, clinicianId: physio.clinician.row.id, sessionCount: 4, frequencyPerWeek: 1, homeProgramme: [{ nameEn: "Bridge", nameAr: "الجسر" }] } });
    const list = await physioSvc.listPlans(physio.tenantId, physio.patient.id);
    assert.deepEqual(list.map((x) => [x.status, x.hasHomeProgramme]), [["ACTIVE", true]]);
    assert.equal(await code(physioSvc.listPlans(general.tenantId, general.patient.id)), "PHYSIO_PACK_REQUIRED");
  });

  it("(3) visit photos: consent required; stored outside the database; replay by key; a general clinic refused", async () => {
    const { appt } = await seedVisit(prisma, nurse, { start: new Date(Date.now() + 3_600_000) });
    const u = nurse.clinician.jwt;
    assert.equal(await code(should.visitPhotoAdd(nurse.tenantId, u, appt.id, { kind: "WOUND" }, { buffer: JPEG })), "CONSENT_REQUIRED");
    assert.equal(await code(should.visitPhotoAdd(nurse.tenantId, u, appt.id, { kind: "SELFIE", consent: true }, { buffer: JPEG })), 400);
    const a = await should.visitPhotoAdd(nurse.tenantId, u, appt.id, { kind: "WOUND", consent: "true", clientRef: `ph-${suffix}` }, { buffer: JPEG });
    const b = await should.visitPhotoAdd(nurse.tenantId, u, appt.id, { kind: "WOUND", consent: true, clientRef: `ph-${suffix}` }, { buffer: JPEG });
    assert.equal(b.id, a.id);
    assert.equal(b.replayed, true);
    assert.equal((await should.visitPhotos(nurse.tenantId, u, appt.id)).items.length, 1);
    assert.equal(await code(should.visitPhotos(nurse.tenantId, nurse.other.jwt, appt.id)), 403);
    const { appt: ga } = await seedVisit(prisma, general, { start: new Date(Date.now() + 3_600_000) });
    assert.equal(await code(should.visitPhotoAdd(general.tenantId, general.clinician.jwt, ga.id, { kind: "OTHER", consent: true }, { buffer: JPEG })), "FIELD_SCOPE_REQUIRED");
  });

  it("(4) offline replay: vitals once per key with the field time; record writes guarded by expectedRev; sign replayed by key", async () => {
    const { appt } = await seedVisit(prisma, nurse, { start: new Date(Date.now() + 7_200_000) });
    const u = nurse.clinician.jwt;
    const rec = await records.getOrCreate(nurse.tenantId, u, appt.id);
    assert.equal(rec.rev, 0);
    const at = new Date(Date.now() - 3 * 3_600_000).toISOString();
    const v1 = await records.recordVitals(nurse.tenantId, u, nurse.patient.id, appt.id, { pulse: 80 }, { id: `vit_idem_${suffix}`, recordedAt: at });
    const v2 = await records.recordVitals(nurse.tenantId, u, nurse.patient.id, appt.id, { pulse: 80 }, { id: `vit_idem_${suffix}`, recordedAt: at });
    assert.equal(v2.replayed, true);
    assert.equal(v1.id, v2.id);
    assert.equal((await prisma.vitalsObservation.findUniqueOrThrow({ where: { id: v1.id } })).recordedAt.toISOString(), at);
    assert.equal(await code(records.recordVitals(nurse.tenantId, u, nurse.patient.id, appt.id, { pulse: 80 }, { recordedAt: "2020-01-01T00:00:00Z" })), "RECORDED_AT_INVALID");

    const w1 = await records.update(nurse.tenantId, u, appt.id, { assessment: "Stable" }, { idempotencyKey: "k1", expectedRev: 0 });
    assert.equal(w1.rev, 1);
    const replay = await records.update(nurse.tenantId, u, appt.id, { assessment: "Stable" }, { idempotencyKey: "k1", expectedRev: 0 });
    assert.equal((replay as { replayed?: boolean }).replayed, true);
    assert.equal(await code(records.update(nurse.tenantId, u, appt.id, { assessment: "Old edit" }, { idempotencyKey: "k2", expectedRev: 0 })), "RECORD_CHANGED");
    const par = await Promise.all([records.update(nurse.tenantId, u, appt.id, { evaluation: "A" }, { idempotencyKey: "pa" }), records.update(nurse.tenantId, u, appt.id, { evaluation: "B" }, { idempotencyKey: "pb" })].map(code));
    assert.ok(par.includes("OK"));
    const cur = await prisma.visitRecord.findUniqueOrThrow({ where: { appointmentId: appt.id } });
    assert.equal(cur.rev, 1 + par.filter((x) => x === "OK").length, "every applied write bumped the revision exactly once");

    const s1 = await records.sign(nurse.tenantId, u, appt.id, { idempotencyKey: "sign-1", expectedRev: cur.rev });
    assert.equal(s1.status, "SIGNED");
    const s2 = await records.sign(nurse.tenantId, u, appt.id, { idempotencyKey: "sign-1" });
    assert.equal((s2 as { replayed?: boolean }).replayed, true);
    assert.equal(await code(records.sign(nurse.tenantId, u, appt.id, { idempotencyKey: "sign-other" })), "VISIT_RECORD_LOCKED");
  });
});
