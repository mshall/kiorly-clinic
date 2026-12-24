import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { AuditService } from "./audit/audit.service";
import { SNAPSHOT_PRODUCT, signSnapshot, type FlagSnapshot } from "./feature-flags/kiorly-flag-snapshot";
import { MarketplaceFlagSnapshotService } from "./feature-flags/kiorly-flag-snapshot.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";

/**
 * W242 (AH-C4): the shared flag snapshot consumer persists to the REAL `KiorlyFlagSnapshot` row through the Clinic's DB store mapping
 * (a 200 upsert, a 304 age-anchor touch, a failed attempt, a restart that loads and re-verifies the row). Synthetic snapshot, synthetic secret.
 * Runs only against a database on this machine (loopback host): it saves and restores the single `kiorly-clinic` row, so it must never touch a shared or live database.
 */
const SECRET = "w242-it-secret-not-real";
const KEY = "clinic.ops_depth_v4";
const isLoopback = (url: string | undefined): boolean => {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url ?? "").hostname);
  } catch {
    return false;
  }
};
const local = isLoopback(process.env.DATABASE_URL);

function snap(version: number): FlagSnapshot {
  const s = {
    product: SNAPSHOT_PRODUCT,
    version,
    generatedAt: "2026-12-26T10:00:00.000Z",
    flags: [{ key: KEY, class: "Module", scopes: ["global", "market", "org"], dependsOn: [], launchLocked: false, gateSatisfied: true, values: {} }],
  };
  return { ...s, signature: signSnapshot(SECRET, s as never) } as FlagSnapshot;
}

describe("W242 flag snapshot DB round trip on the real KiorlyFlagSnapshot row", { skip: local ? false : "DATABASE_URL is not a loopback database" }, () => {
  const prisma = createPrismaClient();
  const svc = () => new MarketplaceFlagSnapshotService(prisma as unknown as PrismaService, { recordEvent: async () => undefined } as unknown as AuditService);
  const saved = { ...process.env };
  const realFetch = globalThis.fetch;
  let backup: Awaited<ReturnType<typeof prisma.kiorlyFlagSnapshot.findUnique>> = null;

  before(async () => {
    backup = await prisma.kiorlyFlagSnapshot.findUnique({ where: { product: SNAPSHOT_PRODUCT } });
    await prisma.kiorlyFlagSnapshot.deleteMany({ where: { product: SNAPSHOT_PRODUCT } });
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    process.env.KIORLY_FLAGS_SECRET = SECRET;
    process.env.NODE_ENV = "test";
    delete process.env.KIORLY_FLAGS_MAX_STALE_MS;
  });
  after(async () => {
    globalThis.fetch = realFetch;
    process.env = { ...saved };
    await prisma.kiorlyFlagSnapshot.deleteMany({ where: { product: SNAPSHOT_PRODUCT } });
    if (backup) await prisma.kiorlyFlagSnapshot.create({ data: { ...backup, payload: backup.payload as never } });
    await prisma.$disconnect();
  });

  it("200 writes the row, a restart loads and verifies it, 304 moves fetchedAt, a failure records lastError only", async () => {
    const s5 = snap(5);
    let mode: "200" | "304" | "503" = "200";
    globalThis.fetch = (async () => {
      if (mode === "304") return new Response(null, { status: 304 });
      if (mode === "503") return new Response("down", { status: 503 });
      return new Response(JSON.stringify(s5), { status: 200, headers: { etag: '"v5"' } });
    }) as never;

    const a = svc();
    assert.equal(await a.refresh("startup"), true);
    const row1 = await prisma.kiorlyFlagSnapshot.findUnique({ where: { product: SNAPSHOT_PRODUCT } });
    assert.ok(row1);
    assert.equal(row1.version, 5);
    assert.equal(row1.etag, '"v5"');
    assert.equal(row1.signature, s5.signature);
    assert.equal(row1.generatedAt.toISOString(), s5.generatedAt);
    assert.deepEqual(row1.payload, JSON.parse(JSON.stringify(s5)));
    assert.equal(row1.lastError, null);
    assert.ok(row1.lastAttemptAt);

    // restart: a new instance loads the stored row, re-verifies the signature and serves it FRESH with no network
    const b = svc();
    await b.loadPersisted();
    assert.equal(b.getSnapshot()?.version, 5);
    assert.equal(b.cacheState(), "FRESH");

    // the same row under another secret is ignored (a tampered or foreign store is never trusted)
    process.env.KIORLY_FLAGS_SECRET = "another-secret";
    const c = svc();
    await c.loadPersisted();
    assert.equal(c.getSnapshot(), null);
    assert.equal(c.cacheState(), "COLD");
    process.env.KIORLY_FLAGS_SECRET = SECRET;

    await new Promise((r) => setTimeout(r, 15));
    mode = "304";
    assert.equal(await b.refresh("poll"), true);
    const row2 = await prisma.kiorlyFlagSnapshot.findUnique({ where: { product: SNAPSHOT_PRODUCT } });
    assert.ok(row2!.fetchedAt.getTime() > row1.fetchedAt.getTime(), "304 moves the age anchor");
    assert.equal(row2!.version, 5);

    mode = "503";
    assert.equal(await b.refresh("poll"), false);
    const row3 = await prisma.kiorlyFlagSnapshot.findUnique({ where: { product: SNAPSHOT_PRODUCT } });
    assert.equal(row3!.fetchedAt.getTime(), row2!.fetchedAt.getTime(), "a failed attempt never moves the age anchor");
    assert.match(row3!.lastError ?? "", /control plane responded 503/);
    assert.deepEqual(row3!.payload, row1.payload, "the last-known-good payload is untouched");
  });
});
