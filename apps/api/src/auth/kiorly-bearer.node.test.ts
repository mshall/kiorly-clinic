import { after, afterEach, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { SignJWT, exportJWK, generateKeyPair, type JWK } from "jose";
import { MarketplaceBearerService, normalizePhone, readBearerConfig } from "./kiorly-bearer.service";

const env = { ...process.env };
afterEach(() => { process.env = { ...env }; });

let server: http.Server; let issuer = ""; let priv: CryptoKey; let jwk: JWK;
const sign = (claims: Record<string, unknown>, aud = "kiorex-api", over: { iss?: string; sub?: string } = {}) =>
  new SignJWT({ client_id: "kiorly", phone_number: "+201000002001", phone_number_verified: true, ...claims })
    .setProtectedHeader({ alg: "RS256", kid: "k1" }).setIssuer(over.iss ?? issuer).setAudience(aud).setSubject(over.sub ?? "SUB-1").setIssuedAt().setExpirationTime("10m").sign(priv);

before(async () => {
  const kp = await generateKeyPair("RS256", { extractable: true });
  priv = kp.privateKey as CryptoKey; jwk = { ...(await exportJWK(kp.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  server = http.createServer((req, res) => { res.setHeader("content-type", "application/json"); res.end(req.url === "/jwks" ? JSON.stringify({ keys: [jwk] }) : "{}"); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  issuer = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
after(() => server.close());
const on = () => { process.env.NODE_ENV = "test"; process.env.KIORLY_OIDC_ISSUER = issuer; delete process.env.KIORLY_OIDC_ACCEPT_BEARER; };

type Row = Record<string, unknown>;
function svc(opts: { links?: Row[]; employees?: Row[]; user?: Row | null; sessions?: Row[] } = {}) {
  const links = opts.links ?? []; const audits: unknown[] = []; const created: Row[] = []; const sessions = opts.sessions ?? [];
  const matches = (row: Row, where: Row): boolean =>
    Object.entries(where).every(([k, v]) => {
      if (v && typeof v === "object" && !(v instanceof Date) && "not" in (v as Row)) return row[k] !== (v as { not: unknown }).not;
      return row[k] === v;
    });
  const prisma = {
    kiorexIdentityLink: {
      findUnique: async ({ where }: { where: { issuer_subject: { subject: string } } }) => links.find((l) => l.subject === where.issuer_subject.subject) ?? null,
      create: async ({ data }: { data: Row }) => { created.push(data); links.push(data); return data; },
    },
    employee: { findMany: async ({ where }: { where: { phone: { in: string[] } } }) => (opts.employees ?? []).filter((e) => where.phone.in.includes(e.phone as string)) },
    user: { findFirst: async () => (opts.user === undefined ? { id: "u1", tenantId: "t1", email: "a@b.c", role: "RECEPTIONIST", additionalRoles: [], isTenantOwner: false, mfaEnabled: false } : opts.user) },
    userSession: {
      findFirst: async ({ where }: { where: Row }) => sessions.find((r) => matches(r, where)) ?? null,
      create: async ({ data }: { data: Row }) => {
        if (sessions.some((r) => r.id === data.id)) { const e = new Error("Unique constraint failed") as Error & { code?: string }; e.code = "P2002"; throw e; }
        const row: Row = { revokedAt: null, kiorexSid: null, createdAt: new Date(), lastSeenAt: new Date(), ...data };
        sessions.push(row);
        return row;
      },
      update: async ({ where, data }: { where: Row; data: Row }) => {
        const row = sessions.find((r) => r.id === where.id);
        if (!row) throw new Error("Session row not found");
        Object.assign(row, data);
        return row;
      },
    },
  };
  return { s: new MarketplaceBearerService(prisma as never, { recordEvent: async (e: unknown) => { audits.push(e); } } as never), audits, created, sessions };
}
const emp = (over: Row = {}) => ({ userId: "u1", phone: "+201000002001", user: { tenantId: "t1" }, ...over });

describe("Passport bearer config", () => {
  it("needs an issuer; production needs an explicit opt-in; phone linking is off in production by default", () => {
    assert.equal(readBearerConfig({} as never), null);
    assert.ok(readBearerConfig({ KIORLY_OIDC_ISSUER: "http://i/" } as never));
    assert.equal(readBearerConfig({ KIORLY_OIDC_ISSUER: "http://i", KIORLY_OIDC_ACCEPT_BEARER: "false" } as never), null);
    assert.equal(readBearerConfig({ KIORLY_OIDC_ISSUER: "http://i", NODE_ENV: "production" } as never), null);
    assert.equal(readBearerConfig({ KIORLY_OIDC_ISSUER: "http://i", NODE_ENV: "production", AUTH_MODE: "oidc" } as never)!.phoneLink, false);
    assert.equal(normalizePhone("+20 100 000-2001"), "+201000002001");
  });
});

describe("Passport bearer authentication", () => {
  it("maps a linked subject to the user (role from our row, not from the token)", async () => {
    on();
    const { s } = svc({ links: [{ subject: "SUB-1", userId: "u1" }] });
    const t = await sign({ kx_roles: ["super_admin"], role: "GROUP_ADMIN" });
    assert.equal(s.accepts(t), true);
    const u = await s.authenticate(t);
    assert.deepEqual([u.userId, u.role, u.tenantId], ["u1", "RECEPTIONIST", "t1"]);
  });
  it("first login links the unique staff member by verified phone (audited); an HS256 product token is not claimed", async () => {
    on();
    const { s, audits, created } = svc({ employees: [emp()] });
    await s.authenticate(await sign({}));
    assert.equal(created.length, 1); assert.equal(created[0]!.linkedVia, "PHONE_MATCH"); assert.equal(audits.length, 1);
    const hs = await new SignJWT({}).setProtectedHeader({ alg: "HS256" }).sign(new TextEncoder().encode("x".repeat(32)));
    assert.equal(s.accepts(hs), false);
  });
  it("matches an Employee.phone saved by the HR screen (digits only, no +) as well as the E.164 form", async () => {
    on();
    const digits = svc({ employees: [emp({ phone: "201000002001" })] });
    await digits.s.authenticate(await sign({}));
    assert.equal(digits.created.length, 1);
    // another country's number with the same trailing digits must not match
    const { s } = svc({ employees: [emp({ phone: "101000002001" })] });
    await assert.rejects(s.authenticate(await sign({})), (e: { getResponse?: () => { errorCode?: string } }) => e.getResponse?.().errorCode === "PASSPORT_NOT_LINKED");
  });
  it("refuses unverified phones, ambiguous matches, unknown phones, other clients, audiences and issuers", async () => {
    on();
    const rej = async (s: MarketplaceBearerService, t: string, code?: string) => assert.rejects(s.authenticate(t), (e: { getResponse?: () => { errorCode?: string } }) => code === undefined || e.getResponse?.().errorCode === code);
    await rej(svc({ employees: [emp()] }).s, await sign({ phone_number_verified: false }), "PASSPORT_NOT_LINKED");
    await rej(svc({ employees: [emp(), emp({ userId: "u2" })] }).s, await sign({}), "PASSPORT_NOT_LINKED");
    await rej(svc({ employees: [emp({ phone: "+201999999999" })] }).s, await sign({}), "PASSPORT_NOT_LINKED");
    await rej(svc({ employees: [emp()] }).s, await sign({ client_id: "kiorex-web" }));
    await rej(svc({ employees: [emp()] }).s, await sign({}, "other-api"));
    await rej(svc({ employees: [emp()] }).s, await sign({}, "kiorex-api", { iss: "http://evil" }));
  });
  it("a user with an enrolled second factor needs an MFA assurance in the Passport token (SC-04)", async () => {
    on();
    const mfaUser = { id: "u1", tenantId: "t1", email: "a@b.c", role: "GROUP_ADMIN", additionalRoles: [], isTenantOwner: true, mfaEnabled: true };
    const mk = () => svc({ links: [{ subject: "SUB-1", userId: "u1" }], user: mfaUser }).s;
    await assert.rejects(mk().authenticate(await sign({})), (e: { getResponse?: () => { errorCode?: string } }) => e.getResponse?.().errorCode === "MFA_REQUIRED");
    assert.equal((await mk().authenticate(await sign({ acr: "urn:kiorex:acr:mfa" }))).userId, "u1");
  });
  it("a deactivated or deleted user is refused", async () => {
    on();
    await assert.rejects(svc({ links: [{ subject: "SUB-1", userId: "u1" }], user: null }).s.authenticate(await sign({})));
  });
});

describe("Passport bearer session revocation (S22)", () => {
  const T1 = 1_760_000_000; // Passport auth_time (seconds) of the first staff-app login
  const is401 = (e: { getStatus?: () => number }) => e.getStatus?.() === 401;
  const revokeAll = (sessions: Row[], userId = "u1") => {
    for (const r of sessions) if (r.userId === userId && !r.revokedAt) r.revokedAt = new Date();
  };

  it("binds a staff-app Passport login to a local session: revoke-all refuses its bearer token, a fresh login works again", async () => {
    on();
    const { s, sessions } = svc({ links: [{ subject: "SUB-1", userId: "u1" }] });
    const first = await sign({ auth_time: T1 });
    const u = await s.authenticate(first);
    assert.equal(sessions.length, 1);
    assert.equal(u.sessionId, sessions[0]!.id);
    assert.equal(sessions[0]!.revokedAt, null);
    // the staff-app client has no back-channel logout URI, so its access tokens carry no sid: the binding is auth_time-based
    assert.equal(sessions[0]!.kiorexSid, null);
    // a refreshed access token of the same Passport login (same auth_time, new jti) reuses the binding
    const refreshed = await sign({ auth_time: T1, jti: "at-2" });
    assert.equal((await s.authenticate(refreshed)).sessionId, u.sessionId);
    assert.equal(sessions.length, 1);
    // POST /auth/sessions/revoke-all → AuthSessionService.revokeAllSessions(userId)
    revokeAll(sessions);
    await assert.rejects(s.authenticate(first), is401);
    await assert.rejects(s.authenticate(refreshed), is401);
    // a new Passport login (new auth_time) signs the user back in without resurrecting the revoked binding
    const relogin = await sign({ auth_time: T1 + 60 });
    assert.equal((await s.authenticate(relogin)).userId, "u1");
    assert.equal(sessions.length, 2);
    await assert.rejects(s.authenticate(first), is401);
  });

  it("refuses only the revoked Passport login; another device's login keeps working", async () => {
    on();
    const { s, sessions } = svc({ links: [{ subject: "SUB-1", userId: "u1" }] });
    const a = await sign({ auth_time: T1, jti: "a" });
    const b = await sign({ auth_time: T1 + 120, jti: "b" });
    await s.authenticate(a);
    await s.authenticate(b);
    assert.equal(sessions.length, 2);
    const aSessionId = (await s.authenticate(a)).sessionId;
    const rowA = sessions.find((r) => r.id === aSessionId)!;
    rowA.revokedAt = new Date();
    await assert.rejects(s.authenticate(a), is401);
    assert.equal((await s.authenticate(b)).userId, "u1");
  });

  it("honours sid revocation (back-channel logout): a token bound to a revoked Passport sid is refused", async () => {
    on();
    const { s, sessions } = svc({ links: [{ subject: "SUB-1", userId: "u1" }] });
    const t = await sign({ sid: "sid-A", auth_time: T1 });
    await s.authenticate(t);
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0]!.kiorexSid, "sid-A");
    // MarketplaceOidcService.backchannelLogout: userSession.updateMany({ where: { kiorexSid: sid, revokedAt: null }, data: { revokedAt } })
    for (const r of sessions) if (r.kiorexSid === "sid-A") r.revokedAt = new Date();
    await assert.rejects(s.authenticate(t), is401);
    // an existing revoked row with that sid is honoured even before any local bearer binding exists
    const { s: s2, sessions: sessions2 } = svc({
      links: [{ subject: "SUB-1", userId: "u1" }],
      sessions: [{ id: "some-other-session", userId: "u1", kiorexSid: "sid-A", revokedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }],
    });
    await assert.rejects(s2.authenticate(await sign({ sid: "sid-A", auth_time: T1 })), is401);
    assert.equal(sessions2.length, 1);
  });

  it("keeps tokens without auth_time/sid working but still binds them to the user so revoke-all applies", async () => {
    on();
    const { s, sessions } = svc({ links: [{ subject: "SUB-1", userId: "u1" }] });
    const t = await sign({});
    assert.equal((await s.authenticate(t)).userId, "u1");
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0]!.kiorexSid, null);
    revokeAll(sessions);
    await assert.rejects(s.authenticate(await sign({})), is401);
  });
});
