/**
 * Q-440 section 6 gap G4: per-key snapshot authority on declared non-production test environments.
 *
 * KIORLY_FLAGS_MANAGED_KEYS (names only) is honoured ONLY when KIORLY_ENV/ENV_TAG declares a test environment. Listed keys use the signed
 * Kiorly snapshot (absent, unsigned, stale or cold = OFF); every other key keeps today's behaviour (unmanaged TEST defaults, no snapshot
 * authority). The variable alone never opens anything. Offline, synthetic, no network, no database.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { Reflector } from "@nestjs/core";
import { CLINIC_FLAG_KEYS, getFlagDefinition } from "./feature-flag-keys";
import { FeatureFlagsService } from "./feature-flags.service";
import { FeatureGuard } from "./feature.guard";
import { FeatureDisabledException } from "./feature-disabled.exception";
import { managedKeysForEnv, perKeySnapshotMode } from "./managed-keys";
import { RequiresFeature } from "./requires-feature.decorator";
import { signSnapshot, type FlagSnapshot, type SnapshotFlag } from "./kiorly-flag-snapshot";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";

const SECRET = "ff_dev_secret_change_me";
const DIRECT = "clinic.direct_site_api_v1";
const UNLOCKED_UNMANAGED = "clinic.branch_hours_v2"; // launch-locked, in UNMANAGED_DEFAULT_ON

const flagOf = (key: string, o: Partial<SnapshotFlag> = {}): SnapshotFlag => {
  const d = getFlagDefinition(key)!;
  return { key, class: d.class, scopes: d.scopes, dependsOn: d.dependsOn, launchLocked: d.launchLocked, gateSatisfied: false, values: {}, ...o } as SnapshotFlag;
};
const signed = (flags: SnapshotFlag[], o: { version?: number } = {}): FlagSnapshot => {
  const body = { product: "kiorly-clinic", version: o.version ?? 7, generatedAt: "2026-12-29T10:00:00.000Z", flags };
  return { ...body, signature: signSnapshot(SECRET, body as never) } as FlagSnapshot;
};
const persisted = (payload: FlagSnapshot, ageHours = 0) => ({ version: payload.version, etag: '"v"', payload, fetchedAt: new Date(Date.now() - ageHours * 3_600_000), lastError: null });

function harness(o: { persisted?: unknown; orgOff?: string[] } = {}) {
  const tenantOf = (id: string) => ({
    id, edition: "CLINIC", whatsAppRemindersEnabled: true,
    market: { code: "EG", featureFlags: [], featureDefaults: {} },
    tenantFeatureFlags: (o.orgOff ?? []).includes(id) ? [{ key: DIRECT, enabled: false }] : [],
  });
  const prisma = {
    tenant: { findUnique: async ({ where }: { where: { id: string } }) => tenantOf(where.id), findMany: async () => [] },
    featureFlag: { findMany: async () => [] },
    tenantEntitlementOverride: { findMany: async () => [] },
    kiorlyFlagSnapshot: { findUnique: async () => o.persisted ?? null, upsert: async () => ({}), updateMany: async () => ({}) },
    kiorlyFlagAuditEvent: { create: async () => ({}) },
  };
  const snaps = new MarketplaceFlagSnapshotService(prisma as never, { recordEvent: async () => {} } as never);
  const svc = new FeatureFlagsService(prisma as never, { resolve: async () => ({ entitlements: {} }) } as never, snaps);
  return { snaps, svc };
}

function guardCtx(key: string, tenantId: string) {
  class C { h() {} }
  RequiresFeature(key)(C.prototype, "h", Object.getOwnPropertyDescriptor(C.prototype, "h")!);
  return { getHandler: () => C.prototype.h, getClass: () => C, switchToHttp: () => ({ getRequest: () => ({ user: { tenantId } }) }) };
}

const savedEnv = { ...process.env };
beforeEach(() => {
  delete process.env.KIORLY_FLAGS_MANAGED_KEYS;
  delete process.env.KIORLY_CONTROL_PLANE_URL;
  delete process.env.KIORLY_FLAGS_URL;
  delete process.env.KIORLY_ENV;
  delete process.env.ENV_TAG;
  delete process.env.KIORLY_FLAGS_SECRET;
  delete process.env.KIORLY_FLAGS_LOCAL_OFF;
  delete process.env.KIORLY_FLAGS_MAX_STALE_MS;
});
afterEach(() => { process.env = { ...savedEnv }; });

describe("Q-440 G4: KIORLY_FLAGS_MANAGED_KEYS helper", () => {
  it("parses names only, trims and drops unknown keys; empty and unset are empty", () => {
    assert.deepEqual([...managedKeysForEnv({ KIORLY_ENV: "test", KIORLY_FLAGS_MANAGED_KEYS: ` ${DIRECT} , ,not.a.flag,${UNLOCKED_UNMANAGED} ` })].sort(), [DIRECT, UNLOCKED_UNMANAGED].sort());
    assert.equal(managedKeysForEnv({ KIORLY_ENV: "test" }).size, 0);
    assert.equal(managedKeysForEnv({ KIORLY_ENV: "test", KIORLY_FLAGS_MANAGED_KEYS: "" }).size, 0);
    assert.equal(managedKeysForEnv({}).size, 0);
  });
  it("is honoured only when KIORLY_ENV or ENV_TAG declares a test environment; production, pilot and undeclared ignore it", () => {
    const raw = ` ${DIRECT} `;
    for (const ok of [{ KIORLY_ENV: "test" }, { ENV_TAG: "test" }, { KIORLY_ENV: "demo" }, { ENV_TAG: "qa" }]) assert.equal(perKeySnapshotMode({ ...ok, KIORLY_FLAGS_MANAGED_KEYS: raw }), true);
    for (const no of [{}, { KIORLY_ENV: "production" }, { KIORLY_ENV: "pilot" }, { ENV_TAG: "production" }, { KIORLY_ENV: "test", ENV_TAG: "production" }]) assert.equal(perKeySnapshotMode({ ...no, KIORLY_FLAGS_MANAGED_KEYS: raw }), false, JSON.stringify(no));
  });
});

describe("Q-440 G4: per-key snapshot authority (a)-(c), (f), (g)", () => {
  it("(a) unmanaged TEST, key listed, no snapshot: 403 scope global", async () => {
    process.env.ENV_TAG = "test";
    process.env.KIORLY_FLAGS_MANAGED_KEYS = DIRECT;
    const { svc } = harness();
    const r = await svc.evaluate("tA", DIRECT);
    assert.equal(r.effective, false);
    assert.deepEqual([r.source, r.scope], ["gate", "global"]);
    const guard = new FeatureGuard(new Reflector(), svc);
    await assert.rejects(guard.canActivate(guardCtx(DIRECT, "tA") as never), (e: FeatureDisabledException) => {
      assert.equal(e.getStatus(), 403);
      const body = e.getResponse() as { code: string; key: string; scope: string };
      assert.deepEqual([body.code, body.key, body.scope], ['FEATURE_DISABLED', DIRECT, 'global']);
      return true;
    });
  });

  it("(b) snapshot gateSatisfied: false keeps the key OFF", async () => {
    process.env.ENV_TAG = "test";
    process.env.KIORLY_FLAGS_MANAGED_KEYS = DIRECT;
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    const { svc, snaps } = harness();
    snaps.setSnapshotForTests(signed([flagOf(DIRECT, { gateSatisfied: false })]));
    assert.equal((await svc.evaluate("tA", DIRECT)).effective, false);
  });

  it("(c) signed snapshot with the gate: ON for A, 403 scope org for B with org OFF", async () => {
    process.env.ENV_TAG = "test";
    process.env.KIORLY_FLAGS_MANAGED_KEYS = DIRECT;
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    // B's org OFF comes from the DB org switch, exactly as an org admin OFF today; the listed key takes the snapshot gate.
    const { svc, snaps } = harness({ orgOff: ["tB"] });
    snaps.setSnapshotForTests(signed([flagOf(DIRECT, { gateSatisfied: true })]));
    assert.equal((await svc.evaluate("tA", DIRECT)).effective, true);
    const b = await svc.evaluate("tB", DIRECT);
    assert.deepEqual([b.effective, b.source, b.scope], [false, "org", "org"]);
    const guard = new FeatureGuard(new Reflector(), svc);
    assert.equal(await guard.canActivate(guardCtx(DIRECT, "tA") as never), true);
    await assert.rejects(guard.canActivate(guardCtx(DIRECT, "tB") as never), (e: FeatureDisabledException) => (e.getResponse() as { scope?: string }).scope === "org");
  });

  it("(b2) a stale signed snapshot with gateSatisfied: true (past the staleness bound) keeps the listed key OFF", async () => {
    process.env.ENV_TAG = "test";
    process.env.KIORLY_FLAGS_MANAGED_KEYS = DIRECT;
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    process.env.KIORLY_FLAGS_MAX_STALE_MS = String(3_600_000);
    const { svc, snaps } = harness({ persisted: persisted(signed([flagOf(DIRECT, { gateSatisfied: true })]), 2) });
    await snaps.loadPersisted();
    assert.equal(snaps.cacheState(), "EXPIRED");
    assert.equal((await svc.evaluate("tA", DIRECT)).effective, false);
  });

  it("(f) a tampered persisted snapshot is ignored: the key stays OFF even though its payload claims gateSatisfied: true", async () => {
    process.env.ENV_TAG = "test";
    process.env.KIORLY_FLAGS_MANAGED_KEYS = DIRECT;
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    const body = { product: "kiorly-clinic", version: 9, generatedAt: "2026-12-29T10:00:00.000Z", flags: [flagOf(DIRECT, { gateSatisfied: true })] };
    const tampered = { ...body, signature: signSnapshot("not-the-secret", body as never) } as FlagSnapshot;
    const { svc, snaps } = harness({ persisted: persisted(tampered) });
    await snaps.loadPersisted();
    assert.equal(snaps.getSnapshot(), null);
    assert.equal((await svc.evaluate("tA", DIRECT)).effective, false);
  });

  it("(g) the variable alone never opens anything: a listed key with no snapshot is OFF even when unmanaged TEST would open it", async () => {
    process.env.ENV_TAG = "test";
    // baseline: unmanaged TEST opens the ordinary launch-locked key (in UNMANAGED_DEFAULT_ON)
    const base = await harness().svc.evaluate("tA", UNLOCKED_UNMANAGED);
    assert.equal(base.effective, true);
    // listing it (and the direct-site key) must not open either without a signed snapshot
    process.env.KIORLY_FLAGS_MANAGED_KEYS = `${DIRECT},${UNLOCKED_UNMANAGED}`;
    const { svc } = harness();
    assert.equal((await svc.evaluate("tA", DIRECT)).effective, false);
    assert.equal((await svc.evaluate("tA", UNLOCKED_UNMANAGED)).effective, false);
  });
});

describe("Q-440 G4: (d) every key not listed keeps today's behaviour; (e) production/pilot/undeclared ignore the variable", () => {
  it("(d) unlisted keys are identical before/after, even when the snapshot carries different values/gates for them", async () => {
    process.env.ENV_TAG = "test";
    const keys = CLINIC_FLAG_KEYS.filter((k) => k !== DIRECT);
    const baseline = harness();
    const before = new Map<string, boolean>();
    for (const k of keys) before.set(k, (await baseline.svc.evaluate("tA", k)).effective);
    assert.equal(before.get(UNLOCKED_UNMANAGED), true); // today's unmanaged TEST behaviour

    process.env.KIORLY_FLAGS_MANAGED_KEYS = DIRECT;
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    const g4 = harness();
    g4.snaps.setSnapshotForTests(signed([
      flagOf(DIRECT, { gateSatisfied: true }),
      flagOf(UNLOCKED_UNMANAGED, { gateSatisfied: false, values: { global: "OFF" } }), // must be ignored: the key is not listed
    ]));
    let onCount = 0;
    for (const k of keys) {
      const after = (await g4.svc.evaluate("tA", k)).effective;
      assert.equal(after, before.get(k), `${k} changed under per-key mode`);
      if (after) onCount++;
    }
    assert.equal(onCount, [...before.values()].filter(Boolean).length);
    assert.equal(g4.svc.isManaged(), false); // per-key mode does not switch the whole Clinic deployment to managed
    assert.equal((await g4.svc.evaluate("tA", DIRECT)).effective, true); // the listed key does use its signed snapshot gate
  });

  it("(e) production, pilot and undeclared ignore KIORLY_FLAGS_MANAGED_KEYS: the listed key stays OFF and nothing unlocks", async () => {
    for (const env of [{ KIORLY_ENV: "production" }, { KIORLY_ENV: "pilot" }, {}] as Array<Record<string, string>>) {
      for (const k of Object.keys(process.env)) if (k === "KIORLY_ENV" || k === "ENV_TAG") delete process.env[k];
      Object.assign(process.env, env);
      process.env.KIORLY_FLAGS_MANAGED_KEYS = `${DIRECT},${UNLOCKED_UNMANAGED}`;
      assert.equal(perKeySnapshotMode(), false, JSON.stringify(env));
      const { svc } = harness();
      assert.equal((await svc.evaluate("tA", DIRECT)).effective, false, `direct ${JSON.stringify(env)}`);
      assert.equal((await svc.evaluate("tA", UNLOCKED_UNMANAGED)).effective, false, `unmanaged-unlock ${JSON.stringify(env)}`);
    }
  });
});
