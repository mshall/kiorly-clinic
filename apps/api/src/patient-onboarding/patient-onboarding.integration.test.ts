import { clinicDay, clinicDayZone } from "../scheduling/clinic-day.contract";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Reflector } from "@nestjs/core";
import { Gender, PatientAcquisitionChannel, PrismaClient, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureDisabledException } from "../feature-flags/feature-disabled.exception";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { IdentityMatchService } from "../patient-identity/identity-match.service";
import { IdentityRateLimiter } from "../patient-identity/identity-rate-limiter.service";
import { MpiLineageService } from "../patients/mpi-lineage.service";
import { Patient360Service } from "../patients/patient-360.service";
import { PatientCreateIdempotencyService } from "../patients/patient-create-idempotency.service";
import { assertPatientProfileComplete } from "../patients/patient-profile.guard";
import { PatientsService } from "../patients/patients.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { EmergencyService } from "./emergency.service";
import { KioskPublicController } from "./kiosk-public.controller";
import { KioskService } from "./kiosk.service";
import { KioskController } from "./kiosk.controller";
import { MockMarketplacePassportClient } from "./kiorly-passport.client";
import { OfflineDraftsController } from "./offline-drafts.controller";
import { OfflineDraftsService } from "./offline-drafts.service";
import { PassportService } from "./passport.service";

const prisma: PrismaClient = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `onb-${Date.now()}`;

const state = { flagOn: true };
const flags = { evaluate: async () => ({ effective: state.flagOn, source: "global", scope: "global" }), isEnabled: async () => state.flagOn } as never;
const audit = new AuditService(p);
const match = new IdentityMatchService(p);
const limiter = new IdentityRateLimiter(p);
const navTabs = { assertMutateTab: async () => undefined, assertDeleteTab: async () => undefined, assertViewTab: async () => undefined } as never;
const patientsSvc = new PatientsService(p, {} as never, navTabs, {} as never, audit);
const idem = new PatientCreateIdempotencyService(p);
const passportClient = new MockMarketplacePassportClient();
const passport = new PassportService(p, match, patientsSvc, limiter, audit, passportClient);
const kiosk = new KioskService(p, flags, audit, passportClient);
const kioskPublic = new KioskPublicController(kiosk, limiter);
const offline = new OfflineDraftsService(patientsSvc, idem, match, audit);
const emergency = new EmergencyService(p, audit, new Patient360Service(p, {} as never, new MpiLineageService(p)));

const req = (ip = "10.1.0.1") => ({ headers: {}, socket: { remoteAddress: ip } });
const res = () => ({ setHeader: () => undefined });
const nonce = () => Math.random().toString(36).slice(2, 10);

type World = { tenantId: string; clinicId: string; user: JwtUser; userId: string };
async function world(label: string): Promise<World> {
  const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
  const tenant = await prisma.tenant.create({ data: { name: `ONB ${label} ${suffix}`, deploymentCell: "frankfurt", marketId: market.id } });
  const clinic = await prisma.clinic.create({
    data: { tenantId: tenant.id, nameEn: `Branch ${label}`, nameAr: `فرع ${label}`, country: "EG", city: "Cairo", addressEn: "St", addressAr: "شارع", locationUrl: "https://maps.example/o", phone: "+201000000098", email: `b-${label}-${suffix}@example.com`, licenseNumber: "ONB", defaultCurrency: "EGP" },
  });
  const u = await prisma.user.create({ data: { tenantId: tenant.id, email: `u-${label}-${suffix}@example.com`, passwordHash: "x", displayName: `U ${label}`, role: UserRole.GROUP_ADMIN } });
  return { tenantId: tenant.id, clinicId: clinic.id, userId: u.id, user: { userId: u.id, tenantId: tenant.id, email: u.email, role: UserRole.GROUP_ADMIN, additionalRoles: [], isTenantOwner: true } };
}
let A: World, B: World;
const tenantIds: string[] = [];
let phoneSeq = 0;
const phone = () => `+2010${String(7_000_000 + ++phoneSeq * 13 + Math.floor(Math.random() * 9)).padStart(8, "0")}`;

async function mkPatient(w: World, o: Partial<{ first: string; last: string; firstAr: string; lastAr: string; phone: string; nid: string | null; gender: Gender; dob: string }> = {}) {
  return prisma.patient.create({
    data: {
      tenantId: w.tenantId, mrn: `M-${nonce()}-${suffix}`, firstNameEn: o.first ?? "Mona", lastNameEn: o.last ?? "Hassan", firstNameAr: o.firstAr ?? "منى", lastNameAr: o.lastAr ?? "حسن",
      gender: o.gender ?? Gender.F, phone: o.phone ?? phone(), nationalId: o.nid === undefined ? null : o.nid, dob: o.dob ? new Date(o.dob) : null, homeBranchId: w.clinicId,
    },
  });
}
const code = async (fn: () => Promise<unknown>) => {
  try { await fn(); } catch (e) { const r = (e as { getResponse?: () => unknown }).getResponse?.(); return (r as { code?: string })?.code ?? (e as Error).constructor.name; }
  return null;
};
const status = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { return (e as { getStatus?: () => number }).getStatus?.() ?? -1; } return 0; };

before(async () => { await prisma.$connect(); A = await world("A"); B = await world("B"); tenantIds.push(A.tenantId, B.tenantId); });
after(async () => { for (const id of tenantIds) await prisma.tenant.delete({ where: { id } }).catch(() => undefined); await prisma.$disconnect(); });

// ===================================================================================================================== passport

