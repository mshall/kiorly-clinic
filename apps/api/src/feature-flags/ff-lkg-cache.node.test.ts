/**
 * Stage 1 of the marketplace/provider separation (design section 8, "control plane down"): last-known-good flag cache.
 *  - cold start with no snapshot and no cache on a MANAGED deployment keeps launch-locked flags OFF (never fails open);
 *  - an UNMANAGED deployment (no control plane configured) keeps its UNMANAGED_DEFAULT_ON semantics, unchanged;
 *  - control plane down: the cached snapshot keeps serving; beyond the configured staleness bound launch-locked flags go OFF,
 *    ordinary flags keep their last values; recovery refreshes and restores;
 *  - a cache that fails signature verification is ignored; the poll backs off behind a circuit breaker.
 * Pure, offline (stubbed Prisma and fetch). Synthetic data only.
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
    kiorexFlagSnapshot: { findUnique: async () => row, upsert: async () => {}, updateMany: async () => ({}) },
    kiorexFlagAuditEvent: { create: async () => {} },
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

describe("stage 1 last-known-good flag cache (Clinic)", () => {
  const realFetch = globalThis.fetch;
  const saved = { ...process.env };
  beforeEach(() => {
    delete process.env.KIORLY_CONTROL_PLANE_URL;
    delete process.env.KIORLY_FLAGS_URL;
    delete process.env.KIORLY_FLAGS_MAX_STALE_MS;
    delete process.env.KIORLY_FLAGS_SECRET;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    process.env = { ...saved };
  });

  it("unmanaged (no control plane): UNMANAGED_DEFAULT_ON semantics are unchanged", async () => {
    const { svc, snaps } = build({});
    assert.equal(snaps.cacheState(), "UNMANAGED");
    assert.equal((await svc.evaluate("t1", LOCKED)).effective, true);
  });

  it("managed cold start with no snapshot and no cache: launch-locked stays OFF (not widened by the unmanaged unlock)", async () => {
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    const { svc, snaps } = build({});
    await snaps.loadPersisted();
    assert.equal(snaps.cacheState(), "COLD");
    assert.equal(snaps.meta().launchLockedHeldOff, true);
    assert.equal((await svc.evaluate("t1", LOCKED)).effective, false);
    assert.equal(await svc.isSpecialtyTemplateVisible("t1", LOCKED), false);
  });

  it("control-plane-down drill: cache serves, bound expires launch-locked only, recovery restores", async () => {
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    process.env.KIORLY_FLAGS_MAX_STALE_MS = String(24 * HOUR);
    // process restarted while the control plane is down: the persisted copy is 1 hour old
    const { svc, snaps } = build({ persisted: { payload: snap(7), fetchedAt: new Date(Date.now() - HOUR) } });
    await snaps.loadPersisted();
    let down = true;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      if (down) throw new Error("ECONNREFUSED");
      return new Response(JSON.stringify(snap(8)), { status: 200, headers: { etag: '"v8"' } });
    }) as never;

    assert.equal(await snaps.refresh("poll"), false);
    assert.equal(snaps.cacheState(), "STALE");
    assert.equal(snaps.meta().version, 7);
    assert.equal((await svc.evaluate("t1", LOCKED)).effective, true, "served from the cache while the control plane is down");
    assert.equal((await svc.evaluate("t1", ORDINARY)).effective, true);
    assert.ok(snaps.meta().servedStaleReads > 0);

    // time passes beyond the bound: launch-locked go OFF, ordinary flags keep their last value
    const { svc: svc2, snaps: snaps2 } = build({ persisted: { payload: snap(7), fetchedAt: new Date(Date.now() - 25 * HOUR) } });
    await snaps2.loadPersisted();
    assert.equal(snaps2.cacheState(), "EXPIRED");
    assert.equal((await svc2.evaluate("t1", LOCKED)).effective, false);
    assert.equal((await svc2.evaluate("t1", ORDINARY)).effective, true);

    // the bound is configurable; 0 disables it
    process.env.KIORLY_FLAGS_MAX_STALE_MS = "0";
    assert.equal(snaps2.cacheState(), "STALE");
    assert.equal((await svc2.evaluate("t1", LOCKED)).effective, true);
    process.env.KIORLY_FLAGS_MAX_STALE_MS = String(24 * HOUR);

    // recovery
    down = false;
    assert.equal(await snaps2.refresh("poll"), true);
    assert.equal(snaps2.cacheState(), "FRESH");
    assert.equal(snaps2.meta().version, 8);
    assert.equal(snaps2.meta().consecutiveFailures, 0);
    assert.equal((await svc2.evaluate("t1", LOCKED)).effective, true);
    assert.ok(calls >= 2);
  });

  it("a persisted cache that fails signature verification is ignored (cold, launch-locked OFF)", async () => {
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    const tampered = { ...snap(5), version: 99 };
    const { svc, snaps } = build({ persisted: { payload: tampered, fetchedAt: new Date() } });
    await snaps.loadPersisted();
    assert.equal(snaps.cacheState(), "COLD");
    assert.equal((await svc.evaluate("t1", LOCKED)).effective, false);
  });

  it("the gate bit still comes from the snapshot: gate unsatisfied stays OFF even when fresh", async () => {
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    const { svc, snaps } = build({ persisted: { payload: snap(3, false), fetchedAt: new Date() } });
    await snaps.loadPersisted();
    assert.equal(snaps.cacheState(), "FRESH");
    assert.equal((await svc.evaluate("t1", LOCKED)).effective, false);
  });

  it("circuit breaker opens after repeated failures and closes on success", async () => {
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    const { snaps } = build({ persisted: { payload: snap(1), fetchedAt: new Date() } });
    await snaps.loadPersisted();
    globalThis.fetch = (async () => {
      throw new Error("timeout");
    }) as never;
    for (let i = 0; i < 3; i++) await snaps.refresh("poll");
    assert.equal(snaps.meta().breakerOpen, true);
    assert.equal(snaps.meta().refreshFailed, 3);
    globalThis.fetch = (async () => new Response(JSON.stringify(snap(2)), { status: 200 })) as never;
    assert.equal(await snaps.refresh("manual"), true);
    assert.equal(snaps.meta().breakerOpen, false);
  });
});
