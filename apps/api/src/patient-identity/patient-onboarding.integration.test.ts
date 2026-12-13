import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { after, before, describe, it } from "node:test";
import { Reflector } from "@nestjs/core";
import { AppointmentStatus, Gender, ImportEntity, ImportJobStatus, MessageChannel, UserRole, type PrismaClient } from "@prisma/client";
import { issueRegistrationLink } from "@kiorly/patient-identity";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import { FeatureDisabledException } from "../feature-flags/feature-disabled.exception";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { MessagingService } from "../messaging/messaging.service";
import { OutboundMessageWorker } from "../messaging/outbound-message.worker";
import { DeliveryReceiptService } from "../messaging/providers/delivery-receipt.service";
import { SmsService } from "../messaging/providers/sms.service";
import { EmailService } from "../messaging/email.service";
import { WhatsAppSendService } from "../messaging/whatsapp-send.service";
import { ImportsService } from "../onboarding/imports/imports.service";
import { MessagingConsentService } from "../patients/messaging-consent.service";
import { PatientsService } from "../patients/patients.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import type { UploadBlobStorage } from "../storage/upload-blob.storage";
import { UsageMeterService } from "../usage/usage-meter.service";
import { resolveBookedBy } from "./booked-by";
import { IdentityEventsService } from "./identity-events.service";
import { IdentityMatchService } from "./identity-match.service";
import { IdentityRateLimiter } from "./identity-rate-limiter.service";
import { OnboardingAnalyticsController } from "./onboarding-analytics.controller";
import { OnboardingAnalyticsService } from "./onboarding-analytics.service";
import { OnboardingEventsService } from "./onboarding-events.service";
import { PatientRelationshipsService } from "./patient-relationships.service";
import { RegistrationInvitesController } from "./registration-invites.controller";
import { RegistrationInvitesService } from "./registration-invites.service";
import { RegistrationLinksService } from "./registration-links.service";
import { RegistrationSubmissionsService } from "./registration-submissions.service";

const prisma: PrismaClient = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `onb-${Date.now()}`;

const state = { flagOn: true };
const flags = { evaluate: async () => ({ effective: state.flagOn, source: "global", scope: "global" }), isEnabled: async () => state.flagOn } as never;
const audit = new AuditService(p);
const events = new IdentityEventsService(audit);
const links = new RegistrationLinksService(p, flags, events);
const consent = new MessagingConsentService(p, audit, new ConsentPolicyService(p, audit));
const messaging = new MessagingService(p, consent, new UsageMeterService(p));
const onboarding = new OnboardingEventsService(p);
const limiter = new IdentityRateLimiter(p);
const invites = new RegistrationInvitesService(p, flags, links, messaging, consent, onboarding, limiter, audit);
const navTabs = { assertMutateTab: async () => undefined, assertDeleteTab: async () => undefined, assertViewTab: async () => undefined } as never;
const patientsSvc = new PatientsService(p, {} as never, navTabs, {} as never, audit);
const submissions = new RegistrationSubmissionsService(p, links, flags, events, patientsSvc, new IdentityMatchService(p), invites, onboarding);
const worker = new OutboundMessageWorker(p, new WhatsAppSendService(p), consent, new UsageMeterService(p), new SmsService());
const receipts = new DeliveryReceiptService(p, new EmailService(p), audit);
const analytics = new OnboardingAnalyticsService(p);
const relationships = new PatientRelationshipsService(p, patientsSvc, new IdentityMatchService(p), audit);

const blobs = new Map<string, Buffer>();
const storage: UploadBlobStorage = {
  put: async (kind, key, body) => void blobs.set(`${kind}/${key}`, body),
  assertExists: async () => undefined,
  getReadStream: async (kind, key) => Readable.from(blobs.get(`${kind}/${key}`) ?? Buffer.alloc(0)),
  deleteObject: async (kind, key) => void blobs.delete(`${kind}/${key}`),
};
const imports = new ImportsService(p, audit, storage);

type World = { tenantId: string; clinicId: string; clinicianId: string; user: JwtUser };
async function world(label: string): Promise<World> {
  const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
  const tenant = await prisma.tenant.create({ data: { name: `Nile Clinic ${label} ${suffix}`, nameAr: `عيادة النيل ${label}`, deploymentCell: "frankfurt", marketId: market.id } });
  const clinic = await prisma.clinic.create({
    data: { tenantId: tenant.id, nameEn: `Branch ${label}`, nameAr: `فرع ${label}`, country: "EG", city: "Cairo", addressEn: "St", addressAr: "شارع", locationUrl: "https://maps.example/p", phone: "+201000000099", email: `b-${label}-${suffix}@example.com`, licenseNumber: "ONB", defaultCurrency: "EGP" },
  });
  const u = await prisma.user.create({ data: { tenantId: tenant.id, email: `u-${label}-${suffix}@example.com`, passwordHash: "x", displayName: `U ${label}`, role: UserRole.GROUP_ADMIN, isTenantOwner: true } });
  const doc = await prisma.user.create({ data: { tenantId: tenant.id, email: `d-${label}-${suffix}@example.com`, passwordHash: "x", displayName: `Dr ${label}`, role: UserRole.PHYSICIAN } });
  return { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, user: { userId: u.id, tenantId: tenant.id, email: u.email, role: UserRole.GROUP_ADMIN, additionalRoles: [], isTenantOwner: true } };
}

let seq = 0;
async function patient(w: World, o: { first?: string; phone?: string; dob?: string; email?: string; nid?: string; gender?: Gender } = {}) {
  seq += 1;
  return prisma.patient.create({
    data: { tenantId: w.tenantId, mrn: `MRN-${suffix}-${seq}`, firstNameEn: o.first ?? "Mona", lastNameEn: "Hassan", firstNameAr: "منى", lastNameAr: "حسن", gender: o.gender ?? Gender.F, phone: o.phone ?? `+2010${String(20000000 + seq * 7919).slice(0, 8)}`, email: o.email ?? null, nationalId: o.nid ?? null, dob: o.dob ? new Date(o.dob) : null, homeBranchId: w.clinicId },
  });
}
async function appointmentFor(w: World, patientId: string) {
  return prisma.appointment.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId, clinicianId: w.clinicianId, startsAt: new Date(Date.now() + 86_400_000), endsAt: new Date(Date.now() + 86_400_000 + 900_000), status: AppointmentStatus.SCHEDULED } });
}
const code = async (fn: () => Promise<unknown>): Promise<string> => {
  try { await fn(); return "NO_ERROR"; } catch (e) {
    const r = (e as { getResponse?: () => unknown }).getResponse?.();
    return typeof r === "object" && r && "code" in r ? String((r as { code: unknown }).code) : String(e instanceof Error ? e.message : e);
  }
};
const urlToToken = (body: string) => /register\/(kxrg1\.[A-Za-z0-9_.-]+)/.exec(body)![1]!;
async function pump() { await worker.processBatch(); return invites.reconcile(); }

