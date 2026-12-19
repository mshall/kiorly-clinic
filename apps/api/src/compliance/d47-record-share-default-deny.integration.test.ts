/**
 * D-47 default-deny on real Postgres (private test database): SHARE_WITH_OTHER_CLINICS has no wired record share flow
 * (no scoped records, no expiry, no outbox event), so:
 *  - it cannot be granted through the consent service (no row, no PatientConsent* event) and is not offered as a scope;
 *  - a legacy stored grant authorises nothing and mints no hand-off token;
 *  - the dispatcher cancels (never delivers) any event that claims it, under its own type or under an unmapped future type;
 *  - revoking it cancels queued events claiming it in the same transaction, cancelling only that patient's rows;
 *  - the wired scopes are unchanged: an active grant still lets a consent-backed share through.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RecordShareScope } from "@prisma/client";
import { RecordShareService } from "../marketplace/record-share.service";
import { OutboxDispatcherService } from "../messaging/outbox-dispatcher.service";
import { OUTBOX_EVENT, OUTBOX_STATUS, OUTBOX_TARGET_MARKETPLACE } from "../messaging/outbox-event-types";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { withdrawConsentsOnPatientRemoval } from "./consent-share-guard.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const shares = new RecordShareService(p);
const OTHER_CLINICS = RecordShareScope.SHARE_WITH_OTHER_CLINICS;

describe("D-47 record-share default-deny on Postgres", () => {
  const stamp = Date.now();
  let tenantId = "";
  let otherTenantId = "";
  let n = 0;
  const delivered: string[] = [];
  const dispatcher = new OutboxDispatcherService(p, { deliver: async (row: { id: string }) => { delivered.push(row.id); return { ok: true as const }; } } as never);

  const newPatient = async (t = tenantId) =>
    (await prisma.patient.create({ data: { tenantId: t, mrn: `D47-${stamp}-${++n}`, firstNameEn: "Deny", lastNameEn: `P${n}`, gender: "UNKNOWN", phone: `+2010888${String(stamp).slice(-4)}${String(n).padStart(2, "0")}` } })).id;
  const queue = (type: string, patientId: string, payload: Record<string, unknown> = {}, t = tenantId) =>
    prisma.outboxEvent.create({ data: { tenantId: t, type, aggregateType: "Test", aggregateId: `d47-${++n}`, payload: { patientId, ...payload }, target: OUTBOX_TARGET_MARKETPLACE, status: OUTBOX_STATUS.PENDING, nextAttemptAt: new Date(Date.now() - 1000) } });
  const statusOf = async (id: string) => (await prisma.outboxEvent.findUniqueOrThrow({ where: { id } })).status;
  /** Runs the real dispatcher until none of the given rows is still due (other rows in the private DB may be due too). */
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
    tenantId = (await prisma.tenant.create({ data: { name: `D47 A ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    otherTenantId = (await prisma.tenant.create({ data: { name: `D47 B ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
  });
  after(async () => {
    for (const t of [tenantId, otherTenantId]) {
      await prisma.outboxEvent.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("refuses to grant SHARE_WITH_OTHER_CLINICS (no row, no consent event, no token); a wired scope still grants", async () => {
    const pid = await newPatient();
    await assert.rejects(
      shares.upsertConsents(tenantId, pid, [{ scope: OTHER_CLINICS, granted: true }], "CLINIC"),
      (e: { response?: { code?: string } }) => e.response?.code === "RECORD_SHARE_SCOPE_NOT_WIRED",
    );
    assert.equal(await prisma.patientRecordShareConsent.count({ where: { patientId: pid, scope: OTHER_CLINICS } }), 0, "nothing stored");
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId, aggregateType: "PatientConsent", payload: { path: ["patientId"], equals: pid } } }), 0, "no consent event published");
    assert.equal(await shares.consentTokenFor(tenantId, pid, OTHER_CLINICS), null);
    assert.equal(await shares.hasActiveConsent(tenantId, pid, OTHER_CLINICS), false);
    const rows = await shares.listForPatient(tenantId, pid);
    assert.deepEqual(rows.map((r) => r.scope), [
      RecordShareScope.VISIT_SUMMARY,
      RecordShareScope.PRESCRIPTIONS,
      RecordShareScope.LAB_RESULTS,
      RecordShareScope.RADIOLOGY_REFERRALS,
    ], "the unwired scope is not offered as a grantable capability");
    // Allowed path unchanged: a wired scope can still be granted and mints its token.
    await shares.upsertConsents(tenantId, pid, [{ scope: RecordShareScope.VISIT_SUMMARY, granted: true }], "CLINIC");
    assert.ok(await shares.consentTokenFor(tenantId, pid, RecordShareScope.VISIT_SUMMARY));
  });

  it("a legacy stored SHARE_WITH_OTHER_CLINICS grant authorises nothing; events claiming it are cancelled, not delivered", async () => {
    const pid = await newPatient();
    await prisma.patientRecordShareConsent.create({ data: { tenantId, patientId: pid, scope: OTHER_CLINICS, granted: true, source: "legacy" } });
    assert.equal(await shares.hasActiveConsent(tenantId, pid, OTHER_CLINICS), false);
    assert.equal(await shares.consentTokenFor(tenantId, pid, OTHER_CLINICS), null);
    const claimUnderVisitType = await queue(OUTBOX_EVENT.VISIT_SUMMARY_SHARED, pid, { scope: OTHER_CLINICS });
    const claimUnderFutureType = await queue("FUTURE_OTHER_CLINIC_SHARE", pid, { scope: OTHER_CLINICS });
    delivered.length = 0;
    await drain([claimUnderVisitType.id, claimUnderFutureType.id]);
    assert.equal(await statusOf(claimUnderVisitType.id), OUTBOX_STATUS.CANCELLED);
    assert.equal(await statusOf(claimUnderFutureType.id), OUTBOX_STATUS.CANCELLED);
    assert.ok(!delivered.includes(claimUnderVisitType.id) && !delivered.includes(claimUnderFutureType.id));
  });

  it("revoking SHARE_WITH_OTHER_CLINICS cancels queued events claiming it for that patient only, and publishes the revocation", async () => {
    const pid = await newPatient();
    const other = await newPatient();
    await prisma.patientRecordShareConsent.create({ data: { tenantId, patientId: pid, scope: OTHER_CLINICS, granted: true, source: "legacy" } });
    const stray = await queue("FUTURE_OTHER_CLINIC_SHARE", pid, { scope: OTHER_CLINICS });
    const otherPatientStray = await queue("FUTURE_OTHER_CLINIC_SHARE", other, { scope: OTHER_CLINICS });
    await shares.upsertConsents(tenantId, pid, [{ scope: OTHER_CLINICS, granted: false }], "CLINIC");
    assert.equal(await statusOf(stray.id), OUTBOX_STATUS.CANCELLED);
    assert.equal(await statusOf(otherPatientStray.id), OUTBOX_STATUS.PENDING, "another patient's row is untouched");
    const row = await prisma.patientRecordShareConsent.findUniqueOrThrow({ where: { patientId_scope: { patientId: pid, scope: OTHER_CLINICS } } });
    assert.equal(row.granted, false);
    assert.ok(row.revokedAt);
    const revoked = await prisma.outboxEvent.findMany({ where: { tenantId, type: OUTBOX_EVENT.RECORD_SHARE_REVOKED, aggregateId: pid } });
    assert.equal(revoked.length, 1, "a stored grant -> revoked is a real state change");
    assert.equal((revoked[0]!.payload as Record<string, unknown>).scope, OTHER_CLINICS);
    await prisma.outboxEvent.update({ where: { id: otherPatientStray.id }, data: { status: OUTBOX_STATUS.CANCELLED } });
  });

  it("wired scope: an active consent-backed share is delivered; a revoked or cross-scope claim is cancelled", async () => {
    const pid = await newPatient();
    await shares.upsertConsents(tenantId, pid, [{ scope: RecordShareScope.VISIT_SUMMARY, granted: true }], "CLINIC");
    const ok = await queue(OUTBOX_EVENT.VISIT_SUMMARY_SHARED, pid, { scope: RecordShareScope.VISIT_SUMMARY });
    const crossScope = await queue(OUTBOX_EVENT.VISIT_SUMMARY_SHARED, pid, { scope: RecordShareScope.PRESCRIPTIONS });
    delivered.length = 0;
    await drain([ok.id, crossScope.id]);
    assert.equal(await statusOf(ok.id), OUTBOX_STATUS.SENT);
    assert.ok(delivered.includes(ok.id), "consent-backed wired share still flows");
    assert.equal(await statusOf(crossScope.id), OUTBOX_STATUS.CANCELLED, "a payload claiming another scope is denied");
    assert.ok(!delivered.includes(crossScope.id));
    // An unmapped event type claiming a record-share scope is denied by the guard even while the scope's grant is active.
    const ungovernedClaim = await queue("FUTURE_VISIT_SHARE", pid, { scope: RecordShareScope.VISIT_SUMMARY });
    delivered.length = 0;
    await drain([ungovernedClaim.id]);
    assert.equal(await statusOf(ungovernedClaim.id), OUTBOX_STATUS.CANCELLED);
    assert.ok(!delivered.includes(ungovernedClaim.id));
    // Revoking a wired scope cancels a queued payload claim even when its type is not mapped to the scope.
    const queuedClaim = await queue("FUTURE_VISIT_SHARE", pid, { scope: RecordShareScope.VISIT_SUMMARY });
    await shares.upsertConsents(tenantId, pid, [{ scope: RecordShareScope.VISIT_SUMMARY, granted: false }], "CLINIC");
    assert.equal(await statusOf(queuedClaim.id), OUTBOX_STATUS.CANCELLED);
  });

  it("patient removal still withdraws a legacy stored SHARE_WITH_OTHER_CLINICS grant (stored state, not authorization state)", async () => {
    const pid = await newPatient();
    await prisma.patientRecordShareConsent.create({ data: { tenantId, patientId: pid, scope: OTHER_CLINICS, granted: true, source: "legacy" } });
    const withdrawn = await prisma.$transaction((tx) => withdrawConsentsOnPatientRemoval(tx, tenantId, pid, "test_removal"));
    assert.equal(withdrawn, 1);
    const rows = await prisma.patientRecordShareConsent.findMany({ where: { patientId: pid } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.granted, false);
    assert.ok(rows[0]!.revokedAt);
    const revoked = await prisma.outboxEvent.findMany({ where: { tenantId, type: OUTBOX_EVENT.RECORD_SHARE_REVOKED, aggregateId: pid } });
    assert.equal(revoked.length, 1);
    assert.equal((revoked[0]!.payload as Record<string, unknown>).scope, OTHER_CLINICS);
  });
});
