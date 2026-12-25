import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { demoRuntimeSecrets } from "./demo-runtime-secrets";
import { RESERVED_ENV_NAMES } from "./env-wiring";

describe("W535 Demo stack generated runtime secrets", () => {
  const defs = demoRuntimeSecrets("kiorly-clinics-management-demo");
  it("covers the health detail token and both production-required PII keys", () => {
    assert.deepEqual(defs.map((d) => d.envName).sort(), ["CLINICIAN_PII_ENCRYPTION_KEY", "HEALTH_DETAIL_TOKEN", "HOME_VISIT_ADDRESS_ENCRYPTION_KEY"]);
  });
  it("uses a stack-scoped, deterministic name for the token (so a read-only TEST role can be scoped to it) and never a reserved env name", () => {
    const t = defs.find((d) => d.envName === "HEALTH_DETAIL_TOKEN")!;
    assert.equal(t.secretName, "kiorly-clinics-management-demo/health-detail-token");
    for (const d of defs) assert.ok(!RESERVED_ENV_NAMES.includes(d.envName), d.envName);
  });
  it("generates long alphanumeric values (header-safe, base64/hex decodable to at least 32 bytes)", () => {
    for (const d of defs) { assert.ok(d.length >= 64, d.envName); assert.equal(d.excludePunctuation, true); }
  });
});
