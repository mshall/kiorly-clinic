/**
 * Q-205 (G14 slice): admin-disable PERSISTENCE and effective-state PARITY, Clinic side. Pure, offline, no database, synthetic ids only.
 *
 * 1. Persistence: an organisation admin switches a flag OFF through AdminService.setTenantFeatureFlag; the OFF lives in the store, so a brand-new
 *    FeatureFlagsService (a "restart", no in-memory state carried over) still evaluates it OFF for that organisation, ON for every other
 *    organisation, and ON again after the admin switches it back.
 * 2. Parity: the layer list the admin screen reads (listForTenant) and the guard decision (evaluate / isEnabled) never disagree on `effective`,
 *    including dependents of a disabled parent.
 * 3. Refusals persist nothing (unknown key, flag without org scope).
 * Evidence label: FIXTURE_TESTED (fake store, no real data).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { AdminService } from "../admin/admin.service";
import { CLINIC_FLAG_DEFINITIONS, CLINIC_FLAG_KEYS } from "./feature-flag-keys";
import { FeatureFlagsService } from "./feature-flags.service";

delete process.env.KIORLY_CONTROL_PLANE_URL;
delete process.env.KIORLY_FLAGS_URL;

type Row = { tenantId: string; key: string; enabled: boolean };

/** The durable state: survives every service instance built over it (the database stand-in). */
function store() {
  const tenantFlags: Row[] = [];
  const tenants = new Map<string, { whatsAppRemindersEnabled: boolean }>([
    ["t1", { whatsAppRemindersEnabled: true }],
    ["t2", { whatsAppRemindersEnabled: true }],
  ]);
  const prisma = {
    tenant: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const t = tenants.get(where.id);
        if (!t) return null;
        return { id: where.id, ...t, market: { code: "EG", featureFlags: [], featureDefaults: {} }, tenantFeatureFlags: tenantFlags.filter((r) => r.tenantId === where.id).map((r) => ({ ...r })) };
      },
      update: async ({ where, data }: { where: { id: string }; data: { whatsAppRemindersEnabled: boolean } }) => void Object.assign(tenants.get(where.id)!, data),
    },
    featureFlag: { findMany: async () => [] },
    tenantEntitlementOverride: { findMany: async () => [] },
    tenantFeatureFlag: {
      upsert: async ({ where, create, update }: { where: { tenantId_key: { tenantId: string; key: string } }; create: Row; update: { enabled: boolean } }) => {
        const hit = tenantFlags.find((r) => r.tenantId === where.tenantId_key.tenantId && r.key === where.tenantId_key.key);
        if (hit) { hit.enabled = update.enabled; return hit; }
        const row = { tenantId: create.tenantId, key: create.key, enabled: create.enabled };
        tenantFlags.push(row);
        return row;
      },
    },
  };
  return { prisma, tenantFlags, tenants };
}

/** A fresh service over the same store = a process restart. */
const boot = (s: ReturnType<typeof store>) => new FeatureFlagsService(s.prisma as never, { resolve: async () => ({ entitlements: {} }) } as never);
const adminOver = (flags: FeatureFlagsService) => {
  const a = Object.create(AdminService.prototype) as AdminService;
  (a as unknown as { featureFlags: unknown }).featureFlags = flags;
  return a;
};

/** Plain togglable keys: org scope, not launch-locked, no parent, no org scope restriction, no key pattern. Baseline must be ON. */
const TOGGLABLE = CLINIC_FLAG_DEFINITIONS.filter((d) => !d.keyPattern && d.scopes.includes("org") && !d.launchLocked && d.dependsOn.length === 0 && !d.orgScope && d.key !== "whatsapp_reminders").map((d) => d.key);

