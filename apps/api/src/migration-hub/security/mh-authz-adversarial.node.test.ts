/**
 * Adversarial pure-logic regressions for Migration Hub authz (SEC-01/02).
 * Nest HTTP IDOR suites require integration DB; these lock the gate contracts.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { assertMhJobAccess, resolveMhJobTenantId } from "./job-access.core";
import { assertCanMarkCompleted } from "../validation/completeness-gate.core";
import { validateTransition } from "../orchestration/lifecycle.core";

test("IDOR: sales user in tenant A cannot access tenant B job", () => {
  const r = assertMhJobAccess(
    { userId: "sales-a", tenantId: "tenant-a", isPlatformSuperAdmin: false },
    { id: "job-b", tenantId: "tenant-b", createdBy: "sales-a" },
  );
  assert.equal(r.ok, false);
});

test("IDOR: guessing job id without tenant match fails closed", () => {
  const r = assertMhJobAccess(
    { userId: "u1", tenantId: "t1", isPlatformSuperAdmin: false },
    { id: "guessed", tenantId: "t2", createdBy: "attacker" },
  );
  assert.equal(r.ok, false);
});

test("tenant override injection rejected for non-platform", () => {
  const r = resolveMhJobTenantId({
    isPlatformSuperAdmin: false,
    jwtTenantId: "real-tenant",
    requestedTenantId: "victim-tenant",
  });
  assert.equal(r.rejectedOverride, true);
  assert.equal(r.tenantId, "real-tenant");
});

test("completion with empty evidence and zero counters fails closed", () => {
  const r = assertCanMarkCompleted({
    stage: "POST_VERIFICATION",
    criticalClinicalFailures: 0,
    criticalFinancialFailures: 0,
    criticalInventoryFailures: 0,
    providerAccepted: true,
  });
  assert.equal(r.canComplete, false);
  assert.ok(r.blockers.includes("validation_evidence_missing"));
});

test("AUTHORIZATION_PENDING to SOURCE_DISCOVERY is allowed by lifecycle graph but requires auth record at service layer", () => {
  const t = validateTransition("AUTHORIZATION_PENDING", "SOURCE_DISCOVERY");
  assert.equal(t.ok, true);
});

test("PAUSED may resume to SOURCE_DISCOVERY in graph (service must still require MhAuthorization)", () => {
  const t = validateTransition("PAUSED", "SOURCE_DISCOVERY");
  assert.equal(t.ok, true);
});
