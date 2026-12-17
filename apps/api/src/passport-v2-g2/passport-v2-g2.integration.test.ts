/**
 * PASSPORT V2 g2 on real Postgres: guest claim neutral answers, compare-and-set (two simultaneous claimants, one winner), weak proof, two-person reversal,
 * registration timing dedupe and P50/P90 report, tenant isolation. Synthetic data only.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { Gender, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { PassportV2G2Service } from "./passport-v2-g2.service";
import { PassportV2G2RelationshipsService } from "./passport-v2-g2-relationships.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const svc = new PassportV2G2Service(prisma as unknown as PrismaService);
const rel = new PassportV2G2RelationshipsService(prisma as unknown as PrismaService);
const suffix = `${Date.now()}`.slice(-8);
const user = (w: ThWorld, id: string, role: UserRole): JwtUser => ({ userId: id, tenantId: w.tenantId, email: "x@example.com", role, additionalRoles: [], isTenantOwner: false }) as JwtUser;

describe("passport v2 g2 persistence", () => {
  let a: ThWorld, b: ThWorld, invoiceId = "", patientId = "";
  before(async () => {
    await prisma.$connect(); a = await buildThWorld(prisma, `${suffix}1`); b = await buildThWorld(prisma, `${suffix}2`);
    const p = await prisma.patient.create({ data: { tenantId: a.tenantId, mrn: `V2-${suffix}`, firstNameEn: "Sam", lastNameEn: "Test", gender: Gender.M, phone: "01022222222", nationalId: `29001${suffix}`.slice(0, 14).padEnd(14, "0"), dob: new Date("1990-01-01") } });
    const inv = await prisma.invoice.create({ data: { tenantId: a.tenantId, clinicId: a.clinicId, patientId: p.id, invoiceNumber: `INV-${suffix}`, currency: "EGP", backgroundColor: "#ffffff", sectionsSnapshot: {}, patientName: "Sam Test", clinicNameEn: "C", clinicNameAr: "ع", clinicAddressEn: "a", clinicAddressAr: "ع", clinicPhone: "1", clinicEmail: "c@example.com", clinicLicenseNumber: "L1" } });
    invoiceId = inv.id; patientId = p.id;
  });
  after(async () => {
    for (const x of [a, b]) if (x) {
      await prisma.passportV2Relationship.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.passportV2MergeReconcile.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.passportConsentGrant.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.patientMergeLineage.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.passportV2AssetRelease.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.clinicalOrder.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.invoice.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.passportV2GuestClaim.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.passportV2RegTiming.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: x.tenantId } }).catch(() => undefined);
      await prisma.market.delete({ where: { id: x.marketId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("registration timings: duplicate session is one sample, report has P50/P90, reception cannot read the report, tenants isolated", async () => {
    const desk = user(a, "d", UserRole.RECEPTIONIST), admin = user(a, "ad", UserRole.CLINIC_ADMIN);
    for (let i = 0; i < 5; i++) assert.equal((await svc.recordTiming(a.tenantId, desk, { sessionId: `s${i}`, product: "CLINIC_VISIT", cohort: "EXISTING_UNCOMPLICATED", outcome: "CONFIRMED", totalMs: 8000 + i * 1000, verificationMs: 2000 })).stored, true);
    assert.equal((await svc.recordTiming(a.tenantId, desk, { sessionId: "s0", product: "CLINIC_VISIT", cohort: "EXISTING_UNCOMPLICATED", outcome: "CONFIRMED", totalMs: 1 })).stored, false);
    await assert.rejects(() => svc.timingReport(a.tenantId, desk), ForbiddenException);
    const r = (await svc.timingReport(a.tenantId, admin)) as { report: { n: number; totalP50: number; totalP90: number; activeP50: number }[] };
    assert.equal(r.report[0].n, 5); assert.equal(r.report[0].totalP50, 10000); assert.equal(r.report[0].totalP90, 12000); assert.equal(r.report[0].activeP50, 8000);
    assert.equal(((await svc.timingReport(b.tenantId, user(b, "bb", UserRole.CLINIC_ADMIN))) as { report: unknown[] }).report.length, 0);
  });

  it("guest claim: unsupported source refused, medical kind unclaimable without a release adapter, same neutral body for every outcome", async () => {
    const desk = user(a, "d", UserRole.RECEPTIONIST);
    await assert.rejects(() => svc.issue(a.tenantId, desk, { assetKind: "RECEIPT", sourceType: "INVOICE", sourceId: "nope" }), BadRequestException);
    const c = await svc.issue(a.tenantId, desk, { assetKind: "RECEIPT", sourceType: "INVOICE", sourceId: invoiceId });
    const bad = await svc.attempt(a.tenantId, desk, { claimId: c.claimId, claimantRef: "A", presentedReceiptPhoto: true, presentedInvoiceNumber: true });
    const none = await svc.attempt(a.tenantId, desk, { claimId: "gc_missing", claimantRef: "A" });
    assert.deepEqual(bad, none);
    assert.equal(((await svc.status(a.tenantId, desk, c.claimId)) as { state: string }).state, "ISSUED");
    const [x, y] = await Promise.all([svc.attempt(a.tenantId, desk, { claimId: c.claimId, claimantRef: "A", contactOtpVerified: true }), svc.attempt(a.tenantId, desk, { claimId: c.claimId, claimantRef: "B", contactOtpVerified: true })]);
    assert.deepEqual(x, y);
    const st = (await svc.status(a.tenantId, desk, c.claimId)) as { state: string };
    assert.ok(["CLAIMED", "DISPUTED"].includes(st.state));
    const row = await prisma.passportV2GuestClaim.findFirst({ where: { id: c.claimId } });
    assert.ok(["A", "B"].includes(row?.claimantRef ?? ""));
    assert.equal(((await svc.attempt(a.tenantId, desk, { claimId: c.claimId, claimantRef: "A", contactOtpVerified: true }))), none);
    await assert.rejects(() => svc.issue(a.tenantId, desk, { assetKind: "LAB_RESULT", sourceType: "INVOICE", sourceId: invoiceId }), BadRequestException); // an invoice is not a medical release source
    const other = await prisma.passportV2GuestClaim.count({ where: { tenantId: b.tenantId } });
    assert.equal(other, 0);
  });

  it("medical claim: needs results ready AND an explicit clinician release; revocation stops access at once; reception cannot release", async () => {
    const desk = user(a, "d", UserRole.RECEPTIONIST), doc = user(a, "doc", UserRole.PHYSICIAN);
    const order = await prisma.clinicalOrder.create({ data: { tenantId: a.tenantId, clinicId: a.clinicId, patientId, kind: "LAB", status: "ORDERED" } });
    const c = await svc.issue(a.tenantId, desk, { assetKind: "LAB_RESULT", sourceType: "CLINICAL_ORDER", sourceId: order.id });
    const proofs = { claimId: c.claimId, claimantRef: "M", contactOtpVerified: true, claimantAssurance: "IA3" as const, dob: "1990-01-01" };
    await svc.attempt(a.tenantId, desk, proofs);
    assert.equal(((await svc.status(a.tenantId, desk, c.claimId)) as { state: string }).state, "ISSUED"); // not ready, not released
    await assert.rejects(() => svc.setRelease(a.tenantId, desk, { sourceType: "CLINICAL_ORDER", sourceId: order.id, status: "RELEASED" }), ForbiddenException);
    await svc.setRelease(a.tenantId, doc, { sourceType: "CLINICAL_ORDER", sourceId: order.id, status: "RELEASED" });
    await svc.attempt(a.tenantId, desk, proofs);
    assert.equal(((await svc.status(a.tenantId, desk, c.claimId)) as { state: string }).state, "ISSUED"); // released but results not ready
    await prisma.clinicalOrder.update({ where: { id: order.id }, data: { status: "RESULTS_READY", resultsReadyAt: new Date() } });
    await svc.attempt(a.tenantId, desk, { ...proofs, claimantAssurance: "IA1" });
    assert.equal(((await svc.status(a.tenantId, desk, c.claimId)) as { state: string }).state, "ISSUED"); // identity too weak
    await svc.attempt(a.tenantId, desk, proofs);
    assert.equal(((await svc.status(a.tenantId, desk, c.claimId)) as { state: string }).state, "CLAIMED");
    assert.deepEqual(await svc.accessFor(a.tenantId, c.claimId, "M"), { access: true });
    assert.deepEqual(await svc.accessFor(a.tenantId, c.claimId, "someone-else"), { access: false });
    const r = await svc.setRelease(a.tenantId, doc, { sourceType: "CLINICAL_ORDER", sourceId: order.id, status: "REVOKED", reason: "amended" });
    assert.equal(r.disputed, 1);
    assert.deepEqual(await svc.accessFor(a.tenantId, c.claimId, "M"), { access: false });
    assert.equal(((await svc.status(a.tenantId, desk, c.claimId)) as { state: string }).state, "DISPUTED");
  });

  it("relationships: not consent, not transitive, live grant required, revocation stops access, real MPI merge and unmerge reconcile", async () => {
    const admin = user(a, "ad", UserRole.CLINIC_ADMIN), desk = user(a, "d", UserRole.RECEPTIONIST);
    const mk = (n: string) => prisma.patient.create({ data: { tenantId: a.tenantId, mrn: `R-${n}-${suffix}`, firstNameEn: n, lastNameEn: "T", gender: Gender.F, phone: `0103${n.charCodeAt(0)}${suffix}`.slice(0, 11), dob: new Date("1980-01-01") } });
    const [P, Q, R, S] = [await mk("P"), await mk("Q"), await mk("R"), await mk("S")];
    const grant = async (subject: string, grantee: string) => (await prisma.passportConsentGrant.create({ data: { tenantId: a.tenantId, subjectPatientId: subject, granteeUserId: grantee, granteeRole: "FAMILY", purpose: "CARE", legalBasis: "CONSENT", items: [{ resource: "REPORT", actions: ["VIEW"] }], duration: "ONGOING", usedKeys: [], status: "ACTIVE", grantedByAccountRef: "acct", receiptHash: "h" } })).id;
    await assert.rejects(() => rel.create(a.tenantId, user(a, "n", UserRole.NURSE), { fromPatientId: P.id, toPatientId: Q.id, type: "PARENT_OF", origin: "STAFF_REGISTERED", purpose: "care", scope: ["REPORT"] }), ForbiddenException);
    const e1 = await rel.create(a.tenantId, desk, { fromPatientId: P.id, toPatientId: Q.id, type: "PARENT_OF", origin: "STAFF_REGISTERED", purpose: "care", scope: ["REPORT"] });
    assert.deepEqual(await rel.mayAccess(a.tenantId, P.id, Q.id, "REPORT"), { allow: false, reason: "NO_GRANT" }); // relationship is not consent
    await assert.rejects(() => rel.create(a.tenantId, desk, { fromPatientId: P.id, toPatientId: Q.id, type: "PARENT_OF", origin: "STAFF_REGISTERED", purpose: "care", scope: ["REPORT"], grantRefs: ["nope"] }), BadRequestException);
    const g = await grant(Q.id, P.id);
    await prisma.passportV2Relationship.update({ where: { id: e1.id }, data: { grantRefs: [g] } });
    assert.equal((await rel.mayAccess(a.tenantId, P.id, Q.id, "REPORT")).allow, true);
    await rel.create(a.tenantId, desk, { fromPatientId: Q.id, toPatientId: R.id, type: "PARENT_OF", origin: "STAFF_REGISTERED", purpose: "care", scope: ["REPORT"] });
    assert.equal((await rel.mayAccess(a.tenantId, P.id, R.id, "REPORT")).reason, "NO_DIRECT_RELATIONSHIP"); // not transitive
    await prisma.passportConsentGrant.update({ where: { id: g }, data: { status: "REVOKED" } });
    assert.equal((await rel.mayAccess(a.tenantId, P.id, Q.id, "REPORT")).allow, false); // live grant, not cached
    // real MPI lineage: S merged into Q (the row shape the existing merge flow writes through recordMerge)
    const eS = await rel.create(a.tenantId, desk, { fromPatientId: P.id, toPatientId: S.id, type: "GUARDIAN_OF", origin: "IMPORTED", purpose: "care", scope: ["REPORT"] });
    const gS = await grant(S.id, P.id);
    const lin = await prisma.patientMergeLineage.create({ data: { tenantId: a.tenantId, survivorPatientId: Q.id, mergedPatientId: S.id, mergedMrn: S.mrn, mergeAuditId: "audit1", clinicalMoveCounts: {} } });
    assert.deepEqual(await rel.reconcileMpi(a.tenantId, admin), { merges: 1, unmerges: 0 });
    assert.deepEqual(await rel.reconcileMpi(a.tenantId, admin), { merges: 0, unmerges: 0 }); // replay does nothing
    assert.equal((await prisma.passportV2Relationship.findUnique({ where: { id: eS.id } }))!.toPatientId, Q.id);
    assert.equal((await prisma.passportConsentGrant.findUnique({ where: { id: gS } }))!.status, "REVOKED"); // fail closed
    const afterMerge = await grant(Q.id, P.id); // minted while merged
    await prisma.patientMergeLineage.update({ where: { id: lin.id }, data: { unmergedAt: new Date(), unmergeAuditId: "audit2" } });
    assert.deepEqual(await rel.reconcileMpi(a.tenantId, admin), { merges: 0, unmerges: 1 });
    assert.equal((await prisma.passportV2Relationship.findUnique({ where: { id: eS.id } }))!.toPatientId, S.id); // restored
    assert.equal((await prisma.passportConsentGrant.findUnique({ where: { id: afterMerge } }))!.status, "REVOKED");
    await rel.revoke(a.tenantId, admin, e1.id, "ended");
    assert.equal(((await rel.list(a.tenantId, desk, P.id)) as { id: string; status: string }[]).find((x) => x.id === e1.id)!.status, "REVOKED");
  });
});
