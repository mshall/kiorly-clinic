/**
 * PASSPORT_SCALE_01 ps-02, real Postgres. Claim of an existing profile: neutral response identical for every outcome, masked confirmation only for the
 * claimant, affirmative link, wrong identity, phone-only, competing claims, duplicate files, sensitive (minor) record, throttling, two-person review and restore,
 * dispute/freeze/unlink with revocation orders, recovery (reassigned SIM, cooling period, owner cancel, freeze, deceased) and tenant isolation.
 * Synthetic data only; nothing is sent anywhere. Raw national ids are asserted absent from every stored claim row and event.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { Gender, UserRole } from "@prisma/client";
import { generateKupid } from "@kiorly/patient-identity";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { PassportIdentityService } from "./passport-identity.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const svc = new PassportIdentityService(prisma as unknown as PrismaService);
const suffix = `${Date.now()}`.slice(-8);
const NID = (n: number) => `2900101${String(1_000_000 + n).slice(1)}`.padEnd(14, "0").slice(0, 14);
let kn = 0;
const person = () => generateKupid(() => Buffer.alloc(16, ++kn));
const user = (w: ThWorld, id: string, role: UserRole = UserRole.CLINIC_ADMIN): JwtUser => ({ userId: id, tenantId: w.tenantId, email: "x@example.com", role, additionalRoles: [], isTenantOwner: false }) as JwtUser;
const desk = (w: ThWorld) => user(w, "desk-1", UserRole.RECEPTIONIST);
const rev1 = (w: ThWorld) => user(w, "reviewer-1");
const rev2 = (w: ThWorld) => user(w, "reviewer-2");
const present = (o: { localNumber?: string; nationalId?: string; mobile?: string; dob?: string }) => o;

describe("ps-02 Passport identity: claim and recovery", () => {
  let a: ThWorld, b: ThWorld;
  const mk = (w: ThWorld, mrn: string, nid: string | null, phone: string, dob: string, extra: { first?: string } = {}) =>
    prisma.patient.create({ data: { tenantId: w.tenantId, mrn, firstNameEn: extra.first ?? "Ahmed", lastNameEn: "Test", gender: Gender.M, phone, nationalId: nid, dob: new Date(dob) } });
  before(async () => { await prisma.$connect(); a = await buildThWorld(prisma, `${suffix}1`); b = await buildThWorld(prisma, `${suffix}2`); });
  after(async () => {
    for (const x of [a, b]) if (x) {
      for (const t of ["passportClaimEvent", "passportClaim", "passportRecoveryCase", "passportAccountSecurity"] as const) await (prisma as never as Record<string, { deleteMany: (q: unknown) => Promise<unknown> }>)[t].deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: x.tenantId } }).catch(() => undefined);
      await prisma.market.delete({ where: { id: x.marketId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("answers the same neutral body for a correct claim, a wrong identity and a missing record, and never stores raw factors", async () => {
    const p = await mk(a, `A-100-${suffix}`, NID(1), "01011111111", "1990-01-01");
    const ok = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: person(), claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ nationalId: NID(1), dob: "1990-01-01" }) });
    const wrong = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: person(), claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ nationalId: NID(999), dob: "2000-01-01" }) });
    const none = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: person(), claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({}) });
    for (const r of [ok, wrong, none]) assert.deepEqual({ received: r.received, message: r.message }, { received: true, message: "CLAIM_RECEIVED" });
    const rows = await prisma.passportClaim.findMany({ where: { tenantId: a.tenantId } });
    assert.equal(rows.find((r) => r.id === ok.claimId)!.status, "CONFIRMABLE");
    assert.equal(rows.find((r) => r.id === ok.claimId)!.patientId, p.id);
    assert.equal(rows.find((r) => r.id === wrong.claimId)!.status, "REJECTED");
    assert.equal(rows.find((r) => r.id === none.claimId)!.status, "REJECTED");
    const everything = JSON.stringify([rows, await prisma.passportClaimEvent.findMany({ where: { tenantId: a.tenantId } })]);
    assert.ok(!everything.includes(NID(1)) && !everything.includes("01011111111") && !everything.includes("1990-01-01"));
  });

  it("masked confirmation only for the claimant; only an affirmative answer links; nothing activates", async () => {
    await mk(a, `A-101-${suffix}`, NID(2), "01022222222", "1991-02-02", { first: "Omar" });
    const me = person(), other = person();
    const { claimId } = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: me, claimantAssurance: "IA3", method: "RECEPTION_CODE", possessionVerified: true, presented: present({ nationalId: NID(2), dob: "1991-02-02" }) });
    await assert.rejects(svc.getConfirmation(a.tenantId, desk(a), claimId, other), NotFoundException);
    const c = await svc.getConfirmation(a.tenantId, desk(a), claimId, me);
    assert.match(String(c.maskedName), /^O\*+ T\*+$/);
    assert.ok(!JSON.stringify(c).includes(NID(2)));
    const declined = await svc.confirmClaim(a.tenantId, desk(a), claimId, me, false);
    assert.deepEqual(declined, { linked: false, status: "WITHDRAWN" });
    const { claimId: c2 } = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: me, claimantAssurance: "IA3", method: "RECEPTION_CODE", possessionVerified: true, presented: present({ nationalId: NID(2), dob: "1991-02-02" }) });
    assert.deepEqual(await svc.confirmClaim(a.tenantId, desk(a), c2, me, true), { linked: true, status: "LINKED" });
  });

  it("phone alone never links, and low assurance needs assurance first", async () => {
    await mk(a, `A-102-${suffix}`, NID(3), "01033333333", "1985-03-03");
    const r1 = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: person(), claimantAssurance: "IA3", method: "PORTAL_REQUEST", possessionVerified: true, presented: present({ mobile: "01033333333" }) });
    assert.equal((await prisma.passportClaim.findUnique({ where: { id: r1.claimId } }))!.status, "REJECTED");
    const r2 = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: person(), claimantAssurance: "IA1", method: "PORTAL_REQUEST", possessionVerified: true, presented: present({ nationalId: NID(3), dob: "1985-03-03" }) });
    assert.equal((await prisma.passportClaim.findUnique({ where: { id: r2.claimId } }))!.status, "NEEDS_ASSURANCE");
  });

  it("competing claims on one record both go to restricted review, the review cannot approve them, and the owner gets a safe-channel intent", async () => {
    await mk(a, `A-103-${suffix}`, NID(4), "01044444444", "1980-04-04");
    const first = person(), second = person();
    const c1 = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: first, claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ nationalId: NID(4), dob: "1980-04-04" }) });
    assert.equal((await prisma.passportClaim.findUnique({ where: { id: c1.claimId } }))!.status, "CONFIRMABLE");
    const c2 = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: second, claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ nationalId: NID(4), dob: "1980-04-04" }) });
    const s1 = await prisma.passportClaim.findUnique({ where: { id: c1.claimId } }), s2 = await prisma.passportClaim.findUnique({ where: { id: c2.claimId } });
    assert.deepEqual([s1!.status, s2!.status, s1!.reviewReason, s2!.reviewReason], ["UNDER_REVIEW", "UNDER_REVIEW", "COMPETING_CLAIM", "COMPETING_CLAIM"]);
    const notify = await prisma.passportClaimEvent.findMany({ where: { tenantId: a.tenantId, kind: "NOTIFY_INTENT" } });
    assert.ok(notify.some((n) => (n.detail as { template?: string }).template === "CLAIM_COMPETING" && (n.detail as { containsPhi?: boolean }).containsPhi === false));
    assert.deepEqual(await svc.reviewClaim(a.tenantId, rev1(a), c1.claimId, true), { pending: true, status: "UNDER_REVIEW" });
    await assert.rejects(svc.reviewClaim(a.tenantId, rev1(a), c1.claimId, true), ConflictException);
    assert.deepEqual(await svc.reviewClaim(a.tenantId, rev2(a), c1.claimId, true), { pending: false, status: "REJECTED" });
    await assert.rejects(svc.reviewClaim(a.tenantId, desk(a), c2.claimId, true), ForbiddenException);
  });

  it("duplicate files and a minor's record go to restricted review", async () => {
    // the database allows one national id per tenant, so duplicate files are two records without an id sharing mobile and birth date
    await mk(a, `A-104-${suffix}`, null, "01055555555", "1975-05-05");
    await mk(a, `A-105-${suffix}`, null, "01055555555", "1975-05-05");
    const d = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: person(), claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ mobile: "01055555555", dob: "1975-05-05" }) });
    const dr = (await prisma.passportClaim.findUnique({ where: { id: d.claimId } }))!;
    assert.equal(dr.status, "UNDER_REVIEW");
    assert.ok(["DUPLICATE_FILES", "WEAK_MATCH"].includes(dr.reviewReason ?? ""));
    const year = new Date().getUTCFullYear() - 8;
    await mk(a, `A-106-${suffix}`, NID(6), "01077777777", `${year}-06-06`);
    const m = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: person(), claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ nationalId: NID(6), dob: `${year}-06-06` }) });
    assert.equal((await prisma.passportClaim.findUnique({ where: { id: m.claimId } }))!.reviewReason, "SENSITIVE_RECORD_NEEDS_DOCUMENT");
  });

  it("dispute, freeze and unlink record a revocation order for every surface; restore needs two different reviewers", async () => {
    await mk(a, `A-107-${suffix}`, NID(7), "01088888888", "1970-07-07");
    const me = person();
    const { claimId } = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: me, claimantAssurance: "IA3", method: "VISIT_QR", possessionVerified: true, presented: present({ nationalId: NID(7), dob: "1970-07-07" }) });
    await svc.confirmClaim(a.tenantId, desk(a), claimId, me, true);
    const f = await svc.restrictClaim(a.tenantId, rev1(a), claimId, "freeze");
    assert.deepEqual(f, { status: "FROZEN", revoked: ["SESSIONS", "SHARES", "DOWNLOADS", "CACHES", "EXPORTS", "BACKGROUND_JOBS"] });
    assert.deepEqual(await svc.restoreClaim(a.tenantId, rev1(a), claimId), { pending: true, status: "FROZEN" });
    assert.deepEqual(await svc.restoreClaim(a.tenantId, rev2(a), claimId), { pending: false, status: "LINKED" });
    assert.equal((await svc.restrictClaim(a.tenantId, rev1(a), claimId, "unlink")).status, "UNLINKED");
    const h = await svc.claimHistory(a.tenantId, rev1(a), claimId);
    assert.equal(h.events.filter((e) => e.kind === "REVOCATION_ORDER").length, 2);
    await assert.rejects(svc.restrictClaim(a.tenantId, desk(a), claimId, "freeze"), ForbiddenException);
  });

  it("throttles the sixth attempt in the window and still answers the neutral body", async () => {
    const me = person();
    const out = [];
    for (let i = 0; i < 7; i++) out.push(await svc.submitClaim(a.tenantId, desk(a), { claimantRef: me, claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ nationalId: NID(900 + i) }) }));
    assert.ok(out.every((o) => o.message === "CLAIM_RECEIVED"));
    assert.equal((await prisma.passportClaim.findUnique({ where: { id: out[6]!.claimId } }))!.status, "THROTTLED");
  });

  it("tenant isolation: another organisation can neither find the record nor read the claim", async () => {
    await mk(a, `A-108-${suffix}`, NID(8), "01099999999", "1960-08-08");
    const { claimId } = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: person(), claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ nationalId: NID(8), dob: "1960-08-08" }) });
    const cross = await svc.submitClaim(b.tenantId, desk(b), { claimantRef: person(), claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ nationalId: NID(8), dob: "1960-08-08" }) });
    assert.equal((await prisma.passportClaim.findUnique({ where: { id: cross.claimId } }))!.status, "REJECTED");
    await assert.rejects(svc.claimHistory(b.tenantId, rev1(b), claimId), NotFoundException);
  });

  it("recovery: a reassigned SIM cannot take over; a contact change cools for 72 hours, blocks sharing, notifies the old contact and can be cancelled", async () => {
    const acc = person();
    const weak = await svc.openCase(a.tenantId, desk(a), { accountRef: acc, kind: "REASSIGNED_SIM" });
    assert.equal((await svc.verifyCase(a.tenantId, desk(a), weak.caseId, { evidenceAssurance: "IA1", independentOfContact: true, newContact: "+201000000001" })).status, "DENIED");
    const own = await svc.openCase(a.tenantId, desk(a), { accountRef: acc, kind: "CHANGED_PHONE" });
    const same = await svc.verifyCase(a.tenantId, desk(a), own.caseId, { evidenceAssurance: "IA4", independentOfContact: false, newContact: "+201000000001" });
    assert.equal(same.status, "DENIED");
    const c = await svc.openCase(a.tenantId, desk(a), { accountRef: acc, kind: "CHANGED_PHONE" });
    const t0 = new Date();
    const v = await svc.verifyCase(a.tenantId, desk(a), c.caseId, { evidenceAssurance: "IA3", independentOfContact: true, newContact: "+201000000002" }, t0);
    assert.equal(v.status, "COOLING");
    assert.equal(v.noticeToOldContact, true);
    assert.equal(Math.round((new Date(v.coolingEndsAt!).getTime() - t0.getTime()) / 3_600_000), 72);
    await assert.rejects(svc.assertMayShare(a.tenantId, acc, new Date(t0.getTime() + 3_600_000)), ConflictException);
    await assert.rejects(svc.finishCooling(a.tenantId, rev1(a), c.caseId, new Date(t0.getTime() + 3_600_000)), ConflictException);
    assert.equal((await svc.cancelCooling(a.tenantId, desk(a), c.caseId)).status, "DENIED");
    await svc.assertMayShare(a.tenantId, acc, new Date(t0.getTime() + 7_200_000));
    const c3 = await svc.openCase(a.tenantId, desk(a), { accountRef: acc, kind: "CHANGED_PHONE" });
    await svc.verifyCase(a.tenantId, desk(a), c3.caseId, { evidenceAssurance: "IA3", independentOfContact: true, newContact: "+201000000003" }, t0);
    assert.equal((await svc.finishCooling(a.tenantId, rev1(a), c3.caseId, new Date(t0.getTime() + 73 * 3_600_000))).status, "COMPLETED");
    const stored = JSON.stringify(await prisma.passportRecoveryCase.findMany({ where: { tenantId: a.tenantId } }));
    assert.ok(!stored.includes("+201000000003"), "new contact is kept only as a keyed hash");
  });

  it("recovery: a frozen account refuses sharing, unfreezing needs a completed case; deceased requests never transfer access", async () => {
    const acc = person();
    await svc.freezeAccount(a.tenantId, rev1(a), { accountRef: acc });
    await assert.rejects(svc.assertMayShare(a.tenantId, acc), ConflictException);
    await assert.rejects(svc.unfreezeAccount(a.tenantId, rev1(a), { accountRef: acc, caseId: "none" }), ConflictException);
    const r = await svc.openCase(a.tenantId, desk(a), { accountRef: acc, kind: "DUPLICATE_ACCOUNT" });
    await svc.verifyCase(a.tenantId, desk(a), r.caseId, { evidenceAssurance: "IA3", independentOfContact: true });
    await svc.unfreezeAccount(a.tenantId, rev1(a), { accountRef: acc, caseId: r.caseId });
    await svc.assertMayShare(a.tenantId, acc);
    const d = await svc.openCase(a.tenantId, desk(a), { accountRef: acc, kind: "DECEASED_REQUEST" });
    assert.equal(d.status, "ESCALATED");
    await assert.rejects(svc.verifyCase(a.tenantId, desk(a), d.caseId, { evidenceAssurance: "IA4", independentOfContact: true }), ConflictException);
    assert.deepEqual(await svc.resolveRestricted(a.tenantId, rev1(a), d.caseId, true), { pending: true, status: "ESCALATED" });
    const out = await svc.resolveRestricted(a.tenantId, rev2(a), d.caseId, true);
    assert.equal(out.status, "DENIED");
    assert.ok(out.notes!.includes("closed_without_transfer"));
  });
  it("F-01: a national id alone never reveals masked details; a second matching factor does", async () => {
    await mk(a, `A-F01a-${suffix}`, NID(31), "01031313131", "1985-05-05");
    await mk(a, `A-F01b-${suffix}`, NID(33), "01033333333", "1985-05-05");
    await mk(a, `A-F01c-${suffix}`, NID(34), "01034343434", "1985-05-05");
    const solo = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: person(), claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ nationalId: NID(31) }) });
    const wrongSecond = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: person(), claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ nationalId: NID(33), dob: "1999-09-09" }) });
    const both = await svc.submitClaim(a.tenantId, desk(a), { claimantRef: person(), claimantAssurance: "IA3", method: "INVITATION", possessionVerified: true, presented: present({ nationalId: NID(34), dob: "1985-05-05" }) });
    for (const r of [solo, wrongSecond]) {
      const row = await prisma.passportClaim.findUniqueOrThrow({ where: { id: r.claimId } });
      assert.equal(row.status, "UNDER_REVIEW");
      await assert.rejects(svc.getConfirmation(a.tenantId, desk(a), r.claimId, row.claimantRef), /not found/i);
    }
    const ok = await prisma.passportClaim.findUniqueOrThrow({ where: { id: both.claimId } });
    assert.equal(ok.status, "CONFIRMABLE");
    const c = (await svc.getConfirmation(a.tenantId, desk(a), both.claimId, ok.claimantRef)) as { maskedName: string };
    assert.ok(c.maskedName);
  });

  it("F-02: a retried submit with the same idempotency key returns the first claim and stores one", async () => {
    await mk(a, `A-F02-${suffix}`, NID(32), "01032323232", "1980-02-02");
    const who = person();
    const dto = { claimantRef: who, claimantAssurance: "IA3" as const, method: "INVITATION" as const, possessionVerified: true, idempotencyKey: `retry-key-${suffix}`, presented: present({ nationalId: NID(32), dob: "1980-02-02" }) };
    const first = await svc.submitClaim(a.tenantId, desk(a), dto);
    const retry = await svc.submitClaim(a.tenantId, desk(a), dto);
    const [par1, par2] = await Promise.all([svc.submitClaim(a.tenantId, desk(a), { ...dto, idempotencyKey: `par-key-${suffix}` }), svc.submitClaim(a.tenantId, desk(a), { ...dto, idempotencyKey: `par-key-${suffix}` })]);
    assert.equal(retry.claimId, first.claimId);
    assert.equal(par1.claimId, par2.claimId);
    assert.equal(await prisma.passportClaim.count({ where: { tenantId: a.tenantId, claimantRef: who } }), 2);
    await assert.rejects(svc.submitClaim(a.tenantId, desk(a), { ...dto, claimantRef: person() }), /IDEMPOTENCY_KEY_REUSED/);
    const noKey = { ...dto, idempotencyKey: undefined };
    const x = await svc.submitClaim(a.tenantId, desk(a), noKey);
    const y = await svc.submitClaim(a.tenantId, desk(a), noKey);
    assert.notEqual(x.claimId, y.claimId);
  });
});
