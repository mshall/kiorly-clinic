// node --test scripts/seed-invoke.test.mjs   (offline; the AWS CLI is never called)
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildPayload, preflight } from "./seed-invoke.mjs";

const NEW_FN = { SEED_HANDLER_PROTOCOL: "2", SEED_TARGET_ENV: "test", SEED_EXPECTED_DB_NAME: "clinic", SEED_ARTIFACT_VERSION: "v1", SEED_ALLOWED_OPERATIONS: "migrate,seed" };

describe("seed-invoke preflight (W597)", () => {
  it("refuses a function that does not declare the strict protocol (an older image would fall back to migrate + full seed)", () => {
    assert.throws(() => preflight({}, "seed"), /SEED_HANDLER_PROTOCOL=2/);
    assert.throws(() => preflight({ SEED_HANDLER_PROTOCOL: "1" }, "describe"), /Nothing was sent/);
    assert.throws(() => preflight(undefined, "seed"), /Nothing was sent/);
  });
  it("refuses an operation the function does not allow", () => {
    assert.throws(() => preflight(NEW_FN, "fixture.kx-test-only-plan"), /not enabled/);
    assert.throws(() => preflight({ ...NEW_FN, SEED_ALLOWED_OPERATIONS: "" }, "seed"), /not enabled/);
  });
  it("refuses a function with no declared environment", () => {
    assert.throws(() => preflight({ ...NEW_FN, SEED_TARGET_ENV: undefined }, "seed"), /no environment/);
  });
  it("accepts a strict function for an allowed operation, and describe on any strict function", () => {
    assert.doesNotThrow(() => preflight(NEW_FN, "seed"));
    assert.doesNotThrow(() => preflight({ SEED_HANDLER_PROTOCOL: "2" }, "describe"));
  });
});

describe("seed-invoke payload", () => {
  it("is always protocol 2 with an explicit operation, target and artifact version taken from the function's own configuration", () => {
    assert.deepEqual(buildPayload(NEW_FN, "seed"), { protocol: 2, operation: "seed", target: { environment: "test", database: "clinic" }, artifactVersion: "v1" });
    assert.deepEqual(buildPayload(NEW_FN, "migrate", { dryRun: true }).dryRun, true);
    assert.deepEqual(buildPayload(NEW_FN, "describe"), { protocol: 2, operation: "describe" });
    assert.deepEqual(buildPayload(NEW_FN, "fixture.kx-e2e-org", { args: { action: "retire" } }).args, { action: "retire" });
  });
});