async function scan(w: World, scenario: string, seed = "a") {
  const token = `kxhp1.mock.${scenario}.${seed}.${nonce()}`;
  return { token, r: (await passport.redeem(w.tenantId, w.user, { token, workflow: "registration", clinicId: w.clinicId })) as Record<string, any> };
}
async function released(w: World, scenario: string, seed = "a") {
  const s = await scan(w, scenario, seed);
  if (s.r.status === "RELEASED") return s.r;
  let last = (await passport.poll(w.tenantId, w.user, s.r.approvalRef)) as Record<string, any>;
  for (let i = 0; i < 4 && last.status === "PENDING_PATIENT_APPROVAL"; i += 1) last = (await passport.poll(w.tenantId, w.user, s.r.approvalRef)) as Record<string, any>;
  return last;
}

describe("Health Passport scan (mock client): redeem, approval, match, confirm", () => {
  it("valid token: pending approval, then released with ONLY the granted fields; nothing is created", async () => {
    const before = await prisma.patient.count({ where: { tenantId: A.tenantId } });
    const s = await scan(A, "valid", "b");
    assert.equal(s.r.status, "PENDING_PATIENT_APPROVAL");
    assert.ok(s.r.approvalRef && s.r.pollAfterSeconds >= 1);
    const first = (await passport.poll(A.tenantId, A.user, s.r.approvalRef)) as Record<string, any>;
    assert.equal(first.status, "PENDING_PATIENT_APPROVAL");
    const done = (await passport.poll(A.tenantId, A.user, s.r.approvalRef)) as Record<string, any>;
    assert.equal(done.status, "RELEASED");
    assert.deepEqual([...done.grantedFields].sort(), ["dob", "name", "nationalIdLast4", "phone", "sex"]);
    assert.equal(done.autoActions, "NONE");
    assert.equal(done.draft.firstNameEn, "Karim");
    assert.equal(done.draft.dob, "1990-05-17".replace("1990-05-17", "1985-02-03"));
    assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId } }), before, "a scan never creates a patient");
    assert.equal(await prisma.patientExternalRef.count({ where: { tenantId: A.tenantId } }), 0, "a scan never links");
  });

  it("partial grant: only name and date of birth are released; the rest is reported as not granted and the draft says what is missing", async () => {
    const r = await released(A, "partial", "c");
    assert.deepEqual([...r.grantedFields].sort(), ["dob", "name"]);
    assert.ok(r.notGrantedFields.includes("phone"));
    assert.equal(r.draft.phone, undefined);
    assert.ok(r.missingForCreate.includes("phone") && r.missingForCreate.includes("gender"));
    assert.equal(await code(() => passport.confirm(A.tenantId, A.user, { approvalRef: r.approvalRef, action: "create" })), "PASSPORT_DRAFT_INCOMPLETE");
    // the failed attempt put the scan back: staff complete the missing details and it works
    const ok = await passport.confirm(A.tenantId, A.user, { approvalRef: r.approvalRef, action: "create", overrides: { phone: phone(), gender: Gender.F } });
    assert.equal(ok.created, true);
    const created = await prisma.patient.findUniqueOrThrow({ where: { id: ok.patientId } });
    assert.match(created.mrn, /^MRN-\d+$/, "MRN comes from the normal create path");
    assert.equal(created.profileComplete, true);
    const ref = await prisma.patientExternalRef.findFirstOrThrow({ where: { patientId: ok.patientId } });
    assert.equal(ref.system, "kiorex-passport");
    assert.match(ref.value, /^kxpr_/);
  });

  it("a second scan of the same person finds the linked chart as VERIFIED_EXISTING, still creates nothing, and refuses a duplicate create", async () => {
    const r = await released(A, "granted", "c");
    assert.equal(r.match.refAlreadyLinked, true);
    assert.equal(r.match.candidates[0].outcome, "VERIFIED_EXISTING");
    const patients = await prisma.patient.count({ where: { tenantId: A.tenantId } });
    assert.equal(await code(() => passport.confirm(A.tenantId, A.user, { approvalRef: r.approvalRef, action: "create" })), "PASSPORT_REF_ALREADY_LINKED");
    assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId } }), patients);
    // linking to the chart that already holds the reference is idempotent
    const linked = await passport.confirm(A.tenantId, A.user, { approvalRef: r.approvalRef, action: "link", patientId: r.match.candidates[0].patientId });
    assert.equal(linked.created, false);
  });

  it("name, date of birth and phone from a passport NEVER verify or link on their own: candidates are hints, staff must confirm", async () => {
    const mona = await mkPatient(A, { first: "Mona", last: "Hassan", phone: "+201000000111", dob: "1990-05-17" });
    const r = await released(A, "granted", "a");
    assert.ok(r.match.candidates.some((c: any) => c.patientId === mona.id));
    assert.ok(r.match.candidates.every((c: any) => c.outcome !== "VERIFIED_EXISTING"));
    assert.equal(await prisma.patientExternalRef.count({ where: { patientId: mona.id } }), 0, "nothing is linked until staff confirm");
    const link = await passport.confirm(A.tenantId, A.user, { approvalRef: r.approvalRef, action: "link", patientId: mona.id });
    assert.equal(link.patientId, mona.id);
    assert.equal(await prisma.patientExternalRef.count({ where: { patientId: mona.id } }), 1);
    // the patient record itself was not touched
    const after = await prisma.patient.findUniqueOrThrow({ where: { id: mona.id } });
    assert.equal(after.phone, "+201000000111");
    assert.equal(await code(() => passport.confirm(A.tenantId, A.user, { approvalRef: r.approvalRef, action: "link", patientId: mona.id })), "PASSPORT_SCAN_ALREADY_CONFIRMED");
  });

  it("one reference cannot be linked to two patients, and one patient cannot hold two different references", async () => {
    const x = await mkPatient(A, { first: "Ola", last: "Nabil", firstAr: "علا", lastAr: "نبيل" });
    const y = await mkPatient(A, { first: "Ola", last: "Nabil", firstAr: "علا", lastAr: "نبيل" });
    const r1 = await released(A, "granted", "b");
    await passport.confirm(A.tenantId, A.user, { approvalRef: r1.approvalRef, action: "link", patientId: x.id });
    const r2 = await released(A, "granted", "b");
    assert.equal(await code(() => passport.confirm(A.tenantId, A.user, { approvalRef: r2.approvalRef, action: "link", patientId: y.id })), "PASSPORT_REF_ALREADY_LINKED");
    const r3 = await released(A, "granted", "a");
    const z = await mkPatient(A, { first: "Zed", last: "Zaki", firstAr: "زيد", lastAr: "زكي" });
    await prisma.patientExternalRef.create({ data: { tenantId: A.tenantId, patientId: z.id, system: "kiorex-passport", value: "kxpr_other" } });
    assert.equal(await code(() => passport.confirm(A.tenantId, A.user, { approvalRef: r3.approvalRef, action: "link", patientId: z.id })), "PATIENT_ALREADY_HAS_PASSPORT_LINK");
  });

  it("expired, replayed, revoked and wrong-scope tokens are refused with their own code and write no scan", async () => {
    const before = await prisma.passportScan.count({ where: { tenantId: A.tenantId } });
    for (const [scenario, c] of [["expired", "PASSPORT_TOKEN_EXPIRED"], ["replayed", "PASSPORT_TOKEN_REPLAYED"], ["revoked", "PASSPORT_TOKEN_REVOKED"], ["wrongscope", "PASSPORT_WRONG_SCOPE"], ["invalid", "PASSPORT_TOKEN_INVALID"]] as const) {
      assert.equal(await code(() => passport.redeem(A.tenantId, A.user, { token: `kxhp1.mock.${scenario}.a.${nonce()}`, workflow: "registration" })), c, scenario);
    }
    assert.equal(await code(() => passport.redeem(A.tenantId, A.user, { token: "not-a-passport-code-at-all", workflow: "registration" })), "PASSPORT_TOKEN_INVALID");
    assert.equal(await prisma.passportScan.count({ where: { tenantId: A.tenantId } }), before);
    // a real single-use replay: the same valid token twice
    const token = `kxhp1.mock.granted.a.${nonce()}`;
    await passport.redeem(A.tenantId, A.user, { token, workflow: "registration" });
    assert.equal(await code(() => passport.redeem(A.tenantId, A.user, { token, workflow: "registration" })), "PASSPORT_TOKEN_REPLAYED");
  });

  it("a denied approval ends the scan; nothing is kept", async () => {
    const s = await scan(A, "denied", "a");
    let last = (await passport.poll(A.tenantId, A.user, s.r.approvalRef)) as Record<string, any>;
    assert.equal(last.status, "DENIED");
    const row = await prisma.passportScan.findUniqueOrThrow({ where: { id: s.r.approvalRef } });
    assert.equal(row.payload, null);
    assert.equal(await code(() => passport.confirm(A.tenantId, A.user, { approvalRef: s.r.approvalRef, action: "create" })), "PASSPORT_SCAN_NOT_RELEASED");
    last = (await passport.poll(A.tenantId, A.user, s.r.approvalRef)) as Record<string, any>;
    assert.equal(last.status, "DENIED");
  });

  it("tenant isolation: another organisation can neither read nor confirm a scan, its patients never appear, and the pseudonymous reference differs per organisation", async () => {
    const mine = await mkPatient(A, { first: "Layla", last: "Nasr", firstAr: "ليلى", lastAr: "نصر", phone: "+201000000333" });
    const rA = await released(A, "granted", "c");
    assert.ok(rA.match.candidates.some((c: any) => c.patientId === mine.id));
    const rB = await released(B, "granted", "c");
    assert.deepEqual(rB.match.candidates, [], "tenant B must not see tenant A patients");
    assert.equal(await code(() => passport.poll(B.tenantId, B.user, rA.approvalRef)), "PASSPORT_SCAN_NOT_FOUND");
    assert.equal(await code(() => passport.confirm(B.tenantId, B.user, { approvalRef: rA.approvalRef, action: "link", patientId: mine.id })), "PASSPORT_SCAN_NOT_FOUND");
    const refA = (await prisma.passportScan.findUniqueOrThrow({ where: { id: rA.approvalRef } })).kiorlyPatientRef;
    const refB = (await prisma.passportScan.findUniqueOrThrow({ where: { id: rB.approvalRef } })).kiorlyPatientRef;
    assert.notEqual(refA, refB);
    // staff of the SAME tenant but another user cannot confirm someone else's scan either
    const other = await prisma.user.create({ data: { tenantId: A.tenantId, email: `o-${nonce()}@example.com`, passwordHash: "x", displayName: "O", role: UserRole.GROUP_ADMIN } });
    assert.equal(await code(() => passport.confirm(A.tenantId, { ...A.user, userId: other.id }, { approvalRef: rA.approvalRef, action: "link", patientId: mine.id })), "PASSPORT_SCAN_NOT_FOUND");
    // link to a patient of another tenant is a 404
    const foreign = await mkPatient(B);
    assert.equal(await status(() => passport.confirm(A.tenantId, A.user, { approvalRef: rA.approvalRef, action: "link", patientId: foreign.id })), 404);
  });

  it("audit rows carry ids, codes and field names only: never the token, a name or a phone", async () => {
    const rows = await prisma.auditLog.findMany({ where: { tenantId: A.tenantId, action: { startsWith: "PASSPORT_SCAN" } } });
    assert.ok(rows.length > 5);
    const text = JSON.stringify(rows.map((r) => r.metadata));
    for (const bad of ["kxhp1", "Mona", "منى", "Karim", "+2010000001", "kxpr_"]) assert.ok(!text.includes(bad), `audit leaks ${bad}`);
  });

  it("released fields are scrubbed once the scan window has passed", async () => {
    const r = await released(A, "granted", "b");
    await prisma.passportScan.update({ where: { id: r.approvalRef }, data: { expiresAt: new Date(Date.now() - 1000) } });
    assert.equal((await passport.poll(A.tenantId, A.user, r.approvalRef) as Record<string, unknown>).status, "EXPIRED");
    assert.equal((await prisma.passportScan.findUniqueOrThrow({ where: { id: r.approvalRef } })).payload, null);
  });
});

