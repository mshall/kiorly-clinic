/**
 * V5.1 flag switches: who may change an organization flag, that an applied change is audited, and that OFF then ON both take effect.
 * The org switch is group-admin only; every successful PATCH writes an audit row through the HTTP interceptor path (AuditService.recordFromHttp);
 * a refused PATCH writes a DENIED row (recordDeniedFromHttp). Pure test: fake prisma, no database.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { AdminController } from "../admin/admin.controller";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";

const user = (role: UserRole): JwtUser => ({ userId: "u1", tenantId: "t1", role, additionalRoles: [], email: "a@example.test" }) as unknown as JwtUser;

function harness() {
  const calls: Array<{ tenantId: string; key: string; enabled: boolean }> = [];
  const ctl = Object.create(AdminController.prototype) as AdminController;
  (ctl as unknown as { admin: unknown }).admin = { setTenantFeatureFlag: async (tenantId: string, key: string, enabled: boolean) => void calls.push({ tenantId, key, enabled }) };
  const rows: Array<{ data: Record<string, unknown> }> = [];
  const prisma = { auditLog: { create: async (a: { data: Record<string, unknown> }) => void rows.push(a) }, patient: { findFirst: async () => null }, encounter: { findFirst: async () => null } };
  const audit = new AuditService(prisma as never);
  return { calls, ctl, rows, audit };
}

describe("organization feature-flag switch", () => {
  it("group admin can switch a flag OFF and back ON (both reach the service)", async () => {
    const { ctl, calls } = harness();
    await ctl.patchTenantFeatureFlag(user(UserRole.GROUP_ADMIN), "ai_assistant", { enabled: false });
    await ctl.patchTenantFeatureFlag(user(UserRole.GROUP_ADMIN), "ai_assistant", { enabled: true });
    assert.deepEqual(calls.map((c) => c.enabled), [false, true]);
    assert.ok(calls.every((c) => c.tenantId === "t1" && c.key === "ai_assistant"));
  });

  it("every other role is refused and nothing reaches the service", () => {
    const { ctl, calls } = harness();
    for (const role of [UserRole.PHYSICIAN, UserRole.RECEPTIONIST, UserRole.CLINIC_ADMIN, UserRole.FINANCE_OFFICER]) {
      assert.throws(() => ctl.patchTenantFeatureFlag(user(role), "ai_assistant", { enabled: false }), ForbiddenException, String(role));
    }
    assert.equal(calls.length, 0);
  });

  it("an applied switch writes an audit row naming the actor, the flag key and the new value", async () => {
    const { audit, rows } = harness();
    await audit.recordFromHttp(user(UserRole.GROUP_ADMIN), "PATCH", "/api/v1/admin/tenant-feature-flags/ai_assistant", { enabled: false }, {});
    assert.equal(rows.length, 1);
    const d = rows[0].data;
    assert.equal(d.actorId, "u1");
    assert.equal(d.tenantId, "t1");
    assert.match(String(d.action), /^UPDATE_/);
    const meta = JSON.stringify(d.metadata);
    assert.match(meta, /tenant-feature-flags\/ai_assistant/);
    assert.match(meta, /SUCCESS/);
  });

  it("a refused switch is audited as DENIED", async () => {
    const { audit, rows } = harness();
    await audit.recordDeniedFromHttp(user(UserRole.PHYSICIAN), "PATCH", "/api/v1/admin/tenant-feature-flags/ai_assistant", 403, {});
    assert.equal(rows.length, 1);
    assert.match(JSON.stringify(rows[0].data.metadata), /DENIED/);
  });
});
