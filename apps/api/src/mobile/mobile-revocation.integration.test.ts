/**
 * GM-11 mobile permission matrix — device + role revocation evidence (real Postgres, real classes).
 *
 * Each case drives the SAME pipeline a mobile request goes through, in Nest's order:
 *   APP_GUARD MobilePlanGuard (plan gate) -> JwtAuthGuard/JwtStrategy.validate (re-reads the User row and, when `sid` is present,
 *   the UserSession row on EVERY request) -> MobileInterceptor (device binding + entitlement) -> MobileController -> MobileService.
 * The only fakes are the services a mobile route delegates a write to (the vitals recorder), which is where this suite records whether
 * a replayed/offline-queued write actually executed.
 *
 * Proven here:
 *   (a) a device registered for a signed-in physician can call permitted mobile endpoints;
 *   (b) after revokeDevice (self or org-admin remote sign-out) the SAME bearer token is refused (401), and a queued write replay
 *       (POST /mobile/vitals with the same Idempotency-Key) is refused and never reaches the writer;
 *   (c) role changes in the DB (downgrade, additional role granted/removed) take effect on the NEXT request with the same JWT and device;
 *   (d) a device credential is refused for another staff member of the same tenant and for another tenant's staff member (401 DEVICE_REVOKED);
 *   (e) after remote sign-out the old session/token stays dead; a fresh login session that re-registers the install gets a NEW device token
 *       (token rotation) while the old device token is refused.
 *
 * Gaps recorded by this suite (not fixed here):
 *   - There is NO mobile offline-queue / sync API. The only replayable mobile write is POST /mobile/vitals with an `idempotency-key`
 *     header (offline replay returns the same vitals row); that is what (b)/(c) exercise. A client-side queue in the mobile app is not
 *     visible to this repo.
 *   - Device binding in MobileInterceptor is only enforced when the request carries X-Kiorly-Device / X-Kiorly-Device-Token. A bearer
 *     token WITHOUT a session `sid` (only synthetic/legacy tokens; the login flow always signs `sid`) therefore stays accepted after
 *     revokeDevice if it simply omits the device headers — see the last `it` ("current contract"). Normal login tokens are closed by
 *     session revocation instead (test 1). Requiring device headers on every route would change the contract for web/test callers, so
 *     this is reported, not patched.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { PlanKey, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { JwtStrategy } from "../auth/jwt.strategy";
import type { JwtUser } from "../auth/jwt-user";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { MarketplaceFlagSnapshotService } from "../feature-flags/kiorly-flag-snapshot.service";
import { buildWorld, cleanup, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { MobileAlertsService } from "./mobile-alerts.service";
import { MobileEntitlementService } from "./mobile-entitlement.service";
import { MobileController } from "./mobile.controller";
import { MobileInterceptor } from "./mobile.interceptor";
import { MobilePlanGuard } from "./mobile-plan.guard";
import { MobilePushService } from "./mobile-push.service";
import { MobileService, sha256 } from "./mobile.service";
import { MobileUpgradeService } from "./mobile-upgrade.service";

const JWT_SECRET = process.env.JWT_SECRET?.trim() || "w107-mobile-revocation-test-secret-0123456789abcdef";
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const config = new ConfigService({ JWT_SECRET });
const snaps = new MarketplaceFlagSnapshotService(p, {} as never);
const ent = new MobileEntitlementService(p, new EntitlementsService(p), snaps);
const audit = new AuditService(p);
const push = new MobilePushService(p);
const alerts = new MobileAlertsService(p, audit);
const upgrade = new MobileUpgradeService(p, audit, ent, push);

/** The vitals recorder is the only boundary stubbed; every call is recorded so "the queued write did not execute" is assertable. */
const vitalsCalls: Array<{ tenantId: string; userId: string; patientId: string; rowId?: string }> = [];
const visits = {
  recordVitals: async (tenantId: string, u: JwtUser, patientId: string, _appointmentId: string | null, _v: unknown, opts?: { id?: string }) => {
    vitalsCalls.push({ tenantId, userId: u.userId, patientId, rowId: opts?.id });
    return { id: "vit_w107", critical: false, replayed: false };
  },
};
const svc = new MobileService(p, audit, ent, push, alerts, {} as never, visits as never, {} as never, upgrade);
const controller = new MobileController(svc, alerts, upgrade);
const interceptor = new MobileInterceptor(p, ent);
const planGuard = new MobilePlanGuard(config, ent);
const strategy = new JwtStrategy(p, config);
const jwt = new JwtService({ secret: JWT_SECRET });

