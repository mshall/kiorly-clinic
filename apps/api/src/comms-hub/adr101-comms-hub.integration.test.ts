/**
 * ADR-101 brief B (Clinic migration onto the Kiorex communication hub), real Postgres (DATABASE_URL, a private database), fake hub over the
 * injected http port (no network, synthetic secrets). Asserts B.5:
 *  - flag off (or no hub config) = exactly the legacy behaviour, nothing reaches the hub;
 *  - SHADOW: the legacy sender sends once, the hub receives one dryRun request (never a second real send), the comparison is kept on the row;
 *  - PRIMARY: the legacy provider is not called, the row is HANDED_OFF and a CommsOutbox row is queued in the same transaction;
 *  - hub down: rows stay PENDING (the API keeps working), sent exactly once with the same idempotency key after recovery;
 *  - consent and the sample-patient rule stay with the Clinic before anything is queued;
 *  - callbacks: signed (current or previous secret), stale/bad signature refused, replay de-duplicated, tenant-bound; opt-out round trip
 *    withdraws marketing consent (and publishes PatientConsentRevoked) but keeps transactional reminders.
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { MessageChannel } from "@prisma/client";
import { commsClient } from "@kiorly/engines";
import { AuditService } from "../audit/audit.service";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import { OutboundMessageWorker } from "../messaging/outbound-message.worker";
import { MessagingConsentService } from "../patients/messaging-consent.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { CommsHubController } from "./comms-hub.controller";
import { CommsHubService } from "./comms-hub.service";
import { e164, purposeForTemplate, requestForOutbound } from "./comms-hub.mapping";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const audit = new AuditService(p);
const consent = new MessagingConsentService(p, audit, new ConsentPolicyService(p, audit));
const CB = "e2e-callback-secret-current";
const CB_OLD = "e2e-callback-secret-previous";

type Sent = { url: string; body: Record<string, unknown>; headers: Record<string, string> };
function fakeHub() {
  const calls: Sent[] = [];
  let down = false;
  const http: commsClient.CommsHttp = async (r) => {
    if (down) throw new Error("ECONNREFUSED");
    const body = JSON.parse(r.body ?? "{}");
    calls.push({ url: r.url, body, headers: r.headers });
    return { status: 202, headers: {}, body: JSON.stringify({ communicationId: `cm_${calls.length}`, status: "ACCEPTED", plannedChannels: body.channels ?? ["WHATSAPP"], ...(body.dryRun ? { dryRun: true } : {}) }) };
  };
  return { calls, http, setDown: (d: boolean) => { down = d; } };
}

function service(flagOn: boolean, http: commsClient.CommsHttp, env = true) {
  const saved = { ...process.env };
  if (env) Object.assign(process.env, { KIORLY_COMMS_URL: "http://hub.invalid", KIORLY_COMMS_SECRET: "comms_dev_secret_change_me", KIORLY_COMMS_CALLBACK_SECRET: CB, KIORLY_COMMS_CALLBACK_SECRET_PREVIOUS: CB_OLD });
  else for (const k of ["KIORLY_COMMS_URL", "KIORLY_COMMS_SECRET", "KIORLY_COMMS_CALLBACK_SECRET", "KIORLY_COMMS_CALLBACK_SECRET_PREVIOUS"]) delete process.env[k];
  const s = new CommsHubService(p, { isEnabled: async () => flagOn } as never, audit, http);
  process.env = saved;
  return s;
}

function worker(hub: CommsHubService | undefined) {
  const legacy = { whatsapp: 0, sms: 0 };
  const wa = { buildVariablesForOutbound: () => ({}), sendTemplateForTenant: async () => { legacy.whatsapp++; return { ok: true as const, providerMessageId: `wa-${Date.now()}-${Math.random()}` }; } };
  const sms = { send: async () => { legacy.sms++; return { ok: true as const, providerMessageId: `sms-${Date.now()}-${Math.random()}` }; } };
  const w = new OutboundMessageWorker(p, wa as never, consent, { incrementOnce: async () => undefined } as never, sms as never, hub);
  return { w, legacy };
}

const signed = (raw: string, secret = CB, ts = Math.floor(Date.now() / 1000)) => ({ "x-kiorly-timestamp": String(ts), "x-kiorly-signature": `sha256=${createHmac("sha256", secret).update(`${ts}.${raw}`).digest("hex")}` });

describe("ADR-101 Clinic migration onto the communication hub", () => {
  const stamp = Date.now();
  let tenantId = "";
  let otherTenant = "";
  let patientId = "";
  let appointmentId = "";
  let n = 0;
  const msg = (extra: Record<string, unknown> = {}) =>
    prisma.outboundMessage.create({ data: { tenantId, patientId, appointmentId, channel: MessageChannel.WHATSAPP, templateKey: "appointment_reminder_whatsapp", toPhone: "+201055512345", body: "synthetic", variablesJson: { name: "Hub", time: "10:00" }, ...extra } });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `ADR101 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    otherTenant = (await prisma.tenant.create({ data: { name: `ADR101 B ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `ADR101-${stamp}`, firstNameEn: "Hub", lastNameEn: "Synthetic", gender: "F", phone: "+201055512345" } })).id;
    const clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "Synthetic Heliopolis Clinic", nameAr: "عيادة مصر الجديدة التجريبية", addressEn: "x", addressAr: "ا", country: "EG", city: "Cairo", locationUrl: "https://maps.example/x", timezone: "Africa/Cairo", phone: `2019${stamp % 10000000}`, email: `adr101.${stamp}@example.com`, licenseNumber: `EG-ADR101-${stamp}`, defaultCurrency: "EGP" } })).id;
    const doc = await prisma.user.create({ data: { tenantId, email: `adr101-doc-${stamp}@example.test`, passwordHash: "x", displayName: "Dr Synthetic Hub", role: "PHYSICIAN", profession: "PHYSICIAN" } });
    appointmentId = (await prisma.appointment.create({ data: { tenantId, clinicId, patientId, clinicianId: doc.id, startsAt: new Date("2027-03-04T08:30:00.000Z"), endsAt: new Date("2027-03-04T09:00:00.000Z"), status: "CONFIRMED" } as never })).id;
  });
  beforeEach(async () => {
    // other suites leave due rows in the private DB: park them so each worker pass only sees this test's rows
    await prisma.outboundMessage.updateMany({ where: { tenantId: { not: tenantId }, status: { in: ["QUEUED", "RETRY"] } }, data: { nextRetryAt: new Date(Date.now() + 3_600_000) } });
    await prisma.commsOutbox.deleteMany({ where: { tenantId } });
    await prisma.outboundMessage.deleteMany({ where: { tenantId } });
    await prisma.tenant.update({ where: { id: tenantId }, data: { commsHubMode: null } });
  });
  after(async () => {
    for (const t of [tenantId, otherTenant]) {
      for (const m of ["commsOutbox", "outboundMessage", "messagingConsent", "outboxEvent", "auditLog", "appointment", "patient", "user", "clinic"] as const) await (prisma[m] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }).deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("mapping: purposes, E.164 only, unknown templates and local numbers stay legacy, never rendered text", () => {
    assert.equal(purposeForTemplate("appointment_reminder_whatsapp"), "APPOINTMENT_REMINDER");
    assert.equal(purposeForTemplate("recall_birthday"), "RECALL_REMINDER");
    assert.equal(purposeForTemplate("something_new"), null);
    assert.equal(e164("+201055512345"), "+201055512345");
    assert.equal(e164("00201055512345"), "+201055512345");
    assert.equal(e164("01055512345"), null, "a local number is never guessed");
    // contracts 1.33.0: one key per purpose, no channel suffix; catalogue variables only; ids only in deepLink
    const built = requestForOutbound({ id: "om1", tenantId: "t1", patientId: "p1", channel: "WHATSAPP", templateKey: "recall_birthday", toPhone: "+201055512345" }, { variables: { org: "Synthetic Clinic" } })!;
    assert.ok(built.ok);
    const r = built.req;
    assert.deepEqual([r.purpose, r.templateKey, r.consent.basis, r.idempotencyKey, r.recipient.kind], ["RECALL_REMINDER", "clinic.recall_reminder", "OPTED_IN", "clinic.om.om1", "PATIENT"]);
    assert.ok(!("body" in r));
    const rem = requestForOutbound({ id: "om3", tenantId: "t1", patientId: "p1", channel: "SMS", templateKey: "appointment_reminder_whatsapp", toPhone: "+201055512345", appointmentId: "apt9" }, { variables: { org: "C", date: "4 March 2027", time: "10:30" } })!;
    assert.ok(rem.ok && rem.req.templateKey === "clinic.appointment_reminder" && rem.req.deepLink?.ref === "apt9", "the SMS and WhatsApp rows use the same key; the id is only in deepLink");
    assert.deepEqual(requestForOutbound({ id: "om4", tenantId: "t1", patientId: "p1", channel: "WHATSAPP", templateKey: "appointment_reminder_whatsapp", toPhone: "+201055512345" }, { variables: { org: "C" } }), { ok: false, code: "TEMPLATE_VARIABLE_MISSING", paths: ["/variables/date", "/variables/time"] });
    assert.deepEqual(requestForOutbound({ id: "om5", tenantId: "t1", patientId: "p1", channel: "WHATSAPP", templateKey: "recall_birthday", toPhone: "+201055512345" }, { variables: { org: "C", name: "Patient" } }), { ok: false, code: "TEMPLATE_VARIABLE_NOT_ALLOWED", paths: ["/variables/name"] });
    assert.equal(requestForOutbound({ id: "om2", tenantId: "t1", patientId: null, channel: "WHATSAPP", templateKey: "appointment_confirm", toPhone: "01055512345" }, { variables: { org: "C", date: "d", time: "t" } }), null);
  });

  it("domain variables: org (clinic name, by locale), clinician, date and time in the clinic timezone; legacy row variables (patient name) never sent", async () => {
    const hub = service(true, fakeHub().http);
    const row = await msg();
    const en = await hub.variablesFor({ ...row, appointmentId }, "en");
    assert.deepEqual(en, { org: "Synthetic Heliopolis Clinic", clinician: "Dr Synthetic Hub", date: "4 March 2027", time: "10:30" });
    const ar = await hub.variablesFor({ ...row, appointmentId }, "ar");
    assert.equal(ar.org, "عيادة مصر الجديدة التجريبية");
    const built = await hub.buildRequest(row);
    assert.ok(built?.ok);
    assert.ok(!Object.values(built.req.variables ?? {}).includes("Hub") && !("name" in (built.req.variables ?? {})), "the legacy row's patient name is never sent");
    assert.equal(built.req.templateKey, "clinic.appointment_reminder");
  });

  it("flag OFF (or no hub configuration): legacy sends, the hub is never called, nothing queued", async () => {
    for (const hub of [service(false, fakeHub().http), service(true, fakeHub().http, false)]) {
      assert.equal(await hub.modeFor(tenantId), "OFF");
      const m = await msg();
      const { w, legacy } = worker(hub);
      await w.processBatch();
      assert.equal(legacy.whatsapp, 1);
      assert.equal((await prisma.outboundMessage.findUniqueOrThrow({ where: { id: m.id } })).status, "SENT");
      assert.equal(await prisma.commsOutbox.count({ where: { tenantId } }), 0);
      await prisma.outboundMessage.deleteMany({ where: { tenantId } });
    }
  });

  it("SHADOW: one legacy send, one dryRun request to the hub, comparison kept on the row, nothing queued", async () => {
    const hubFake = fakeHub();
    const hub = service(true, hubFake.http);
    assert.equal(await hub.modeFor(tenantId), "SHADOW");
    const m = await msg();
    const { w, legacy } = worker(hub);
    await w.processBatch();
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(legacy.whatsapp, 1);
    assert.equal(hubFake.calls.length, 1);
    assert.equal(hubFake.calls[0]!.body.dryRun, true);
    assert.match(String(hubFake.calls[0]!.headers["X-Kiorly-Signature"]), /.+/);
    assert.equal(await prisma.commsOutbox.count({ where: { tenantId } }), 0);
    const row = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: m.id } });
    assert.equal(row.status, "SENT");
    assert.equal(((row.metadata as Record<string, unknown>).commsShadow as { match: boolean }).match, true);
  });

  it("PRIMARY: legacy provider not called; HANDED_OFF + PENDING outbox row; hub down keeps it PENDING; recovery sends it once", async () => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { commsHubMode: "PRIMARY" } });
    const hubFake = fakeHub();
    const hub = service(true, hubFake.http);
    const m = await msg();
    const { w, legacy } = worker(hub);
    await w.processBatch();
    assert.equal(legacy.whatsapp, 0);
    assert.equal((await prisma.outboundMessage.findUniqueOrThrow({ where: { id: m.id } })).status, "HANDED_OFF");
    const ob = await prisma.commsOutbox.findFirstOrThrow({ where: { tenantId } });
    assert.deepEqual([ob.state, ob.idempotencyKey, ob.purpose], ["PENDING", `clinic.om.${m.id}`, "APPOINTMENT_REMINDER"]);

    hubFake.setDown(true);
    await hub.tick();
    let after = await prisma.commsOutbox.findUniqueOrThrow({ where: { id: ob.id } });
    assert.equal(after.state, "PENDING", "hub down: the row waits, nothing lost");
    assert.equal(hubFake.calls.length, 0);

    hubFake.setDown(false);
    await prisma.commsOutbox.update({ where: { id: ob.id }, data: { nextAttemptAt: new Date(Date.now() - 1000), leaseUntil: new Date(0) } });
    await hub.tick();
    await hub.tick();
    after = await prisma.commsOutbox.findUniqueOrThrow({ where: { id: ob.id } });
    assert.deepEqual([after.state, after.communicationId], ["SENT", "cm_1"]);
    assert.equal(hubFake.calls.length, 1, "sent exactly once");
    assert.equal(hubFake.calls[0]!.headers["Idempotency-Key"], `clinic.om.${m.id}`);
    assert.equal(hubFake.calls[0]!.body.templateKey, "clinic.appointment_reminder");
    assert.deepEqual(Object.keys(hubFake.calls[0]!.body.variables as object).sort(), ["clinician", "date", "org", "time"]);
    assert.deepEqual(hubFake.calls[0]!.body.deepLink, { kind: "APPOINTMENT", ref: appointmentId });
    assert.equal(hubFake.calls[0]!.body.dryRun, undefined);
  });

  it("PRIMARY: a row the hub would refuse (reminder without an appointment) fails locally with the hub's code; nothing queued, legacy not called", async () => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { commsHubMode: "PRIMARY" } });
    const hubFake = fakeHub();
    const hub = service(true, hubFake.http);
    const m = await msg({ appointmentId: null });
    const { w, legacy } = worker(hub);
    await w.processBatch();
    const row = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: m.id } });
    assert.deepEqual([row.status, row.failureClass], ["FAILED", "TEMPLATE"]);
    assert.match(row.error ?? "", /^TEMPLATE_VARIABLE_MISSING \/variables\/date,\/variables\/time$/);
    assert.equal(legacy.whatsapp, 0);
    assert.equal(await prisma.commsOutbox.count({ where: { tenantId } }), 0);
    assert.equal(hubFake.calls.length, 0);
  });

  it("PRIMARY keeps the Clinic's consent rule: a marketing recall without opt-in is refused before anything is queued", async () => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { commsHubMode: "PRIMARY" } });
    const hub = service(true, fakeHub().http);
    const m = await msg({ templateKey: "recall_birthday" });
    const { w } = worker(hub);
    await w.processBatch();
    assert.equal((await prisma.outboundMessage.findUniqueOrThrow({ where: { id: m.id } })).failureClass, "CONSENT");
    assert.equal(await prisma.commsOutbox.count({ where: { tenantId } }), 0);
  });

  it("callbacks: current and previous secret accepted, bad/stale refused, replay de-duplicated, another organisation cannot touch the row", async () => {
    const hub = service(true, fakeHub().http);
    const ctl = new CommsHubController(hub);
    const m = await msg({ status: "HANDED_OFF" });
    const ev = (eventId: string, orgId: string) => JSON.stringify({ eventId, type: "CommunicationDelivered", aggregateType: "Communication", aggregateId: "cm_x", occurredAt: new Date().toISOString(), data: { communicationId: "cm_x", idempotencyKey: `clinic.om.${m.id}`, orgId, purpose: "APPOINTMENT_REMINDER", channel: "WHATSAPP", deliveredAt: new Date().toISOString(), eventVersion: 1 } });
    const call = (raw: string, headers: Record<string, string>) => ctl.status({ rawBody: Buffer.from(raw), headers } as never, JSON.parse(raw));
    const foreign = ev(`evt-f-${stamp}`, otherTenant);
    assert.deepEqual(await call(foreign, signed(foreign)), { applied: false });
    assert.equal((await prisma.outboundMessage.findUniqueOrThrow({ where: { id: m.id } })).status, "HANDED_OFF");
    const raw = ev(`evt-d-${stamp}`, tenantId);
    await assert.rejects(() => call(raw, signed(raw, "wrong")), /Unauthorized/);
    await assert.rejects(() => call(raw, signed(raw, CB, Math.floor(Date.now() / 1000) - 3600)), /Unauthorized/);
    assert.deepEqual(await call(raw, signed(raw, CB_OLD)), { applied: true });
    assert.equal((await prisma.outboundMessage.findUniqueOrThrow({ where: { id: m.id } })).status, "DELIVERED");
    assert.deepEqual(await call(raw, signed(raw)), { applied: false, duplicate: true });
  });

  it("opt-out round trip: CommunicationOptOutRecorded withdraws marketing (PatientConsentRevoked published), transactional stays", async () => {
    await consent.putForPatient(tenantId, patientId, "actor", { consents: [{ channel: MessageChannel.WHATSAPP, purpose: "MARKETING", granted: true }] });
    const hub = service(true, fakeHub().http);
    const ctl = new CommsHubController(hub);
    const raw = JSON.stringify({ eventId: `evt-o-${stamp}`, type: "CommunicationOptOutRecorded", aggregateType: "CommunicationPreference", aggregateId: patientId, occurredAt: new Date().toISOString(), data: { orgId: tenantId, recipientRef: patientId, channel: "WHATSAPP", scope: "MARKETING", source: "STOP_KEYWORD", lifted: false, recordedAt: new Date().toISOString(), eventVersion: 1 } });
    assert.deepEqual(await ctl.status({ rawBody: Buffer.from(raw), headers: signed(raw) } as never, JSON.parse(raw)), { applied: true });
    assert.equal(await consent.isGranted(tenantId, patientId, MessageChannel.WHATSAPP, "MARKETING" as never), false);
    assert.equal(await consent.isGranted(tenantId, patientId, MessageChannel.WHATSAPP, "TRANSACTIONAL" as never), true);
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId, type: "PatientConsentRevoked" } }), 1);
  });

  it("7-day retention: final rows older than 7 days keep only recipient ref/kind/subjectRef and lose variables; pending and recent rows untouched; a second run does nothing", async () => {
    const hub = service(true, fakeHub().http);
    const req = (k: string) => ({ idempotencyKey: k, orgId: tenantId, purpose: "APPOINTMENT_REMINDER", templateKey: "clinic.appointment_reminder_whatsapp", recipient: { ref: patientId, kind: "PATIENT", subjectRef: "sub_1", phone: "+201055512345", email: "x@example.test", firstName: "Hub" }, variables: { time: "10:00" }, consent: { basis: "TRANSACTIONAL" } });
    const old = new Date(Date.now() - 8 * 86_400_000);
    const mk = async (k: string, state: string, updatedAt: Date) => {
      const id = `purge-${k}-${stamp}`;
      await prisma.commsOutbox.create({ data: { id, tenantId, idempotencyKey: `clinic.om.${id}`, purpose: "APPOINTMENT_REMINDER", request: req(`clinic.om.${id}`), state, expiresAt: new Date(Date.now() + 86_400_000) } });
      await prisma.$executeRaw`UPDATE "CommsOutbox" SET "updatedAt" = ${updatedAt} WHERE "id" = ${id}`;
      return id;
    };
    const sentOld = await mk("sent", "SENT", old);
    const failedOld = await mk("failed", "FAILED", old);
    const expiredOld = await mk("expired", "EXPIRED", old);
    const sentRecent = await mk("recent", "SENT", new Date(Date.now() - 2 * 86_400_000));
    const pendingOld = await mk("pending", "PENDING", old);
    assert.equal(await hub.purgeContactData(), 3);
    for (const id of [sentOld, failedOld, expiredOld]) {
      const r = await prisma.commsOutbox.findUniqueOrThrow({ where: { id } });
      const body = r.request as Record<string, unknown>;
      assert.deepEqual(body.recipient, { ref: patientId, kind: "PATIENT", subjectRef: "sub_1" });
      assert.equal("variables" in body, false);
      assert.equal(body.idempotencyKey, `clinic.om.${id}`, "the rest of the request is kept");
      assert.ok(!JSON.stringify(body).includes("+201055512345") && !JSON.stringify(body).includes("x@example.test"));
      assert.equal(r.updatedAt.getTime(), old.getTime(), "the retention anchor is not moved");
    }
    for (const id of [sentRecent, pendingOld]) assert.ok(JSON.stringify((await prisma.commsOutbox.findUniqueOrThrow({ where: { id } })).request).includes("+201055512345"));
    assert.equal(await hub.purgeContactData(), 0, "second run changes nothing");
  });

  it("the receiver fails closed when no callback secret is configured", async () => {
    const ctl = new CommsHubController(service(true, fakeHub().http, false));
    await assert.rejects(() => ctl.status({ rawBody: Buffer.from("{}"), headers: {} } as never, {}), /Not Found/);
  });
});
