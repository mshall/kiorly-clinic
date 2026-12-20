import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException, ConflictException, HttpException } from "@nestjs/common";
import { dayKey, kioskSessionTtlMs, newKioskToken, sha256Hex } from "./onboarding-config";
import { MockMarketplacePassportClient, RealMarketplacePassportClient, normalizeGranted, passportClientFromEnv, refusalFromResponse } from "./kiorly-passport.client";
import { identityPairKind, KIOSK_IDLE_SECONDS, KIOSK_SEE_RECEPTION } from "./kiosk.service";
import { draftFromReleased, missingForCreate, passportRefusal, splitName } from "./passport.service";
import { reviewReasonOf } from "./offline-drafts.service";
import { normalizeIdempotencyKey } from "../patients/patient-create-idempotency.service";
import { assertPatientProfileComplete } from "../patients/patient-profile.guard";

const FIELDS = ["name", "dob", "sex", "phone", "nationalIdLast4"] as const;

describe("mock Kiorly passport client", () => {
  const c = new MockMarketplacePassportClient();
  it("valid token: pending approval, then approved data once, then already delivered", async () => {
    const r = await c.redeem({ tenantId: "t1", token: "kxhp1.mock.valid.a.n1", requestedFields: [...FIELDS] });
    assert.equal(r.kind, "PENDING");
    const id = (r as { approvalId: string }).approvalId;
    assert.equal((await c.poll({ tenantId: "t1", approvalId: id })).kind, "PENDING");
    const g = await c.poll({ tenantId: "t1", approvalId: id });
    assert.equal(g.kind, "GRANTED");
    assert.deepEqual((g as { grantedFields: string[] }).grantedFields, [...FIELDS]);
    assert.equal((await c.poll({ tenantId: "t1", approvalId: id })).kind, "ALREADY_DELIVERED");
  });
  it("another organisation's approval id is NOT_FOUND", async () => {
    const r = (await c.redeem({ tenantId: "t1", token: "kxhp1.mock.valid.a.n2", requestedFields: [...FIELDS] })) as { approvalId: string };
    assert.equal((await c.poll({ tenantId: "t2", approvalId: r.approvalId })).kind, "NOT_FOUND");
  });
  it("only the granted fields are released; the reference differs per organisation", async () => {
    const a = (await c.redeem({ tenantId: "t1", token: "kxhp1.mock.granted.b.n3", requestedFields: [...FIELDS] })) as unknown as { fields: Record<string, unknown>; kiorlyPatientRef: string; grantedFields: string[] };
    const pend = (await c.redeem({ tenantId: "t1", token: "kxhp1.mock.partial.b.n4", requestedFields: [...FIELDS] })) as { approvalId: string };
    await c.poll({ tenantId: "t1", approvalId: pend.approvalId });
    const p = (await c.poll({ tenantId: "t1", approvalId: pend.approvalId })) as unknown as { fields: Record<string, unknown>; notGrantedFields: string[] };
    const other = (await c.redeem({ tenantId: "t2", token: "kxhp1.mock.granted.b.n5", requestedFields: [...FIELDS] })) as { kiorlyPatientRef: string };
    assert.ok(a.fields.phone && a.fields.sex);
    assert.deepEqual(Object.keys(p.fields).sort(), ["dob", "name"]);
    assert.deepEqual(p.notGrantedFields.sort(), ["nationalIdLast4", "phone", "sex"]);
    assert.notEqual(a.kiorlyPatientRef, other.kiorlyPatientRef);
    assert.match(a.kiorlyPatientRef, /^kxpr_/);
  });
  it("expired, replayed, revoked, wrong scope, wrong purpose, invalid: own refusal codes; a reused token is a replay", async () => {
    const want: Record<string, string> = { expired: "PASSPORT_TOKEN_EXPIRED", replayed: "PASSPORT_TOKEN_REPLAYED", revoked: "PASSPORT_TOKEN_REVOKED", wrongscope: "PASSPORT_WRONG_SCOPE", wrongpurpose: "PASSPORT_WRONG_PURPOSE", invalid: "PASSPORT_TOKEN_INVALID", ratelimited: "PARTNER_RATE_LIMITED", grantrequired: "PASSPORT_GRANT_REQUIRED" };
    for (const [s, code] of Object.entries(want)) assert.deepEqual(await c.redeem({ tenantId: "t1", token: `kxhp1.mock.${s}.a`, requestedFields: [] }), { kind: "REFUSED", code }, s);
    assert.deepEqual(await c.redeem({ tenantId: "t1", token: "garbage", requestedFields: [] }), { kind: "REFUSED", code: "PASSPORT_TOKEN_INVALID" });
    await c.redeem({ tenantId: "t1", token: "kxhp1.mock.granted.a.reuse", requestedFields: [...FIELDS] });
    assert.deepEqual(await c.redeem({ tenantId: "t1", token: "kxhp1.mock.granted.a.reuse", requestedFields: [...FIELDS] }), { kind: "REFUSED", code: "PASSPORT_TOKEN_REPLAYED" });
  });
  it("denied approval", async () => {
    const r = (await c.redeem({ tenantId: "t1", token: "kxhp1.mock.denied.a.x", requestedFields: [...FIELDS] })) as { approvalId: string };
    assert.equal((await c.poll({ tenantId: "t1", approvalId: r.approvalId })).kind, "DENIED");
  });
  it("MODE defaults to mock; real only when asked", () => {
    assert.equal(passportClientFromEnv({}).mode, "mock");
    assert.equal(passportClientFromEnv({ KIORLY_PASSPORT_MODE: "real" }).mode, "real");
    assert.equal(passportClientFromEnv({ KIORLY_PASSPORT_MODE: "MOCK" }).mode, "mock");
  });
});

