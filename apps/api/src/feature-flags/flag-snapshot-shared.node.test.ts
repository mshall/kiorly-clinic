/**
 * W242 (AH-C4): the Clinic consumes the shared `@kiorly/flag-snapshot` slim pack behind the `MarketplaceFlagSnapshotService` facade.
 *  - the dependency is pinned (vendored tarball, `file:` path, lockfile integrity = the tarball bytes, installed version = the tarball);
 *  - the live configuration reads the environment at call time and equals the shared env reader where the Clinic has no special rule;
 *  - the sticky-OFF mode keeps the Clinic's own three-way switch (default `outage`, `1` always, `0` never), one source for both readers;
 *  - an old-format `KiorlyFlagSnapshot` row (columns exactly as the pre-W242 service wrote them) loads, and the new writes keep the same columns;
 *  - a fetched snapshot is audited and listeners run in the old order.
 * Offline: stubbed Prisma and fetch, synthetic data only.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { flagSnapshotConfigFromEnv } from "@kiorly/flag-snapshot";
import { SNAPSHOT_PRODUCT, signSnapshot, type FlagSnapshot } from "./kiorly-flag-snapshot";
import { DEV_FLAGS_SECRET, clinicFlagSnapshotConfig } from "./clinic-flag-snapshot.factory";
import { holdExpiredOffMode, holdExpiredOffEnabled } from "./flag-local-off";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";

const api = join(__dirname, "../..");
const root = join(api, "../..");
const req = createRequire(join(api, "package.json"));
const installedDir = dirname(req.resolve("@kiorly/flag-snapshot/package.json"));
const installed = JSON.parse(readFileSync(join(installedDir, "package.json"), "utf8")).version as string;

const SECRET = "w242-test-secret-not-real";
const KEY = "clinic.ops_depth_v4";

function snap(version: number, secret = SECRET): FlagSnapshot {
  const s = {
    product: SNAPSHOT_PRODUCT,
    version,
    generatedAt: "2026-12-26T10:00:00.000Z",
    flags: [{ key: KEY, class: "Module", scopes: ["global", "market", "org"], dependsOn: [], launchLocked: false, gateSatisfied: true, values: {} }],
  };
  return { ...s, signature: signSnapshot(secret, s as never) } as FlagSnapshot;
}

describe("W242 dependency pin (vendored slim pack)", () => {
  it("package.json, vendor tarball, lockfile integrity and the installed copy are one version", () => {
    const pin = JSON.parse(readFileSync(join(api, "package.json"), "utf8")).dependencies["@kiorly/flag-snapshot"] as string;
    assert.equal(pin, `file:../../vendor/kiorly-flag-snapshot-${installed}.tgz`);
    const tgz = join(root, "vendor", `kiorly-flag-snapshot-${installed}.tgz`);
    assert.ok(existsSync(tgz), "the tarball is checked in");
    const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8")).packages["node_modules/@kiorly/flag-snapshot"] as { version: string; resolved: string; integrity: string };
    assert.equal(lock.version, installed);
    assert.equal(lock.resolved, `file:vendor/kiorly-flag-snapshot-${installed}.tgz`);
    assert.equal(lock.integrity, `sha512-${createHash("sha512").update(readFileSync(tgz)).digest("base64")}`, "the lockfile integrity is the tarball bytes");
  });

  it("is the 0.3.1 line or later (the 0.3.1 tool never deletes a vendor folder; the module itself is a2ea0d20 or later)", () => {
    const [maj, min, pat] = installed.split(".").map(Number);
    assert.ok(maj! > 0 || min! > 3 || (min === 3 && pat! >= 1), `installed ${installed}`);
  });
});

describe("W242 live configuration", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("reads the environment when used (set after construction), like the old service", () => {
    delete process.env.KIORLY_CONTROL_PLANE_URL;
    delete process.env.KIORLY_FLAGS_URL;
    const cfg = clinicFlagSnapshotConfig();
    assert.equal(cfg.controlPlaneUrl, null);
    process.env.KIORLY_FLAGS_URL = "http://cp.test///";
    assert.equal(cfg.controlPlaneUrl, "http://cp.test");
    process.env.KIORLY_CONTROL_PLANE_URL = "http://primary.test";
    assert.equal(cfg.controlPlaneUrl, "http://primary.test", "KIORLY_CONTROL_PLANE_URL wins");
    process.env.KIORLY_FLAGS_MAX_STALE_MS = "0";
    assert.equal(cfg.maxStaleMs, null);
  });

  it("dev secret only outside production; production without a secret has none", () => {
    delete process.env.KIORLY_FLAGS_SECRET;
    process.env.NODE_ENV = "test";
    assert.equal(clinicFlagSnapshotConfig().secret, DEV_FLAGS_SECRET);
    process.env.NODE_ENV = "production";
    assert.equal(clinicFlagSnapshotConfig().secret, null);
    process.env.KIORLY_FLAGS_SECRET = SECRET;
    assert.equal(clinicFlagSnapshotConfig().secret, SECRET);
  });

  it("matches the shared env reader field by field (so the Clinic keeps the shared defaults and bounds)", () => {
    const envs: NodeJS.ProcessEnv[] = [
      { NODE_ENV: "test" },
      { NODE_ENV: "test", KIORLY_CONTROL_PLANE_URL: "http://cp.test/", KIORLY_FLAGS_PRODUCT_KEY: "pk", KIORLY_FLAGS_SECRET: "s" },
      { NODE_ENV: "test", KIORLY_FLAGS_URL: "http://other.test", KIORLY_FLAGS_POLL_MS: "5000", KIORLY_FLAGS_STALE_ALERT_MS: "60000", KIORLY_FLAGS_MAX_STALE_MS: "3600000", KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS: "7200000" },
      { NODE_ENV: "test", KIORLY_FLAGS_MAX_STALE_MS: "0", KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS: "7200000", KIORLY_FLAGS_TIMEOUT_MS: "1500", KIORLY_FLAGS_HARD_VALIDITY_MS: "1000" },
      { NODE_ENV: "test", KIORLY_FLAGS_ACCEPT_VERSION_RESET: SNAPSHOT_PRODUCT, KIORLY_FLAGS_HOLD_EXPIRED_OFF: "1", KIORLY_FLAGS_LOCAL_OFF: "a.b, bad token ,c.d" },
      { NODE_ENV: "test", KIORLY_FLAGS_ACCEPT_VERSION_RESET: "kiorly-dental", KIORLY_FLAGS_POLL_MS: "10", KIORLY_FLAGS_MAX_STALE_MS: "-5" },
    ];
    for (const env of envs) {
      const mine = clinicFlagSnapshotConfig(env);
      const shared = flagSnapshotConfigFromEnv(env, { product: SNAPSHOT_PRODUCT, strictShape: false, expiredOffHold: "outage", devSecret: DEV_FLAGS_SECRET });
      for (const k of ["product", "controlPlaneUrl", "snapshotPath", "productKey", "secret", "pollMs", "staleMs", "maxStaleMs", "gateSatisfiedMaxStaleMs", "hardValidityMs", "timeoutMs", "acceptVersionReset", "expiredOffHold", "breakerThreshold", "breakerProbeMs", "backoff", "strictShape"] as const) {
        assert.deepEqual(mine[k], shared[k], `${k} for ${JSON.stringify(env)}`);
      }
      assert.deepEqual([...mine.localOff].sort(), [...shared.localOff].sort());
    }
  });

  it("pins the sticky-OFF mode: default outage, 1 always, 0 never; one rule for the config and for the Clinic evaluator switch", () => {
    for (const [raw, mode] of [[undefined, "outage"], ["", "outage"], ["x", "outage"], ["1", "always"], ["0", "never"], [" 1 ", "always"]] as const) {
      const env: NodeJS.ProcessEnv = raw === undefined ? {} : { KIORLY_FLAGS_HOLD_EXPIRED_OFF: raw };
      assert.equal(clinicFlagSnapshotConfig(env).expiredOffHold, mode, `raw ${String(raw)}`);
      assert.equal(holdExpiredOffMode(env), mode);
    }
    assert.equal(holdExpiredOffEnabled("FRESH", {}), false);
    assert.equal(holdExpiredOffEnabled("STALE", {}), true);
    assert.equal(holdExpiredOffEnabled("EXPIRED", {}), true);
    assert.equal(holdExpiredOffEnabled("FRESH", { KIORLY_FLAGS_HOLD_EXPIRED_OFF: "1" }), true);
    assert.equal(holdExpiredOffEnabled("EXPIRED", { KIORLY_FLAGS_HOLD_EXPIRED_OFF: "0" }), false);
  });
});

type Row = { version: number; etag: string | null; payload: unknown; signature: string | null; generatedAt: Date; fetchedAt: Date; lastAttemptAt: Date | null; lastError: string | null };

function build(initial: Row | null = null) {
  const calls: { upserts: any[]; touches: any[]; audits: any[] } = { upserts: [], touches: [], audits: [] };
  let row: Row | null = initial;
  const prisma = {
    kiorlyFlagSnapshot: {
      findUnique: async () => row,
      upsert: async (a: { create: Row; update: Row }) => {
        calls.upserts.push(a);
        row = { ...a.update };
      },
      updateMany: async (a: { data: Partial<Row> }) => {
        calls.touches.push(a);
        if (row) row = { ...row, ...a.data };
        return { count: row ? 1 : 0 };
      },
    },
    kiorlyFlagAuditEvent: { create: async (a: unknown) => void calls.audits.push(a) },
    tenant: { findMany: async () => [] },
  };
  const svc = new MarketplaceFlagSnapshotService(prisma as never, { recordEvent: async () => {} } as never);
  return { svc, calls, row: () => row };
}

describe("W242 facade over the shared consumer (DB row, listeners)", () => {
  const realFetch = globalThis.fetch;
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.NODE_ENV = "test";
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    process.env.KIORLY_FLAGS_SECRET = SECRET;
    delete process.env.KIORLY_FLAGS_MAX_STALE_MS;
    delete process.env.KIORLY_FLAGS_ACCEPT_VERSION_RESET;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    process.env = { ...saved };
  });

  it("loads a row exactly as the pre-W242 service wrote it (incl. a null lastAttemptAt from before the column was filled) and serves it FRESH", async () => {
    const s = snap(7);
    const old: Row = { version: 7, etag: '"v7"', payload: s, signature: s.signature, generatedAt: new Date(s.generatedAt), fetchedAt: new Date(Date.now() - 60_000), lastAttemptAt: null, lastError: "control plane responded 503" };
    const { svc } = build(old);
    await svc.loadPersisted();
    assert.equal(svc.getSnapshot()?.version, 7);
    assert.equal(svc.cacheState(), "FRESH");
    assert.equal(svc.meta().restored, 1);
    assert.equal(svc.meta().lastError, null, "free-text diagnostics of a stored row are never loaded");
  });

  it("a row signed under another secret, or with no secret in production, is ignored (cold)", async () => {
    const s = snap(7, "some-other-secret");
    const bad: Row = { version: 7, etag: null, payload: s, signature: s.signature, generatedAt: new Date(s.generatedAt), fetchedAt: new Date(), lastAttemptAt: null, lastError: null };
    const a = build(bad);
    await a.svc.loadPersisted();
    assert.equal(a.svc.getSnapshot(), null);
    assert.equal(a.svc.cacheState(), "COLD");
    delete process.env.KIORLY_FLAGS_SECRET;
    process.env.NODE_ENV = "production";
    const good = snap(8);
    const b = build({ ...bad, version: 8, payload: good, signature: good.signature });
    await b.svc.loadPersisted();
    assert.equal(b.svc.getSnapshot(), null, "no secret in production: nothing can be verified");
  });

  it("DB round trip: a 200 upserts the same columns as before, a 304 moves fetchedAt only, a failure records lastError without touching fetchedAt", async () => {
    const { svc, calls, row } = build();
    const s2 = snap(2);
    let mode: "200" | "304" | "503" = "200";
    globalThis.fetch = (async () => {
      if (mode === "304") return new Response(null, { status: 304 });
      if (mode === "503") return new Response("down", { status: 503 });
      return new Response(JSON.stringify(s2), { status: 200, headers: { etag: '"v2"' } });
    }) as never;

    assert.equal(await svc.refresh("poll"), true);
    assert.equal(calls.upserts.length, 1);
    const w = calls.upserts[0].update as Row;
    assert.deepEqual(Object.keys(w).sort(), ["etag", "fetchedAt", "generatedAt", "lastAttemptAt", "lastError", "payload", "signature", "version"]);
    assert.equal(w.version, 2);
    assert.equal(w.etag, '"v2"');
    assert.equal(w.signature, s2.signature);
    assert.equal(w.generatedAt.toISOString(), s2.generatedAt);
    assert.equal(w.lastError, null);
    assert.deepEqual(calls.upserts[0].create, { product: SNAPSHOT_PRODUCT, ...w });
    assert.equal(calls.audits.length, 1, "a new version writes one audit row");

    const fetchedAfter200 = row()!.fetchedAt.getTime();
    mode = "304";
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(await svc.refresh("poll"), true);
    assert.equal(calls.upserts.length, 1, "a 304 does not rewrite the payload");
    assert.equal(calls.touches.length, 1);
    assert.ok(calls.touches[0].data.fetchedAt instanceof Date);
    assert.ok(row()!.fetchedAt.getTime() > fetchedAfter200);
    assert.equal(calls.audits.length, 1, "a 304 is not a change");

    mode = "503";
    const keep = row()!.fetchedAt.getTime();
    assert.equal(await svc.refresh("poll"), false);
    assert.equal(calls.touches.length, 2);
    assert.equal("fetchedAt" in calls.touches[1].data, false, "a failed attempt never moves the age anchor");
    assert.equal(row()!.fetchedAt.getTime(), keep);
    assert.match(row()!.lastError ?? "", /control plane responded 503/);
    assert.equal(svc.getSnapshot()?.version, 2, "last-known-good kept");
  });

  it("a lower signed version is refused (anti-rollback) and counted; the operator override is the Clinic product name", async () => {
    const { svc } = build();
    svc.setSnapshotForTests(snap(5));
    globalThis.fetch = (async () => new Response(JSON.stringify(snap(4)), { status: 200 })) as never;
    assert.equal(await svc.refresh("poll"), false);
    assert.equal(svc.getSnapshot()?.version, 5);
    assert.equal(svc.meta().rejectedRollback, 1);
    process.env.KIORLY_FLAGS_ACCEPT_VERSION_RESET = SNAPSHOT_PRODUCT;
    assert.equal(await svc.refresh("poll"), true);
    assert.equal(svc.getSnapshot()?.version, 4);
  });

  it("change listeners run after the audit row, in registration order, with the diff; a failing listener never fails the refresh", async () => {
    const { svc, calls } = build();
    const order: string[] = [];
    svc.onChange(async (c) => void order.push(`a:${c.length}:${calls.audits.length}`));
    svc.onChange(async () => {
      throw new Error("listener boom");
    });
    svc.onChange(async () => void order.push("c"));
    const off = snap(1);
    const s2 = { ...off, version: 2, flags: [{ ...off.flags[0]!, values: { global: "OFF" as const } }] } as FlagSnapshot;
    s2.signature = signSnapshot(SECRET, s2 as never);
    globalThis.fetch = (async () => new Response(JSON.stringify(s2), { status: 200 })) as never;
    assert.equal(await svc.refresh("webhook"), true);
    assert.deepEqual(order, ["a:2:1", "c"]);
    assert.equal(calls.audits.length, 1);
  });

  it("meta keeps every key of the old Clinic meta (the shared one is a superset)", () => {
    const { svc } = build();
    const m = svc.meta() as unknown as Record<string, unknown>;
    for (const k of ["managed", "version", "generatedAt", "fetchedAt", "ageSeconds", "stale", "lastError", "cacheState", "launchLockedHeldOff", "maxStaleSeconds", "gateSatisfiedMaxStaleSeconds", "refreshOk", "refreshFailed", "consecutiveFailures", "servedStaleReads", "rejectedRollback", "breakerOpen"]) {
      assert.ok(k in m, k);
    }
  });

  it("the test seam ages a snapshot without touching consumer internals, and the 24 h bound holds launch-locked flags OFF", () => {
    const { svc } = build();
    svc.setSnapshotForTests(snap(1), new Date(Date.now() - 30 * 3_600_000));
    assert.equal(svc.cacheState(), "EXPIRED");
    assert.equal(svc.holdsLaunchLockedOff(), true);
    assert.equal(svc.holdsFlagOff({ gateSatisfied: true }, false), true, "no extension configured: it can only close");
    svc.setSnapshotForTests(snap(1));
    assert.equal(svc.cacheState(), "FRESH");
  });
});
