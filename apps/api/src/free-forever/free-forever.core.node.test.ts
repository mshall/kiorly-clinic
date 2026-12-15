import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PlanKey } from "@prisma/client";
import { MODULE_ENTITLEMENT_KEYS } from "../entitlements/plans-matrix";
import { buildUpgradeIntent, canCreate, limitState, planDowngrade, recommendUpgrade, usageStatus } from "./free-forever.core";
import { FREE_FOREVER_LIMITS, FREE_FOREVER_PLAN, FREE_FOREVER_RESOURCES, freeForeverEntitlements } from "./free-forever.plan";

describe("Free Forever plan data", () => {
  it("every limit is a positive integer and every resource has one", () => {
    for (const r of FREE_FOREVER_RESOURCES) assert.ok(Number.isInteger(FREE_FOREVER_LIMITS[r]) && FREE_FOREVER_LIMITS[r] > 0, r);
  });
  it("entitlement map covers every canonical key explicitly and carries the numeric limits", () => {
    const e = freeForeverEntitlements();
    for (const k of MODULE_ENTITLEMENT_KEYS) assert.ok(k in e, `missing ${k}`);
    assert.equal(e.max_clinicians, FREE_FOREVER_LIMITS.clinicians);
    assert.equal(e.max_branches, FREE_FOREVER_LIMITS.branches);
    assert.equal(e.mod_clinical, true);
    assert.equal(e.mod_front_desk, true);
  });
  it("no messaging, no payment rails, no AI, no telehealth cost", () => {
    const e = freeForeverEntitlements();
    for (const k of ["mod_messaging", "whatsapp_reminders", "card_payments", "instapay", "fawry", "deposits", "ai_assistant", "ai_scribe", "telehealth_video", "mod_integrations", "mod_payroll", "mod_hr", "mod_expenses"]) {
      assert.equal(e[k], false, k);
    }
    assert.equal(FREE_FOREVER_PLAN.messagingCost, "NONE");
    assert.equal(FREE_FOREVER_PLAN.collectsMoney, false);
    assert.equal(FREE_FOREVER_PLAN.priceMinor, 0);
  });
  it("marketplace commission is untouched: the plan defines no commission key", () => {
    assert.equal(FREE_FOREVER_PLAN.commissionRules, "UNCHANGED");
    assert.ok(!Object.keys(freeForeverEntitlements()).some((k) => /commission/i.test(k)));
  });
});

describe("limits enforced", () => {
  it("limitState boundaries", () => {
    assert.equal(limitState(99, 100), "OK");
    assert.equal(limitState(100, 100), "AT_LIMIT");
    assert.equal(limitState(101, 100), "OVER_LIMIT");
  });
  it("creation is allowed below the limit and refused at it, with the upgrade path in the refusal", () => {
    assert.deepEqual(canCreate("patients", FREE_FOREVER_LIMITS.patients - 1), { allowed: true });
    const d = canCreate("patients", FREE_FOREVER_LIMITS.patients);
    assert.equal(d.allowed, false);
    if (!d.allowed) {
      assert.equal(d.code, "FREE_FOREVER_LIMIT_REACHED");
      assert.equal(d.upgradeIntentPath, "/free-forever/upgrade-intent");
    }
  });
  it("monthly appointments are capped the same way", () => {
    assert.equal(canCreate("monthly_appointments", FREE_FOREVER_LIMITS.monthly_appointments).allowed, false);
    assert.equal(canCreate("monthly_appointments", 0).allowed, true);
  });
  it("usageStatus reports every resource", () => {
    const s = usageStatus({ patients: 150 });
    assert.equal(s.length, FREE_FOREVER_RESOURCES.length);
    assert.equal(s.find((x) => x.resource === "patients")?.state, "OVER_LIMIT");
    assert.equal(s.find((x) => x.resource === "storage_mb")?.state, "OK");
  });
});

describe("downgrade never deletes", () => {
  it("over-limit resources block creation only; deleteCount is always 0", () => {
    const d = planDowngrade({ patients: 500, clinicians: 4, monthly_appointments: 10 }, { mod_clinical: true, mod_hr: true, mod_expenses: true, mod_front_desk: true, max_clinicians: 5 });
    assert.equal(d.deleteCount, 0);
    assert.deepEqual(d.creationBlocked.sort(), ["clinicians", "patients"]);
    assert.deepEqual(d.readOnlyModules, ["mod_expenses", "mod_hr"]);
  });
  it("within limits and same modules: nothing blocked, nothing read-only", () => {
    const d = planDowngrade({ patients: 3 }, { mod_clinical: true });
    assert.deepEqual(d.creationBlocked, []);
    assert.deepEqual(d.readOnlyModules, []);
    assert.equal(d.deleteCount, 0);
  });
});

describe("upgrade path", () => {
  it("recommends the smallest plan that fits", () => {
    assert.equal(recommendUpgrade({ clinicians: 1 }).targetPlan, PlanKey.LITE);
    assert.equal(recommendUpgrade({ clinicians: 3 }).targetPlan, PlanKey.PRO);
    assert.equal(recommendUpgrade({ clinicians: 8, branches: 2 }).targetPlan, PlanKey.CLINIC);
    assert.equal(recommendUpgrade({ clinicians: 50 }).targetPlan, PlanKey.ENTERPRISE);
  });
  it("a wanted module moves the recommendation up", () => {
    assert.equal(recommendUpgrade({ clinicians: 1 }, ["mod_messaging"]).targetPlan, PlanKey.PRO);
  });
  it("the intent never collects money and is blocked behind the payment gate", () => {
    for (const open of [false, true]) {
      const i = buildUpgradeIntent(PlanKey.PRO, open);
      assert.equal(i.collectsMoney, false);
      assert.equal(i.paymentStep, "BLOCKED_BY_PAYMENT_GATE");
      assert.equal(i.status, "OPEN");
      assert.ok(!("amount" in i) && !("card" in i));
    }
  });
});
