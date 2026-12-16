import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { ImportEntity } from "@prisma/client";
import { ImportsService } from "./imports.service";

/**
 * S02 (W28): atomic storage quota for the onboarding import upload and the front-desk receipt.
 *
 * The imports test wires the real ImportsService to an in-memory Prisma fake whose `$transaction`
 * snapshots and restores the store when the callback throws. The main (non-tx) client refuses
 * `tenant.update` / `importJob.create` / `importJob.update`, so the test only passes when the quota
 * check, the row write and the gauge increment all run through the transaction client. A fake
 * FreeForeverService records the `{ tx }` option it was handed and can fail a chosen quota check.
 */

type Row = Record<string, any>;

const TENANT = "t1";
const ACTOR = { tenantId: TENANT, userId: "u1" };
const CSV = Buffer.from("Service code,Service name (English),Price\r\nSVC1,Consultation,not-a-number\r\n", "utf8");

function memoryPrisma(opts: { failOnCall?: number } = {}) {
  const state = {
    jobs: [] as Row[],
    storageBytesUsed: 0n,
    events: [] as string[],
    quotaCalls: [] as { tenantId: string; bytes: number; tx: Row | undefined }[],
    blobs: new Map<string, Buffer>(),
    puts: [] as string[],
    deletes: [] as string[],
    txCount: 0,
  };

  const tx: Row = {
    __isTx: true,
    $executeRaw: async () => 0,
    importJob: {
      create: async (args: Row) => {
        state.events.push("job-create");
        const job = { createdAt: new Date(), ...args.data };
        state.jobs.push(job);
        return job;
      },
      update: async (args: Row) => {
        state.events.push(args.data.reportKey ? "report-update" : "job-update");
        const job = state.jobs.find((j) => j.id === args.where.id);
        if (!job) throw new Error("importJob missing");
        Object.assign(job, args.data);
        return job;
      },
    },
    tenant: {
      update: async (args: Row) => {
        const inc = Number(args.data.storageBytesUsed.increment);
        state.events.push(`gauge:${inc}`);
        state.storageBytesUsed += BigInt(inc);
        return { id: args.where.id, storageBytesUsed: state.storageBytesUsed };
      },
    },
  };

  const main: Row = {
    tenant: {
      findUniqueOrThrow: async () => ({ market: { code: "EG", clinicalConfig: null, defaultTimezone: "Africa/Cairo" } }),
      update: async () => {
        throw new Error("storage gauge must be adjusted through the transaction client");
      },
    },
    serviceCatalogItem: { findMany: async () => [] },
    importJob: {
      findFirst: async (args: Row) => state.jobs.find((j) => j.id === args.where.id && j.tenantId === args.where.tenantId) ?? null,
      create: async () => {
        throw new Error("ImportJob.create must run inside the transaction");
      },
      update: async () => {
        throw new Error("ImportJob.update must run inside the transaction");
      },
    },
    tenantPaymentChannel: { findMany: async () => [] },
    $transaction: async (fn: (client: Row) => Promise<unknown>) => {
      state.txCount++;
      const snapshot = {
        jobs: state.jobs.map((j) => ({ ...j })),
        storageBytesUsed: state.storageBytesUsed,
      };
      try {
        return await fn(tx);
      } catch (err) {
        state.jobs = snapshot.jobs;
        state.storageBytesUsed = snapshot.storageBytesUsed;
        throw err;
      }
    },
  };

  const uploads = {
    put: async (_kind: string, key: string, body: Buffer) => {
      state.puts.push(key);
      state.blobs.set(key, body);
    },
    deleteObject: async (_kind: string, key: string) => {
      state.deletes.push(key);
      state.blobs.delete(key);
    },
    assertExists: async () => undefined,
    getReadStream: async () => {
      throw new Error("not used");
    },
  };

  const freeForever = {
    assertCanStoreBytes: async (tenantId: string, bytes: number, o: { tx?: unknown } = {}) => {
      state.quotaCalls.push({ tenantId, bytes, tx: o.tx as Row | undefined });
      state.events.push(`quota:${bytes}`);
      if (opts.failOnCall === state.quotaCalls.length) throw new Error("FREE_FOREVER_LIMIT_REACHED:test");
    },
  };

  const audit = { recordEvent: async () => undefined };
  const service = new ImportsService(main as never, audit as never, uploads as never, freeForever as never);
  return { state, service, main };
}

const FILE_BYTES = CSV.length;

