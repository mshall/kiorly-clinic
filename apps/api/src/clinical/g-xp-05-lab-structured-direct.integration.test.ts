/**
 * G-XP-05 = 3A (founder, 3 Dec 2026; amends ADR-080): LabStructuredResultsShared on the DIRECT Lab -> Clinic path. The Lab sends the values of
 * a Clinic order under its consent evidence KIORLY_CLINIC_IMPORT; the Clinic stores them while the patient's LAB_RESULTS grant is active and
 * the evidence is valid (revocation at either end withholds them).
 * Corrected values replace the old ones exactly once in any arrival order (values first, release first, correction first, all at once), a late
 * older version never becomes live, replays are no-ops, and the doctor gets one correction notice. Real Postgres (private database).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Gender, UserRole, VerificationStatus } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { RecordShareService } from "../marketplace/record-share.service";
import { MobilePushService } from "../mobile/mobile-push.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { LabOrdersService } from "./lab-orders.service";
import { labConsentEvidence, LabResultsService } from "./lab-results.service";
import { bypassImmutable } from "../common/test-immutable-bypass.fixture";

const stamp = Date.now();
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const audit = new AuditService(p);
const orders = new LabOrdersService(p, audit, new RecordShareService(p), new OutboxEventService(p));
const results = new LabResultsService(p, audit, new RecordShareService(p), new OutboxEventService(p), new MobilePushService(p));

describe("G-XP-05 LabStructuredResultsShared on the direct Lab -> Clinic path", () => {
  let tenantId = "";
  let clinicId = "";
  let patientId = "";
  let doc: JwtUser;
  let docId = "";
  let n = 0;

  const newOrder = async () => {
    const k = ++n;
    const o = await orders.createDraft(tenantId, doc, { clinicId, patientId, tests: [{ nameEn: `Glucose fasting ${k}` }] } as never);
    await orders.issue(tenantId, doc, o.id);
    const labRef = `lab_ord_gxp05_${stamp}_${k}`;
    return { id: o.id, labRef };
  };
  const EVIDENCE = { capturedAt: "2026-01-10T07:55:00.000Z", channel: "KIORLY_CLINIC_IMPORT", scope: ["KIORLY_CLINIC_IMPORT"] };
  /** Direct Lab copy: labOrderId is the Clinic's own order id (Lab 1f73559), orderId the lab's; consent evidence KIORLY_CLINIC_IMPORT. */
  const structured = (o: { id: string; labRef: string }, reportId: string, v: number, value: number, evidence: unknown = EVIDENCE) =>
    results.handleInbound({ type: "LabStructuredResultsShared", eventId: `evt_struct_${reportId}`, data: { reportId, orderId: o.labRef, labOrderId: o.id, reportVersion: v, patientRef: patientId, ...(evidence ? { consentEvidence: evidence } : {}), performingLab: { labId: "lab_01", name: "Synthetic Lab" }, collectedAt: "2027-02-10T08:00:00.000Z", releasedAt: "2027-02-10T12:00:00.000Z", items: [{ testCode: "GLU", loincNum: "2345-7", analyteName: "Glucose", valueType: "NUMERIC", value, unit: "mg/dL", method: "Hexokinase" }] } });
  const releasedD = (o: { id: string; labRef: string }, reportId: string, v: number) =>
    results.handleInbound({ type: "LabResultReleased", data: { reportId, orderId: o.labRef, labOrderId: o.id, labId: "lab_01", patientRef: patientId, reportVersion: v, signedAt: "2027-02-10T12:00:00.000Z", secureLink: `https://lab.example/r/${reportId}`, channels: ["CLINIC"] } });
  const correctedD = (o: { id: string; labRef: string }, reportId: string, v: number) =>
    results.handleInbound({ type: "LabReportCorrected", data: { reportId, orderId: o.labRef, labOrderId: o.id, reportVersion: v } });
  const liveValues = async (orderId: string) => (await prisma.labResultValue.findMany({ where: { tenantId, orderId, withdrawn: false }, orderBy: { createdAt: "asc" } })).map((v) => (v.valueNum === null ? null : Number(v.valueNum)));
  const imports = (orderId: string) => prisma.labResultImport.findMany({ where: { tenantId, orderId }, orderBy: { reportVersion: "asc" }, include: { values: true } });
  const pushes = () => prisma.mobilePush.count({ where: { tenantId, templateId: "LAB_REPORT_CORRECTED" } });

  before(async () => {
    await prisma.$connect();
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    tenantId = (await prisma.tenant.create({ data: { name: `GXP05 ${stamp}`, marketId: market.id, deploymentCell: "frankfurt", baseCurrency: "EGP" } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "GXP05 Clinic", nameAr: "عيادة", addressEn: "x", addressAr: "ا", country: "EG", city: "Cairo", locationUrl: "https://maps.example/x", timezone: "Africa/Cairo", phone: `2011${stamp % 10000000}`, email: `gxp05.${stamp}@example.com`, licenseNumber: `EG-GXP05-${stamp}`, defaultCurrency: "EGP" } })).id;
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `GXP05-${stamp}`, firstNameEn: "Synthetic", lastNameEn: "Correction", gender: Gender.F, phone: `2015${String(stamp).slice(-8)}`, homeBranchId: clinicId } })).id;
    const d = await prisma.user.create({ data: { tenantId, email: `gxp05-${stamp}@example.test`, passwordHash: "x", displayName: "Dr Synthetic", role: UserRole.PHYSICIAN, profession: "PHYSICIAN" } });
    docId = d.id;
    doc = { userId: d.id, tenantId, role: d.role, email: d.email } as JwtUser;
    await prisma.clinicianVerification.create({ data: { userId: d.id, tenantId, status: VerificationStatus.VERIFIED, verifiedProfession: "PHYSICIAN", nextReverifyAt: new Date(Date.now() + 86_400_000 * 90), verifiedAt: new Date(), syndicateNumber: `SYN-GXP05-${stamp}` } });
    await prisma.patientRecordShareConsent.create({ data: { tenantId, patientId, scope: "LAB_RESULTS", granted: true, source: "test" } }); // a lab order needs it
  });
  after(async () => {
    await bypassImmutable(prisma, (tx) => tx.labOrderSnapshot.deleteMany({ where: { tenantId: tenantId } })).catch(() => undefined);
    for (const m of ["mobilePush", "labInboundEvent", "labResultValue", "labResultImport", "labOrderVerificationToken", "labOrderSnapshot", "outboxEvent", "auditLog", "patientRecordShareConsent"] as const) {
      await (prisma[m] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }).deleteMany({ where: { tenantId } }).catch(() => undefined);
    }
    await prisma.clinicalOrderItem.deleteMany({ where: { order: { tenantId } } }).catch(() => undefined);
    for (const m of ["clinicalOrder", "patient", "clinicianVerification", "user", "clinic"] as const) await (prisma[m] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }).deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("consent evidence: KIORLY_CLINIC_IMPORT captured, not revoked, not expired (pure)", () => {
    const now = new Date("2027-02-10T12:00:00.000Z");
    assert.equal(labConsentEvidence(EVIDENCE, now), "CLINIC_IMPORT");
    assert.equal(labConsentEvidence({ ...EVIDENCE, channel: "PRINTED", scope: ["KIORLY_CLINIC_IMPORT"] }, now), "CLINIC_IMPORT", "the scope decides");
    assert.equal(labConsentEvidence({ ...EVIDENCE, scope: ["KIORLY_VAULT"] }, now), "OTHER", "the channel alone is not enough (contracts 1.34.0)");
    assert.equal(labConsentEvidence({ ...EVIDENCE, channel: "KIORLY_NURSE_IMPORT", scope: ["KIORLY_NURSE_IMPORT"] }, now), "CLINIC_IMPORT", "Nurse edition");
    assert.equal(labConsentEvidence({ ...EVIDENCE, channel: "KIORLY_VAULT", scope: ["KIORLY_VAULT"] }, now), "OTHER", "vault-only evidence is not a direct import");
    assert.equal(labConsentEvidence({ ...EVIDENCE, revoked: true }, now), "INVALID");
    assert.equal(labConsentEvidence({ ...EVIDENCE, expiresAt: "2027-02-10T11:59:59.000Z" }, now), "INVALID");
    assert.equal(labConsentEvidence({ ...EVIDENCE, expiresAt: "2027-03-01T00:00:00.000Z" }, now), "CLINIC_IMPORT");
    assert.equal(labConsentEvidence({ channel: "KIORLY_CLINIC_IMPORT", scope: [] }, now), "INVALID", "no capture time");
    assert.equal(labConsentEvidence(undefined, now), "NONE");
  });

  it("a direct copy with KIORLY_CLINIC_IMPORT evidence stores the values of the Clinic's own order, audited with its basis; a replay is a no-op", async () => {
    const o = await newOrder();
    await releasedD(o, "dv1", 1);
    assert.deepEqual(await structured(o, "dv1", 1, 180), { applied: true, type: "LabStructuredResultsShared" });
    assert.deepEqual(await liveValues(o.id), [180]);
    const a = await prisma.auditLog.findFirstOrThrow({ where: { tenantId, action: "LAB_STRUCTURED_RESULTS_STORED", resourceId: o.id } });
    assert.equal((a.metadata as Record<string, unknown>).consentBasis, "KIORLY_CLINIC_IMPORT");
    assert.deepEqual(await structured(o, "dv1", 1, 180), { applied: false, duplicate: true, type: "LabStructuredResultsShared" });
    assert.deepEqual(await liveValues(o.id), [180]);
  });

  it("revoked or expired Lab evidence withholds the values (audited with the reason)", async () => {
    for (const [i, ev] of ([{ ...EVIDENCE, revoked: true }, { ...EVIDENCE, expiresAt: "2020-01-01T00:00:00.000Z" }, { channel: "KIORLY_CLINIC_IMPORT", scope: [] }] as unknown[]).entries()) {
      const o = await newOrder();
      await releasedD(o, `nw${i}`, 1);
      assert.equal((await structured(o, `nw${i}`, 1, 120, ev)).applied, false);
      assert.deepEqual(await liveValues(o.id), []);
      const a = await prisma.auditLog.findFirstOrThrow({ where: { tenantId, action: "LAB_STRUCTURED_RESULTS_WITHHELD_NO_CONSENT", resourceId: o.id } });
      assert.equal((a.metadata as Record<string, unknown>).reason, "LAB_CONSENT_EVIDENCE_INVALID");
    }
  });

  it("valid Lab evidence never overrides a revocation at the Clinic (G-P0-02 stays immediate)", async () => {
    const o = await newOrder();
    await releasedD(o, "rv1", 1);
    await prisma.patientRecordShareConsent.updateMany({ where: { tenantId, patientId, scope: "LAB_RESULTS" }, data: { granted: false } });
    try {
      assert.equal((await structured(o, "rv1", 1, 150)).applied, false);
      assert.deepEqual(await liveValues(o.id), []);
      const a = await prisma.auditLog.findFirstOrThrow({ where: { tenantId, action: "LAB_STRUCTURED_RESULTS_WITHHELD_NO_CONSENT", resourceId: o.id } });
      assert.equal((a.metadata as Record<string, unknown>).reason, "NO_LAB_RESULTS_GRANT");
    } finally { await prisma.patientRecordShareConsent.updateMany({ where: { tenantId, patientId, scope: "LAB_RESULTS" }, data: { granted: true } }); }
  });

  it("corrected values arriving FIRST replace the old values exactly once; the later release and correction add nothing; the doctor is told once", async () => {
    const o = await newOrder();
    await releasedD(o, "cv1", 1);
    await structured(o, "cv1", 1, 181.5);
    const before = await pushes();
    assert.equal((await structured(o, "cv2", 2, 95)).applied, true);
    assert.deepEqual(await liveValues(o.id), [95], "v1 values left trends in the same transaction");
    assert.equal((await releasedD(o, "cv2", 2)).applied, true);
    assert.equal((await correctedD(o, "cv2", 2)).applied, true);
    assert.equal((await structured(o, "cv2", 2, 95)).duplicate, true);
    const [v1, v2] = await imports(o.id);
    assert.deepEqual([v1!.status, v1!.supersededByVersion, v2!.status], ["SUPERSEDED", 2, "ACTIVE"]);
    assert.equal(v2!.values.length, 1, "one set of corrected values");
    assert.deepEqual(await liveValues(o.id), [95]);
    const trend = await results.trend(tenantId, patientId, "loinc:2345-7");
    assert.ok(!trend.series.flatMap((s) => s.points.map((x) => x.valueNum)).includes(181.5), "the superseded value is never trended");
    assert.equal(await pushes(), before + 1, "one correction notice whichever event arrived first");
  });

  it("late values for an older version (after the correction) are kept superseded and never become live", async () => {
    const o = await newOrder();
    await correctedD(o, "lv2", 2);
    await structured(o, "lv2", 2, 101);
    assert.equal((await structured(o, "lv1", 1, 199)).applied, false);
    const [v1, v2] = await imports(o.id);
    assert.deepEqual([v1!.reportId, v1!.status, v1!.values.length, v2!.status], ["lv1", "SUPERSEDED", 0, "ACTIVE"]);
    assert.deepEqual(await liveValues(o.id), [101]);
  });

  it("release, correction and corrected values delivered at the same moment: one live set, v1 superseded, one notice", async () => {
    const o = await newOrder();
    await releasedD(o, "pv1", 1);
    await structured(o, "pv1", 1, 170);
    const before = await pushes();
    await Promise.all([structured(o, "pv2", 2, 88), releasedD(o, "pv2", 2), correctedD(o, "pv2", 2), structured(o, "pv2", 2, 88)]);
    assert.deepEqual(await liveValues(o.id), [88]);
    const rows = await imports(o.id);
    assert.deepEqual(rows.map((r) => [r.reportId, r.status]), [["pv1", "SUPERSEDED"], ["pv2", "ACTIVE"]]);
    assert.equal(await pushes(), before + 1);
  });

  it("close-lab's exact direct envelope (Lab 7ae7fb8, contracts 1.34.0): v1 85 then v2 92; the Clinic holds 92 only; the relay's vault copy of the same version adds nothing", async () => {
    const o = await newOrder();
    const send = (rv: string, v: number, value: number, scope = "KIORLY_CLINIC_IMPORT", prefix = "evt_labstructc_") => results.handleInbound({
      eventId: `${prefix}${rv}`, type: "LabStructuredResultsShared",
      data: { reportId: rv, orderId: o.labRef, labOrderId: o.id, reportVersion: v, patientRef: `ext_${patientId}`, consentToken: `rel_${rv}`, consentEvidence: { capturedAt: "2026-11-30T09:00:00.000Z", channel: scope, scope: [scope] }, performingLab: { labId: "lab_01", name: "Synthetic Lab", branch: "Main" }, releasedAt: "2026-12-01T10:00:00.000Z", items: [{ testCode: "GLU", loincNum: "2345-7", analyteName: "Glucose", valueType: "NUMERIC", value, unit: "mg/dL", ucumUnit: "mg/dL", refLow: 70, refHigh: null, flag: "NORMAL", method: "Hexokinase" }] },
    } as never);
    // the payload is exactly what the pinned contract (the copy in openapi/events) accepts
    const Ajv2020 = (await import("ajv/dist/2020")).default; const addFormats = (await import("ajv-formats")).default;
    const { readFileSync } = await import("node:fs"); const { join } = await import("node:path");
    const load = (n: string) => JSON.parse(readFileSync(join(process.cwd(), "openapi", "events", `${n}.schema.json`), "utf8"));
    const ajv = new Ajv2020({ strict: false, allErrors: true }); addFormats(ajv); ajv.addSchema(load("envelope"));
    const validate = ajv.compile(load("LabStructuredResultsShared"));
    let captured: Record<string, unknown> | null = null;
    const realHandle = results.handleInbound.bind(results);
    (results as unknown as { handleInbound: typeof realHandle }).handleInbound = async (b) => { captured = b as never; return realHandle(b); };
    await releasedD(o, "xv1", 1);
    try { assert.equal((await send("xv1", 1, 85)).applied, true); } finally { (results as unknown as { handleInbound: typeof realHandle }).handleInbound = realHandle; }
    const env = { ...(captured as unknown as Record<string, unknown>), aggregateType: "LabReport", aggregateId: "xv1", target: "KIORLY_CLINIC", occurredAt: "2026-12-01T10:00:00.000Z" };
    assert.ok(validate(env), JSON.stringify(validate.errors));
    await releasedD(o, "xv2", 2);
    assert.equal((await send("xv2", 2, 92)).applied, true);
    await correctedD(o, "xv2", 2);
    assert.equal((await send("xv2", 2, 92)).duplicate, true, "at-least-once redelivery");
    assert.equal((await send("xv2", 2, 92, "KIORLY_VAULT", "evt_labstruct_")).duplicate, true, "the relay's vault copy of the same version is not stored twice");
    assert.equal((await send("xv1", 1, 85)).duplicate, true, "a lower version never comes back");
    assert.deepEqual(await liveValues(o.id), [92]);
  });

  it("the relay path keeps its rule: no evidence, values under the Clinic's LAB_RESULTS grant", async () => {
    const o = await newOrder();
    await releasedD(o, "rr1", 1);
    assert.equal((await structured(o, "rr1", 1, 140, null)).applied, true);
    const a = await prisma.auditLog.findFirstOrThrow({ where: { tenantId, action: "LAB_STRUCTURED_RESULTS_STORED", resourceId: o.id } });
    assert.equal((a.metadata as Record<string, unknown>).consentBasis, "RECORD_SHARE_LAB_RESULTS");
  });
});
