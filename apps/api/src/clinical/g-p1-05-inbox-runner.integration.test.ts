/**
 * G-P1-05: the Clinic's lab event inbox on the shared @kiorly/engines InboxRunner, behind INBOUND_INBOX_RUNNER (OFF by default). Real Postgres.
 * Duplicate, transient failure (with the natural-key claim released so the retry is not lost), dead letter after the limit, admin-only
 * org-scoped audited replay, and 4xx pass-through. Flag off = the previous path.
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
import { ForbiddenException, NotFoundException, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { LabResultsService } from "./lab-results.service";
import { InboundDeadLetterService } from "./inbound-dead-letter.service";
import { InboundInboxService } from "./inbound-inbox.service";
import { bypassImmutable } from "../common/test-immutable-bypass.fixture";

const stamp = Date.now();
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const audit = new AuditService(p);
const orders = new LabOrdersService(p, audit, new RecordShareService(p), new OutboxEventService(p));
process.env.INBOUND_INBOX_MAX_ATTEMPTS = "2";
const inbox = new InboundInboxService(p, audit);
const dlq = new InboundDeadLetterService(p, audit);
const fault = { failTx: 0 };
// the handlers' own transactions fail while fault.failTx > 0 (after their natural-key claim was written): a transient failure
const flaky = new Proxy(p, { get(t, k) { if (k === "$transaction" && fault.failTx > 0) return async () => { fault.failTx--; throw new Error("synthetic transient database failure"); }; const v = (t as never)[k]; return typeof v === "function" ? (v as Function).bind(t) : v; } }) as PrismaService;
const results = new LabResultsService(flaky, audit, new RecordShareService(p), new OutboxEventService(p), new MobilePushService(p), dlq, inbox);
results.onModuleInit();

describe("G-P1-05 Clinic lab inbox on the shared InboxRunner (INBOUND_INBOX_RUNNER)", () => {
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
    const labRef = `lab_ord_gp105_${stamp}_${k}`;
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
  const records = () => prisma.inboundInboxRecord.findMany({ where: { tenantId } });
  const admin = () => ({ userId: doc.userId, tenantId, role: UserRole.GROUP_ADMIN, email: "a@x", additionalRoles: [] }) as JwtUser;
  const imports = (orderId: string) => prisma.labResultImport.findMany({ where: { tenantId, orderId }, orderBy: { reportVersion: "asc" }, include: { values: true } });
  const pushes = () => prisma.mobilePush.count({ where: { tenantId, templateId: "LAB_REPORT_CORRECTED" } });

  before(async () => {
    await prisma.$connect();
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    tenantId = (await prisma.tenant.create({ data: { name: `GP105 ${stamp}`, marketId: market.id, deploymentCell: "frankfurt", baseCurrency: "EGP" } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "GP105 Clinic", nameAr: "عيادة", addressEn: "x", addressAr: "ا", country: "EG", city: "Cairo", locationUrl: "https://maps.example/x", timezone: "Africa/Cairo", phone: `2011${stamp % 10000000}`, email: `gp105.${stamp}@example.com`, licenseNumber: `EG-GP105-${stamp}`, defaultCurrency: "EGP" } })).id;
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `GP105-${stamp}`, firstNameEn: "Synthetic", lastNameEn: "Correction", gender: Gender.F, phone: `2015${String(stamp).slice(-8)}`, homeBranchId: clinicId } })).id;
    const d = await prisma.user.create({ data: { tenantId, email: `gp105-${stamp}@example.test`, passwordHash: "x", displayName: "Dr Synthetic", role: UserRole.PHYSICIAN, profession: "PHYSICIAN" } });
    docId = d.id;
    doc = { userId: d.id, tenantId, role: d.role, email: d.email } as JwtUser;
    await prisma.clinicianVerification.create({ data: { userId: d.id, tenantId, status: VerificationStatus.VERIFIED, verifiedProfession: "PHYSICIAN", nextReverifyAt: new Date(Date.now() + 86_400_000 * 90), verifiedAt: new Date(), syndicateNumber: `SYN-GP105-${stamp}` } });
    await prisma.patientRecordShareConsent.create({ data: { tenantId, patientId, scope: "LAB_RESULTS", granted: true, source: "test" } }); // a lab order needs it
  });
  after(async () => {
    await bypassImmutable(prisma, (tx) => tx.labOrderSnapshot.deleteMany({ where: { tenantId: tenantId } })).catch(() => undefined);
    for (const m of ["inboundInboxRecord", "mobilePush", "labInboundEvent", "labResultValue", "labResultImport", "labOrderVerificationToken", "labOrderSnapshot", "outboxEvent", "auditLog", "patientRecordShareConsent"] as const) {
      await (prisma[m] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }).deleteMany({ where: { tenantId } }).catch(() => undefined);
    }
    await prisma.clinicalOrderItem.deleteMany({ where: { order: { tenantId } } }).catch(() => undefined);
    for (const m of ["clinicalOrder", "patient", "clinicianVerification", "user", "clinic"] as const) await (prisma[m] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }).deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("flag off: exactly the previous path, no runner record", async () => {
    delete process.env.INBOUND_INBOX_RUNNER;
    const o = await newOrder();
    assert.equal((await releasedD(o, "off1", 1)).applied, true);
    assert.equal((await records()).length, 0);
  });

  it("on: applied once, the record is PROCESSED and a redelivery is a duplicate (no second effect)", async () => {
    process.env.INBOUND_INBOX_RUNNER = "true";
    try {
      const o = await newOrder();
      assert.equal((await releasedD(o, "on1", 1)).applied, true);
      assert.equal((await releasedD(o, "on1", 1)).applied, false);
      const r = (await records()).filter((x) => x.eventType === "LabResultReleased");
      assert.equal(r.length, 1);
      assert.deepEqual([r[0]!.state, r[0]!.consumer], ["PROCESSED", "lab-events"]); // run mode counts deliveries; the handler's natural key stops the second effect
      assert.equal(r[0]!.payload, null, "a processed record keeps no payload");
      assert.equal((await imports(o.id)).length, 1);
    } finally { delete process.env.INBOUND_INBOX_RUNNER; }
  });

  it("a transient failure answers 503, releases the natural-key claim, and the retry applies the event exactly once", async () => {
    process.env.INBOUND_INBOX_RUNNER = "true";
    try {
      const o = await newOrder();
      fault.failTx = 1;
      await assert.rejects(releasedD(o, "tr1", 1), ServiceUnavailableException);
      const rec = (await records()).find((x) => x.eventType === "LabResultReleased" && (x.payload as { data?: { reportId?: string } } | null)?.data?.reportId === "tr1")!;
      assert.deepEqual([rec.state, rec.attempts], ["FAILED", 1]);
      assert.equal(await prisma.labInboundEvent.count({ where: { tenantId, eventKey: "released:tr1:1" } }), 0, "the claim was released (without it the retry would be a silent duplicate)");
      assert.equal((await imports(o.id)).length, 0);
      // pin the backoff window: under full-suite load the real backoff can elapse before the redelivery, which made this assertion flaky
      await prisma.inboundInboxRecord.update({ where: { id: rec.id }, data: { nextAttemptAt: new Date(Date.now() + 60_000) } });
      await assert.rejects(releasedD(o, "tr1", 1), ServiceUnavailableException, "an early redelivery is NOT_DUE");
      await prisma.inboundInboxRecord.update({ where: { id: rec.id }, data: { nextAttemptAt: new Date(Date.now() - 1000) } });
      assert.equal((await releasedD(o, "tr1", 1)).applied, true);
      assert.equal((await imports(o.id)).length, 1);
      assert.equal((await prisma.inboundInboxRecord.findUniqueOrThrow({ where: { id: rec.id } })).state, "PROCESSED");
    } finally { delete process.env.INBOUND_INBOX_RUNNER; fault.failTx = 0; }
  });

  it("after the attempt limit the event is dead-lettered (200 deadLettered, audited); replay is admin-only, org-scoped, audited and applies once", async () => {
    process.env.INBOUND_INBOX_RUNNER = "true";
    try {
      const o = await newOrder();
      fault.failTx = 10;
      await assert.rejects(releasedD(o, "dl1", 1), ServiceUnavailableException);
      const rec = (await records()).find((x) => (x.payload as { data?: { reportId?: string } } | null)?.data?.reportId === "dl1")!;
      await prisma.inboundInboxRecord.update({ where: { id: rec.id }, data: { nextAttemptAt: new Date(Date.now() - 1000) } });
      assert.deepEqual(await releasedD(o, "dl1", 1), { applied: false, deadLettered: true, type: "LabResultReleased" });
      assert.equal((await prisma.inboundInboxRecord.findUniqueOrThrow({ where: { id: rec.id } })).state, "DEAD");
      assert.equal(await prisma.auditLog.count({ where: { tenantId, action: "INBOUND_EVENT_DEAD_LETTERED" } }), 1);
      fault.failTx = 0;
      const nurse = { ...admin(), role: UserRole.NURSE } as JwtUser;
      await assert.rejects(inbox.replay(nurse, dlq, rec.id), UnauthorizedException);
      await assert.rejects(inbox.replay({ ...admin(), tenantId: "another-org" } as JwtUser, dlq, rec.id), NotFoundException, "another organisation cannot see or replay it");
      const listed = await inbox.list(admin(), dlq);
      assert.ok(listed.items.some((i) => i.id === rec.id && i.state === "DEAD"));
      assert.deepEqual(await inbox.replay(admin(), dlq, rec.id), { eventId: rec.eventId, outcome: "APPLIED" });
      assert.equal((await imports(o.id)).length, 1);
      assert.equal((await prisma.inboundInboxRecord.findUniqueOrThrow({ where: { id: rec.id } })).state, "PROCESSED");
      assert.equal(await prisma.auditLog.count({ where: { tenantId, action: { in: ["INBOUND_EVENT_REPLAY_REQUESTED", "INBOUND_EVENT_REPLAYED"] }, resourceId: rec.id } }), 2);
      assert.equal((await releasedD(o, "dl1", 1)).applied, false, "a redelivery after the replay is a duplicate");
      void ForbiddenException;
    } finally { delete process.env.INBOUND_INBOX_RUNNER; fault.failTx = 0; }
  });

  it("4xx answers pass through untouched and leave no record (unknown order, invalid payload)", async () => {
    process.env.INBOUND_INBOX_RUNNER = "true";
    try {
      const before = (await records()).length;
      await assert.rejects(results.handleInbound({ type: "LabResultReleased", data: { reportId: "x", orderId: "no-such-order", reportVersion: 1 } }), NotFoundException);
      const o = await newOrder();
      await assert.rejects(results.handleInbound({ type: "LabResultReleased", data: { orderId: o.labRef, labOrderId: o.id } }));
      assert.equal((await records()).length, before);
    } finally { delete process.env.INBOUND_INBOX_RUNNER; }
  });
});