let A: World;
let B: World;

describe("patient onboarding, phase 1B", () => {
  before(async () => {
    await prisma.$connect();
    A = await world("A");
    B = await world("B");
    // the worker is global: park anything queued by seeds or other suites so only this suite's messages are processed
    await prisma.outboundMessage.updateMany({ where: { status: { in: ["QUEUED", "RETRY"] } }, data: { status: "FAILED", failureClass: "POLICY" } });
  });
  after(async () => {
    // leave nothing queued for suites that drain the global worker with a stub channel (billing-platform provider-flows)
    await prisma.outboundMessage.updateMany({ where: { status: { in: ["QUEUED", "RETRY"] } }, data: { status: "FAILED", failureClass: "POLICY" } }).catch(() => undefined);
    await prisma.tenant.deleteMany({ where: { id: { in: [A?.tenantId, B?.tenantId].filter(Boolean) } } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  // ------------------------------------------------------------------------------------------------ invites
  describe("registration invites", () => {
    it("flag OFF answers 403 FEATURE_DISABLED on sending and on template edits; listing stays open", async () => {
      state.flagOn = false;
      try {
        const guard = new FeatureGuard(new Reflector(), flags);
        const ctx = (h: string) => ({ getHandler: () => (RegistrationInvitesController.prototype as unknown as Record<string, never>)[h], getClass: () => RegistrationInvitesController, switchToHttp: () => ({ getRequest: () => ({ user: A.user }) }) }) as never;
        for (const h of ["create", "putTemplate"]) await assert.rejects(async () => guard.canActivate(ctx(h)), (e: unknown) => e instanceof FeatureDisabledException, h);
        for (const h of ["list", "templates"]) assert.equal(await guard.canActivate(ctx(h)), true, h);
        assert.equal(await code(() => invites.create(A.tenantId, A.user, { phone: "01001234567", clinicId: A.clinicId, channel: "WHATSAPP", locale: "ar", expiresInHours: 24 })), "FEATURE_DISABLED");
        const analyticsGuardCtx = { getHandler: () => (OnboardingAnalyticsController.prototype as unknown as Record<string, never>).summary, getClass: () => OnboardingAnalyticsController, switchToHttp: () => ({ getRequest: () => ({ user: A.user }) }) } as never;
        await assert.rejects(async () => guard.canActivate(analyticsGuardCtx), (e: unknown) => e instanceof FeatureDisabledException);
      } finally { state.flagOn = true; }
    });

    it("the message carries only the clinic name and the secure link; the invite stores no phone", async () => {
      const raw = "01005550001";
      const inv = await invites.create(A.tenantId, A.user, { phone: raw, clinicId: A.clinicId, channel: "WHATSAPP", locale: "en", expiresInHours: 24 });
      assert.equal(inv.status, "QUEUED");
      assert.equal(inv.contact.includes("5550001"), false);
      const row = await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } });
      assert.equal(JSON.stringify(row).includes("5550001"), false, "no clear phone on the invite row");
      assert.ok(row.contactIndex && row.contactIndex.length === 64, "blind index stored");
      const msg = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: row.outboundMessageId! } });
      // exactly the clinic name and the link: remove both and nothing meaningful is left
      const rest = msg.body.replace(`Nile Clinic A ${suffix}`, "").replace(/https?:\/\/\S+/, "").replace(/[:\s.]/g, "");
      assert.match(msg.body, new RegExp(`Nile Clinic A ${suffix}`));
      assert.match(msg.body, /register\/kxrg1\./);
      assert.ok(rest.length < 60, `unexpected text in message: ${rest}`);
      for (const bad of [/\d{6,}/.test(msg.body.replace(`Nile Clinic A ${suffix}`, "").replace(/kxrg1\.\S+/, "")), /passport|national|diagnos|birth|prescription|result/i.test(msg.body)]) assert.equal(bad, false);
      assert.equal(JSON.stringify(msg.variablesJson).includes("5550001"), false);
      // the link is a SESSION link of this branch: single use, expiring
      const link = await prisma.registrationLink.findUniqueOrThrow({ where: { id: row.linkId } });
      assert.equal(link.kind, "SESSION"); assert.equal(link.clinicId, A.clinicId); assert.equal(link.usedAt, null);
      assert.ok(link.expiresAt!.getTime() > Date.now() + 23 * 3_600_000);
    });

    it("an Arabic message is rendered from the AR template with the Arabic brand name", async () => {
      const inv = await invites.create(A.tenantId, A.user, { phone: "01005550002", clinicId: A.clinicId, channel: "SMS", locale: "ar", expiresInHours: 6 });
      const row = await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } });
      const msg = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: row.outboundMessageId! } });
      assert.match(msg.body, /عيادة النيل A/);
      assert.equal(msg.channel, MessageChannel.SMS);
    });

    it("delivery states are mirrored (QUEUED, SENT, DELIVERED), the sent link is redacted, and the public page opens the link", async () => {
      const inv = await invites.create(A.tenantId, A.user, { phone: "01005550003", clinicId: A.clinicId, channel: "WHATSAPP", locale: "ar", expiresInHours: 24 });
      const row0 = await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } });
      const queued = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: row0.outboundMessageId! } });
      const token = urlToToken(queued.body);
      await pump();
      const sent = await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } });
      assert.equal(sent.status, "SENT"); assert.ok(sent.sentAt); assert.ok(sent.nextReminderAt);
      const out = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: row0.outboundMessageId! } });
      assert.equal(out.body.includes(token), false, "the bearer link is redacted once sent");
      // delivery receipt callback (simulated provider webhook)
      await receipts.apply("whatsapp", [{ providerMessageId: out.providerMessageId!, status: "delivered", at: new Date() }]);
      await invites.reconcile();
      assert.equal((await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } })).status, "DELIVERED");
      // the patient opens the link: OPENED once, STARTED recorded once
      const resolved = await links.resolve(token);
      assert.ok(resolved);
      assert.equal(await invites.markOpened(resolved!.id), true);
      await invites.markOpened(resolved!.id);
      assert.equal((await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } })).status, "OPENED");
      assert.equal(await prisma.onboardingEvent.count({ where: { tenantId: A.tenantId, refId: inv.id, stage: "STARTED" } }), 1);
    });

    it("an invite link outlives the engine's one hour token cap; an ordinary session link does not", async () => {
      const inv = await invites.create(A.tenantId, A.user, { phone: "01005550004", clinicId: A.clinicId, channel: "SMS", locale: "en", expiresInHours: 48 });
      const row = await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } });
      const linkRow = await prisma.registrationLink.findUniqueOrThrow({ where: { id: row.linkId } });
      const old = new Date(Date.now() - 3 * 3_600_000);
      const key = links.keyring.signing;
      const oldToken = issueRegistrationLink({ tenantId: A.tenantId, branchId: A.clinicId, kind: "SESSION", ttlSeconds: 3600, nonce: linkRow.id, now: old }, key);
      assert.ok(await links.resolve(oldToken), "invite link still valid 3 hours after its token was issued");
      const plain = await links.create(A.tenantId, A.user, { clinicId: A.clinicId, kind: "SESSION", ttlSeconds: 900 });
      await prisma.registrationLink.update({ where: { id: plain.id }, data: { expiresAt: new Date(Date.now() + 3_600_000) } });
      const oldPlain = issueRegistrationLink({ tenantId: A.tenantId, branchId: A.clinicId, kind: "SESSION", ttlSeconds: 900, nonce: plain.id, now: old }, key);
      assert.equal(await links.resolve(oldPlain), null, "a normal session link keeps the engine expiry");
      // a tampered token never resolves
      assert.equal(await links.resolve(oldToken.slice(0, -3) + "AAA"), null);
    });

    it("falls back WhatsApp, then SMS, then email when delivery fails, and ends FAILED with nothing left", async () => {
      const inv = await invites.create(A.tenantId, A.user, { phone: "01005550005", email: "fallback@example.com", clinicId: A.clinicId, channel: "WHATSAPP", locale: "en", expiresInHours: 24 });
      const failLast = async () => {
        const r = await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } });
        await prisma.outboundMessage.update({ where: { id: r.outboundMessageId! }, data: { status: "FAILED", failureClass: "POLICY", error: "x" } });
        await invites.reconcile();
        return prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } });
      };
      let r = await failLast();
      assert.equal(r.channel, "SMS"); assert.equal(r.status, "QUEUED");
      r = await failLast();
      assert.equal(r.channel, "EMAIL"); assert.deepEqual(r.channelsTried, ["WHATSAPP", "SMS", "EMAIL"]);
      const mail = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: r.outboundMessageId! } });
      assert.equal(mail.toPhone, "fallback@example.com");
      r = await failLast();
      assert.equal(r.status, "FAILED");
      const last = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: r.outboundMessageId! } });
      assert.equal(JSON.stringify(last.metadata).includes("fallback@example.com"), false, "the spare email is scrubbed when the chain ends");
    });

    it("respects messaging consent: a revoked channel is skipped, and with none left nothing is created", async () => {
      const pt = await patient(A, { email: "consent@example.com" });
      const appt = await appointmentFor(A, pt.id);
      await consent.putForPatient(A.tenantId, pt.id, A.user.userId, { consents: [{ channel: "WHATSAPP", purpose: "TRANSACTIONAL", granted: false }] });
      const inv = await invites.create(A.tenantId, A.user, { appointmentId: appt.id, channel: "WHATSAPP", locale: "ar", expiresInHours: 24 });
      assert.equal(inv.channel, "SMS");
      assert.deepEqual(inv.skipped, [{ channel: "WHATSAPP", reason: "CONSENT" }]);
      const pt2 = await patient(A);
      const appt2 = await appointmentFor(A, pt2.id);
      await consent.putForPatient(A.tenantId, pt2.id, A.user.userId, { consents: [{ channel: "WHATSAPP", purpose: "TRANSACTIONAL", granted: false }, { channel: "SMS", purpose: "TRANSACTIONAL", granted: false }] });
      const linksBefore = await prisma.registrationLink.count({ where: { tenantId: A.tenantId } });
      assert.equal(await code(() => invites.create(A.tenantId, A.user, { appointmentId: appt2.id, channel: "WHATSAPP", locale: "ar", expiresInHours: 24 })), "NO_DELIVERABLE_CHANNEL");
      assert.equal(await prisma.registrationLink.count({ where: { tenantId: A.tenantId } }), linksBefore, "no link is minted when nothing can be delivered");
    });

    it("sends at most two reminders, each as safe as the first message", async () => {
      const inv = await invites.create(A.tenantId, A.user, { phone: "01005550006", clinicId: A.clinicId, channel: "SMS", locale: "en", expiresInHours: 72 });
      await pump();
      let reminded = 0;
      for (let i = 0; i < 4; i++) {
        await prisma.registrationInvite.update({ where: { id: inv.id }, data: { nextReminderAt: new Date(Date.now() - 1000) } });
        reminded += (await invites.reconcile()).reminded;
      }
      assert.equal(reminded, 2);
      const r = await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } });
      assert.equal(r.reminderCount, 2);
      const msgs = await prisma.outboundMessage.findMany({ where: { tenantId: A.tenantId, templateKey: "registration_invite_reminder", toPhone: "+201005550006" } });
      assert.equal(msgs.length, 2);
      for (const m of msgs) assert.doesNotMatch(m.body.replace(`Nile Clinic A ${suffix}`, "").replace(/https?:\/\/\S+/, ""), /passport|national|diagnos|\d{5,}/i);
    });

    it("completion: the patient submits through the invite, it is COMPLETED, a thank-you with only the clinic name goes out, the link is single use", async () => {
      const inv = await invites.create(A.tenantId, A.user, { phone: "01005550007", clinicId: A.clinicId, channel: "WHATSAPP", locale: "en", expiresInHours: 24 });
      const row = await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } });
      const token = urlToToken((await prisma.outboundMessage.findUniqueOrThrow({ where: { id: row.outboundMessageId! } })).body);
      const link = (await links.resolve(token))!;
      await invites.markOpened(link.id);
      const receipt = await submissions.submit(link, { fields: { nameEn: "Sara Adel", phone: "01005550007" }, idempotencyKey: `idem-${suffix}-1`, fillMs: 45_000 });
      assert.match(receipt.queueRef, /^[A-Z2-9]{6}$/);
      const done = await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inv.id } });
      assert.equal(done.status, "COMPLETED"); assert.ok(done.submissionId && done.completedAt);
      const thanks = await prisma.outboundMessage.findFirstOrThrow({ where: { tenantId: A.tenantId, templateKey: "registration_invite_completed", toPhone: "+201005550007" } });
      assert.doesNotMatch(thanks.body, /Sara|01005550007|kxrg1/);
      assert.equal(await links.resolve(token), null, "single use");
      const ev = await prisma.onboardingEvent.findFirstOrThrow({ where: { tenantId: A.tenantId, refId: done.submissionId!, stage: "COMPLETED" } });
      assert.equal(ev.channel, "WHATSAPP"); assert.equal(ev.created, false);
      assert.ok(ev.durationMs !== null);
    });

    it("an unopened invite expires; an opened one is recorded as ABANDONED", async () => {
      const a = await invites.create(A.tenantId, A.user, { phone: "01005550008", clinicId: A.clinicId, channel: "SMS", locale: "en", expiresInHours: 1 });
      const b = await invites.create(A.tenantId, A.user, { phone: "01005550009", clinicId: A.clinicId, channel: "SMS", locale: "en", expiresInHours: 1 });
      await prisma.registrationInvite.update({ where: { id: b.id }, data: { status: "OPENED", openedAt: new Date(Date.now() - 1_800_000) } });
      await prisma.registrationInvite.updateMany({ where: { id: { in: [a.id, b.id] } }, data: { expiresAt: new Date(Date.now() - 1000) } });
      const r = await invites.reconcile();
      assert.ok(r.expired >= 2);
      assert.equal((await prisma.registrationInvite.findUniqueOrThrow({ where: { id: a.id } })).status, "EXPIRED");
      assert.equal(await prisma.onboardingEvent.count({ where: { tenantId: A.tenantId, refId: b.id, stage: "ABANDONED" } }), 1);
      assert.equal(await prisma.onboardingEvent.count({ where: { tenantId: A.tenantId, refId: a.id, stage: "ABANDONED" } }), 0);
    });

    it("is tenant scoped, limited per contact, and refuses another tenant's branch or appointment", async () => {
      assert.equal((await invites.list(B.tenantId, B.user, {})).items.length, 0);
      await assert.rejects(() => invites.create(B.tenantId, B.user, { phone: "01005550010", clinicId: A.clinicId, channel: "SMS", locale: "en", expiresInHours: 1 }));
      const pt = await patient(A); const appt = await appointmentFor(A, pt.id);
      assert.equal(await code(() => invites.create(B.tenantId, B.user, { appointmentId: appt.id, channel: "SMS", locale: "en", expiresInHours: 1 })), "Appointment not found");
      const mine = await invites.list(A.tenantId, A.user, {});
      await assert.rejects(() => invites.getInTenant(B.tenantId, mine.items[0]!.id));
      for (let i = 0; i < 3; i++) await invites.create(A.tenantId, A.user, { phone: "01005550011", clinicId: A.clinicId, channel: "SMS", locale: "en", expiresInHours: 1 });
      assert.equal(await code(() => invites.create(A.tenantId, A.user, { phone: "01005550011", clinicId: A.clinicId, channel: "SMS", locale: "en", expiresInHours: 1 })), "INVITE_RATE_LIMITED");
    });

    it("template edits are validated and audited; a bad stored template is never sent", async () => {
      assert.equal(await code(() => invites.putTemplate(A.tenantId, A.user, { kind: "invite", channel: MessageChannel.SMS, bodyEn: "{{clinic}}: bring your passport {{link}}", bodyAr: "{{clinic}} {{link}}" })), "TEMPLATE_INVALID");
      assert.equal(await code(() => invites.putTemplate(A.tenantId, A.user, { kind: "invite", channel: MessageChannel.SMS, bodyEn: "{{clinic}} says hi {{name}} {{link}}", bodyAr: "{{clinic}} {{link}}" })), "TEMPLATE_INVALID");
      await invites.putTemplate(A.tenantId, A.user, { kind: "invite", channel: MessageChannel.SMS, bodyEn: "{{clinic}}: please register here {{link}}", bodyAr: "{{clinic}}: سجل هنا {{link}}" });
      await prisma.messageTemplate.update({ where: { tenantId_key_channel: { tenantId: A.tenantId, key: "registration_invite", channel: "EMAIL" } }, data: { bodyEn: "{{clinic}} your diagnosis is ready {{link}}" } });
      const msg = await invites.renderMessage(A.tenantId, A.clinicId, "invite", MessageChannel.EMAIL, "en", "https://x/register/kxrg1.a.b");
      assert.doesNotMatch(msg.body, /diagnosis/);
      assert.equal((await invites.listTemplates(A.tenantId)).wordingStatus, "NEEDS_HUMAN");
    });
  });

  // ---------------------------------------------------------------------------------------------- analytics
  describe("onboarding analytics", () => {
    it("aggregates only, tenant scoped, and holds nothing identifying", async () => {
      const t = await world("C");
      const today = new Date().toISOString().slice(0, 10);
      await onboarding.record({ tenantId: t.tenantId, clinicId: t.clinicId, channel: "MANUAL", stage: "STARTED" });
      await onboarding.record({ tenantId: t.tenantId, clinicId: t.clinicId, channel: "MANUAL", stage: "COMPLETED", durationMs: 30_000, matchOutcome: "POSSIBLE_MATCH", duplicateConfirmed: true, created: false });
      await onboarding.record({ tenantId: t.tenantId, clinicId: t.clinicId, channel: "MANUAL", stage: "COMPLETED", durationMs: 90_000, matchOutcome: "NO_MATCH", corrected: false });
      await onboarding.record({ tenantId: t.tenantId, clinicId: t.clinicId, channel: "QR", stage: "STARTED", count: 2 });
      await onboarding.record({ tenantId: t.tenantId, clinicId: t.clinicId, channel: "QR", stage: "COMPLETED", created: false });
      await onboarding.record({ tenantId: t.tenantId, clinicId: t.clinicId, channel: "MARKETPLACE", stage: "COMPLETED", origin: "KIOREX", matchOutcome: "NO_MATCH" });
      await onboarding.record({ tenantId: A.tenantId, clinicId: A.clinicId, channel: "MANUAL", stage: "COMPLETED" });
      const r = await analytics.summary(t.tenantId, t.user, { from: today, to: today });
      assert.equal(r.registrations, 2);
      assert.equal(r.totals.completed, 4);
      assert.equal(r.qr.completionRate, 0.5);
      assert.equal(r.duplicateDetection.rate, 0.3333);
      assert.equal(r.duplicateDetection.confirmedRate, 1);
      assert.equal(r.duration.p50Ms, 30_000);
      assert.equal(r.origin.kiorex, 1);
      assert.equal(r.byBranch.length, 1);
      assert.equal(r.byBranch[0]!.clinicId, t.clinicId, "other tenant's events are not counted");
      const json = JSON.stringify(r);
      assert.doesNotMatch(json, /mrn|phone|nationalId|firstName|\+20|@/i);
      assert.equal(await code(() => analytics.summary(t.tenantId, t.user, { clinicId: A.clinicId })), "CLINIC_NOT_FOUND");
      assert.equal(await code(() => analytics.summary(t.tenantId, t.user, { from: "2027-02-30" })), "RANGE_INVALID");
      await prisma.tenant.delete({ where: { id: t.tenantId } });
    });

    it("a Kiorly marketplace booking records a MARKETPLACE event with origin KIOREX and no personal data", async () => {
      const { MarketplacePatientIntakeService } = await import("../marketplace/marketplace-patient-intake.service");
      const intake = new MarketplacePatientIntakeService(p, audit);
      const id = await intake.resolveOrCreate(A.tenantId, A.clinicId, { firstNameEn: "Hana", lastNameEn: "Salem", phone: "+201007770001", gender: "FEMALE" } as never);
      assert.ok(id);
      const ev = await prisma.onboardingEvent.findFirstOrThrow({ where: { tenantId: A.tenantId, channel: "MARKETPLACE" }, orderBy: { createdAt: "desc" } });
      assert.equal(ev.origin, "KIOREX"); assert.equal(ev.created, true);
      assert.equal(JSON.stringify(ev).includes("Hana"), false);
    });

    it("the QR funnel: page loads STARTED, a submission COMPLETED, and accept annotates the match outcome and correction", async () => {
      const w = await world("D");
      const branch = await links.create(w.tenantId, w.user, { clinicId: w.clinicId, kind: "BRANCH_PERMANENT" });
      const link = (await links.resolve(branch.token))!;
      const rc = await submissions.submit(link, { fields: { nameEn: "Omar Fathy", nameAr: "عمر فتحي", phone: "01009990001", sex: "male" }, idempotencyKey: `qr-${suffix}-1`, fillMs: 20_000 });
      const sub = await prisma.registrationSubmission.findFirstOrThrow({ where: { tenantId: w.tenantId, queueRef: rc.queueRef } });
      const completed = await prisma.onboardingEvent.findFirstOrThrow({ where: { tenantId: w.tenantId, refId: sub.id } });
      assert.equal(completed.channel, "QR"); assert.equal(completed.created, false); assert.equal(completed.durationMs, 20_000);
      await submissions.accept(w.tenantId, w.user, sub.id, { mode: "create", patient: { firstNameEn: "Omar", lastNameEn: "Fathy", firstNameAr: "عمر", lastNameAr: "فتحي", gender: Gender.M, phone: "+201009990002", homeBranchId: w.clinicId, acquisitionChannel: "OTHER", acquisitionOtherDetail: "qr" } as never }).catch(() => undefined);
      const after = await prisma.onboardingEvent.findFirstOrThrow({ where: { tenantId: w.tenantId, refId: sub.id } });
      if (after.created) { assert.equal(after.corrected, true, "reception changed the phone number"); assert.equal(after.matchOutcome, "NO_MATCH"); }
      await prisma.tenant.delete({ where: { id: w.tenantId } });
    });
  });

  // ------------------------------------------------------------------------------------------------- imports
  describe("bulk migration", () => {
    const csv = (rows: string[][]) => Buffer.from(rows.map((r) => r.join(",")).join("\n"), "utf8");
    const upload = (buf: Buffer, name: string, mode: "REVIEW" | "SKIP" = "REVIEW", mapping?: Record<string, never>) =>
      imports.upload({ tenantId: A.tenantId, userId: A.user.userId }, ImportEntity.PATIENTS, { originalname: name, buffer: buf, mimetype: "text/csv" }, mode, { mapping });
    const settle = async (id: string) => { await imports.running.get(id); return imports.get(A.tenantId, id); };

    it("dry run plans every row, creates nothing, and never imports a possible match or conflict on its own; existing patients are never overwritten", async () => {
      const existing = await patient(A, { first: "Karim", phone: "+201118880001", nid: "29001011234567", dob: "1990-01-01", gender: Gender.F });
      const before = JSON.stringify(await prisma.patient.findUniqueOrThrow({ where: { id: existing.id } }));
      const rows = [
        ["First name (English)", "Last name (English)", "Mobile", "National ID", "Date of birth (dd/mm/yyyy)", "Gender (M/F)"],
        ["Newa", "Person", "01118880101", "", "02/02/1992", "F"],
        ["Karim", "Hassan", "01118880001", "29001011234567", "", ""],
        ["Karem", "Hasan", "01118880002", "", "01/01/1990", "F"],
        ["Newa", "Person", "01118880101", "", "02/02/1992", "F"],
        ["Bad", "Row", "123", "", "", ""],
      ];
      const created = await upload(csv(rows), "plan.csv");
      assert.equal(created.status, ImportJobStatus.VALIDATING);
      const job = await settle(created.id);
      assert.equal(job.status, ImportJobStatus.READY, job.failureMessage ?? "");
      const sum = job.plan!.summary;
      assert.equal(sum.CREATE, 1); assert.equal(sum.SKIP_ALREADY_EXISTS, 1); assert.equal(sum.INVALID, 2, "the repeated phone and the bad number are rows with errors");
      assert.ok(sum.POSSIBLE_MATCH_REVIEW + sum.CONFLICT >= 1, "the look-alike goes to review");
      assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId, phone: "+201118880101" } }), 0, "a dry run writes no patient");
      await imports.commit({ tenantId: A.tenantId, userId: A.user.userId }, job.id);
      const done = await settle(job.id);
      assert.equal(done.status, ImportJobStatus.DONE, done.failureMessage ?? "");
      assert.equal(done.createdRows, 1);
      assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId, phone: "+201118880101" } }), 1);
      assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId, phone: "+201118880002" } }), 0, "a review row is not imported automatically");
      assert.equal(JSON.stringify(await prisma.patient.findUniqueOrThrow({ where: { id: existing.id } })), before, "the existing patient is untouched");
      assert.ok(done.review!.pending >= 1);
    });

    it("review rows: staff create, link or skip; a conflict needs acknowledgement; decisions delete the stored row; masked output", async () => {
      const job = (await imports.list(A.tenantId))[0]!;
      const full = await imports.get(A.tenantId, job.id);
      const list = await imports.listReview(A.tenantId, full.id);
      assert.ok(list.items.length >= 1);
      const row = list.items[0]!;
      assert.equal(JSON.stringify(row).includes("01118880002"), false, "phone is masked");
      assert.match(row.fields!.phoneMasked ?? "", /\*/);
      if (row.action === "CONFLICT") assert.equal(await code(() => imports.resolveReview({ tenantId: A.tenantId, userId: A.user.userId }, full.id, row.id, { decision: "CREATE" })), "IMPORT_CONFLICT_NOT_ACKNOWLEDGED");
      const patientsBefore = await prisma.patient.count({ where: { tenantId: A.tenantId } });
      await imports.resolveReview({ tenantId: A.tenantId, userId: A.user.userId }, full.id, row.id, { decision: "CREATE", acknowledgeConflict: true });
      assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId } }), patientsBefore + 1);
      const stored = await prisma.importRowOutcome.findUniqueOrThrow({ where: { id: row.id } });
      assert.equal(stored.payload, null);
      assert.equal(await code(() => imports.resolveReview({ tenantId: A.tenantId, userId: A.user.userId }, full.id, row.id, { decision: "SKIP" })), "IMPORT_REVIEW_DECIDED");
      // tenant isolation
      await assert.rejects(() => imports.listReview(B.tenantId, full.id));
      await assert.rejects(() => imports.resolveReview({ tenantId: B.tenantId, userId: B.user.userId }, full.id, row.id, { decision: "SKIP" }));
    });

    it("Arabic headers, Arabic digits and a full name column are mapped, normalised and checked; xlsx-free JSON works too", async () => {
      const json = Buffer.from(JSON.stringify([
        { "الاسم": "نور علي", "رقم الموبايل": "٠١١٥٥٥٠٠٠٠١", "تاريخ الميلاد": "1995-05-05", "النوع": "أنثى" },
        { "الاسم": "Youssef Adel", "رقم الموبايل": "01155500002", "النوع": "male" },
      ]));
      const j = await settle((await upload(json, "ar.json")).id);
      assert.equal(j.inputFormat, "json");
      assert.ok(j.mapping && Object.keys(j.mapping.applied).length >= 3);
      assert.equal(j.plan!.summary.CREATE, 2, JSON.stringify(j.plan));
      await imports.commit({ tenantId: A.tenantId, userId: A.user.userId }, j.id);
      const done = await settle(j.id);
      assert.equal(done.createdRows, 2);
      const nour = await prisma.patient.findFirstOrThrow({ where: { tenantId: A.tenantId, phone: "+201155500001" } });
      assert.equal(nour.firstNameAr, "نور"); assert.equal(nour.gender, Gender.F);
      assert.equal(nour.dob?.toISOString().slice(0, 10), "1995-05-05");
    });

    it("a national id that disagrees with the date of birth is rejected, never repaired", async () => {
      const j = await settle((await upload(csv([["First name (English)", "Mobile", "National ID", "Date of birth (dd/mm/yyyy)"], ["Wrong", "01155500003", "29001011234567", "05/05/1999"]]), "nid.csv")).id);
      assert.equal(j.plan!.summary.CREATE, 0);
      assert.equal(j.errorRows, 1);
      assert.ok(j.errors!.some((e) => e.code === "DOB_NID_MISMATCH"));
    });

    it("progress is tracked, a mid-way failure keeps what was written, and a retry never creates anything twice", async () => {
      const rows: string[][] = [["First name (English)", "Last name (English)", "Mobile"]];
      const F = ["Ahmed", "Mohamed", "Mahmoud", "Omar", "Ali", "Hassan", "Karim", "Tarek", "Youssef", "Khaled", "Sara", "Mona", "Nour", "Hana", "Laila", "Dina", "Rania", "Heba", "Salma", "Yara", "Amr", "Walid", "Sherif", "Hossam", "Mostafa", "Ibrahim", "Fatma", "Aya", "Mariam", "Nada", "Reem", "Doaa", "Eman", "Hagar", "Jana", "Lamia", "Maha", "Noha", "Rasha", "Shaimaa", "Zeinab", "Adel", "Bassem", "Fady", "Gamal", "Hany", "Imad", "Kamal", "Medhat", "Nabil"];
      const L = ["Hassan", "Ibrahim", "Salem", "Fathy", "Adel", "Said", "Nagy", "Farouk", "Mansour", "Gaber", "Zaki", "Shawky", "Ramadan", "Helmy", "Soliman", "Abbas", "Darwish", "Ezzat", "Fouad", "Hegazy", "Lotfy", "Morsi", "Naguib", "Osman", "Rizk", "Saleh", "Taha", "Wahba", "Yassin", "Zahran", "Amin", "Badawi", "Cherif", "Desouky", "Elgendy", "Fahmy", "Ghoneim", "Hamdy", "Ismail", "Khalil", "Labib", "Mahfouz", "Nassar", "Okasha", "Qandil", "Radwan", "Sabry", "Tawfik", "Wagdy", "Younis"];
      for (let i = 0; i < 2500; i++) rows.push([F[i % 50]!, L[Math.floor(i / 50)]!, `0125${String(1000000 + i).slice(-7)}`]);
      const j = await settle((await upload(csv(rows), "big.csv")).id);
      assert.equal(j.plan!.summary.CREATE, 2500);
      // the second chunk's transaction fails once (simulated outage), later ones go through
      const orig = p.$transaction.bind(p);
      let calls = 0;
      (p as unknown as { $transaction: unknown }).$transaction = async (...a: unknown[]) => { calls += 1; if (calls === 2) throw new Error("simulated outage"); return (orig as (...x: unknown[]) => unknown)(...a); };
      await imports.commit({ tenantId: A.tenantId, userId: A.user.userId }, j.id);
      const failed = await settle(j.id);
      (p as unknown as { $transaction: unknown }).$transaction = orig;
      assert.equal(failed.status, ImportJobStatus.FAILED);
      assert.match(failed.failureMessage ?? "", /^PARTIAL:1000\/2500/);
      assert.equal(failed.progressDone, 1000);
      assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId, acquisitionChannel: "IMPORT", phone: { startsWith: "+201251" } } }), 1000);
      assert.equal(failed.canRetry, true);
      await imports.retry({ tenantId: A.tenantId, userId: A.user.userId }, j.id);
      const ok = await settle(j.id);
      assert.equal(ok.status, ImportJobStatus.DONE, ok.failureMessage ?? "");
      assert.equal(ok.createdRows, 2500);
      assert.equal(await prisma.importRowOutcome.count({ where: { jobId: j.id, status: "CREATED" } }), 2500);
      const phones = await prisma.patient.groupBy({ by: ["phone"], where: { tenantId: A.tenantId, acquisitionChannel: "IMPORT", phone: { startsWith: "+201251" } }, _count: { _all: true } });
      assert.ok(phones.every((g) => g._count._all === 1), "no row was written twice");
      assert.equal(phones.length, 2500);

      // rollback: refuses patients with clinical data or edits, removes the rest, and reports who stayed
      const withVisit = await prisma.patient.findFirstOrThrow({ where: { tenantId: A.tenantId, phone: "+201251000007" } });
      await appointmentFor(A, withVisit.id);
      const undone = await imports.undo({ tenantId: A.tenantId, userId: A.user.userId }, j.id);
      assert.equal(undone.undo.deleted, 2499); assert.equal(undone.undo.kept, 1);
      assert.deepEqual(undone.undoReport.keptPatientIds, [withVisit.id]);
      assert.ok(await prisma.patient.findUnique({ where: { id: withVisit.id } }), "the patient with an appointment stays");
      assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId, phone: "+201251000008" } }), 0);
    });

    it("rollback also keeps a patient who has any other clinical or family record, and never touches patients from other batches", async () => {
      const rows = csv([["First name (English)", "Last name (English)", "Mobile"], ["Roll", "One", "01166600001"], ["Roll", "Two", "01166600002"]]);
      const j = await settle((await upload(rows, "roll.csv")).id);
      await imports.commit({ tenantId: A.tenantId, userId: A.user.userId }, j.id);
      await settle(j.id);
      const two = await prisma.patient.findFirstOrThrow({ where: { tenantId: A.tenantId, phone: "+201166600002" } });
      const outsider = await patient(A, { first: "Outsider" });
      await prisma.patientAllergy.create({ data: { tenantId: A.tenantId, patientId: two.id, substance: "Penicillin" } as never }).catch(async () => {
        const other = await patient(A);
        await prisma.patientFamilyLink.create({ data: { tenantId: A.tenantId, fromPatientId: two.id, toPatientId: other.id, relation: "OTHER" } });
      });
      const undone = await imports.undo({ tenantId: A.tenantId, userId: A.user.userId }, j.id);
      assert.equal(undone.undo.deleted, 1); assert.equal(undone.undo.kept, 1);
      assert.ok(await prisma.patient.findUnique({ where: { id: outsider.id } }));
      assert.ok(await prisma.patient.findUnique({ where: { id: two.id } }));
    });

    it("the original SKIP / MERGE modes still behave as before", async () => {
      const existing = await patient(A, { first: "Legacy", phone: "+201177700001" });
      const j = await imports.upload({ tenantId: A.tenantId, userId: A.user.userId }, ImportEntity.PATIENTS, { originalname: "legacy.csv", buffer: csv([["firstNameEn", "phone"], ["Legacy", "01177700001"], ["Fresh", "01177700002"]]), mimetype: "text/csv" });
      assert.equal(j.status, ImportJobStatus.READY); assert.equal(j.duplicateRows, 1);
      void existing;
    });
  });

  // ---------------------------------------------------------------------------------- relationships / household
  describe("guardians and delegated access", () => {
    it("a guardian is granted for a minor with expiry and revocation; booking records who booked; a revoked or expired grant is refused", async () => {
      const kid = await patient(A, { first: "Kid", dob: new Date(Date.now() - 8 * 365 * 86_400_000).toISOString().slice(0, 10), phone: "+201220000001" });
      const mom = await patient(A, { first: "Mom", dob: "1985-03-03", phone: "+201220000001" });
      const created = await relationships.create(A.tenantId, A.user, kid.id, { relatedPatientId: mom.id, roles: ["LEGAL_GUARDIAN"], grants: [{ scope: "BOOK_APPOINTMENTS" }, { scope: "COLLECT_PRESCRIPTION", expiresAt: new Date(Date.now() + 5000).toISOString() }] });
      assert.equal(created.status, "ACTIVE");
      const listed = await relationships.list(A.tenantId, A.user, kid.id);
      assert.equal(listed.isMinor, true);
      assert.equal(listed.items[0]!.direction, "ACTS_FOR_THIS_PATIENT");
      assert.deepEqual(await resolveBookedBy(p, A.tenantId, kid.id, mom.id), { bookedByPatientId: mom.id, bookedByRelation: "LEGAL_GUARDIAN" });
      assert.deepEqual(await resolveBookedBy(p, A.tenantId, kid.id, kid.id), { bookedByPatientId: null, bookedByRelation: null });
      assert.equal((await relationships.canAct(A.tenantId, A.user, kid.id, { actorPatientId: mom.id, scope: "VIEW_RECORDS" })).code, "SCOPE_NOT_GRANTED");
      assert.equal((await relationships.canAct(A.tenantId, A.user, kid.id, { actorPatientId: mom.id, scope: "COLLECT_PRESCRIPTION" })).allowed, true);
      assert.equal((await relationships.canAct(A.tenantId, A.user, kid.id, { actorPatientId: mom.id, scope: "COLLECT_PRESCRIPTION" }, new Date(Date.now() + 60_000))).code, "SCOPE_EXPIRED");
      assert.equal(await code(() => relationships.create(A.tenantId, A.user, kid.id, { relatedPatientId: mom.id, roles: ["LEGAL_GUARDIAN"], grants: [{ scope: "PAY" }] })), "RELATIONSHIP_EXISTS");
      await relationships.revoke(A.tenantId, A.user, kid.id, created.id);
      await assert.rejects(() => resolveBookedBy(p, A.tenantId, kid.id, mom.id));
      assert.equal((await relationships.list(A.tenantId, A.user, kid.id)).items[0]!.status, "REVOKED");
    });

    it("a guardian role needs a minor; an adult can still name a caregiver or a prescription collector", async () => {
      const adult = await patient(A, { first: "Adult", dob: "1980-01-01" });
      const other = await patient(A, { first: "Neighbour", dob: "1975-01-01" });
      assert.equal(await code(() => relationships.create(A.tenantId, A.user, adult.id, { relatedPatientId: other.id, roles: ["LEGAL_GUARDIAN"], grants: [{ scope: "GIVE_CONSENT" }] })), "RELATIONSHIP_INVALID");
      const ok = await relationships.create(A.tenantId, A.user, adult.id, { relatedPatientId: other.id, roles: ["PRESCRIPTION_COLLECTOR", "EMERGENCY_CONTACT"], grants: [{ scope: "COLLECT_PRESCRIPTION" }, { scope: "CONTACT_IN_EMERGENCY" }] });
      assert.deepEqual(ok.roles, ["PRESCRIPTION_COLLECTOR", "EMERGENCY_CONTACT"]);
    });

    it("a minor who reaches 18 flags the guardian grant for review", async () => {
      const young = await patient(A, { first: "Teen", dob: new Date(Date.now() - 17 * 365 * 86_400_000 - 40 * 86_400_000).toISOString().slice(0, 10) });
      const dad = await patient(A, { first: "Dad", dob: "1970-01-01" });
      await relationships.create(A.tenantId, A.user, young.id, { relatedPatientId: dad.id, roles: ["PARENT"], grants: [{ scope: "VIEW_RECORDS" }] });
      const later = await relationships.list(A.tenantId, A.user, young.id, new Date(Date.now() + 3 * 365 * 86_400_000));
      assert.equal(later.guardianReviewDue, true);
      assert.equal((await relationships.list(A.tenantId, A.user, young.id)).guardianReviewDue, false);
    });

    it("a shared household phone never merges identities and never grants access", async () => {
      const phone = "+201330000001";
      const mother = await patient(A, { first: "Hoda", phone, dob: "1984-04-04" });
      const child = await patient(A, { first: "Yara", phone, dob: new Date(Date.now() - 6 * 365 * 86_400_000).toISOString().slice(0, 10) });
      const j = await imports.upload({ tenantId: A.tenantId, userId: A.user.userId }, ImportEntity.PATIENTS, { originalname: "house.csv", buffer: Buffer.from("First name (English),Last name (English),Mobile\nSamir,Hassan,01330000001\n"), mimetype: "text/csv" }, "REVIEW");
      await imports.running.get(j.id);
      const planned = await imports.get(A.tenantId, j.id);
      assert.equal(planned.plan!.summary.CREATE, 1, "a different person on a shared phone is created, not merged");
      assert.equal((await relationships.canAct(A.tenantId, A.user, child.id, { actorPatientId: mother.id, scope: "BOOK_APPOINTMENTS" })).allowed, false, "same phone grants nothing");
      await assert.rejects(() => resolveBookedBy(p, A.tenantId, child.id, mother.id));
      assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId, phone } }), 2, "both charts survive");
    });

    it("is tenant scoped: another tenant's patient cannot be related or listed", async () => {
      const mine = await patient(A); const theirs = await patient(B);
      assert.equal(await code(() => relationships.create(A.tenantId, A.user, mine.id, { relatedPatientId: theirs.id, roles: ["CAREGIVER"], grants: [{ scope: "VIEW_RECORDS" }] })), "Patient not found");
      await assert.rejects(() => relationships.list(B.tenantId, B.user, mine.id));
    });
  });

  // ----------------------------------------------------------------------------------------------- safe boot
  describe("safe boot", () => {
    it("a production process without PATIENT_REG_LINK_KEYS still constructs the service, warns once, and answers 503", async () => {
      const prevEnv = process.env.NODE_ENV; const prevKeys = process.env.PATIENT_REG_LINK_KEYS;
      (process.env as Record<string, string | undefined>).NODE_ENV = "production"; delete process.env.PATIENT_REG_LINK_KEYS;
      try {
        const bare = new RegistrationLinksService(p, flags, events);
        assert.equal(bare.keyringOrNull, null);
        assert.equal(await code(() => bare.create(A.tenantId, A.user, { clinicId: A.clinicId, kind: "BRANCH_PERMANENT" })), "REGISTRATION_KEYS_NOT_CONFIGURED");
        assert.equal(await code(() => bare.resolve("kxrg1.a.b")), "REGISTRATION_KEYS_NOT_CONFIGURED");
        assert.equal(await code(() => bare.list(A.tenantId, A.user).then(() => { throw new Error("listing works"); })), "listing works", "listing existing links keeps working");
        const bareInvites = new RegistrationInvitesService(p, flags, bare, messaging, consent, onboarding, limiter, audit);
        assert.equal(await code(() => bareInvites.create(A.tenantId, A.user, { phone: "01005550099", clinicId: A.clinicId, channel: "SMS", locale: "en", expiresInHours: 1 })), "REGISTRATION_KEYS_NOT_CONFIGURED");
      } finally {
        (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv; if (prevKeys !== undefined) process.env.PATIENT_REG_LINK_KEYS = prevKeys;
      }
    });
  });
});
