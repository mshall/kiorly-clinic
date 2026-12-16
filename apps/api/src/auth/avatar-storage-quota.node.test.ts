import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException, UnauthorizedException } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { FreeForeverLimitException, FreeForeverService } from "../free-forever/free-forever.service";

/**
 * S02: atomic storage quota accounting for user avatars.
 *
 * The real AuthService and the real FreeForeverService (its real byte-exact cap and tenant quota
 * advisory lock) run against an in-memory Prisma fake. The fake's `$transaction` gives each
 * transaction its own client, a PostgreSQL-like re-entrant `pg_advisory_xact_lock` queue,
 * per-write rollback and a hard failure if quota/gauge/user code falls back to the pooled client
 * instead of the transaction client.
 */

const MB = 1024 * 1024;
const TENANT = "t1";

type AvatarFile = { buffer: Buffer; originalname: string; mimetype: string; size: number };
type UserRow = {
  id: string;
  tenantId: string | null;
  avatarRelativePath: string | null;
  avatarMimeType: string | null;
  avatarSizeBytes: number | null;
};

function avatar(size: number, name = "avatar.png", mimetype = "image/png"): AvatarFile {
  return { buffer: Buffer.alloc(8), originalname: name, mimetype, size };
}

function harness(opts: { users: UserRow[]; gaugeBytes?: bigint; limitMb?: number; blobs?: string[] }) {
  const users = new Map<string, UserRow>(opts.users.map((u) => [u.id, { ...u }]));
  const tenants = new Map<string, bigint>();
  if (opts.gaugeBytes !== undefined) tenants.set(TENANT, opts.gaugeBytes);
  const blobs = new Map<string, Buffer>();
  for (const key of opts.blobs ?? []) blobs.set(key, Buffer.from("old"));
  const events: string[] = [];
  const lockTails = new Map<string, Promise<void>>();
  let txSeq = 0;
  let quotaLookups = 0;

  const uploads = {
    put: async (kind: string, key: string, body: Buffer, _mime: string) => {
      events.push(`put:${kind}:${key}`);
      blobs.set(key, body);
    },
    deleteObject: async (kind: string, key: string) => {
      events.push(`delete:${kind}:${key}`);
      blobs.delete(key);
    },
    assertExists: async () => undefined,
    getReadStream: async () => {
      throw new Error("not used");
    },
  };

  const main: Record<string, any> = {
    freeForeverEnrolment: {
      findUnique: async () => {
        quotaLookups++;
        return { status: "ACTIVE" };
      },
    },
    user: {
      findFirst: async () => {
        throw new Error("avatar user read must use the transaction client");
      },
      update: async () => {
        throw new Error("avatar user update must use the transaction client");
      },
    },
    tenant: {
      findFirst: async () => {
        throw new Error("quota gauge must be read through the transaction client");
      },
      update: async () => {
        throw new Error("quota gauge must be written through the transaction client");
      },
    },
    $transaction: async <T>(cb: (tx: any) => Promise<T>): Promise<T> => {
      const id = ++txSeq;
      events.push(`tx${id}:begin`);
      const undo: (() => void)[] = [];
      const releases: (() => void)[] = [];
      const held = new Set<string>();

      const tx: Record<string, any> = {
        $executeRaw: async (_strings: TemplateStringsArray, ...values: unknown[]) => {
          const key = String(values[0]);
          if (held.has(key)) return 1; // pg_advisory_xact_lock is re-entrant inside one transaction.
          const previous = lockTails.get(key) ?? Promise.resolve();
          let release!: () => void;
          const mine = new Promise<void>((resolve) => {
            release = resolve;
          });
          lockTails.set(key, previous.then(() => mine));
          await previous;
          held.add(key);
          releases.push(release);
          events.push(`lock:${key}`);
          return 1;
        },
        user: {
          findFirst: async (args: any) => {
            events.push(`tx${id}:user.findFirst`);
            const u = users.get(args.where.id);
            if (!u) return null;
            if (args.where.tenantId === null ? u.tenantId !== null : u.tenantId !== args.where.tenantId) return null;
            return { ...u };
          },
          update: async (args: any) => {
            events.push(`tx${id}:user.update`);
            const prev = { ...users.get(args.where.id)! };
            undo.push(() => users.set(args.where.id, prev));
            const next = { ...prev, ...args.data };
            users.set(args.where.id, next);
            return { ...next };
          },
        },
        tenant: {
          findFirst: async (args: any) => {
            events.push(`tx${id}:tenant.findFirst`);
            const used = tenants.get(args.where.id);
            return used === undefined ? null : { storageBytesUsed: used };
          },
          update: async (args: any) => {
            events.push(`tx${id}:tenant.update`);
            const tenantId = args.where.id;
            const current = tenants.get(tenantId) ?? 0n;
            const increment: bigint = args.data.storageBytesUsed.increment;
            undo.push(() => tenants.set(tenantId, current));
            const next = current + increment;
            tenants.set(tenantId, next);
            return { storageBytesUsed: next };
          },
        },
      };

      try {
        const result = await cb(tx);
        events.push(`tx${id}:commit`);
        return result;
      } catch (e) {
        for (const fn of undo.reverse()) fn();
        events.push(`tx${id}:rollback`);
        throw e;
      } finally {
        for (const release of releases) release();
      }
    },
  };

  const flags = { isEnabled: async () => true };
  const entitlements = { getLimit: async () => opts.limitMb ?? 5 };
  const freeForever = new FreeForeverService(main as never, flags as never, entitlements as never);
  const svc = new AuthService(
    main as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    uploads as never,
    {} as never,
    {} as never,
    freeForever,
  );

  return { svc, users, tenants, events, blobs, quotaLookups: () => quotaLookups };
}

