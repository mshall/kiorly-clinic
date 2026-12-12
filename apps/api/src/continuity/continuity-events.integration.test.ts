/**
 * Depth Master 06.06 to 06.08 (contracts 1.87.0): the Clinic senders and the pharmacy clarification round trip, behind clinic.continuity_events and
 * clinic.rx_clarification (both default OFF). Real Postgres (private database from DATABASE_URL).
 * Asserts: flag OFF sends nothing and records nothing new beyond the local review; flag ON sends ResultReviewed once per (order, version) with ids,
 * a closed outcome and times only; an amended version needs its own review; a recall instruction is sent once per encounter and never for a sample
 * patient; a clarification request is stored once, shown only to the prescriber, answered once with a closed outcome, and the answer event carries
 * ids and the outcome only; every payload validates against the pinned 1.87.0 schemas.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { buildWorld, cleanup } from "../home-visits/hv-test-kit";
import { RecordShareService } from "../marketplace/record-share.service";
import { MobilePushService } from "../mobile/mobile-push.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { EncountersService } from "../encounters/encounters.service";
import { ErxNoticeService } from "../clinical/erx-notices.service";
import { LabResultsService } from "../clinical/lab-results.service";
import { RxClarificationService } from "../clinical/rx-clarification.service";

const stamp = Date.now();
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const audit = new AuditService(p);
const on = new Set<string>();
const flags = { isEnabled: async (_t: string, k: string) => on.has(k) } as never;
const results = new LabResultsService(p, audit, new RecordShareService(p), new OutboxEventService(p), new MobilePushService(p), undefined, undefined, flags);
const clar = new RxClarificationService(p, new ErxNoticeService(p), audit, flags);

const api = join(__dirname, "../..");
const dir = join(dirname(createRequire(join(api, "package.json")).resolve("@kiorex/contracts/package.json")), "events");
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(JSON.parse(readFileSync(join(dir, "envelope.schema.json"), "utf8")));
const valid = (type: string, payload: unknown) => {
  const schema = JSON.parse(readFileSync(join(dir, `${type}.schema.json`), "utf8"));
  const v = ajv.compile(schema);
  const ok = v({ eventId: "e1", type, aggregateType: schema.properties.aggregateType.const, aggregateId: "a1", target: "KIOREX", occurredAt: new Date().toISOString(), data: payload });
  return ok ? null : JSON.stringify(v.errors);
};

describe("continuity senders and clarification round trip (flags default OFF)", () => {
  let tenantId = "", clinicId = "", patientId = "", sampleId = "", docId = "", otherDocId = "";
  let doc: JwtUser, other: JwtUser;
  const events = (type: string) => prisma.outboxEvent.findMany({ where: { tenantId, type }, orderBy: { createdAt: "asc" } });
  let n = 0;
  const release = async (version: number, orderId: string) => {
    await results.handleInbound({ type: "LabResultReleased", eventId: `ev-${stamp}-${orderId}-${version}`, data: { reportId: `rep-${orderId}-${version}`, reportVersion: version, labOrderId: orderId, labId: "lab_1", signedAt: new Date().toISOString() } });
    return prisma.labResultImport.findFirstOrThrow({ where: { tenantId, orderId, reportVersion: version } });
  };
  const newOrder = async () => (await prisma.clinicalOrder.create({ data: { tenantId, clinicId, patientId, kind: "LAB", status: "ORDERED", orderedAt: new Date(), createdByUserId: docId } as never })).id;

  before(async () => {
    await prisma.$connect();
    const w = await buildWorld(prisma, `cont${stamp}`);
    tenantId = w.tenantId; clinicId = w.clinicId;
    const d = await prisma.user.create({ data: { tenantId, email: `cont-${stamp}@example.test`, passwordHash: "x", displayName: "Dr Continuity", role: UserRole.PHYSICIAN, profession: "PHYSICIAN" } });
    const o = await prisma.user.create({ data: { tenantId, email: `conto-${stamp}@example.test`, passwordHash: "x", displayName: "Dr Other", role: UserRole.PHYSICIAN, profession: "PHYSICIAN" } });
    docId = d.id; otherDocId = o.id;
    doc = { userId: d.id, tenantId, role: d.role, email: d.email } as JwtUser;
    other = { userId: o.id, tenantId, role: o.role, email: o.email } as JwtUser;
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `CONT-${stamp}`, firstNameEn: "Salma", lastNameEn: "Continuity", gender: "UNKNOWN", phone: "+201055500197" } })).id;
    sampleId = (await prisma.patient.create({ data: { tenantId, mrn: `CONTS-${stamp}`, firstNameEn: "Sample", lastNameEn: "Patient", gender: "UNKNOWN", phone: "+201055500198", isSample: true } })).id;
  });
  after(async () => { await cleanup(prisma, tenantId).catch(() => undefined); await prisma.$disconnect(); });

  it("flag OFF: a review is recorded locally and nothing is sent", async () => {
    const orderId = await newOrder();
    const imp = await release(1, orderId);
    const r = await results.markReviewed(tenantId, doc, imp.id, "NO_ACTION");
    assert.equal(r.alreadyReviewed, false);
    assert.equal((await events("ResultReviewed")).length, 0);
  });

  it("flag ON: one ResultReviewed per (order, version), schema valid, ids and closed codes only; an amended version needs its own review", async () => {
    on.add("clinic.continuity_events");
    const orderId = await newOrder();
    const v1 = await release(1, orderId);
    await assert.rejects(() => results.markReviewed(tenantId, doc, v1.id, "looks fine"), /outcome/i);
    const a = await results.markReviewed(tenantId, doc, v1.id, "FOLLOW_UP_NEEDED");
    const again = await results.markReviewed(tenantId, doc, v1.id, "ESCALATED");
    assert.equal(a.alreadyReviewed, false);
    assert.equal(again.alreadyReviewed, true);
    let ev = (await events("ResultReviewed")).filter((e) => (e.payload as { referralRef: string }).referralRef === `lab:${orderId}`);
    assert.equal(ev.length, 1);
    const pl = ev[0]!.payload as Record<string, unknown>;
    assert.equal(valid("ResultReviewed", pl), null);
    assert.equal(pl.outcomeCode, "FOLLOW_UP_NEEDED");
    assert.equal(pl.version, 1);
    assert.deepEqual(Object.keys(pl).sort(), ["aggregateId", "aggregateType", "clinicId", "outcomeCode", "referralRef", "reviewedAt", "reviewedBy", "version"]);
    assert.equal(ev[0]!.target, "KIOREX");
    // a corrected version supersedes v1: v1 can no longer be reviewed, v2 needs its own review
    const v2 = await release(2, orderId);
    await assert.rejects(() => results.markReviewed(tenantId, doc, v1.id), /current version/i);
    await results.markReviewed(tenantId, doc, v2.id, "NO_ACTION");
    ev = (await events("ResultReviewed")).filter((e) => (e.payload as { referralRef: string }).referralRef === `lab:${orderId}`);
    assert.deepEqual(ev.map((e) => (e.payload as { version: number }).version), [1, 2]);
    await assert.rejects(() => results.markReviewed(tenantId, doc, "no-such-import"), NotFoundException);
  });

  it("recall instruction: one per encounter when ON, nothing when OFF, nothing for a sample patient", async () => {
    const enc = Object.create(EncountersService.prototype) as { sendRecallInstruction: (t: string, e: unknown, d: Date, i: Date) => Promise<void> };
    Object.assign(enc, { prisma, featureFlags: flags, logger: { warn: () => undefined } });
    const mk = (pid: string) => prisma.encounter.create({ data: { tenantId, clinicId, patientId: pid, clinicianId: docId, visitType: "Office visit" } as never });
    const e1 = await mk(patientId), e2 = await mk(sampleId), e3 = await mk(patientId);
    const due = new Date(Date.now() + 14 * 86400_000);
    on.delete("clinic.continuity_events");
    await enc.sendRecallInstruction(tenantId, e3, due, new Date());
    assert.equal((await events("RecallInstructionIssued")).length, 0);
    on.add("clinic.continuity_events");
    await enc.sendRecallInstruction(tenantId, e1, due, new Date());
    await enc.sendRecallInstruction(tenantId, e1, due, new Date());
    await enc.sendRecallInstruction(tenantId, e2, due, new Date());
    const ev = await events("RecallInstructionIssued");
    assert.equal(ev.length, 1);
    const pl = ev[0]!.payload as Record<string, unknown>;
    assert.equal(valid("RecallInstructionIssued", pl), null);
    assert.equal(pl.kind, "FOLLOW_UP");
    assert.equal(pl.patientRef, patientId);
  });

  it("clarification: OFF is inert; ON stores once, only the prescriber sees it, one answer, event carries ids and the outcome only", async () => {
    const e = await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: docId, visitType: "Office visit" } as never });
    const req = (id: string, extra: Record<string, unknown> = {}) => ({ eventId: `e-${id}`, data: { clarificationId: id, prescriptionId: e.id, clinicId, pharmacyRef: "ph_1", version: 1, reasonCode: "DOSE_OR_QUANTITY_QUERY", requestedAt: new Date().toISOString(), ...extra } });
    on.delete("clinic.rx_clarification");
    assert.equal((await clar.handleRequested(req(`clr-off-${stamp}`))).outcome, "DISABLED");
    assert.equal(await prisma.rxClarification.count({ where: { tenantId } }), 0);
    on.add("clinic.rx_clarification");
    const id = `clr-${stamp}-${++n}`;
    assert.equal((await clar.handleRequested(req(id))).outcome, "APPLIED");
    assert.equal((await clar.handleRequested(req(id))).outcome, "DUPLICATE");
    assert.equal((await clar.handleRequested(req(`${id}-bad`, { reasonCode: "free text here" }))).outcome, "IGNORED");
    assert.equal((await clar.handleRequested(req(`${id}-clinic`, { clinicId: "other-clinic" }))).outcome, "IGNORED");
    assert.equal(await prisma.rxClarification.count({ where: { tenantId } }), 1);
    const mine = await clar.list(tenantId, doc);
    assert.equal(mine.items.length, 1);
    assert.equal((await clar.list(tenantId, other)).items.length, 0);
    const rowId = (mine.items[0] as { id: string }).id;
    await assert.rejects(() => clar.answer(tenantId, other, rowId, "CANCELLED"), NotFoundException);
    await assert.rejects(() => clar.answer(tenantId, doc, rowId, "maybe"), /outcome/i);
    const a1 = await clar.answer(tenantId, doc, rowId, "CONFIRMED_AS_WRITTEN");
    const a2 = await clar.answer(tenantId, doc, rowId, "CANCELLED");
    assert.equal(a1.alreadyAnswered, false);
    assert.equal(a2.alreadyAnswered, true);
    const ev = await events("PrescriptionClarificationAnswered");
    assert.equal(ev.length, 1);
    const pl = ev[0]!.payload as Record<string, unknown>;
    assert.equal(valid("PrescriptionClarificationAnswered", pl), null);
    assert.equal(pl.outcome, "CONFIRMED_AS_WRITTEN");
    assert.equal(otherDocId.length > 0, true);
  });
});
