import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MarketplaceProviderProfileService } from "./marketplace-provider-profile.service";

const SRC = readFileSync(join(__dirname, "marketplace-provider-profile.service.ts"), "utf8");

const clone = <T>(v: T): T => structuredClone(v);

const USER = { userId: "user-1", tenantId: "tenant-1", isTenantOwner: true } as never;
const FILE = { buffer: Buffer.from("photo-bytes"), mimetype: "image/png", originalname: "avatar.png" };

type HarnessOptions = {
  limitBytes?: bigint;
  initialPhotoBytes?: number;
  quotaThrows?: boolean;
  failOn?: "update" | "adjust" | "put";
  /** Called at the start of uploads.put; lets a test hold the transaction open while a second upload starts. */
  onPut?: (key: string) => Promise<void> | void;
};

function harness(opts: HarnessOptions = {}) {
  const calls: string[] = [];
  const state = {
    limitBytes: opts.limitBytes ?? 250n * 1024n * 1024n,
    gauge: BigInt(opts.initialPhotoBytes ?? 0),
    listing: {
      id: "listing-1",
      tenantId: "tenant-1",
      clinicId: "clinic-1",
      clinicianId: "clinician-1",
      profileJson: {
        displayNameEn: "Dr Photo",
        ...(opts.initialPhotoBytes
          ? { photoRelativePath: "tenant-1/clinic-1/clinician-1/old.jpg", photoOriginalName: "old.jpg", photoSizeBytes: opts.initialPhotoBytes }
          : {}),
      },
    } as Record<string, unknown>,
    blobs: new Map<string, Buffer>(),
  };

  // Transaction-scoped advisory lock fake: one holder per tenant; released when its tx ends.
  let lockTail: Promise<void> = Promise.resolve();
  const acquireLock = async (): Promise<() => void> => {
    let release!: () => void;
    const mine = new Promise<void>((resolve) => (release = resolve));
    const previous = lockTail;
    lockTail = previous.then(() => mine);
    await previous;
    return release;
  };

  const makeTx = () => {
    // Uncommitted writes live only in the tx and become visible on commit (discarded on rollback).
    let pendingListing: Record<string, unknown> | null = null;
    let pendingGauge: bigint | null = null;
    const tx: Record<string, unknown> = {
      $executeRaw: async (_strings: TemplateStringsArray, ...values: unknown[]) => {
        calls.push(`lock-wait:${values.join(",")}`);
        tx.__release = await acquireLock();
        calls.push(`lock:${values.join(",")}`);
        return 0;
      },
      marketplaceListing: {
        findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
          calls.push(`tx:readListing:${where.id}`);
          assert.equal(where.id, state.listing.id);
          return clone(pendingListing ?? state.listing);
        },
        update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          calls.push(`tx:updateListing:${where.id}`);
          if (opts.failOn === "update") throw new Error("simulated listing write failure");
          pendingListing = { ...(pendingListing ?? state.listing), ...data };
          return clone(pendingListing);
        },
      },
      tenant: {
        update: async ({ where, data }: { where: { id: string }; data: { storageBytesUsed: { increment: bigint } } }) => {
          const inc = BigInt(data.storageBytesUsed.increment);
          calls.push(`tx:adjustGauge:${where.id}:${inc}`);
          if (opts.failOn === "adjust") throw new Error("simulated gauge write failure");
          pendingGauge = (pendingGauge ?? state.gauge) + inc;
          return { id: where.id, storageBytesUsed: pendingGauge };
        },
      },
      __commit: () => {
        if (pendingListing) state.listing = pendingListing;
        if (pendingGauge != null) state.gauge = pendingGauge;
      },
      __release: undefined as (() => void) | undefined,
    };
    return tx;
  };

  const prisma = {
    marketplaceListing: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        calls.push(`prisma:loadListing:${where.id}`);
        return state.listing.id === where.id ? clone(state.listing) : null;
      },
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
        calls.push(`prisma:refreshed:${where.id}`);
        return clone(state.listing);
      },
    },
    $transaction: async (fn: (tx: Record<string, unknown>) => Promise<unknown>) => {
      calls.push("tx:begin");
      const tx = makeTx();
      try {
        const result = await fn(tx);
        (tx.__commit as () => void)();
        calls.push("tx:commit");
        return result;
      } catch (e) {
        calls.push("tx:rollback");
        throw e;
      } finally {
        (tx.__release as (() => void) | undefined)?.();
      }
    },
  };

  const uploads = {
    put: async (kind: string, key: string, body: Buffer) => {
      calls.push(`blob:put:${kind}:${key}`);
      if (opts.onPut) await opts.onPut(key);
      if (opts.failOn === "put") throw new Error("simulated blob put failure");
      state.blobs.set(key, body);
    },
    deleteObject: async (kind: string, key: string) => {
      calls.push(`blob:delete:${kind}:${key}`);
      state.blobs.delete(key);
    },
  };

  const listings = {
    assertClinicManage: () => undefined,
    recomputeListing: async (id: string) => {
      calls.push(`recompute:${id}`);
    },
  };

  const freeForever = {
    assertCanStoreBytes: async (tenantId: string, bytes: number, o?: { tx?: unknown }) => {
      calls.push(`assert:${tenantId}:${bytes}:${o?.tx ? "withTx" : "NO_TX"}`);
      if (opts.quotaThrows) throw new Error("FreeForeverLimitException(storage_mb)");
      if (state.gauge + BigInt(bytes) > state.limitBytes) throw new Error("FreeForeverLimitException(storage_mb)");
    },
  };

  const svc = new MarketplaceProviderProfileService(
    prisma as never,
    listings as never,
    {} as never,
    {} as never,
    uploads as never,
    undefined,
    undefined,
    freeForever as never,
  );
  // Keep the test focused on the upload transaction; DTO building is covered by the KX-02 tests.
  (svc as unknown as { buildEditorDto: (row: { id: string; profileJson: unknown }) => Promise<unknown> }).buildEditorDto = async (row) => ({
    listingId: row.id,
    profile: row.profileJson,
  });

  const upload = (size: number, originalname = FILE.originalname) => {
    const buffer = Buffer.alloc(size, 1);
    return svc.uploadPhoto(USER, "listing-1", { buffer, mimetype: FILE.mimetype, originalname, size });
  };

  return { calls, state, upload, svc };
}

