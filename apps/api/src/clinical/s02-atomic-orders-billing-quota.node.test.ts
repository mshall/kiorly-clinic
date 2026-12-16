import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ClinicalOrdersService } from "./clinical-orders.service";
import { KiorlyBillingPaymentsController } from "../billing-platform/kiorly-billing-payments.controller";

/**
 * S02 atomic reservation: the quota check, the blob put, the DB write (where present) and the storage-gauge
 * increment must all run inside ONE transaction, sharing its transaction client. The fakes below throw if
 * any of those steps escapes to the non-transactional client, or if the order of steps is wrong.
 */

function pdfBytes(size: number): Buffer {
  const buf = Buffer.alloc(size, 0x20);
  Buffer.from("%PDF-1.4\n").copy(buf);
  return buf;
}

function clinicalHarness(
  initial: { resultsPdfRelativePath: string | null; resultsPdfSizeBytes: number | null },
  opts: { maxBytes?: number; failUpdate?: boolean } = {},
) {
  const events: string[] = [];
  const blobs = new Map<string, Buffer>();
  // The tenant gauge already includes the currently billed PDF size.
  let gauge = initial.resultsPdfSizeBytes ?? 0;
  let inTx = false;
  let transactionCount = 0;
  const order = {
    id: "order-1",
    resultsPdfRelativePath: initial.resultsPdfRelativePath,
    resultsPdfSizeBytes: initial.resultsPdfSizeBytes,
  };
  const tx = {
    clinicalOrder: {
      findFirst: async () => {
        assert.equal(inTx, true, "previous size must be read through the transaction client");
        events.push("tx.order.findFirst");
        return { ...order };
      },
      update: async (args: { where: { id: string }; data: { resultsPdfRelativePath: string; resultsPdfSizeBytes: number } }) => {
        assert.equal(inTx, true, "the order row must be updated through the transaction client");
        events.push("tx.order.update");
        if (opts.failUpdate) throw new Error("order update failed");
        order.resultsPdfRelativePath = args.data.resultsPdfRelativePath;
        order.resultsPdfSizeBytes = args.data.resultsPdfSizeBytes;
        return { ...order };
      },
    },
    tenant: {
      update: async (args: { data: { storageBytesUsed: { increment: bigint } } }) => {
        assert.equal(inTx, true, "the storage gauge must be adjusted through the transaction client");
        events.push("tx.tenant.update");
        gauge += Number(args.data.storageBytesUsed.increment);
        return { storageBytesUsed: BigInt(gauge) };
      },
    },
  };
  const outsideTx = (name: string) => async () => {
    throw new Error(`${name} must not run on the non-transactional client`);
  };
  const prisma = {
    clinicalOrder: {
      findFirst: outsideTx("clinicalOrder.findFirst"),
      update: outsideTx("clinicalOrder.update"),
    },
    tenant: { update: outsideTx("tenant.update") },
    $transaction: async <T>(cb: (txClient: typeof tx) => Promise<T>): Promise<T> => {
      transactionCount += 1;
      events.push("tx.begin");
      inTx = true;
      try {
        return await cb(tx);
      } finally {
        inTx = false;
        events.push("tx.end");
      }
    },
  };
  const uploads = {
    put: async (bucket: string, key: string, body: Buffer, mime: string) => {
      events.push(`put:${bucket}:${key}:${mime}`);
      blobs.set(key, body);
    },
    deleteObject: async (bucket: string, key: string) => {
      events.push(`delete:${bucket}:${key}`);
      blobs.delete(key);
    },
  };
  const checks: { tenantId: string; bytes: number; usedTx: boolean }[] = [];
  const freeForever = {
    assertCanStoreBytes: async (tenantId: string, bytes: number, o?: { tx?: unknown }) => {
      events.push(`quota.check:${tenantId}:${bytes}:${o?.tx === tx ? "tx" : o?.tx ? "other-tx" : "no-tx"}`);
      assert.equal(o?.tx, tx, "assertCanStoreBytes must receive the transaction client");
      checks.push({ tenantId, bytes, usedTx: o?.tx === tx });
      if (opts.maxBytes !== undefined && gauge + bytes > opts.maxBytes) throw new Error("FreeForeverLimitException:storage_mb");
    },
  };
  const service = new ClinicalOrdersService(
    prisma as never,
    {} as never,
    undefined,
    undefined,
    uploads as never,
    undefined,
    freeForever as never,
  );
  return {
    service,
    events,
    blobs,
    checks,
    order,
    get gauge() {
      return gauge;
    },
    get transactionCount() {
      return transactionCount;
    },
  };
}

