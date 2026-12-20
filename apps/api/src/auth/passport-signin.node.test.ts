import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException, ConflictException, UnauthorizedException } from "@nestjs/common";
import { AuthOtpLoginService } from "./auth-otp-login.service";
import { MarketplaceOidcService } from "./kiorly-oidc.service";
import { PASSPORT_SIGNIN_FLAG, passportProvesMfa } from "./passport-signin";

/**
 * clinic.passport_signin_v1 (launch-locked, OFF): Passport is the only verifier. Fixtures and fakes only: no real number, code, token or message.
 * ON: Clinic's phone-code login refuses before sending or checking; a Passport sign-in reads the second factor from the Passport token (fresh MFA) or is refused, no Clinic code.
 * OFF (or no flag service): both paths behave exactly as before.
 */
const NOW = 1_800_000_000;
const MFA = { acr: "urn:test:acr:mfa", amr: ["otp", "totp", "mfa"], authTime: NOW - 20 };

describe("passportProvesMfa", () => {
  it("accepts the MFA level with mfa among the methods and a recent authentication", () => {
    assert.equal(passportProvesMfa(MFA, NOW), true);
    assert.equal(passportProvesMfa({ ...MFA, authTime: NOW + 30 }, NOW), true); // small clock skew
  });
  it("refuses the basic level, a missing mfa method, a missing or stale or far-future authentication time", () => {
    assert.equal(passportProvesMfa({ ...MFA, acr: "urn:test:acr:basic" }, NOW), false);
    assert.equal(passportProvesMfa({ ...MFA, acr: undefined }, NOW), false);
    assert.equal(passportProvesMfa({ ...MFA, amr: ["otp", "totp"] }, NOW), false); // a method that merely looks like a second factor
    assert.equal(passportProvesMfa({ ...MFA, amr: undefined }, NOW), false);
    assert.equal(passportProvesMfa({ ...MFA, authTime: undefined }, NOW), false);
    assert.equal(passportProvesMfa({ ...MFA, authTime: NOW - 301 }, NOW), false);
    assert.equal(passportProvesMfa({ ...MFA, authTime: NOW + 3600 }, NOW), false);
    assert.equal(passportProvesMfa({ ...MFA, authTime: Number.NaN }, NOW), false);
  });
});

function otpLoginHarness(flagOn: boolean | undefined, physician = true) {
  const calls = { sendOtp: 0, verifyOtp: 0, issue: 0 };
  const prisma = {
    employee: { findMany: async () => (physician ? [{ userId: "u1", phone: "+201000000001" }] : []) },
    user: { findFirst: async () => ({ id: "u1", role: "PHYSICIAN", additionalRoles: [] }), findUnique: async () => ({ tenantId: "t1" }) },
  };
  const otp = {
    normalizePhone: (p: string) => p.replace(/\D/g, ""),
    sendOtp: async () => { calls.sendOtp++; },
    verifyOtp: async () => { calls.verifyOtp++; },
  };
  const auth = { issueLoginSession: async () => { calls.issue++; return { ok: true }; } };
  const asked: Array<[string | null, string]> = [];
  const flags = flagOn === undefined ? undefined : { evaluate: async (t: string | null, k: string) => { asked.push([t, k]); return { effective: flagOn }; } };
  return { svc: new AuthOtpLoginService(prisma as never, otp as never, auth as never, flags as never), calls, asked };
}

describe("Clinic phone-code login (AuthOtpLoginService)", () => {
  it("flag ON: request and verify are refused with a stable code, and nothing is sent, checked or issued", async () => {
    const h = otpLoginHarness(true);
    for (const run of [() => h.svc.request("+201000000001"), () => h.svc.verify("+201000000001", "123456", undefined, {})]) {
      await assert.rejects(run, (e: unknown) => e instanceof ConflictException && JSON.stringify(e.getResponse()).includes("USE_PASSPORT_SIGN_IN"));
    }
    assert.deepEqual(h.calls, { sendOtp: 0, verifyOtp: 0, issue: 0 });
    assert.deepEqual(h.asked[0], ["t1", PASSPORT_SIGNIN_FLAG]); // decided per organisation
  });

  it("flag OFF: exactly the old behaviour (code sent, code checked, session issued)", async () => {
    const h = otpLoginHarness(false);
    assert.deepEqual(await h.svc.request("+201000000001"), { ok: true });
    await h.svc.verify("+201000000001", "123456", undefined, {});
    assert.deepEqual(h.calls, { sendOtp: 1, verifyOtp: 1, issue: 1 });
  });

  it("no flag service wired (old construction): the old behaviour, never ON by accident", async () => {
    const h = otpLoginHarness(undefined);
    await h.svc.request("+201000000001");
    assert.equal(h.calls.sendOtp, 1);
  });

  it("flag ON for a number that is not a physician account: the unchanged answer, no new information", async () => {
    const h = otpLoginHarness(true, false);
    await assert.rejects(() => h.svc.request("+201000000001"), (e: unknown) => e instanceof BadRequestException);
    assert.equal(h.calls.sendOtp, 0);
  });
});

