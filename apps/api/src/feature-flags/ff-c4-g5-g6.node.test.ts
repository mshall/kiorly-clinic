/**
 * AH-C4 G5 and G6 (control-plane independence): offline kill switch persists past expiresAt; KIORLY_FLAGS_LOCAL_OFF narrows only.
 * Pure, offline, synthetic. AT-5 of AH-C4_CONTROL_PLANE_INDEPENDENCE_2026-12-24.md at unit level.
 */
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { FeatureFlagsService } from "./feature-flags.service";
import { isLocallyOff, parseLocalOffKeys } from "./flag-local-off";
import type { FlagSnapshot, SnapshotFlag } from "./kiorly-flag-snapshot";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";

delete process.env.KIORLY_CONTROL_PLANE_URL;
delete process.env.KIORLY_FLAGS_URL;

const flag = (key: string, extra: Partial<SnapshotFlag> = {}): SnapshotFlag => ({
  key,
  class: "Module",
  scopes: ["global", "market", "org"],
  dependsOn: [],
  launchLocked: false,
  gateSatisfied: true,
  values: {},
  ...extra,
});

function service(flags: SnapshotFlag[] | null) {
  const prisma = {
    tenant: { findUnique: async () => ({ id: "t1", whatsAppRemindersEnabled: true, market: { code: "EG", featureFlags: [], featureDefaults: {} }, tenantFeatureFlags: [] }) },
    featureFlag: { findMany: async () => [] },
  };
  const snaps = new MarketplaceFlagSnapshotService(prisma as never, {} as never);
  if (flags) snaps.setSnapshotForTests({ product: "kiorly-clinic", version: 1, generatedAt: new Date().toISOString(), flags, signature: "x" } as FlagSnapshot);
  return new FeatureFlagsService(prisma as never, { resolve: async () => ({ entitlements: {} }) } as never, snaps);
}

const past = () => new Date(Date.now() - 60_000).toISOString();
const future = () => new Date(Date.now() + 3_600_000).toISOString();

afterEach(() => {
  delete process.env.KIORLY_FLAGS_HOLD_EXPIRED_OFF;
  delete process.env.KIORLY_FLAGS_LOCAL_OFF;
});

describe("AH-C4 G5 kill switch survives consumer-clock expiry (opt-in KIORLY_FLAGS_HOLD_EXPIRED_OFF=1)", () => {
  it("default: expired OFF reverts to ON (contracts-evaluator parity unchanged)", async () => {
    const s = service([flag("clinic.payers_tpa", { values: { global: "OFF" }, expiresAt: past() })]);
    assert.equal(await s.isEnabled("t1", "clinic.payers_tpa"), true);
  });

  it("switch on: OFF with expiresAt in the past stays OFF (global, org)", async () => {
    process.env.KIORLY_FLAGS_HOLD_EXPIRED_OFF = "1";
    const s = service([
      flag("clinic.payers_tpa", { values: { global: "OFF" }, expiresAt: past() }),
      flag("clinic.ops_depth_v4", { values: { orgs: { t1: "OFF" } }, expiresAt: past() }),
    ]);
    assert.equal(await s.isEnabled("t1", "clinic.payers_tpa"), false);
    assert.equal(await s.isEnabled("t1", "clinic.ops_depth_v4"), false);
  });

  it("switch on: OFF with expiresAt in the future stays OFF", async () => {
    process.env.KIORLY_FLAGS_HOLD_EXPIRED_OFF = "1";
    const s = service([flag("clinic.payers_tpa", { values: { global: "OFF" }, expiresAt: future() })]);
    assert.equal(await s.isEnabled("t1", "clinic.payers_tpa"), false);
  });

  it("rollback: unsetting the switch restores the consumer-clock revert", async () => {
    const s = service([flag("clinic.payers_tpa", { values: { global: "OFF" }, expiresAt: past() })]);
    process.env.KIORLY_FLAGS_HOLD_EXPIRED_OFF = "1";
    assert.equal(await s.isEnabled("t1", "clinic.payers_tpa"), false);
    delete process.env.KIORLY_FLAGS_HOLD_EXPIRED_OFF;
    assert.equal(await s.isEnabled("t1", "clinic.payers_tpa"), true);
  });

  it("switch on: a newer snapshot without the OFF lifts the kill switch", async () => {
    process.env.KIORLY_FLAGS_HOLD_EXPIRED_OFF = "1";
    const s = service([flag("clinic.payers_tpa", { values: {}, expiresAt: past() })]);
    assert.equal(await s.isEnabled("t1", "clinic.payers_tpa"), true);
  });
});

describe("AH-C4 G6 KIORLY_FLAGS_LOCAL_OFF break-glass", () => {
  it("parses names only and drops malformed tokens", () => {
    const set = parseLocalOffKeys(" clinic.payers_tpa, ,bad key,x=1,clinic.ops_depth_v4 ");
    assert.deepEqual([...set].sort(), ["clinic.ops_depth_v4", "clinic.payers_tpa"]);
    assert.equal(parseLocalOffKeys(undefined).size, 0);
  });

  it("forces a listed flag OFF with a snapshot present, and with no snapshot", async () => {
    process.env.KIORLY_FLAGS_LOCAL_OFF = "clinic.payers_tpa";
    assert.equal(isLocallyOff("clinic.payers_tpa"), true);
    assert.equal(await service([flag("clinic.payers_tpa")]).isEnabled("t1", "clinic.payers_tpa"), false);
    assert.equal(await service(null).isEnabled("t1", "clinic.payers_tpa"), false);
    assert.equal(await service([flag("clinic.ops_depth_v4")]).isEnabled("t1", "clinic.ops_depth_v4"), true);
  });

  it("never widens: an OFF flag stays OFF when unlisted, and a listed launch-locked flag with an unmet gate stays closed", async () => {
    process.env.KIORLY_FLAGS_LOCAL_OFF = "clinic.whatsapp_ai_receptionist";
    const s = service([
      flag("clinic.whatsapp_ai_receptionist", { launchLocked: true, gateSatisfied: true }),
      flag("clinic.payers_tpa", { values: { global: "OFF" } }),
    ]);
    assert.equal(await s.isEnabled("t1", "clinic.whatsapp_ai_receptionist"), false);
    assert.equal(await s.isEnabled("t1", "clinic.payers_tpa"), false);
  });

  it("unset or empty env has no effect", async () => {
    process.env.KIORLY_FLAGS_LOCAL_OFF = "";
    assert.equal(await service([flag("clinic.payers_tpa")]).isEnabled("t1", "clinic.payers_tpa"), true);
  });
});
