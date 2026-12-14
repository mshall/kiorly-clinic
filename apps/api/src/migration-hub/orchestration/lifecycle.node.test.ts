import assert from "node:assert/strict";
import { test } from "node:test";
import { canAdvance, isTerminalStage, validateTransition, allowedTransitions } from "./lifecycle.core";

test("happy path REQUESTED → AUTHORIZATION_PENDING", () => {
  assert.equal(canAdvance("REQUESTED", "AUTHORIZATION_PENDING"), true);
  const r = validateTransition("REQUESTED", "AUTHORIZATION_PENDING");
  assert.equal(r.ok, true);
});

test("rejects skip from REQUESTED to GO_LIVE", () => {
  assert.equal(canAdvance("REQUESTED", "GO_LIVE"), false);
  const r = validateTransition("REQUESTED", "GO_LIVE");
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, "INVALID_TRANSITION");
});

test("terminal stages include COMPLETED and FAILED", () => {
  assert.equal(isTerminalStage("COMPLETED"), true);
  assert.equal(isTerminalStage("FAILED"), true);
  assert.equal(isTerminalStage("DRY_RUN"), false);
});

test("ARCHIVED has no outbound transitions", () => {
  assert.deepEqual(allowedTransitions("ARCHIVED"), []);
  const r = validateTransition("ARCHIVED", "REQUESTED");
  assert.equal(r.ok, false);
});

test("unknown stage rejected", () => {
  const r = validateTransition("REQUESTED", "NOT_A_STAGE");
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, "UNKNOWN_STAGE");
});