describe("S02 atomic storage quota — clinical-order results PDF", () => {
  const oldKey = "t1/clinical-orders/order-1/results-old.pdf";

  it("checks quota, puts the blob, updates the order and adjusts the gauge inside one transaction", async () => {
    const h = clinicalHarness({ resultsPdfRelativePath: null, resultsPdfSizeBytes: null });
    const buffer = pdfBytes(64);
    const res = await h.service.attachResultsPdf("t1", "order-1", { buffer, size: buffer.length, mimetype: "application/pdf" });
    assert.deepEqual(res, { orderId: "order-1", hasResultsPdf: true });
    assert.equal(h.transactionCount, 1);

    const idx = (prefix: string) => h.events.findIndex((e) => e.startsWith(prefix));
    assert.equal(h.events[0], "tx.begin");
    assert.ok(idx("tx.order.findFirst") > 0, "previous size is read inside the transaction");
    assert.ok(idx("quota.check:t1:64:tx") > idx("tx.order.findFirst"), "quota check runs inside the transaction after the tx read");
    assert.ok(idx("put:encounters:") > idx("quota.check:t1:64:tx"), "blob put runs inside the transaction after the quota check");
    assert.ok(idx("tx.order.update") > idx("put:encounters:"), "order update runs inside the transaction after the put");
    assert.ok(idx("tx.tenant.update") > idx("tx.order.update"), "gauge adjust runs inside the transaction after the update");
    assert.equal(h.events.at(-1), "tx.end");

    const putEvent = h.events.find((e) => e.startsWith("put:"))!;
    const key = putEvent.split(":")[2];
    assert.ok(key.startsWith("t1/clinical-orders/order-1/results-"));
    assert.match(key, /\.pdf$/);
    assert.deepEqual(h.checks, [{ tenantId: "t1", bytes: 64, usedTx: true }]);
    assert.equal(h.order.resultsPdfRelativePath, key);
    assert.equal(h.order.resultsPdfSizeBytes, 64);
    assert.equal(h.gauge, 64);
    assert.deepEqual(h.blobs.get(key), buffer);
  });

  it("a replacement charges only the growth delta inside the transaction", async () => {
    const h = clinicalHarness({ resultsPdfRelativePath: oldKey, resultsPdfSizeBytes: 100 });
    h.blobs.set(oldKey, pdfBytes(100));
    const buffer = pdfBytes(140);
    await h.service.attachResultsPdf("t1", "order-1", { buffer, size: buffer.length, mimetype: "application/pdf" });
    assert.equal(h.transactionCount, 1);
    assert.deepEqual(h.checks, [{ tenantId: "t1", bytes: 40, usedTx: true }]);
    assert.equal(h.order.resultsPdfSizeBytes, 140);
    assert.equal(h.gauge, 140);
    const deleteIdx = h.events.findIndex((e) => e.startsWith("delete:"));
    assert.ok(deleteIdx > h.events.indexOf("tx.end"), "the previous blob is removed only after the transaction commits");
    assert.equal(h.blobs.has(oldKey), false);
  });

  it("a smaller replacement credits the gauge without a quota check, and deletes the previous blob after commit", async () => {
    const h = clinicalHarness({ resultsPdfRelativePath: oldKey, resultsPdfSizeBytes: 100 });
    h.blobs.set(oldKey, pdfBytes(100));
    const buffer = pdfBytes(40);
    await h.service.attachResultsPdf("t1", "order-1", { buffer, size: buffer.length, mimetype: "application/pdf" });
    assert.equal(h.transactionCount, 1);
    assert.deepEqual(h.checks, [], "no quota reservation is needed when the replacement shrinks");
    assert.equal(h.gauge, 40);
    assert.equal(h.order.resultsPdfSizeBytes, 40);
    const deleteIdx = h.events.findIndex((e) => e.startsWith("delete:"));
    assert.ok(deleteIdx > h.events.indexOf("tx.end"), "the previous blob is removed only after the transaction commits");
    assert.equal(h.blobs.has(oldKey), false);
  });

  it("a quota refusal leaves the previous PDF, blob storage and gauge untouched", async () => {
    const h = clinicalHarness({ resultsPdfRelativePath: oldKey, resultsPdfSizeBytes: 100 }, { maxBytes: 120 });
    h.blobs.set(oldKey, pdfBytes(100));
    const buffer = pdfBytes(140); // grows by 40 → 140 > 120 cap
    await assert.rejects(
      () => h.service.attachResultsPdf("t1", "order-1", { buffer, size: buffer.length, mimetype: "application/pdf" }),
      /storage_mb/,
    );
    assert.equal(h.transactionCount, 1);
    assert.equal(h.order.resultsPdfRelativePath, oldKey);
    assert.equal(h.order.resultsPdfSizeBytes, 100);
    assert.equal(h.gauge, 100);
    assert.deepEqual([...h.blobs.keys()], [oldKey]);
    assert.equal(h.events.some((e) => e.startsWith("put:")), false);
    assert.equal(h.events.some((e) => e.startsWith("tx.order.update")), false);
    assert.equal(h.events.some((e) => e.startsWith("delete:")), false);
    assert.equal(h.events.at(-1), "tx.end");
  });

  it("a failed order update does not delete the previous PDF and does not bill the gauge", async () => {
    const h = clinicalHarness({ resultsPdfRelativePath: oldKey, resultsPdfSizeBytes: 100 }, { failUpdate: true });
    h.blobs.set(oldKey, pdfBytes(100));
    const buffer = pdfBytes(140);
    await assert.rejects(
      () => h.service.attachResultsPdf("t1", "order-1", { buffer, size: buffer.length, mimetype: "application/pdf" }),
      /order update failed/,
    );
    assert.equal(h.order.resultsPdfRelativePath, oldKey);
    assert.equal(h.order.resultsPdfSizeBytes, 100);
    assert.equal(h.gauge, 100);
    assert.equal(h.blobs.has(oldKey), true);
    assert.equal(h.events.some((e) => e.startsWith("delete:")), false);
    assert.equal(h.events.some((e) => e.startsWith("tx.tenant.update")), false);
  });
});

