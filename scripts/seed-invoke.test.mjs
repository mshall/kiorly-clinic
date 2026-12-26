// node --test scripts/seed-invoke.test.mjs   (offline; the AWS CLI is never called)
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildPayload, imageCommand, preflight } from "./seed-invoke.mjs";
const CMD = ["seed-v2.handler"];

const NEW_FN = { SEED_HANDLER_PROTOCOL: "2", SEED_TARGET_ENV: "test", SEED_EXPECTED_DB_NAME: "clinic", SEED_ARTIFACT_VERSION: "v1", SEED_ALLOWED_OPERATIONS: "migrate,seed" };

describe("seed-invoke preflight (W597)", () => {
  it("refuses a function that does not declare the strict protocol (an older image would fall back to migrate + full seed)", () => {
    assert.throws(() => preflight({}, "seed", CMD), /SEED_HANDLER_PROTOCOL=2/);
    assert.throws(() => preflight({ SEED_HANDLER_PROTOCOL: "1" }, "describe", CMD), /Nothing was sent/);
    assert.throws(() => preflight(undefined, "seed", CMD), /Nothing was sent/);
  });
  it("refuses an operation the function does not allow", () => {
    assert.throws(() => preflight(NEW_FN, "fixture.kx-test-only-plan", CMD), /not enabled/);
    assert.throws(() => preflight({ ...NEW_FN, SEED_ALLOWED_OPERATIONS: "" }, "seed", CMD), /not enabled/);
  });
  it("refuses a function with no declared environment", () => {
    assert.throws(() => preflight({ ...NEW_FN, SEED_TARGET_ENV: undefined }, "seed", CMD), /no environment/);
  });
  it("accepts a strict function for an allowed operation, and describe on any strict function", () => {
    assert.doesNotThrow(() => preflight(NEW_FN, "seed", CMD));
    assert.doesNotThrow(() => preflight({ SEED_HANDLER_PROTOCOL: "2" }, "describe", CMD));
  });
});

describe("seed-invoke preflight: image identity and production class (W613 F1, F2, F3)", () => {
  it("F1: the env label alone is not enough: an old image under a function that already carries the new env is refused", () => {
    for (const cmd of [undefined, [], ["index.handler"], ["demo-seed.handler"], ["seed.handler"], [""]]) {
      assert.throws(() => preflight(NEW_FN, "seed", cmd), /strict handler name/, JSON.stringify(cmd));
      assert.throws(() => preflight(NEW_FN, "describe", cmd), /Nothing was sent/);
    }
    assert.throws(() => preflight(NEW_FN, "migrate"), /strict handler name/);
  });
  it("F1: the strict handler names are accepted and read from the function configuration", () => {
    assert.doesNotThrow(() => preflight(NEW_FN, "seed", ["demo-seed-v2.handler"]));
    assert.deepEqual(imageCommand({ ImageConfigResponse: { ImageConfig: { Command: ["seed-v2.handler"] } } }), ["seed-v2.handler"]);
    assert.deepEqual(imageCommand({}), []);
  });
  it("F2: fixtures are refused for every production-class spelling (trim, case, family)", () => {
    const FX = { ...NEW_FN, SEED_ALLOWED_OPERATIONS: "fixture.kx-e2e-org" };
    for (const e of ["prod", " PROD ", "Production", "prd", "LIVE", "pilot", "prod-eu", "production-eu", "Pilot_2"]) {
      assert.throws(() => preflight({ ...FX, SEED_TARGET_ENV: e }, "fixture.kx-e2e-org", CMD), /production-class/, e);
      assert.throws(() => preflight({ ...FX, SEED_TARGET_ENV: "staging", ENV_TAG: e }, "fixture.kx-e2e-org", CMD), /production-class/, e);
    }
    for (const e of ["prod1", "prodeu", "production2", "live2", "pilot1"]) {
      assert.throws(() => preflight({ ...FX, SEED_TARGET_ENV: e }, "fixture.kx-e2e-org", CMD), /production-class/, e);
      assert.throws(() => preflight({ ...FX, SEED_TARGET_ENV: "staging", ENV_TAG: e }, "fixture.kx-e2e-org", CMD), /production-class/, e);
    }
    for (const e of ["staging", "test", "demo", "product-lab", "preprod"]) assert.doesNotThrow(() => preflight({ ...FX, SEED_TARGET_ENV: e }, "fixture.kx-e2e-org", CMD), e);
  });
  it("F3: the local placeholder or a missing artifact version is refused", () => {
    for (const ver of ["local", " LOCAL ", "", undefined]) assert.throws(() => preflight({ ...NEW_FN, SEED_ARTIFACT_VERSION: ver }, "seed", CMD), /artifact version/);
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