describe("real Kiorly passport client (signed partner request)", () => {
  const env = { KIORLY_API_BASE_URL: "http://kiorex.test/api/v1", KIORLY_OUTBOX_WEBHOOK_SECRET: "a-shared-secret-of-16+", KIORLY_PASSPORT_CLIENT_KEY: "kx_clinic_key" };
  const make = (status: number, body: unknown, seen: { url?: URL; init?: RequestInit } = {}) => new RealMarketplacePassportClient(env, (async (url: URL, init: RequestInit) => { seen.url = url; seen.init = init; return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }); }) as never);
  it("signs method, FULL path and body hash; org ref is the tenant; the token travels only in the body", async () => {
    const seen: { url?: URL; init?: RequestInit } = {};
    const r = await make(200, { status: "GRANTED", kiorlyPatientRef: "kxpr_x", subjectKind: "SELF", grantedFields: ["name"], notGrantedFields: [], fields: { name: { en: "A B" } } }, seen).redeem({ tenantId: "tenant-1", token: "kxhp1.secret.token.value", requestedFields: ["name"] });
    assert.equal(r.kind, "GRANTED");
    assert.equal(seen.url!.pathname, "/api/v1/partner/passport/redeem");
    const h = seen.init!.headers as Record<string, string>;
    assert.equal(h["x-kiorly-client-key"], "kx_clinic_key");
    assert.equal(h["x-kiorly-org-ref"], "tenant-1");
    assert.ok(h["x-kiorly-signature"] && h["x-kiorly-nonce"] && h["x-kiorly-timestamp"]);
    assert.equal(seen.url!.search, "", "no token in the query string");
    assert.ok(String(seen.init!.body).includes("kxhp1.secret.token.value"));
    assert.equal(JSON.parse(String(seen.init!.body)).providerProduct, "CLINIC");
  });
  it("202 is pending; platform refusal statuses and codes map to ours", async () => {
    const p = await make(202, { status: "PENDING_PATIENT_APPROVAL", approvalId: "ap1", expiresAt: "2030-01-01T00:00:00Z", pollAfterSeconds: 4 }).redeem({ tenantId: "t", token: "kxhp1.x.y.zzzz", requestedFields: [] });
    assert.deepEqual(p, { kind: "PENDING", approvalId: "ap1", expiresAt: "2030-01-01T00:00:00Z", pollAfterSeconds: 4 });
    assert.equal(refusalFromResponse(410, {}), "PASSPORT_TOKEN_EXPIRED");
    assert.equal(refusalFromResponse(409, {}), "PASSPORT_TOKEN_REPLAYED");
    assert.equal(refusalFromResponse(401, {}), "PASSPORT_TOKEN_INVALID");
    assert.equal(refusalFromResponse(403, { code: "PASSPORT_WRONG_SCOPE" }), "PASSPORT_WRONG_SCOPE");
    assert.equal(refusalFromResponse(500, {}), "PASSPORT_UNAVAILABLE");
    assert.deepEqual(await make(403, { code: "PASSPORT_TOKEN_REVOKED" }).redeem({ tenantId: "t", token: "kxhp1.x.y.zzzz", requestedFields: [] }), { kind: "REFUSED", code: "PASSPORT_TOKEN_REVOKED" });
  });
  it("poll: pending, granted, denied, not found; the id is path-encoded", async () => {
    const seen: { url?: URL } = {};
    assert.equal((await make(202, { expiresAt: "2030-01-01T00:00:00Z" }, seen).poll({ tenantId: "t", approvalId: "a/b" })).kind, "PENDING");
    assert.ok(seen.url!.pathname.endsWith("/approvals/a%2Fb"));
    assert.equal((await make(200, { status: "DENIED" }).poll({ tenantId: "t", approvalId: "a" })).kind, "DENIED");
    assert.equal((await make(404, {}).poll({ tenantId: "t", approvalId: "a" })).kind, "NOT_FOUND");
    assert.equal((await make(200, { status: "GRANTED", kiorlyPatientRef: "kxpr_1", grantedFields: ["dob"], fields: { dob: "1990-01-01" } }).poll({ tenantId: "t", approvalId: "a" })).kind, "GRANTED");
  });
  it("not configured is a 503 that never mentions a token; a network failure never echoes its cause", async () => {
    await assert.rejects(() => new RealMarketplacePassportClient({}).redeem({ tenantId: "t", token: "kxhp1.secret.token", requestedFields: [] }), (e: unknown) => e instanceof HttpException && e.getStatus() === 503 && !JSON.stringify(e.getResponse()).includes("secret"));
    const boom = new RealMarketplacePassportClient(env, (async () => { throw new Error("connect ECONNREFUSED kxhp1.secret.token"); }) as never);
    await assert.rejects(() => boom.redeem({ tenantId: "t", token: "kxhp1.secret.token", requestedFields: [] }), (e: unknown) => e instanceof HttpException && !JSON.stringify(e.getResponse()).includes("kxhp1"));
  });
  it("normalizeGranted keeps only what was released and nothing invented", () => {
    const g = normalizeGranted({ kiorlyPatientRef: "kxpr_1", grantedFields: ["name"], fields: { name: { en: "A B" }, phone: 5, extra: "x" } })!;
    assert.deepEqual(g.fields, { name: { en: "A B" } });
    assert.equal(normalizeGranted({ nope: 1 }), null);
    assert.equal(normalizeGranted({ kiorlyPatientRef: "kxpr_new", kiorexPatientRef: "kxpr_old", fields: {} })!.kiorlyPatientRef, "kxpr_new", "the new key wins");
    // TEMPORARY fallback (readRedeemPatientRef): removed with the marketplace redeem rename PR
    assert.equal(normalizeGranted({ kiorexPatientRef: "kxpr_old", fields: {} })!.kiorlyPatientRef, "kxpr_old");
  });
});