function oidcHarness(o: { flagOn: boolean; mfaEnabled: boolean; claims: { acr?: string; amr?: string[]; auth_time?: number } }) {
  const seen = { issueArgs: [] as unknown[][], tickets: 0, audits: [] as string[] };
  const prisma = {
    kiorlyOidcTransaction: {
      findUnique: async () => ({ state: "s", nonce: "n", codeVerifier: "v", mode: "LOGIN", userId: null, edition: null, expiresAt: new Date(Date.now() + 60_000) }),
      delete: async () => ({}),
      create: async () => { seen.tickets++; return {}; },
    },
    kiorlyIdentityLink: { findUnique: async () => ({ userId: "u1" }) },
    user: { findUnique: async () => ({ tenantId: "t1", mfaEnabled: o.mfaEnabled }) },
    userSession: { update: async () => ({}) },
  };
  const auth = {
    issueSsoSession: async (...a: unknown[]) => {
      seen.issueArgs.push(a);
      if (o.mfaEnabled && !(a[3] as { passportMfaProven?: boolean } | undefined)?.passportMfaProven) {
        throw new UnauthorizedException({ message: "Multi-factor authentication code is required", errorCode: "MFA_REQUIRED", mfaWhatsApp: true });
      }
      return { sessionId: "sess" };
    },
  };
  const audit = { recordEvent: async (e: { action: string }) => { seen.audits.push(e.action); } };
  const flags = { isEnabledForUser: async () => true, evaluate: async () => ({ effective: o.flagOn }) };
  const svc = new MarketplaceOidcService(prisma as never, auth as never, audit as never, flags as never);
  svc.setPortForTests({
    issuer: "https://passport.test", clientId: "c", authorizationUrl: () => "x", logoutKeys: (() => undefined) as never,
    exchange: async () => ({ sub: "p1", sid: "sid1", ...o.claims }),
  } as never);
  return { svc, seen };
}
const callback = (h: ReturnType<typeof oidcHarness>) => h.svc.handleCallback({ code: "c", state: "s" }, {});

describe("Passport sign-in second factor (MarketplaceOidcService)", () => {
  it("flag OFF: unchanged, a user with MFA is held behind the Clinic ticket even when Passport proved MFA", async () => {
    const h = oidcHarness({ flagOn: false, mfaEnabled: true, claims: MFA_NOW() });
    const r = await callback(h);
    assert.equal(r.status, "MFA_REQUIRED");
    assert.equal(h.seen.tickets, 1);
    assert.equal(h.seen.issueArgs[0][3], undefined);
  });

  it("flag ON and Passport proved MFA (fresh): the session is issued with no Clinic code, and the acceptance is audited", async () => {
    const h = oidcHarness({ flagOn: true, mfaEnabled: true, claims: MFA_NOW() });
    const r = await callback(h);
    assert.equal(r.status, "SESSION");
    assert.deepEqual(h.seen.issueArgs[0][3], { passportMfaProven: true });
    assert.equal(h.seen.issueArgs[0][1], undefined); // no code was asked or accepted here
    assert.ok(h.seen.audits.includes("PASSPORT_SIGNIN_MFA_ACCEPTED"));
  });

  it("flag ON and Passport did NOT prove MFA (basic level, no mfa method, stale time): refused, no ticket, no session, no Clinic code path", async () => {
    for (const claims of [
      { acr: "urn:test:acr:basic", amr: ["otp"], auth_time: Math.floor(Date.now() / 1000) },
      { acr: "urn:test:acr:mfa", amr: ["otp"], auth_time: Math.floor(Date.now() / 1000) },
      { acr: "urn:test:acr:mfa", amr: ["otp", "mfa"], auth_time: Math.floor(Date.now() / 1000) - 3600 },
      {},
    ]) {
      const h = oidcHarness({ flagOn: true, mfaEnabled: true, claims });
      await assert.rejects(() => callback(h), (e: unknown) => e instanceof UnauthorizedException && JSON.stringify(e.getResponse()).includes("PASSPORT_MFA_REQUIRED"));
      assert.equal(h.seen.tickets, 0);
      assert.equal(h.seen.issueArgs.length, 0);
      assert.ok(h.seen.audits.includes("PASSPORT_SIGNIN_MFA_REFUSED"));
    }
  });

  it("flag ON for a user with no second factor in Clinic: nothing changes (no new requirement is invented)", async () => {
    const h = oidcHarness({ flagOn: true, mfaEnabled: false, claims: { acr: "urn:test:acr:basic", amr: ["otp"] } });
    assert.equal((await callback(h)).status, "SESSION");
    assert.equal(h.seen.issueArgs[0][3], undefined);
  });
});

function MFA_NOW() { return { acr: "urn:test:acr:mfa", amr: ["otp", "totp", "mfa"], auth_time: Math.floor(Date.now() / 1000) - 10 }; }
