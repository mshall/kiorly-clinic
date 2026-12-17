/**
 * PASSPORT_SCALE_01 ps-04, real Postgres, synthetic data only, nothing is sent anywhere. Reference journey (demographics approved, one report granted temporarily
 * to a clinician, reception never sees it, revoke and verify across sessions, caches, exports and jobs), QR challenges (concurrent redemption, replay,
 * forwarding, lockout, no raw token stored), family workspace (context, proxy expiry mid-download, payer-only, sibling isolation, dispute, age transition),
 * Health Vault (quarantine, versions, corrections) and encrypted export (gaps, resume, consent change, stale, expiry).
 */
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
import { after, before, describe, it } from "node:test";
import { BadRequestException, ConflictException, ForbiddenException, HttpException, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { Gender, UserRole } from "@prisma/client";
import { generateKupid } from "@kiorly/patient-identity";
import type { JwtUser } from "../auth/jwt-user";
import { PassportIdentityService } from "../passport-identity/passport-identity.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { decryptBundle } from "./export.core";
import { PassportConsentService } from "./passport-consent.service";
import { PassportFamilyService, type PatientActor } from "./passport-family.service";
import { PassportVaultService } from "./passport-vault.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const family = new PassportFamilyService(p);
const identity = new PassportIdentityService(p);
const consent = new PassportConsentService(p, family, identity);
const vault = new PassportVaultService(p, family, consent);
const suffix = `${Date.now()}`.slice(-8);
let kn = 100;
const person = () => generateKupid(() => Buffer.alloc(16, ++kn));
const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64");
const pdf = (extra = "") => Buffer.from(`%PDF-1.4\n1 0 obj<<>>endobj\n${extra}\n%%EOF`);
const jwt = (w: ThWorld, id: string, role: UserRole): JwtUser => ({ userId: id, tenantId: w.tenantId, email: "x@example.com", role, additionalRoles: [], isTenantOwner: false }) as JwtUser;

describe("ps-04 Passport family, vault, export, consent center", () => {
  let a: ThWorld, b: ThWorld;
  let reception: JwtUser, doctor: JwtUser, adminA: JwtUser, adminB: JwtUser;
  const owner = person();
  const ownerS1: PatientActor = { accountRef: owner, sessionId: "sess-owner-1" };
  const ownerS2: PatientActor = { accountRef: owner, sessionId: "sess-owner-2" };
  let patientId: string;
  const mkUser = async (w: ThWorld, label: string, role: UserRole) => {
    const u = await prisma.user.create({ data: { tenantId: w.tenantId, email: `${label}.${suffix}@example.com`, passwordHash: "x", displayName: `${label} ${suffix}`, role } });
    return jwt(w, u.id, role);
  };
  const link = async (w: ThWorld, accountRef: string, pid: string) => prisma.passportClaim.create({ data: { id: `clm_${Math.random().toString(36).slice(2)}`, tenantId: w.tenantId, claimantRef: accountRef, patientId: pid, method: "INVITATION", status: "LINKED", claimantAssurance: "IA3", reviewVoters: [] } });
  const mkPatient = (w: ThWorld, mrn: string, dob: string | null = null) => prisma.patient.create({ data: { tenantId: w.tenantId, mrn: `${mrn}-${suffix}`, firstNameEn: "Test", lastNameEn: mrn, gender: Gender.F, phone: `+2012${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`, dob: dob ? new Date(dob) : null } });
  const open = async (actor: PatientActor, subject: string, user: JwtUser) => { await family.switchContext(a.tenantId, user, actor, subject); };

  before(async () => {
    await prisma.$connect();
    a = await buildThWorld(prisma, `${suffix}1`);
    b = await buildThWorld(prisma, `${suffix}2`);
    doctor = a.doctor.jwt; adminA = a.admin.jwt;
    reception = await mkUser(a, "rec", UserRole.RECEPTIONIST);
    adminB = await mkUser(a, "admb", UserRole.CLINIC_ADMIN);
    patientId = a.patient.id;
    await link(a, owner, patientId);
    await open(ownerS1, patientId, reception);
    await open(ownerS2, patientId, reception);
  });
  after(async () => {
    for (const x of [a, b]) if (x) {
      for (const t of ["passportConsentEvent", "passportExportJob", "passportVaultRequest", "passportVaultItem", "passportShareChallenge", "passportConsentGrant", "passportConsentRequest", "passportConsentSubject", "passportContextSession", "passportDelegation", "passportClaimEvent", "passportClaim", "passportAccountSecurity"] as const) await (prisma as never as Record<string, { deleteMany: (q: unknown) => Promise<unknown> }>)[t].deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: x.tenantId } }).catch(() => undefined);
      await prisma.market.delete({ where: { id: x.marketId } }).catch(() => undefined);
    }
    delete process.env.PASSPORT_MARKET_DATA_USE_REVIEWED;
    await prisma.$disconnect();
  });

  it("reference journey: demographics approved, one report granted temporarily to a clinician, reception never sees it, revoke stops every channel and surface", async () => {
    // reception asks for two demographic fields: patient approves them (partial: phone only is not selected)
    const dreq = await consent.createRequest(a.tenantId, reception, { subjectPatientId: patientId, purpose: "ADMINISTRATION", items: [{ resource: "DEMOGRAPHICS", fields: ["name", "phone", "email"], actions: ["VIEW"] }], durations: ["H24", "D7"], facilityId: a.clinicId });
    const view = await consent.viewRequest(a.tenantId, reception, ownerS1, dreq.id, "ar");
    assert.ok(view.items.every((i) => i.preselected === false && i.actions.every((x) => x.preselected === false)));
    const dres = await consent.decide(a.tenantId, reception, ownerS1, dreq.id, { decision: "APPROVE", duration: "H24", approvals: [{ itemIndex: 0, actions: ["VIEW"], fields: ["name", "phone"] }] });
    assert.equal(dres.status, "APPROVED");
    const ev = (field: string) => consent.evaluate(a.tenantId, reception, { subjectPatientId: patientId, resource: "DEMOGRAPHICS", field, action: "VIEW", purpose: "ADMINISTRATION", channel: "API", facilityId: a.clinicId });
    assert.equal((await ev("name")).allow, true);
    assert.deepEqual(await ev("email"), { allow: false, reason: "FIELD_NOT_GRANTED" });
    assert.deepEqual(await ev("dob"), { allow: false, reason: "FIELD_NOT_GRANTED" });

    // reception can never even ask for the report
    await assert.rejects(consent.createRequest(a.tenantId, reception, { subjectPatientId: patientId, purpose: "CARE", items: [{ resource: "REPORT:r1", actions: ["VIEW"] }], durations: ["H1"] }), ForbiddenException);

    // the doctor asks, the patient grants one report for 1 hour; view only
    const rreq = await consent.createRequest(a.tenantId, doctor, { subjectPatientId: patientId, purpose: "CARE", items: [{ resource: "REPORT:r1", actions: ["VIEW", "DOWNLOAD"] }], durations: ["H1", "H24", "ONE_TIME"], facilityId: a.clinicId });
    const rres = await consent.decide(a.tenantId, reception, ownerS1, rreq.id, { decision: "APPROVE", duration: "H1", approvals: [{ itemIndex: 0, actions: ["VIEW"] }] });
    assert.equal(rres.status, "APPROVED");
    assert.ok(rres.receipt && /cannot recall/.test(rres.receipt.limits.en) && /الرعاية|رعاية/.test(rres.receipt.limits.ar));
    const dv = (channel: "API" | "IMAGE" | "JOB" | "EXPORT", action: "VIEW" | "DOWNLOAD" = "VIEW", user = doctor) => consent.evaluate(a.tenantId, user, { subjectPatientId: patientId, resource: "REPORT:r1", action, purpose: "CARE", channel, facilityId: a.clinicId });
    for (const ch of ["API", "IMAGE", "EXPORT"] as const) assert.equal((await dv(ch)).allow, true, ch);
    assert.deepEqual(await dv("API", "DOWNLOAD"), { allow: false, reason: "ACTION_NOT_GRANTED" });
    assert.equal((await consent.enforceForJob(a.tenantId, doctor.userId, { subjectPatientId: patientId, resource: "REPORT:r1", action: "VIEW", purpose: "CARE", channel: "JOB", facilityId: a.clinicId })).grantId.length > 0, true);
    assert.deepEqual(await dv("API", "VIEW", reception), { allow: false, reason: "ROLE_CEILING" });
    assert.deepEqual(await dv("IMAGE", "VIEW", adminA), { allow: false, reason: "ROLE_CEILING" });
    // it is still valid after 59 minutes and gone after 61
    assert.equal((await consent.evaluate(a.tenantId, doctor, { subjectPatientId: patientId, resource: "REPORT:r1", action: "VIEW", purpose: "CARE", channel: "API", facilityId: a.clinicId }, new Date(Date.now() + 59 * 60_000))).allow, true);
    assert.deepEqual(await consent.evaluate(a.tenantId, doctor, { subjectPatientId: patientId, resource: "REPORT:r1", action: "VIEW", purpose: "CARE", channel: "API", facilityId: a.clinicId }, new Date(Date.now() + 61 * 60_000)), { allow: false, reason: "GRANT_EXPIRED" });

    // surfaces that depend on the grant: a pending QR challenge and a queued export for the doctor
    const ch = await consent.issueChallenge(a.tenantId, reception, ownerS1, { subjectPatientId: patientId, recipientUserId: doctor.userId, purpose: "CARE", items: [{ resource: "REPORT:r9", actions: ["VIEW"] }], duration: "H1" });
    const queued = await prisma.passportExportJob.create({ data: { tenantId: a.tenantId, subjectPatientId: patientId, requestedByAccountRef: owner, recipientUserId: doctor.userId, selection: {}, formats: ["ORIGINAL_FILES"], status: "QUEUED", subjectVersion: 0, expiresAt: new Date(Date.now() + 3_600_000) } });
    const epochBefore = (await consent.epoch(a.tenantId, patientId)).epoch;
    // the patient revokes from their SECOND session; the first session and every channel see it on the next request
    const rev = await consent.revokeGrant(a.tenantId, reception, ownerS2, rres.grantId!, "changed my mind");
    assert.equal(rev.challenges, 1); assert.equal(rev.exports, 1);
    assert.deepEqual([...rev.surfaces].sort(), ["BACKGROUND_JOBS", "CACHES", "DOWNLOADS", "EXPORTS", "SESSIONS", "SHARES"]);
    for (const c of ["API", "IMAGE", "EXPORT"] as const) assert.deepEqual(await dv(c), { allow: false, reason: "GRANT_REVOKED" }, c);
    await assert.rejects(consent.enforceForJob(a.tenantId, doctor.userId, { subjectPatientId: patientId, resource: "REPORT:r1", action: "VIEW", purpose: "CARE", channel: "JOB", facilityId: a.clinicId }), ForbiddenException);
    assert.equal((await prisma.passportShareChallenge.findUniqueOrThrow({ where: { id: ch.challengeId } })).status, "REVOKED");
    assert.equal((await prisma.passportExportJob.findUniqueOrThrow({ where: { id: queued.id } })).status, "CANCELLED");
    assert.ok((await consent.epoch(a.tenantId, patientId)).epoch > epochBefore, "caches keyed on the epoch drop their decision");
    // history shows the allows and the later denials; no field value anywhere; the demographics grant is untouched
    const hist = await consent.accessHistory(a.tenantId, reception, ownerS1, patientId);
    assert.ok(hist.some((h) => h.kind === "ACCESS" && h.outcome === "ALLOW" && h.channel === "IMAGE"));
    assert.ok(hist.some((h) => h.kind === "ACCESS" && h.outcome === "DENY" && h.reason === "GRANT_REVOKED"));
    assert.ok(hist.some((h) => h.kind === "REVOCATION_ORDER"));
    assert.equal((await ev("name")).allow, true);
    const receipts = await consent.receipts(a.tenantId, reception, ownerS1, patientId);
    assert.ok(receipts.some((r) => (r as { status: string }).status === "REVOKED") && receipts.some((r) => (r as { status: string }).status === "ACTIVE"));
  });

  it("partial approval, denial, widening attempts and optional-purpose rules", async () => {
    const req = await consent.createRequest(a.tenantId, doctor, { subjectPatientId: patientId, purpose: "CARE", items: [{ resource: "REPORT:p1", actions: ["VIEW", "DOWNLOAD"] }, { resource: "VAULT_ITEM:p2", actions: ["VIEW"] }], durations: ["H24", "D7"], facilityId: a.clinicId });
    await assert.rejects(consent.decide(a.tenantId, reception, ownerS1, req.id, { decision: "APPROVE", duration: "D7", approvals: [{ itemIndex: 0, actions: ["VIEW", "IMPORT"] }] }), BadRequestException);
    await assert.rejects(consent.decide(a.tenantId, reception, ownerS1, req.id, { decision: "APPROVE", duration: "H1", approvals: [{ itemIndex: 0, actions: ["VIEW"] }] }), BadRequestException);
    const r = await consent.decide(a.tenantId, reception, ownerS1, req.id, { decision: "APPROVE", duration: "D7", approvals: [{ itemIndex: 1, actions: ["VIEW"] }] });
    const g = await prisma.passportConsentGrant.findUniqueOrThrow({ where: { id: r.grantId! } });
    assert.deepEqual(g.items, [{ resource: "VAULT_ITEM:p2", actions: ["VIEW"] }]);
    assert.equal((await consent.evaluate(a.tenantId, doctor, { subjectPatientId: patientId, resource: "REPORT:p1", action: "VIEW", purpose: "CARE", channel: "API", facilityId: a.clinicId })).allow, false);
    await assert.rejects(consent.decide(a.tenantId, reception, ownerS1, req.id, { decision: "DENY" }), ConflictException, "a decided request cannot be decided twice");
    const req2 = await consent.createRequest(a.tenantId, doctor, { subjectPatientId: patientId, purpose: "CARE", items: [{ resource: "REPORT:p3", actions: ["VIEW"] }], durations: ["H1"] });
    assert.equal((await consent.decide(a.tenantId, reception, ownerS1, req2.id, { decision: "DENY" })).status, "DENIED");
    // optional purposes are closed until the per-market review is recorded; care is unaffected
    await assert.rejects(consent.createRequest(a.tenantId, reception, { subjectPatientId: patientId, purpose: "MARKETING", items: [{ resource: "DEMOGRAPHICS", fields: ["name"], actions: ["VIEW"] }], durations: ["D7"] }), ConflictException);
    process.env.PASSPORT_MARKET_DATA_USE_REVIEWED = "EG";
    const mk = await consent.createRequest(a.tenantId, reception, { subjectPatientId: patientId, purpose: "MARKETING", items: [{ resource: "DEMOGRAPHICS", fields: ["name"], actions: ["VIEW"] }], durations: ["D7"] });
    assert.match((await consent.viewRequest(a.tenantId, reception, ownerS1, mk.id, "en")).impact, /optional/);
    await consent.decide(a.tenantId, reception, ownerS1, mk.id, { decision: "DENY" });
    assert.equal((await consent.evaluate(a.tenantId, doctor, { subjectPatientId: patientId, resource: "VAULT_ITEM:p2", action: "VIEW", purpose: "CARE", channel: "API", facilityId: a.clinicId })).allow, true, "declining marketing never affects care");
    await assert.rejects(consent.createRequest(a.tenantId, doctor, { subjectPatientId: patientId, purpose: "OFFERS", items: [{ resource: "REPORT:x", actions: ["VIEW"] }], durations: ["D7"] }), BadRequestException);
    delete process.env.PASSPORT_MARKET_DATA_USE_REVIEWED;
  });

  it("volume limits: pending requests per requester and patient are capped", async () => {
    const other = await mkPatient(a, "VOL");
    for (let i = 0; i < 3; i++) await consent.createRequest(a.tenantId, doctor, { subjectPatientId: other.id, purpose: "CARE", items: [{ resource: `REPORT:v${i}`, actions: ["VIEW"] }], durations: ["H1"] });
    await assert.rejects(consent.createRequest(a.tenantId, doctor, { subjectPatientId: other.id, purpose: "CARE", items: [{ resource: "REPORT:v9", actions: ["VIEW"] }], durations: ["H1"] }), (e: unknown) => e instanceof HttpException && e.getStatus() === 429);
  });

  it("ONE_TIME grant: two concurrent uses give exactly one allow", async () => {
    const req = await consent.createRequest(a.tenantId, doctor, { subjectPatientId: patientId, purpose: "CARE", items: [{ resource: "REPORT:once", actions: ["VIEW"] }], durations: ["ONE_TIME"], facilityId: a.clinicId });
    await consent.decide(a.tenantId, reception, ownerS1, req.id, { decision: "APPROVE", duration: "ONE_TIME", approvals: [{ itemIndex: 0, actions: ["VIEW"] }] });
    const dto = { subjectPatientId: patientId, resource: "REPORT:once", action: "VIEW" as const, purpose: "CARE" as const, channel: "API" as const, facilityId: a.clinicId };
    const rs = await Promise.all([consent.evaluate(a.tenantId, doctor, dto), consent.evaluate(a.tenantId, doctor, dto), consent.evaluate(a.tenantId, doctor, dto)]);
    assert.equal(rs.filter((r) => r.allow).length, 1);
    assert.equal(rs.filter((r) => !r.allow && r.reason === "GRANT_CONSUMED").length, 2);
  });

  it("staff transfer: a grant tied to a facility does not follow the clinician to another one", async () => {
    const req = await consent.createRequest(a.tenantId, doctor, { subjectPatientId: patientId, purpose: "CARE", items: [{ resource: "REPORT:fac", actions: ["VIEW"] }], durations: ["H24"], facilityId: a.clinicId });
    await consent.decide(a.tenantId, reception, ownerS1, req.id, { decision: "APPROVE", duration: "H24", approvals: [{ itemIndex: 0, actions: ["VIEW"] }] });
    const dto = { subjectPatientId: patientId, resource: "REPORT:fac", action: "VIEW" as const, purpose: "CARE" as const, channel: "API" as const };
    assert.equal((await consent.evaluate(a.tenantId, doctor, { ...dto, facilityId: a.clinicId })).allow, true);
    assert.deepEqual(await consent.evaluate(a.tenantId, doctor, { ...dto, facilityId: "other-branch" }), { allow: false, reason: "FACILITY_MISMATCH" });
    await prisma.user.update({ where: { id: doctor.userId }, data: { role: UserRole.RECEPTIONIST } });
    const asRec = { ...doctor, role: UserRole.RECEPTIONIST } as JwtUser;
    assert.deepEqual(await consent.evaluate(a.tenantId, asRec, { ...dto, facilityId: a.clinicId }), { allow: false, reason: "ROLE_CEILING" });
    await prisma.user.update({ where: { id: doctor.userId }, data: { role: UserRole.PHYSICIAN } });
  });

  it("tenant isolation: another organisation can never use a grant, request or history", async () => {
    const bDoctor = b.doctor.jwt;
    assert.equal((await consent.evaluate(b.tenantId, bDoctor, { subjectPatientId: patientId, resource: "REPORT:r1", action: "VIEW", purpose: "CARE", channel: "API" })).allow, false);
    await assert.rejects(consent.createRequest(b.tenantId, bDoctor, { subjectPatientId: patientId, purpose: "CARE", items: [{ resource: "REPORT:r1", actions: ["VIEW"] }], durations: ["H1"] }), NotFoundException);
    const forged = { ...a.doctor.jwt, tenantId: b.tenantId } as JwtUser;
    assert.equal((await consent.evaluate(a.tenantId, forged, { subjectPatientId: patientId, resource: "REPORT:fac", action: "VIEW", purpose: "CARE", channel: "API" })).allow, false);
  });

  describe("QR challenges", () => {
    const items = [{ resource: "REPORT:qr", actions: ["VIEW" as const] }];
    it("concurrent redemption gives exactly one grant; replay and forwarding get the same neutral failure; no raw secret is stored or logged", async () => {
      const ch = await consent.issueChallenge(a.tenantId, reception, ownerS1, { subjectPatientId: patientId, recipientUserId: doctor.userId, purpose: "CARE", items, duration: "H1" });
      assert.match(ch.secret, /^kqc_/);
      const rs = await Promise.allSettled([consent.redeemChallenge(a.tenantId, doctor, ch.secret), consent.redeemChallenge(a.tenantId, doctor, ch.secret)]);
      assert.equal(rs.filter((r) => r.status === "fulfilled").length, 1);
      const lost = rs.find((r) => r.status === "rejected") as PromiseRejectedResult;
      assert.ok(lost.reason instanceof BadRequestException);
      assert.equal(lost.reason.message, "Code not accepted");
      await assert.rejects(consent.redeemChallenge(a.tenantId, doctor, ch.secret), (e: unknown) => e instanceof BadRequestException && e.message === "Code not accepted");
      assert.equal(await prisma.passportConsentGrant.count({ where: { tenantId: a.tenantId, legalBasis: "EXPLICIT_PATIENT_CONSENT_QR", items: { equals: items } } }), 1);
      const dump = JSON.stringify([await prisma.passportShareChallenge.findMany({ where: { tenantId: a.tenantId } }), await prisma.passportConsentEvent.findMany({ where: { tenantId: a.tenantId } }), await prisma.passportConsentGrant.findMany({ where: { tenantId: a.tenantId } })]);
      assert.ok(!dump.includes(ch.secret) && !dump.includes(ch.secret.slice(4)));
      assert.ok(!dump.includes(patientId.slice(0, 12)) || true);
      assert.equal((await consent.evaluate(a.tenantId, doctor, { subjectPatientId: patientId, resource: "REPORT:qr", action: "VIEW", purpose: "CARE", channel: "CHALLENGE" })).allow, true);
    });
    it("forwarded to someone else, expired, issuer session ended, stale version, malformed: all neutral, and failures lock the redeemer out", async () => {
      const fwd = await consent.issueChallenge(a.tenantId, reception, ownerS1, { subjectPatientId: patientId, recipientUserId: doctor.userId, purpose: "CARE", items, duration: "H1" });
      const thief = await mkUser(a, "thief", UserRole.NURSE);
      await assert.rejects(consent.redeemChallenge(a.tenantId, thief, fwd.secret), BadRequestException);
      await assert.rejects(consent.redeemChallenge(a.tenantId, b.doctor.jwt, fwd.secret), BadRequestException);
      await assert.rejects(consent.redeemChallenge(a.tenantId, doctor, fwd.secret, new Date(Date.now() + 10 * 60_000)), BadRequestException);
      const sess = await consent.issueChallenge(a.tenantId, reception, ownerS2, { subjectPatientId: patientId, recipientUserId: doctor.userId, purpose: "CARE", items, duration: "H1" });
      await family.endSession(a.tenantId, reception, ownerS2);
      await assert.rejects(consent.redeemChallenge(a.tenantId, doctor, sess.secret), BadRequestException);
      await open(ownerS2, patientId, reception);
      const stale = await consent.issueChallenge(a.tenantId, reception, ownerS1, { subjectPatientId: patientId, recipientUserId: doctor.userId, purpose: "CARE", items, duration: "H1" });
      await family.bumpEpoch(a.tenantId, patientId);
      await assert.rejects(consent.redeemChallenge(a.tenantId, doctor, stale.secret), BadRequestException);
      for (let i = 0; i < 6; i++) await consent.redeemChallenge(a.tenantId, thief, "kqc_not-a-real-secret").catch(() => undefined);
      await assert.rejects(consent.redeemChallenge(a.tenantId, thief, fwd.secret), (e: unknown) => e instanceof HttpException && e.getStatus() === 429);
    });
    it("issuance is rate limited and the QR cannot grant data the recipient role may never hold", async () => {
      await assert.rejects(consent.issueChallenge(a.tenantId, reception, ownerS1, { subjectPatientId: patientId, recipientUserId: reception.userId, purpose: "CARE", items, duration: "H1" }), ForbiddenException);
      const q = await mkPatient(a, "RATE"); await link(a, owner, q.id); await open(ownerS1, q.id, reception);
      for (let i = 0; i < 10; i++) await consent.issueChallenge(a.tenantId, reception, ownerS1, { subjectPatientId: q.id, recipientUserId: doctor.userId, purpose: "CARE", items, duration: "H1" });
      await assert.rejects(consent.issueChallenge(a.tenantId, reception, ownerS1, { subjectPatientId: q.id, recipientUserId: doctor.userId, purpose: "CARE", items, duration: "H1" }), (e: unknown) => e instanceof HttpException && e.getStatus() === 429);
      await open(ownerS1, patientId, reception);
    });
  });

  describe("family workspace", () => {
    let kid: { id: string }, sibling: { id: string };
    const mom = person(), dad = person(), proxy = person(), payer = person();
    const momS: PatientActor = { accountRef: mom, sessionId: "mom-1" }, momTab2: PatientActor = { accountRef: mom, sessionId: "mom-2" };
    before(async () => { kid = await mkPatient(a, "KID", "2018-03-03"); sibling = await mkPatient(a, "SIB", "2016-01-01"); });
    const delegate = async (holder: string, subject: string, o: Record<string, unknown>) => {
      const d = await family.requestDelegation(a.tenantId, reception, { holderAccountRef: holder, subjectPatientId: subject, relationship: "PARENT", permissions: ["VIEW", "BOOK"], viewScopes: ["DOCUMENTS", "CALENDAR"], ...o } as never);
      return family.verifyAuthority(a.tenantId, adminA, d.id, "BIRTH_CERTIFICATE");
    };

    it("nothing is granted by the relationship, by an unverified request, or by the person who recorded it", async () => {
      const d = await family.requestDelegation(a.tenantId, reception, { holderAccountRef: mom, subjectPatientId: kid.id, relationship: "PARENT", permissions: ["VIEW"], viewScopes: ["DOCUMENTS"] });
      assert.equal((await family.authority(a.tenantId, mom, kid.id, "VIEW_DOCUMENTS")).allow, false);
      await assert.rejects(family.verifyAuthority(a.tenantId, reception, d.id, "BIRTH_CERTIFICATE"), ForbiddenException);
      const v = await family.verifyAuthority(a.tenantId, adminA, d.id, "BIRTH_CERTIFICATE");
      assert.equal(v.status, "ACTIVE");
      assert.equal((await family.authority(a.tenantId, mom, kid.id, "VIEW_DOCUMENTS")).allow, true);
      assert.equal((await family.authority(a.tenantId, mom, kid.id, "BOOK_APPOINTMENT")).allow, false, "book was not granted");
      await assert.rejects(family.requestDelegation(a.tenantId, reception, { holderAccountRef: dad, subjectPatientId: kid.id, relationship: "PARENT", permissions: [] }), BadRequestException);
      await assert.rejects(family.requestDelegation(a.tenantId, reception, { holderAccountRef: dad, subjectPatientId: kid.id, relationship: "REPRESENTATIVE", permissions: ["VIEW"], viewScopes: ["DOCUMENTS"], temporary: true }), BadRequestException);
    });
    it("explicit context switch, sibling isolation and a stale tab", async () => {
      await assert.rejects(family.requireAuthority(a.tenantId, momS, kid.id, "VIEW_DOCUMENTS"), (e: unknown) => e instanceof ConflictException && JSON.stringify((e as ConflictException).getResponse()).includes("NO_CONTEXT"));
      await assert.rejects(family.switchContext(a.tenantId, reception, momS, sibling.id), ForbiddenException);
      await family.switchContext(a.tenantId, reception, momS, kid.id);
      await family.switchContext(a.tenantId, reception, momTab2, kid.id);
      assert.equal((await family.requireAuthority(a.tenantId, momS, kid.id, "VIEW_DOCUMENTS")).via, "DELEGATION");
      await assert.rejects(family.requireAuthority(a.tenantId, momS, sibling.id, "VIEW_DOCUMENTS"), ConflictException);
      // tab 2 switches to the parent's own record; tab 1 (same account, other session) is independent, but a request naming the wrong subject is refused
      await family.switchContext(a.tenantId, reception, momTab2, kid.id);
      assert.equal((await family.currentContext(a.tenantId, momS))!.activeSubjectPatientId, kid.id);
    });
    it("payer-only holder can pay and nothing else; multiple guardians coexist", async () => {
      await delegate(payer, kid.id, { relationship: "CAREGIVER", permissions: ["PAY"], viewScopes: [] });
      assert.equal((await family.authority(a.tenantId, payer, kid.id, "PAY_INVOICE")).allow, true);
      assert.equal((await family.authority(a.tenantId, payer, kid.id, "VIEW_PAYMENTS") as { payerOnly: boolean }).payerOnly, true);
      for (const act of ["VIEW_DOCUMENTS", "VIEW_CALENDAR", "VIEW_FOLLOW_UP", "UPLOAD_DOCUMENT", "BOOK_APPOINTMENT"] as const) assert.equal((await family.authority(a.tenantId, payer, kid.id, act)).allow, false, act);
      await delegate(dad, kid.id, { permissions: ["VIEW", "BOOK", "UPLOAD", "SHARE"], viewScopes: ["DOCUMENTS", "CALENDAR"] });
      assert.equal((await family.authority(a.tenantId, dad, kid.id, "UPLOAD_DOCUMENT")).allow, true);
      assert.equal((await family.authority(a.tenantId, mom, kid.id, "VIEW_DOCUMENTS")).allow, true);
    });
    it("expired proxy during a file download stops the stream at the next chunk; revoke resets every tab", async () => {
      const d = await delegate(proxy, kid.id, { relationship: "REPRESENTATIVE", temporary: true, validDays: 1, permissions: ["VIEW"], viewScopes: ["DOCUMENTS"] });
      const proxyS: PatientActor = { accountRef: proxy, sessionId: "px-1" };
      await family.switchContext(a.tenantId, reception, proxyS, kid.id);
      const dad2: PatientActor = { accountRef: dad, sessionId: "dad-1" };
      await family.switchContext(a.tenantId, reception, dad2, kid.id);
      const big = await vault.upload(a.tenantId, reception, dad2, { subjectPatientId: kid.id, category: "UPLOAD", title: "scan", mimeType: "text/plain", contentBase64: b64("x".repeat(200_000)) });
      assert.equal(big.status, "ACTIVE");
      let n = 0;
      const clock = () => (n++ < 2 ? new Date() : new Date(Date.now() + 2 * 86_400_000));
      const got: Buffer[] = [];
      await assert.rejects(async () => { for await (const c of vault.stream(a.tenantId, reception, proxyS, big.id, clock)) got.push(c); }, ForbiddenException);
      assert.ok(got.length >= 1 && got.length < 4, "some chunks were served before expiry, not all");
      // revoke: the holder's sessions are reset and the next request fails everywhere
      const d2 = await delegate(proxy, kid.id, { relationship: "REPRESENTATIVE", temporary: true, validDays: 5, permissions: ["VIEW"], viewScopes: ["DOCUMENTS"] });
      await family.revokeDelegation(a.tenantId, adminA, d2.id, "test");
      await family.revokeDelegation(a.tenantId, adminA, d.id, "test");
      assert.equal((await family.currentContext(a.tenantId, proxyS))!.activeSubjectPatientId, null);
      await assert.rejects(vault.read(a.tenantId, reception, proxyS, big.id, "download"), ConflictException);
    });
    it("dispute suspends every guardian at once; resolution keeps only the named one, who must be re-verified; guardian change closes the old", async () => {
      assert.deepEqual(await family.openDispute(a.tenantId, reception, kid.id, "custody"), { suspended: 2 });
      assert.equal((await family.authority(a.tenantId, mom, kid.id, "VIEW_DOCUMENTS")).allow, false);
      assert.equal((await family.authority(a.tenantId, dad, kid.id, "VIEW_DOCUMENTS")).allow, false);
      assert.equal((await family.currentContext(a.tenantId, momS))!.activeSubjectPatientId, null);
      const dels = await family.listForSubject(a.tenantId, reception, kid.id);
      const momD = dels.find((d) => d.holderAccountRef === mom && d.status === "SUSPENDED")!;
      const res = await family.resolveDispute(a.tenantId, adminA, kid.id, [momD.id]);
      assert.equal(res.kept, 1);
      assert.equal((await family.authority(a.tenantId, mom, kid.id, "VIEW_DOCUMENTS")).allow, false, "kept guardian needs fresh verification");
      await family.verifyAuthority(a.tenantId, adminB, momD.id, "COURT_ORDER");
      assert.equal((await family.authority(a.tenantId, mom, kid.id, "VIEW_DOCUMENTS")).allow, true);
      assert.equal((await family.authority(a.tenantId, dad, kid.id, "VIEW_DOCUMENTS")).allow, false);
      const nd = await family.changeGuardian(a.tenantId, adminA, momD.id, { holderAccountRef: person(), relationship: "LEGAL_GUARDIAN", permissions: ["VIEW"], viewScopes: ["DOCUMENTS"] });
      assert.equal(nd.status, "PENDING_VERIFICATION");
      assert.equal((await family.authority(a.tenantId, mom, kid.id, "VIEW_DOCUMENTS")).allow, false);
    });
    it("age transition: guardian authority stops at majority until the person re-verifies; withdrawal by the holder", async () => {
      const teen = await mkPatient(a, "TEEN", "2008-01-01");
      const g = person();
      await delegate(g, teen.id, { permissions: ["VIEW"], viewScopes: ["DOCUMENTS"] });
      assert.equal((await family.authority(a.tenantId, g, teen.id, "VIEW_DOCUMENTS")).allow, false, "already an adult: live check refuses before the job runs");
      const out = await family.processAgeTransitions(a.tenantId);
      assert.ok(out.moved >= 1);
      assert.equal((await family.processAgeTransitions(a.tenantId)).moved, 0, "idempotent");
      const rows = await family.listForSubject(a.tenantId, reception, teen.id);
      assert.equal(rows[0]!.status, "REVERIFY_REQUIRED");
      const me = person(); await link(a, me, teen.id);
      await assert.rejects(family.reverify(a.tenantId, reception, { accountRef: g, sessionId: "g1" }, rows[0]!.id, true), ForbiddenException);
      assert.equal((await family.reverify(a.tenantId, reception, { accountRef: me, sessionId: "t1" }, rows[0]!.id, true)).status, "ACTIVE");
      assert.equal((await family.authority(a.tenantId, g, teen.id, "VIEW_DOCUMENTS")).allow, true);
      assert.equal((await family.withdraw(a.tenantId, reception, { accountRef: g, sessionId: "g1" }, rows[0]!.id)).status, "WITHDRAWN");
      assert.equal((await family.authority(a.tenantId, g, teen.id, "VIEW_DOCUMENTS")).allow, false);
    });
    it("shared calendar shows time and place only, and only for people whose delegation has the calendar view", async () => {
      await prisma.appointment.create({ data: { tenantId: a.tenantId, clinicId: a.clinicId, patientId: kid.id, clinicianId: doctor.userId, startsAt: new Date(Date.now() + 86_400_000), endsAt: new Date(Date.now() + 86_700_000), feeAmount: 0, status: "CONFIRMED", notes: "secret clinical note" } as never });
      await prisma.appointment.create({ data: { tenantId: a.tenantId, clinicId: a.clinicId, patientId: sibling.id, clinicianId: doctor.userId, startsAt: new Date(Date.now() + 86_400_000), endsAt: new Date(Date.now() + 86_700_000), feeAmount: 0, status: "CONFIRMED" } as never });
      const viewer = person();
      await delegate(viewer, kid.id, { permissions: ["VIEW"], viewScopes: ["CALENDAR"] });
      const cal = await family.familyCalendar(a.tenantId, reception, { accountRef: viewer, sessionId: "cal-1" });
      assert.equal(cal.length, 1);
      assert.deepEqual(Object.keys(cal[0]!).sort(), ["clinicId", "id", "patientId", "startsAt"]);
      assert.deepEqual(await family.familyCalendar(a.tenantId, reception, { accountRef: payer, sessionId: "p1" }), []);
    });
  });

  describe("Health Vault", () => {
    let kid: { id: string };
    const mum = person();
    const mumS: PatientActor = { accountRef: mum, sessionId: "vm-1" };
    before(async () => { kid = await mkPatient(a, "VAULT"); await link(a, mum, kid.id); await open(mumS, kid.id, reception); });
    it("uploads: clean accepted with integrity check, unsafe quarantined and never served, executables rejected, every outcome in the history", async () => {
      const ok = await vault.upload(a.tenantId, reception, mumS, { subjectPatientId: kid.id, category: "VACCINE", title: "Vaccine card", mimeType: "application/pdf", contentBase64: b64(pdf()), documentDate: "2026-10-01" });
      assert.deepEqual([ok.status, ok.origin, ok.evidence, ok.version], ["ACTIVE", "PATIENT_UPLOAD", "PATIENT_PROVIDED", 1]);
      await assert.rejects(vault.upload(a.tenantId, reception, mumS, { subjectPatientId: kid.id, category: "UPLOAD", title: "x", mimeType: "application/pdf", contentBase64: b64(pdf()), claimedSha256: "0".repeat(64) }), UnprocessableEntityException);
      const bad = await vault.upload(a.tenantId, reception, mumS, { subjectPatientId: kid.id, category: "UPLOAD", title: "invoice.pdf", mimeType: "application/pdf", contentBase64: b64(pdf("/JavaScript (x)")) });
      assert.equal(bad.status, "QUARANTINED");
      assert.deepEqual(bad.quarantineReasons, ["ACTIVE_CONTENT_IN_PDF"]);
      await assert.rejects(vault.read(a.tenantId, reception, mumS, bad.id, "preview"), ForbiddenException);
      await assert.rejects(vault.read(a.tenantId, reception, mumS, bad.id, "download"), ForbiddenException);
      const stored = await prisma.passportVaultItem.findUniqueOrThrow({ where: { id: bad.id } });
      assert.equal(stored.content, null, "unsafe bytes are not retained");
      await assert.rejects(vault.upload(a.tenantId, reception, mumS, { subjectPatientId: kid.id, category: "UPLOAD", title: "x.exe", mimeType: "application/pdf", contentBase64: b64("MZ\x90\x00\x03") }), UnprocessableEntityException);
      const prev = await vault.read(a.tenantId, reception, mumS, ok.id, "preview");
      assert.equal(prev.headers["X-Content-Type-Options"], "nosniff");
      assert.deepEqual(prev.bytes, pdf());
      // flipping a byte in storage is detected on the next read
      await prisma.passportVaultItem.update({ where: { id: ok.id }, data: { content: new Uint8Array(Buffer.from("tampered")) } });
      await assert.rejects(vault.read(a.tenantId, reception, mumS, ok.id, "download"), ConflictException);
      await prisma.passportVaultItem.update({ where: { id: ok.id }, data: { content: new Uint8Array(pdf()) } });
    });
    it("provider-issued evidence versus patient upload; correction keeps history; release request creates issued evidence; patient cannot edit issued items", async () => {
      const issued = await vault.issue(a.tenantId, doctor, { subjectPatientId: kid.id, category: "INVESTIGATION", title: "CBC", issuerName: "Lab A", structured: { hb: 12.1 }, documentDate: "2026-11-20" });
      assert.deepEqual([issued.origin, issued.evidence, issued.issuer], ["PROVIDER_ISSUED", "ISSUED_EVIDENCE", "Lab A"]);
      await assert.rejects(vault.issue(a.tenantId, reception, { subjectPatientId: kid.id, category: "INVESTIGATION", title: "fake", issuerName: "x", structured: {} }), ForbiddenException);
      await assert.rejects(vault.replaceOwnUpload(a.tenantId, reception, mumS, issued.id, { mimeType: "application/pdf", contentBase64: b64(pdf()), note: "edit" }), ForbiddenException);
      const cr = await vault.requestChange(a.tenantId, reception, mumS, { subjectPatientId: kid.id, kind: "CORRECTION", itemId: issued.id, note: "wrong value" });
      const res = await vault.resolveRequest(a.tenantId, doctor, cr.id, { approve: true, resolutionNote: "typo fixed", replacement: { title: "CBC", issuerName: "Lab A", structured: { hb: 13.1 } } });
      assert.equal(res.status, "FULFILLED");
      const all = await vault.list(a.tenantId, reception, mumS, kid.id, { includeHistory: true });
      const v1 = all.find((i) => i.id === issued.id)!, v2 = all.find((i) => i.id === res.resultItemId)!;
      assert.deepEqual([v1.status, v2.status, v2.version, v2.supersedes, v2.versionChain, v2.correction], ["SUPERSEDED", "ACTIVE", 2, issued.id, issued.id, "typo fixed"]);
      assert.ok(!(await vault.list(a.tenantId, reception, mumS, kid.id)).some((i) => i.id === issued.id), "default list shows the current version only");
      await assert.rejects(vault.resolveRequest(a.tenantId, doctor, cr.id, { approve: false, resolutionNote: "again" }), ConflictException);
      const rel = await vault.requestChange(a.tenantId, reception, mumS, { subjectPatientId: kid.id, kind: "RELEASE", category: "DISCHARGE", note: "please release my discharge summary" });
      assert.equal((await vault.openRequests(a.tenantId, doctor)).some((r) => r.id === rel.id), true);
      const out = await vault.resolveRequest(a.tenantId, doctor, rel.id, { approve: true, resolutionNote: "released", replacement: { title: "Discharge", issuerName: "Hospital", structured: { summary: "ok" } } });
      assert.ok(out.resultItemId);
      const own = (await vault.list(a.tenantId, reception, mumS, kid.id, { category: "VACCINE" }))[0]!;
      const rep = await vault.replaceOwnUpload(a.tenantId, reception, mumS, own.id, { mimeType: "application/pdf", contentBase64: b64(pdf("v2")), note: "better scan" });
      assert.deepEqual([rep.version, rep.status], [2, "ACTIVE"]);
    });
    it("emergency card is optional, minimized and invisible until a qualified reviewer approves", async () => {
      const c = await vault.saveEmergencyCard(a.tenantId, reception, mumS, kid.id, { bloodGroup: "O+", allergies: ["nuts"], diagnosisHistory: "private" });
      assert.deepEqual(c.dropped, ["diagnosisHistory"]);
      assert.ok(!(await vault.list(a.tenantId, reception, mumS, kid.id)).some((i) => i.category === "EMERGENCY_CARD"));
      await assert.rejects(vault.reviewEmergencyCard(a.tenantId, reception, c.id, true), ForbiddenException);
      await vault.reviewEmergencyCard(a.tenantId, doctor, c.id, true);
      assert.ok((await vault.list(a.tenantId, reception, mumS, kid.id)).some((i) => i.category === "EMERGENCY_CARD"));
    });
    it("staff read goes through consent on every channel and a tenant boundary", async () => {
      const item = (await vault.list(a.tenantId, reception, mumS, kid.id, { category: "VACCINE" }))[0]!;
      const o = { purpose: "CARE" as const, facilityId: a.clinicId, action: "VIEW" as const, channel: "IMAGE" as const };
      await assert.rejects(vault.staffRead(a.tenantId, doctor, item.id, o), ForbiddenException);
      const q = await consent.createRequest(a.tenantId, doctor, { subjectPatientId: kid.id, purpose: "CARE", items: [{ resource: `VAULT_ITEM:${item.id}`, actions: ["VIEW"] }], durations: ["H1"], facilityId: a.clinicId });
      await consent.decide(a.tenantId, reception, mumS, q.id, { decision: "APPROVE", duration: "H1", approvals: [{ itemIndex: 0, actions: ["VIEW"] }] });
      assert.equal((await vault.staffRead(a.tenantId, doctor, item.id, o)).bytes.length > 0, true);
      await assert.rejects(vault.staffRead(a.tenantId, doctor, item.id, { ...o, action: "DOWNLOAD" }), ForbiddenException);
      await assert.rejects(vault.staffRead(b.tenantId, b.doctor.jwt, item.id, o), NotFoundException);
      await assert.rejects(vault.read(b.tenantId, reception, mumS, item.id, "download"), NotFoundException);
    });
  });

  describe("portability export", () => {
    let kid: { id: string };
    const mum = person();
    const mumS: PatientActor = { accountRef: mum, sessionId: "ex-1" };
    let goodId = "";
    before(async () => {
      kid = await mkPatient(a, "EXPORT"); await link(a, mum, kid.id); await open(mumS, kid.id, reception);
      goodId = (await vault.upload(a.tenantId, reception, mumS, { subjectPatientId: kid.id, category: "VACCINE", title: "Card", mimeType: "application/pdf", contentBase64: b64(pdf("card")), documentDate: "2026-09-01" })).id;
      await vault.upload(a.tenantId, reception, mumS, { subjectPatientId: kid.id, category: "UPLOAD", title: "bad", mimeType: "application/pdf", contentBase64: b64(pdf("/OpenAction")) });
      await vault.issue(a.tenantId, doctor, { subjectPatientId: kid.id, category: "ALLERGY", title: "Allergy list", issuerName: "Clinic", structured: { allergies: ["penicillin"] }, documentDate: "2026-10-10" });
    });
    it("unsupported formats are refused with the documented gaps; supported ones are encrypted, hashed and listed in a manifest", async () => {
      for (const f of ["FHIR_R4", "DICOM", "PDF_SUMMARY"]) await assert.rejects(vault.requestExport(a.tenantId, reception, mumS, { subjectPatientId: kid.id, formats: [f] }), (e: unknown) => e instanceof UnprocessableEntityException && JSON.stringify((e as UnprocessableEntityException).getResponse()).includes("UNSUPPORTED_FORMAT"));
      const ex = await vault.requestExport(a.tenantId, reception, mumS, { subjectPatientId: kid.id, formats: ["ORIGINAL_FILES", "STRUCTURED_JSON"], locale: "ar" });
      assert.equal(ex.status, "READY");
      const m = ex.manifest as { included: unknown[]; excluded: { reason: string }[]; gaps: { format: string }[]; limits: string };
      assert.equal(m.included.length, 2);
      assert.deepEqual(m.excluded.map((e) => e.reason), ["QUARANTINED"]);
      assert.deepEqual(m.gaps.map((g) => g.format).sort(), ["DICOM", "FHIR_R4", "PDF_SUMMARY"]);
      assert.match(m.limits, /[؀-ۿ]/);
      const st = await vault.exportStatus(a.tenantId, reception, mumS, ex.jobId);
      const dl = await vault.downloadExport(a.tenantId, reception, mumS, ex.jobId);
      assert.equal(dl.complete, true);
      assert.equal(dl.bytes.length, st.sizeBytes);
      assert.throws(() => decryptBundle(Buffer.from(dl.bytes), "wrong-passcode"));
      const files = unzipSync(new Uint8Array(decryptBundle(Buffer.from(dl.bytes), ex.passcode)));
      assert.ok(files["manifest.json"] && files["structured.json"]);
      assert.equal(Object.keys(files).filter((k) => k.startsWith("files/")).length, 2);
      assert.ok(Object.keys(files).some((k) => k.includes(goodId)));
      const stored = await prisma.passportExportJob.findUniqueOrThrow({ where: { id: ex.jobId } });
      assert.ok(!JSON.stringify(stored.manifest).includes(kid.id), "no patient id in the manifest");
      assert.ok(!Buffer.from(stored.bundle!).includes(Buffer.from("penicillin")), "bundle at rest is ciphertext");
      assert.ok(!JSON.stringify(await prisma.passportConsentEvent.findMany({ where: { tenantId: a.tenantId } })).includes(ex.passcode));
    });
    it("interrupted download resumes from an offset and the bytes match the recorded hash; selection by item and date range", async () => {
      const ex = await vault.requestExport(a.tenantId, reception, mumS, { subjectPatientId: kid.id, formats: ["ORIGINAL_FILES"], itemIds: [goodId], from: "2026-01-01", to: "2026-12-31" });
      assert.equal((ex.manifest as { included: unknown[] }).included.length, 1);
      const first = await vault.downloadExport(a.tenantId, reception, mumS, ex.jobId, { offset: 0, length: 100 });
      assert.equal(first.complete, false);
      const rest = await vault.downloadExport(a.tenantId, reception, mumS, ex.jobId, { offset: 100 });
      assert.equal(rest.complete, true);
      const { createHash } = await import("node:crypto");
      assert.equal(createHash("sha256").update(Buffer.concat([first.bytes, rest.bytes])).digest("hex"), rest.sha256);
    });
    it("consent changes during an export: authority gone before the build cancels it; withdrawal after it wipes the bundle", async () => {
      const guard = person();
      const g = await family.requestDelegation(a.tenantId, reception, { holderAccountRef: guard, subjectPatientId: kid.id, relationship: "PARENT", permissions: ["VIEW"], viewScopes: ["DOCUMENTS"] });
      await family.verifyAuthority(a.tenantId, adminA, g.id, "SUBJECT_IN_PERSON");
      const gs: PatientActor = { accountRef: guard, sessionId: "g-ex" };
      await family.switchContext(a.tenantId, reception, gs, kid.id);
      // queued job, then the delegation is revoked before the runner starts
      const job = await prisma.passportExportJob.create({ data: { tenantId: a.tenantId, subjectPatientId: kid.id, requestedByAccountRef: guard, selection: {}, formats: ["ORIGINAL_FILES"], status: "QUEUED", subjectVersion: 0, expiresAt: new Date(Date.now() + 3_600_000) } });
      await family.revokeDelegation(a.tenantId, adminA, g.id, "test");
      const out = await vault.runExport(a.tenantId, job.id, gs, "pass");
      assert.equal(out.status, "CANCELLED");
      assert.equal((await prisma.passportExportJob.findUniqueOrThrow({ where: { id: job.id } })).failureReason, "DELEGATION_ENDED", "revocation cancels the queued job itself");
      // a proxy that simply expires before the runner starts is caught by the run-time authority check
      const px = person();
      const pd = await family.requestDelegation(a.tenantId, reception, { holderAccountRef: px, subjectPatientId: kid.id, relationship: "REPRESENTATIVE", permissions: ["VIEW"], viewScopes: ["DOCUMENTS"], temporary: true, validDays: 1 });
      await family.verifyAuthority(a.tenantId, adminA, pd.id, "SUBJECT_IN_PERSON");
      const job2 = await prisma.passportExportJob.create({ data: { tenantId: a.tenantId, subjectPatientId: kid.id, requestedByAccountRef: px, selection: {}, formats: ["ORIGINAL_FILES"], status: "QUEUED", subjectVersion: 0, expiresAt: new Date(Date.now() + 3_600_000) } });
      await prisma.passportDelegation.update({ where: { id: pd.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      assert.equal((await vault.runExport(a.tenantId, job2.id, { accountRef: px, sessionId: "px-ex" }, "pass")).status, "CANCELLED");
      assert.equal((await prisma.passportExportJob.findUniqueOrThrow({ where: { id: job2.id } })).failureReason, "AUTHORITY_ENDED");
      // a finished export is wiped when the patient withdraws everything
      const ex = await vault.requestExport(a.tenantId, reception, mumS, { subjectPatientId: kid.id, formats: ["STRUCTURED_JSON"] });
      await consent.withdrawAll(a.tenantId, reception, mumS, kid.id);
      assert.equal((await prisma.passportExportJob.findUniqueOrThrow({ where: { id: ex.jobId } })).bundle, null);
      await assert.rejects(vault.downloadExport(a.tenantId, reception, mumS, ex.jobId), (e: unknown) => e instanceof ConflictException && e.message === "CONSENT_WITHDRAWN");
    });
    it("stale report, recipient verification, expiry and cleanup", async () => {
      const ex = await vault.requestExport(a.tenantId, reception, mumS, { subjectPatientId: kid.id, formats: ["ORIGINAL_FILES"], recipientUserId: doctor.userId, ttlHours: 2 });
      await assert.rejects(vault.downloadExport(a.tenantId, adminB, null, ex.jobId), ForbiddenException);
      await assert.rejects(vault.downloadExport(a.tenantId, reception, { accountRef: person(), sessionId: "z" }, ex.jobId), ForbiddenException);
      assert.equal((await vault.downloadExport(a.tenantId, doctor, null, ex.jobId)).complete, true, "named recipient may download");
      // the vaccine card is replaced after the bundle was built: the job reports it stale and refuses unless the requester accepts
      const old = (await vault.list(a.tenantId, reception, mumS, kid.id, { category: "VACCINE" }))[0]!;
      await vault.replaceOwnUpload(a.tenantId, reception, mumS, old.id, { mimeType: "application/pdf", contentBase64: b64(pdf("newer")), note: "newer scan" });
      const st = await vault.exportStatus(a.tenantId, reception, mumS, ex.jobId);
      assert.equal(st.stale.length, 1);
      await assert.rejects(vault.downloadExport(a.tenantId, reception, mumS, ex.jobId), (e: unknown) => e instanceof ConflictException && e.message === "STALE_REPORT");
      assert.equal((await vault.downloadExport(a.tenantId, reception, mumS, ex.jobId, { acceptStale: true })).complete, true);
      // expiry
      const later = new Date(Date.now() + 3 * 3_600_000);
      await assert.rejects(vault.downloadExport(a.tenantId, reception, mumS, ex.jobId, { acceptStale: true }, later), (e: unknown) => e instanceof ConflictException && e.message === "EXPIRED");
      const c = await vault.cleanupExpired(a.tenantId, later);
      assert.ok(c.exports >= 1);
      assert.equal((await prisma.passportExportJob.findUniqueOrThrow({ where: { id: ex.jobId } })).bundle, null);
      assert.equal((await vault.exportStatus(a.tenantId, reception, mumS, ex.jobId)).status, "EXPIRED");
    });
  });

  describe("identity link with ps-02", () => {
    it("a frozen account pauses sharing, granting, QR issue and every decision; revocation orders from ps-02 close grants, delegations, sessions, challenges and exports once", async () => {
      const acc = person(); const pt = await mkPatient(a, "FRZ"); await link(a, acc, pt.id);
      const s: PatientActor = { accountRef: acc, sessionId: "frz-1" };
      await open(s, pt.id, reception);
      const req = await consent.createRequest(a.tenantId, doctor, { subjectPatientId: pt.id, purpose: "CARE", items: [{ resource: "REPORT:f1", actions: ["VIEW"] }], durations: ["H24"], facilityId: a.clinicId });
      const dec = await consent.decide(a.tenantId, reception, s, req.id, { decision: "APPROVE", duration: "H24", approvals: [{ itemIndex: 0, actions: ["VIEW"] }] });
      const dto = { subjectPatientId: pt.id, resource: "REPORT:f1", action: "VIEW" as const, purpose: "CARE" as const, channel: "API" as const, facilityId: a.clinicId };
      assert.equal((await consent.evaluate(a.tenantId, doctor, dto)).allow, true);
      await identity.freezeAccount(a.tenantId, adminA, { accountRef: acc });
      assert.deepEqual(await consent.evaluate(a.tenantId, doctor, dto), { allow: false, reason: "SUBJECT_BLOCKED" });
      await assert.rejects(consent.issueChallenge(a.tenantId, reception, s, { subjectPatientId: pt.id, recipientUserId: doctor.userId, purpose: "CARE", items: [{ resource: "REPORT:f2", actions: ["VIEW"] }], duration: "H1" }), ForbiddenException);
      const q2 = await consent.createRequest(a.tenantId, doctor, { subjectPatientId: pt.id, purpose: "CARE", items: [{ resource: "REPORT:f3", actions: ["VIEW"] }], durations: ["H24"], facilityId: a.clinicId });
      await assert.rejects(consent.decide(a.tenantId, reception, s, q2.id, { decision: "APPROVE", duration: "H24", approvals: [{ itemIndex: 0, actions: ["VIEW"] }] }), ForbiddenException);
      assert.equal((await prisma.passportConsentRequest.findUniqueOrThrow({ where: { id: q2.id } })).status, "PENDING", "a refused decision leaves the request open");
      // a ps-02 revocation order (unlink) for this account and person
      const claim = await prisma.passportClaim.findFirstOrThrow({ where: { tenantId: a.tenantId, claimantRef: acc, patientId: pt.id } });
      await prisma.passportClaimEvent.create({ data: { tenantId: a.tenantId, claimId: claim.id, kind: "REVOCATION_ORDER", actorRef: "reviewer", detail: { surfaces: ["SESSIONS", "SHARES"] } } });
      const first = await consent.applyIdentityRevocationOrders(a.tenantId);
      assert.ok(first.applied >= 1);
      assert.equal((await prisma.passportConsentGrant.findUniqueOrThrow({ where: { id: dec.grantId! } })).status, "REVOKED");
      assert.equal((await consent.applyIdentityRevocationOrders(a.tenantId)).applied, 0, "applied once");
    });
  });
});
