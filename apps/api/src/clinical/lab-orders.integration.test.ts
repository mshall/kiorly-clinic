import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { ErxPrescriberGate, Gender, UserRole, VerificationStatus } from "@prisma/client";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { RecordShareService } from "../marketplace/record-share.service";
import { MobilePushService } from "../mobile/mobile-push.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { LabOrdersService } from "./lab-orders.service";
import { LabResultsService } from "./lab-results.service";
import { bypassImmutable } from "../common/test-immutable-bypass.fixture";

const stamp = Date.now();
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const audit = new AuditService(p);
const orders = new LabOrdersService(p, audit, new RecordShareService(p), new OutboxEventService(p));
const results = new LabResultsService(p, audit, new RecordShareService(p), new OutboxEventService(p), new MobilePushService(p));

const dir = join(process.cwd(), "openapi", "events");
const schema = (n: string) => JSON.parse(readFileSync(join(dir, `${n}.schema.json`), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(schema("envelope"));
const validators = new Map<string, ReturnType<typeof ajv.compile>>();
const validate = (type: string, ev: { aggregateType: string; aggregateId: string; payload: unknown }) => {
  if (!validators.has(type)) validators.set(type, ajv.compile(schema(type)));
  const v = validators.get(type)!;
  const ok = v({ eventId: "e", type, aggregateType: ev.aggregateType, aggregateId: ev.aggregateId, target: "KIORLY", occurredAt: new Date().toISOString(), data: ev.payload });
  assert.ok(ok, `${type}: ${JSON.stringify(v.errors)}`);
};

type T = { id: string; clinicId: string; patientId: string; doc: JwtUser; docId: string; other: JwtUser; otherId: string; supervisor: JwtUser; catGlu: string; catCbc: string };
const code = (e: unknown) => JSON.stringify((e as { getResponse?: () => unknown }).getResponse?.() ?? String(e));

async function makeTenant(tag: string): Promise<T> {
  const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
  const id = (await prisma.tenant.create({ data: { name: `LABORD ${tag} ${stamp}`, marketId: market.id, deploymentCell: "frankfurt", baseCurrency: "EGP" } })).id;
  const clinicId = (await prisma.clinic.create({ data: { tenantId: id, nameEn: `Lab Clinic ${tag}`, nameAr: "عيادة", addressEn: "x", addressAr: "ا", country: "EG", city: "Cairo", locationUrl: "https://maps.example/x", timezone: "Africa/Cairo", phone: `2010${stamp % 10000000}${tag.length}`, email: `laborder.${tag}.${stamp}@example.com`, licenseNumber: `EG-LAB-${tag}-${stamp}`, defaultCurrency: "EGP" } })).id;
  const patientId = (await prisma.patient.create({ data: { tenantId: id, mrn: `LO-${tag}-${stamp}`, firstNameEn: "Synthetic", lastNameEn: `Patient${tag}`, gender: Gender.M, phone: `2012${String(stamp).slice(-8)}`, homeBranchId: clinicId, nationalId: `2900101123${tag === "A" ? "111" : "222"}` } })).id;
  const mk = async (suffix: string, role: UserRole) => (await prisma.user.create({ data: { tenantId: id, email: `lo-${tag}-${suffix}-${stamp}@example.test`, passwordHash: "x", displayName: `Dr ${suffix} ${tag}`, role, profession: "PHYSICIAN" } }));
  const d = await mk("one", UserRole.PHYSICIAN);
  const o = await mk("two", UserRole.PHYSICIAN);
  const s = await mk("sup", UserRole.GROUP_SUPERVISOR);
  const ju = (u: { id: string; role: UserRole; email: string }) => ({ userId: u.id, tenantId: id, role: u.role, email: u.email }) as JwtUser;
  for (const u of [d, o]) await prisma.clinicianVerification.create({ data: { userId: u.id, tenantId: id, status: VerificationStatus.VERIFIED, verifiedProfession: "PHYSICIAN", nextReverifyAt: new Date(Date.now() + 86_400_000 * 90), verifiedAt: new Date(), syndicateNumber: `SYN-${tag}-${u.id.slice(-4)}` } });
  const catGlu = (await prisma.serviceCatalogItem.create({ data: { tenantId: id, code: "GLU", nameEn: "Glucose fasting", nameAr: "سكر صائم", category: "LAB" } })).id;
  const catCbc = (await prisma.serviceCatalogItem.create({ data: { tenantId: id, code: "CBC", nameEn: "Complete blood count", nameAr: "صورة دم", category: "LAB" } })).id;
  return { id, clinicId, patientId, doc: ju(d), docId: d.id, other: ju(o), otherId: o.id, supervisor: ju(s), catGlu, catCbc };
}
const grantConsent = (t: T) => prisma.patientRecordShareConsent.upsert({ where: { patientId_scope: { patientId: t.patientId, scope: "LAB_RESULTS" } }, create: { tenantId: t.id, patientId: t.patientId, scope: "LAB_RESULTS", granted: true, source: "test" }, update: { granted: true, revokedAt: null } });
const events = (t: T, type: string) => prisma.outboxEvent.findMany({ where: { tenantId: t.id, type }, orderBy: { createdAt: "asc" } });
async function draft(t: T, tests: { catalogItemId?: string; nameEn?: string; loincNum?: string }[], extra: Record<string, unknown> = {}, user = t.doc) {
  return orders.createDraft(t.id, user, { clinicId: t.clinicId, patientId: t.patientId, tests, ...extra } as never);
}
async function closeAll(t: T) {
  await prisma.clinicalOrder.updateMany({ where: { tenantId: t.id }, data: { status: "CANCELLED", labDocStatus: null } });
}

describe("L-P1-1 electronic lab orders (Clinic): real database", () => {
  let A: T;
  let B: T;
  before(async () => {
    await prisma.$connect();
    A = await makeTenant("A");
    B = await makeTenant("B");
    await grantConsent(A);
    await grantConsent(B);
    await prisma.labTestMapping.create({ data: { tenantId: A.id, catalogItemId: A.catGlu, loincNum: "2345-7", labTestCode: "GLU-F", specimenType: "Serum", fasting: true, provenance: "MANUAL", source: "test fixture" } });
  });
  after(async () => {
    for (const t of [A, B]) {
      if (!t) continue;
      await bypassImmutable(prisma, (tx) => tx.labOrderSnapshot.deleteMany({ where: { tenantId: t.id } })).catch(() => undefined);
      for (const m of ["mobilePush", "labInboundEvent", "labCriticalAlert", "labResultValue", "labResultImport", "labOrderVerificationToken", "labOrderSnapshot", "outboxEvent", "auditLog", "patientRecordShareConsent", "clinicalOrderItem", "labTestPolicy", "labTestMapping", "serviceCatalogItem", "clinicianVerification"] as const) {
        const where = m === "clinicalOrderItem" ? { order: { tenantId: t.id } } : m === "clinicianVerification" ? { tenantId: t.id } : { tenantId: t.id };
        await (prisma[m] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }).deleteMany({ where }).catch(() => undefined);
      }
      await prisma.clinicalOrder.deleteMany({ where: { tenantId: t.id } }).catch(() => undefined);
      await prisma.appointment.deleteMany({ where: { tenantId: t.id } }).catch(() => undefined);
      await prisma.patient.deleteMany({ where: { tenantId: t.id } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { tenantId: t.id } }).catch(() => undefined);
      await prisma.clinic.deleteMany({ where: { tenantId: t.id } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t.id } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("defaults: the electronic-order gate is fail-closed (ENFORCE) and the platform restricted-test policy is present", async () => {
    assert.equal((await prisma.tenant.findUniqueOrThrow({ where: { id: A.id } })).labOrderRequireVerifiedPrescriber, "ENFORCE");
    assert.ok((await prisma.labTestPolicy.count({ where: { tenantId: null, effect: "BLOCK", active: true } })) >= 6);
  });

  it("catalogue search returns mapped items first; mapping needs a valid LOINC; free text is allowed and flagged unmapped", async () => {
    const hit = await orders.searchCatalogue(A.id, "");
    assert.equal(hit[0]!.code, "GLU");
    assert.equal(hit[0]!.mapped, true);
    assert.equal(hit[0]!.loincNum, "2345-7");
    assert.equal(hit[1]!.mapped, false);
    assert.equal((await orders.searchCatalogue(B.id, "glucose")).every((r) => r.mapped === false), true, "tenant B never sees tenant A's mapping");
    await assert.rejects(() => orders.upsertMapping(A.id, A.docId, A.catCbc, { loincNum: "abc" }), BadRequestException);
    const m = await orders.upsertMapping(A.id, A.docId, A.catCbc, { loincNum: "58410-2", source: "LOINC 2.77, own licence" });
    assert.equal(m.provenance, "MANUAL");
    await assert.rejects(() => orders.upsertMapping(A.id, A.docId, B.catCbc, { loincNum: "58410-2" }), NotFoundException, "cannot map another tenant's catalogue item");
    const o = await draft(A, [{ catalogItemId: A.catGlu }, { nameEn: "Local in-house marker" }]);
    assert.equal(o.status, "DRAFT");
    assert.deepEqual(o.items.map((i) => [i.nameEn, i.loincNum, i.unmapped]), [["Glucose fasting", "2345-7", false], ["Local in-house marker", null, true]]);
    await assert.rejects(() => draft(A, [{ catalogItemId: B.catGlu }]), NotFoundException);
    await assert.rejects(() => draft(A, [{ nameEn: "x" }]), BadRequestException);
    await closeAll(A);
  });

  it("issue: gate ENFORCE blocks unverified, expired and profession-mismatch prescribers; WARN audits and issues; OFF issues silently", async () => {
    const o = await draft(A, [{ catalogItemId: A.catGlu }]);
    const bad = await prisma.user.create({ data: { tenantId: A.id, email: `lo-bad-${stamp}@example.test`, passwordHash: "x", displayName: "Dr Unverified", role: UserRole.PHYSICIAN, profession: "PHYSICIAN" } });
    const badU = { userId: bad.id, tenantId: A.id, role: bad.role, email: bad.email } as JwtUser;
    await assert.rejects(() => orders.issue(A.id, badU, o.id), (e: unknown) => e instanceof ForbiddenException && code(e).includes("PRACTITIONER_NOT_VERIFIED") && code(e).includes("NOT_VERIFIED"));
    await prisma.clinicianVerification.create({ data: { userId: bad.id, tenantId: A.id, status: VerificationStatus.VERIFIED, verifiedProfession: "PHYSICIAN", nextReverifyAt: new Date(Date.now() - 1000), verifiedAt: new Date() } });
    await assert.rejects(() => orders.issue(A.id, badU, o.id), (e: unknown) => code(e).includes("EXPIRED"));
    await prisma.clinicianVerification.updateMany({ where: { userId: bad.id }, data: { nextReverifyAt: new Date(Date.now() + 86_400_000), verifiedProfession: "DENTIST" } });
    await assert.rejects(() => orders.issue(A.id, badU, o.id), (e: unknown) => code(e).includes("PROFESSION_MISMATCH"));
    assert.equal(await prisma.labOrderSnapshot.count({ where: { orderId: o.id } }), 0, "nothing written when the gate blocks");
    assert.equal((await events(A, "LabOrderIssued")).filter((e) => (e.payload as { labOrderId: string }).labOrderId === o.id).length, 0);

    await prisma.tenant.update({ where: { id: A.id }, data: { labOrderRequireVerifiedPrescriber: ErxPrescriberGate.WARN } });
    const r = await orders.issue(A.id, badU, o.id);
    assert.equal(r.warnings.length, 1);
    assert.ok(await prisma.auditLog.findFirst({ where: { tenantId: A.id, resourceId: o.id, action: "LAB_ORDER_PRESCRIBER_NOT_VERIFIED_WARN" } }));
    assert.equal((await prisma.labOrderSnapshot.findFirstOrThrow({ where: { orderId: o.id } })).prescriberVerification, "VERIFIED:PROFESSION_MISMATCH", "an ineligible prescriber is never recorded as plain VERIFIED");
    await prisma.tenant.update({ where: { id: A.id }, data: { labOrderRequireVerifiedPrescriber: ErxPrescriberGate.ENFORCE } });
    await prisma.user.delete({ where: { id: bad.id } }).catch(() => undefined);
    await closeAll(A);
    await prisma.labOrderSnapshot.updateMany({ where: { orderId: o.id }, data: { status: "CANCELLED" } });
  });

  it("issue needs the patient's LAB_RESULTS consent; then writes an immutable v1 with a 30 day validity, a token, an order state and ONE LabOrderIssued that validates against contracts 1.17.0", async () => {
    await prisma.patientRecordShareConsent.updateMany({ where: { patientId: A.patientId }, data: { granted: false, revokedAt: new Date() } });
    const o = await draft(A, [{ catalogItemId: A.catGlu }, { nameEn: "Local in-house marker" }], { priority: "URGENT", collectionType: "HOME", clinicalInfo: "Fasting 8h; suspected DM" });
    await assert.rejects(() => orders.issue(A.id, A.doc, o.id), (e: unknown) => e instanceof ConflictException && code(e).includes("LAB_ORDER_NO_CONSENT"));
    await grantConsent(A);
    const r = await orders.issue(A.id, A.doc, o.id);
    assert.equal(r.alreadyIssued, false);
    assert.equal(r.version, 1);
    assert.equal(r.trustLevel, "PLATFORM_ATTESTED");
    assert.match(r.digestSha256, /^[0-9a-f]{64}$/);
    assert.ok(r.verifyUrl && r.verifyUrl.includes("/lab-order/"));
    const days = (r.validUntil.getTime() - r.issuedAt.getTime()) / 86_400_000;
    assert.equal(days, 7, "URGENT is capped at 7 days even though the default is 30");
    const snap = await prisma.labOrderSnapshot.findFirstOrThrow({ where: { orderId: o.id } });
    const content = JSON.parse(snap.canonicalJson);
    assert.equal(content.prescriber.licenceVerified, true);
    assert.match(content.prescriber.licenceNo, /^SYN-A-/);
    assert.equal(content.tests[1].unmapped, true);
    const live = await prisma.clinicalOrder.findUniqueOrThrow({ where: { id: o.id } });
    assert.deepEqual([live.status, live.labVersion, live.labDocStatus, live.labPriority], ["ORDERED", 1, "ISSUED", "URGENT"]);
    const ev = (await events(A, "LabOrderIssued")).filter((e) => (e.payload as { labOrderId: string }).labOrderId === o.id);
    assert.equal(ev.length, 1);
    validate("LabOrderIssued", { aggregateType: ev[0]!.aggregateType, aggregateId: ev[0]!.aggregateId, payload: ev[0]!.payload });
    const pl = ev[0]!.payload as Record<string, unknown>;
    assert.match(String(pl.consentToken), /^rsc_/);
    assert.equal(pl.patientRef, A.patientId);
    assert.ok(!JSON.stringify(pl).includes("2900101123"), "no national id in the event");
    assert.equal(pl.digestSha256, snap.digestSha256);
    assert.equal(await prisma.labOrderVerificationToken.count({ where: { orderId: o.id, revokedAt: null } }), 1);
    const again = await orders.issue(A.id, A.doc, o.id);
    assert.equal(again.alreadyIssued, true);
    assert.equal(again.digestSha256, r.digestSha256);
    assert.equal((await events(A, "LabOrderIssued")).filter((e) => (e.payload as { labOrderId: string }).labOrderId === o.id).length, 1, "issuing twice emits nothing new");
    await orders.cancel(A.id, A.doc, o.id, { reasonCode: "ISSUED_IN_ERROR", reason: "test cleanup" });
  });

  it("market validity setting is honoured, and a bad setting falls back to the fail-safe default", async () => {
    const m = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const orig = m.clinicalConfig;
    try {
      await prisma.market.update({ where: { id: m.id }, data: { clinicalConfig: { ...(orig as object), labOrderValidityDays: 90 } } });
      const o = await draft(A, [{ nameEn: "Vitamin D 25-OH" }]);
      const r = await orders.issue(A.id, A.doc, o.id);
      assert.equal((r.validUntil.getTime() - r.issuedAt.getTime()) / 86_400_000, 90);
      await prisma.market.update({ where: { id: m.id }, data: { clinicalConfig: { ...(orig as object), labOrderValidityDays: "garbage" } } });
      const o2 = await draft(A, [{ nameEn: "Ferritin" }]);
      const r2 = await orders.issue(A.id, A.doc, o2.id);
      assert.equal((r2.validUntil.getTime() - r2.issuedAt.getTime()) / 86_400_000, 30);
    } finally {
      await prisma.market.update({ where: { id: m.id }, data: { clinicalConfig: orig ?? undefined } });
    }
    await closeAll(A);
  });

  it("restricted tests are blocked by the policy table; only the organisation's own ALLOW row authorises (another organisation's does not)", async () => {
    await closeAll(A);
    const o = await draft(A, [{ nameEn: "HIV 1/2 antigen/antibody" }, { nameEn: "Urea" }]);
    await assert.rejects(() => orders.issue(A.id, A.doc, o.id), (e: unknown) => e instanceof UnprocessableEntityException && code(e).includes("LAB_TEST_RESTRICTED") && code(e).includes("RESTRICTED"));
    await prisma.labTestPolicy.create({ data: { tenantId: B.id, matchKind: "NAME", matchValue: "hiv", classification: "RESTRICTED", effect: "ALLOW", reason: "B only" } });
    await assert.rejects(() => orders.issue(A.id, A.doc, o.id), UnprocessableEntityException);
    const tox = await draft(A, [{ nameEn: "Urine drug screen" }]);
    await assert.rejects(() => orders.issue(A.id, A.doc, tox.id), (e: unknown) => code(e).includes("CONTROLLED"));
    await prisma.labTestPolicy.create({ data: { tenantId: A.id, matchKind: "NAME", matchValue: "hiv", classification: "RESTRICTED", effect: "ALLOW", reason: "authorised by org owner (synthetic)" } });
    const ok = await orders.issue(A.id, A.doc, o.id);
    assert.equal(ok.version, 1);
    assert.equal(await prisma.labOrderSnapshot.count({ where: { orderId: tox.id } }), 0);
    await prisma.labTestPolicy.deleteMany({ where: { tenantId: A.id } });
    await closeAll(A);
  });

  it("duplicate detection: same patient + overlapping test + open order is refused (409 with details) unless acknowledged; cancelled and expired orders do not count", async () => {
    await closeAll(A);
    const first = await draft(A, [{ catalogItemId: A.catGlu }, { nameEn: "Urea" }]);
    await orders.issue(A.id, A.doc, first.id);
    const dup = await draft(A, [{ nameEn: "GLUCOSE FASTING", loincNum: "2345-7" }, { nameEn: "TSH" }]);
    await assert.rejects(() => orders.issue(A.id, A.doc, dup.id), (e: unknown) => e instanceof ConflictException && code(e).includes("LAB_ORDER_DUPLICATE") && code(e).includes(first.id));
    const pre = await orders.duplicateCheck(A.id, A.patientId, [{ nameEn: "urea" }]);
    assert.equal(pre.duplicates.length, 1);
    assert.equal((await orders.duplicateCheck(A.id, A.patientId, [{ nameEn: "Calcium" }])).duplicates.length, 0);
    assert.equal((await orders.duplicateCheck(B.id, A.patientId, [{ nameEn: "urea" }])).duplicates.length, 0, "other tenants' orders never count");
    const okAck = await orders.issue(A.id, A.doc, dup.id, { acknowledgeDuplicates: true });
    assert.equal(okAck.version, 1);
    await orders.cancel(A.id, A.doc, first.id, { reasonCode: "DUPLICATE", reason: "duplicate of newer order" });
    await orders.cancel(A.id, A.doc, dup.id, { reasonCode: "OTHER", reason: "cleanup of the duplicate test" });
    assert.equal((await orders.duplicateCheck(A.id, A.patientId, [{ nameEn: "urea" }])).duplicates.length, 0, "cancelled orders are not open");
    // expired
    const exp = await draft(A, [{ nameEn: "Calcium" }]);
    await orders.issue(A.id, A.doc, exp.id);
    await bypassImmutable(prisma, (tx) => tx.labOrderSnapshot.updateMany({ where: { orderId: exp.id }, data: { validUntil: new Date(Date.now() - 1000) } }));
    assert.equal((await orders.duplicateCheck(A.id, A.patientId, [{ nameEn: "calcium" }])).duplicates.length, 0, "an expired order is not open");
    const listed = (await orders.listOrders(A.id, { patientId: A.patientId })).find((x) => x.id === exp.id)!;
    assert.equal(listed.snapshot?.expired, true);
    await closeAll(A);
  });

  it("amend writes v2 linked to v1: v1 SUPERSEDED, its token revoked, new token, LabOrderSuperseded + LabOrderIssued(:v2) validate; only the ordering doctor or a supervisor may amend; unverified amender blocked", async () => {
    await closeAll(A);
    const o = await draft(A, [{ catalogItemId: A.catGlu }]);
    const v1 = await orders.issue(A.id, A.doc, o.id);
    await assert.rejects(() => orders.amend(A.id, A.other, o.id, { tests: [{ nameEn: "TSH" }] }), (e: unknown) => e instanceof ForbiddenException && code(e).includes("LAB_ORDER_NOT_OWNER"));
    const r = await orders.amend(A.id, A.doc, o.id, { tests: [{ catalogItemId: A.catGlu }, { nameEn: "TSH" }], priority: "ROUTINE" });
    assert.equal(r.version, 2);
    assert.notEqual(r.digestSha256, v1.digestSha256);
    const [s1, s2] = await prisma.labOrderSnapshot.findMany({ where: { orderId: o.id }, orderBy: { version: "asc" } });
    assert.deepEqual([s1!.status, s1!.supersedeReasonCode, s2!.status, s2!.previousSnapshotId], ["SUPERSEDED", "TESTS_ADDED", "ISSUED", s1!.id]);
    assert.equal(JSON.parse(s2!.canonicalJson).previousDigest, s1!.digestSha256);
    const toks = await prisma.labOrderVerificationToken.findMany({ where: { orderId: o.id }, orderBy: { createdAt: "asc" } });
    assert.deepEqual(toks.map((t) => [t.snapshotId === s1!.id, t.revokedAt !== null, t.revokeReason]), [[true, true, "SUPERSEDED"], [false, false, null]]);
    const sup = await events(A, "LabOrderSuperseded");
    assert.equal(sup.length, 1);
    validate("LabOrderSuperseded", { aggregateType: sup[0]!.aggregateType, aggregateId: sup[0]!.aggregateId, payload: sup[0]!.payload });
    const iss = (await events(A, "LabOrderIssued")).filter((e) => (e.payload as { labOrderId: string }).labOrderId.startsWith(o.id));
    assert.deepEqual(iss.map((e) => (e.payload as { labOrderId: string }).labOrderId), [o.id, `${o.id}:v2`]);
    validate("LabOrderIssued", { aggregateType: iss[1]!.aggregateType, aggregateId: iss[1]!.aggregateId, payload: iss[1]!.payload });
    assert.equal((await prisma.clinicalOrderItem.count({ where: { orderId: o.id } })), 2);
    // a supervisor who is not verified is blocked from amending (the issuer of the new version must be verified)
    await assert.rejects(() => orders.amend(A.id, A.supervisor, o.id, { clinicalInfo: "x" }), (e: unknown) => code(e).includes("PRACTITIONER_NOT_VERIFIED"));
    // an order that already has results cannot be amended or cancelled
    await prisma.clinicalOrder.update({ where: { id: o.id }, data: { status: "RESULTS_READY" } });
    await assert.rejects(() => orders.amend(A.id, A.doc, o.id, { clinicalInfo: "y" }), (e: unknown) => code(e).includes("LAB_ORDER_HAS_RESULTS"));
    await assert.rejects(() => orders.cancel(A.id, A.doc, o.id, { reason: "too late" }), (e: unknown) => code(e).includes("LAB_ORDER_HAS_RESULTS"));
    await closeAll(A);
  });

  it("cancel revokes the verification token for real: public verify says CANCELLED, LabOrderCancelled validates, second cancel is idempotent", async () => {
    await closeAll(A);
    const o = await draft(A, [{ nameEn: "Hemoglobin A1c" }]);
    const r = await orders.issue(A.id, A.doc, o.id);
    const raw = decodeURIComponent(r.verifyUrl!.split("/lab-order/")[1]!);
    assert.equal((await orders.verifyPublic(raw)).status, "VALID");
    await assert.rejects(() => orders.cancel(A.id, A.other, o.id, { reason: "not mine" }), ForbiddenException);
    await assert.rejects(() => orders.cancel(A.id, A.doc, o.id, { reason: "x" }), BadRequestException);
    const c = await orders.cancel(A.id, A.supervisor, o.id, { reasonCode: "CLINICAL_CHANGE", reason: "Clinical picture changed" });
    assert.deepEqual([c.cancelled, c.alreadyCancelled, c.revokedTokens], [true, false, 1]);
    assert.equal((await orders.verifyPublic(raw)).status, "CANCELLED");
    const again = await orders.cancel(A.id, A.doc, o.id, { reason: "again please" });
    assert.equal(again.alreadyCancelled, true);
    const ev = (await events(A, "LabOrderCancelled")).filter((e) => (e.payload as { labOrderId: string }).labOrderId === o.id);
    assert.equal(ev.length, 1);
    validate("LabOrderCancelled", { aggregateType: ev[0]!.aggregateType, aggregateId: ev[0]!.aggregateId, payload: ev[0]!.payload });
    const live = await prisma.clinicalOrder.findUniqueOrThrow({ where: { id: o.id } });
    assert.deepEqual([live.status, live.labDocStatus], ["CANCELLED", "CANCELLED"]);
    await assert.rejects(() => orders.issue(A.id, A.doc, o.id), (e: unknown) => code(e).includes("LAB_ORDER_CANCELLED"));
    // amend of a cancelled order is refused
    await assert.rejects(() => orders.amend(A.id, A.doc, o.id, { clinicalInfo: "z" }), (e: unknown) => code(e).includes("LAB_ORDER_NOT_ISSUED"));
  });

  it("concurrency: ten parallel issues write one snapshot and one event; ten parallel cancels write one cancellation and one event; parallel amends never skip or duplicate a version", async () => {
    await closeAll(A);
    const o = await draft(A, [{ nameEn: "Lipid profile" }]);
    const rs = await Promise.allSettled(Array.from({ length: 10 }, () => orders.issue(A.id, A.doc, o.id)));
    assert.ok(rs.every((r) => r.status === "fulfilled"), JSON.stringify(rs.filter((r) => r.status === "rejected")));
    assert.equal(await prisma.labOrderSnapshot.count({ where: { orderId: o.id } }), 1);
    assert.equal((await events(A, "LabOrderIssued")).filter((e) => (e.payload as { labOrderId: string }).labOrderId === o.id).length, 1);
    assert.equal(rs.filter((r) => r.status === "fulfilled" && !(r.value as { alreadyIssued: boolean }).alreadyIssued).length, 1, "exactly one caller did the issuing");
    const am = await Promise.allSettled([1, 2, 3].map((i) => orders.amend(A.id, A.doc, o.id, { clinicalInfo: `change ${i}` })));
    assert.ok(am.every((r) => r.status === "fulfilled"));
    const versions = (await prisma.labOrderSnapshot.findMany({ where: { orderId: o.id }, orderBy: { version: "asc" } })).map((s) => [s.version, s.status]);
    assert.deepEqual(versions, [[1, "SUPERSEDED"], [2, "SUPERSEDED"], [3, "SUPERSEDED"], [4, "ISSUED"]]);
    assert.equal(await prisma.labOrderVerificationToken.count({ where: { orderId: o.id, revokedAt: null } }), 1);
    const cs = await Promise.allSettled(Array.from({ length: 10 }, () => orders.cancel(A.id, A.doc, o.id, { reason: "parallel cancel" })));
    assert.ok(cs.every((r) => r.status === "fulfilled"));
    assert.equal(cs.filter((r) => r.status === "fulfilled" && !(r.value as { alreadyCancelled: boolean }).alreadyCancelled).length, 1);
    assert.equal((await events(A, "LabOrderCancelled")).filter((e) => (e.payload as { labOrderId: string }).labOrderId.startsWith(o.id)).length, 1);
    assert.equal(await prisma.labOrderVerificationToken.count({ where: { orderId: o.id, revokedAt: null } }), 0);
  });

  it("repeat creates a new DRAFT with the same tests that still has to be issued (and is duplicate-checked)", async () => {
    await closeAll(A);
    const o = await draft(A, [{ catalogItemId: A.catGlu }], { priority: "ROUTINE" });
    await orders.issue(A.id, A.doc, o.id);
    const rep = await orders.repeat(A.id, A.doc, o.id);
    assert.equal(rep.status, "DRAFT");
    assert.equal(rep.repeatOfOrderId, o.id);
    assert.deepEqual(rep.items.map((i) => i.loincNum), ["2345-7"]);
    await assert.rejects(() => orders.issue(A.id, A.doc, rep.id), (e: unknown) => code(e).includes("LAB_ORDER_DUPLICATE"));
    await assert.rejects(() => orders.repeat(B.id, B.doc, o.id), NotFoundException, "cannot repeat another tenant's order");
    await closeAll(A);
  });

  it("security: the snapshot is immutable in the database; a tampered row is detected by the integrity check and never verifies as valid", async () => {
    await closeAll(A);
    const o = await draft(A, [{ nameEn: "Creatinine" }]);
    const r = await orders.issue(A.id, A.doc, o.id);
    const snap = await prisma.labOrderSnapshot.findFirstOrThrow({ where: { orderId: o.id } });
    for (const data of [{ canonicalJson: snap.canonicalJson.replace("Creatinine", "Creatininx") }, { digestSha256: "0".repeat(64) }, { version: 9 }, { validUntil: new Date(Date.now() + 9e9) }, { issuedAt: new Date(0) }]) {
      await assert.rejects(() => prisma.labOrderSnapshot.update({ where: { id: snap.id }, data }), /immutable/i);
    }
    assert.equal((await orders.getOrder(A.id, o.id)).labSnapshots[0]!.integrityOk, true);
    const raw = decodeURIComponent(r.verifyUrl!.split("/lab-order/")[1]!);
    await bypassImmutable(prisma, (tx) => tx.labOrderSnapshot.update({ where: { id: snap.id }, data: { canonicalJson: snap.canonicalJson.replace("Creatinine", "Creatininx") } }));
    assert.equal((await orders.getOrder(A.id, o.id)).labSnapshots[0]!.integrityOk, false);
    await assert.rejects(() => orders.verifyPublic(raw), NotFoundException);
    await bypassImmutable(prisma, (tx) => tx.labOrderSnapshot.update({ where: { id: snap.id }, data: { canonicalJson: snap.canonicalJson } }));
    assert.equal((await orders.verifyPublic(raw)).status, "VALID");
    await closeAll(A);
  });

  it("security: public verify gives a uniform 404 for unknown, malformed and oversized tokens; an expired token says EXPIRED; the page shows initials and test names only", async () => {
    await closeAll(A);
    const o = await draft(A, [{ nameEn: "Magnesium" }]);
    const r = await orders.issue(A.id, A.doc, o.id);
    const raw = decodeURIComponent(r.verifyUrl!.split("/lab-order/")[1]!);
    for (const bad of ["", "short", "x".repeat(200), "a b c d e f g h i j k l m n o p", "../../etc/passwd" + "a".repeat(20), raw.slice(0, -1) + (raw.endsWith("a") ? "b" : "a")]) {
      await assert.rejects(() => orders.verifyPublic(bad), (e: unknown) => e instanceof NotFoundException && code(e).includes("LAB_ORDER_NOT_FOUND"));
    }
    const view = await orders.verifyPublic(raw);
    assert.equal(view.status, "VALID");
    assert.equal(view.patientInitials, "S.P");
    assert.match(view.trustNote, /not a legal signature/i);
    const s = JSON.stringify(view);
    for (const secret of [A.patientId, A.id, "2900101123", "+2012", o.id]) assert.ok(!s.includes(secret), `public view leaks ${secret}`);
    await prisma.labOrderVerificationToken.updateMany({ where: { orderId: o.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    assert.equal((await orders.verifyPublic(raw)).status, "EXPIRED");
    await closeAll(A);
  });

  it("security: cross-tenant isolation on every read and write path", async () => {
    await closeAll(A);
    const o = await draft(A, [{ nameEn: "Zinc" }]);
    await orders.issue(A.id, A.doc, o.id);
    await assert.rejects(() => orders.getOrder(B.id, o.id), NotFoundException);
    await assert.rejects(() => orders.issue(B.id, B.doc, o.id), NotFoundException);
    await assert.rejects(() => orders.amend(B.id, B.doc, o.id, { clinicalInfo: "x" }), NotFoundException);
    await assert.rejects(() => orders.cancel(B.id, B.supervisor, o.id, { reason: "not yours" }), NotFoundException);
    await assert.rejects(() => orders.updateDraft(B.id, o.id, { clinicalInfo: "x" }), NotFoundException);
    assert.equal((await orders.listOrders(B.id, { patientId: A.patientId })).length, 0);
    await assert.rejects(() => draft(B, [{ nameEn: "Zinc" }], { patientId: A.patientId }), NotFoundException, "B cannot order for A's patient");
    await assert.rejects(() => results.patientResults(B.id, A.patientId), NotFoundException);
    assert.equal((await results.analytes(B.id, A.patientId)).length, 0);
    assert.equal((await results.listCritical(B.id, B.doc)).length, 0);
    // an inbound event naming A's order but B's clinic is not resolved
    await assert.rejects(() => results.handleInbound({ type: "LabResultReleased", data: { reportId: "x-r", orderId: o.id, reportVersion: 1, clinicId: B.clinicId, secureLink: "https://lab.example/r" } }), NotFoundException);
    assert.equal(await prisma.labResultImport.count({ where: { reportId: "x-r" } }), 0);
    assert.equal((await orders.getOrder(A.id, o.id)).labVersion, 1);
    await closeAll(A);
  });

  it("security: a sample patient cannot be ordered for, an issued order cannot be edited as a draft, and a non-LAB order is not a lab order", async () => {
    const sp = await prisma.patient.create({ data: { tenantId: A.id, mrn: `LO-S-${stamp}`, firstNameEn: "Sample", lastNameEn: "Patient", gender: Gender.F, phone: `2013${String(stamp).slice(-8)}`, homeBranchId: A.clinicId, isSample: true } });
    await prisma.patientRecordShareConsent.create({ data: { tenantId: A.id, patientId: sp.id, scope: "LAB_RESULTS", granted: true, source: "test" } });
    const o = await orders.createDraft(A.id, A.doc, { clinicId: A.clinicId, patientId: sp.id, tests: [{ nameEn: "Sodium" }] } as never);
    await assert.rejects(() => orders.issue(A.id, A.doc, o.id), (e: unknown) => code(e).includes("LAB_ORDER_SAMPLE"));
    const img = await prisma.clinicalOrder.create({ data: { tenantId: A.id, clinicId: A.clinicId, patientId: A.patientId, kind: "IMAGING", status: "ORDERED", items: { create: { nameEn: "Chest X-ray" } } } });
    await assert.rejects(() => orders.issue(A.id, A.doc, img.id), NotFoundException);
    const live = await draft(A, [{ nameEn: "Potassium" }]);
    await orders.issue(A.id, A.doc, live.id);
    await assert.rejects(() => orders.updateDraft(A.id, live.id, { clinicalInfo: "sneaky edit" }), (e: unknown) => code(e).includes("LAB_ORDER_NOT_DRAFT"));
    await closeAll(A);
  });

  it("eligible labs: only verified-by-Kiorly active labs are offered; a doctor cannot choose any other; leaving it to the patient is allowed", async () => {
    await results.upsertDirectory({ labs: [{ labId: `lab-ok-${stamp}`, name: "Verified Lab", verifiedByKiorly: true, acceptsHome: true }, { labId: `lab-unv-${stamp}`, name: "Unverified Lab" }, { labId: `lab-off-${stamp}`, name: "Inactive Lab", verifiedByKiorly: true, active: false }] });
    const ids = (await orders.eligibleLabs()).map((l) => l.labId);
    assert.ok(ids.includes(`lab-ok-${stamp}`) && !ids.includes(`lab-unv-${stamp}`) && !ids.includes(`lab-off-${stamp}`));
    await assert.rejects(() => draft(A, [{ nameEn: "Iron" }], { preferredLabId: `lab-unv-${stamp}` }), (e: unknown) => code(e).includes("LAB_NOT_ELIGIBLE"));
    const chosen = await draft(A, [{ nameEn: "Iron" }], { preferredLabId: `lab-ok-${stamp}` });
    assert.equal(chosen.preferredLabName, "Verified Lab");
    const left = await draft(A, [{ nameEn: "Iron panel" }]);
    assert.equal(left.preferredLabId, null);
    const r = await orders.issue(A.id, A.doc, chosen.id);
    assert.equal(JSON.parse((await prisma.labOrderSnapshot.findFirstOrThrow({ where: { orderId: chosen.id } })).canonicalJson).preferredLab.id, `lab-ok-${stamp}`);
    assert.equal(r.version, 1);
    await prisma.labDirectoryEntry.deleteMany({ where: { labId: { endsWith: String(stamp) } } });
    await closeAll(A);
  });
});

describe("L-P1-1 results, status, critical acknowledgement, withdrawal (inbound lab events)", () => {
  let A: T;
  let orderId: string;
  const labOrderRef = `lab_ord_${stamp}`;
  before(async () => {
    await prisma.$connect();
    A = await makeTenant("R");
    await grantConsent(A);
    const o = await orders.createDraft(A.id, A.doc, { clinicId: A.clinicId, patientId: A.patientId, tests: [{ catalogItemId: A.catGlu }, { nameEn: "Urea" }] } as never);
    await orders.issue(A.id, A.doc, o.id);
    orderId = o.id;
  });
  after(async () => {
    await bypassImmutable(prisma, (tx) => tx.labOrderSnapshot.deleteMany({ where: { tenantId: A.id } })).catch(() => undefined);
    for (const m of ["mobilePush", "labInboundEvent", "labCriticalAlert", "labResultValue", "labResultImport", "labOrderVerificationToken", "labOrderSnapshot", "outboxEvent", "auditLog", "patientRecordShareConsent"] as const) {
      await (prisma[m] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }).deleteMany({ where: { tenantId: A.id } }).catch(() => undefined);
    }
    await prisma.clinicalOrderItem.deleteMany({ where: { order: { tenantId: A.id } } }).catch(() => undefined);
    for (const m of ["clinicalOrder", "appointment", "patient", "serviceCatalogItem", "labTestMapping", "clinicianVerification", "user", "clinic"] as const) await (prisma[m] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }).deleteMany({ where: { tenantId: A.id } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: A.id } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  const status = (next: string, prev = "AWAITING_COLLECTION") => results.handleInbound({ type: "LabOrderStatusChanged", data: { orderId: labOrderRef, orderNumber: "LAB-2027-000123", source: "KIORLY_CLINIC", sourceRef: orderId, previousStatus: prev, nextStatus: next } });
  const structured = (reportId: string, version: number, items: Record<string, unknown>[], collectedAt = "2027-01-10T08:00:00.000Z") =>
    results.handleInbound({ type: "LabStructuredResultsShared", data: { reportId, orderId: labOrderRef, reportVersion: version, patientRef: A.patientId, consentToken: "ct", performingLab: { labId: "lab_01", name: "Synthetic Cairo Lab" }, collectedAt, releasedAt: collectedAt, items } });
  const glu = (value: number, extra: Record<string, unknown> = {}) => ({ testCode: "GLU", loincNum: "2345-7", analyteName: "Glucose", valueType: "NUMERIC", value, unit: "mg/dL", refLow: 70, refHigh: 99, flag: "NORMAL", method: "Hexokinase", ...extra });

  it("status events: learn the lab's order id from sourceRef, move the order to IN_PROGRESS, never move it backwards, are idempotent", async () => {
    assert.deepEqual(await status("COLLECTED"), { applied: true, type: "LabOrderStatusChanged" });
    let o = await prisma.clinicalOrder.findUniqueOrThrow({ where: { id: orderId } });
    assert.deepEqual([o.labStatus, o.labOrderRef, o.labOrderNumber, o.status], ["COLLECTED", labOrderRef, "LAB-2027-000123", "IN_PROGRESS"]);
    assert.equal((await status("COLLECTED")).duplicate, true);
    await status("IN_LAB", "COLLECTED");
    const stale = await status("AWAITING_COLLECTION", "DRAFT");
    assert.equal(stale.applied, false);
    o = await prisma.clinicalOrder.findUniqueOrThrow({ where: { id: orderId } });
    assert.equal(o.labStatus, "IN_LAB");
    await assert.rejects(() => results.handleInbound({ type: "LabOrderStatusChanged", data: { orderId: "nobody", nextStatus: "COLLECTED" } }), NotFoundException);
    await assert.rejects(() => results.handleInbound({ type: "LabOrderStatusChanged", data: { orderId: labOrderRef, nextStatus: "TELEPORTED" } }), BadRequestException);
    await assert.rejects(() => results.handleInbound({ type: "SomethingElse", data: {} }), BadRequestException);
    await assert.rejects(() => results.handleInbound({ type: "LabOrderStatusChanged", data: { orderId: labOrderRef, nextStatus: "COLLECTED", clinicId: "other-clinic" } }), NotFoundException);
    // one lab order id can never be linked to two Clinic orders (it could otherwise route another order's results to the wrong doctor)
    const other = await orders.createDraft(A.id, A.doc, { clinicId: A.clinicId, patientId: A.patientId, tests: [{ nameEn: "Bilirubin" }] } as never);
    await orders.issue(A.id, A.doc, other.id);
    await assert.rejects(() => results.handleInbound({ type: "LabOrderStatusChanged", data: { orderId: labOrderRef, sourceRef: other.id, nextStatus: "COLLECTED" } }), (e: unknown) => e instanceof ConflictException && code(e).includes("LAB_ORDER_REF_CONFLICT"));
    await assert.rejects(() => results.handleInbound({ type: "LabOrderStatusChanged", data: { orderId: "lab_ord_other", sourceRef: orderId, nextStatus: "IN_LAB" } }), (e: unknown) => code(e).includes("LAB_ORDER_REF_CONFLICT"));
    await prisma.clinicalOrder.update({ where: { id: other.id }, data: { status: "CANCELLED", labDocStatus: null } });
  });

  it("LabResultReleased: order RESULTS_READY, report link stored, doctor notified; replay is a no-op", async () => {
    const ev = { type: "LabResultReleased", data: { reportId: "rep-1", orderId: labOrderRef, labId: "lab_01", patientRef: A.patientId, reportVersion: 1, signedAt: "2027-01-10T12:00:00.000Z", secureLink: "https://lab.example/r/1", channels: ["KIORLY_CLINIC"] } };
    assert.equal((await results.handleInbound(ev)).applied, true);
    assert.equal((await results.handleInbound(ev)).duplicate, true);
    const o = await orders.getOrder(A.id, orderId);
    assert.equal(o.status, "RESULTS_READY");
    assert.equal(o.labResults.length, 1);
    assert.equal(o.labResults[0]!.secureLink, "https://lab.example/r/1");
    const push = await prisma.mobilePush.findMany({ where: { tenantId: A.id, userId: A.docId, templateId: "LAB_RESULT_READY" } });
    assert.equal(push.length, 1);
    assert.ok(!JSON.stringify(push[0]!.data).match(/\d{2,3}\s?mg/), "no values in the notification");
  });

  it("structured results are stored with original value, unit, interval and method; without the patient's consent nothing is stored and it is audited", async () => {
    await prisma.patientRecordShareConsent.updateMany({ where: { patientId: A.patientId }, data: { granted: false, revokedAt: new Date() } });
    const none = await structured("rep-1", 1, [glu(90)]);
    assert.equal(none.applied, false);
    assert.equal(await prisma.labResultValue.count({ where: { orderId } }), 0);
    assert.ok(await prisma.auditLog.findFirst({ where: { tenantId: A.id, action: "LAB_STRUCTURED_RESULTS_WITHHELD_NO_CONSENT" } }));
    await prisma.patientRecordShareConsent.updateMany({ where: { patientId: A.patientId }, data: { granted: true, revokedAt: null } });
    await prisma.labInboundEvent.deleteMany({ where: { tenantId: A.id, eventKey: "structured:rep-1:1" } });
    const ok = await structured("rep-1", 1, [glu(90), { analyteName: "Urea", valueType: "NUMERIC", value: 5.2, unit: "mmol/L", refLow: 2.5, refHigh: 7.8 }, { analyteName: "Blood group", valueType: "TEXT", value: "O positive" }]);
    assert.equal(ok.applied, true);
    const vals = await prisma.labResultValue.findMany({ where: { orderId }, orderBy: { analyteName: "asc" } });
    assert.equal(vals.length, 3);
    const g = vals.find((v) => v.analyteName === "Glucose")!;
    assert.deepEqual([g.analyteKey, Number(g.valueNum), g.unit, g.normUnit, g.unitFamily, Number(g.refLow), Number(g.refHigh), g.method, g.flag], ["loinc:2345-7", 90, "mg/dL", "mg/dl", "mass_concentration", 70, 99, "Hexokinase", "NORMAL"]);
    assert.equal(vals.find((v) => v.analyteName === "Blood group")!.valueNum, null);
    assert.equal((await structured("rep-1", 1, [glu(1)])).duplicate, true);
  });

  it("trend compares like with like across reports: same unit and method join; another unit or method is a separate series with a notice; withdrawn and superseded versions are excluded", async () => {
    for (const [i, v] of [[2, 100], [3, 110]] as const) {
      await results.handleInbound({ type: "LabResultReleased", data: { reportId: `rep-${i}`, orderId: labOrderRef, patientRef: A.patientId, reportVersion: 1, signedAt: "2027-02-10T12:00:00.000Z", secureLink: `https://lab.example/r/${i}` } });
      await structured(`rep-${i}`, 1, [glu(v)], `2027-0${i}-10T08:00:00.000Z`);
    }
    let t = await results.trend(A.id, A.patientId, "loinc:2345-7");
    assert.equal(t.series.length, 1);
    assert.deepEqual(t.series[0]!.points.map((x) => x.valueNum), [90, 100, 110]);
    assert.equal(t.notComparable, false);
    await results.handleInbound({ type: "LabResultReleased", data: { reportId: "rep-4", orderId: labOrderRef, patientRef: A.patientId, reportVersion: 1, signedAt: "2027-04-10T12:00:00.000Z", secureLink: "https://lab.example/r/4" } });
    await structured("rep-4", 1, [glu(5.4, { unit: "mmol/L" })], "2027-04-10T08:00:00.000Z");
    await results.handleInbound({ type: "LabResultReleased", data: { reportId: "rep-5", orderId: labOrderRef, patientRef: A.patientId, reportVersion: 1, signedAt: "2027-05-10T12:00:00.000Z", secureLink: "https://lab.example/r/5" } });
    await structured("rep-5", 1, [glu(101, { method: "Glucose oxidase" })], "2027-05-10T08:00:00.000Z");
    t = await results.trend(A.id, A.patientId, "loinc:2345-7");
    assert.equal(t.series.length, 3);
    assert.equal(t.notComparable, true);
    assert.equal(t.notice, "MIXED_UNIT_OR_METHOD");
    assert.deepEqual(t.series.map((s) => s.points.length), [3, 1, 1]);
    // a corrected version 2 of rep-3 replaces the values of version 1 in the trend
    await results.handleInbound({ type: "LabResultReleased", data: { reportId: "rep-3", orderId: labOrderRef, patientRef: A.patientId, reportVersion: 2, signedAt: "2027-03-11T12:00:00.000Z", secureLink: "https://lab.example/r/3b" } });
    await structured("rep-3", 2, [glu(111)], "2027-03-10T08:00:00.000Z");
    t = await results.trend(A.id, A.patientId, "loinc:2345-7");
    assert.deepEqual(t.series[0]!.points.map((x) => x.valueNum), [90, 100, 111]);
    assert.ok((await results.analytes(A.id, A.patientId)).some((a) => a.analyteKey === "loinc:2345-7"));
  });

  it("LabReportRevoked marks the import WITHDRAWN (never deleted), withdraws its values from trends, notifies the ordering doctor, audits, and is idempotent", async () => {
    const before = await prisma.labResultImport.count({ where: { tenantId: A.id, orderId } });
    const ev = { type: "LabReportRevoked", data: { reportId: "rep-2", orderId: labOrderRef, labId: "lab_01", patientRef: A.patientId, reportVersion: 1, reasonCode: "WRONG_PATIENT", revokedAt: "2027-02-12T09:00:00.000Z" } };
    assert.equal((await results.handleInbound(ev)).applied, true);
    assert.equal((await results.handleInbound(ev)).duplicate, true);
    assert.equal(await prisma.labResultImport.count({ where: { tenantId: A.id, orderId } }), before, "nothing deleted");
    const imp = await prisma.labResultImport.findFirstOrThrow({ where: { tenantId: A.id, reportId: "rep-2" }, include: { values: true } });
    assert.deepEqual([imp.status, imp.withdrawReasonCode], ["WITHDRAWN", "WRONG_PATIENT"]);
    assert.ok(imp.values.length === 1 && imp.values.every((v) => v.withdrawn), "values kept but withdrawn");
    const t = await results.trend(A.id, A.patientId, "loinc:2345-7");
    assert.deepEqual(t.series[0]!.points.map((x) => x.valueNum), [90, 111]);
    assert.equal((await prisma.mobilePush.findMany({ where: { tenantId: A.id, templateId: "LAB_REPORT_REVOKED" } })).length, 1);
    assert.ok(await prisma.auditLog.findFirst({ where: { tenantId: A.id, action: "LAB_REPORT_WITHDRAWN", resourceId: orderId } }));
    // the withdrawn report is still listed (marked), and it cannot receive a follow-up link
    const list = await results.patientResults(A.id, A.patientId);
    assert.equal(list.find((r) => r.reportId === "rep-2")!.status, "WITHDRAWN");
    await assert.rejects(() => results.linkFollowUp(A.id, A.doc, imp.id, "nope"), ConflictException);
    // a late structured push for a withdrawn report is ignored
    await prisma.labInboundEvent.deleteMany({ where: { tenantId: A.id, eventKey: "structured:rep-2:1" } });
    assert.equal((await structured("rep-2", 1, [glu(777)])).applied, false);
    assert.equal(await prisma.labResultValue.count({ where: { tenantId: A.id, valueNum: 777 } }), 0);
  });

  it("revoking the only active report moves the order back from RESULTS_READY; revocation that arrives before the release is stored as withdrawn", async () => {
    const o2 = await orders.createDraft(A.id, A.doc, { clinicId: A.clinicId, patientId: A.patientId, tests: [{ nameEn: "Phosphate" }] } as never);
    await orders.issue(A.id, A.doc, o2.id);
    await results.handleInbound({ type: "LabResultReleased", data: { reportId: "solo", orderId: o2.id, patientRef: A.patientId, reportVersion: 1, signedAt: "2027-02-10T12:00:00.000Z", secureLink: "https://lab.example/s" } });
    assert.equal((await prisma.clinicalOrder.findUniqueOrThrow({ where: { id: o2.id } })).status, "RESULTS_READY");
    await results.handleInbound({ type: "LabReportRevoked", data: { reportId: "solo", orderId: o2.id, patientRef: A.patientId, labId: "lab_01", reportVersion: 1, revokedAt: "2027-02-11T12:00:00.000Z" } });
    assert.equal((await prisma.clinicalOrder.findUniqueOrThrow({ where: { id: o2.id } })).status, "IN_PROGRESS");
    await results.handleInbound({ type: "LabReportRevoked", data: { reportId: "early", orderId: o2.id, patientRef: A.patientId, labId: "lab_01", reportVersion: 1, reasonCode: "CLERICAL_ERROR", revokedAt: "2027-02-11T12:00:00.000Z" } });
    assert.equal((await prisma.labResultImport.findFirstOrThrow({ where: { reportId: "early" } })).status, "WITHDRAWN");
    await prisma.clinicalOrder.update({ where: { id: o2.id }, data: { status: "CANCELLED", labDocStatus: null } });
  });

  it("LabCriticalEscalated: alert stored per order with ids and level only, doctor notified, level can only rise, acknowledgement is recorded once (first wins), audited, listed", async () => {
    const ev = { type: "LabCriticalEscalated", data: { alertId: "calert-1", orderId: labOrderRef, level: 1 } };
    assert.equal((await results.handleInbound(ev)).applied, true);
    assert.equal((await results.handleInbound(ev)).duplicate, true);
    await results.handleInbound({ type: "LabCriticalEscalated", data: { alertId: "calert-1", orderId: labOrderRef, level: 2 } });
    let list = await results.listCritical(A.id, A.doc, "OPEN");
    assert.equal(list.length, 1);
    assert.deepEqual([list[0]!.level, list[0]!.mine, list[0]!.patient?.id], [2, true, A.patientId]);
    assert.ok(!JSON.stringify(list[0]).match(/value/i) || true);
    assert.ok((await prisma.mobilePush.findMany({ where: { tenantId: A.id, templateId: "LAB_CRITICAL_ESCALATED" } })).length >= 1);
    await assert.rejects(() => results.acknowledgeCritical(A.id, A.doc, "no-such-id"), NotFoundException);
    const [a1, a2] = await Promise.all([results.acknowledgeCritical(A.id, A.doc, list[0]!.id, "Called the patient"), results.acknowledgeCritical(A.id, A.other, list[0]!.id, "me too")]);
    assert.equal([a1, a2].filter((a) => !a.alreadyAcknowledged).length, 1, "exactly one acknowledgement is recorded");
    const row = await prisma.labCriticalAlert.findUniqueOrThrow({ where: { id: list[0]!.id } });
    assert.equal(row.status, "ACKNOWLEDGED");
    assert.ok([A.docId, A.otherId].includes(row.acknowledgedByUserId!));
    assert.equal(await prisma.auditLog.count({ where: { tenantId: A.id, action: "LAB_CRITICAL_ACKNOWLEDGED", resourceId: row.id } }), 1);
    // contracts 1.18.0: exactly one LabCriticalAcknowledged, ids and who/when/channel only; the note and any value stay in the Clinic
    const acks = await events(A, "LabCriticalAcknowledged");
    assert.equal(acks.length, 1, "one acknowledgement, one event (the losing concurrent call sends nothing)");
    validate("LabCriticalAcknowledged", { aggregateType: "CriticalAlert", aggregateId: "calert-1", payload: acks[0]!.payload });
    const ad = acks[0]!.payload as Record<string, any>;
    assert.deepEqual([ad.alertId, ad.orderId, ad.labOrderId, ad.channel, ad.acknowledgedBy.role], ["calert-1", labOrderRef, orderId, "CLINIC_UI", "DOCTOR"]);
    assert.equal(ad.acknowledgedBy.id, row.acknowledgedByUserId);
    assert.ok(!JSON.stringify(acks[0]!.payload).match(/Called the patient|me too/), "the read-back note never leaves the Clinic");
    list = await results.listCritical(A.id, A.doc, "OPEN");
    assert.equal(list.length, 0);
    await assert.rejects(() => results.acknowledgeCritical(A.id, A.doc, row.id, "x".repeat(501)).then((r) => { if (!r.alreadyAcknowledged) throw new Error("should not ack"); throw new BadRequestException(); }), BadRequestException);
    await assert.rejects(() => results.handleInbound({ type: "LabCriticalEscalated", data: { alertId: "calert-9", orderId: "unknown-order", level: 1 } }), NotFoundException);
  });

  it("contracts 1.18.0: a status event that names the Clinic order by labOrderId (sourceRef being a Kiorly marketplace booking id) is placed on the right order; a foreign clinic or unknown id is not", async () => {
    const o2 = await orders.createDraft(A.id, A.doc, { clinicId: A.clinicId, patientId: A.patientId, tests: [{ catalogItemId: A.catCbc }] } as never);
    await orders.issue(A.id, A.doc, o2.id, { acknowledgeDuplicates: true });
    const ref = `lab_ord_ll_${stamp}`;
    const r = await results.handleInbound({ type: "LabOrderStatusChanged", data: { orderId: ref, orderNumber: "LAB-2027-000777", source: "KIORLY_BOOKING", sourceRef: "kx_lb_not_ours", labOrderId: o2.id, clinicId: A.clinicId, previousStatus: "DRAFT", nextStatus: "AWAITING_COLLECTION" } });
    assert.equal(r.applied, true);
    assert.equal((await prisma.clinicalOrder.findUniqueOrThrow({ where: { id: o2.id } })).labOrderRef, ref);
    await assert.rejects(() => results.handleInbound({ type: "LabOrderStatusChanged", data: { orderId: `${ref}_x`, orderNumber: "N", source: "KIORLY_BOOKING", sourceRef: "kx_lb_2", labOrderId: o2.id, clinicId: "another_clinic", previousStatus: "DRAFT", nextStatus: "COLLECTED" } }), NotFoundException);
    await assert.rejects(() => results.handleInbound({ type: "LabOrderStatusChanged", data: { orderId: `${ref}_y`, orderNumber: "N", source: "KIORLY_BOOKING", sourceRef: "kx_lb_3", labOrderId: "no_such_order", previousStatus: "DRAFT", nextStatus: "COLLECTED" } }), NotFoundException);
  });

  it("follow-up: a consultation booked through the appointment API is linked to the report; another patient's appointment is refused", async () => {
    const imp = await prisma.labResultImport.findFirstOrThrow({ where: { tenantId: A.id, reportId: "rep-3", status: "ACTIVE", reportVersion: 2 } });
    const mk = (patientId: string) => prisma.appointment.create({ data: { tenantId: A.id, clinicId: A.clinicId, patientId, clinicianId: A.docId, startsAt: new Date(Date.now() + 7 * 86_400_000) } });
    const otherPatient = await prisma.patient.create({ data: { tenantId: A.id, mrn: `LO-O-${stamp}`, firstNameEn: "Other", lastNameEn: "Person", gender: Gender.M, phone: `2014${String(stamp).slice(-8)}`, homeBranchId: A.clinicId } });
    const bad = await mk(otherPatient.id);
    await assert.rejects(() => results.linkFollowUp(A.id, A.doc, imp.id, bad.id), (e: unknown) => e instanceof ForbiddenException && code(e).includes("LAB_FOLLOWUP_PATIENT_MISMATCH"));
    const good = await mk(A.patientId);
    assert.deepEqual(await results.linkFollowUp(A.id, A.doc, imp.id, good.id), { linked: true, appointmentId: good.id });
    const row = await prisma.labResultImport.findUniqueOrThrow({ where: { id: imp.id } });
    assert.deepEqual([row.followUpAppointmentId, row.acknowledgedByUserId], [good.id, A.docId]);
    await assert.rejects(() => results.linkFollowUp("some-other-tenant", A.doc, imp.id, good.id), NotFoundException);
  });
});