describe("S02 provider profile photo: static wiring", () => {
  it("uploadPhoto puts prev-profile read, quota check, blob put, listing update and gauge adjust in ONE transaction", () => {
    assert.match(SRC, /await this\.prisma\.\$transaction\(async \(tx\) => \{/);
    assert.match(SRC, /await lockTenantQuota\(tx, row\.tenantId\);/);
    assert.match(SRC, /const current = await tx\.marketplaceListing\.findUniqueOrThrow\(\{ where: \{ id: listingId \} \}\);/);
    assert.match(SRC, /const prev = parseProviderProfileJson\(current\.profileJson\);/);
    assert.match(SRC, /const delta = file\.size - \(prev\.photoSizeBytes \?\? 0\);/);
    assert.match(SRC, /if \(delta > 0\) await this\.freeForever\?\.assertCanStoreBytes\(row\.tenantId, delta, \{ tx \}\);/);
    assert.match(SRC, /const next = \{ \.\.\.prev, photoRelativePath: relativePath, photoOriginalName: file\.originalname, photoSizeBytes: file\.size \};/);
    assert.match(SRC, /await tx\.marketplaceListing\.update\(\{/);
    assert.match(SRC, /if \(delta !== 0\) await adjustTenantStorageBytes\(tx, row\.tenantId, delta\);/);
    // recomputeListing stays outside (after) the transaction, as before.
    assert.match(SRC, /await this\.listings\.recomputeListing\(listingId\);\s*\n\s*const refreshed = await this\.prisma\.marketplaceListing\.findUniqueOrThrow/);
  });
});

describe("S02 provider profile photo: atomic upload behavior", () => {
  it("first photo: lock, tx prev read, tx quota check, blob put, tx listing update, tx gauge adjust, then commit and recompute", async () => {
    const h = harness();
    await h.upload(1000, "me.png");

    const i = (prefix: string) => h.calls.findIndex((c) => c.startsWith(prefix));
    const begin = i("tx:begin");
    const lock = i("lock:free-forever:tenant-1");
    const read = i("tx:readListing:listing-1");
    const check = i("assert:tenant-1:1000:withTx");
    const put = i("blob:put:marketplace-profiles:");
    const update = i("tx:updateListing:listing-1");
    const gauge = i("tx:adjustGauge:tenant-1:1000");
    const commit = i("tx:commit");
    const recompute = i("recompute:listing-1");

    for (const [name, idx] of [["begin", begin], ["lock", lock], ["read", read], ["check", check], ["put", put], ["update", update], ["gauge", gauge], ["commit", commit], ["recompute", recompute]] as const) {
      assert.ok(idx >= 0, `missing ${name} step in ${JSON.stringify(h.calls)}`);
    }
    assert.ok(begin < lock && lock < read && read < check && check < put && put < update && update < gauge && gauge < commit && commit < recompute, `unexpected order: ${JSON.stringify(h.calls)}`);

    // The previous-profile read inside the transaction, not from the pre-transaction load.
    assert.equal(h.calls.filter((c) => c === "tx:readListing:listing-1").length, 1);
    assert.equal(h.calls.some((c) => c === "assert:tenant-1:1000:NO_TX"), false);

    const profile = h.state.listing.profileJson as Record<string, unknown>;
    assert.equal(profile.photoSizeBytes, 1000);
    assert.equal(profile.photoOriginalName, "me.png");
    const blobKey = h.calls.find((c) => c.startsWith("blob:put:"))!.split(":")[3];
    assert.equal(profile.photoRelativePath, blobKey);
    assert.match(blobKey, /^tenant-1\/clinic-1\/clinician-1\/.+me\.png$/);
    assert.equal(h.state.gauge, 1000n);
    assert.equal(h.state.blobs.get(blobKey)?.length, 1000);
  });

  it("replacement charges only the byte delta and keeps the profile", async () => {
    const h = harness({ initialPhotoBytes: 1000, limitBytes: 1500n });
    await h.upload(1200, "new.jpg");

    assert.ok(h.calls.includes("assert:tenant-1:200:withTx"), `calls: ${JSON.stringify(h.calls)}`);
    assert.ok(h.calls.includes("tx:adjustGauge:tenant-1:200"), `calls: ${JSON.stringify(h.calls)}`);
    assert.equal(h.state.gauge, 1200n);
    const profile = h.state.listing.profileJson as Record<string, unknown>;
    assert.equal(profile.displayNameEn, "Dr Photo");
    assert.equal(profile.photoSizeBytes, 1200);
    assert.equal(profile.photoOriginalName, "new.jpg");
  });

  it("shrinking photo credits the gauge and skips the growth quota check", async () => {
    const h = harness({ initialPhotoBytes: 1000 });
    await h.upload(400, "small.jpg");

    assert.equal(h.calls.some((c) => c.startsWith("assert:")), false);
    assert.ok(h.calls.includes("tx:adjustGauge:tenant-1:-600"), `calls: ${JSON.stringify(h.calls)}`);
    assert.equal(h.state.gauge, 400n);
    assert.equal((h.state.listing.profileJson as Record<string, unknown>).photoSizeBytes, 400);
  });

  it("quota rejection aborts before any blob put or DB write, and recompute is not called", async () => {
    const h = harness({ quotaThrows: true });
    await assert.rejects(() => h.upload(1000), /FreeForeverLimitException/);

    assert.equal(h.calls.some((c) => c.startsWith("blob:put:")), false);
    assert.equal(h.calls.some((c) => c.startsWith("tx:updateListing:")), false);
    assert.equal(h.calls.some((c) => c.startsWith("tx:adjustGauge:")), false);
    assert.equal(h.calls.some((c) => c.startsWith("recompute:")), false);
    assert.ok(h.calls.includes("tx:rollback"));
    assert.equal(h.state.gauge, 0n);
    assert.equal((h.state.listing.profileJson as Record<string, unknown>).photoSizeBytes, undefined);
  });

  it("a failure after the blob put rolls back the listing/gauge and removes the orphan blob", async () => {
    const h = harness({ failOn: "update" });
    await assert.rejects(() => h.upload(1000), /simulated listing write failure/);

    const putIdx = h.calls.findIndex((c) => c.startsWith("blob:put:"));
    const delIdx = h.calls.findIndex((c) => c.startsWith("blob:delete:marketplace-profiles:"));
    assert.ok(putIdx >= 0 && delIdx > putIdx, `calls: ${JSON.stringify(h.calls)}`);
    assert.equal(h.calls[putIdx].split(":").slice(3).join(":"), h.calls[delIdx].split(":").slice(3).join(":"));
    assert.equal(h.calls.some((c) => c.startsWith("tx:adjustGauge:")), false);
    assert.equal(h.calls.some((c) => c.startsWith("recompute:")), false);
    assert.equal(h.state.gauge, 0n);
    assert.equal(h.state.blobs.size, 0);
    assert.equal((h.state.listing.profileJson as Record<string, unknown>).photoSizeBytes, undefined);
  });

  it("a failure in the gauge adjust also leaves no listing bytes and no orphan blob", async () => {
    const h = harness({ initialPhotoBytes: 1000, failOn: "adjust" });
    await assert.rejects(() => h.upload(1500), /simulated gauge write failure/);

    assert.equal(h.state.gauge, 1000n);
    assert.equal((h.state.listing.profileJson as Record<string, unknown>).photoSizeBytes, 1000);
    assert.equal(h.calls.filter((c) => c.startsWith("blob:delete:")).length, 1);
    assert.equal(h.state.blobs.size, 0);
    assert.equal(h.calls.some((c) => c.startsWith("recompute:")), false);
  });

  it("concurrent replacements serialize on the tenant lock: a shrink commits before the next upload reads prev", async () => {
    let releaseFirstPut!: () => void;
    const firstPutBlocked = new Promise<void>((resolve) => (releaseFirstPut = resolve));
    let firstPutStarted!: () => void;
    const firstAtPut = new Promise<void>((resolve) => (firstPutStarted = resolve));
    let puts = 0;
    const h = harness({
      initialPhotoBytes: 1000,
      limitBytes: 1400n,
      onPut: async () => {
        if (puts++ === 0) {
          firstPutStarted();
          await firstPutBlocked;
        }
      },
    });

    // A: 1000 -> 400 (shrink, no growth check). Holds the lock while its blob put is in flight.
    const a = h.upload(400, "shrink.jpg");
    await firstAtPut;
    // B: 400 -> 1000 (real growth of 600). It must wait for A before reading the previous photo size.
    const b = h.upload(1000, "grow.jpg");
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(h.calls.filter((c) => c.startsWith("tx:readListing:")).length, 1, "B must not read prev before A commits");
    assert.equal(h.calls.filter((c) => c === "lock:free-forever:tenant-1").length, 1, "B must be waiting on the tenant quota lock");

    releaseFirstPut();
    await Promise.all([a, b]);

    // B computed delta = 1000 - 400 = 600 under the lock and passed the real growth check.
    assert.ok(h.calls.includes("assert:tenant-1:600:withTx"), `calls: ${JSON.stringify(h.calls)}`);
    assert.ok(h.calls.includes("tx:adjustGauge:tenant-1:600"), `calls: ${JSON.stringify(h.calls)}`);
    assert.equal(h.state.gauge, 1000n);
    assert.equal((h.state.listing.profileJson as Record<string, unknown>).photoSizeBytes, 1000);
  });

  it("a concurrent replacement that would push the gauge past the cap is rejected against committed usage", async () => {
    // Cap 900, no photo yet. A grows to 600 (delta +600). B replaces with 1000: once A has committed,
    // B's real delta is 400 and the gauge would be 600 + 400 = 1000 > 900, so B must be rejected.
    let releaseFirstPut!: () => void;
    const firstPutBlocked = new Promise<void>((resolve) => (releaseFirstPut = resolve));
    let firstPutStarted!: () => void;
    const firstAtPut = new Promise<void>((resolve) => (firstPutStarted = resolve));
    let puts = 0;
    const h = harness({
      limitBytes: 900n,
      onPut: async () => {
        if (puts++ === 0) {
          firstPutStarted();
          await firstPutBlocked;
        }
      },
    });

    const a = h.upload(600, "a.jpg");
    await firstAtPut;
    const b = h.upload(1000, "b.jpg");
    await new Promise((r) => setTimeout(r, 20));
    releaseFirstPut();

    await a;
    await assert.rejects(() => b, /FreeForeverLimitException/);

    // B computed its delta from A's committed photo (1000 - 600 = 400) and was refused before writing anything.
    assert.ok(h.calls.includes("assert:tenant-1:400:withTx"), `calls: ${JSON.stringify(h.calls)}`);
    assert.ok(h.calls.includes("assert:tenant-1:1000:withTx") === false, `calls: ${JSON.stringify(h.calls)}`);
    assert.equal(h.state.gauge, 600n);
    const profile = h.state.listing.profileJson as Record<string, unknown>;
    assert.equal(profile.photoSizeBytes, 600);
    assert.equal(h.state.blobs.size, 1);
    assert.equal(h.calls.some((c) => c === "tx:adjustGauge:tenant-1:1000"), false);
    assert.equal(h.calls.some((c) => c === "tx:adjustGauge:tenant-1:400"), false);
  });
});