function billingHarness(opts: { maxBytes?: number; failPut?: boolean } = {}) {
  const events: string[] = [];
  const blobs = new Map<string, Buffer>();
  let gauge = 0;
  let inTx = false;
  let transactionCount = 0;
  const tx = {
    tenant: {
      update: async (args: { where: { id: string }; data: { storageBytesUsed: { increment: bigint } } }) => {
        assert.equal(inTx, true, "the storage gauge must be adjusted through the transaction client");
        events.push("tx.tenant.update");
        gauge += Number(args.data.storageBytesUsed.increment);
        return { storageBytesUsed: BigInt(gauge) };
      },
    },
  };
  const prisma = {
    tenant: {
      update: async () => {
        throw new Error("tenant.update must not run on the non-transactional client");
      },
    },
    $transaction: async <T>(cb: (txClient: typeof tx) => Promise<T>): Promise<T> => {
      transactionCount += 1;
      events.push("tx.begin");
      inTx = true;
      try {
        return await cb(tx);
      } finally {
        inTx = false;
        events.push("tx.end");
      }
    },
  };
  const uploads = {
    put: async (bucket: string, key: string, body: Buffer, mime: string) => {
      events.push(`put:${bucket}:${key}:${mime}`);
      if (opts.failPut) throw new Error("blob put failed");
      blobs.set(key, body);
    },
  };
  const checks: { tenantId: string; bytes: number; usedTx: boolean }[] = [];
  const freeForever = {
    assertCanStoreBytes: async (tenantId: string, bytes: number, o?: { tx?: unknown }) => {
      events.push(`quota.check:${tenantId}:${bytes}:${o?.tx === tx ? "tx" : o?.tx ? "other-tx" : "no-tx"}`);
      assert.equal(o?.tx, tx, "assertCanStoreBytes must receive the transaction client");
      checks.push({ tenantId, bytes, usedTx: o?.tx === tx });
      if (opts.maxBytes !== undefined && gauge + bytes > opts.maxBytes) throw new Error("FreeForeverLimitException:storage_mb");
    },
  };
  const controller = new KiorlyBillingPaymentsController({} as never, {} as never, uploads as never, prisma as never, freeForever as never);
  return {
    controller,
    events,
    blobs,
    checks,
    get gauge() {
      return gauge;
    },
    get transactionCount() {
      return transactionCount;
    },
  };
}