describe("passport draft", () => {
  it("splits names, keeps Arabic and English apart, never invents a field", () => {
    assert.deepEqual(splitName("  Mona   Hassan Ali "), { first: "Mona", last: "Hassan Ali" });
    const d = draftFromReleased({ name: { en: "Mona Hassan Ali" }, dob: "1990-05-17", sex: "FEMALE" });
    assert.equal(d.firstNameEn, "Mona");
    assert.equal(d.firstNameAr, undefined);
    assert.equal(d.gender, "F");
    assert.equal(d.phone, undefined);
    assert.deepEqual(missingForCreate(d), ["firstNameAr", "lastNameAr", "phone"]);
  });
  it("the nationalId is only present when the platform released the full number", () => {
    assert.equal(draftFromReleased({ nationalIdLast4: "4567" }).nationalId, undefined);
    assert.equal(draftFromReleased({ nationalIdFull: "29001011234567" }).nationalId, "29001011234567");
  });
  it("refusal exceptions carry code and status", () => {
    const e = passportRefusal("PASSPORT_TOKEN_EXPIRED");
    assert.equal(e.getStatus(), 410);
    assert.equal((e.getResponse() as { code: string }).code, "PASSPORT_TOKEN_EXPIRED");
    assert.equal(passportRefusal("PARTNER_RATE_LIMITED", 30).getStatus(), 429);
  });
});

