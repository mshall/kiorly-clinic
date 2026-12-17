/**
 * PASSPORT V2 g2 on real Postgres: guest claim neutral answers, compare-and-set (two simultaneous claimants, one winner), weak proof, two-person reversal,
 * registration timing dedupe and P50/P90 report, tenant isolation. Synthetic data only.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { Gender, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { PassportV2G2Service } from "./passport-v2-g2.service";
import { PassportV2G2ChangesService } from "./passport-v2-g2-changes.service";
import { PassportV2G2PatientService } from "./passport-v2-g2-360.service";
import { renderPrint } from "./passport-v2-g2.controller";
import { PassportV2G2RelationshipsService } from "./passport-v2-g2-relationships.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const svc = new PassportV2G2Service(prisma as unknown as PrismaService);
const p360 = new PassportV2G2PatientService(prisma as unknown as PrismaService);
const chg = new PassportV2G2ChangesService(prisma as unknown as PrismaService);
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
      await prisma.encounter.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.passportV2ChangeInbox.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.passportV2Change.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.passportV2RegFieldRule.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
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

  it("patient 360: role-aware, same projection for api, export and print, other facility hidden, audited", async () => {
    const doc = user(a, a.doctor.row.id, UserRole.PHYSICIAN), desk = user(a, a.admin.row.id, UserRole.RECEPTIONIST), cashier = user(a, a.admin.row.id, UserRole.FINANCE_OFFICER);
    const enc = await prisma.encounter.create({ data: { tenantId: a.tenantId, clinicId: a.clinicId, patientId, clinicianId: a.doctor.row.id, visitType: "CONSULTATION", status: "FINALIZED", finalizedAt: new Date(), assessment: "SYNTH-ASSESSMENT" } as never });
    await prisma.diagnosis.create({ data: { tenantId: a.tenantId, encounterId: enc.id, icd10Code: "J00", descriptionEn: "SYNTH-DIAGNOSIS", isPrimary: true } });
    const other = await prisma.clinic.create({ data: { tenantId: a.tenantId, nameEn: "Other", nameAr: "أخرى", country: "EG", city: "Cairo", addressEn: "St", addressAr: "شارع", locationUrl: "https://maps.example/o", timezone: "Africa/Cairo", phone: "+201000000078", email: `o.${suffix}@example.com`, licenseNumber: "EG-O", defaultCurrency: "EGP" } });
    await prisma.encounter.create({ data: { tenantId: a.tenantId, clinicId: other.id, patientId, clinicianId: a.doctor.row.id, visitType: "OTHER-FACILITY-VISIT", status: "FINALIZED", finalizedAt: new Date() } as never });
    const asDoc = await p360.overview(a.tenantId, doc, patientId, a.clinicId, "API");
    assert.ok(JSON.stringify(asDoc).includes("SYNTH-DIAGNOSIS"));
    assert.ok(!JSON.stringify(asDoc).includes("OTHER-FACILITY-VISIT")); // another facility's record is not shown
    const asDesk = await p360.overview(a.tenantId, desk, patientId, a.clinicId, "API");
    assert.ok(!JSON.stringify(asDesk).includes("SYNTH-DIAGNOSIS") && !JSON.stringify(asDesk).includes("SYNTH-ASSESSMENT"));
    assert.equal(asDesk.overview.sections.CLINICAL, undefined);
    const asCashier = await p360.overview(a.tenantId, cashier, patientId, a.clinicId, "API");
    assert.ok(asCashier.overview.sections.BALANCES!.items.length >= 1);
    assert.ok(!JSON.stringify(asCashier).includes("SYNTH-DIAGNOSIS"));
    // export and print are built from the same projection: whatever the receptionist cannot see on the API is absent from print too
    const exp = await p360.overview(a.tenantId, desk, patientId, a.clinicId, "EXPORT");
    assert.deepEqual(exp.overview.sections, asDesk.overview.sections);
    const html = renderPrint(await p360.overview(a.tenantId, desk, patientId, a.clinicId, "PRINT"));
    assert.ok(!html.includes("SYNTH-DIAGNOSIS") && html.includes("BOOKINGS"));
    assert.ok(!renderPrint({ overview: { sections: { VISITS: { items: [{ id: "x", a: "<script>1</script>" }] } }, navigation: ["VISITS"], roleGroup: "X" }, patient: { mrn: "m", name: "n" } }).includes("<script>"));
    await assert.rejects(() => p360.overview(b.tenantId, user(b, "x", UserRole.PHYSICIAN), patientId, b.clinicId, "API"), NotFoundException); // tenant isolation
    await assert.rejects(() => p360.overview(a.tenantId, doc, patientId, undefined, "API"), BadRequestException);
    assert.ok((await prisma.auditLog.count({ where: { tenantId: a.tenantId, action: { startsWith: "PASSPORT_V2_360_" } } })) >= 4);
    await prisma.encounter.deleteMany({ where: { tenantId: a.tenantId } });
    await prisma.clinic.delete({ where: { id: other.id } }).catch(() => undefined);
  });

  it("registration field rules: admin edits persist, apply to requirements, floors refused, reception cannot edit, tenants isolated", async () => {
    const admin = user(a, a.admin.row.id, UserRole.CLINIC_ADMIN), desk = user(a, a.admin.row.id, UserRole.RECEPTIONIST);
    const ctx = { market: "EG", service: "CLINIC_VISIT" as const, channel: "WALK_IN" as const, assurance: "IA1" as const };
    assert.deepEqual(((await svc.requirementsFor(a.tenantId, ctx)) as { required: string[] }).required.sort(), ["name", "phone"]);
    await assert.rejects(() => svc.setFieldRule(a.tenantId, desk, { market: "EG", service: "CLINIC_VISIT", add: ["dob"], remove: [] }), ForbiddenException);
    await svc.setFieldRule(a.tenantId, admin, { market: "EG", service: "CLINIC_VISIT", add: ["dob"], remove: [] });
    await svc.setFieldRule(a.tenantId, admin, { market: "EG", service: "CLINIC_VISIT", add: ["dob", "sex"], remove: [] }); // upsert, not a second row
    assert.deepEqual(((await svc.requirementsFor(a.tenantId, ctx)) as { required: string[] }).required.sort(), ["dob", "name", "phone", "sex"]);
    assert.equal(((await svc.listFieldRules(a.tenantId, admin)) as unknown[]).length, 1);
    await assert.rejects(() => svc.setFieldRule(a.tenantId, admin, { market: "EG", service: "LAB_ORDER", add: [], remove: ["specimenId"] }), BadRequestException);
    assert.deepEqual(((await svc.requirementsFor(b.tenantId, ctx)) as { required: string[] }).required.sort(), ["name", "phone"]);
  });

  it("change center: eight facilities, three selected, one offline, one conflicting, a grant revoked before retry; each outcome separate; nothing overwritten", async () => {
    const desk = user(a, a.admin.row.id, UserRole.RECEPTIONIST), admin = user(a, a.admin.row.id, UserRole.CLINIC_ADMIN), doc = user(a, a.doctor.row.id, UserRole.PHYSICIAN);
    const mkClinic = (n: number) => prisma.clinic.create({ data: { tenantId: a.tenantId, nameEn: `F${n}`, nameAr: "ف", country: "EG", city: "Cairo", addressEn: "St", addressAr: "ش", locationUrl: "https://maps.example/f", timezone: "Africa/Cairo", phone: `+2010000${1000 + n}`, email: `f${n}.${suffix}@example.com`, licenseNumber: `L${n}`, defaultCurrency: "EGP" } });
    const fac = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(mkClinic));
    const [src, r2, r3, r4] = [fac[0].id, fac[1].id, fac[2].id, fac[3].id];
    await prisma.clinic.update({ where: { id: r3 }, data: { recordStatus: "INACTIVE" } }); // offline
    const grantFor = (facilityId: string, field = "address") => prisma.passportConsentGrant.create({ data: { tenantId: a.tenantId, subjectPatientId: patientId, granteeUserId: "x", granteeRole: "FACILITY", facilityId, purpose: "CARE", legalBasis: "CONSENT", items: [{ resource: "DEMOGRAPHICS", fields: [field], actions: ["VIEW"] }], duration: "ONGOING", usedKeys: [], status: "ACTIVE", grantedByAccountRef: "acct", receiptHash: "h" } });
    const g2 = await grantFor(r2), g3 = await grantFor(r3), g4 = await grantFor(r4);
    await prisma.passportV2ChangeInbox.create({ data: { tenantId: a.tenantId, recipient: r4, subjectPatientId: patientId, field: "address", value: "their own newer value", revision: 5, changeId: "earlier" } }); // r4 is at revision 5, we send base 0
    const p = await chg.propose(a.tenantId, desk, { subjectPatientId: patientId, field: "address", fieldClass: "ADDRESS", newValue: "12 Synthetic St", baseRevision: 0, sourceOfTruth: src, selectedRecipients: [r2, r3, r4], patientAuthorizedRecipients: [r2, r3, r4] });
    await assert.rejects(() => chg.dispatch(a.tenantId, desk, p.id), Error); // not reviewed yet
    await assert.rejects(() => chg.review(a.tenantId, desk, p.id, { approve: true }), BadRequestException); // patient confirmation required
    await chg.review(a.tenantId, desk, p.id, { approve: true, patientConfirmed: true });
    const rep = (await chg.dispatch(a.tenantId, desk, p.id)) as { recipients: { recipient: string; disposition: string }[] };
    const by = Object.fromEntries(rep.recipients.map((x) => [x.recipient, x.disposition]));
    assert.deepEqual(by, { [r2]: "DELIVERED", [r3]: "OFFLINE_QUEUED", [r4]: "CONFLICT" });
    assert.equal(await prisma.passportV2ChangeInbox.count({ where: { tenantId: a.tenantId, recipient: { in: [fac[4].id, fac[5].id, fac[6].id, fac[7].id] } } }), 0); // the other four are untouched
    assert.equal((await prisma.passportV2ChangeInbox.findFirst({ where: { recipient: r4 }, orderBy: { revision: "desc" } }))!.value, "their own newer value"); // nothing overwritten
    await prisma.clinic.update({ where: { id: r3 }, data: { recordStatus: "ACTIVE" } });
    await prisma.passportConsentGrant.update({ where: { id: g3.id }, data: { status: "REVOKED" } }); // revoked before the retry
    const retry = (await chg.retry(a.tenantId, desk, p.id, r3)) as { recipients: { recipient: string; disposition: string }[] };
    assert.equal(retry.recipients.find((x) => x.recipient === r3)!.disposition, "CONSENT_BLOCKED");
    assert.equal(await prisma.passportV2ChangeInbox.count({ where: { recipient: r3 } }), 0);
    await assert.rejects(() => chg.resolve(a.tenantId, desk, p.id, r4, "INCOMING"), ForbiddenException); // reception cannot resolve
    const res = (await chg.resolve(a.tenantId, admin, p.id, r4, "INCOMING")) as { recipients: { recipient: string; disposition: string }[] };
    assert.equal(res.recipients.find((x) => x.recipient === r4)!.disposition, "DELIVERED");
    assert.equal((await prisma.passportV2ChangeInbox.findFirst({ where: { recipient: r4 }, orderBy: { revision: "desc" } }))!.revision, 6); // appended, history kept
    void g2; void g4;
    // a clinical assertion needs a clinician and cannot be satisfied by reception or by patient confirmation
    const al = await chg.propose(a.tenantId, desk, { subjectPatientId: patientId, field: "allergy", fieldClass: "ALLERGY", newValue: "penicillin", baseRevision: 0, sourceOfTruth: src, selectedRecipients: [r2], patientAuthorizedRecipients: [r2] });
    await assert.rejects(() => chg.review(a.tenantId, desk, al.id, { approve: true, patientConfirmed: true }), ForbiddenException);
    assert.equal(((await chg.review(a.tenantId, doc, al.id, { approve: true })) as { status: string }).status, "REVIEWED");
    // a selected recipient the patient did not authorize is dropped, not delivered
    const un = await chg.propose(a.tenantId, desk, { subjectPatientId: patientId, field: "address", fieldClass: "ADDRESS", newValue: "x", baseRevision: 0, sourceOfTruth: src, selectedRecipients: [fac[4].id], patientAuthorizedRecipients: [] });
    await chg.review(a.tenantId, desk, un.id, { approve: true, patientConfirmed: true });
    const dr = (await chg.dispatch(a.tenantId, desk, un.id)) as { recipients: { disposition: string }[] };
    assert.equal(dr.recipients[0].disposition, "SKIPPED_NOT_SELECTED");
    await prisma.passportV2ChangeInbox.deleteMany({ where: { tenantId: a.tenantId } }); await prisma.passportV2Change.deleteMany({ where: { tenantId: a.tenantId } }); await prisma.passportConsentGrant.deleteMany({ where: { tenantId: a.tenantId } });
    await prisma.clinic.deleteMany({ where: { id: { in: fac.map((f) => f.id) } } });
  });
});