describe("S02 atomic storage quota — billing payment proof", () => {
  const user = { tenantId: "t1" } as never;
  const proof = () => {
    const buffer = Buffer.from("%PDF-1.4\ninstapay transfer proof");
    return { buffer, size: buffer.length, mimetype: "application/pdf", originalname: "transfer proof (1).pdf" };
  };

  it("checks quota, puts the proof and adjusts the gauge inside one transaction and returns the same proofUploadKey", async () => {
    const h = billingHarness();
    const file = proof();
    const res = await h.controller.uploadProof(user, file as never);
    assert.equal(h.transactionCount, 1);

    const idx = (prefix: string) => h.events.findIndex((e) => e.startsWith(prefix));
    assert.equal(h.events[0], "tx.begin");
    assert.ok(idx(`quota.check:t1:${file.size}:tx`) > 0, "quota check runs inside the transaction with the tx client");
    assert.ok(idx("put:kiorly-payments:") > idx(`quota.check:t1:${file.size}:tx`), "blob put runs inside the transaction after the quota check");
    assert.ok(idx("tx.tenant.update") > idx("put:kiorly-payments:"), "gauge adjust runs inside the transaction after the put");
    assert.equal(h.events.at(-1), "tx.end");

    const putEvent = h.events.find((e) => e.startsWith("put:kiorly-payments:"))!;
    const relativePath = putEvent.slice("put:kiorly-payments:".length).replace(/:application\/pdf$/, "");
    assert.ok(relativePath.startsWith("t1/"), "proof stays stored per tenant");
    assert.match(relativePath, /^t1\/\d+-transfer_proof_1_\.pdf$/);
    assert.deepEqual(res, { proofUploadKey: `kiorly-payments/${relativePath}` });
    assert.deepEqual(h.checks, [{ tenantId: "t1", bytes: file.size, usedTx: true }]);
    assert.equal(h.gauge, file.size);
    assert.deepEqual(h.blobs.get(relativePath), file.buffer);
  });

  it("a quota refusal stores no proof and does not adjust the gauge", async () => {
    const file = proof();
    const h = billingHarness({ maxBytes: file.size - 1 });
    await assert.rejects(() => h.controller.uploadProof(user, file as never), /storage_mb/);
    assert.equal(h.transactionCount, 1);
    assert.equal(h.gauge, 0);
    assert.equal(h.events.some((e) => e.startsWith("put:")), false);
    assert.equal(h.events.some((e) => e.startsWith("tx.tenant.update")), false);
    assert.equal(h.blobs.size, 0);
    assert.equal(h.events.at(-1), "tx.end");
  });

  it("a failed blob put does not adjust the gauge", async () => {
    const file = proof();
    const h = billingHarness({ failPut: true });
    await assert.rejects(() => h.controller.uploadProof(user, file as never), /blob put failed/);
    assert.equal(h.transactionCount, 1);
    assert.equal(h.gauge, 0);
    assert.equal(h.events.some((e) => e.startsWith("tx.tenant.update")), false);
    assert.equal(h.events.at(-1), "tx.end");
  });

  it("rejects a non-PDF/image proof before opening a transaction", async () => {
    const h = billingHarness();
    const file = { buffer: Buffer.from("hello"), size: 5, mimetype: "text/plain", originalname: "notes.txt" };
    await assert.rejects(() => h.controller.uploadProof(user, file as never), /Proof must be PDF or image/);
    assert.equal(h.transactionCount, 0);
    assert.equal(h.gauge, 0);
    assert.equal(h.blobs.size, 0);
  });
});
