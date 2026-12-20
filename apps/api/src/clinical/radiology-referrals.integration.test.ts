import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { Gender, UserRole, VerificationStatus } from "@prisma/client";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { RecordShareService } from "../marketplace/record-share.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { RadiologyReferralsService } from "./radiology-referrals.service";
import { hashRxToken } from "./rx-verification-token";
import { bypassImmutable } from "../common/test-immutable-bypass.fixture";

const stamp = Date.now();
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const svc = new RadiologyReferralsService(p, new AuditService(p), new RecordShareService(p), new OutboxEventService(p));

const dir = join(process.cwd(), "openapi", "events");
const schema = (n: string) => JSON.parse(readFileSync(join(dir, `${n}.schema.json`), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(schema("envelope"));
const validators = new Map<string, ReturnType<typeof ajv.compile>>();
const validate = (ev: { type: string; aggregateType: string; aggregateId: string; payload: unknown }) => {
  if (!validators.has(ev.type)) validators.set(ev.type, ajv.compile(schema(ev.type)));
  const v = validators.get(ev.type)!;
  assert.ok(v({ eventId: "e", type: ev.type, aggregateType: ev.aggregateType, aggregateId: ev.aggregateId, target: "KIORLY", occurredAt: new Date().toISOString(), data: ev.payload }), `${ev.type}: ${JSON.stringify(v.errors)}`);
};

type T = { id: string; clinicId: string; patientId: string; doc: JwtUser; docId: string; other: JwtUser; unverified: JwtUser; supervisor: JwtUser };
const code = (e: unknown) => JSON.stringify((e as { getResponse?: () => unknown }).getResponse?.() ?? String(e));

async function makeTenant(tag: string): Promise<T> {
  const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
  const id = (await prisma.tenant.create({ data: { name: `RADREF ${tag} ${stamp}`, marketId: market.id, deploymentCell: "frankfurt", baseCurrency: "EGP" } })).id;
  const clinicId = (await prisma.clinic.create({ data: { tenantId: id, nameEn: `Rad Clinic ${tag}`, nameAr: "عيادة", addressEn: "x", addressAr: "ا", country: "EG", city: "Cairo", locationUrl: "https://maps.example/x", timezone: "Africa/Cairo", phone: `2011${stamp % 10000000}${tag.length}`, email: `radref.${tag}.${stamp}@example.com`, licenseNumber: `EG-RAD-${tag}-${stamp}`, defaultCurrency: "EGP" } })).id;
  const patientId = (await prisma.patient.create({ data: { tenantId: id, mrn: `RR-${tag}-${stamp}`, firstNameEn: "Synthetic", lastNameEn: `Patient${tag}`, gender: Gender.M, phone: `2012${String(stamp).slice(-8)}`, homeBranchId: clinicId, nationalId: `2900101123${tag === "A" ? "333" : "444"}` } })).id;
  const mk = (suffix: string, role: UserRole) => prisma.user.create({ data: { tenantId: id, email: `rr-${tag}-${suffix}-${stamp}@example.test`, passwordHash: "x", displayName: `Dr ${suffix} ${tag}`, role, profession: "PHYSICIAN" } });
  const [d, o, u, s] = [await mk("one", UserRole.PHYSICIAN), await mk("two", UserRole.PHYSICIAN), await mk("unver", UserRole.PHYSICIAN), await mk("sup", UserRole.GROUP_SUPERVISOR)];
  const ju = (x: { id: string; role: UserRole; email: string }) => ({ userId: x.id, tenantId: id, role: x.role, email: x.email }) as JwtUser;
  for (const x of [d, o, s]) await prisma.clinicianVerification.create({ data: { userId: x.id, tenantId: id, status: VerificationStatus.VERIFIED, verifiedProfession: "PHYSICIAN", nextReverifyAt: new Date(Date.now() + 86_400_000 * 90), verifiedAt: new Date(), syndicateNumber: `SYN-${tag}-${x.id.slice(-4)}` } });
  return { id, clinicId, patientId, doc: ju(d), docId: d.id, other: ju(o), unverified: ju(u), supervisor: ju(s) };
}
const grantConsent = (t: T) => prisma.patientRecordShareConsent.upsert({ where: { patientId_scope: { patientId: t.patientId, scope: "RADIOLOGY_REFERRALS" } }, create: { tenantId: t.id, patientId: t.patientId, scope: "RADIOLOGY_REFERRALS", granted: true, source: "test" }, update: { granted: true, revokedAt: null } });
const events = (t: T, type: string) => prisma.outboxEvent.findMany({ where: { tenantId: t.id, type }, orderBy: { createdAt: "asc" } });
const draft = (t: T, exam: string, extra: Record<string, unknown> = {}, user = t.doc) =>
  svc.createDraft(t.id, user, { clinicId: t.clinicId, patientId: t.patientId, modality: "XR", exams: [{ nameEn: exam, laterality: "NA" }], ...extra });
const tokenOf = (verifyUrl: string | null) => decodeURIComponent(verifyUrl!.split("/radiology-referral/")[1]!);

describe("Radiology referrals (Clinic): real database", () => {
  let A: T;
  let B: T;
  before(async () => {
    await prisma.$connect();
    A = await makeTenant("A");
    B = await makeTenant("B");
    await grantConsent(A);
    await grantConsent(B);
  });
  after(async () => {
    for (const t of [A, B]) {
      if (!t) continue;
      await bypassImmutable(prisma, (tx) => tx.radiologyReferralSnapshot.deleteMany({ where: { tenantId: t.id } })).catch(() => undefined);
      for (const m of ["radiologyReferralVerificationToken", "radiologyReferralSnapshot", "radiologyReferral", "outboxEvent", "auditLog", "patientRecordShareConsent", "clinicianVerification"] as const) {
        await (prisma[m] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }).deleteMany({ where: { tenantId: t.id } }).catch(() => undefined);
      }
      await prisma.patient.deleteMany({ where: { tenantId: t.id } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { tenantId: t.id } }).catch(() => undefined);
      await prisma.clinic.deleteMany({ where: { tenantId: t.id } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t.id } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("default: the referral gate is fail-closed (ENFORCE)", async () => {
    assert.equal((await prisma.tenant.findUniqueOrThrow({ where: { id: A.id } })).radiologyReferralRequireVerifiedPrescriber, "ENFORCE");
  });

  it("draft: modality, priority and examinations are validated; another tenant's patient is not found", async () => {
    await assert.rejects(() => draft(A, "Chest X-ray", { modality: "LASER" }), BadRequestException);
    await assert.rejects(() => draft(A, "Chest X-ray", { priority: "ASAP" }), BadRequestException);
    await assert.rejects(() => svc.createDraft(A.id, A.doc, { clinicId: A.clinicId, patientId: A.patientId, modality: "XR", exams: [] }), BadRequestException);
    await assert.rejects(() => svc.createDraft(A.id, A.doc, { clinicId: A.clinicId, patientId: A.patientId, modality: "XR", exams: [{ nameEn: "x" }] }), BadRequestException);
    await assert.rejects(() => svc.createDraft(A.id, A.doc, { clinicId: A.clinicId, patientId: A.patientId, modality: "XR", clinicalInfo: "x".repeat(501), exams: [{ nameEn: "Chest X-ray" }] }), BadRequestException);
    await assert.rejects(() => svc.createDraft(A.id, A.doc, { clinicId: A.clinicId, patientId: B.patientId, modality: "XR", exams: [{ nameEn: "Chest X-ray" }] }), NotFoundException);
    const d = await draft(A, "Skull X-ray", { clinicalInfo: "  headache  ", priority: "URGENT" });
    assert.equal(d.status, "DRAFT");
    assert.equal(d.version, 0);
    assert.equal(d.clinicalInfo, "headache");
    const upd = await svc.updateDraft(A.id, A.doc, d.id, { modality: "CT", exams: [{ nameEn: "CT head", contrast: false }] });
    assert.equal(upd.modality, "CT");
    await assert.rejects(() => svc.updateDraft(A.id, A.other, d.id, { priority: "STAT" }), ForbiddenException);
  });

  it("consent: issuing without the patient's radiology consent is refused and writes nothing", async () => {
    await prisma.patientRecordShareConsent.update({ where: { patientId_scope: { patientId: A.patientId, scope: "RADIOLOGY_REFERRALS" } }, data: { granted: false } });
    const d = await draft(A, "Wrist X-ray");
    await assert.rejects(() => svc.issue(A.id, A.doc, d.id), (e) => code(e).includes("RADIOLOGY_REFERRAL_NO_CONSENT") && e instanceof ConflictException);
    assert.equal(await prisma.radiologyReferralSnapshot.count({ where: { referralId: d.id } }), 0);
    assert.equal((await events(A, "RadiologyReferralIssued")).length, 0);
    assert.equal((await prisma.radiologyReferral.findUniqueOrThrow({ where: { id: d.id } })).status, "DRAFT");
    await grantConsent(A);
    // a LAB_RESULTS consent is not a radiology consent
    await prisma.patientRecordShareConsent.update({ where: { patientId_scope: { patientId: A.patientId, scope: "RADIOLOGY_REFERRALS" } }, data: { granted: false } });
    await prisma.patientRecordShareConsent.upsert({ where: { patientId_scope: { patientId: A.patientId, scope: "LAB_RESULTS" } }, create: { tenantId: A.id, patientId: A.patientId, scope: "LAB_RESULTS", granted: true, source: "test" }, update: { granted: true } });
    await assert.rejects(() => svc.issue(A.id, A.doc, d.id), (e) => code(e).includes("RADIOLOGY_REFERRAL_NO_CONSENT"));
    await grantConsent(A);
  });

  it("gate: an unverified clinician cannot issue (ENFORCE), WARN issues with an audit event, OFF issues; nothing is written on refusal", async () => {
    const d = await draft(A, "Ankle X-ray", {}, A.unverified);
    await assert.rejects(() => svc.issue(A.id, A.unverified, d.id), (e) => e instanceof ForbiddenException && code(e).includes("PRACTITIONER_NOT_VERIFIED") && code(e).includes("NOT_VERIFIED"));
    assert.equal(await prisma.radiologyReferralSnapshot.count({ where: { referralId: d.id } }), 0);
    assert.equal((await events(A, "RadiologyReferralIssued")).filter((e) => (e.payload as { referralId: string }).referralId === d.id).length, 0);

    await prisma.tenant.update({ where: { id: A.id }, data: { radiologyReferralRequireVerifiedPrescriber: "WARN" } });
    const r = await svc.issue(A.id, A.unverified, d.id);
    assert.equal(r.version, 1);
    assert.equal(r.warnings.length, 1);
    assert.equal(await prisma.auditLog.count({ where: { tenantId: A.id, action: "RADIOLOGY_REFERRAL_PRESCRIBER_NOT_VERIFIED_WARN", resourceId: d.id } }), 1);
    const snap = await prisma.radiologyReferralSnapshot.findFirstOrThrow({ where: { referralId: d.id } });
    assert.match(snap.prescriberVerification ?? "", /^NONE:NOT_VERIFIED$/);
    assert.equal((JSON.parse(snap.canonicalJson) as { prescriber: { licenceVerified: boolean } }).prescriber.licenceVerified, false);

    await prisma.tenant.update({ where: { id: A.id }, data: { radiologyReferralRequireVerifiedPrescriber: "OFF" } });
    const d2 = await draft(A, "Foot X-ray", {}, A.unverified);
    assert.equal((await svc.issue(A.id, A.unverified, d2.id)).warnings.length, 0);
    await prisma.tenant.update({ where: { id: A.id }, data: { radiologyReferralRequireVerifiedPrescriber: "ENFORCE" } });
  });

  let issuedId = "";
  let issuedToken = "";
  it("issue: immutable hashed snapshot v1, hashed opaque reference, contract-valid event WITHOUT the reference; idempotent", async () => {
    const d = await draft(A, "Chest X-ray PA", { clinicalInfo: "Cough 3 weeks", priority: "ROUTINE" });
    const r = await svc.issue(A.id, A.doc, d.id);
    issuedId = d.id;
    assert.equal(r.alreadyIssued, false);
    assert.equal(r.version, 1);
    assert.equal(r.trustLevel, "PLATFORM_ATTESTED");
    assert.equal(r.warnings.length, 0);
    assert.ok(r.verifyUrl?.includes("/radiology-referral/"));
    issuedToken = tokenOf(r.verifyUrl);

    const snap = await prisma.radiologyReferralSnapshot.findFirstOrThrow({ where: { referralId: d.id, version: 1 } });
    assert.equal(snap.status, "ISSUED");
    assert.equal(snap.digestSha256, r.digestSha256);
    assert.equal(snap.prescriberVerification, "VERIFIED");
    const content = JSON.parse(snap.canonicalJson) as { modality: string; exams: { nameEn: string }[]; prescriber: { licenceNo: string; licenceVerified: boolean }; patient: { ref: string } };
    assert.equal(content.modality, "XR");
    assert.equal(content.exams[0]!.nameEn, "Chest X-ray PA");
    assert.equal(content.prescriber.licenceVerified, true);
    assert.match(content.prescriber.licenceNo, /^SYN-A-/);
    assert.equal(content.patient.ref, A.patientId);
    assert.ok(snap.validUntil.getTime() - snap.issuedAt.getTime() === 30 * 86_400_000, "default validity 30 days");

    const tok = await prisma.radiologyReferralVerificationToken.findMany({ where: { referralId: d.id } });
    assert.equal(tok.length, 1);
    assert.equal(tok[0]!.tokenHash, hashRxToken(issuedToken));
    assert.notEqual(tok[0]!.tokenHash, issuedToken, "only the hash is stored");

    const evs = (await events(A, "RadiologyReferralIssued")).filter((e) => e.aggregateId === d.id);
    assert.equal(evs.length, 1);
    validate({ type: evs[0]!.type, aggregateType: evs[0]!.aggregateType, aggregateId: evs[0]!.aggregateId, payload: evs[0]!.payload });
    const payload = evs[0]!.payload as Record<string, unknown>;
    assert.equal(payload.referralId, d.id);
    assert.equal(payload.digestSha256, snap.digestSha256);
    assert.match(String(payload.consentToken), /^rsc_/);
    const serialised = JSON.stringify(evs[0]);
    assert.ok(!serialised.includes(issuedToken), "the opaque reference is never in an event");
    assert.ok(!serialised.includes(tok[0]!.tokenHash), "nor is its hash");
    assert.ok(!serialised.includes("Chest X-ray") && !serialised.includes("Cough"), "no exam text or clinical information in the event");

    const again = await svc.issue(A.id, A.doc, d.id);
    assert.equal(again.alreadyIssued, true);
    assert.equal(again.version, 1);
    assert.equal(again.verifyUrl, null, "the reference is shown once, at issue");
    assert.equal(await prisma.radiologyReferralSnapshot.count({ where: { referralId: d.id } }), 1);
    assert.equal((await events(A, "RadiologyReferralIssued")).filter((e) => e.aggregateId === d.id).length, 1);
    assert.equal(await prisma.auditLog.count({ where: { tenantId: A.id, action: "RADIOLOGY_REFERRAL_ISSUED", resourceId: d.id } }), 1);
  });

  it("the snapshot content is immutable at the database (trigger); its state can still change", async () => {
    const snap = await prisma.radiologyReferralSnapshot.findFirstOrThrow({ where: { referralId: issuedId, version: 1 } });
    await assert.rejects(() => prisma.radiologyReferralSnapshot.update({ where: { id: snap.id }, data: { canonicalJson: snap.canonicalJson.replace("Cough", "Fever") } }), /immutable/i);
    await assert.rejects(() => prisma.radiologyReferralSnapshot.update({ where: { id: snap.id }, data: { digestSha256: "0".repeat(64) } }), /immutable/i);
    assert.equal((await svc.get(A.id, issuedId)).snapshots[0]!.integrityOk, true);
  });

  it("public verification: VALID by reference, uniform 404 for unknown or malformed, tenant-neutral, minimal PHI", async () => {
    const v = await svc.verifyPublic(issuedToken);
    assert.equal(v.status, "VALID");
    assert.equal(v.modality, "XR");
    assert.deepEqual(v.exams, ["Chest X-ray PA"]);
    assert.match(v.patientInitials, /^S\.P$/);
    assert.ok(!JSON.stringify(v).includes(A.patientId));
    for (const bad of ["", "short", "x".repeat(30), "a".repeat(100), "../../etc/passwd-aaaaaaaaaaaaaaa"]) await assert.rejects(() => svc.verifyPublic(bad), NotFoundException);
    assert.equal((await prisma.radiologyReferralVerificationToken.findFirstOrThrow({ where: { referralId: issuedId } })).viewCount, 1);
  });

  it("duplicates: an open referral for the same examination blocks a second one unless acknowledged (audited)", async () => {
    const d = await draft(A, "chest x-ray pa");
    await assert.rejects(() => svc.issue(A.id, A.doc, d.id), (e) => e instanceof ConflictException && code(e).includes("RADIOLOGY_REFERRAL_DUPLICATE") && code(e).includes(issuedId));
    assert.equal(await prisma.radiologyReferralSnapshot.count({ where: { referralId: d.id } }), 0);
    const r = await svc.issue(A.id, A.doc, d.id, { acknowledgeDuplicates: true });
    assert.equal(r.version, 1);
    // a different modality for the same patient is not a duplicate
    const ct = await draft(A, "Chest X-ray PA", { modality: "CT" });
    assert.equal((await svc.issue(A.id, A.doc, ct.id)).version, 1);
    await svc.cancel(A.id, A.doc, d.id, { reasonCode: "DUPLICATE", reason: "test cleanup" });
    await svc.cancel(A.id, A.doc, ct.id, { reasonCode: "DUPLICATE", reason: "test cleanup" });
  });

  it("amend: version 2, version 1 superseded, its reference revoked, Superseded + Issued events valid; only the owner or a supervisor", async () => {
    await assert.rejects(() => svc.amend(A.id, A.other, issuedId, { clinicalInfo: "Cough and fever" }), (e) => e instanceof ForbiddenException && code(e).includes("RADIOLOGY_REFERRAL_NOT_OWNER"));
    await assert.rejects(() => svc.amend(A.id, A.doc, issuedId, { reasonCode: "WHIM" as never }), BadRequestException);
    const r = await svc.amend(A.id, A.doc, issuedId, { clinicalInfo: "Cough and fever", exams: [{ nameEn: "Chest X-ray PA and lateral" }] });
    assert.equal(r.version, 2);
    assert.ok(r.verifyUrl);
    const newToken = tokenOf(r.verifyUrl);
    assert.notEqual(newToken, issuedToken);
    const [v1, v2] = await Promise.all([prisma.radiologyReferralSnapshot.findFirstOrThrow({ where: { referralId: issuedId, version: 1 } }), prisma.radiologyReferralSnapshot.findFirstOrThrow({ where: { referralId: issuedId, version: 2 } })]);
    assert.equal(v1.status, "SUPERSEDED");
    assert.equal(v1.supersedeReasonCode, "AMENDED");
    assert.equal(v2.status, "ISSUED");
    assert.equal(v2.previousSnapshotId, v1.id);
    assert.equal((JSON.parse(v2.canonicalJson) as { previousDigest: string }).previousDigest, v1.digestSha256);
    assert.equal((await svc.verifyPublic(issuedToken)).status, "SUPERSEDED");
    assert.equal((await svc.verifyPublic(newToken)).status, "VALID");

    const sup = (await events(A, "RadiologyReferralSuperseded")).filter((e) => e.aggregateId === issuedId);
    assert.equal(sup.length, 1);
    validate({ type: sup[0]!.type, aggregateType: sup[0]!.aggregateType, aggregateId: sup[0]!.aggregateId, payload: sup[0]!.payload });
    assert.equal((sup[0]!.payload as { supersededBy: string }).supersededBy, `${issuedId}:v2`);
    const iss = (await events(A, "RadiologyReferralIssued")).filter((e) => e.aggregateId === issuedId);
    assert.equal(iss.length, 2);
    validate({ type: iss[1]!.type, aggregateType: iss[1]!.aggregateType, aggregateId: iss[1]!.aggregateId, payload: iss[1]!.payload });
    assert.equal((iss[1]!.payload as { referralId: string }).referralId, `${issuedId}:v2`);
    assert.ok(!JSON.stringify(iss).includes(newToken) && !JSON.stringify(sup).includes(newToken));

    // a modality change is recorded as such; a supervisor may amend another doctor's referral
    const r3 = await svc.amend(A.id, A.supervisor, issuedId, { modality: "CT" });
    assert.equal(r3.version, 3);
    assert.equal((await prisma.radiologyReferralSnapshot.findFirstOrThrow({ where: { referralId: issuedId, version: 2 } })).supersedeReasonCode, "MODALITY_CHANGED");
    assert.equal((await prisma.radiologyReferral.findUniqueOrThrow({ where: { id: issuedId } })).modality, "CT");
  });

  it("amend is fail-closed too: an unverified clinician (ENFORCE) cannot amend even as a supervisor-owned referral", async () => {
    const d = await draft(A, "Pelvis X-ray", {}, A.supervisor);
    await svc.issue(A.id, A.supervisor, d.id);
    await prisma.clinicianVerification.update({ where: { userId: A.supervisor.userId }, data: { status: VerificationStatus.EXPIRED } });
    await assert.rejects(() => svc.amend(A.id, A.supervisor, d.id, { clinicalInfo: "changed" }), (e) => e instanceof ForbiddenException && code(e).includes("PRACTITIONER_NOT_VERIFIED"));
    assert.equal(await prisma.radiologyReferralSnapshot.count({ where: { referralId: d.id } }), 1);
  });

  it("cancel: closed reason code and reason required, reference revoked for real, Cancelled event valid, idempotent; no later issue or amend", async () => {
    await assert.rejects(() => svc.cancel(A.id, A.doc, issuedId, { reasonCode: "WHIM" as never, reason: "x1x" }), BadRequestException);
    await assert.rejects(() => svc.cancel(A.id, A.doc, issuedId, { reasonCode: "OTHER", reason: "  " }), BadRequestException);
    await assert.rejects(() => svc.cancel(A.id, A.other, issuedId, { reasonCode: "OTHER", reason: "not mine" }), ForbiddenException);
    const live = await prisma.radiologyReferralVerificationToken.findFirstOrThrow({ where: { referralId: issuedId, revokedAt: null } });
    const r = await svc.cancel(A.id, A.doc, issuedId, { reasonCode: "ISSUED_IN_ERROR", reason: "Wrong patient" });
    assert.deepEqual([r.cancelled, r.alreadyCancelled, r.version, r.revokedTokens], [true, false, 3, 1]);
    assert.ok((await prisma.radiologyReferralVerificationToken.findUniqueOrThrow({ where: { id: live.id } })).revokedAt);
    const snap = await prisma.radiologyReferralSnapshot.findFirstOrThrow({ where: { referralId: issuedId, version: 3 } });
    assert.equal(snap.status, "CANCELLED");
    assert.equal(snap.cancelReasonCode, "ISSUED_IN_ERROR");
    const evs = (await events(A, "RadiologyReferralCancelled")).filter((e) => e.aggregateId === issuedId);
    assert.equal(evs.length, 1);
    validate({ type: evs[0]!.type, aggregateType: evs[0]!.aggregateType, aggregateId: evs[0]!.aggregateId, payload: evs[0]!.payload });
    assert.deepEqual([(evs[0]!.payload as { referralId: string }).referralId, (evs[0]!.payload as { reasonCode: string }).reasonCode], [`${issuedId}:v3`, "ISSUED_IN_ERROR"]);
    assert.ok(!JSON.stringify(evs[0]).includes("Wrong patient"), "the free-text reason never leaves the Clinic");

    const again = await svc.cancel(A.id, A.doc, issuedId, { reasonCode: "OTHER", reason: "again" });
    assert.equal(again.alreadyCancelled, true);
    assert.equal((await events(A, "RadiologyReferralCancelled")).filter((e) => e.aggregateId === issuedId).length, 1);
    await assert.rejects(() => svc.amend(A.id, A.doc, issuedId, { clinicalInfo: "x" }), (e) => e instanceof ConflictException && code(e).includes("RADIOLOGY_REFERRAL_NOT_ISSUED"));
    await assert.rejects(() => svc.issue(A.id, A.doc, issuedId), (e) => e instanceof ConflictException && code(e).includes("RADIOLOGY_REFERRAL_CANCELLED"));
    assert.equal((await svc.verifyPublic(issuedToken)).status, "SUPERSEDED", "an earlier version's reference stays revoked as superseded");
    const cancelledRef = await prisma.radiologyReferralVerificationToken.findUniqueOrThrow({ where: { id: live.id } });
    assert.equal(cancelledRef.revokeReason, "CANCELLED");
  });

  it("cancelling a draft that was never issued sends nothing", async () => {
    const d = await draft(A, "Hand X-ray");
    const before = (await events(A, "RadiologyReferralCancelled")).length;
    const r = await svc.cancel(A.id, A.doc, d.id, { reasonCode: "CLINICAL_CHANGE", reason: "not needed" });
    assert.deepEqual([r.cancelled, r.version], [true, 0]);
    assert.equal((await events(A, "RadiologyReferralCancelled")).length, before);
    assert.equal((await prisma.radiologyReferral.findUniqueOrThrow({ where: { id: d.id } })).status, "CANCELLED");
  });

  it("tenant isolation: another organisation cannot read, issue, amend or cancel a referral", async () => {
    const d = await draft(A, "Shoulder X-ray");
    await assert.rejects(() => svc.get(B.id, d.id), NotFoundException);
    await assert.rejects(() => svc.issue(B.id, B.doc, d.id), NotFoundException);
    await assert.rejects(() => svc.amend(B.id, B.doc, d.id, { clinicalInfo: "x" }), NotFoundException);
    await assert.rejects(() => svc.cancel(B.id, B.doc, d.id, { reasonCode: "OTHER", reason: "nope" }), NotFoundException);
    assert.equal((await svc.list(B.id, {})).length, 0);
    assert.ok((await svc.list(A.id, { patientId: A.patientId })).length >= 5);
    assert.equal((await svc.list(A.id, { status: "NOT_A_STATUS" })).length >= 5, true, "an unknown status filter is ignored, not an error");
  });

  it("a sample patient cannot be referred electronically", async () => {
    await prisma.patient.update({ where: { id: B.patientId }, data: { isSample: true } });
    const d = await draft(B, "Spine X-ray");
    await assert.rejects(() => svc.issue(B.id, B.doc, d.id), (e) => e instanceof ConflictException && code(e).includes("RADIOLOGY_REFERRAL_SAMPLE"));
    await prisma.patient.update({ where: { id: B.patientId }, data: { isSample: false } });
  });
});