describe("S02 W28 — onboarding import upload storage quota is atomic", () => {
  it("checks the file quota, creates ImportJob and increments the gauge in one transaction, then does the same for the error report", async () => {
    const { state, service, main } = memoryPrisma();
    const out = await service.upload(ACTOR, ImportEntity.PRICE_LIST, {
      originalname: "prices.csv",
      buffer: CSV,
      mimetype: "text/csv",
    });

    // Two files → two quota checks, both handed the transaction client (never the main client).
    assert.equal(state.quotaCalls.length, 2);
    for (const call of state.quotaCalls) {
      assert.equal(call.tenantId, TENANT);
      assert.equal(call.tx?.__isTx, true);
      assert.notEqual(call.tx, main);
    }
    assert.equal(state.quotaCalls[0]!.bytes, FILE_BYTES);

    const job = state.jobs[0]!;
    assert.equal(job.fileSizeBytes, FILE_BYTES);
    assert.equal(job.tenantId, TENANT);
    assert.ok(job.reportSizeBytes > 0);
    assert.match(String(job.reportKey), /-errors\.csv$/);

    // Every gauge increment happened through the tx client, inside the same transaction as its row write.
    assert.equal(state.storageBytesUsed, BigInt(FILE_BYTES + job.reportSizeBytes));
    assert.equal(state.txCount, 2);
    assert.deepEqual(state.events, [
      `quota:${FILE_BYTES}`,
      "job-create",
      `gauge:${FILE_BYTES}`,
      `quota:${job.reportSizeBytes}`,
      "report-update",
      `gauge:${job.reportSizeBytes}`,
    ]);
    // Both blobs stay when both transactions commit.
    assert.equal(state.puts.length, 2);
    assert.equal(state.deletes.length, 0);
    assert.equal(state.blobs.size, 2);
    // The returned summary reflects the updated row.
    assert.equal((out as Row).status, "READY");
    assert.equal((out as Row).hasErrorReport, true);
  });

  it("refuses an over-cap import file: rolls back the row and gauge, charges nothing and removes the uploaded blob", async () => {
    const { state, service } = memoryPrisma({ failOnCall: 1 });
    await assert.rejects(
      () => service.upload(ACTOR, ImportEntity.PRICE_LIST, { originalname: "prices.csv", buffer: CSV, mimetype: "text/csv" }),
      /FREE_FOREVER_LIMIT_REACHED:test/,
    );

    assert.deepEqual(state.quotaCalls.map((c) => c.bytes), [FILE_BYTES]);
    assert.equal((state.quotaCalls[0]!.tx as Row | undefined)?.__isTx, true);
    assert.equal(state.jobs.length, 0);
    assert.equal(state.storageBytesUsed, 0n);
    assert.deepEqual(state.events, [`quota:${FILE_BYTES}`]);
    // The blob written before the transaction was cleaned up; no gauge increment ran.
    assert.equal(state.deletes.length, 1);
    assert.equal(state.blobs.size, 0);
  });

  it("refuses an over-cap error report without losing the committed import file charge, and removes only the report blob", async () => {
    const { state, service } = memoryPrisma({ failOnCall: 2 });
    await assert.rejects(
      () => service.upload(ACTOR, ImportEntity.PRICE_LIST, { originalname: "prices.csv", buffer: CSV, mimetype: "text/csv" }),
      /FREE_FOREVER_LIMIT_REACHED:test/,
    );

    // The file transaction committed before the report check failed.
    assert.equal(state.jobs.length, 1);
    const job = state.jobs[0]!;
    assert.equal(job.fileSizeBytes, FILE_BYTES);
    assert.equal(job.reportKey ?? null, null);
    assert.equal(job.reportSizeBytes ?? null, null);
    assert.equal(state.storageBytesUsed, BigInt(FILE_BYTES));
    assert.deepEqual(state.events, [
      `quota:${FILE_BYTES}`,
      "job-create",
      `gauge:${FILE_BYTES}`,
      `quota:${state.quotaCalls[1]!.bytes}`,
    ]);
    // Only the report blob (the second put) was removed; the import file blob remains.
    assert.equal(state.puts.length, 2);
    assert.deepEqual(state.deletes, [state.puts[1]]);
    assert.equal(state.blobs.has(state.puts[0]!), true);
    assert.equal(state.blobs.has(state.puts[1]!), false);
  });
});

describe("S02 W28 — front-desk receipt quota check and gauge are inside the posting transaction", () => {
  const src = readFileSync(join(__dirname, "../../front-desk/front-desk.service.ts"), "utf8");

  it("no longer checks the receipt quota or adjusts the gauge on the non-transactional client", () => {
    assert.doesNotMatch(src, /assertCanStoreBytes\(tenantId, receiptFile\.size\)/);
    assert.doesNotMatch(src, /adjustTenantStorageBytes\(this\.prisma, tenantId, transferReceipt\.sizeBytes/);
  });

  it("passes { tx } to assertCanStoreBytes and adjusts with tx between the start of the transaction and the ledger posting", () => {
    const txStart = src.indexOf("const result = await this.prisma.$transaction(async (tx) => {", src.indexOf("async collectVisitBalance("));
    assert.ok(txStart > 0, "collectVisitBalance transaction not found");
    const checkAt = src.indexOf("await this.freeForever?.assertCanStoreBytes(tenantId, transferReceipt.sizeBytes, { tx });", txStart);
    const adjustAt = src.indexOf("await adjustTenantStorageBytes(tx, tenantId, transferReceipt.sizeBytes);", txStart);
    const ledgerAt = src.indexOf("const posted = await collectEncounterVisitFeeBalance(tx, {", txStart);
    const txEnd = src.indexOf("\n      });", txStart);
    assert.ok(checkAt > txStart && checkAt < ledgerAt, "quota check must run inside the transaction before the ledger posting");
    assert.ok(adjustAt > ledgerAt && adjustAt < txEnd, "gauge adjust must run inside the transaction after the ledger posting");
    // The catch path still removes the already-written receipt blob; the transaction rollback avoids charging it.
    const catchAt = src.indexOf("this.uploads.deleteObject(\"revenue\", transferReceipt.relativePath)", adjustAt);
    assert.ok(catchAt > adjustAt, "failure path must still delete the receipt blob");
  });
});
