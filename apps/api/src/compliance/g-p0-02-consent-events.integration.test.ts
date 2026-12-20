/**
 * G-P0-02 (traceability gap list): consent changes are published and a revocation takes effect immediately for downstream sharing.
 *
 * Real Postgres (DATABASE_URL from the environment; a private database, never a shared one). Asserts:
 *  - every consent state change writes exactly one PatientConsentGranted / PatientConsentRevoked outbox row (target KIORLY,
 *    aggregateType PatientConsent) that validates against the contract schema and carries no PII; repeats write nothing;
 *  - record-share, purpose (marketplace / AI / data) and messaging consents all publish;
 *  - revoking a record-share scope cancels the patient's queued shares for that scope in the same transaction, leaves other scopes,
 *    other patients and withdrawals (PrescriptionCancelled) alone, and the dispatcher never delivers a cancelled share;
 *  - a share enqueued after the revocation (race) is cancelled at dispatch, not sent; a cancelled share cannot be replayed;
 *  - a re-grant lets new shares flow again.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { MessageChannel, RecordShareScope } from "@prisma/client";
import { assertNoPii } from "@kiorly/patient-identity";
import { AuditService } from "../audit/audit.service";
import { RecordShareService } from "../marketplace/record-share.service";
import { OutboxDispatcherService } from "../messaging/outbox-dispatcher.service";
import { OUTBOX_EVENT, OUTBOX_STATUS } from "../messaging/outbox-event-types";
import { MessagingConsentService } from "../patients/messaging-consent.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { CONSENT_PURPOSE_AI, CONSENT_PURPOSE_MARKETPLACE } from "./consent-policy.constants";
import { ConsentPolicyService } from "./consent-policy.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const shares = new RecordShareService(p);
const audit = new AuditService(p);
const policy = new ConsentPolicyService(p, audit);
const dir = join(process.cwd(), "openapi", "events");
const load = (n: string) => JSON.parse(readFileSync(join(dir, `${n}.schema.json`), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(load("envelope"));
const validators = { PatientConsentGranted: ajv.compile(load("PatientConsentGranted")), PatientConsentRevoked: ajv.compile(load("PatientConsentRevoked")) };

describe("G-P0-02 consent events and immediate revocation", () => {
  const stamp = Date.now();
  let tenantId = "";
  let otherTenantId = "";
  let n = 0;
  const delivered: string[] = [];
  const dispatcher = new OutboxDispatcherService(p, { deliver: async (row: { id: string }) => { delivered.push(row.id); return { ok: true as const }; } } as never);

  const newPatient = async (t = tenantId) =>
    (await prisma.patient.create({ data: { tenantId: t, mrn: `GP002-${stamp}-${++n}`, firstNameEn: "Consent", lastNameEn: `P${n}`, gender: "UNKNOWN", phone: `+2010777${String(stamp).slice(-4)}${String(n).padStart(2, "0")}` } })).id;
  const consentEvents = (patientId: string) =>
    prisma.outboxEvent.findMany({ where: { tenantId, aggregateType: "PatientConsent", payload: { path: ["patientId"], equals: patientId } }, orderBy: { createdAt: "asc" } });
  const queue = (type: string, patientId: string, key: "patientId" | "patientRef" = "patientId", t = tenantId) =>
    prisma.outboxEvent.create({ data: { tenantId: t, type, aggregateType: "Test", aggregateId: `agg-${++n}`, payload: { [key]: patientId, probe: true }, target: "KIORLY", status: OUTBOX_STATUS.PENDING, nextAttemptAt: new Date(Date.now() - 1000) } });
  /** Runs the real dispatcher until none of the given rows is still due (other rows in the private DB may be due too). */
  const drain = async (ids: string[]) => {
    for (let i = 0; i < 30; i++) {
      await dispatcher.processBatch(200);
      const due = await prisma.outboxEvent.count({ where: { id: { in: ids }, status: { in: [OUTBOX_STATUS.PENDING, OUTBOX_STATUS.FAILED] } } });
      if (!due) return;
    }
  };
  const statusOf = async (id: string) => (await prisma.outboxEvent.findUniqueOrThrow({ where: { id } })).status;

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `GP002 A ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    otherTenantId = (await prisma.tenant.create({ data: { name: `GP002 B ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
  });
  after(async () => {
    for (const t of [tenantId, otherTenantId]) {
      await prisma.outboxEvent.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("record-share grant and revoke each publish one contract-valid, PII-free event; repeats publish nothing", async () => {
    const pid = await newPatient();
    await shares.upsertConsents(tenantId, pid, [{ scope: "LAB_RESULTS", granted: true }], "CLINIC");
    await shares.upsertConsents(tenantId, pid, [{ scope: "LAB_RESULTS", granted: true }], "CLINIC");
    await shares.upsertConsents(tenantId, pid, [{ scope: "LAB_RESULTS", granted: false }], "KIORLY");
    await shares.upsertConsents(tenantId, pid, [{ scope: "LAB_RESULTS", granted: false }], "KIORLY");
    const evs = await consentEvents(pid);
    assert.deepEqual(evs.map((e) => e.type), ["PatientConsentGranted", "PatientConsentRevoked"]);
    const consentRow = await prisma.patientRecordShareConsent.findUniqueOrThrow({ where: { patientId_scope: { patientId: pid, scope: "LAB_RESULTS" } } });
    for (const e of evs) {
      assert.equal(e.target, "KIORLY");
      assert.equal(e.aggregateId, consentRow.id);
      const data = e.payload as Record<string, unknown>;
      assert.equal(data.tenantId, tenantId);
      assert.equal(data.purposeCode, "RECORD_SHARE_LAB_RESULTS");
      assertNoPii(data);
      const env = { eventId: e.id, type: e.type, aggregateType: e.aggregateType, aggregateId: e.aggregateId, target: "KIORLY", occurredAt: e.createdAt.toISOString(), data };
      const v = validators[e.type as keyof typeof validators];
      assert.ok(v(env), `${e.type}: ${JSON.stringify(v.errors)}`);
    }
    assert.equal((evs[0]!.payload as Record<string, unknown>).scopeCode, "LAB_RESULTS");
  });

  it("purpose consents (marketplace, AI) publish on change only", async () => {
    const pid = await newPatient();
    await policy.capture(tenantId, pid, CONSENT_PURPOSE_MARKETPLACE, { granted: true, source: "kiorly_booking" });
    await policy.capture(tenantId, pid, CONSENT_PURPOSE_MARKETPLACE, { granted: true, source: "kiorly_booking" });
    await policy.capture(tenantId, pid, CONSENT_PURPOSE_MARKETPLACE, { granted: false, source: "staff" });
    await policy.capture(tenantId, pid, CONSENT_PURPOSE_AI, { granted: false, source: "staff" }); // never granted: no change
    const evs = await consentEvents(pid);
    assert.deepEqual(evs.map((e) => [e.type, (e.payload as Record<string, unknown>).purposeCode]), [["PatientConsentGranted", "MARKETPLACE_SHARING"], ["PatientConsentRevoked", "MARKETPLACE_SHARING"]]);
  });

  it("messaging consents publish (staff UI opt-in/out and the WhatsApp STOP path)", async () => {
    const pid = await newPatient();
    const msg = new MessagingConsentService(p, audit, policy);
    await msg.putForPatient(tenantId, pid, "actor-gp002", { consents: [{ channel: MessageChannel.SMS, purpose: "MARKETING", granted: true }] });
    await msg.putForPatient(tenantId, pid, "actor-gp002", { consents: [{ channel: MessageChannel.SMS, purpose: "MARKETING", granted: false }] });
    const evs = await consentEvents(pid);
    assert.deepEqual(evs.map((e) => [e.type, (e.payload as Record<string, unknown>).purposeCode]), [["PatientConsentGranted", "MESSAGING_MARKETING"], ["PatientConsentRevoked", "MESSAGING_MARKETING"]]);
    assert.equal((evs[0]!.payload as Record<string, unknown>).scopeCode, "SMS");
  });

  it("revocation cancels the patient's queued shares for that scope at once; other scopes, patients and withdrawals still flow", async () => {
    const pid = await newPatient();
    const other = await newPatient();
    await shares.upsertConsents(tenantId, pid, [{ scope: "VISIT_SUMMARY", granted: true }, { scope: "PRESCRIPTIONS", granted: true }, { scope: "LAB_RESULTS", granted: true }], "CLINIC");
    await shares.upsertConsents(tenantId, other, [{ scope: "VISIT_SUMMARY", granted: true }], "CLINIC");
    const visit = await queue(OUTBOX_EVENT.VISIT_SUMMARY_SHARED, pid);
    const care = await queue(OUTBOX_EVENT.CARE_PLAN_SUGGESTED, pid);
    const rx = await queue(OUTBOX_EVENT.PRESCRIPTION_SHARED, pid);
    const lab = await queue(OUTBOX_EVENT.LAB_ORDER_PLACED, pid, "patientRef");
    const rxCancelled = await queue(OUTBOX_EVENT.PRESCRIPTION_CANCELLED, pid, "patientRef");
    const otherVisit = await queue(OUTBOX_EVENT.VISIT_SUMMARY_SHARED, other);

    await shares.upsertConsents(tenantId, pid, [{ scope: "VISIT_SUMMARY", granted: false }, { scope: "LAB_RESULTS", granted: false }], "KIORLY");

    assert.equal(await statusOf(visit.id), OUTBOX_STATUS.CANCELLED);
    assert.equal(await statusOf(care.id), OUTBOX_STATUS.CANCELLED);
    assert.equal(await statusOf(lab.id), OUTBOX_STATUS.CANCELLED);
    assert.equal(await statusOf(rx.id), OUTBOX_STATUS.PENDING, "PRESCRIPTIONS still granted");
    assert.equal(await statusOf(rxCancelled.id), OUTBOX_STATUS.PENDING, "a withdrawal is never cancelled");
    assert.equal(await statusOf(otherVisit.id), OUTBOX_STATUS.PENDING, "another patient's share is untouched");

    delivered.length = 0;
    await drain([visit.id, care.id, lab.id, rx.id, rxCancelled.id, otherVisit.id]);
    for (const id of [visit.id, care.id, lab.id]) assert.ok(!delivered.includes(id), "a cancelled share is never delivered");
    for (const id of [rx.id, rxCancelled.id, otherVisit.id]) assert.ok(delivered.includes(id), "the others are delivered");
  });

  it("a share enqueued after the revocation (race) is cancelled at dispatch, and a cancelled share cannot be replayed", async () => {
    const pid = await newPatient();
    await shares.upsertConsents(tenantId, pid, [{ scope: "RADIOLOGY_REFERRALS", granted: true }], "CLINIC");
    await shares.upsertConsents(tenantId, pid, [{ scope: "RADIOLOGY_REFERRALS", granted: false }], "CLINIC");
    const late = await queue(OUTBOX_EVENT.RADIOLOGY_REFERRAL_ISSUED, pid, "patientRef");
    delivered.length = 0;
    await drain([late.id]);
    assert.equal(await statusOf(late.id), OUTBOX_STATUS.CANCELLED);
    assert.ok(!delivered.includes(late.id));
    assert.deepEqual(await dispatcher.retryEvent(late.id), { ok: false });
    assert.equal(await statusOf(late.id), OUTBOX_STATUS.CANCELLED);
    assert.ok(!delivered.includes(late.id));
  });

  it("a grant in another organisation does not let a share through (tenant-bound)", async () => {
    const pid = await newPatient();
    await shares.upsertConsents(tenantId, pid, [{ scope: "VISIT_SUMMARY", granted: true }], "CLINIC");
    const foreign = await queue(OUTBOX_EVENT.VISIT_SUMMARY_SHARED, pid, "patientId", otherTenantId);
    delivered.length = 0;
    await drain([foreign.id]);
    assert.equal(await statusOf(foreign.id), OUTBOX_STATUS.CANCELLED);
    assert.ok(!delivered.includes(foreign.id));
  });

  it("re-granting lets new shares flow again", async () => {
    const pid = await newPatient();
    await shares.upsertConsents(tenantId, pid, [{ scope: "VISIT_SUMMARY", granted: true }], "CLINIC");
    await shares.upsertConsents(tenantId, pid, [{ scope: "VISIT_SUMMARY", granted: false }], "CLINIC");
    await shares.upsertConsents(tenantId, pid, [{ scope: "VISIT_SUMMARY", granted: true }], "CLINIC");
    const fresh = await queue(OUTBOX_EVENT.VISIT_SUMMARY_SHARED, pid);
    delivered.length = 0;
    await drain([fresh.id]);
    assert.equal(await statusOf(fresh.id), OUTBOX_STATUS.SENT);
    assert.deepEqual((await consentEvents(pid)).map((e) => e.type), ["PatientConsentGranted", "PatientConsentRevoked", "PatientConsentGranted"]);
  });
});
