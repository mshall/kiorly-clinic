import assert from "node:assert/strict";
import { generateKeyPairSync, sign as nodeSign } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { NotFoundException } from "@nestjs/common";
import { HuaweiKmsSigner, LocalDevSigner, handoffContentDigest, verifyRxSignature, type KmsLikeClient, type RxSigner } from "@kiorly/erx-core";
import { UserRole, VerificationStatus } from "@prisma/client";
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
import { RxJwksController } from "./rx-jwks.controller";
import { loadJwks, resetRxSignerForTests, setRxSignerForTests } from "./rx-signing";

const stamp = Date.now();
const prisma = createPrismaClient();
const prismaSvc = prisma as unknown as PrismaService;
const audit = new AuditService(prismaSvc);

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
/** A fake managed key service (what AWS KMS or Huawei DEW would do): the private key lives only in this closure. */
function fakeKms(): KmsLikeClient {
  const kp = generateKeyPairSync("ec", { namedCurve: "P-256" });
  return { async signMessage(_k, m) { return nodeSign("sha256", m, { key: kp.privateKey, dsaEncoding: "der" }); }, async getPublicKeyDer() { return kp.publicKey.export({ format: "der", type: "spki" }); } };
}
const failingSigner = (): RxSigner => ({ kid: "kms-failing", kind: "huawei-kms", signEs256: async () => { throw new Error("KMS unavailable"); }, publicJwk: async () => ({ ...(await new LocalDevSigner().publicJwk()), kid: "kms-failing" }) });