type AuthPayload = { sub: string; tenantId: string | null; email: string; role: UserRole; sid?: string };
type StaffRow = { id: string; tenantId: string | null; email: string; role: UserRole };

type Req = { user?: JwtUser; headers: Record<string, string | string[] | undefined>; originalUrl: string; method: string };
type Refusal = { status: number; code: string | null; message: string };
type Outcome = { ok: true; value: unknown } | ({ ok: false } & Refusal);

const failure = (e: unknown): Refusal => {
  const err = e as { getStatus?: () => number; getResponse?: () => unknown; status?: number; message?: string };
  const raw = typeof err.getResponse === "function" ? err.getResponse() : undefined;
  const body = (raw && typeof raw === "object" ? raw : {}) as { code?: unknown; message?: unknown };
  return {
    status: typeof err.getStatus === "function" ? err.getStatus() : err.status ?? 500,
    code: typeof body.code === "string" ? body.code : null,
    message: typeof body.message === "string" ? body.message : err.message ?? String(e),
  };
};

/** One mobile request: plan gate -> JWT strategy (session + fresh role) -> interceptor (device + entitlement) -> controller -> service. */
async function mobileRequest(
  token: string | undefined,
  method: string,
  url: string,
  headers: Record<string, string> = {},
  handle: (u: JwtUser, req: Req) => unknown = () => undefined,
): Promise<Outcome> {
  const req: Req = { method, originalUrl: `/api/v1${url}`, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } };
  const ctx = { getType: () => "http", switchToHttp: () => ({ getRequest: () => req }) } as never;
  try {
    // APP_GUARD MobilePlanGuard
    await planGuard.canActivate(ctx);
    if (!token) throw new Error("missing bearer");
    // JwtAuthGuard -> passport-jwt verify -> JwtStrategy.validate (DB re-read of User + UserSession)
    let payload: AuthPayload;
    try {
      payload = jwt.verify<AuthPayload>(token);
    } catch {
      throw new UnauthorizedException();
    }
    let user: JwtUser;
    try {
      user = await strategy.validate(payload);
    } catch {
      throw new UnauthorizedException();
    }
    req.user = user;
    // APP_INTERCEPTOR MobileInterceptor -> controller handler
    let value: unknown;
    await interceptor.intercept(ctx, {
      handle: async () => {
        value = await handle(user, req);
        return {} as never;
      },
    } as never);
    return { ok: true, value };
  } catch (e) {
    return { ok: false, ...failure(e) };
  }
}

function expectOk(o: Outcome): unknown {
  if (!o.ok) assert.fail(`expected success, got HTTP ${o.status}${o.code ? ` ${o.code}` : ""}: ${o.message}`);
  return o.value;
}
function expectRefused(o: Outcome, status: number, code: string | null = null): Refusal {
  if (o.ok) assert.fail("expected the request to be refused, but it succeeded");
  assert.equal(o.status, status, `expected HTTP ${status}, got ${o.status}${o.code ? ` ${o.code}` : ""}: ${o.message}`);
  if (code !== null) assert.equal(o.code, code);
  return o;
}

