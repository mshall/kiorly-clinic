import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canViewDashboardFinancialKpis, canViewDashboardHrKpis } from "./dashboard-kpi-policy";
import type { DemoRole } from "@/lib/roles";

const ALL_ROLES: DemoRole[] = [
  "platform_super_admin",
  "group_admin",
  "group_supervisor",
  "branch_manager",
  "physician",
  "nurse",
  "receptionist",
  "call_center",
  "hr_officer",
  "finance_officer",
  "clinic_admin",
  "clinic_assistant",
  "sales_rep"
];

describe("canViewDashboardFinancialKpis", () => {
  it("should return false for undefined", () => {
    assert.strictEqual(canViewDashboardFinancialKpis(undefined), false);
  });

  it("should return true only for group_admin and clinic_assistant", () => {
    const expected = ["group_admin", "clinic_assistant"];
    for (const role of ALL_ROLES) {
      const result = canViewDashboardFinancialKpis(role);
      const shouldAllow = expected.includes(role);
      assert.strictEqual(result, shouldAllow, `Expected ${role} to return ${shouldAllow}`);
    }
  });
});

describe("canViewDashboardHrKpis", () => {
  it("should return false for undefined", () => {
    assert.strictEqual(canViewDashboardHrKpis(undefined), false);
  });

  it("should return true only for group_admin and hr_officer", () => {
    const expected = ["group_admin", "hr_officer"];
    for (const role of ALL_ROLES) {
      const result = canViewDashboardHrKpis(role);
      const shouldAllow = expected.includes(role);
      assert.strictEqual(result, shouldAllow, `Expected ${role} to return ${shouldAllow}`);
    }
  });
});
