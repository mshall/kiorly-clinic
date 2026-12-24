/**
 * V20.2 section 11 (founder policy): a flag an administrator switched OFF never turns back ON by itself, from an older signed snapshot
 * (anti-rollback, monotonic versions) or on this process's clock. Pure, offline (stubbed Prisma and fetch). Synthetic data only.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { FeatureFlagsService } from "./feature-flags.service";
import { signSnapshot, type FlagSnapshot } from "./kiorly-flag-snapshot";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";

const SECRET = "ff_dev_secret_change_me";
const ORDINARY = "clinic.ops_depth_v4";

function snap(version: number, off: boolean): FlagSnapshot {
  const s = {
    product: "kiorly-clinic",
    version,
    generatedAt: "2026-12-25T10:00:00.000Z",
    flags: [{ key: ORDINARY, class: "Module", scopes: ["global", "market", "org"], dependsOn: [], launchLocked: false, gateSatisfied: true, values: off ? { global: "OFF" } : {} }],
  };
  return { ...s, signature: signSnapshot(SECRET, s as never) } as FlagSnapshot;
}

function build() {
  const prisma = {
    kiorlyFlagSnapshot: { findUnique: async () => null, upsert: async () => {}, updateMany: async () => ({}) },
    kiorlyFlagAuditEvent: { create: async () => {} },
    tenant: {
      findUnique: async () => ({ id: "t1", edition: "CLINIC", whatsAppRemindersEnabled: true, market: { code: "EG", featureFlags: [], featureDefaults: {} }, tenantFeatureFlags: [] }),
      findMany: async () => [],
    },
    featureFlag: { findMany: async () => [] },
    tenantEntitlementOverride: { findMany: async () => [] },
  };
  const snaps = new MarketplaceFlagSnapshotService(prisma as never, { recordEvent: async () => {} } as never);
  const svc = new FeatureFlagsService(prisma as never, { resolve: async () => ({ entitlements: {} }) } as never, snaps);
  return { snaps, svc };
}

describe("V20.2 s11 monotonic snapshot versions (Clinic)", () => {
  const realFetch = globalThis.fetch;
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    delete process.env.KIORLY_FLAGS_MAX_STALE_MS;
    delete process.env.KIORLY_FLAGS_ACCEPT_VERSION_RESET;
  });
  afterEach(() => { globalThis.fetch = realFetch; process.env = { ...saved }; });

  it("a validly signed OLDER snapshot is refused: the OFF stays, the counter moves, the last good copy is kept", async () => {
    const { svc, snaps } = build();
    let body = snap(8, true);
    globalThis.fetch = (async () => new Response(JSON.stringify(body), { status: 200 })) as never;
    assert.equal(await snaps.refresh("poll"), true);
    assert.equal(await svc.isEnabled("t1", ORDINARY), false);
    body = snap(7, false); // older, correctly signed, would re-enable the flag
    assert.equal(await snaps.refresh("poll"), false);
    assert.equal(snaps.meta().version, 8);
    assert.equal(snaps.meta().rejectedRollback, 1);
    assert.match(snaps.meta().lastError ?? "", /anti-rollback/);
    assert.equal(await svc.isEnabled("t1", ORDINARY), false);
  });

  it("an equal version is idempotent; a newer one lifts the OFF", async () => {
    const { svc, snaps } = build();
    let body = snap(8, true);
    globalThis.fetch = (async () => new Response(JSON.stringify(body), { status: 200 })) as never;
    assert.equal(await snaps.refresh("poll"), true);
    assert.equal(await snaps.refresh("poll"), true);
    assert.equal(snaps.meta().rejectedRollback, 0);
    body = snap(9, false);
    assert.equal(await snaps.refresh("poll"), true);
    assert.equal(await svc.isEnabled("t1", ORDINARY), true);
  });

  it("the operator override KIORLY_FLAGS_ACCEPT_VERSION_RESET=kiorly-clinic accepts a lower version (deliberate reset of the origin counter)", async () => {
    process.env.KIORLY_FLAGS_ACCEPT_VERSION_RESET = "kiorly-clinic";
    const { snaps } = build();
    let body = snap(8, true);
    globalThis.fetch = (async () => new Response(JSON.stringify(body), { status: 200 })) as never;
    assert.equal(await snaps.refresh("poll"), true);
    body = snap(1, true);
    assert.equal(await snaps.refresh("poll"), true);
    assert.equal(snaps.meta().version, 1);
  });

  it("another product name in the override does nothing", async () => {
    process.env.KIORLY_FLAGS_ACCEPT_VERSION_RESET = "kiorly-lab";
    const { snaps } = build();
    let body = snap(8, true);
    globalThis.fetch = (async () => new Response(JSON.stringify(body), { status: 200 })) as never;
    await snaps.refresh("poll");
    body = snap(1, true);
    assert.equal(await snaps.refresh("poll"), false);
  });

  it("an OFF whose expiresAt lapsed stays OFF while the snapshot cannot be confirmed (default), and an online snapshot keeps today's parity", async () => {
    const mk = (fetchedAgoMs: number, mode?: string) => {
      if (mode === undefined) delete process.env.KIORLY_FLAGS_HOLD_EXPIRED_OFF; else process.env.KIORLY_FLAGS_HOLD_EXPIRED_OFF = mode;
      const { svc, snaps } = build();
      const s = snap(3, true);
      (s.flags[0] as { expiresAt?: string }).expiresAt = new Date(Date.now() - 60_000).toISOString();
      snaps.setSnapshotForTests(s, new Date(Date.now() - fetchedAgoMs)); // W242: the age anchor is set through the seam, not a private field
      return { svc, snaps };
    };
    const a = mk(30_000);
    assert.equal(a.snaps.cacheState(), "FRESH");
    assert.equal(await a.svc.isEnabled("t1", ORDINARY), true, "online: the origin sweep owns the expiry (contracts parity)");
    const b = mk(2 * 3_600_000);
    assert.equal(b.snaps.cacheState(), "STALE");
    assert.equal(await b.svc.isEnabled("t1", ORDINARY), false, "outage: no silent re-enable on this clock");
    const c = mk(30 * 3_600_000);
    assert.equal(c.snaps.cacheState(), "EXPIRED");
    assert.equal(await c.svc.isEnabled("t1", ORDINARY), false);
    const d = mk(2 * 3_600_000, "0");
    assert.equal(await d.svc.isEnabled("t1", ORDINARY), true, "KIORLY_FLAGS_HOLD_EXPIRED_OFF=0 is the rollback");
    const e = mk(30_000, "1");
    assert.equal(await e.svc.isEnabled("t1", ORDINARY), false, "=1 always holds (W118 opt-in)");
  });
});
