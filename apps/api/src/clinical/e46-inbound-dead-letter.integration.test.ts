import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NotFoundException, UnauthorizedException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { RecordShareService } from "../marketplace/record-share.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { INBOUND_DLQ_MAX_ATTEMPTS, InboundDeadLetterRetentionScheduler, InboundDeadLetterService, openEnvelope } from "./inbound-dead-letter.service";
import { LabResultsService } from "./lab-results.service";

/**
 * E46 inbox dead-letter + org-scoped replay, against real Postgres.
 *  - flag OFF (default): a failed delivery writes nothing extra and is answered exactly as before (error rethrown, redelivery = duplicate);
 *  - flag ON: the claimed-then-failed event becomes FAILED (DEAD after 5 attempts) with its envelope, and an administrator of THAT organisation
 *    can replay it; another organisation, a non-administrator and a replay with the flag off are refused; every replay is audited.
 */
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const audit = new AuditService(p);
const dlq = new InboundDeadLetterService(p, audit);
const results = new LabResultsService(p, audit, new RecordShareService(p), new OutboxEventService(p), undefined, dlq);

describe("E46 inbound dead-letter and replay", () => {
  const stamp = Date.now();
  const T: { id: string; clinicId: string; patientId: string; admin: JwtUser; desk: JwtUser; orderId: string }[] = [];
  let failNotify = true;

  async function org(tag: string) {
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const tenantId = (await prisma.tenant.create({ data: { name: `E46 ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    const clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: `E46 ${tag}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "S", addressAr: "ش", locationUrl: "https://maps.example/e46", timezone: base.timezone, phone: base.phone, email: `e46.${tag}.${stamp}@example.com`, licenseNumber: `E46${tag}-${stamp}`, defaultCurrency: base.defaultCurrency } })).id;
    const mk = async (role: UserRole, n: string) => { const u = await prisma.user.create({ data: { tenantId, email: `e46.${tag}.${n}.${stamp}@example.com`, passwordHash: "x", displayName: n, role } }); return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser; };
    const admin = await mk(UserRole.GROUP_ADMIN, "admin"); const desk = await mk(UserRole.RECEPTIONIST, "desk");
    const patientId = (await prisma.patient.create({ data: { tenantId, mrn: `E46${tag}-${stamp}`, firstNameEn: "In", lastNameEn: "Box", gender: "UNKNOWN", phone: `+2010555${tag === "A" ? "46001" : "46002"}` } })).id;
    const order = await prisma.clinicalOrder.create({ data: { tenantId, clinicId, patientId, kind: "LAB", status: "ORDERED", items: { create: { nameEn: "CBC" } } } });
    return { id: tenantId, clinicId, patientId, admin, desk, orderId: order.id };
  }
  const event = (t: (typeof T)[number], alertId: string) => ({ type: "LabCriticalEscalated", data: { orderId: t.orderId, alertId, level: 2 } });

  const prevKey = process.env.HOME_VISIT_ADDRESS_ENCRYPTION_KEY;
  before(async () => {
    process.env.HOME_VISIT_ADDRESS_ENCRYPTION_KEY = "b".repeat(64); // the PHI cipher key: the dead-letter is ON only with it
    await prisma.$connect();
    T.push(await org("A"), await org("B"));
    // the effect fails after the claim: the critical-alert notification throws while enabled
    (results as unknown as { notifyDoctor: () => Promise<void> }).notifyDoctor = async () => { if (failNotify) throw new Error("push provider down"); };
  });
  after(async () => {
    delete process.env.INBOUND_DLQ_ENABLED;
    if (prevKey === undefined) delete process.env.HOME_VISIT_ADDRESS_ENCRYPTION_KEY; else process.env.HOME_VISIT_ADDRESS_ENCRYPTION_KEY = prevKey;
    for (const t of T) { await prisma.auditLog.deleteMany({ where: { tenantId: t.id } }).catch(() => undefined); await prisma.tenant.delete({ where: { id: t.id } }).catch(() => undefined); }
    await prisma.$disconnect();
  });

  it("kill switch INBOUND_DLQ_ENABLED=false: identical behaviour. A failing delivery rethrows, the claim stays PROCESSED, no envelope is kept, redelivery is a duplicate, endpoints answer 404", async () => {
    process.env.INBOUND_DLQ_ENABLED = "false"; failNotify = true;
    const [A] = T;
    await assert.rejects(results.handleInbound(event(A!, "off-1")), /push provider down/);
    const row = await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: "critical:off-1:2" } });
    assert.equal(row.state, "PROCESSED");
    assert.equal(row.envelope, null);
    assert.equal(row.attempts, 0);
    assert.deepEqual(await results.handleInbound(event(A!, "off-1")), { applied: false, duplicate: true, type: "LabCriticalEscalated" });
    await assert.rejects(dlq.replay(A!.admin, row.id, async () => ({})), NotFoundException);
  });

  it("flag ON: a claimed-then-failed delivery becomes FAILED with its envelope; the error and the duplicate answer are unchanged", async () => {
    process.env.INBOUND_DLQ_ENABLED = "true"; failNotify = true;
    const [A] = T;
    await assert.rejects(results.handleInbound(event(A!, "on-1")), /push provider down/);
    const row = await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: "critical:on-1:2" } });
    assert.equal(row.state, "FAILED");
    assert.equal(row.attempts, 1);
    assert.match(row.lastError ?? "", /push provider down/);
    // W340: the envelope is encrypted at rest (no plaintext field of the event can be found in the stored JSON) and opens only for its own tenant and event key
    const stored = JSON.stringify(row.envelope);
    assert.ok(!stored.includes("on-1") && !stored.includes(A!.orderId), "no plaintext field in the stored envelope");
    assert.equal((row.envelope as { sealed?: string }).sealed, "v1");
    assert.deepEqual((openEnvelope(A!.id, "critical:on-1:2", row.envelope) as { data: { alertId: string } }).data.alertId, "on-1");
    assert.equal(openEnvelope(A!.id, "critical:other:2", row.envelope), undefined, "another event key does not open it");
    assert.equal(openEnvelope(T[1]!.id, "critical:on-1:2", row.envelope), undefined, "another organisation does not open it");
    assert.deepEqual(await results.handleInbound(event(A!, "on-1")), { applied: false, duplicate: true, type: "LabCriticalEscalated" }, "redelivery still answered as before");
  });

  it("client errors and failures before the claim are never dead-lettered", async () => {
    process.env.INBOUND_DLQ_ENABLED = "true";
    const [A] = T;
    const before = await prisma.labInboundEvent.count({ where: { tenantId: A!.id } });
    await assert.rejects(results.handleInbound({ type: "LabCriticalEscalated", data: { orderId: "nope", alertId: "x", level: 1 } }), NotFoundException);
    await assert.rejects(results.handleInbound({ type: "Nope", data: {} }), /Unsupported event type/);
    assert.equal(await prisma.labInboundEvent.count({ where: { tenantId: A!.id } }), before);
  });

  it("replay is org-scoped, admin-only and audited; success clears the envelope and records who replayed", async () => {
    process.env.INBOUND_DLQ_ENABLED = "true";
    const [A, B] = T;
    const row = await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: "critical:on-1:2" } });
    const handle = (e: unknown) => results.handleInbound(e as never);
    await assert.rejects(dlq.replay(B!.admin, row.id, handle), NotFoundException, "another organisation's administrator cannot see or replay it");
    await assert.rejects(dlq.replay(A!.desk, row.id, handle), UnauthorizedException, "a non-administrator cannot replay");
    assert.equal((await dlq.list(B!.admin)).items.length, 0, "B sees none of A's events");
    assert.ok((await dlq.list(A!.admin)).items.some((i) => i.id === row.id));
    failNotify = false;
    const r = await dlq.replay(A!.admin, row.id, handle);
    assert.equal(r.replayed, true);
    const after = await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: "critical:on-1:2" } });
    assert.equal(after.state, "PROCESSED");
    assert.equal(after.envelope, null);
    assert.equal(after.replayedBy, A!.admin.userId);
    assert.ok(after.replayedAt);
    assert.equal(await prisma.labCriticalAlert.count({ where: { tenantId: A!.id, alertId: "on-1" } }), 1, "the effect applied once");
    const acts = (await prisma.auditLog.findMany({ where: { tenantId: A!.id, resource: "LabInboundEvent" } })).map((a) => a.action);
    assert.ok(acts.includes("INBOUND_EVENT_REPLAY_REQUESTED") && acts.includes("INBOUND_EVENT_REPLAYED"));
    await assert.rejects(dlq.replay(A!.admin, row.id, handle), NotFoundException, "a processed event cannot be replayed again");
  });

  it("a replay that fails again keeps the event (attempts + 1) and goes DEAD at the limit; the event is never lost", async () => {
    process.env.INBOUND_DLQ_ENABLED = "true"; failNotify = true;
    const [A] = T;
    await assert.rejects(results.handleInbound(event(A!, "dead-1")), /push provider down/);
    const handle = (e: unknown) => results.handleInbound(e as never);
    let id = (await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: "critical:dead-1:2" } })).id;
    for (let i = 1; i < INBOUND_DLQ_MAX_ATTEMPTS; i++) {
      await assert.rejects(dlq.replay(A!.admin, id, handle), /push provider down/);
      const r = await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: "critical:dead-1:2" } });
      assert.equal(r.attempts, i + 1);
      id = r.id;
    }
    const dead = await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: "critical:dead-1:2" } });
    assert.equal(dead.state, "DEAD");
    assert.ok(dead.envelope);
    failNotify = false;
    assert.equal((await dlq.replay(A!.admin, dead.id, handle)).replayed, true, "a DEAD event can still be revived by an explicit replay");
  });

  it("two simultaneous replays of the same event: exactly one wins", async () => {
    process.env.INBOUND_DLQ_ENABLED = "true"; failNotify = true;
    const [A] = T;
    await assert.rejects(results.handleInbound(event(A!, "race-1")), /push provider down/);
    const id = (await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: "critical:race-1:2" } })).id;
    failNotify = false;
    const handle = (e: unknown) => results.handleInbound(e as never);
    const out = await Promise.allSettled([dlq.replay(A!.admin, id, handle), dlq.replay(A!.admin, id, handle)]);
    assert.equal(out.filter((o) => o.status === "fulfilled").length, 1);
    assert.equal(await prisma.labCriticalAlert.count({ where: { tenantId: A!.id, alertId: "race-1" } }), 1);
  });

  it("default ON (INBOUND_DLQ_ENABLED unset) with the key: a failed delivery is stored encrypted; the kill switch then stops storing", async () => {
    delete process.env.INBOUND_DLQ_ENABLED; failNotify = true;
    const [A] = T;
    await assert.rejects(results.handleInbound(event(A!, "def-1")), /push provider down/);
    const row = await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: "critical:def-1:2" } });
    assert.equal(row.state, "FAILED");
    assert.equal((row.envelope as { sealed?: string }).sealed, "v1");
    process.env.INBOUND_DLQ_ENABLED = "false";
    await assert.rejects(results.handleInbound(event(A!, "def-2")), /push provider down/);
    const off = await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: "critical:def-2:2" } });
    assert.equal(off.state, "PROCESSED"); assert.equal(off.envelope, null);
    await assert.rejects(dlq.replay(A!.admin, row.id, async () => ({})), NotFoundException, "replay answers 404 under the kill switch");
  });

  it("ON without the key: fails closed to OFF, stores nothing (no plaintext, no dev-key ciphertext), the error and duplicate answer are unchanged", async () => {
    delete process.env.INBOUND_DLQ_ENABLED; failNotify = true;
    const saved = process.env.HOME_VISIT_ADDRESS_ENCRYPTION_KEY;
    delete process.env.HOME_VISIT_ADDRESS_ENCRYPTION_KEY;
    try {
      const [A] = T;
      await assert.rejects(results.handleInbound(event(A!, "nokey-1")), /push provider down/);
      const row = await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: "critical:nokey-1:2" } });
      assert.equal(row.state, "PROCESSED"); assert.equal(row.envelope, null); assert.equal(row.attempts, 0);
      assert.deepEqual(await results.handleInbound(event(A!, "nokey-1")), { applied: false, duplicate: true, type: "LabCriticalEscalated" });
      await assert.rejects(dlq.replay(A!.admin, row.id, async () => ({})), NotFoundException);
    } finally { process.env.HOME_VISIT_ADDRESS_ENCRYPTION_KEY = saved; }
  });

  it("retention: an envelope older than the retention is removed by the sweep (claim row stays, redelivery still a duplicate) and a replay of an expired one is refused", async () => {
    process.env.INBOUND_DLQ_ENABLED = "true"; failNotify = true;
    const [A] = T;
    await assert.rejects(results.handleInbound(event(A!, "old-1")), /push provider down/);
    await assert.rejects(results.handleInbound(event(A!, "old-2")), /push provider down/);
    const k1 = "critical:old-1:2", k2 = "critical:old-2:2";
    const old = new Date(Date.now() - 45 * 86_400_000);
    await prisma.labInboundEvent.updateMany({ where: { tenantId: A!.id, eventKey: k1 }, data: { lastFailedAt: old } });
    const row2 = await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: k2 } });
    await prisma.labInboundEvent.update({ where: { id: row2.id }, data: { lastFailedAt: old } });
    failNotify = false;
    await assert.rejects(dlq.replay(A!.admin, row2.id, (e) => results.handleInbound(e as never)), NotFoundException, "expired: replay refused");
    assert.equal((await prisma.labInboundEvent.findFirstOrThrow({ where: { id: row2.id } })).envelope, null, "and its envelope was removed on the spot");
    const sch = new InboundDeadLetterRetentionScheduler(dlq);
    assert.ok((await sch.tick()) !== null, "sweep runs while the dead-letter is on");
    const r1 = await prisma.labInboundEvent.findFirstOrThrow({ where: { tenantId: A!.id, eventKey: k1 } });
    assert.equal(r1.envelope, null, "removed by the sweep");
    assert.equal(r1.state, "FAILED", "the claim row stays");
    assert.deepEqual(await results.handleInbound(event(A!, "old-1")), { applied: false, duplicate: true, type: "LabCriticalEscalated" });
    process.env.INBOUND_DLQ_ENABLED = "false";
    assert.equal(await sch.tick(), null, "no sweep while it is off");
  });

  it("rows written before the encryption (plain envelope) are still replayable", async () => {
    process.env.INBOUND_DLQ_ENABLED = "true"; failNotify = false;
    const [A] = T;
    const row = await prisma.labInboundEvent.create({ data: { tenantId: A!.id, eventKey: "critical:legacy-1:2", type: "LabCriticalEscalated", state: "FAILED", attempts: 1, lastFailedAt: new Date(), envelope: event(A!, "legacy-1") } });
    assert.equal((await dlq.replay(A!.admin, row.id, (e) => results.handleInbound(e as never))).replayed, true);
    assert.equal(await prisma.labCriticalAlert.count({ where: { tenantId: A!.id, alertId: "legacy-1" } }), 1);
  });
});
