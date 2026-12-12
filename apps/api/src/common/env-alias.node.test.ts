import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyKiorlyEnvAliases } from "./env-alias";

describe("KIOREX_ to KIORLY_ environment alias", () => {
  it("mirrors a legacy key that has no Kiorly twin", () => {
    const env: NodeJS.ProcessEnv = { KIOREX_OIDC_ISSUER: "https://passport.example.test" };
    assert.deepEqual(applyKiorlyEnvAliases(env), ["KIORLY_OIDC_ISSUER"]);
    assert.equal(env.KIORLY_OIDC_ISSUER, "https://passport.example.test");
  });
  it("never overrides a Kiorly value, even an empty one", () => {
    const env: NodeJS.ProcessEnv = { KIOREX_FLAGS_URL: "old", KIORLY_FLAGS_URL: "new", KIOREX_COMMS_URL: "old", KIORLY_COMMS_URL: "" };
    assert.deepEqual(applyKiorlyEnvAliases(env), []);
    assert.equal(env.KIORLY_FLAGS_URL, "new");
    assert.equal(env.KIORLY_COMMS_URL, "");
  });
  it("ignores unrelated keys", () => {
    const env: NodeJS.ProcessEnv = { PORT: "3000" };
    assert.deepEqual(applyKiorlyEnvAliases(env), []);
  });
});