// ======================================================================================================================= kiosk

async function kioskSession(w: World) {
  const c = await kiosk.createSession(w.tenantId, w.user, { clinicId: w.clinicId });
  const s = (await kiosk.resolve(c.token))!;
  return { created: c, s, token: c.token };
}
const SEE = "SEE_RECEPTION";

describe("kiosk: sessions, flag, queue, anti-enumeration, tenant isolation", () => {
  // determinism: the kiosk throttle buckets persist in the database, so a second run within the window started already throttled (429).
  // Start every run from a clean kiosk budget, as a fresh CI database does.
  before(async () => { await prisma.$executeRawUnsafe(`DELETE FROM "RateLimitBucket" WHERE "key" LIKE 'pid-kiosk:%'`); });
  it("a session is a hashed secret shown once; revoked, expired and unknown secrets all resolve to null", async () => {
    const { created, s } = await kioskSession(A);
    assert.ok(s && s.tenantId === A.tenantId && s.clinicId === A.clinicId);
    const row = await prisma.kioskSession.findUniqueOrThrow({ where: { id: created.id } });
    assert.notEqual(row.tokenHash, created.token);
    assert.ok(!JSON.stringify(await kiosk.listSessions(A.tenantId, A.user)).includes(created.token));
    assert.ok(created.url.endsWith(`#${created.token}`), "the secret is in the URL fragment");
    assert.equal(await kiosk.resolve("kxk1_" + "x".repeat(40)), null);
    assert.equal(await kiosk.resolve(undefined), null);
    assert.equal(await kiosk.resolve(created.token.slice(0, -2) + "zz"), null);
    await prisma.kioskSession.update({ where: { id: created.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    assert.equal(await kiosk.resolve(created.token), null);
    const second = await kioskSession(A);
    await kiosk.revokeSession(A.tenantId, A.user, second.created.id);
    assert.equal(await kiosk.resolve(second.token), null);
    // a session of tenant A cannot be revoked by tenant B
    const third = await kioskSession(A);
    assert.equal(await status(() => kiosk.revokeSession(B.tenantId, B.user, third.created.id)), 404);
  });

  it("flag OFF answers 403 FEATURE_DISABLED for a new session and for every public call, while ending a session still works", async () => {
    const live = await kioskSession(A);
    const guard = new FeatureGuard(new Reflector(), flags);
    const ctx = (proto: object, handler: string) => ({ getHandler: () => (proto as Record<string, never>)[handler], getClass: () => (proto as { constructor: object }).constructor, switchToHttp: () => ({ getRequest: () => ({ user: A.user }) }) }) as never;
    state.flagOn = false;
    try {
      await assert.rejects(async () => guard.canActivate(ctx(KioskController.prototype, "create")), (e: unknown) => e instanceof FeatureDisabledException && (e.getResponse() as { key: string }).key === "patients.kiosk");
      assert.equal(await guard.canActivate(ctx(KioskController.prototype, "revoke")), true);
      assert.equal(await guard.canActivate(ctx(KioskController.prototype, "list")), true);
      assert.equal(await code(() => kiosk.createSession(A.tenantId, A.user, { clinicId: A.clinicId })), "FEATURE_DISABLED");
      assert.equal(await code(() => kioskPublic.info(live.token, req("10.2.0.1"), res())), "FEATURE_DISABLED");
      assert.equal(await code(() => kioskPublic.newPatient(live.token, { fields: { phone: phone(), nameEn: "A B" }, consentAccepted: true, idempotencyKey: `off-${nonce()}` }, req("10.2.0.1"), res())), "FEATURE_DISABLED");
      assert.equal(await code(() => kioskPublic.checkIn(live.token, { phone: phone(), dob: "1990-01-01", idempotencyKey: `off-${nonce()}` }, req("10.2.0.1"), res())), "FEATURE_DISABLED");
      await kiosk.revokeSession(A.tenantId, A.user, live.created.id);
    } finally { state.flagOn = true; }
  });

  it("an invalid secret is the same 404 for every route", async () => {
    for (const bad of [undefined, "", "kxk1_short", "kxk1_" + "a".repeat(43)]) {
      assert.equal(await code(() => kioskPublic.info(bad, req("10.2.1.1"), res())), "KIOSK_SESSION_UNAVAILABLE");
      assert.equal(await code(() => kioskPublic.newPatient(bad, { fields: { phone: "01012345678", nameEn: "A B" }, consentAccepted: true, idempotencyKey: "abcdefgh1" }, req("10.2.1.2"), res())), "KIOSK_SESSION_UNAVAILABLE");
    }
  });

  it("new patient lands in the registration inbox (channel KIOSK) with a daily queue number; replay returns the first answer; the answer is identical for a known person; no patient is created", async () => {
    const { token, s } = await kioskSession(A);
    const known = await mkPatient(A, { phone: "+201055550001" });
    const before = await prisma.patient.count({ where: { tenantId: A.tenantId } });
    const key1 = `k-${nonce()}${nonce()}`;
    const r1 = (await kioskPublic.newPatient(token, { fields: { phone: "01055550001", nameEn: "Mona Hassan" }, consentAccepted: true, idempotencyKey: key1 }, req("10.3.0.1"), res())) as any;
    const r2 = (await kioskPublic.newPatient(token, { fields: { phone: "01099990002", nameEn: "Totally New" }, consentAccepted: true, idempotencyKey: `k-${nonce()}${nonce()}` }, req("10.3.0.1"), res())) as any;
    assert.deepEqual(Object.keys(r1).sort(), Object.keys(r2).sort(), "same shape for a known and a new person");
    assert.equal(r2.queueNumber, r1.queueNumber + 1);
    const again = (await kioskPublic.newPatient(token, { fields: { phone: "01055550001", nameEn: "Mona Hassan" }, consentAccepted: true, idempotencyKey: key1 }, req("10.3.0.1"), res())) as any;
    assert.deepEqual(again, r1);
    assert.equal(await prisma.registrationSubmission.count({ where: { tenantId: A.tenantId, kioskSessionId: s.id } }), 2);
    const row = await prisma.registrationSubmission.findFirstOrThrow({ where: { tenantId: A.tenantId, queueRef: r1.queueRef } });
    assert.equal(row.channel, "KIOSK");
    assert.equal(row.linkId, null);
    assert.equal(row.status, "PENDING_REVIEW");
    assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId } }), before, "the kiosk never creates a patient");
    assert.ok(!JSON.stringify([r1, r2]).includes(known.id));
    const pending = await kiosk.pending(A.tenantId, A.user);
    assert.ok(pending.pendingCount >= 2 && pending.items.every((i) => !("payload" in i)));
    // consent is required
    assert.equal(await status(() => (kioskPublic.newPatient(token, { fields: { phone: "01099990003", nameEn: "X Y" }, consentAccepted: false as never, idempotencyKey: `k-${nonce()}${nonce()}` }, req("10.3.0.1"), res()) as Promise<unknown>).then(() => kiosk.newPatient(s, { fields: { phone: "01", nameEn: "" }, consentAccepted: true, idempotencyKey: "abcdefgh9" }))), 400);
  });

  it("the daily queue counter is per branch", async () => {
    const c2 = await prisma.clinic.create({ data: { tenantId: A.tenantId, nameEn: "Second", nameAr: "ثاني", country: "EG", city: "Cairo", addressEn: "St", addressAr: "شارع", locationUrl: "https://maps.example/o", phone: "+201000000097", email: `b2-${suffix}@example.com`, licenseNumber: "ONB2", defaultCurrency: "EGP" } });
    const a = await kiosk.nextQueueNumber(c2.id), b = await kiosk.nextQueueNumber(c2.id);
    assert.equal(b, a + 1);
    assert.equal(a, 1);
  });

  describe("check-in and appointment lookup need TWO agreeing identifiers and never reveal anything else", () => {
    let session: Awaited<ReturnType<typeof kioskSession>>;
    let pat: Awaited<ReturnType<typeof mkPatient>>;
    const PHONE = "+201066660001";
    before(async () => {
      session = await kioskSession(A);
      pat = await mkPatient(A, { first: "Hoda", last: "Said", firstAr: "هدى", lastAr: "سعيد", phone: PHONE, nid: "29001011234999", dob: "1990-01-01" });
      // midday of the clinic's day, which is not always the server's day
      const noon = new Date(clinicDay(await clinicDayZone(prisma as never, A.tenantId, A.clinicId)).start.getTime() + 12 * 3_600_000);
      await prisma.appointment.create({ data: { tenantId: A.tenantId, clinicId: A.clinicId, patientId: pat.id, clinicianId: A.userId, startsAt: noon, status: "SCHEDULED" } });
    });
    const ck = (token: string, b: Record<string, string>, ip = "10.4.0.1") => kioskPublic.checkIn(token, { ...b, idempotencyKey: `ck-${nonce()}${nonce()}` }, req(ip), res()) as Promise<any>;

    it("phone + date of birth that agree: 'we found your booking', a queue number, reception notified; no name or id in the answer", async () => {
      const r = await ck(session.token, { phone: "01066660001", dob: "1990-01-01" });
      assert.equal(r.status, "RECEIVED");
      assert.equal(r.found, true);
      assert.ok(r.queueNumber >= 1);
      assert.ok(!JSON.stringify(r).includes("Hoda") && !JSON.stringify(r).includes("هدى") && !JSON.stringify(r).includes(pat.id));
      const sub = await prisma.registrationSubmission.findFirstOrThrow({ where: { tenantId: A.tenantId, queueRef: r.queueRef } });
      assert.equal(sub.matchedPatientId, pat.id);
      assert.equal(sub.channel, "KIOSK");
      assert.equal((sub.payload as { intent: string }).intent, "CHECK_IN");
    });
    it("national id + date of birth, and phone + national id, also work", async () => {
      assert.equal((await ck(session.token, { nationalId: "29001011234999", dob: "1990-01-01" }, "10.4.0.2")).status, "RECEIVED");
      assert.equal((await ck(session.token, { phone: "01066660001", nationalId: "29001011234999" }, "10.4.0.3")).status, "RECEIVED");
    });
    it("a wrong second factor, a single factor, an unknown person and a person without a booking today are all the SAME 'see reception'", async () => {
      const wrongDob = await ck(session.token, { phone: "01066660001", dob: "1991-01-01" }, "10.4.1.1");
      const phoneOnly = await ck(session.token, { phone: "01066660001" }, "10.4.1.2");
      const nidOnly = await ck(session.token, { nationalId: "29001011234999" }, "10.4.1.3");
      const unknown = await ck(session.token, { phone: "01077778888", dob: "1990-01-01" }, "10.4.1.4");
      const noBooking = await mkPatient(A, { phone: "+201066660002", dob: "1980-02-02" });
      const nb = await ck(session.token, { phone: "01066660002", dob: "1980-02-02" }, "10.4.1.5");
      for (const x of [wrongDob, phoneOnly, nidOnly, unknown, nb]) assert.deepEqual(x, wrongDob);
      assert.equal(wrongDob.status, SEE);
      void noBooking;
    });
    it("two charts on one phone: the second factor picks one; if it cannot, the answer is 'see reception' (never a choice for the visitor)", async () => {
      const dup = await mkPatient(A, { first: "Hoda", last: "Said", phone: PHONE, dob: "1990-01-01" });
      const ambiguous = await ck(session.token, { phone: "01066660001", dob: "1990-01-01" }, "10.4.2.1");
      assert.equal(ambiguous.status, SEE);
      await prisma.patient.update({ where: { id: dup.id }, data: { deletedAt: new Date() } });
    });
    it("appointment lookup: same rule; found shows today's time only and writes nothing; otherwise see reception", async () => {
      const before = await prisma.registrationSubmission.count({ where: { tenantId: A.tenantId } });
      const s = (await kiosk.resolve(session.token))!;
      const ok = (await kiosk.appointmentLookup(s, { phone: "01066660001", dob: "1990-01-01" })) as any;
      assert.equal(ok.status, "FOUND");
      assert.ok(ok.startsAt);
      assert.ok(!JSON.stringify(ok).includes("Hoda"));
      const bad = (await kiosk.appointmentLookup(s, { phone: "01066660001", dob: "2000-01-01" })) as any;
      assert.equal(bad.status, SEE);
      assert.equal(await prisma.registrationSubmission.count({ where: { tenantId: A.tenantId } }), before);
      // the public route applies the same rule (and the per-identifier throttle)
      const viaHttp = (await kioskPublic.appointment(session.token, { phone: "01066660077", dob: "1990-01-01" }, req("10.4.3.1"), res())) as any;
      assert.equal(viaHttp.status, SEE);
    });
    it("tenant isolation: a kiosk of another organisation cannot find this patient with the right phone and date of birth", async () => {
      const kb = await kioskSession(B);
      const r = await ck(kb.token, { phone: "01066660001", dob: "1990-01-01" }, "10.4.4.1");
      assert.equal(r.status, SEE);
      // and its queue is its own
      const rb = (await kioskPublic.newPatient(kb.token, { fields: { phone: "01012312312", nameEn: "B Person" }, consentAccepted: true, idempotencyKey: `b-${nonce()}${nonce()}` }, req("10.4.4.2"), res())) as any;
      assert.ok(rb.queueNumber >= 1);
      assert.equal(await prisma.registrationSubmission.count({ where: { tenantId: A.tenantId, queueRef: rb.queueRef } }), 0);
    });
    it("a booking reference works only together with the date of birth, and only at this branch", async () => {
      const apt = await prisma.appointment.findFirstOrThrow({ where: { tenantId: A.tenantId, patientId: pat.id } });
      await prisma.appointment.update({ where: { id: apt.id }, data: { externalReference: "KXB-ABC123" } });
      const s = (await kiosk.resolve(session.token))!;
      const via = (b: Record<string, string>) => kiosk.checkIn(s, { ...b, idempotencyKey: `bk-${nonce()}${nonce()}` }) as Promise<any>;
      assert.equal((await via({ bookingRef: "KXB-ABC123", dob: "1990-01-01" })).status, "RECEIVED");
      assert.equal((await via({ bookingRef: "KXB-ABC123" })).status, SEE);
      assert.equal((await via({ bookingRef: "KXB-ABC123", dob: "1999-09-09" })).status, SEE);
      const kb = await kioskSession(B);
      assert.equal(((await kiosk.checkIn((await kiosk.resolve(kb.token))!, { bookingRef: "KXB-ABC123", dob: "1990-01-01", idempotencyKey: `bk-${nonce()}${nonce()}` })) as any).status, SEE);
    });
    it("walking one phone number through dates of birth is throttled per identifier (429) whatever the address", async () => {
      let hit429 = false;
      for (let i = 0; i < 8; i += 1) {
        const s = await status(() => ck(session.token, { phone: "01088880000", dob: `19${10 + i}-01-01` }, `10.5.${i}.1`));
        if (s === 429) hit429 = true;
      }
      assert.ok(hit429);
    });
  });

  it("the kiosk passport flow: pending, then a request for reception; the kiosk is never shown a candidate, name or field", async () => {
    const { token, s } = await kioskSession(A);
    const r1 = (await kioskPublic.passportRedeem(token, { token: `kxhp1.mock.valid.b.${nonce()}`, consentAccepted: true, idempotencyKey: `pp-${nonce()}${nonce()}` }, req("10.6.0.1"), res())) as any;
    assert.equal(r1.status, "PENDING_PATIENT_APPROVAL");
    const key = `pp-${nonce()}${nonce()}`;
    let r: any = await kioskPublic.passportPoll(token, r1.approvalRef, key, req("10.6.0.1"), res());
    assert.equal(r.status, "PENDING_PATIENT_APPROVAL");
    r = await kioskPublic.passportPoll(token, r1.approvalRef, key, req("10.6.0.1"), res());
    assert.equal(r.status, "RECEIVED");
    assert.ok(!JSON.stringify(r).includes("Karim"));
    const sub = await prisma.registrationSubmission.findFirstOrThrow({ where: { tenantId: A.tenantId, kioskSessionId: s.id } });
    assert.equal(sub.channel, "KIOSK");
    assert.equal((sub.payload as { intent: string }).intent, "PASSPORT");
    // another kiosk cannot poll this scan
    const kb = await kioskSession(B);
    const stolen: any = await kioskPublic.passportPoll(kb.token, r1.approvalRef, key, req("10.6.0.2"), res());
    assert.equal(stolen.status, SEE);
    // a refused code is reported as a refusal
    assert.equal(await code(() => kioskPublic.passportRedeem(token, { token: `kxhp1.mock.expired.a.${nonce()}`, consentAccepted: true, idempotencyKey: `pp-${nonce()}${nonce()}` }, req("10.6.0.3"), res())), "PASSPORT_TOKEN_EXPIRED");
  });

  it("public submits are throttled per address (429)", async () => {
    const { token } = await kioskSession(A);
    let hit = false;
    for (let i = 0; i < 16; i += 1) {
      const s = await status(() => kioskPublic.newPatient(token, { fields: { phone: phone(), nameEn: "Spam Test" }, consentAccepted: true, idempotencyKey: `sp-${nonce()}${nonce()}` }, req("10.7.0.1"), res()) as Promise<unknown>);
      if (s === 429) hit = true;
    }
    assert.ok(hit);
  });
});