/** Collapse tx ids and per-key payloads so the whole cross-transaction ordering can be asserted. */
function trace(events: string[]): string[] {
  return events.map((e) =>
    e
      .replace(/^tx\d+:/, "")
      .replace(/^lock:.*/, "lock")
      .replace(/^put:.*/, "put")
      .replace(/^delete:.*/, "delete"),
  );
}

describe("S02 atomic avatar storage quota", () => {
  it("tenant replacement reads the previous size and checks the quota via the tx, then bills the delta in that same tx", async () => {
    const oldPath = "t1/u1/old-avatar.png";
    const h = harness({
      users: [{ id: "u1", tenantId: TENANT, avatarRelativePath: oldPath, avatarMimeType: "image/png", avatarSizeBytes: 2 * MB }],
      gaugeBytes: BigInt(2 * MB),
      limitMb: 5,
      blobs: [oldPath],
    });

    const out = await h.svc.attachMyAvatar("u1", TENANT, avatar(3 * MB, "new.png"));

    assert.deepEqual(out, { ok: true, hasAvatar: true });
    const u = h.users.get("u1")!;
    assert.equal(u.avatarSizeBytes, 3 * MB);
    assert.equal(u.avatarMimeType, "image/png");
    assert.match(u.avatarRelativePath!, /^t1\/u1\/[0-9a-f-]+-new\.png$/);
    // 2 MB previous avatar replaced by 3 MB: only the +1 MB delta is billed.
    assert.equal(h.tenants.get(TENANT), BigInt(3 * MB));
    assert.deepEqual([...h.blobs.keys()], [u.avatarRelativePath]);
    assert.equal(h.quotaLookups(), 1);

    // lock -> previous-size read -> quota gauge read -> blob put -> user update -> gauge update -> commit -> old-blob delete
    assert.deepEqual(trace(h.events), ["begin", "lock", "user.findFirst", "tenant.findFirst", "put", "user.update", "tenant.update", "commit", "delete"]);
    assert.ok(h.events.includes(`delete:users:${oldPath}`));
  });

  it("a tenant replacement over the cap is rejected inside the transaction without writing the blob, user row or gauge", async () => {
    const oldPath = "t1/u1/old-avatar.png";
    const h = harness({
      users: [{ id: "u1", tenantId: TENANT, avatarRelativePath: oldPath, avatarMimeType: "image/png", avatarSizeBytes: 1 * MB }],
      gaugeBytes: BigInt(5 * MB), // the cap is already fully used by other data
      limitMb: 5,
      blobs: [oldPath],
    });

    await assert.rejects(
      () => h.svc.attachMyAvatar("u1", TENANT, avatar(2 * MB, "big.png")),
      (e: unknown) => {
        assert.ok(e instanceof FreeForeverLimitException);
        assert.equal(e.getStatus(), 402);
        const body = e.getResponse() as { code: string; resource: string; used: number; limit: number };
        assert.equal(body.code, "FREE_FOREVER_LIMIT_REACHED");
        assert.equal(body.resource, "storage_mb");
        assert.equal(body.used, 5);
        assert.equal(body.limit, 5);
        return true;
      },
    );

    assert.equal(h.tenants.get(TENANT), BigInt(5 * MB));
    const u = h.users.get("u1")!;
    assert.equal(u.avatarSizeBytes, 1 * MB);
    assert.equal(u.avatarRelativePath, oldPath);
    assert.deepEqual([...h.blobs.keys()], [oldPath]);
    assert.ok(h.events.some((e) => e.endsWith(":rollback")));
    assert.ok(!h.events.some((e) => e.endsWith(":commit")));
    assert.ok(!h.events.some((e) => e.startsWith("put:")));
    assert.ok(!h.events.some((e) => e.startsWith("delete:")));
    assert.ok(!h.events.some((e) => /:user\.update$/.test(e)));
    assert.ok(!h.events.some((e) => /:tenant\.update$/.test(e)));
  });

  it("platform users (tenantId null) stay in one tx with no tenant lock, quota check or gauge write", async () => {
    const h = harness({
      users: [{ id: "p1", tenantId: null, avatarRelativePath: null, avatarMimeType: null, avatarSizeBytes: null }],
    });

    const out = await h.svc.attachMyAvatar("p1", null, avatar(2 * MB, "platform.png"));

    assert.deepEqual(out, { ok: true, hasAvatar: true });
    const u = h.users.get("p1")!;
    assert.match(u.avatarRelativePath!, /^platform\/p1\/[0-9a-f-]+-platform\.png$/);
    assert.equal(u.avatarSizeBytes, 2 * MB);
    assert.equal(h.tenants.size, 0);
    assert.equal(h.quotaLookups(), 0);
    assert.deepEqual(trace(h.events), ["begin", "user.findFirst", "put", "user.update", "commit"]);
    assert.ok(!h.events.some((e) => e.startsWith("lock:")));
  });

  it("keeps the existing validation order and messages (unknown user first, then file checks)", async () => {
    const h = harness({
      users: [{ id: "u1", tenantId: TENANT, avatarRelativePath: null, avatarMimeType: null, avatarSizeBytes: null }],
      gaugeBytes: 0n,
      limitMb: 5,
    });

    await assert.rejects(() => h.svc.attachMyAvatar("missing", TENANT, undefined), UnauthorizedException);
    await assert.rejects(
      () => h.svc.attachMyAvatar("u1", TENANT, undefined),
      (e: unknown) => e instanceof BadRequestException && e.message === "File is required",
    );
    await assert.rejects(
      () => h.svc.attachMyAvatar("u1", TENANT, avatar(6 * MB, "huge.png")),
      (e: unknown) => e instanceof BadRequestException && e.message === "File too large (max 5MB)",
    );
    await assert.rejects(
      () => h.svc.attachMyAvatar("u1", TENANT, avatar(8, "notes.txt", "text/plain")),
      (e: unknown) => e instanceof BadRequestException && e.message === "Unsupported file type: text/plain",
    );

    assert.equal(h.tenants.get(TENANT), 0n);
    const u = h.users.get("u1")!;
    assert.equal(u.avatarRelativePath, null);
    assert.equal(u.avatarSizeBytes, null);
    assert.ok(!h.events.some((e) => e.startsWith("put:")));
    assert.ok(!h.events.some((e) => /:tenant\.update$/.test(e)));
  });

  it("two concurrent tenant uploads cannot both pass the last bytes of the cap", async () => {
    const h = harness({
      users: [
        { id: "u1", tenantId: TENANT, avatarRelativePath: null, avatarMimeType: null, avatarSizeBytes: null },
        { id: "u2", tenantId: TENANT, avatarRelativePath: null, avatarMimeType: null, avatarSizeBytes: null },
      ],
      gaugeBytes: BigInt(2 * MB),
      limitMb: 5,
    });

    const results = await Promise.allSettled([
      h.svc.attachMyAvatar("u1", TENANT, avatar(2 * MB, "a.png")),
      h.svc.attachMyAvatar("u2", TENANT, avatar(2 * MB, "b.png")),
    ]);

    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    assert.equal(rejected.length, 1);
    assert.ok(rejected[0].reason instanceof FreeForeverLimitException);

    // 2 MB already used + one 2 MB avatar = 4 MB; the other upload must not push the gauge to 6 MB.
    assert.equal(h.tenants.get(TENANT), BigInt(4 * MB));
    assert.equal(h.events.filter((e) => e.startsWith("put:")).length, 1);
    assert.equal(h.events.filter((e) => /:user\.update$/.test(e)).length, 1);
    const stored = [...h.users.values()].filter((u) => u.avatarRelativePath);
    assert.equal(stored.length, 1);
    assert.equal(stored[0].avatarSizeBytes, 2 * MB);
    assert.equal(h.blobs.size, 1);
  });

  it("concurrent replacements for the same user bill the delta from the locked, current row", async () => {
    const oldPath = "t1/u1/old-avatar.png";
    const h = harness({
      users: [{ id: "u1", tenantId: TENANT, avatarRelativePath: oldPath, avatarMimeType: "image/png", avatarSizeBytes: 2 * MB }],
      gaugeBytes: BigInt(2 * MB),
      limitMb: 5,
      blobs: [oldPath],
    });

    const results = await Promise.all([
      h.svc.attachMyAvatar("u1", TENANT, avatar(1 * MB, "first.png")),
      h.svc.attachMyAvatar("u1", TENANT, avatar(1 * MB, "second.png")),
    ]);

    assert.deepEqual(results, [
      { ok: true, hasAvatar: true },
      { ok: true, hasAvatar: true },
    ]);
    const u = h.users.get("u1")!;
    assert.equal(u.avatarSizeBytes, 1 * MB);
    // One surviving 1 MB blob: the gauge must say 1 MB, not 0 MB from a double -1 MB credit.
    assert.equal(h.tenants.get(TENANT), BigInt(1 * MB));
    assert.deepEqual([...h.blobs.keys()], [u.avatarRelativePath]);
    assert.equal(h.events.filter((e) => e.startsWith("put:")).length, 2);
    assert.equal(h.events.filter((e) => e.startsWith("delete:")).length, 2);
  });
});
