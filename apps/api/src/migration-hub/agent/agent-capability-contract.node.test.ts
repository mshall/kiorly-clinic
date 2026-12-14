import assert from "node:assert/strict";
import { test } from "node:test";
import { isRemoteShellAllowed, validateAgentEnrollment } from "./agent-capability-contract.core";

test("enrolls read-only attended agent", () => {
  const r = validateAgentEnrollment({
    agentId: "a1",
    tenantId: "t1",
    machineFingerprint: "fp",
    requestedCapabilities: ["READ_ONLY_FILE_EXPORT", "HEARTBEAT"],
    attendedByCustomer: true,
    readOnlyConfirmed: true,
  });
  assert.equal(r.ok, true);
  if (r.ok) assert.ok(r.granted.includes("ENROLLMENT"));
});

test("rejects remote shell and unattended install", () => {
  const shell = validateAgentEnrollment({
    agentId: "a1",
    tenantId: "t1",
    machineFingerprint: "fp",
    requestedCapabilities: ["HEARTBEAT"],
    allowRemoteShell: true,
    attendedByCustomer: true,
    readOnlyConfirmed: true,
  });
  assert.equal(shell.ok, false);
  const unattended = validateAgentEnrollment({
    agentId: "a1",
    tenantId: "t1",
    machineFingerprint: "fp",
    requestedCapabilities: ["HEARTBEAT"],
    attendedByCustomer: false,
    readOnlyConfirmed: true,
  });
  assert.equal(unattended.ok, false);
  assert.equal(isRemoteShellAllowed({} as never), false);
});