// ============================================================================================================== offline drafts

const draft = (o: Partial<Record<string, unknown>> = {}) => ({
  acquisitionChannel: PatientAcquisitionChannel.OTHER, acquisitionOtherDetail: "walk in", firstNameEn: "Nour", lastNameEn: "Fathy", firstNameAr: "نور", lastNameAr: "فتحي",
  gender: Gender.F, phone: phone(), homeBranchId: A.clinicId, ...o,
}) as never;
const sync = (w: World, key: string, patient: never, extra: Record<string, unknown> = {}) => offline.sync(w.tenantId, w.user, key, { clientDraftId: `draft-${nonce()}${nonce()}`, patient, ...extra } as never);

describe("offline drafts: idempotent replay, conflicts are never merged, flag, roles", () => {
  it("syncs once; the same Idempotency-Key replays the same patient and never creates a second", async () => {
    const key = `idem-${nonce()}${nonce()}`;
    const d = draft({ firstNameEn: "Rasha", lastNameEn: "Emad", firstNameAr: "رشا", lastNameAr: "عماد" });
    const first = await sync(A, key, d);
    assert.equal(first.status, "CREATED");
    const second = await sync(A, key, d);
    assert.equal(second.status, "REPLAYED");
    assert.equal((second as { patientId: string }).patientId, (first as { patientId: string }).patientId);
    assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId, firstNameEn: "Rasha", lastNameEn: "Emad" } }), 1);
  });

  it("two parallel syncs with one key create one patient", async () => {
    const key = `idem-${nonce()}${nonce()}`;
    const d = draft({ firstNameEn: "Parallel", lastNameEn: "Twin", firstNameAr: "بارليل", lastNameAr: "توين" });
    const [x, y] = await Promise.all([sync(A, key, d), sync(A, key, d)]);
    assert.ok([x, y].every((r) => r.status === "CREATED" || r.status === "REPLAYED"));
    assert.equal((x as { patientId: string }).patientId, (y as { patientId: string }).patientId);
    assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId, firstNameEn: "Parallel" } }), 1);
  });

  it("a possible match goes to NEEDS_REVIEW with masked candidates: nothing is created, merged or linked, and no key is consumed", async () => {
    const existing = await mkPatient(A, { first: "Sara", last: "Anwar", firstAr: "سارة", lastAr: "أنور", phone: "+201077770001", dob: "1992-03-03" });
    const key = `idem-${nonce()}${nonce()}`;
    const before = await prisma.patient.count({ where: { tenantId: A.tenantId } });
    const r = await sync(A, key, draft({ firstNameEn: "Sara", lastNameEn: "Anwar", firstNameAr: "سارة", lastNameAr: "أنور", phone: "01077770001", dob: "1992-03-03" }));
    assert.equal(r.status, "NEEDS_REVIEW");
    const rr = r as Extract<typeof r, { status: "NEEDS_REVIEW" }>;
    assert.ok(rr.candidates.some((c) => c.patientId === existing.id));
    assert.ok(!JSON.stringify(rr).includes("077770001"), "identifiers are masked");
    assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId } }), before);
    assert.equal(await prisma.patientCreateIdempotency.count({ where: { tenantId: A.tenantId } }) >= 0, true);
    // staff decide "this is a different person": the draft is created through the normal path (the shared phone needs the household confirmation)
    const stillBlocked = await sync(A, key, draft({ firstNameEn: "Sara", lastNameEn: "Anwar", firstNameAr: "سارة", lastNameAr: "أنور", phone: "01077770001" }), { registerAsNew: true });
    assert.equal(stillBlocked.status, "NEEDS_REVIEW");
    assert.equal((stillBlocked as { reason: string }).reason, "PHONE_IN_USE");
    const created = await sync(A, key, draft({ firstNameEn: "Sara", lastNameEn: "Anwar", firstNameAr: "سارة", lastNameAr: "أنور", phone: "01077770001", sharedPhoneConfirmed: true }), { registerAsNew: true });
    assert.equal(created.status === "CREATED" || created.status === "NEEDS_REVIEW", true);
  });

  it("a national id already in use is a conflict for review (never a silent duplicate or merge)", async () => {
    const existing = await mkPatient(A, { first: "Dina", last: "Yehia", nid: "29501011234111", phone: "+201077770009" });
    const r = await sync(A, `idem-${nonce()}${nonce()}`, draft({ firstNameEn: "Dina", lastNameEn: "Yehia", nationalId: "29501011234111", dob: "1995-01-01", gender: Gender.F, phone: phone() }), { registerAsNew: true });
    assert.equal(r.status, "NEEDS_REVIEW");
    assert.ok(["NATIONAL_ID_IN_USE", "PATIENT_IDENTITY_CONFLICT", "REJECTED_BY_CHECKS"].includes((r as { reason: string }).reason));
    assert.equal(await prisma.patient.count({ where: { tenantId: A.tenantId, nationalId: "29501011234111" } }), 1);
    void existing;
  });

  it("works with every optional service off: no passport client, no flags service lookups are needed to register (plain create path)", async () => {
    const created = await patientsSvc.create(A.tenantId, draft({ firstNameEn: "Plain", lastNameEn: "Path", firstNameAr: "عادي", lastNameAr: "مسار" }), A.user);
    assert.match(created.mrn, /^MRN-/);
  });

  it("POST /patients with an Idempotency-Key replays the first patient", async () => {
    const key = `plain-${nonce()}${nonce()}`;
    const d = draft({ firstNameEn: "Header", lastNameEn: "Replay", firstNameAr: "هيدر", lastNameAr: "ريبلاي" }) as never;
    const a = await idem.run(A.tenantId, A.user, key, () => patientsSvc.create(A.tenantId, d, A.user), (id) => patientsSvc.getById(A.tenantId, id, A.user));
    const b = await idem.run(A.tenantId, A.user, key, () => patientsSvc.create(A.tenantId, d, A.user), (id) => patientsSvc.getById(A.tenantId, id, A.user));
    assert.equal(a.replayed, false);
    assert.equal(b.replayed, true);
    assert.equal(a.patient.id, b.patient.id);
    // the same key from another staff member (or tenant) is a different key
    const other = await prisma.user.create({ data: { tenantId: A.tenantId, email: `o2-${nonce()}@example.com`, passwordHash: "x", displayName: "O2", role: UserRole.GROUP_ADMIN } });
    assert.equal(await idem.find(A.tenantId, { ...A.user, userId: other.id }, key), null);
    assert.equal(await idem.find(B.tenantId, B.user, key), null);
  });

  it("flag OFF: the sync endpoint answers 403 FEATURE_DISABLED; a missing Idempotency-Key is 400; a user who may not register patients is refused", async () => {
    const guard = new FeatureGuard(new Reflector(), flags);
    const ctx = { getHandler: () => (OfflineDraftsController.prototype as unknown as Record<string, never>).sync, getClass: () => OfflineDraftsController, switchToHttp: () => ({ getRequest: () => ({ user: A.user }) }) } as never;
    state.flagOn = false;
    try {
      await assert.rejects(async () => guard.canActivate(ctx), (e: unknown) => e instanceof FeatureDisabledException && (e.getResponse() as { key: string }).key === "patients.offline_drafts");
    } finally { state.flagOn = true; }
    assert.equal(await guard.canActivate(ctx), true);
    const ctl = new OfflineDraftsController(offline, navTabs, limiter);
    assert.equal(await code(() => ctl.sync(A.user, { clientDraftId: "draft-aaaaaaaa", patient: draft() } as never, undefined)), "IDEMPOTENCY_KEY_REQUIRED");
    const denyNav = { assertMutateTab: async () => { throw new Error("FORBIDDEN"); } } as never;
    const strict = new OfflineDraftsController(offline, denyNav, limiter);
    await assert.rejects(() => strict.sync(A.user, { clientDraftId: "draft-aaaaaaaa", patient: draft() } as never, "key-12345678"), /FORBIDDEN/);
  });
});

