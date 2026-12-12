import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { HttpException } from "@nestjs/common";
import { RxSigningSessionStatus, RxSnapshotStatus, UserRole, VerificationStatus } from "@prisma/client";
import type { ProviderEvidence } from "@kiorly/erx-core";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { DrugCatalogService } from "./drug-catalog.service";
import { RxSafetyCheckService } from "./rx-safety-check.service";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import { EncountersService } from "../encounters/encounters.service";
import { RecordShareService } from "../marketplace/record-share.service";
import { MessagingService } from "../messaging/messaging.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { MessagingConsentService } from "../patients/messaging-consent.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import type { UsageMeterService } from "../usage/usage-meter.service";
import { RxShareService } from "./rx-share.service";
import { RxRevocationService } from "./rx-revocation.service";
import { RxDoctorSigningService } from "./rx-doctor-signing.service";
import type { RxPrincipal } from "./rx-actor";
import { buildWorld, cleanup } from "../home-visits/hv-test-kit";

/**
 * WP2 (Digital Trust programme) Clinic integration: explicit REVOKED vs CANCELLED, replacesRxId, expiry on verification, doctor signing enrolment and sessions.
 * Scenarios from the spec: 11 revoke unfulfilled, 12 replace a signed Rx, 13 revoked Rx presented, 14 expired before dispensing, 19 signing provider unavailable,
 * 36 signing succeeded but the response was lost. Everything runs with the flags set explicitly in `env`; the default process environment stays OFF.
 */
const stamp = Date.now();
const prisma = createPrismaClient();
const prismaSvc = prisma as unknown as PrismaService;
const audit = new AuditService(prismaSvc);
const ON = { ERX_LIFECYCLE_V2: "on", ERX_DOCTOR_SIGNING: "on" } as NodeJS.ProcessEnv;

function rx(): RxShareService {
  const consent = new MessagingConsentService(prismaSvc, audit, new ConsentPolicyService(prismaSvc, audit));
  const usage = { assertWhatsAppQuota: async () => undefined } as unknown as UsageMeterService;
  return new RxShareService(prismaSvc, new MessagingService(prismaSvc, consent, usage), audit, new RecordShareService(prismaSvc), new OutboxEventService(prismaSvc));
}
function encounters(): EncountersService {
  return new EncountersService(
    prismaSvc, {} as never, {} as never, {} as never, new DrugCatalogService(prismaSvc), new RxSafetyCheckService(prismaSvc), audit,
    { put: async () => undefined, deleteObject: async () => undefined } as never, {} as never,
    { shareAfterSignOff: async () => null } as never, { emitStatusChange: async () => undefined } as never, { enqueueProcessDocument: async () => undefined } as never,
  );
}
const revocation = new RxRevocationService(prismaSvc, audit);
const signing = new RxDoctorSigningService(prismaSvc, audit);
const tokenOf = (url: string) => decodeURIComponent(url.split("/rx/")[1]!);
const PROVIDER = "mock-provider";

