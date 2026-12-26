import { test } from "node:test";
import { strict as assert } from "node:assert";
import { classifyDeployFailure } from "./deploy-failure-class.mjs";

test("classifyDeployFailure - launch-block case", () => {
  const result = classifyDeployFailure("LAUNCH BLOCK: REFUSED");
  assert.strictEqual(result.kind, "launch-block");
  assert.strictEqual(result.skipAutoFix, true);
  assert.ok(result.reason.length > 0);
});

test("classifyDeployFailure - pre-cdk with UPDATE_COMPLETE", () => {
  const result = classifyDeployFailure("(deploy-full.log artifact missing) and UPDATE_COMPLETE");
  assert.strictEqual(result.kind, "pre-cdk");
  assert.strictEqual(result.skipAutoFix, false);
  assert.ok(result.reason.length > 0);
});

test("classifyDeployFailure - pre-cdk with CREATE_COMPLETE", () => {
  const result = classifyDeployFailure("(deploy-full.log artifact missing) and CREATE_COMPLETE");
  assert.strictEqual(result.kind, "pre-cdk");
  assert.strictEqual(result.skipAutoFix, false);
  assert.ok(result.reason.length > 0);
});

test("classifyDeployFailure - artifact-missing without UPDATE_COMPLETE or CREATE_COMPLETE", () => {
  const result = classifyDeployFailure("(deploy-full.log artifact missing)");
  assert.strictEqual(result.kind, "unknown");
  assert.strictEqual(result.skipAutoFix, false);
  assert.strictEqual(result.reason, "");
});

test("classifyDeployFailure - ordinary text", () => {
  const result = classifyDeployFailure("some random text");
  assert.strictEqual(result.kind, "unknown");
  assert.strictEqual(result.skipAutoFix, false);
  assert.strictEqual(result.reason, "");
});

test("classifyDeployFailure - empty string", () => {
  const result = classifyDeployFailure("");
  assert.strictEqual(result.kind, "unknown");
  assert.strictEqual(result.skipAutoFix, false);
  assert.strictEqual(result.reason, "");
});

test("classifyDeployFailure - null input", () => {
  const result = classifyDeployFailure(null);
  assert.strictEqual(result.kind, "unknown");
  assert.strictEqual(result.skipAutoFix, false);
  assert.strictEqual(result.reason, "");
});

test("classifyDeployFailure - undefined input", () => {
  const result = classifyDeployFailure(undefined);
  assert.strictEqual(result.kind, "unknown");
  assert.strictEqual(result.skipAutoFix, false);
  assert.strictEqual(result.reason, "");
});

test("classifyDeployFailure - launch-block wins over pre-cdk", () => {
  const result = classifyDeployFailure("LAUNCH BLOCK: REFUSED (deploy-full.log artifact missing) UPDATE_COMPLETE");
  assert.strictEqual(result.kind, "launch-block");
  assert.strictEqual(result.skipAutoFix, true);
  assert.ok(result.reason.length > 0);
});
