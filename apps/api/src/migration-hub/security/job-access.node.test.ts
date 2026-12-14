import assert from "node:assert/strict";
import { test } from "node:test";
import { assertMhJobAccess, resolveMhJobTenantId } from "./job-access.core";

test("platform admin may access any job", () => {
  const r = assertMhJobAccess(
    { userId: "u1", tenantId: null, isPlatformSuperAdmin: true },
    { id: "j1", tenantId: "t-other", createdBy: "someone" },
  );
  assert.equal(r.ok, true);
});

test("tenant operator cannot read cross-tenant job", () => {
  const r = assertMhJobAccess(
    { userId: "u1", tenantId: "t-a", isPlatformSuperAdmin: false },
    { id: "j1", tenantId: "t-b", createdBy: "u1" },
  );
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, "CROSS_TENANT");
});

test("tenant operator may access same-tenant job", () => {
  const r = assertMhJobAccess(
    { userId: "u1", tenantId: "t-a", isPlatformSuperAdmin: false },
    { id: "j1", tenantId: "t-a", createdBy: "other" },
  );
  assert.equal(r.ok, true);
});

test("unscoped non-platform operator cannot touch others' null-tenant jobs", () => {
  const r = assertMhJobAccess(
    { userId: "u1", tenantId: null, isPlatformSuperAdmin: false },
    { id: "j1", tenantId: null, createdBy: "u2" },
  );
  assert.equal(r.ok, false);
});

test("non-platform cannot override tenantId on create", () => {
  const r = resolveMhJobTenantId({
    isPlatformSuperAdmin: false,
    jwtTenantId: "t-a",
    requestedTenantId: "t-b",
  });
  assert.equal(r.tenantId, "t-a");
  assert.equal(r.rejectedOverride, true);
});

test("platform may set requested tenant", () => {
  const r = resolveMhJobTenantId({
    isPlatformSuperAdmin: true,
    jwtTenantId: "t-a",
    requestedTenantId: "t-b",
  });
  assert.equal(r.tenantId, "t-b");
  assert.equal(r.rejectedOverride, false);
});