describe("eRx signature storage, sign-off hook and JWKS (ADR-066)", () => {
  let tenantId: string, clinicId: string, docId: string, patientId: string, doc: JwtUser;
  const encIds: string[] = [];
  const saved: Record<string, string | undefined> = {};
  const ENV = ["ERX_SIGNER", "ERX_TRUST_ENFORCE", "ERX_JWKS_ENABLED", "ERX_JWKS_PUBLIC_URL"];

  async function newVisit() {
    const enc = await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: docId, visitType: "Office visit", medications: { create: { tenantId, drugName: "Panadol 500mg", dosage: "1 tab", frequency: "TID", duration: "5 days" } } } });
    encIds.push(enc.id);
    return enc.id;
  }

  before(async () => {
    for (const k of ENV) saved[k] = process.env[k];
    await prisma.$connect();
    const clinic = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" } });
    tenantId = clinic.tenantId; clinicId = clinic.id;
    const u = await prisma.user.create({ data: { tenantId, email: `erxsig-${stamp}@example.test`, passwordHash: "x", displayName: "Dr Sig Test", role: UserRole.PHYSICIAN, profession: "PHYSICIAN" } });
    docId = u.id;
    doc = { userId: u.id, tenantId, role: u.role, email: u.email } as JwtUser;
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `SIG-${stamp}`, firstNameEn: "Nour", lastNameEn: "Sig", gender: "UNKNOWN", phone: "+201055500098" } })).id;
    await prisma.clinicianVerification.create({ data: { userId: docId, tenantId, status: VerificationStatus.VERIFIED, syndicateNumber: `SYN-${stamp}`, nextReverifyAt: new Date(Date.now() + 86_400_000), verifiedAt: new Date() } });
    await prisma.patientRecordShareConsent.upsert({ where: { patientId_scope: { patientId, scope: "PRESCRIPTIONS" } }, create: { tenantId, patientId, scope: "PRESCRIPTIONS", granted: true, source: "test" }, update: { granted: true, revokedAt: null } });
  });
  beforeEach(async () => { for (const k of ENV) delete process.env[k]; resetRxSignerForTests(); await prisma.erxSigningKey.deleteMany({ where: { kid: { in: ["kms-hw-a", "kms-hw-b", "kms-failing"] } } }); });
  after(async () => {
    for (const k of ENV) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
    resetRxSignerForTests();
    await prisma.outboxEvent.deleteMany({ where: { tenantId, aggregateId: { startsWith: "" }, type: "PrescriptionIssued", payload: { path: ["patientRef"], equals: patientId } } }).catch(() => undefined);
    await prisma.encounter.deleteMany({ where: { id: { in: encIds } } }).catch(() => undefined);
    await prisma.erxSigningKey.deleteMany({ where: { kid: { in: ["kms-hw-a", "kms-hw-b", "kms-failing"] } } }).catch(() => undefined);
    await prisma.patientRecordShareConsent.deleteMany({ where: { patientId } }).catch(() => undefined);
    await prisma.patient.delete({ where: { id: patientId } }).catch(() => undefined);
    await prisma.clinicianVerification.deleteMany({ where: { userId: docId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { actorId: docId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: docId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("off by default: signing a visit writes no signature and no key", async () => {
    const keysBefore = await prisma.erxSigningKey.count();
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    assert.ok(await prisma.prescriptionSnapshot.findFirst({ where: { encounterId: id } }));
    assert.equal(await prisma.prescriptionSignature.count({ where: { encounterId: id } }), 0);
    assert.equal(await prisma.erxSigningKey.count(), keysBefore);
  });

  it("managed key: sign stores a detached JWS, the hand-off event carries it, a verifier rebuilds and verifies it; amend gives a new version signature", async () => {
    process.env.ERX_SIGNER = "huawei-kms";
    process.env.ERX_JWKS_PUBLIC_URL = "https://clinic.example/.well-known/kiorly-erx/jwks.json";
    setRxSignerForTests(new HuaweiKmsSigner(fakeKms(), "key-1", "kms-hw-a"));
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    const snap = await prisma.prescriptionSnapshot.findFirstOrThrow({ where: { encounterId: id, version: 1 } });
    const sig = await prisma.prescriptionSignature.findUniqueOrThrow({ where: { snapshotId: snap.id } });
    assert.deepEqual([sig.kid, sig.alg, sig.signerKind, sig.trustLevel, sig.version, sig.rxId, sig.issuer], ["kms-hw-a", "ES256", "HUAWEI_KMS", "L2", 1, id, clinicId]);
    assert.match(sig.jwsDetached, /^[\w-]+\.\.[\w-]+$/);
    assert.ok(sig.retainUntil.getTime() - sig.signedAt.getTime() >= 3650 * 86_400_000, "10 year floor");
    assert.ok(!sig.jwsDetached.includes(snap.digestSha256), "the statement is rebuilt, not stored");

    await prisma.patientRecordShareConsent.updateMany({ where: { patientId }, data: { granted: true, revokedAt: null } });
    const h1 = await rx().handoffToPharmacy(tenantId, id, doc);
    const ev = (await prisma.outboxEvent.findUniqueOrThrow({ where: { id: h1.eventId } })).payload as Record<string, any>;
    assert.equal(ev.signature.kid, "kms-hw-a");
    assert.equal(ev.signature.jwksUrl, process.env.ERX_JWKS_PUBLIC_URL);
    assert.equal(ev.signature.trustLevel, "L2");
    assert.ok(!JSON.stringify(ev.signature).includes("Panadol"), "no content in the signature block");

    const jwks = await loadJwks(prisma);
    const expect = { rxId: ev.prescriptionId, version: ev.signature.version, digestSha256: ev.signature.digestSha256, issuer: ev.clinicId, contentSha256: handoffContentDigest(ev) };
    const ok = verifyRxSignature({ signature: ev.signature.jws, signedAt: ev.issuedAt, jwks, expect });
    assert.deepEqual(ok.ok && [ok.trust, ok.kid], ["L2", "kms-hw-a"]);
    assert.equal(ev.signature.digestSha256, snap.digestSha256);
    const tampered = verifyRxSignature({ signature: ev.signature.jws, signedAt: ev.issuedAt, jwks, expect: { ...expect, digestSha256: "0".repeat(64) } });
    assert.equal(tampered.ok, false);
    // altered drugs, quantity or validity in what the pharmacy received: the signed content digest no longer matches
    const altered = { ...ev, items: ev.items.map((i: any) => ({ ...i, quantity: i.quantity + 1 })) };
    assert.deepEqual(verifyRxSignature({ signature: ev.signature.jws, signedAt: ev.issuedAt, jwks, expect: { ...expect, contentSha256: handoffContentDigest(altered) } }), { ok: false, reason: "BAD_SIGNATURE" });
    const alteredV = { ...ev, validUntil: new Date(Date.now() + 90 * 86_400_000).toISOString() };
    assert.equal(verifyRxSignature({ signature: ev.signature.jws, signedAt: ev.issuedAt, jwks, expect: { ...expect, contentSha256: handoffContentDigest(alteredV) } }).ok, false);

    // amend, change, re-sign: a NEW signature for v2 with the :v2 id; v1 still verifies.
    await encounters().amend(tenantId, doc, id, "Change dose");
    await prisma.encounterMedication.updateMany({ where: { encounterId: id }, data: { quantity: 30 } });
    await encounters().finalize(tenantId, doc, id);
    const s2 = await prisma.prescriptionSignature.findFirstOrThrow({ where: { encounterId: id, version: 2 } });
    assert.equal(s2.rxId, `${id}:v2`);
    assert.notEqual(s2.digestSha256, sig.digestSha256);
    assert.equal(await prisma.prescriptionSignature.count({ where: { encounterId: id } }), 2);
    assert.equal(verifyRxSignature({ signature: sig.jwsDetached, signedAt: sig.signedAt.toISOString(), jwks, expect: { ...expect, contentSha256: sig.contentSha256! } }).ok, true);
    await prisma.outboxEvent.deleteMany({ where: { tenantId, aggregateId: { in: [id, `${id}:v2`] } } });
  });

  it("rotation: a new kid retires the old key, both stay published, old prescriptions keep verifying, the public set never holds private material", async () => {
    process.env.ERX_SIGNER = "huawei-kms";
    setRxSignerForTests(new HuaweiKmsSigner(fakeKms(), "key-a", "kms-hw-a"));
    const a = await newVisit();
    await encounters().finalize(tenantId, doc, a);
    process.env.ERX_SIGNER_KID = "kms-hw-b"; // key identity changes the memo key; install the next signer
    setRxSignerForTests(new HuaweiKmsSigner(fakeKms(), "key-b", "kms-hw-b"));
    const b = await newVisit();
    await encounters().finalize(tenantId, doc, b);
    delete process.env.ERX_SIGNER_KID;
    const rows = await prisma.erxSigningKey.findMany({ where: { kid: { in: ["kms-hw-a", "kms-hw-b"] } }, orderBy: { kid: "asc" } });
    assert.deepEqual(rows.map((r) => [r.kid, r.status]), [["kms-hw-a", "RETIRED"], ["kms-hw-b", "ACTIVE"]]);
    assert.ok(rows[0]!.retiredAt);
    const jwks = await loadJwks(prisma);
    assert.ok(jwks.keys.some((k) => k.kid === "kms-hw-a") && jwks.keys.some((k) => k.kid === "kms-hw-b"));
    assert.ok(!JSON.stringify(jwks).includes('"d"'));
    const sa = await prisma.prescriptionSignature.findFirstOrThrow({ where: { encounterId: a } });
    assert.equal(verifyRxSignature({ signature: sa.jwsDetached, signedAt: sa.signedAt.toISOString(), jwks, expect: { rxId: sa.rxId, version: 1, digestSha256: sa.digestSha256, issuer: clinicId, contentSha256: sa.contentSha256! } }).ok, true);
  });

  it("fail closed: with enforcement ON a signing failure refuses the sign-off and nothing is half signed; with enforcement OFF the Rx stays L1", async () => {
    process.env.ERX_SIGNER = "huawei-kms";
    setRxSignerForTests(failingSigner());
    process.env.ERX_TRUST_ENFORCE = "on";
    const blocked = await newVisit();
    await assert.rejects(() => encounters().finalize(tenantId, doc, blocked), (e: unknown) => JSON.stringify((e as { getResponse(): unknown }).getResponse()).includes("ERX_SIGNING_FAILED"));
    assert.equal((await prisma.encounter.findUniqueOrThrow({ where: { id: blocked } })).signedAt, null);
    assert.equal(await prisma.prescriptionSnapshot.count({ where: { encounterId: blocked } }), 0);
    assert.equal(await prisma.prescriptionSignature.count({ where: { encounterId: blocked } }), 0);

    delete process.env.ERX_TRUST_ENFORCE;
    const l1 = await newVisit();
    await encounters().finalize(tenantId, doc, l1);
    assert.ok(await prisma.prescriptionSnapshot.findFirst({ where: { encounterId: l1 } }));
    assert.equal(await prisma.prescriptionSignature.count({ where: { encounterId: l1 } }), 0);
  });

  it("a kid that is already registered with a different public key is refused (no silent key swap)", async () => {
    process.env.ERX_SIGNER = "huawei-kms";
    setRxSignerForTests(new HuaweiKmsSigner(fakeKms(), "key-1", "kms-hw-a"));
    await encounters().finalize(tenantId, doc, await newVisit());
    resetRxSignerForTests(); // a new process (the public key of a kid is cached per process)
    setRxSignerForTests(new HuaweiKmsSigner(fakeKms(), "key-2", "kms-hw-a"));
    process.env.ERX_TRUST_ENFORCE = "on";
    await assert.rejects(async () => encounters().finalize(tenantId, doc, await newVisit()), (e: unknown) => JSON.stringify((e as { getResponse(): unknown }).getResponse()).includes("ERX_SIGNING_FAILED"));
  });

  it("a dev key is stored as L0 and a verifier refuses it unless it opts in", async () => {
    process.env.ERX_SIGNER = "local-dev";
    setRxSignerForTests(new LocalDevSigner());
    const id = await newVisit();
    await encounters().finalize(tenantId, doc, id);
    const s = await prisma.prescriptionSignature.findFirstOrThrow({ where: { encounterId: id } });
    assert.deepEqual([s.signerKind, s.trustLevel, s.kid.startsWith("dev-")], ["LOCAL_DEV", "L0", true]);
    const jwks = await loadJwks(prisma);
    const e = { rxId: s.rxId, version: 1, digestSha256: s.digestSha256, issuer: clinicId, contentSha256: s.contentSha256! };
    assert.deepEqual(verifyRxSignature({ signature: s.jwsDetached, signedAt: s.signedAt.toISOString(), jwks, expect: e }), { ok: false, reason: "DEV_KEY_REFUSED" });
    await prisma.erxSigningKey.deleteMany({ where: { kid: s.kid } });
  });

  it("JWKS endpoint: 404 while off; on, it serves the public set with Cache-Control and an ETag, and 304 on a match", async () => {
    const c = new RxJwksController(prismaSvc);
    const hdr: Record<string, string> = {}; let status = 200;
    const res = { setHeader: (k: string, v: string) => { hdr[k] = v; }, status: (n: number) => { status = n; } };
    await assert.rejects(() => c.jwks({ headers: {} }, res), NotFoundException);
    process.env.ERX_JWKS_ENABLED = "1";
    const body = (await c.jwks({ headers: {} }, res))!;
    assert.ok(Array.isArray(body.keys));
    assert.ok(hdr.ETag?.startsWith('"'));
    assert.equal(await c.jwks({ headers: { "if-none-match": hdr.ETag } }, res), undefined);
    assert.equal(status, 304);
    assert.ok(!JSON.stringify(body).includes('"d"'));
    const meta = Reflect.getMetadata("__headers__", RxJwksController.prototype.jwks) as { name: string; value: string }[];
    assert.ok(meta.some((h) => h.name === "Cache-Control" && /max-age=3600/.test(h.value)));
  });
});
