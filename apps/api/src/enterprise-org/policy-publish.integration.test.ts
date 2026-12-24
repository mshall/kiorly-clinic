import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { EnterprisePolicyKind, EnterprisePolicyVersionStatus, UserRole } from "@prisma/client";
import type { AuditService } from "../audit/audit.service";
import type { EntitlementsService } from "../entitlements/entitlements.service";
import type { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { holdLock } from "../../test/helpers/held-lock";
import { EnterpriseOrgService } from "./enterprise-org.service";

const prisma = createPrismaClient();

/** ADR-212 (D-G rule 4): publishPolicy is serialised, idempotent and unique at the database level. Real DB, stubbed flag/entitlement/audit. */
describe("Enterprise policy publish uniqueness and idempotency", () => {
  const stamp = Date.now();
  let tenantId = "";
  let admin: JwtUser;
  let svc: EnterpriseOrgService;
  const audits: string[] = [];
  const stubs = {
    flags: { isEnabled: async () => true } as unknown as FeatureFlagsService,
    ent: { resolve: async () => ({ entitlements: { enterprise_org: true } }) } as unknown as EntitlementsService,
    audit: { recordEvent: async (e: { action: string }) => { audits.push(e.action); } } as unknown as AuditService,
  };
  let seq = 0;
  const day = (n: number) => new Date(Date.UTC(2031, 0, n)).toISOString();
  const body = (n: number, refund = 1000) => ({ kind: EnterprisePolicyKind.APPROVAL_THRESHOLDS, rules: { refundAmountMinor: refund }, effectiveFrom: day(n) });
  const fresh = () => `idem-${stamp}-${++seq}-key`;

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const tenant = await prisma.tenant.create({ data: { name: `PP ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } });
    tenantId = tenant.id;
    const u = await prisma.user.create({ data: { tenantId, email: `pp.${stamp}@example.com`, passwordHash: "x", displayName: "pp", role: UserRole.GROUP_ADMIN } });
    admin = { userId: u.id, tenantId, email: u.email, role: UserRole.GROUP_ADMIN, additionalRoles: [], isTenantOwner: false } as unknown as JwtUser;
    svc = new EnterpriseOrgService(prisma as unknown as PrismaService, stubs.flags, stubs.ent, stubs.audit);
  });

  after(async () => {
    await prisma.enterprisePolicy.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("first publish on the tenant-wide scope in parallel creates ONE policy row and distinct versions", async () => {
    const results = await Promise.allSettled([1, 2, 3, 4, 5].map((n) => svc.publishPolicyIdempotent(admin, body(n), undefined)));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 5, JSON.stringify(results.filter((r) => r.status === "rejected")));
    const policies = await prisma.enterprisePolicy.findMany({ where: { tenantId, scopeNodeId: null } });
    assert.equal(policies.length, 1);
    const versions = await prisma.enterprisePolicyVersion.findMany({ where: { policyId: policies[0].id } });
    assert.equal(new Set(versions.map((v) => v.version)).size, 5);
    const published = versions.filter((v) => v.status === EnterprisePolicyVersionStatus.PUBLISHED && v.effectiveTo === null);
    assert.equal(published.length, 1, "exactly one open-ended published version (the latest start)");
  });

  it("same Idempotency-Key + same payload in parallel: one row, the rest replay the same version", async () => {
    const key = fresh();
    const rs = await Promise.all([0, 1, 2, 3].map(() => svc.publishPolicyIdempotent(admin, body(20, 7000), key)));
    assert.equal(new Set(rs.map((r) => r.version.id)).size, 1);
    assert.equal(rs.filter((r) => !r.replayed).length, 1);
    assert.equal(rs.filter((r) => r.replayed).length, 3);
  });

  it("a replay later returns the original and writes no audit event", async () => {
    const key = fresh();
    const first = await svc.publishPolicyIdempotent(admin, body(21), key);
    const before = audits.length;
    const again = await svc.publishPolicyIdempotent(admin, body(21), key);
    assert.equal(again.replayed, true);
    assert.equal(again.version.id, first.version.id);
    assert.equal(audits.length, before);
  });

  it("same key with a different payload is 409 IDEMPOTENCY_KEY_REUSED", async () => {
    const key = fresh();
    await svc.publishPolicyIdempotent(admin, body(22), key);
    await assert.rejects(() => svc.publishPolicyIdempotent(admin, body(22, 9999), key), (e: { response?: { code?: string } }) => e.response?.code === "IDEMPOTENCY_KEY_REUSED");
  });

  it("no key: a second publish at an already-published effectiveFrom is 409 POLICY_VERSION_EXISTS, never a duplicate", async () => {
    await svc.publishPolicyIdempotent(admin, body(23), undefined);
    await assert.rejects(() => svc.publishPolicyIdempotent(admin, body(23, 5), undefined), (e: { response?: { code?: string } }) => e.response?.code === "POLICY_VERSION_EXISTS");
    const policy = await prisma.enterprisePolicy.findFirstOrThrow({ where: { tenantId, scopeNodeId: null } });
    const n = await prisma.enterprisePolicyVersion.count({ where: { policyId: policy.id, status: EnterprisePolicyVersionStatus.PUBLISHED, effectiveFrom: new Date(day(23)) } });
    assert.equal(n, 1);
  });

  it("database rejects a duplicate published effectiveFrom and a second tenant-wide policy row even if the service is bypassed", async () => {
    const policy = await prisma.enterprisePolicy.findFirstOrThrow({ where: { tenantId, scopeNodeId: null } });
    await assert.rejects(() => prisma.enterprisePolicyVersion.create({
      data: { policyId: policy.id, version: 9999, status: EnterprisePolicyVersionStatus.PUBLISHED, effectiveFrom: new Date(day(23)), rules: {}, createdByUserId: admin.userId },
    }), /Unique constraint|unique/i);
    await assert.rejects(() => prisma.enterprisePolicy.create({ data: { tenantId, kind: EnterprisePolicyKind.APPROVAL_THRESHOLDS, scopeNodeId: null } }), /Unique constraint|unique/i);
  });

  it("a concurrent publish blocks on the policy lock (held-lock proof), then completes with the next version", async () => {
    const lockKey = `enterprise-policy:${tenantId}:${EnterprisePolicyKind.APPROVAL_THRESHOLDS}:`;
    const held = await holdLock({ advisory: lockKey });
    try {
      const call = await held.startBlocked("publisher", () => svc.publishPolicyIdempotent(admin, body(30), fresh()));
      const { value, order } = await held.release(call);
      assert.equal(value.replayed, false);
      assert.ok(order.indexOf("publisher blocked") !== -1 && order.indexOf("publisher blocked") < order.indexOf("released"), order.join(" > "));
    } finally {
      await held.abort().catch(() => undefined);
    }
  });
});
