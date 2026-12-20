import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { HttpException } from "@nestjs/common";
import { ErxPrescriberGate, UserRole } from "@prisma/client";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { DrugCatalogService } from "./drug-catalog.service";
import { RxSafetyCheckService } from "./rx-safety-check.service";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import { EncountersService } from "../encounters/encounters.service";
import { RecordShareService } from "../marketplace/record-share.service";
import { MessagingService } from "../messaging/messaging.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { MessagingConsentService } from "../patients/messaging-consent.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import type { UsageMeterService } from "../usage/usage-meter.service";
import { RxShareService } from "./rx-share.service";
import { buildWorld, cleanup } from "../home-visits/hv-test-kit";

const stamp = Date.now();
const prisma = createPrismaClient();
const prismaSvc = prisma as unknown as PrismaService;
const audit = new AuditService(prismaSvc);

function rx(): RxShareService {
  const consent = new MessagingConsentService(prismaSvc, audit, new ConsentPolicyService(prismaSvc, audit));
  const usage = { assertWhatsAppQuota: async () => undefined } as unknown as UsageMeterService;
  return new RxShareService(prismaSvc, new MessagingService(prismaSvc, consent, usage), audit, new RecordShareService(prismaSvc), new OutboxEventService(prismaSvc));
}
function encounters(): EncountersService {
  return new EncountersService(
    prismaSvc, {} as never, {} as never, {} as never, new DrugCatalogService(prismaSvc), new RxSafetyCheckService(prismaSvc), audit,
    { put: async () => undefined, deleteObject: async () => undefined } as never, {} as never,
    { shareAfterSignOff: async () => null } as never, { emitStatusChange: async () => undefined } as never, { enqueueProcessDocument: async () => undefined } as never,
  );
}
const dir = join(process.cwd(), "openapi", "events");
const load = (n: string) => JSON.parse(readFileSync(join(dir, `${n}.schema.json`), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(load("envelope"));
const vCancelled = ajv.compile(load("PrescriptionCancelled"));
const vSuperseded = ajv.compile(load("PrescriptionSuperseded"));
const envelope = (type: string, aggregateId: string, data: Record<string, unknown>) => ({ eventId: "e1", type, aggregateType: "Prescription", aggregateId, target: "KIORLY", occurredAt: new Date().toISOString(), data });

describe("ERX P2-6 (clinic): PrescriptionCancelled and PrescriptionSuperseded through the transactional outbox", () => {
  let tenantId: string;
  let clinicId: string;
  let originalGate: ErxPrescriberGate;
  let doc: JwtUser;
  let docId: string;
  let patientId: string;
  let samplePatientId: string;
  const encIds: string[] = [];

  async function newVisit(opts: { patient?: string } = {}) {
    const enc = await prisma.encounter.create({
      data: {
        tenantId, clinicId, patientId: opts.patient ?? patientId, clinicianId: docId, visitType: "Office visit",
        medications: { create: { tenantId, drugName: "Panadol 500mg", dosage: "1 tab", frequency: "TID", duration: "5 days", quantity: 10, quantityUnit: "tablet" } },
      },
    });
    encIds.push(enc.id);
    return enc.id;
  }
  const events = (type: string, ids: string[]) => prisma.outboxEvent.findMany({ where: { tenantId, type, aggregateId: { in: ids } }, orderBy: { createdAt: "asc" } });

  before(async () => {
    await prisma.$connect();
    // own organisation (never the shared seeded one): the eRx prescriber gate is a per-organisation setting other test files change in parallel
    const own = await buildWorld(prisma, `erxp2${stamp}`);
    tenantId = own.tenantId;
    clinicId = own.clinicId;
    originalGate = (await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).erxRequireVerifiedPrescriber;
    await prisma.tenant.update({ where: { id: tenantId }, data: { erxRequireVerifiedPrescriber: "OFF" } });
    const u = await prisma.user.create({ data: { tenantId, email: `erxp26-${stamp}@example.test`, passwordHash: "x", displayName: "Dr Lifecycle", role: UserRole.PHYSICIAN, profession: "PHYSICIAN" } });
    docId = u.id;
    doc = { userId: u.id, tenantId, role: u.role, email: u.email } as JwtUser;
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `ERX26-${stamp}`, firstNameEn: "Laila", lastNameEn: "Hamdy", gender: "UNKNOWN", phone: "+201055500098" } })).id;
    samplePatientId = (await prisma.patient.create({ data: { tenantId, mrn: `ERX26S-${stamp}`, firstNameEn: "Sample", lastNameEn: "Person", gender: "UNKNOWN", phone: "+201055500097", isSample: true } })).id;
    await prisma.patientRecordShareConsent.upsert({
      where: { patientId_scope: { patientId, scope: "PRESCRIPTIONS" } },
      create: { tenantId, patientId, scope: "PRESCRIPTIONS", granted: true, source: "test" },
      update: { granted: true, revokedAt: null },
    });
  });

  after(async () => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { erxRequireVerifiedPrescriber: originalGate } }).catch(() => undefined);
    await prisma.outboxEvent.deleteMany({ where: { tenantId, aggregateType: "Prescription", OR: [{ aggregateId: { in: encIds } }, ...encIds.map((e) => ({ aggregateId: `${e}:v2` }))] } }).catch(() => undefined);
    await prisma.encounter.deleteMany({ where: { id: { in: encIds } } }).catch(() => undefined);
    await prisma.patientRecordShareConsent.deleteMany({ where: { patientId } }).catch(() => undefined);
    await prisma.patient.deleteMany({ where: { id: { in: [patientId, samplePatientId] } } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { actorId: docId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: docId } }).catch(() => undefined);
    await prisma.$disconnect();
    await cleanup(prisma, tenantId).catch(() => undefined);
  });

  it("cancel after hand-off writes ONE PrescriptionCancelled with a closed reason code, no free text, no PHI; a repeat and a parallel cancel add nothing", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await rx().handoffToPharmacy(tenantId, id, doc);
    await assert.rejects(() => rx().cancel(tenantId, id, doc, "Wrong patient", "NOT_A_CODE"), HttpException);
    assert.equal((await events("PrescriptionCancelled", [id])).length, 0, "a refused request writes nothing");

    const [a, b] = await Promise.all([
      rx().cancel(tenantId, id, doc, "Patient Laila Hamdy has a penicillin allergy, issued in error", "ISSUED_IN_ERROR"),
      rx().cancel(tenantId, id, doc, "Patient Laila Hamdy has a penicillin allergy, issued in error", "ISSUED_IN_ERROR"),
    ]);
    assert.equal([a, b].filter((r) => !r.alreadyCancelled).length, 1, "exactly one cancel wins");
    const rows = await events("PrescriptionCancelled", [id]);
    assert.equal(rows.length, 1);
    const row = rows[0]!;
    assert.equal(row.status, "PENDING");
    assert.equal(row.target, "KIORLY");
    assert.equal(row.aggregateType, "Prescription");
    const p = row.payload as Record<string, any>;
    assert.ok(vCancelled(envelope("PrescriptionCancelled", id, p)), JSON.stringify(vCancelled.errors));
    assert.equal(p.prescriptionId, id);
    assert.equal(p.version, 1);
    assert.equal(p.reasonCode, "ISSUED_IN_ERROR");
    assert.equal(p.cancelledBy.id, docId);
    assert.equal(p.patientRef, patientId);
    const snap = await prisma.prescriptionSnapshot.findFirstOrThrow({ where: { encounterId: id } });
    assert.equal(p.digestSha256, snap.digestSha256);
    const json = JSON.stringify(p);
    for (const phi of ["Laila", "Hamdy", "penicillin", "allergy", "Panadol", "error, "]) assert.ok(!json.includes(phi), `payload must not contain ${phi}`);
    assert.equal((await rx().cancel(tenantId, id, doc, "again", "OTHER")).alreadyCancelled, true);
    assert.equal((await events("PrescriptionCancelled", [id])).length, 1);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { resourceId: id, action: "RX_CANCELLED" } });
    assert.equal((audit.metadata as Record<string, unknown>).outboxEventId, row.id);
  });

  it("cancel without a reason code defaults to OTHER", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await rx().handoffToPharmacy(tenantId, id, doc);
    await rx().cancel(tenantId, id, doc, "no code given");
    assert.equal(((await events("PrescriptionCancelled", [id]))[0]!.payload as Record<string, unknown>).reasonCode, "OTHER");
  });

  it("a Rx that never left the Clinic, or belongs to a sample patient, announces nothing (the patient agreed to nothing)", async () => {
    const local = await newVisit();
    await encounters().finalize(tenantId, doc, local);
    const res = await rx().cancel(tenantId, local, doc, "printed only", "OTHER");
    assert.equal(res.cancelled, true);
    assert.equal((await events("PrescriptionCancelled", [local])).length, 0);
    const sample = await newVisit({ patient: samplePatientId });
    await encounters().finalize(tenantId, doc, sample);
    await prisma.outboxEvent.create({ data: { tenantId, type: "PRESCRIPTION_SHARED", aggregateType: "Encounter", aggregateId: sample, payload: {}, target: "KIORLY", status: "SENT" } });
    await rx().cancel(tenantId, sample, doc, "sample cancel", "OTHER");
    assert.equal((await events("PrescriptionCancelled", [sample])).length, 0);
    await prisma.outboxEvent.deleteMany({ where: { tenantId, aggregateId: sample } });
  });

  it("the vault copy alone (PRESCRIPTION_SHARED, no pharmacy hand-off) also counts as having left the Clinic", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await prisma.outboxEvent.create({ data: { tenantId, type: "PRESCRIPTION_SHARED", aggregateType: "Encounter", aggregateId: id, payload: {}, target: "KIORLY", status: "SENT" } });
    await rx().cancel(tenantId, id, doc, "vault copy cancelled", "PATIENT_REQUEST");
    const rows = await events("PrescriptionCancelled", [id]);
    assert.equal(rows.length, 1);
    assert.equal((rows[0]!.payload as Record<string, unknown>).reasonCode, "PATIENT_REQUEST");
    await prisma.outboxEvent.deleteMany({ where: { tenantId, type: "PRESCRIPTION_SHARED", aggregateId: id } });
  });

  it("amend after hand-off writes PrescriptionSuperseded for the old version naming the new one, in the amend transaction; the re-sign adds no second event", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await rx().handoffToPharmacy(tenantId, id, doc);
    const v1 = await prisma.prescriptionSnapshot.findFirstOrThrow({ where: { encounterId: id, version: 1 } });
    await encounters().amend(tenantId, doc, id, "Change the dose");
    const rows = await events("PrescriptionSuperseded", [id]);
    assert.equal(rows.length, 1);
    const p = rows[0]!.payload as Record<string, any>;
    assert.ok(vSuperseded(envelope("PrescriptionSuperseded", id, p)), JSON.stringify(vSuperseded.errors));
    assert.deepEqual([p.prescriptionId, p.supersededBy, p.version, p.supersededByVersion, p.reasonCode, p.digestSha256], [id, `${id}:v2`, 1, 2, "AMENDED", v1.digestSha256]);
    const json = JSON.stringify(p);
    for (const phi of ["Laila", "Hamdy", "Panadol", "Change the dose"]) assert.ok(!json.includes(phi), `payload must not contain ${phi}`);

    await prisma.encounterMedication.updateMany({ where: { encounterId: id }, data: { dosage: "2 tabs" } });
    await encounters().finalize(tenantId, doc, id);
    const h2 = await rx().handoffToPharmacy(tenantId, id, doc);
    assert.equal((await prisma.outboxEvent.findUniqueOrThrow({ where: { id: h2.eventId } })).aggregateId, `${id}:v2`, "the event names the version PrescriptionIssued then delivers");
    assert.equal((await events("PrescriptionSuperseded", [id, `${id}:v2`])).length, 1);

    // amend again: v2 is now the superseded one and v3 the named successor
    await encounters().amend(tenantId, doc, id, "Second change");
    const second = await events("PrescriptionSuperseded", [`${id}:v2`]);
    assert.equal(second.length, 1);
    assert.deepEqual([(second[0]!.payload as Record<string, unknown>).supersededBy, (second[0]!.payload as Record<string, unknown>).supersededByVersion], [`${id}:v3`, 3]);
  });

  it("cancelling a version that was already superseded (amended, not yet re-signed) adds no cancel event; the supersede already told the consumers", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await rx().handoffToPharmacy(tenantId, id, doc);
    await encounters().amend(tenantId, doc, id, "oops");
    assert.equal((await rx().cancel(tenantId, id, doc, "cancel the amended one", "OTHER")).cancelled, true);
    assert.equal((await events("PrescriptionCancelled", [id])).length, 0);
    assert.equal((await events("PrescriptionSuperseded", [id])).length, 1);
  });

  it("the event and the state change commit together: when the outbox write fails the snapshot stays ISSUED and the tokens stay live", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await rx().handoffToPharmacy(tenantId, id, doc);
    const tok = await rx().printable(tenantId, id, doc);
    // A poisoned outbox row type makes the in-transaction write fail: swap the model on a throwaway client.
    const failing = Object.create(prismaSvc, {
      $transaction: { value: (fn: (tx: unknown) => Promise<unknown>) => (prismaSvc as unknown as { $transaction: (f: (tx: unknown) => Promise<unknown>) => Promise<unknown> }).$transaction(async (tx) => fn(new Proxy(tx as object, { get: (t, k) => (k === "outboxEvent" ? { findFirst: async (a: { where: { OR?: unknown } }) => (a.where.OR ? { id: "left" } : null), create: async () => { throw new Error("outbox down"); } } : (t as Record<string | symbol, unknown>)[k]) }))) },
    }) as PrismaService;
    const consent = new MessagingConsentService(prismaSvc, audit, new ConsentPolicyService(prismaSvc, audit));
    const broken = new RxShareService(failing, new MessagingService(prismaSvc, consent, { assertWhatsAppQuota: async () => undefined } as unknown as UsageMeterService), audit, new RecordShareService(prismaSvc), new OutboxEventService(prismaSvc));
    await assert.rejects(() => broken.cancel(tenantId, id, doc, "will roll back", "OTHER"), /outbox down/);
    assert.equal((await prisma.prescriptionSnapshot.findFirstOrThrow({ where: { encounterId: id } })).status, "ISSUED");
    assert.equal(await prisma.prescriptionVerificationToken.count({ where: { encounterId: id, revokedAt: { not: null } } }), 0);
    assert.equal((await events("PrescriptionCancelled", [id])).length, 0);
    assert.equal((await rx().verify(decodeURIComponent(tok.verifyUrl!.split("/rx/")[1]!))).status, "VALID");
    // and it still works afterwards
    assert.equal((await rx().cancel(tenantId, id, doc, "now for real", "OTHER")).alreadyCancelled, false);
    assert.equal((await events("PrescriptionCancelled", [id])).length, 1);
  });
  it("state (read endpoint for the doctor panel): issued, then superseded plus awaiting re-sign, then cancelled; sentToPharmacy follows the hand-off; other doctors are refused", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await rx().printable(tenantId, id, doc);
    let st = await rx().state(tenantId, id, doc);
    assert.deepEqual([st.versions.length, st.versions[0]!.version, st.versions[0]!.status, st.sentToPharmacy, st.awaitingResign], [1, 1, "ISSUED", false, false]);
    await rx().handoffToPharmacy(tenantId, id, doc);
    assert.equal((await rx().state(tenantId, id, doc)).sentToPharmacy, true);
    await encounters().amend(tenantId, doc, id, "Change the dose");
    st = await rx().state(tenantId, id, doc);
    assert.deepEqual([st.versions[0]!.status, st.awaitingResign], ["SUPERSEDED", true]);
    assert.ok(st.versions[0]!.supersededAt);
    await prisma.encounterMedication.updateMany({ where: { encounterId: id }, data: { dosage: "2 tabs" } });
    await encounters().finalize(tenantId, doc, id);
    await rx().printable(tenantId, id, doc);
    st = await rx().state(tenantId, id, doc);
    assert.deepEqual(st.versions.map((v) => [v.version, v.status]), [[2, "ISSUED"], [1, "SUPERSEDED"]]);
    assert.equal(st.awaitingResign, false);
    await rx().cancel(tenantId, id, doc, "Issued in error (state test)", "ISSUED_IN_ERROR");
    st = await rx().state(tenantId, id, doc);
    assert.equal(st.versions[0]!.status, "CANCELLED");
    assert.equal(st.versions[0]!.cancelReason, "Issued in error (state test)");
    assert.ok(st.versions[0]!.cancelledAt);
    const other = { ...doc, userId: "someone-else" } as JwtUser;
    await assert.rejects(() => rx().state(tenantId, id, other), HttpException);
    await assert.rejects(() => rx().state(tenantId, "no-such-encounter", doc), HttpException);
  });
});
