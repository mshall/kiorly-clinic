/**
 * OB-24 (contracts 1.74.0 clinic.credential_events, launch-locked OFF) on a real database: OFF queues nothing; ON queues one contract-valid
 * ProviderCredentialStatusChanged per verified / rejected / expired licence of any clinician (not for a submission), with opaque ids, the validity
 * date and correlation, and no name or licence number.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { validateEvent } from "@kiorly/contracts";
import { Profession } from "@prisma/client";
import { buildKit, buildWorld, cleanup, snapshotFor, type World } from "../home-visits/hv-test-kit";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { CREDENTIAL_EVENT, CredentialLifecycleService } from "./credential-lifecycle.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);

describe("OB-24 credential events", () => {
  let w: World;
  const events = () => prisma.outboxEvent.findMany({ where: { tenantId: w.tenantId, type: CREDENTIAL_EVENT }, orderBy: { createdAt: "asc" } });
  const svc = async (on: boolean) => new CredentialLifecycleService(undefined, p, (await buildKit(prisma, on ? snapshotFor({ gates: { "clinic.credential_events": true } }) : snapshotFor({ off: ["clinic.credential_events"] }))).flags, new OutboxEventService(p));
  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}ce`);
    await prisma.clinicianVerification.upsert({ where: { userId: w.clinician.row.id }, create: { userId: w.clinician.row.id, tenantId: w.tenantId, documentKeys: [] }, update: {} });
    await prisma.professionalRegistration.create({ data: { tenantId: w.tenantId, userId: w.clinician.row.id, profession: Profession.PHYSICIAN, registerCode: "EG_MOH_LICENCE", registrationNumber: "MOH-99887766", expiresAt: new Date("2028-06-30T00:00:00Z") } });
  });
  after(async () => {
    await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("OFF: nothing leaves the Clinic", async () => {
    await (await svc(false)).changed(w.tenantId, w.clinician.row.id, "VERIFIED", { actorId: "rev1", eventRef: "prver:x:approve" });
    assert.equal((await events()).length, 0);
  });

  it("ON: verified and expired each queue one contract-valid event (rejected and revoked follow the same path); a submission queues none; no name or licence number", async () => {
    const s = await svc(true);
    await s.changed(w.tenantId, w.clinician.row.id, "SUBMITTED", { actorId: w.clinician.row.id, eventRef: "prver:1:submit" });
    await s.changed(w.tenantId, w.clinician.row.id, "VERIFIED", { actorId: "reviewer-1", eventRef: "prver:1:approve" });
    await s.changed(w.tenantId, w.clinician.row.id, "EXPIRED", { actorId: null, eventRef: "prver:1:expire" });
    const ev = await events();
    assert.deepEqual(ev.map((e) => (e.payload as { status: string }).status), ["VERIFIED", "EXPIRED"]);
    const d = ev[0]!.payload as Record<string, unknown>;
    assert.deepEqual([d.subjectType, d.subjectRef, d.orgRef, d.product, d.credentialKind, d.validUntil, d.verificationSource, d.correlationId, d.causationId], ["PROFESSIONAL", w.clinician.row.id, w.tenantId, "CLINIC", "PROFESSIONAL_LICENCE", "2028-06-30", "HUMAN", `kiorly-clinic:${w.tenantId}`, "prver:1:approve"]);
    assert.deepEqual(ev[1]!.payload && (ev[1]!.payload as { actor: unknown }).actor, { type: "SYSTEM" });
    const raw = JSON.stringify(ev.map((e) => e.payload));
    assert.ok(!raw.includes("MOH-99887766") && !raw.includes(w.clinician.row.displayName ?? "zz-no-name"), "no licence number, no name");
    for (const e of ev) {
      const payload = e.payload as Record<string, unknown>;
      const env = { eventId: e.id, type: e.type, aggregateType: e.aggregateType, aggregateId: e.aggregateId, target: "KIORLY", occurredAt: e.createdAt.toISOString(), data: { ...payload, aggregateType: e.aggregateType, aggregateId: e.aggregateId } };
      assert.ok(validateEvent(CREDENTIAL_EVENT, env).valid, "matches contracts");
    }
  });
});