describe("Q-205 admin disable persists across a restart", () => {
  it("fixture has togglable keys that start enabled (otherwise the tests below prove nothing)", async () => {
    const s = store();
    const svc = boot(s);
    const on = [];
    for (const k of TOGGLABLE) if (await svc.isEnabled("t1", k)) on.push(k);
    assert.ok(on.length >= 3, `need at least 3 default-ON togglable keys, got ${on.length}`);
  });

  it("OFF written by the admin survives a new service instance, stays scoped to its organisation, and ON restores it", async () => {
    const s = store();
    const first = boot(s);
    const admin = adminOver(first);
    const keys = [];
    for (const k of TOGGLABLE) if (await first.isEnabled("t1", k)) keys.push(k);
    const key = keys[0]!;

    await admin.setTenantFeatureFlag("t1", key, false);
    assert.equal(s.tenantFlags.filter((r) => r.tenantId === "t1" && r.key === key && r.enabled === false).length, 1, "OFF is stored");

    const restarted = boot(s);
    assert.equal(await restarted.isEnabled("t1", key), false, "still OFF after restart");
    assert.equal((await restarted.evaluate("t1", key)).scope, "org");
    assert.equal(await restarted.isEnabled("t2", key), true, "another organisation is untouched");
    const other = keys[1]!;
    assert.equal(await restarted.isEnabled("t1", other), true, "another flag of the same organisation is untouched");

    await adminOver(restarted).setTenantFeatureFlag("t1", key, true);
    assert.equal(await boot(s).isEnabled("t1", key), true, "ON persists too");
    assert.equal(s.tenantFlags.filter((r) => r.tenantId === "t1" && r.key === key).length, 1, "one row per organisation and key (upsert, no duplicate)");
  });

  it("whatsapp_reminders: OFF reaches both the flag row and the tenant column, both survive a restart, and the other organisation keeps its own value", async () => {
    const s = store();
    const baselineT2 = await boot(s).isEnabled("t2", "whatsapp_reminders");
    await adminOver(boot(s)).setTenantFeatureFlag("t1", "whatsapp_reminders", false);
    assert.equal(s.tenants.get("t1")!.whatsAppRemindersEnabled, false);
    assert.equal(s.tenants.get("t2")!.whatsAppRemindersEnabled, true);
    assert.equal(s.tenantFlags.filter((r) => r.tenantId === "t1" && r.key === "whatsapp_reminders" && r.enabled === false).length, 1);
    const restarted = boot(s);
    assert.equal(await restarted.isEnabled("t1", "whatsapp_reminders"), false);
    assert.equal(await restarted.isEnabled("t2", "whatsapp_reminders"), baselineT2);
    await adminOver(restarted).setTenantFeatureFlag("t1", "whatsapp_reminders", true);
    assert.equal(s.tenants.get("t1")!.whatsAppRemindersEnabled, true, "ON restores the tenant column");
  });

  it("a refused switch persists nothing (unknown key, flag with no org scope)", async () => {
    const s = store();
    const admin = adminOver(boot(s));
    await assert.rejects(() => admin.setTenantFeatureFlag("t1", "no.such.flag", false), BadRequestException);
    const noOrg = CLINIC_FLAG_DEFINITIONS.find((d) => !d.keyPattern && !d.scopes.includes("org"));
    assert.ok(noOrg, "fixture needs a flag without org scope");
    await assert.rejects(() => admin.setTenantFeatureFlag("t1", noOrg.key, false), BadRequestException);
    assert.deepEqual(s.tenantFlags, []);
  });
});

describe("Q-205 effective-state parity: admin list view equals the guard decision", () => {
  it("after several admin disables, every listed key has the same effective value in listForTenant, evaluate and isEnabled (restarted instance)", async () => {
    const s = store();
    const first = boot(s);
    const admin = adminOver(first);
    const keys = [];
    for (const k of TOGGLABLE) if (await first.isEnabled("t1", k)) keys.push(k);
    for (const k of keys.slice(0, 3)) await admin.setTenantFeatureFlag("t1", k, false);

    const svc = boot(s);
    const view = await svc.listForTenant("t1");
    assert.ok(view.length >= CLINIC_FLAG_KEYS.length);
    const off = new Set(keys.slice(0, 3));
    const mismatches: string[] = [];
    for (const row of view) {
      const e = await svc.evaluate("t1", row.key);
      if (row.effective !== e.effective) mismatches.push(`${row.key} list=${row.effective} guard=${e.effective}`);
      if ((await svc.isEnabled("t1", row.key)) !== e.effective) mismatches.push(`${row.key} isEnabled differs`);
      if (row.source !== e.source) mismatches.push(`${row.key} source list=${row.source} guard=${e.source}`);
      if (off.has(row.key)) {
        if (row.effective !== false || row.tenantEnabled !== false) mismatches.push(`${row.key} disabled but list shows effective=${row.effective} tenantEnabled=${row.tenantEnabled}`);
      }
    }
    assert.deepEqual(mismatches, []);
    // organisation t2 sees none of it
    for (const row of await svc.listForTenant("t2")) if (off.has(row.key)) assert.equal(row.tenantEnabled, null, `${row.key} leaked to t2`);
  });

  it("children of a disabled parent are OFF in both the list and the guard (dependency follows)", async () => {
    const s = store();
    const first = boot(s);
    // find a togglable parent that has at least one child currently effective
    let parent: string | undefined;
    let child: string | undefined;
    for (const p of TOGGLABLE) {
      if (!(await first.isEnabled("t1", p))) continue;
      const c = CLINIC_FLAG_DEFINITIONS.find((d) => !d.keyPattern && d.dependsOn.includes(p) && !d.launchLocked && d.scopes.length > 0);
      if (c && (await first.isEnabled("t1", c.key))) { parent = p; child = c.key; break; }
    }
    assert.ok(parent && child, "fixture needs a default-ON parent with a default-ON child");
    await adminOver(first).setTenantFeatureFlag("t1", parent, false);
    const svc = boot(s);
    const e = await svc.evaluate("t1", child);
    assert.equal(e.effective, false);
    assert.equal(e.source, "dependency");
    const row = (await svc.listForTenant("t1")).find((r) => r.key === child)!;
    assert.equal(row.effective, false);
    assert.equal(row.source, "dependency");
    assert.equal(await svc.isEnabled("t2", child), true, "child stays ON for another organisation");
  });
});