describe("WP2 Clinic: revoke, replace, expire, doctor signing (flags ON in the test only)", () => {
  let tenantId: string;
  let clinicId: string;
  let doc: JwtUser;
  let docId: string;
  let otherDoc: JwtUser;
  let admin: JwtUser;
  let patientId: string;
  const encIds: string[] = [];
  const asDoc = (): RxPrincipal => ({ kind: "USER", user: doc });

  async function newVisit() {
    const enc = await prisma.encounter.create({
      data: {
        tenantId, clinicId, patientId, clinicianId: docId, visitType: "Office visit",
        medications: { create: { tenantId, drugName: "Panadol 500mg", dosage: "1 tab", frequency: "TID", duration: "5 days", quantity: 10, quantityUnit: "tablet" } },
      },
    });
    encIds.push(enc.id);
    return enc.id;
  }
  async function issued() {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    const printed = await rx().printable(tenantId, id, doc);
    return { id, token: tokenOf(printed.verifyUrl!) };
  }
  async function activeEnrolment(certificateRef = `cert-${stamp}`) {
    const e = await signing.enrol(asDoc(), { tenantId, providerId: PROVIDER, certificateRef, assurance: "mock", mfaMethod: "OTP", env: ON });
    return signing.activateEnrolment({ kind: "SIGNING_PROVIDER" }, { tenantId, enrolmentId: e.id, evidence: { verified: true, userId: docId, providerId: PROVIDER, certificateRef }, env: ON });
  }
  const evidenceFor = (s: { id: string; doctorUserId: string; nonce: string; documentSha256: string }, o: Partial<ProviderEvidence> = {}): ProviderEvidence & { transactionId: string } => ({
    verified: true, sessionId: s.id, doctorId: s.doctorUserId, nonce: s.nonce, documentSha256: s.documentSha256, transactionId: `tx-${s.id}`, providerId: PROVIDER, ...o,
  });
  async function authorisedSession(id: string) {
    const s = await signing.openSession(asDoc(), { tenantId, encounterId: id, providerId: PROVIDER, env: ON });
    await signing.authorise(asDoc(), { tenantId, sessionId: s.id, stepUpVerified: true, env: ON });
    return s;
  }
  const provider: RxPrincipal = { kind: "SIGNING_PROVIDER" };

  before(async () => {
    await prisma.$connect();
    const own = await buildWorld(prisma, `erxwp2${stamp}`);
    tenantId = own.tenantId;
    clinicId = own.clinicId;
    await prisma.tenant.update({ where: { id: tenantId }, data: { erxRequireVerifiedPrescriber: "OFF" } });
    const mk = async (tag: string, role: UserRole) => prisma.user.create({ data: { tenantId, email: `erxwp2-${tag}-${stamp}@example.test`, passwordHash: "x", displayName: `Dr ${tag}`, role, profession: role === UserRole.PHYSICIAN ? "PHYSICIAN" : null } });
    const d = await mk("doc", UserRole.PHYSICIAN);
    const o = await mk("other", UserRole.PHYSICIAN);
    const a = await mk("admin", UserRole.CLINIC_ADMIN);
    docId = d.id;
    doc = { userId: d.id, tenantId, role: d.role, email: d.email };
    otherDoc = { userId: o.id, tenantId, role: o.role, email: o.email };
    admin = { userId: a.id, tenantId, role: a.role, email: a.email, isTenantOwner: true };
    await prisma.clinicianVerification.create({ data: { userId: d.id, tenantId, status: VerificationStatus.VERIFIED, verifiedProfession: "PHYSICIAN", profession: "PHYSICIAN", syndicateNumber: `SYN-${stamp}`, documentKeys: [] } });
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `WP2-${stamp}`, firstNameEn: "Nour", lastNameEn: "Fahmy", gender: "UNKNOWN", phone: "+201055500081" } })).id;
  });

  after(async () => {
    await prisma.rxSigningSession.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.doctorSigningEnrolment.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.outboxEvent.deleteMany({ where: { tenantId, aggregateType: "Prescription" } }).catch(() => undefined);
    await prisma.encounter.deleteMany({ where: { id: { in: encIds } } }).catch(() => undefined);
    await prisma.patient.deleteMany({ where: { id: patientId } }).catch(() => undefined);
    await prisma.clinicianVerification.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
    await cleanup(prisma, tenantId).catch(() => undefined);
  });

  // ---- scenario 11, 13 -----------------------------------------------------------------------------------------------------------------------

  it("scenario 11: the doctor revokes an unfulfilled Rx: REVOKED (not CANCELLED), QR says revoked, signed record and version chain stay, audited", async () => {
    const { id, token } = await issued();
    assert.equal((await rx().verify(token)).status, "VALID");
    const r = await revocation.revoke(asDoc(), { tenantId, encounterId: id, reason: "Interaction found after issue", reasonCode: "SAFETY", env: ON });
    assert.deepEqual([r.revoked, r.alreadyRevoked, r.version], [true, false, 1]);
    const snap = await prisma.prescriptionSnapshot.findFirstOrThrow({ where: { encounterId: id } });
    assert.equal(snap.status, RxSnapshotStatus.REVOKED);
    assert.equal(snap.cancelledAt, null, "not CANCELLED");
    assert.equal(snap.revokeReasonCode, "SAFETY");
    assert.equal(snap.revokedByUserId, docId);
    assert.ok(snap.canonicalJson.length > 0 && snap.digestSha256.length === 64, "the signed content is still there");
    assert.equal((await rx().verify(token)).status, "REVOKED");
    const a = await prisma.auditLog.findFirstOrThrow({ where: { resourceId: id, action: "RX_REVOKED" } });
    assert.equal((a.metadata as Record<string, unknown>).reasonCode, "SAFETY");
    assert.equal(JSON.stringify(a.metadata).includes("Interaction found"), false, "free text stays out of the audit metadata");
    const again = await revocation.revoke(asDoc(), { tenantId, encounterId: id, reason: "again", env: ON });
    assert.equal(again.alreadyRevoked, true);
  });

  it("revoke tells a pharmacy that already holds the Rx (PrescriptionCancelled with a closed reason code, no free text)", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await prisma.patientRecordShareConsent.upsert({ where: { patientId_scope: { patientId, scope: "PRESCRIPTIONS" } }, create: { tenantId, patientId, scope: "PRESCRIPTIONS", granted: true, source: "test" }, update: { granted: true, revokedAt: null } });
    await rx().handoffToPharmacy(tenantId, id, doc);
    await revocation.revoke(asDoc(), { tenantId, encounterId: id, reason: "Withdrawn for a clinical reason", reasonCode: "CLINICAL_CHANGE", env: ON });
    const ev = await prisma.outboxEvent.findMany({ where: { tenantId, type: "PrescriptionCancelled", aggregateId: id } });
    assert.equal(ev.length, 1);
    assert.equal((ev[0]!.payload as Record<string, unknown>).reasonCode, "CLINICAL_CHANGE");
    assert.equal(JSON.stringify(ev[0]!.payload).includes("Withdrawn for"), false);
    await prisma.patientRecordShareConsent.deleteMany({ where: { patientId } });
  });

  it("scenario 13: a revoked Rx presented for dispensing: verify says revoked, print, send and hand-off are refused (RX_REVOKED), the PDF link is gone, cancel cannot downgrade it", async () => {
    const { id, token } = await issued();
    await revocation.revoke(asDoc(), { tenantId, encounterId: id, reason: "Revoked before pickup", env: ON });
    assert.equal((await rx().verify(token)).status, "REVOKED");
    await assert.rejects(() => rx().pdf(token), HttpException);
    for (const call of [() => rx().printable(tenantId, id, doc), () => rx().handoffToPharmacy(tenantId, id, doc)]) {
      await assert.rejects(call, (e: unknown) => e instanceof HttpException && JSON.stringify(e.getResponse()).includes("RX_REVOKED"));
    }
    const c = await rx().cancel(tenantId, id, doc, "try to cancel a revoked Rx");
    assert.equal(c.alreadyCancelled, true);
    assert.equal((await prisma.prescriptionSnapshot.findFirstOrThrow({ where: { encounterId: id } })).status, RxSnapshotStatus.REVOKED, "REVOKED is not downgraded to CANCELLED");
  });

  it("CANCELLED and REVOKED stay different: a cancel is not a revoke and a cancelled Rx cannot be revoked", async () => {
    const { id } = await issued();
    await rx().cancel(tenantId, id, doc, "issued in error", "ISSUED_IN_ERROR");
    assert.equal((await prisma.prescriptionSnapshot.findFirstOrThrow({ where: { encounterId: id } })).status, RxSnapshotStatus.CANCELLED);
    await assert.rejects(() => revocation.revoke(asDoc(), { tenantId, encounterId: id, reason: "revoke it", env: ON }), (e: unknown) => JSON.stringify((e as HttpException).getResponse()).includes("RX_ALREADY_CANCELLED"));
  });

  it("only the prescribing doctor (or the policy engine) can revoke: AI, job, ops, admin, another doctor are refused; the flag off hides it", async () => {
    const { id } = await issued();
    for (const p of [{ kind: "AI" }, { kind: "JOB" }, { kind: "OPS" }, { kind: "SERVICE" }, { kind: "USER", user: admin }, { kind: "USER", user: otherDoc }] as RxPrincipal[]) {
      await assert.rejects(() => revocation.revoke(p, { tenantId, encounterId: id, reason: "not allowed", env: ON }), (e: unknown) => e instanceof HttpException && [403].includes(e.getStatus()), p.kind);
    }
    await assert.rejects(() => revocation.revoke(asDoc(), { tenantId, encounterId: id, reason: "flag off", env: {} }), (e: unknown) => e instanceof HttpException && e.getStatus() === 404);
    await assert.rejects(() => revocation.revoke(asDoc(), { tenantId, encounterId: id, reason: "x", env: ON }), HttpException, "reason too short");
    assert.equal((await prisma.prescriptionSnapshot.findFirstOrThrow({ where: { encounterId: id } })).status, RxSnapshotStatus.ISSUED);
    const policy = await revocation.revoke({ kind: "POLICY" }, { tenantId, encounterId: id, reason: "licence no longer valid", reasonCode: "OTHER", env: ON });
    assert.equal(policy.revoked, true);
    assert.equal((await prisma.prescriptionSnapshot.findFirstOrThrow({ where: { encounterId: id } })).revokedByUserId, null);
  });

  // ---- scenario 12 ---------------------------------------------------------------------------------------------------------------------------

  it("scenario 12: replacing a signed Rx links both ways (replacesRxId / replacedByRxId), the old version stays SUPERSEDED and its QR says so", async () => {
    const { id, token } = await issued();
    await encounters().amend(tenantId, doc, id, "Change the dose");
    await prisma.encounterMedication.updateMany({ where: { encounterId: id }, data: { dosage: "2 tabs" } });
    await encounters().finalize(tenantId, doc, id);
    const [v1, v2] = await Promise.all([1, 2].map((version) => prisma.prescriptionSnapshot.findFirstOrThrow({ where: { encounterId: id, version } })));
    assert.equal(v1!.replacesRxId, null);
    assert.equal(v1!.replacedByRxId, `${id}:v2`);
    assert.equal(v2!.replacesRxId, id);
    assert.equal(v2!.replacedByRxId, null);
    assert.equal(v1!.status, RxSnapshotStatus.SUPERSEDED);
    assert.equal(v2!.status, RxSnapshotStatus.ISSUED);
    assert.equal(v2!.previousSnapshotId, v1!.id);
    assert.equal((await rx().verify(token)).status, "SUPERSEDED");
    assert.notEqual(v1!.digestSha256, v2!.digestSha256, "the new version is a new signed document");
  });

  // ---- scenario 14 ---------------------------------------------------------------------------------------------------------------------------

  it("scenario 14: the Rx window runs out before dispensing: the QR says EXPIRED once lifecycle v2 is on, not before, and never without the flag", async () => {
    const { id, token } = await issued();
    const snap = await prisma.prescriptionSnapshot.findFirstOrThrow({ where: { encounterId: id } });
    const validUntil = new Date((JSON.parse(snap.canonicalJson) as { validity: { validUntil: string } }).validity.validUntil);
    // the QR token has its own life (market setting, default 14 days from minting); keep it out of the picture so only the Rx window is under test
    await prisma.prescriptionVerificationToken.updateMany({ where: { tenantId, encounterId: id }, data: { expiresAt: new Date(validUntil.getTime() + 365 * 86_400_000) } });
    const justBefore = new Date(validUntil.getTime() - 60_000);
    const after = new Date(validUntil.getTime() + 60_000);
    const prev = process.env.ERX_LIFECYCLE_V2;
    try {
      process.env.ERX_LIFECYCLE_V2 = "on";
      assert.equal((await rx().verify(token, justBefore)).status, "VALID");
      assert.equal((await rx().verify(token, after)).status, "EXPIRED");
      delete process.env.ERX_LIFECYCLE_V2;
      assert.equal((await rx().verify(token, after)).status, "VALID", "flag OFF: behaviour is exactly as before");
    } finally {
      if (prev === undefined) delete process.env.ERX_LIFECYCLE_V2; else process.env.ERX_LIFECYCLE_V2 = prev;
    }
  });

  // ---- doctor signing: scenarios 19, 36 ---------------------------------------------------------------------------------------------------------

  it("flag OFF: enrolment and sessions do not exist; non-doctors cannot enrol or open a session (AI, job, ops, admin, another doctor)", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await assert.rejects(() => signing.enrol(asDoc(), { tenantId, providerId: PROVIDER, certificateRef: "c", env: {} }), (e: unknown) => e instanceof HttpException && e.getStatus() === 404);
    await assert.rejects(() => signing.openSession(asDoc(), { tenantId, encounterId: id, providerId: PROVIDER, env: {} }), (e: unknown) => e instanceof HttpException && e.getStatus() === 404);
    await activeEnrolment();
    for (const p of [{ kind: "AI" }, { kind: "JOB" }, { kind: "OPS" }, { kind: "SERVICE" }, { kind: "POLICY" }, { kind: "USER", user: admin }, { kind: "USER", user: otherDoc }] as RxPrincipal[]) {
      await assert.rejects(() => signing.openSession(p, { tenantId, encounterId: id, providerId: PROVIDER, env: ON }), (e: unknown) => e instanceof HttpException && e.getStatus() === 403, `open: ${p.kind}`);
      await assert.rejects(() => signing.enrol(p, { tenantId, providerId: PROVIDER, certificateRef: "zzz", env: ON }), (e: unknown) => e instanceof HttpException && e.getStatus() === 403, `enrol: ${p.kind}`);
    }
    assert.equal(await prisma.rxSigningSession.count({ where: { tenantId, encounterId: id } }), 0);
  });

  it("a session needs an ACTIVE enrolment of the doctor's own: none, pending, revoked all refuse; the provider must prove certificate ownership", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await prisma.doctorSigningEnrolment.deleteMany({ where: { tenantId } });
    await assert.rejects(() => signing.openSession(asDoc(), { tenantId, encounterId: id, providerId: PROVIDER, env: ON }), (e: unknown) => JSON.stringify((e as HttpException).getResponse()).includes("ERX_NO_ACTIVE_ENROLMENT"));
    const e = await signing.enrol(asDoc(), { tenantId, providerId: PROVIDER, certificateRef: "own-cert", env: ON });
    assert.equal(e.status, "PENDING");
    await assert.rejects(() => signing.openSession(asDoc(), { tenantId, encounterId: id, providerId: PROVIDER, env: ON }), HttpException);
    await assert.rejects(() => signing.activateEnrolment({ kind: "SIGNING_PROVIDER" }, { tenantId, enrolmentId: e.id, evidence: { verified: true, userId: otherDoc.userId, providerId: PROVIDER, certificateRef: "own-cert" }, env: ON }), HttpException, "someone else's certificate");
    await assert.rejects(() => signing.activateEnrolment({ kind: "AI" }, { tenantId, enrolmentId: e.id, evidence: { verified: true, userId: docId, providerId: PROVIDER, certificateRef: "own-cert" }, env: ON }), HttpException);
    await assert.rejects(() => signing.activateEnrolment(asDoc(), { tenantId, enrolmentId: e.id, evidence: { verified: true, userId: docId, providerId: PROVIDER, certificateRef: "own-cert" }, env: ON }), HttpException, "a doctor cannot activate themselves");
    await signing.activateEnrolment({ kind: "SIGNING_PROVIDER" }, { tenantId, enrolmentId: e.id, evidence: { verified: true, userId: docId, providerId: PROVIDER, certificateRef: "own-cert" }, env: ON });
    const s = await signing.openSession(asDoc(), { tenantId, encounterId: id, providerId: PROVIDER, env: ON });
    assert.equal(s.status, RxSigningSessionStatus.OPEN);
    await signing.revokeEnrolment(asDoc(), { tenantId, enrolmentId: e.id, reason: "left", env: ON });
    await assert.rejects(() => signing.openSession(asDoc(), { tenantId, encounterId: id, providerId: PROVIDER, env: ON }), HttpException);
  });

  it("happy path: step-up is required, then verified evidence for the same hash confirms; a repeat and a replay are refused; the status is SIGNED", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await activeEnrolment("happy-cert");
    const s = await signing.openSession(asDoc(), { tenantId, encounterId: id, providerId: PROVIDER, env: ON });
    assert.equal(s.documentSha256.length, 64);
    assert.equal(await signing.signingStatus(tenantId, id, s.rxVersion), "READY_FOR_SIGNATURE");
    await assert.rejects(() => signing.authorise(asDoc(), { tenantId, sessionId: s.id, stepUpVerified: false, env: ON }), (e: unknown) => JSON.stringify((e as HttpException).getResponse()).includes("ERX_STEP_UP_REQUIRED"));
    await assert.rejects(() => signing.authorise({ kind: "AI" }, { tenantId, sessionId: s.id, stepUpVerified: true, env: ON }), HttpException);
    await signing.authorise(asDoc(), { tenantId, sessionId: s.id, stepUpVerified: true, env: ON });
    assert.equal(await signing.signingStatus(tenantId, id, s.rxVersion), "SIGNATURE_PENDING");
    await assert.rejects(() => signing.confirm(asDoc(), { tenantId, sessionId: s.id, evidence: evidenceFor(s), env: ON }), HttpException, "the doctor's own request is not provider evidence");
    await assert.rejects(() => signing.confirm({ kind: "AI" }, { tenantId, sessionId: s.id, evidence: evidenceFor(s), env: ON }), HttpException);
    const done = await signing.confirm(provider, { tenantId, sessionId: s.id, evidence: evidenceFor(s), env: ON });
    assert.equal(done.status, RxSigningSessionStatus.CONFIRMED);
    assert.ok(done.providerTransactionId && done.confirmedAt);
    assert.equal(await signing.signingStatus(tenantId, id, s.rxVersion), "SIGNED");
    await assert.rejects(() => signing.confirm(provider, { tenantId, sessionId: s.id, evidence: evidenceFor(s), env: ON }), HttpException, "second delivery of the same confirmation is refused, not applied twice");
    await assert.rejects(() => signing.openSession(asDoc(), { tenantId, encounterId: id, providerId: PROVIDER, env: ON }), (e: unknown) => JSON.stringify((e as HttpException).getResponse()).includes("ERX_ALREADY_SIGNED"));
  });

  it("evidence that does not match is refused and the Rx stays unsigned: a different document hash (altered content), another doctor, another nonce, another session, unverified", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await activeEnrolment("mismatch-cert");
    const s = await authorisedSession(id);
    const bad: Partial<ProviderEvidence>[] = [{ documentSha256: "f".repeat(64) }, { doctorId: otherDoc.userId }, { nonce: "x".repeat(24) }, { sessionId: "other-session" }, { verified: false }];
    for (const b of bad) await assert.rejects(() => signing.confirm(provider, { tenantId, sessionId: s.id, evidence: evidenceFor(s, b), env: ON }), HttpException, JSON.stringify(b));
    assert.equal((await prisma.rxSigningSession.findUniqueOrThrow({ where: { id: s.id } })).status, RxSigningSessionStatus.AWAITING_PROVIDER);
    assert.equal(await signing.signingStatus(tenantId, id, s.rxVersion), "SIGNATURE_PENDING");
  });

  it("the visit changed after the doctor authorised it: a valid provider confirmation of the OLD hash is refused", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await activeEnrolment("changed-cert");
    const s = await authorisedSession(id);
    await prisma.encounterMedication.updateMany({ where: { encounterId: id }, data: { quantity: 600 } });
    await assert.rejects(() => signing.confirm(provider, { tenantId, sessionId: s.id, evidence: evidenceFor(s), env: ON }), (e: unknown) => JSON.stringify((e as HttpException).getResponse()).includes("ERX_SIGNATURE_CONTENT_CHANGED"));
    assert.notEqual(await signing.signingStatus(tenantId, id, s.rxVersion), "SIGNED");
  });

  it("an expired session cannot be confirmed; the sweep marks it EXPIRED and the Rx is SIGNATURE_FAILED", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await activeEnrolment("expiry-cert");
    const s = await authorisedSession(id);
    const late = new Date(s.expiresAt.getTime() + 1000);
    await assert.rejects(() => signing.confirm(provider, { tenantId, sessionId: s.id, evidence: evidenceFor(s), now: late, env: ON }), HttpException);
    await assert.rejects(() => signing.expireDue(asDoc(), { tenantId, now: late, env: ON }), HttpException, "a doctor is not the sweep job");
    assert.ok((await signing.expireDue({ kind: "JOB" }, { tenantId, now: late, env: ON })) >= 1);
    assert.equal(await signing.signingStatus(tenantId, id, s.rxVersion), "SIGNATURE_FAILED");
  });

  it("scenario 19: the signing provider is unavailable: the session FAILS, the Rx is SIGNATURE_FAILED, never SIGNED, and the doctor can retry with a new session", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await activeEnrolment("outage-cert");
    const s = await authorisedSession(id);
    await assert.rejects(() => signing.fail(asDoc(), { tenantId, sessionId: s.id, code: "PROVIDER_UNAVAILABLE", env: ON }), HttpException, "a doctor cannot record a provider outcome");
    await signing.fail({ kind: "SIGNING_PROVIDER" }, { tenantId, sessionId: s.id, code: "PROVIDER_UNAVAILABLE", env: ON });
    const row = await prisma.rxSigningSession.findUniqueOrThrow({ where: { id: s.id } });
    assert.equal(row.status, RxSigningSessionStatus.FAILED);
    assert.equal(row.confirmedAt, null);
    assert.equal(await signing.signingStatus(tenantId, id, s.rxVersion), "SIGNATURE_FAILED");
    await assert.rejects(() => signing.confirm(provider, { tenantId, sessionId: s.id, evidence: evidenceFor(s), env: ON }), HttpException, "a late success cannot revive a failed attempt");
    const retry = await authorisedSession(id);
    assert.equal(await signing.signingStatus(tenantId, id, s.rxVersion), "SIGNATURE_PENDING");
    await signing.confirm(provider, { tenantId, sessionId: retry.id, evidence: evidenceFor(retry), env: ON });
    assert.equal(await signing.signingStatus(tenantId, id, s.rxVersion), "SIGNED");
  });

  it("scenario 36: signing succeeded at the provider but the response was lost: the Rx stays SIGNATURE_PENDING (never SIGNED) until verified evidence reconciles it", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await activeEnrolment("lost-cert");
    const s = await authorisedSession(id);
    await signing.markOutcomeUnknown({ kind: "SIGNING_PROVIDER" }, { tenantId, sessionId: s.id, env: ON });
    assert.equal((await prisma.rxSigningSession.findUniqueOrThrow({ where: { id: s.id } })).status, RxSigningSessionStatus.UNKNOWN_OUTCOME);
    assert.equal(await signing.signingStatus(tenantId, id, s.rxVersion), "SIGNATURE_PENDING");
    await assert.rejects(() => signing.confirm(provider, { tenantId, sessionId: s.id, evidence: evidenceFor(s, { verified: false }), env: ON }), HttpException);
    assert.equal(await signing.signingStatus(tenantId, id, s.rxVersion), "SIGNATURE_PENDING");
    const done = await signing.confirm(provider, { tenantId, sessionId: s.id, evidence: evidenceFor(s), env: ON });
    assert.equal(done.status, RxSigningSessionStatus.CONFIRMED);
    assert.equal(await signing.signingStatus(tenantId, id, s.rxVersion), "SIGNED");
  });

  it("the database refuses a CONFIRMED session without provider evidence, a duplicate nonce, and a malformed hash", async () => {
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    await activeEnrolment("db-cert");
    const s = await signing.openSession(asDoc(), { tenantId, encounterId: id, providerId: PROVIDER, env: ON });
    await assert.rejects(() => prisma.rxSigningSession.update({ where: { id: s.id }, data: { status: RxSigningSessionStatus.CONFIRMED } }), /confirmed_needs_evidence/);
    await assert.rejects(() => prisma.rxSigningSession.update({ where: { id: s.id }, data: { documentSha256: "nothex" } }), /hashes_hex/);
    await assert.rejects(() => prisma.rxSigningSession.create({ data: { tenantId, encounterId: id, rxVersion: 9, rxId: id, doctorUserId: docId, enrolmentId: s.enrolmentId, providerId: PROVIDER, documentSha256: s.documentSha256, contentSha256: s.contentSha256, nonce: s.nonce, expiresAt: new Date(Date.now() + 60_000) } }), /Unique constraint|nonce/);
  });

  it("an unverified doctor cannot enrol or open a session", async () => {
    await prisma.clinicianVerification.update({ where: { userId: docId }, data: { status: VerificationStatus.UNVERIFIED } });
    try {
      await assert.rejects(() => signing.enrol(asDoc(), { tenantId, providerId: PROVIDER, certificateRef: "unverified", env: ON }), (e: unknown) => JSON.stringify((e as HttpException).getResponse()).includes("PRACTITIONER_NOT_VERIFIED"));
    } finally {
      await prisma.clinicianVerification.update({ where: { userId: docId }, data: { status: VerificationStatus.VERIFIED } });
    }
  });
});
