import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { PrismaClient } from "@prisma/client";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from "jose";
import { randomUUID } from "node:crypto";
import type { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { AuthSessionService } from "./auth-session.service";
import { MarketplaceOidcService } from "./kiorly-oidc.service";
import type { MarketplaceIdentityClaims, MarketplaceOidcPort } from "./kiorly-oidc.port";
import { createPrismaClient } from "../prisma/create-prisma-client";

const prisma = createPrismaClient();
const prismaSvc = prisma as unknown as PrismaService;
const sessions = new AuthSessionService(prismaSvc);
const ISSUER = "http://localhost:4400";
const CLIENT = "kiorly-clinic";

describe("KCV-201 Sign in with Kiorly Passport", () => {
  let userId: string;
  let otherUserId: string;
  let tenantId: string;
  let otherTenantId: string;
  let privateKey: CryptoKey;
  let jwks: JWK[];
  let nextClaims: MarketplaceIdentityClaims;
  let mfaFor = new Set<string>();
  let svc: MarketplaceOidcService;
  let lastChecks: { state: string; nonce: string; codeVerifier: string } | null = null;
  let lastChallenge = "";
  const savedIssuer = process.env.KIORLY_OIDC_ISSUER;

  const auth = {
    issueSsoSession: async (uid: string, mfaCode?: string) => {
      if (mfaFor.has(uid) && mfaCode !== "123456") {
        const { UnauthorizedException } = await import("@nestjs/common");
        throw new UnauthorizedException({ errorCode: "MFA_REQUIRED", mfaWhatsApp: false });
      }
      const s = await sessions.createSession(uid);
      return { accessToken: "jwt", sessionId: s.sessionId, refreshToken: s.refreshToken, user: { id: uid } };
    },
  };

  const port = (): MarketplaceOidcPort => ({
    issuer: ISSUER,
    clientId: CLIENT,
    authorizationUrl: ({ state, nonce, codeChallenge }) => {
      lastChallenge = codeChallenge;
      void nonce;
      return `${ISSUER}/auth?state=${state}&code_challenge=${codeChallenge}&code_challenge_method=S256`;
    },
    exchange: async (_p, checks) => {
      lastChecks = checks;
      return nextClaims;
    },
    endSessionUrl: ({ idTokenHint, postLogoutRedirectUri }) =>
      `${ISSUER}/session/end?id_token_hint=${idTokenHint}${postLogoutRedirectUri ? `&post_logout_redirect_uri=${encodeURIComponent(postLogoutRedirectUri)}` : ""}`,
    logoutKeys: () => createLocalJWKSet({ keys: jwks }),
  });

  async function logoutToken(claims: Record<string, unknown>, over: { aud?: string; iss?: string } = {}) {
    return new SignJWT({ events: { "http://schemas.openid.net/event/backchannel-logout": {} }, ...claims })
      .setProtectedHeader({ alg: "RS256", typ: "logout+jwt", kid: "k1" })
      .setIssuer(over.iss ?? ISSUER)
      .setAudience(over.aud ?? CLIENT)
      .setIssuedAt()
      .setExpirationTime("2m")
      .setJti(randomUUID())
      .sign(privateKey);
  }

  /** A Web Push subscription belonging to `uid` (S22: revoked with the user's sessions on subject-wide logout). */
  async function seedPush(uid: string, tid: string, tag: string) {
    return prisma.pushSubscription.create({
      data: { tenantId: tid, userId: uid, endpoint: `https://push.example.invalid/w87/${tag}/${randomUUID()}`, p256dh: "BSyntheticW87Key", auth: "syntheticW87Auth" },
    });
  }

  async function startAndState(): Promise<string> {
    const { authorizationUrl } = await svc.startLogin();
    return new URL(authorizationUrl).searchParams.get("state")!;
  }

  before(async () => {
    await prisma.$connect();
    await prisma.kiorlyLogoutTokenSeen.deleteMany({});
    process.env.KIORLY_OIDC_ISSUER = ISSUER;
    const u = await prisma.user.findFirstOrThrow({ where: { email: "dr.ahmed@drahmedshall.com", deletedAt: null } });
    const o = await prisma.user.findFirstOrThrow({ where: { email: "admin@drahmedshall.com", deletedAt: null } });
    userId = u.id;
    otherUserId = o.id;
    assert.ok(u.tenantId && o.tenantId, "seed users must belong to a tenant for push subscriptions");
    tenantId = u.tenantId;
    otherTenantId = o.tenantId;
    const kp = await generateKeyPair("RS256");
    privateKey = kp.privateKey as CryptoKey;
    jwks = [{ ...(await exportJWK(kp.publicKey)), kid: "k1", alg: "RS256", use: "sig" }];
    svc = new MarketplaceOidcService(prismaSvc, auth as never, new AuditService(prismaSvc), { isEnabledForUser: async () => true } as never);
    svc.setPortForTests(port());
  });
  beforeEach(async () => {
    await prisma.kiorlyIdentityLink.deleteMany({ where: { userId: { in: [userId, otherUserId] } } });
    await prisma.kiorlyOidcTransaction.deleteMany({});
    await prisma.userSession.deleteMany({ where: { kiorlySid: { not: null } } });
    await prisma.pushSubscription.deleteMany({ where: { userId: { in: [userId, otherUserId] } } });
    mfaFor = new Set();
  });
  after(async () => {
    await prisma.kiorlyIdentityLink.deleteMany({ where: { userId: { in: [userId, otherUserId] } } });
    await prisma.kiorlyOidcTransaction.deleteMany({});
    await prisma.kiorlyLogoutTokenSeen.deleteMany({}); // the replay cache is shared and the test counts it: a second run on the same database must start empty
    await prisma.pushSubscription.deleteMany({ where: { userId: { in: [userId, otherUserId] } } });
    if (savedIssuer === undefined) delete process.env.KIORLY_OIDC_ISSUER;
    else process.env.KIORLY_OIDC_ISSUER = savedIssuer;
    await prisma.$disconnect();
  });

  it("unset KIORLY_OIDC_ISSUER ⇒ disabled, no behaviour change", async () => {
    const off = new MarketplaceOidcService(prismaSvc, auth as never, new AuditService(prismaSvc), { isEnabledForUser: async () => true } as never);
    const keep = process.env.KIORLY_OIDC_ISSUER;
    delete process.env.KIORLY_OIDC_ISSUER;
    assert.equal(await off.isEnabled(), false);
    await assert.rejects(() => off.startLogin());
    process.env.KIORLY_OIDC_ISSUER = keep;
  });

  it("account.provider_sso OFF hides the button", async () => {
    const flagOff = new MarketplaceOidcService(prismaSvc, auth as never, new AuditService(prismaSvc), { isEnabledForUser: async () => false } as never);
    assert.equal(await flagOff.isEnabled(), false);
  });

  it("start uses PKCE S256 and the state/nonce/verifier are stored server-side", async () => {
    const state = await startAndState();
    assert.match(lastChallenge, /^[A-Za-z0-9_-]{43}$/);
    const txn = await prisma.kiorlyOidcTransaction.findUniqueOrThrow({ where: { state } });
    assert.equal(txn.mode, "LOGIN");
    assert.ok(txn.codeVerifier.length >= 43 && txn.nonce.length > 20);
  });

  it("unlinked subject is never auto-merged or auto-created", async () => {
    nextClaims = { sub: "kx-sub-unlinked", phone_number_verified: true };
    const state = await startAndState();
    const res = await svc.handleCallback({ code: "c", state }, {});
    assert.deepEqual(res, { status: "LINK_REQUIRED" });
    assert.equal(await prisma.kiorlyIdentityLink.count({ where: { subject: "kx-sub-unlinked" } }), 0);
  });

  it("link requires password re-auth; then login works and binds sid; transaction is single-use", async () => {
    await assert.rejects(() => svc.startLink(userId, "wrong-password"));
    const { authorizationUrl } = await svc.startLink(userId, "demo");
    const state = new URL(authorizationUrl).searchParams.get("state")!;
    nextClaims = { sub: "kx-sub-1", phone_number_verified: true };
    assert.deepEqual(await svc.handleCallback({ code: "c", state }, {}), { status: "LINKED" });
    assert.equal(lastChecks?.state, state);
    await assert.rejects(() => svc.handleCallback({ code: "c", state }, {}), /Unknown or expired/);

    const s2 = await startAndState();
    nextClaims = { sub: "kx-sub-1", sid: "sid-A" };
    const res = await svc.handleCallback({ code: "c", state: s2 }, {});
    assert.equal(res.status, "SESSION");
    const row = await prisma.userSession.findFirstOrThrow({ where: { kiorlySid: "sid-A" } });
    assert.equal(row.userId, userId);
    assert.equal(row.revokedAt, null);

    // sign-out must end the Passport session too: the callback hands the web app the RP-initiated logout URL (id_token_hint)
    nextClaims = { sub: "kx-sub-1", sid: "sid-B", idToken: "id.token.jwt" };
    const withHint = await svc.handleCallback({ code: "c", state: await startAndState() }, {});
    assert.equal(withHint.status, "SESSION");
    const url = new URL((withHint as { endSessionUrl?: string }).endSessionUrl!);
    assert.equal(url.pathname, "/session/end");
    assert.equal(url.searchParams.get("id_token_hint"), "id.token.jwt");
    const expectedPostLogout = new URL(process.env.APP_WEB_URL?.trim() || "http://localhost:5174/").href;
    assert.equal(url.searchParams.get("post_logout_redirect_uri"), expectedPostLogout);
    // no ID token (should never happen against Passport) => no logout URL, sign-out stays local
    nextClaims = { sub: "kx-sub-1", sid: "sid-C" };
    const bare = await svc.handleCallback({ code: "c", state: await startAndState() }, {});
    assert.equal((bare as { endSessionUrl?: string }).endSessionUrl, undefined);
  });

  it("a Kiorly subject can't be linked to two users, nor a user to two subjects", async () => {
    const a = await svc.startLink(userId, "demo");
    nextClaims = { sub: "kx-sub-2" };
    await svc.handleCallback({ code: "c", state: new URL(a.authorizationUrl).searchParams.get("state")! }, {});
    await assert.rejects(() => svc.startLink(userId, "demo"), /already linked/);
    const b = await svc.startLink(otherUserId, "demo");
    await assert.rejects(
      () => svc.handleCallback({ code: "c", state: new URL(b.authorizationUrl).searchParams.get("state")! }, {}),
      /already linked to another/,
    );
  });

  it("MFA user: Kiorly login alone does not unlock — TOTP step-up ticket required", async () => {
    await prisma.kiorlyIdentityLink.create({ data: { userId, issuer: ISSUER, subject: "kx-sub-mfa", linkedVia: "PASSWORD_REAUTH" } });
    mfaFor.add(userId);
    nextClaims = { sub: "kx-sub-mfa", sid: "sid-M" };
    const state = await startAndState();
    const res = await svc.handleCallback({ code: "c", state }, {});
    assert.equal(res.status, "MFA_REQUIRED");
    const ticket = (res as { ticket: string }).ticket;
    await assert.rejects(() => svc.completeWithMfa(ticket, "000000", {}));
    const done = await svc.completeWithMfa(ticket, "123456", {});
    assert.equal(done.status, "SESSION");
    assert.equal((await prisma.userSession.findFirstOrThrow({ where: { kiorlySid: "sid-M" } })).userId, userId);
    await assert.rejects(() => svc.completeWithMfa(ticket, "123456", {}), /Unknown or expired/);
  });

  it("back-channel logout revokes sessions by sid; rejects bad aud/signature/replay", async () => {
    await prisma.kiorlyIdentityLink.create({ data: { userId, issuer: ISSUER, subject: "kx-sub-bc", linkedVia: "PASSWORD_REAUTH" } });
    const s = await sessions.createSession(userId);
    await prisma.userSession.update({ where: { id: s.sessionId }, data: { kiorlySid: "sid-BC" } });
    const push = await seedPush(userId, tenantId, "sid-bc");
    const tok = await logoutToken({ sid: "sid-BC", sub: "kx-sub-bc" });
    assert.deepEqual(await svc.backchannelLogout(tok), { revoked: 1 });
    assert.ok((await prisma.userSession.findUniqueOrThrow({ where: { id: s.sessionId } })).revokedAt);
    // single-session (sid) logout has no session↔endpoint mapping: push subscriptions stay (S22)
    assert.equal(await prisma.pushSubscription.count({ where: { id: push.id } }), 1);
    await assert.rejects(() => svc.backchannelLogout(tok), /replayed/);
    // a SECOND API instance (own service object, same database) refuses the same token: the replay cache is shared, not per process
    const otherInstance = new MarketplaceOidcService(prismaSvc, {} as never, new AuditService(prismaSvc), { isEnabledForUser: async () => true } as never);
    otherInstance.setPortForTests(port());
    await assert.rejects(() => otherInstance.backchannelLogout(tok), /replayed/);
    assert.equal(await prisma.kiorlyLogoutTokenSeen.count(), 1);
    const badAud = await logoutToken({ sid: "x" }, { aud: "other" });
    await assert.rejects(() => svc.backchannelLogout(badAud), /invalid logout token/);
    const other = await generateKeyPair("RS256");
    const forged = await new SignJWT({ events: { "http://schemas.openid.net/event/backchannel-logout": {} }, sid: "x" })
      .setProtectedHeader({ alg: "RS256", typ: "logout+jwt", kid: "k1" })
      .setIssuer(ISSUER).setAudience(CLIENT).setIssuedAt().setExpirationTime("2m").setJti(randomUUID())
      .sign(other.privateKey);
    await assert.rejects(() => svc.backchannelLogout(forged), /invalid logout token/);
    await assert.rejects(() => svc.backchannelLogout(undefined), /missing logout_token/);
  });

  it("subject.deleted by sub revokes all sessions and removes the link", async () => {
    await prisma.kiorlyIdentityLink.create({ data: { userId, issuer: ISSUER, subject: "kx-sub-del", linkedVia: "PASSWORD_REAUTH" } });
    const s = await sessions.createSession(userId);
    await seedPush(userId, tenantId, "sub-del");
    const otherPush = await seedPush(otherUserId, otherTenantId, "sub-del-other");
    const tok = await new SignJWT({
      events: {
        "http://schemas.openid.net/event/backchannel-logout": {},
        "https://schemas.kiorly.com/event/subject.deleted": {},
      },
      sub: "kx-sub-del",
    })
      .setProtectedHeader({ alg: "RS256", typ: "logout+jwt", kid: "k1" })
      .setIssuer(ISSUER).setAudience(CLIENT).setIssuedAt().setExpirationTime("2m").setJti(randomUUID())
      .sign(privateKey);
    const r = await svc.backchannelLogout(tok);
    assert.ok(r.revoked >= 1);
    assert.ok((await prisma.userSession.findUniqueOrThrow({ where: { id: s.sessionId } })).revokedAt);
    assert.equal(await prisma.kiorlyIdentityLink.count({ where: { subject: "kx-sub-del" } }), 0);
    assert.equal(await prisma.pushSubscription.count({ where: { userId } }), 0, "subject-wide logout must delete the user's push subscriptions");
    assert.equal(await prisma.pushSubscription.count({ where: { id: otherPush.id } }), 1, "another user's push subscription must stay");
  });

  it("sub-only back-channel logout revokes all sessions AND deletes the user's push subscriptions", async () => {
    await prisma.kiorlyIdentityLink.create({ data: { userId, issuer: ISSUER, subject: "kx-sub-all", linkedVia: "PASSWORD_REAUTH" } });
    const s = await sessions.createSession(userId);
    await seedPush(userId, tenantId, "sub-all-1");
    await seedPush(userId, tenantId, "sub-all-2");
    const otherPush = await seedPush(otherUserId, otherTenantId, "sub-all-other");
    const tok = await logoutToken({ sub: "kx-sub-all" }); // no sid: every session of the user
    const r = await svc.backchannelLogout(tok);
    assert.ok(r.revoked >= 1, "revoked still counts revoked sessions");
    assert.ok((await prisma.userSession.findUniqueOrThrow({ where: { id: s.sessionId } })).revokedAt);
    assert.equal(await prisma.pushSubscription.count({ where: { userId } }), 0, "subject-wide logout must delete all of that user's push subscriptions");
    assert.equal(await prisma.pushSubscription.count({ where: { id: otherPush.id } }), 1, "another user's push subscription must stay");
    assert.equal(await prisma.kiorlyIdentityLink.count({ where: { subject: "kx-sub-all" } }), 1, "sub-only logout keeps the link");
  });

  describe("verified-phone link (KIORLY_PASSPORT_PHONE_LINK)", () => {
    let phone: string | null = null;
    let emp: { id: string; phone: string } | null = null;
    let phoneUser = "";
    before(async () => {
      // a unique phone on the seed staff member (restored afterwards): the match must hit exactly one active staff member
      const e = await prisma.employee.findFirst({ where: { userId: { not: null }, deletedAt: null, user: { deletedAt: null, deactivatedAt: null } }, select: { id: true, phone: true, userId: true } });
      if (!e?.userId) return;
      phoneUser = e.userId; emp = e; phone = `+2011${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
      await prisma.employee.update({ where: { id: e.id }, data: { phone } });
    });
    after(async () => { if (emp) await prisma.employee.update({ where: { id: emp.id }, data: { phone: emp.phone } }); if (phoneUser) await prisma.kiorlyIdentityLink.deleteMany({ where: { userId: phoneUser } }); });
    const run = async (claims: MarketplaceIdentityClaims) => { nextClaims = claims; const state = await startAndState(); return svc.handleCallback({ code: "c", state }, {}); };
    it("is OFF by default: the same verified phone still needs the explicit link", async (t) => {
      if (!phone) return t.skip("seed staff member has no phone");
      delete process.env.KIORLY_PASSPORT_PHONE_LINK;
      assert.deepEqual(await run({ sub: "kx-sub-phone-off", phone_number: phone, phone_number_verified: true }), { status: "LINK_REQUIRED" });
    });
    it("ON: a verified phone that matches exactly one staff member links and signs in; an unverified phone never does", async (t) => {
      if (!phone) return t.skip("seed staff member has no phone");
      process.env.KIORLY_PASSPORT_PHONE_LINK = "true";
      try {
        assert.deepEqual(await run({ sub: "kx-sub-phone-unverified", phone_number: phone, phone_number_verified: false }), { status: "LINK_REQUIRED" });
        const r = await run({ sub: "kx-sub-phone-on", phone_number: phone, phone_number_verified: true });
        assert.equal(r.status, "SESSION");
        const link = await prisma.kiorlyIdentityLink.findUniqueOrThrow({ where: { userId: phoneUser } });
        assert.equal(link.linkedVia, "VERIFIED_PHONE"); assert.equal(link.subject, "kx-sub-phone-on");
        // a second Passport identity with the same phone never takes over an already linked user
        assert.deepEqual(await run({ sub: "kx-sub-phone-second", phone_number: phone, phone_number_verified: true }), { status: "LINK_REQUIRED" });
      } finally { delete process.env.KIORLY_PASSPORT_PHONE_LINK; }
    });
  });
});
