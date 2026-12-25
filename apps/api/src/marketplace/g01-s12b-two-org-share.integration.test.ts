/**
 * G01 S12-R020 (database level): the same person is a patient of two organisations with DIFFERENT record-share permissions.
 * Real Postgres (private test database), the real consent service and the real outbox dispatcher; only the HTTP delivery is a recorder.
 * Synthetic people only. Complements the in-memory guard in g01-s12-boundary.node.test.ts; it is not a two-provider journey on TEST.
 *
 *  - organisation A grants VISIT_SUMMARY, organisation B grants PRESCRIPTIONS only: each organisation's events flow for its own grant and are
 *    cancelled (never delivered) for the other organisation's scope;
 *  - an organisation can never ride on the other organisation's grant: an event queued at B naming A's patient is cancelled while A's grant is active;
 *  - revoking at A cancels A's queued shares and leaves B's queued share and grant untouched.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RecordShareScope } from "@prisma/client";
import { RecordShareService } from "./record-share.service";
import { OutboxDispatcherService } from "../messaging/outbox-dispatcher.service";
import { OUTBOX_EVENT, OUTBOX_STATUS, OUTBOX_TARGET_MARKETPLACE } from "../messaging/outbox-event-types";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const shares = new RecordShareService(p);

describe("S12-R020 same person at two organisations with different record-share permissions (Postgres)", () => {
  const stamp = Date.now();
  let orgA = "";
  let orgB = "";
  let n = 0;
  const delivered: string[] = [];
  const dispatcher = new OutboxDispatcherService(p, { deliver: async (row: { id: string }) => { delivered.push(row.id); return { ok: true as const }; } } as never);

  /** The same synthetic person (same phone) as a separate patient row of each organisation. */
  const phone = `+2010777${String(stamp).slice(-5)}`;
  const newPatient = async (tenantId: string) =>
    (await prisma.patient.create({ data: { tenantId, mrn: `S12B-${stamp}-${++n}`, firstNameEn: "Synthetic", lastNameEn: `Person${n}`, gender: "UNKNOWN", phone } })).id;
  const queue = (tenantId: string, type: string, patientId: string, payload: Record<string, unknown> = {}) =>
    prisma.outboxEvent.create({ data: { tenantId, type, aggregateType: "Test", aggregateId: `s12b-${++n}`, payload: { patientId, ...payload }, target: OUTBOX_TARGET_MARKETPLACE, status: OUTBOX_STATUS.PENDING, nextAttemptAt: new Date(Date.now() - 1000) } });
  const statusOf = async (id: string) => (await prisma.outboxEvent.findUniqueOrThrow({ where: { id } })).status;
  const drain = async (ids: string[]) => {
    for (let i = 0; i < 30; i++) {
      await dispatcher.processBatch(200);
      const due = await prisma.outboxEvent.count({ where: { id: { in: ids }, status: { in: [OUTBOX_STATUS.PENDING, OUTBOX_STATUS.FAILED] } } });
      if (!due) return;
    }
  };

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const mk = async (name: string) => (await prisma.tenant.create({ data: { name, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    orgA = await mk(`S12B A ${stamp}`);
    orgB = await mk(`S12B B ${stamp}`);
  });
  after(async () => {
    for (const t of [orgA, orgB]) {
      await prisma.outboxEvent.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("each organisation shares only what its own grant allows, and neither rides on the other's grant", async () => {
    const pa = await newPatient(orgA);
    const pb = await newPatient(orgB);
    await shares.upsertConsents(orgA, pa, [{ scope: RecordShareScope.VISIT_SUMMARY, granted: true }], "CLINIC");
    await shares.upsertConsents(orgB, pb, [{ scope: RecordShareScope.PRESCRIPTIONS, granted: true }], "CLINIC");

    const aVisit = await queue(orgA, OUTBOX_EVENT.VISIT_SUMMARY_SHARED, pa);
    const aRx = await queue(orgA, OUTBOX_EVENT.PRESCRIPTION_SHARED, pa);
    const bVisit = await queue(orgB, OUTBOX_EVENT.VISIT_SUMMARY_SHARED, pb);
    const bRx = await queue(orgB, OUTBOX_EVENT.PRESCRIPTION_SHARED, pb);
    // B names A's patient while A's grant is active: the grant belongs to A, so B's event is refused
    const crossTenant = await queue(orgB, OUTBOX_EVENT.VISIT_SUMMARY_SHARED, pa);
    const ids = [aVisit.id, aRx.id, bVisit.id, bRx.id, crossTenant.id];
    delivered.length = 0;
    await drain(ids);

    assert.equal(await statusOf(aVisit.id), OUTBOX_STATUS.SENT, "A: its own scope flows");
    assert.equal(await statusOf(bRx.id), OUTBOX_STATUS.SENT, "B: its own scope flows");
    assert.equal(await statusOf(aRx.id), OUTBOX_STATUS.CANCELLED, "A: a scope A never granted is refused");
    assert.equal(await statusOf(bVisit.id), OUTBOX_STATUS.CANCELLED, "B: a scope B never granted is refused");
    assert.equal(await statusOf(crossTenant.id), OUTBOX_STATUS.CANCELLED, "B cannot use A's grant");
    // The dispatcher drains the shared outbox, so events queued by other test files that ran earlier in the same process may be delivered too: judge only the five events this test queued.
    assert.deepEqual(delivered.filter((id) => ids.includes(id)).sort(), [aVisit.id, bRx.id].sort(), "only the two consented events were delivered");
  });

  it("revoking at one organisation cancels only that organisation's queued shares; the other keeps its grant and its queued share", async () => {
    const pa = await newPatient(orgA);
    const pb = await newPatient(orgB);
    await shares.upsertConsents(orgA, pa, [{ scope: RecordShareScope.VISIT_SUMMARY, granted: true }], "CLINIC");
    await shares.upsertConsents(orgB, pb, [{ scope: RecordShareScope.VISIT_SUMMARY, granted: true }], "CLINIC");
    const aQueued = await queue(orgA, OUTBOX_EVENT.VISIT_SUMMARY_SHARED, pa);
    const bQueued = await queue(orgB, OUTBOX_EVENT.VISIT_SUMMARY_SHARED, pb);

    await shares.upsertConsents(orgA, pa, [{ scope: RecordShareScope.VISIT_SUMMARY, granted: false }], "CLINIC");
    assert.equal(await statusOf(aQueued.id), OUTBOX_STATUS.CANCELLED, "A's queued share is cancelled by A's revocation");
    assert.equal(await statusOf(bQueued.id), OUTBOX_STATUS.PENDING, "B's queued share is untouched");
    assert.equal(await shares.hasActiveConsent(orgA, pa, RecordShareScope.VISIT_SUMMARY), false);
    assert.equal(await shares.hasActiveConsent(orgB, pb, RecordShareScope.VISIT_SUMMARY), true);

    delivered.length = 0;
    await drain([aQueued.id, bQueued.id]);
    assert.equal(await statusOf(bQueued.id), OUTBOX_STATUS.SENT, "B still delivers after A revoked");
    assert.deepEqual(delivered.filter((id) => id === aQueued.id), [], "A's revoked share is never delivered");
  });
});
