import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EnterpriseOrgService } from "./enterprise-org.service";
import { effectiveRefundThreshold, minorUnitsPerMajor } from "./refund-policy.core";

test("minorUnitsPerMajor covers 2-, 3- and 0-decimal currencies", () => {
  assert.equal(minorUnitsPerMajor("EGP"), 100);
  assert.equal(minorUnitsPerMajor("kwd"), 1000);
  assert.equal(minorUnitsPerMajor("JPY"), 1);
  assert.equal(minorUnitsPerMajor(null), 100);
});

test("enterprise refund policy only tightens the market threshold, never loosens it", () => {
  // No policy: market wins.
  assert.deepEqual(effectiveRefundThreshold(1000, null, "EGP"), { threshold: 1000, source: "market", policyThreshold: null });
  // Stricter policy (500.00 major): policy wins.
  assert.deepEqual(effectiveRefundThreshold(1000, 50_000, "EGP"), { threshold: 500, source: "enterprise_policy", policyThreshold: 500 });
  // Looser policy (5000.00 major): market still wins.
  assert.deepEqual(effectiveRefundThreshold(1000, 500_000, "EGP"), { threshold: 1000, source: "market", policyThreshold: 5000 });
  // 3-decimal currency conversion.
  assert.equal(effectiveRefundThreshold(1000, 100_000 / 10, "KWD").threshold, 10);
  // Invalid policy values are ignored.
  assert.equal(effectiveRefundThreshold(1000, -5, "EGP").source, "market");
  assert.equal(effectiveRefundThreshold(1000, Number.NaN, "EGP").source, "market");
});

function service(opts: { entitled: boolean; flagOn: boolean }) {
  const calls = { nodes: 0 };
  const prisma = {
    orgStructureNode: {
      findMany: async () => {
        calls.nodes++;
        return [
          { id: "le", parentId: null, clinicId: null },
          { id: "br", parentId: "le", clinicId: "clinic-1" },
        ];
      },
    },
    enterprisePolicy: {
      findMany: async () => [
        { scopeNodeId: null, versions: [{ effectiveFrom: new Date("2026-01-01"), effectiveTo: null, rules: { refundAmountMinor: 200_000 } }] },
        { scopeNodeId: "br", versions: [{ effectiveFrom: new Date("2026-01-01"), effectiveTo: null, rules: { refundAmountMinor: 30_000 } }] },
      ],
    },
  };
  const flags = { isEnabled: async () => opts.flagOn };
  const entitlements = { resolve: async () => ({ entitlements: { enterprise_org: opts.entitled } }) };
  const svc = new EnterpriseOrgService(prisma as never, flags as never, entitlements as never, {} as never);
  return { svc, calls };
}

test("enforcedRefundThresholdMinor resolves the clinic's branch policy over the org-wide one", async () => {
  const { svc } = service({ entitled: true, flagOn: true });
  assert.equal(await svc.enforcedRefundThresholdMinor("t1", "clinic-1"), 30_000);
  assert.equal(await svc.enforcedRefundThresholdMinor("t1", "other-clinic"), 200_000, "unlinked clinic falls back to the org-wide scope");
  assert.equal(await svc.enforcedRefundThresholdMinor("t1", null), 200_000);
});

test("enforcedRefundThresholdMinor is a no-op when the flag is OFF or the plan lacks the entitlement", async () => {
  const off = service({ entitled: true, flagOn: false });
  assert.equal(await off.svc.enforcedRefundThresholdMinor("t1", "clinic-1"), null);
  assert.equal(off.calls.nodes, 0, "no policy lookup when disabled");
  const free = service({ entitled: false, flagOn: true });
  assert.equal(await free.svc.enforcedRefundThresholdMinor("t1", "clinic-1"), null);
});

test("patient-money createRefund is wired to the enterprise refund policy hook", () => {
  const src = readFileSync(join(process.cwd(), "src/billing/patient-money.service.ts"), "utf8");
  assert.match(src, /enforcedRefundThresholdMinor\(tenantId, source\.clinicId\)/);
  assert.match(src, /effectiveRefundThreshold\(marketThreshold, policyMinor, source\.currency\)/);
  assert.match(src, /thresholdSource: effective\.source/);
});
