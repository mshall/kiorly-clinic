/**
 * Enable sweep, Control Center round trip (22 Dec 2026): every product flag that resolves ON by default can be closed and
 * reopened from the control plane (global OFF, org OFF, scheduled OFF that expires), and a launch-locked PRODUCT flag stays OFF
 * until gate evidence is recorded and goes OFF again when the evidence is withdrawn. Pure test: fake prisma, signed-snapshot
 * stand-in via `setSnapshotForTests`. The audit row for each applied snapshot change is covered by the FF06 tests; the MFA
 * step-up lives on the platform write path and is not touched here.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CLINIC_FLAG_DEFINITIONS, FEATURE_FLAG_KEYS, getFlagDefinition } from "./feature-flag-keys";
import { categorizeFlag } from "./flag-categories";
import { FeatureFlagsService } from "./feature-flags.service";
import type { FlagSnapshot, SnapshotFlag } from "./kiorly-flag-snapshot";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";

delete process.env.KIORLY_CONTROL_PLANE_URL;
delete process.env.KIORLY_FLAGS_URL;

const flag = (key: string, over: Partial<SnapshotFlag> = {}): SnapshotFlag => {
  const d = getFlagDefinition(key)!;
  return { key, class: d.class, scopes: [...d.scopes], dependsOn: [...d.dependsOn], launchLocked: d.launchLocked, gateSatisfied: false, values: {}, ...over } as SnapshotFlag;
};
const snap = (flags: SnapshotFlag[], version: number): FlagSnapshot => ({ product: "kiorly-clinic", version, generatedAt: new Date().toISOString(), flags, signature: "x" });

function service() {
  const prisma = {
    tenant: { findUnique: async () => ({ id: "t1", whatsAppRemindersEnabled: true, market: { code: "EG", featureFlags: [], featureDefaults: {} }, tenantFeatureFlags: [] }) },
    featureFlag: { findMany: async () => [] },
  };
  const snaps = new MarketplaceFlagSnapshotService(prisma as never, {} as never);
  const s = new FeatureFlagsService(prisma as never, { resolve: async () => ({ entitlements: {} }) } as never, snaps);
  return { s, apply: (x: FlagSnapshot | null) => snaps.setSnapshotForTests(x) };
}

/**
 * Product flags with no org scope or edition, no locked ancestor and no pre-v2 integration ancestor (WhatsApp, InstaPay, Fawry, card:
 * market credentials and plan entitlements decide those, and they stay out of the sweep), so tenant "t1" evaluates them on their own merit.
 */
function standalone(key: string): boolean {
  const d = getFlagDefinition(key)!;
  return !d.orgScope && !d.edition && !(FEATURE_FLAG_KEYS as readonly string[]).includes(key) && d.dependsOn.every((p) => getFlagDefinition(p) && !getFlagDefinition(p)!.launchLocked && standalone(p));
}
const PRODUCT = CLINIC_FLAG_DEFINITIONS.filter((d) => !d.keyPattern && !d.launchLocked && categorizeFlag(d) === "PRODUCT_FEATURE" && standalone(d.key));

describe("enable sweep: product flags close and reopen from the Control Center", () => {
  it("covers a meaningful denominator of the registry", () => {
    assert.ok(PRODUCT.length >= 40, `only ${PRODUCT.length} standalone product flags`);
  });

  it("each is ON by default, OFF when closed globally, ON again when reopened (rollback), org OFF then back", async () => {
    const { s, apply } = service();
    for (const d of PRODUCT) {
      assert.equal(await s.isEnabled("t1", d.key), true, `${d.key} default`);
      apply(snap([flag(d.key, { values: { global: "OFF" } })], 1));
      assert.equal(await s.isEnabled("t1", d.key), false, `${d.key} closed`);
      apply(snap([flag(d.key)], 2));
      assert.equal(await s.isEnabled("t1", d.key), true, `${d.key} reopened`);
      apply(snap([flag(d.key, { values: { orgs: { t1: "OFF" } } })], 3));
      assert.equal(await s.isEnabled("t1", d.key), false, `${d.key} org closed`);
      apply(snap([flag(d.key)], 4));
      assert.equal(await s.isEnabled("t1", d.key), true, `${d.key} org reopened`);
    }
  });

  it("a scheduled close is honoured until it expires, then the flag is ON again", async () => {
    const { s, apply } = service();
    const key = PRODUCT[0]!.key;
    apply(snap([flag(key, { values: { global: "OFF" }, expiresAt: new Date(Date.now() + 3_600_000).toISOString() })], 1));
    assert.equal(await s.isEnabled("t1", key), false);
    apply(snap([flag(key, { values: { global: "OFF" }, expiresAt: new Date(Date.now() - 1000).toISOString() })], 2));
    assert.equal(await s.isEnabled("t1", key), true);
  });

  it("launch-locked PRODUCT flags (the sweep proposal) stay OFF without evidence, ON with it, OFF when withdrawn; the gate is never skipped", async () => {
    const { s, apply } = service();
    const keys = CLINIC_FLAG_DEFINITIONS.filter((d) => !d.keyPattern && d.launchLocked && categorizeFlag(d) === "LAUNCH_LOCKED_PRODUCT" && standalone(d.key)).map((d) => d.key);
    assert.ok(keys.length >= 5, String(keys.length));
    for (const key of keys) {
      apply(snap([flag(key, { gateSatisfied: false })], 1));
      assert.equal(await s.isEnabled("t1", key), false, `${key} without evidence`);
      apply(snap([flag(key, { gateSatisfied: true })], 2));
      assert.equal(await s.isEnabled("t1", key), true, `${key} with evidence`);
      apply(snap([flag(key, { gateSatisfied: true, values: { global: "OFF" } })], 3));
      assert.equal(await s.isEnabled("t1", key), false, `${key} closed after evidence`);
      apply(snap([flag(key, { gateSatisfied: false })], 4));
      assert.equal(await s.isEnabled("t1", key), false, `${key} evidence withdrawn`);
    }
  });
});
