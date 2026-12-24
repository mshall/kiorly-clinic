/**
 * AH-C4 gaps G9 and G11 (fixture tests, offline, synthetic data).
 *  - G9: in production with no flags secret a persisted snapshot cannot be verified, so it is ignored (cold, launch-locked OFF)
 *    instead of trusted.
 *  - G11 / AT-1: a restart while the control plane is unreachable restores the verified cache, boots without waiting on the origin,
 *    and keeps the gate state; AT-2: never-deployed origin (empty cache) is cold: ordinary ON by default, launch-locked closed.
 * Fixture evidence only (FIXTURE_TESTED); no TEST or live drill is claimed.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { FeatureFlagsService } from "./feature-flags.service";
import { signSnapshot, type FlagSnapshot } from "./kiorly-flag-snapshot";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";

const SECRET = "ff_dev_secret_change_me";
const LOCKED = "clinic.enterprise_org"; // launch-locked, listed in UNMANAGED_DEFAULT_ON
const ORDINARY = "clinic.ops_depth_v4";
const HOUR = 3_600_000;

function snap(version: number, gate = true): FlagSnapshot {
  const s = {
    product: "kiorly-clinic",
    version,
    generatedAt: "2026-12-19T10:00:00.000Z",
    flags: [
      { key: LOCKED, class: "Launch-locked", scopes: ["global", "market", "org"], dependsOn: [], launchLocked: true, gateSatisfied: gate, values: {} },
      { key: ORDINARY, class: "Module", scopes: ["global", "market", "org"], dependsOn: [], launchLocked: false, gateSatisfied: true, values: {} },
    ],
  };
  return { ...s, signature: signSnapshot(SECRET, s as never) } as FlagSnapshot;
}

function build(opts: { persisted?: { payload: FlagSnapshot; fetchedAt: Date } }) {
  const row = opts.persisted ? { version: opts.persisted.payload.version, etag: '"v"', payload: opts.persisted.payload, fetchedAt: opts.persisted.fetchedAt, lastError: null } : null;
  const prisma = {
    kiorlyFlagSnapshot: { findUnique: async () => row, upsert: async () => {}, updateMany: async () => ({}) },
    kiorlyFlagAuditEvent: { create: async () => {} },
    tenant: {
      findUnique: async () => ({ id: "t1", edition: "CLINIC", whatsAppRemindersEnabled: true, market: { code: "EG", featureFlags: [], featureDefaults: {} }, tenantFeatureFlags: [] }),
      findMany: async () => [],
    },
    featureFlag: { findMany: async () => [] },
    tenantEntitlementOverride: { findMany: async () => [] },
  };
  const snaps = new MarketplaceFlagSnapshotService(prisma as never, { recordEvent: async () => {} } as never);
  const svc = new FeatureFlagsService(prisma as never, { resolve: async () => ({ entitlements: { enterprise: true } }) } as never, snaps);
  return { snaps, svc };
}


describe("AH-C4 G9 and G11 (Clinic flag snapshot)", () => {
  const realFetch = globalThis.fetch;
  const saved = { ...process.env };
  beforeEach(() => {
    delete process.env.KIORLY_FLAGS_URL;
    delete process.env.KIORLY_FLAGS_MAX_STALE_MS;
    delete process.env.KIORLY_FLAGS_SECRET;
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    process.env = { ...saved };
  });

  it("G9: production with no flags secret ignores the persisted cache (cold, launch-locked OFF, ordinary default ON)", async () => {
    process.env.NODE_ENV = "production";
    const { svc, snaps } = build({ persisted: { payload: snap(5), fetchedAt: new Date() } });
    await snaps.loadPersisted();
    assert.equal(snaps.cacheState(), "COLD");
    assert.equal((await svc.evaluate("t1", LOCKED)).effective, false);
    assert.equal((await svc.evaluate("t1", ORDINARY)).effective, true);
  });

  it("G9: production with the secret set still restores a verified cache", async () => {
    process.env.NODE_ENV = "production";
    process.env.KIORLY_FLAGS_SECRET = SECRET;
    const { svc, snaps } = build({ persisted: { payload: snap(5), fetchedAt: new Date() } });
    await snaps.loadPersisted();
    assert.equal(snaps.cacheState(), "FRESH");
    assert.equal((await svc.evaluate("t1", LOCKED)).effective, true);
  });

  it("AT-1: restart with the origin unreachable restores the cache and keeps the gate state", async () => {
    globalThis.fetch = (async () => {
      throw new Error("ECONNREFUSED");
    }) as never;
    const open = build({ persisted: { payload: snap(7, true), fetchedAt: new Date(Date.now() - HOUR) } });
    await open.snaps.loadPersisted();
    assert.equal(await open.snaps.refresh("startup"), false);
    assert.equal(open.snaps.cacheState(), "STALE");
    assert.equal((await open.svc.evaluate("t1", LOCKED)).effective, true);
    const shut = build({ persisted: { payload: snap(7, false), fetchedAt: new Date(Date.now() - HOUR) } });
    await shut.snaps.loadPersisted();
    assert.equal(await shut.snaps.refresh("startup"), false);
    assert.equal((await shut.svc.evaluate("t1", LOCKED)).effective, false, "an unsatisfied gate is never opened by an outage");
  });

  it("AT-2: origin never deployed, empty cache: cold, ordinary ON, launch-locked closed, no throw", async () => {
    globalThis.fetch = (async () => {
      throw new Error("ENOTFOUND");
    }) as never;
    const { svc, snaps } = build({});
    await snaps.loadPersisted();
    assert.equal(await snaps.refresh("startup"), false);
    assert.equal(snaps.cacheState(), "COLD");
    assert.equal((await svc.evaluate("t1", ORDINARY)).effective, true);
    assert.equal((await svc.evaluate("t1", LOCKED)).effective, false);
  });
});
