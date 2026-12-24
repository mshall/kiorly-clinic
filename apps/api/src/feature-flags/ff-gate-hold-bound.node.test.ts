/**
 * AH-C4 G2: opt-in per-class staleness bound. With KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS unset behaviour is unchanged
 * (every launch-locked flag closes at KIORLY_FLAGS_MAX_STALE_MS). With it set, only launch-locked flags whose gate was already
 * satisfied in the last-known snapshot stay open past the base bound, until the extended bound. COLD, gate-unsatisfied and
 * MFA-gated flags are never held open. Pure, offline, synthetic data.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { FeatureFlagsService } from "./feature-flags.service";
import { signSnapshot, type FlagSnapshot } from "./kiorly-flag-snapshot";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";

const SECRET = "ff_dev_secret_change_me";
const SATISFIED = "clinic.enterprise_org"; // launch-locked, gate satisfied in the snapshot
const UNSATISFIED = "clinic.ops_depth_v4"; // marked launch-locked with gate NOT satisfied in the snapshot
const HOUR = 3_600_000;

function snap(): FlagSnapshot {
  const s = {
    product: "kiorly-clinic",
    version: 3,
    generatedAt: "2026-12-24T10:00:00.000Z",
    flags: [
      { key: SATISFIED, class: "Launch-locked", scopes: ["global", "market", "org"], dependsOn: [], launchLocked: true, gateSatisfied: true, values: {} },
      { key: UNSATISFIED, class: "Launch-locked", scopes: ["global", "market", "org"], dependsOn: [], launchLocked: true, gateSatisfied: false, values: {} },
    ],
  };
  return { ...s, signature: signSnapshot(SECRET, s as never) } as FlagSnapshot;
}

function build(ageHours: number) {
  const payload = snap();
  const row = { version: payload.version, etag: '"v"', payload, fetchedAt: new Date(Date.now() - ageHours * HOUR), lastError: null };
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

describe("AH-C4 G2 per-class expired bound for already-satisfied launch-locked flags", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    process.env.KIORLY_FLAGS_MAX_STALE_MS = String(24 * HOUR);
    delete process.env.KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS;
    delete process.env.KIORLY_FLAGS_SECRET;
  });
  afterEach(() => { process.env = { ...saved }; });

  it("default (extension unset): a launched flag closes at the base bound, exactly as before", async () => {
    const { snaps, svc } = build(30);
    await snaps.loadPersisted();
    assert.equal(snaps.cacheState(), "EXPIRED");
    assert.equal(snaps.gateSatisfiedMaxStaleMs(), null);
    assert.equal((await svc.evaluate("t1", SATISFIED)).effective, false);
  });

  it("extension set: an already-satisfied flag stays open past the base bound, within the extended bound", async () => {
    process.env.KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS = String(72 * HOUR);
    const { snaps, svc } = build(30);
    await snaps.loadPersisted();
    assert.equal(snaps.cacheState(), "EXPIRED");
    assert.equal((await svc.evaluate("t1", SATISFIED)).effective, true);
    assert.equal(snaps.meta().gateSatisfiedMaxStaleSeconds, 72 * 3600);
  });

  it("extension set: closes past the extended bound", async () => {
    process.env.KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS = String(72 * HOUR);
    const { snaps, svc } = build(80);
    await snaps.loadPersisted();
    assert.equal((await svc.evaluate("t1", SATISFIED)).effective, false);
  });

  it("extension set: a gate-unsatisfied flag stays closed", async () => {
    process.env.KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS = String(72 * HOUR);
    const { snaps, svc } = build(30);
    await snaps.loadPersisted();
    assert.equal((await svc.evaluate("t1", UNSATISFIED)).effective, false);
  });

  it("extension set: a cold start (no cache) stays closed", async () => {
    process.env.KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS = String(72 * HOUR);
    const { snaps, svc } = build(1);
    // not loaded: no snapshot in memory
    assert.equal(snaps.cacheState(), "COLD");
    assert.equal(snaps.holdsFlagOff({ gateSatisfied: true }, false), true);
    assert.equal((await svc.evaluate("t1", SATISFIED)).effective, false);
  });

  it("an MFA-gated flag is never held open past the base bound", () => {
    process.env.KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS = String(72 * HOUR);
    const { snaps } = build(30);
    return snaps.loadPersisted().then(() => {
      assert.equal(snaps.holdsFlagOff({ gateSatisfied: true }, true), true);
      assert.equal(snaps.holdsFlagOff({ gateSatisfied: true }, false), false);
    });
  });

  it("invalid, zero or not-above-base values give no extension", () => {
    const { snaps } = build(1);
    for (const v of ["abc", "0", "-5", String(24 * HOUR), String(HOUR)]) {
      process.env.KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS = v;
      assert.equal(snaps.gateSatisfiedMaxStaleMs(), null, v);
    }
    process.env.KIORLY_FLAGS_MAX_STALE_MS = "0"; // base bound disabled: nothing to extend
    process.env.KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS = String(72 * HOUR);
    assert.equal(snaps.gateSatisfiedMaxStaleMs(), null);
  });
});