describe("kiosk rules", () => {
  it("a single identifier never identifies; only the four pairs do", () => {
    assert.equal(identityPairKind({ phone: "01012345678" }), null);
    assert.equal(identityPairKind({ dob: "1990-01-01" }), null);
    assert.equal(identityPairKind({ nationalId: "29001011234567" }), null);
    assert.equal(identityPairKind({ bookingRef: "KXB-1" }), null);
    assert.equal(identityPairKind({ phone: "01012345678", dob: "1990-01-01" }), "PHONE_DOB");
    assert.equal(identityPairKind({ phone: "01012345678", nationalId: "29001011234567" }), "PHONE_NID");
    assert.equal(identityPairKind({ nationalId: "29001011234567", dob: "1990-01-01" }), "NID_DOB");
    assert.equal(identityPairKind({ bookingRef: "KXB-1", dob: "1990-01-01" }), "BOOKING_DOB");
    assert.equal(identityPairKind({ phone: "123", dob: "1990-01-01" }), null, "a too-short phone is no phone");
    assert.equal(identityPairKind({ phone: "٠١٠١٢٣٤٥٦٧٨", dob: "1990-01-01" }), "PHONE_DOB", "Arabic-Indic digits count");
  });
  it("the refusal text is fixed and has no placeholders", () => {
    assert.deepEqual(Object.keys(KIOSK_SEE_RECEPTION).sort(), ["message", "messageAr", "status"]);
    assert.equal(KIOSK_SEE_RECEPTION.status, "SEE_RECEPTION");
    assert.equal(KIOSK_IDLE_SECONDS, 60);
  });
  it("session secret, TTL and day key", () => {
    const t = newKioskToken();
    assert.match(t, /^kxk1_[A-Za-z0-9_-]{43}$/);
    assert.notEqual(t, newKioskToken());
    assert.equal(sha256Hex("a").length, 64);
    assert.equal(kioskSessionTtlMs(), 12 * 3_600_000);
    assert.equal(kioskSessionTtlMs(100), 24 * 3_600_000);
    assert.equal(kioskSessionTtlMs(2), 2 * 3_600_000);
    // 23:30 UTC on 1 Jan is already 2 Jan in Cairo (UTC+2)
    assert.equal(dayKey(new Date("2027-01-01T23:30:00Z"), "Africa/Cairo"), "2027-01-02");
    assert.equal(dayKey(new Date("2027-01-01T23:30:00Z"), "UTC"), "2027-01-01");
    assert.equal(dayKey(new Date("2027-01-01T12:00:00Z"), "Not/AZone"), "2027-01-01");
  });
});

describe("offline drafts: what needs a human", () => {
  it("phone in use, identity conflict and national id in use need review; plain validation errors do not", () => {
    assert.equal(reviewReasonOf(new BadRequestException({ code: "PHONE_IN_USE", message: "phone already in use" }))?.reason, "PHONE_IN_USE");
    assert.equal(reviewReasonOf(new ConflictException({ code: "PATIENT_IDENTITY_CONFLICT" }))?.reason, "PATIENT_IDENTITY_CONFLICT");
    assert.equal(reviewReasonOf(new BadRequestException("nationalId already in use"))?.reason, "NATIONAL_ID_IN_USE");
    assert.equal(reviewReasonOf(new BadRequestException({ code: "NATIONAL_ID_INVALID", message: "x" }))?.reason, "REJECTED_BY_CHECKS");
    assert.equal(reviewReasonOf(new BadRequestException("Valid phone is required")), null);
    assert.equal(reviewReasonOf(new Error("db down")), null);
  });
  it("Idempotency-Key is trimmed and bounded; empty means none", () => {
    assert.equal(normalizeIdempotencyKey("  abc "), "abc");
    assert.equal(normalizeIdempotencyKey("   "), undefined);
    assert.equal(normalizeIdempotencyKey(undefined), undefined);
    assert.equal(normalizeIdempotencyKey("x".repeat(500))!.length, 200);
  });
});

describe("emergency patients never block care", () => {
  const db = (row: unknown) => ({ patient: { findFirst: async () => row } }) as never;
  it("an incomplete profile blocks, an emergency profile does not", async () => {
    await assertPatientProfileComplete(db({ profileComplete: false, isEmergency: true }), "t", "p");
    await assert.rejects(() => assertPatientProfileComplete(db({ profileComplete: false, isEmergency: false }), "t", "p"));
    await assertPatientProfileComplete(db({ profileComplete: true, isEmergency: false }), "t", "p");
  });
});