const SUFFIX = `w107${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let worldA: World;
let worldB: World;

/** Fresh staff row in world A, created for one case only (role changes never leak between cases). */
const mkStaff = (label: string, role: UserRole) =>
  prisma.user.create({
    data: { tenantId: worldA.tenantId, email: `${label}.${SUFFIX}@w107.test`, passwordHash: "x", displayName: `W107 ${label}`, role, isTenantOwner: false },
  });
const mkSession = (userId: string) =>
  prisma.userSession.create({ data: { userId, refreshTokenHash: `w107-${randomUUID()}`, expiresAt: new Date(Date.now() + 86_400_000) } });
/** Mirrors auth.service login: access token carries sub/tenantId/email/role and, for real logins, the refresh-session `sid`. */
const signFor = (u: StaffRow, sid?: string): string => jwt.sign({ sub: u.id, tenantId: u.tenantId, email: u.email, role: u.role, ...(sid ? { sid } : {}) });
const deviceHeaders = (reg: { id: string; deviceToken: string }, deviceIdHeader = reg.id) => ({
  "x-kiorly-client": "kiorly/1.0.0",
  "x-kiorly-device": deviceIdHeader,
  "x-kiorly-device-token": reg.deviceToken,
});

describe("GM-11 mobile device and role revocation (real DB)", () => {
  before(async () => {
    await prisma.$connect();
    snaps.setSnapshotForTests(null);
    worldA = await buildWorld(prisma, `w107a${SUFFIX}`, { plan: PlanKey.PRO });
    worldB = await buildWorld(prisma, `w107b${SUFFIX}`, { plan: PlanKey.PRO });
  });
  after(async () => {
    // MobileDevice has no FK to Tenant, so remove the rows this suite created explicitly; the rest cascades with the tenant.
    await prisma.mobileDevice.deleteMany({ where: { tenantId: { in: [worldA?.tenantId, worldB?.tenantId].filter(Boolean) as string[] } } }).catch(() => undefined);
    if (worldA) await cleanup(prisma, worldA.tenantId);
    if (worldB) await cleanup(prisma, worldB.tenantId);
    await prisma.$disconnect();
  });

  it("(a)(b) a bound device token calls permitted endpoints; after revokeDevice the same token and a replayed queued write are refused", async () => {
    const doc = await mkStaff("revoke-doc", UserRole.PHYSICIAN);
    const sess = await mkSession(doc.id);
    const token = signFor(doc, sess.id); // a normal login token: carries sid, device registration binds to that session

    const reg = expectOk(await mobileRequest(token, "POST", "/mobile/devices", {}, (u) => controller.register(u, { deviceId: `w107-revoke-${SUFFIX}`, platform: "ios", name: "W107 iPhone", appVersion: "1.0.0" }))) as { id: string; deviceId: string; deviceToken: string; status: string };
    assert.equal(reg.status, "ACTIVE");
    assert.ok(reg.deviceToken.length > 30);
    const stored = await prisma.mobileDevice.findUniqueOrThrow({ where: { id: reg.id } });
    assert.notEqual(stored.tokenHash, reg.deviceToken, "device token is stored hashed");
    assert.equal(stored.sessionId, sess.id, "the device is bound to the refresh session it signed in with");
    const hdr = deviceHeaders(reg);

    // (a) permitted mobile endpoints work with the bound device token
    const inbox = expectOk(await mobileRequest(token, "GET", "/mobile/inbox", hdr, (u) => controller.inbox(u, {}))) as { items: unknown[]; unread: number };
    assert.ok(Array.isArray(inbox.items) && typeof inbox.unread === "number");
    const schedule = expectOk(await mobileRequest(token, "GET", "/mobile/schedule", hdr, (u) => controller.schedule(u, {}))) as { items: unknown[]; counts: { total: number } };
    assert.ok(Array.isArray(schedule.items) && typeof schedule.counts.total === "number");

    // A queued offline write: POST /mobile/vitals with an Idempotency-Key (the only replayable mobile write; there is no offline-sync API).
    const queueKey = `w107-queued-vitals-${SUFFIX}`;
    const vitalsBody = { patientId: worldA.patient.id, systolic: 132, pulse: 78 };
    const writeHdr = { ...hdr, "idempotency-key": queueKey };
    vitalsCalls.length = 0;
    const first = expectOk(await mobileRequest(token, "POST", "/mobile/vitals", writeHdr, (u) => controller.recordVitals(u, vitalsBody, queueKey))) as { critical: boolean };
    assert.equal(first.critical, false);
    assert.equal(vitalsCalls.length, 1);
    assert.deepEqual(vitalsCalls[0], { tenantId: worldA.tenantId, userId: doc.id, patientId: worldA.patient.id, rowId: `vit_idem_${sha256(`${worldA.tenantId}|${doc.id}|${queueKey}`).slice(0, 32)}` }, "stable row id for the offline Idempotency-Key");
    // a replay before revoke is accepted (idempotent) and derives the same row id
    expectOk(await mobileRequest(token, "POST", "/mobile/vitals", writeHdr, (u) => controller.recordVitals(u, vitalsBody, queueKey)));
    assert.equal(vitalsCalls.length, 2);
    assert.equal(vitalsCalls[1].rowId, vitalsCalls[0].rowId);

    // org-admin remote sign-out (DELETE /mobile/devices/:id), from the admin's own session
    const admin = worldA.admin.row;
    const adminToken = signFor(admin, (await mkSession(admin.id)).id);
    const revoked = expectOk(await mobileRequest(adminToken, "DELETE", `/mobile/devices/${reg.id}`, {}, (u) => controller.revoke(u, reg.id)));
    assert.deepEqual(revoked, { id: reg.id, status: "REVOKED" });
    const row = await prisma.mobileDevice.findUniqueOrThrow({ where: { id: reg.id } });
    assert.equal(row.status, "REVOKED");
    assert.ok(row.revokedAt, "revokedAt set");
    assert.equal(row.revokedBy, admin.id);
    assert.equal(row.pushToken, null, "push token cleared on revoke");
    assert.ok((await prisma.userSession.findUniqueOrThrow({ where: { id: sess.id } })).revokedAt, "the refresh session bound to the device is revoked");

    // (b) the SAME bearer token is refused on the next request (the session `sid` is revoked -> 401 at the JWT strategy)
    expectRefused(await mobileRequest(token, "GET", "/mobile/inbox", hdr, (u) => controller.inbox(u, {})), 401);
    // ... also when it omits the device headers
    expectRefused(await mobileRequest(token, "GET", "/mobile/inbox", {}, (u) => controller.inbox(u, {})), 401);
    // the replayed queued write (same JWT, same device headers, same Idempotency-Key) is refused before the controller/service
    expectRefused(await mobileRequest(token, "POST", "/mobile/vitals", writeHdr, (u) => controller.recordVitals(u, vitalsBody, queueKey)), 401);
    assert.equal(vitalsCalls.length, 2, "the queued write replay after revocation never reached the vitals recorder");
    assert.equal(await prisma.mobileDevice.count({ where: { tenantId: worldA.tenantId, id: reg.id, status: "ACTIVE" } }), 0);
  });

  it("(b) a device token whose bearer has no session sid is refused by device binding itself after revokeDevice (401 DEVICE_REVOKED)", async () => {
    const doc = await mkStaff("legacy-doc", UserRole.PHYSICIAN);
    const token = signFor(doc); // session-less bearer (synthetic/legacy): only the interceptor's device binding can stop it
    const reg = expectOk(await mobileRequest(token, "POST", "/mobile/devices", {}, (u) => controller.register(u, { deviceId: `w107-legacy-${SUFFIX}`, platform: "ios", name: "W107 legacy iPhone" }))) as { id: string; deviceToken: string };
    const hdr = deviceHeaders(reg);
    expectOk(await mobileRequest(token, "GET", "/mobile/inbox", hdr, (u) => controller.inbox(u, {})));

    // self sign-out (DELETE /mobile/devices/:id) — the device owner may always sign the device out
    expectOk(await mobileRequest(token, "DELETE", `/mobile/devices/${reg.id}`, {}, (u) => controller.revoke(u, reg.id)));
    assert.equal((await prisma.mobileDevice.findUniqueOrThrow({ where: { id: reg.id } })).status, "REVOKED");

    // same bearer + same device credential -> 401 DEVICE_REVOKED from MobileInterceptor on the next request
    expectRefused(await mobileRequest(token, "GET", "/mobile/inbox", hdr, (u) => controller.inbox(u, {})), 401, "DEVICE_REVOKED");
    // the refused request did not reach the handler
    let reached = false;
    expectRefused(await mobileRequest(token, "GET", "/mobile/inbox", hdr, () => { reached = true; return {}; }), 401, "DEVICE_REVOKED");
    assert.equal(reached, false);
    // other device-bound calls are refused the same way (the vitals write too)
    expectRefused(await mobileRequest(token, "POST", "/mobile/vitals", { ...hdr, "idempotency-key": `w107-legacy-queue-${SUFFIX}` }, (u) => controller.recordVitals(u, { patientId: worldA.patient.id, pulse: 70 }, `w107-legacy-queue-${SUFFIX}`)), 401, "DEVICE_REVOKED");
    // a rotated token does not work without re-registering: the revoked row's hash no longer matches any new guess
    expectRefused(await mobileRequest(token, "GET", "/mobile/inbox", { ...hdr, "x-kiorly-device-token": "not-the-token" }, (u) => controller.inbox(u, {})), 401, "DEVICE_REVOKED");
  });

  it("(c) a role change in the DB takes effect on the VERY NEXT mobile request with the same JWT and bound device", async () => {
    const doc = await mkStaff("role-doc", UserRole.PHYSICIAN);
    const token = signFor(doc, (await mkSession(doc.id)).id);
    const reg = expectOk(await mobileRequest(token, "POST", "/mobile/devices", {}, (u) => controller.register(u, { deviceId: `w107-role-${SUFFIX}`, platform: "ios", name: "W107 role iPhone" }))) as { id: string; deviceToken: string };
    const hdr = deviceHeaders(reg);

    // permitted BEFORE the role change: physician reads prescriptions and records a (queued/offline) vitals write
    const listed = expectOk(await mobileRequest(token, "GET", "/mobile/prescriptions", hdr, (u) => controller.prescriptions(u, "pending"))) as { status: string; items: unknown[] };
    assert.equal(listed.status, "pending");
    const queueKey = `w107-role-queue-${SUFFIX}`;
    const writeHdr = { ...hdr, "idempotency-key": queueKey };
    vitalsCalls.length = 0;
    expectOk(await mobileRequest(token, "POST", "/mobile/vitals", writeHdr, (u) => controller.recordVitals(u, { patientId: worldA.patient.id, pulse: 80 }, queueKey)));
    assert.equal(vitalsCalls.length, 1);

    // downgrade in the DB: physician -> receptionist (the access token is NOT re-issued; its role claim still says PHYSICIAN)
    await prisma.user.update({ where: { id: doc.id }, data: { role: UserRole.RECEPTIONIST, additionalRoles: [] } });
    assert.equal(jwt.verify<AuthPayload>(token).role, "PHYSICIAN", "the bearer token still carries the old role claim; the next request must read the DB role");

    // NEXT request, same token + same active device: now refused for the role-gated endpoints
    expectRefused(await mobileRequest(token, "GET", "/mobile/prescriptions", hdr, (u) => controller.prescriptions(u, "pending")), 403, "MODULE_NOT_ALLOWED");
    // the replayed queued write is refused for the downgraded role and never reaches the writer
    expectRefused(await mobileRequest(token, "POST", "/mobile/vitals", writeHdr, (u) => controller.recordVitals(u, { patientId: worldA.patient.id, pulse: 80 }, queueKey)), 403, "FORBIDDEN");
    assert.equal(vitalsCalls.length, 1, "the downgraded role cannot replay the queued vitals write");
    // the device is still ACTIVE and role-agnostic routes still work: revocation did not happen, only the role scope changed
    expectOk(await mobileRequest(token, "GET", "/mobile/inbox", hdr, (u) => controller.inbox(u, {})));
    assert.equal((await prisma.mobileDevice.findUniqueOrThrow({ where: { id: reg.id } })).status, "ACTIVE");

    // additional role GRANTED in the DB (NURSE + additional PHYSICIAN) -> next request may read prescriptions again
    await prisma.user.update({ where: { id: doc.id }, data: { role: UserRole.NURSE, additionalRoles: [UserRole.PHYSICIAN] } });
    expectOk(await mobileRequest(token, "GET", "/mobile/prescriptions", hdr, (u) => controller.prescriptions(u, "pending")));
    // additional role REMOVED -> refused again on the very next request
    await prisma.user.update({ where: { id: doc.id }, data: { role: UserRole.NURSE, additionalRoles: [] } });
    expectRefused(await mobileRequest(token, "GET", "/mobile/prescriptions", hdr, (u) => controller.prescriptions(u, "pending")), 403, "MODULE_NOT_ALLOWED");
  });

  it("(d) a device bound to one staff member is refused for another staff member of the same tenant and for another tenant", async () => {
    const docA = await mkStaff("bind-doc-a", UserRole.PHYSICIAN);
    const tokenA = signFor(docA, (await mkSession(docA.id)).id);
    const regA = expectOk(await mobileRequest(tokenA, "POST", "/mobile/devices", {}, (u) => controller.register(u, { deviceId: `w107-bind-${SUFFIX}`, platform: "android", name: "W107 bind Android" }))) as { id: string; deviceId: string; deviceToken: string };
    const hdrA = deviceHeaders(regA);
    // control: its owner can use it
    expectOk(await mobileRequest(tokenA, "GET", "/mobile/inbox", hdrA, (u) => controller.inbox(u, {})));

    // same tenant, DIFFERENT staff member bearing the owner's device credential
    const otherA = await mkStaff("bind-other-a", UserRole.PHYSICIAN);
    const tokenOther = signFor(otherA, (await mkSession(otherA.id)).id);
    expectRefused(await mobileRequest(tokenOther, "GET", "/mobile/inbox", hdrA, (u) => controller.inbox(u, {})), 401, "DEVICE_REVOKED");
    // ... whether the header carries the row id or the client-generated deviceId, it never matches another user's device
    expectRefused(await mobileRequest(tokenOther, "GET", "/mobile/inbox", deviceHeaders(regA, regA.deviceId), (u) => controller.inbox(u, {})), 401, "DEVICE_REVOKED");
    // ... and the other staff member's own (unregistered) device header is refused too
    expectRefused(await mobileRequest(tokenOther, "GET", "/mobile/inbox", { ...hdrA, "x-kiorly-device": `not-a-device-${SUFFIX}` }, (u) => controller.inbox(u, {})), 401, "DEVICE_REVOKED");

    // ANOTHER TENANT's staff member bearing tenant A's device credential
    const docB = worldB.clinician.row;
    const tokenB = signFor(docB, (await mkSession(docB.id)).id);
    expectRefused(await mobileRequest(tokenB, "GET", "/mobile/inbox", hdrA, (u) => controller.inbox(u, {})), 401, "DEVICE_REVOKED");
    // control: tenant B's own device works for tenant B's staff
    const regB = expectOk(await mobileRequest(tokenB, "POST", "/mobile/devices", {}, (u) => controller.register(u, { deviceId: `w107-b-${SUFFIX}`, platform: "android", name: "W107 tenant B Android" }))) as { id: string; deviceToken: string };
    expectOk(await mobileRequest(tokenB, "GET", "/mobile/inbox", deviceHeaders(regB), (u) => controller.inbox(u, {})));

    // a bearer whose sub/tenantId pair does not match a User row is refused at the JWT strategy (tenant claim is re-checked in the DB)
    const mismatched = jwt.sign({ sub: docA.id, tenantId: worldB.tenantId, email: docA.email, role: docA.role });
    expectRefused(await mobileRequest(mismatched, "GET", "/mobile/inbox", hdrA, (u) => controller.inbox(u, {})), 401);
  });

  it("(e) after remote sign-out the cached token stays dead; re-authenticating with a new session issues a NEW device token and the old token is refused", async () => {
    const doc = await mkStaff("reauth-doc", UserRole.PHYSICIAN);
    const s1 = await mkSession(doc.id);
    const t1 = signFor(doc, s1.id);
    const deviceId = `w107-reauth-${SUFFIX}`;
    const body = { deviceId, platform: "ios", name: "W107 reauth iPhone" };
    const reg1 = expectOk(await mobileRequest(t1, "POST", "/mobile/devices", {}, (u) => controller.register(u, body))) as { id: string; deviceToken: string; status: string };
    const hdr1 = deviceHeaders(reg1);
    expectOk(await mobileRequest(t1, "GET", "/mobile/inbox", hdr1, (u) => controller.inbox(u, {})));

    // self sign-out from the device
    expectOk(await mobileRequest(t1, "DELETE", `/mobile/devices/${reg1.id}`, {}, (u) => controller.revoke(u, reg1.id)));
    // the cached bearer + cached device token cannot read the local-store data source again
    expectRefused(await mobileRequest(t1, "GET", "/mobile/inbox", hdr1, (u) => controller.inbox(u, {})), 401);
    expectRefused(await mobileRequest(t1, "GET", "/mobile/inbox", hdr1, (u) => controller.inbox(u, {})), 401);

    // fresh login session (new sid) -> the app re-registers the same install; the device comes back ACTIVE with a ROTATED token
    const s2 = await mkSession(doc.id);
    const t2 = signFor(doc, s2.id);
    const reg2 = expectOk(await mobileRequest(t2, "POST", "/mobile/devices", {}, (u) => controller.register(u, body))) as { id: string; deviceToken: string; status: string };
    assert.equal(reg2.id, reg1.id, "same install row");
    assert.notEqual(reg2.deviceToken, reg1.deviceToken, "re-registering rotates the device token");
    assert.equal(reg2.status, "ACTIVE");
    const hdr2 = deviceHeaders(reg2);
    expectOk(await mobileRequest(t2, "GET", "/mobile/inbox", hdr2, (u) => controller.inbox(u, {})));

    // the old device token cannot be paired with the new session
    expectRefused(await mobileRequest(t2, "GET", "/mobile/inbox", hdr1, (u) => controller.inbox(u, {})), 401, "DEVICE_REVOKED");
    // the old revoked-session bearer stays dead even when presenting the fresh device token
    expectRefused(await mobileRequest(t1, "GET", "/mobile/inbox", hdr2, (u) => controller.inbox(u, {})), 401);
  });

  it("current contract / gap: device binding is only enforced when the request presents device headers, so a session-less bearer survives revokeDevice without them", async () => {
    const doc = await mkStaff("gap-doc", UserRole.PHYSICIAN);
    const token = signFor(doc); // no sid — synthetic/legacy; auth.service login always signs a sid
    const reg = expectOk(await mobileRequest(token, "POST", "/mobile/devices", {}, (u) => controller.register(u, { deviceId: `w107-gap-${SUFFIX}`, platform: "ios", name: "W107 gap iPhone" }))) as { id: string; deviceToken: string };
    const hdr = deviceHeaders(reg);
    expectOk(await mobileRequest(token, "GET", "/mobile/inbox", hdr, (u) => controller.inbox(u, {})));
    expectOk(await mobileRequest(token, "DELETE", `/mobile/devices/${reg.id}`, {}, (u) => controller.revoke(u, reg.id)));
    // with the device headers the revoked device is refused...
    expectRefused(await mobileRequest(token, "GET", "/mobile/inbox", hdr, (u) => controller.inbox(u, {})), 401, "DEVICE_REVOKED");
    // ... without them the same session-less bearer is still accepted (documented limitation, not patched: normal login tokens carry sid and are killed by session revocation)
    expectOk(await mobileRequest(token, "GET", "/mobile/inbox", {}, (u) => controller.inbox(u, {})));
  });
});