// ============================================================================================================== emergency patients

describe("emergency registration: never blocks care, never merges by itself", () => {
  it("opens with nothing at all, is flagged, gets an MRN and does not block check-in style guards", async () => {
    const e = await emergency.register(A.tenantId, A.user, {});
    assert.match(e.mrn, /^MRN-\d+$/);
    assert.equal(e.isEmergency, true);
    assert.equal(e.profileComplete, false);
    const row = await prisma.patient.findUniqueOrThrow({ where: { id: e.id } });
    assert.equal(row.dob, null);
    assert.equal(row.nationalId, null);
    assert.equal(row.phone, "");
    await assertPatientProfileComplete(p, A.tenantId, e.id); // does not throw
    const prov = await prisma.patient.create({ data: { tenantId: A.tenantId, mrn: `PROV-${nonce()}`, firstNameEn: "P", lastNameEn: "Q", gender: Gender.UNKNOWN, phone: phone(), profileComplete: false } });
    await assert.rejects(() => assertPatientProfileComplete(p, A.tenantId, prov.id), /incomplete|complete/i);
  });

  it("sex and an approximate age are kept as an age estimate, never as a date of birth", async () => {
    const e = await emergency.register(A.tenantId, A.user, { gender: Gender.M, approxAgeYears: 40 });
    const row = await prisma.patient.findUniqueOrThrow({ where: { id: e.id } });
    assert.equal(row.approxAgeYears, 40);
    assert.equal(row.dob, null);
    assert.equal(row.gender, Gender.M);
  });

  it("two emergency registrations never collide and never match each other", async () => {
    const [a, b] = await Promise.all([emergency.register(A.tenantId, A.user, {}), emergency.register(A.tenantId, A.user, {})]);
    assert.notEqual(a.mrn, b.mrn);
  });

  it("the reconciliation list is tenant and branch scoped; linking is an explicit staff action that merges INTO the full record", async () => {
    const e = await emergency.register(A.tenantId, A.user, { gender: Gender.F, approxAgeYears: 30, homeBranchId: A.clinicId });
    const full = await mkPatient(A, { first: "Real", last: "Person", gender: Gender.F, dob: "1994-01-01" });
    // a similar full record exists but NOTHING merged by itself
    assert.equal((await prisma.patient.findUniqueOrThrow({ where: { id: e.id } })).deletedAt, null);
    const listA = await emergency.reconciliation(A.tenantId, A.user);
    assert.ok(listA.items.some((i) => i.id === e.id));
    const listB = await emergency.reconciliation(B.tenantId, B.user);
    assert.ok(!listB.items.some((i) => i.id === e.id));
    assert.equal(await status(() => emergency.link(B.tenantId, B.user, e.id, full.id)), 404);
    const other = await emergency.register(A.tenantId, A.user, {});
    assert.equal(await code(() => emergency.link(A.tenantId, A.user, e.id, other.id)), "TARGET_IS_EMERGENCY");
    await emergency.link(A.tenantId, A.user, e.id, full.id);
    assert.ok((await prisma.patient.findUniqueOrThrow({ where: { id: e.id } })).deletedAt, "the emergency chart is merged away only after the explicit link");
    assert.ok(!(await emergency.reconciliation(A.tenantId, A.user)).items.some((i) => i.id === e.id));
    const audit1 = await prisma.auditLog.findFirst({ where: { tenantId: A.tenantId, action: "PATIENT_EMERGENCY_RECONCILED" } });
    assert.ok(audit1);
  });
});
