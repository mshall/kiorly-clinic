/** Business-only deploy manifest (W163, V20.2 s09): valid for the existing env-wiring loader, selected by KIORLY_ENV_CONFIG, no Marketplace secret reference. */
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { loadClinicEnvConfig, wiringEnvVars, wiringSecretNames } from "./env-wiring";

const dir = path.resolve(__dirname, "../config");
describe("kx-test.business-only.json", () => {
  const cfg = loadClinicEnvConfig(dir, "kx-test.business-only.json");
  it("loads and validates with the existing wiring (throws on any problem)", () => {
    assert.ok(cfg);
    assert.equal(cfg.env.KIORLY_DEPLOYMENT_PROFILE, "business-only");
  });
  it("carries no Marketplace variable or secret and the default manifest is unchanged", () => {
    const names = [...Object.keys(cfg!.env), ...Object.keys(cfg!.secrets)];
    for (const bad of ["KIORLY_OUTBOX_WEBHOOK_URL", "KIORLY_OUTBOX_WEBHOOK_SECRET", "KIORLY_API_BASE_URL", "KIORLY_MARKETPLACE_CLIENT_KEY", "KIORLY_MARKETPLACE_CLIENT_SECRET", "KIORLY_PATIENT_WEB_URL", "KIORLY_HOME_ORIGINS"]) assert.ok(!names.includes(bad), bad);
    const def = loadClinicEnvConfig(dir, "kx-test.json");
    assert.ok(def && "KIORLY_OUTBOX_WEBHOOK_URL" in def.env, "the default TEST manifest keeps today's wiring");
    assert.equal(wiringEnvVars(cfg).length > 0 && wiringSecretNames(cfg).length > 0, true);
  });
});
