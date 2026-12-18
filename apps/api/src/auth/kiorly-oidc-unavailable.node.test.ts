import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { ServiceUnavailableException } from "@nestjs/common";
import { MarketplaceOidcService } from "./kiorly-oidc.service";

// Root cause of the kx-test 500: the issuer host did not resolve, OIDC discovery rejected and the raw error escaped as HTTP 500.
describe("startLogin fails closed when Passport discovery fails", () => {
  const saved = { ...process.env };
  afterEach(() => {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  });

  it("answers 503 PASSPORT_SIGN_IN_UNAVAILABLE with no host or stack detail", async () => {
    Object.assign(process.env, {
      NODE_ENV: "production",
      KIORLY_OIDC_ISSUER: "https://passport.invalid",
      KIORLY_OIDC_CLIENT_SECRET: "x".repeat(32),
      APP_WEB_URL: "https://clinic.example.test",
    });
    const svc = new MarketplaceOidcService({} as never, {} as never, {} as never, { isEnabledForUser: async () => true } as never);
    await assert.rejects(
      () => svc.startLogin(),
      (e: unknown) => {
        assert.ok(e instanceof ServiceUnavailableException);
        const body = JSON.stringify(e.getResponse());
        assert.match(body, /PASSPORT_SIGN_IN_UNAVAILABLE/);
        assert.doesNotMatch(body, /passport\.invalid|ENOTFOUND|at \w+/);
        assert.equal(e.getStatus(), 503);
        return true;
      },
    );
  });
});
