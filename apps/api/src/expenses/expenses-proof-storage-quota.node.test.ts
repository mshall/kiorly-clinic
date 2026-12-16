import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ExpensesService } from "./expenses.service";
import { FreeForeverLimitException, FreeForeverService } from "../free-forever/free-forever.service";

/**
 * S02: atomic storage quota accounting for expense proof uploads.
 *
 * The real ExpensesService, the real FreeForeverService.assertCanStoreBytes (advisory lock + gauge read
 * through the transaction) and the real adjustTenantStorageBytes helper run against an in-memory Prisma
 * fake. `$transaction` snapshots expenses + the tenant gauge and restores them when the callback throws,
 * so the assertions below describe the production paths rather than a re-implementation of the quota.
 */

const TENANT = "t1";
const CLINIC = "clinic-1";
const MB = 1024 * 1024;
const USER = {
  userId: "u1",
  tenantId: TENANT,
  email: "owner@example.com",
  role: "GROUP_ADMIN",
  isTenantOwner: true,
} as never;

type Row = Record<string, any>;

function proofOf(size: number, name = "receipt.pdf") {
  return { buffer: Buffer.alloc(size, 7), originalname: name, mimetype: "application/pdf", size };
}

function seededExpense(over: Row = {}): Row {
  return {
    id: "expense-1",
    tenantId: TENANT,
    clinicId: CLINIC,
    category: "RENT",
    vendorName: null,
    amount: 10,
    currency: "EGP",
    incurredAt: new Date("2027-01-05T00:00:00.000Z"),
    status: "PENDING",
    proofRelativePath: null,
    proofOriginalName: null,
    proofMimeType: null,
    proofSizeBytes: null,
    ...over,
  };
}

function harness(opts: { limitMb?: number; storageBytesUsed?: bigint; seed?: Row[] } = {}) {
  const state = {
    expenses: (opts.seed ?? []).map((e) => ({ ...e })),
    storageBytesUsed: opts.storageBytesUsed ?? 0n,
    locks: [] as string[],
    events: [] as string[],
    puts: [] as Row[],
    deletes: [] as string[],
    quotaChecks: [] as Row[],
    inTx: false,
    failExpenseUpdate: false,
  };
  const limitMb = opts.limitMb ?? 1;
  let currentTx: Row | null = null;
  const record = (name: string) => {
    state.events.push(`${state.inTx ? "tx" : "outside"}:${name}`);
  };
  const findExpense = (where: Row) =>
    state.expenses.find(
      (e) => (where?.id === undefined || e.id === where.id) && (where?.tenantId === undefined || e.tenantId === where.tenantId),
    );

  // Transaction client: same in-memory store, records the tenant advisory lock, gauge read and gauge write.
  const tx: Row = {
    $executeRaw: async (_strings: TemplateStringsArray, ...values: unknown[]) => {
      state.locks.push(String(values[0]));
      record("quota.lock");
      return 0;
    },
    expense: {
      create: async ({ data }: Row) => {
        const row: Row = {
          id: `expense-${state.expenses.length + 1}`,
          proofRelativePath: null,
          proofOriginalName: null,
          proofMimeType: null,
          proofSizeBytes: null,
          ...data,
        };
        state.expenses.push(row);
        record("expense.create");
        return { ...row };
      },
      findFirst: async ({ where, select }: Row) => {
        record("expense.findFirst");
        const row = findExpense(where);
        if (!row) return null;
        if (!select) return { ...row };
        const out: Row = {};
        for (const [key, on] of Object.entries(select)) if (on) out[key] = row[key];
        return out;
      },
      update: async ({ where, data }: Row) => {
        record("expense.update");
        if (state.failExpenseUpdate) throw new Error("simulated expense write failure");
        const row = findExpense(where);
        if (!row) throw new Error("expense not found");
        Object.assign(row, data);
        return { ...row };
      },
    },
    tenant: {
      findFirst: async ({ where }: Row) => {
        record("tenant.findFirst");
        return where.id === TENANT ? { storageBytesUsed: state.storageBytesUsed } : null;
      },
      update: async ({ where, data }: Row) => {
        record("tenant.increment");
        if (where.id !== TENANT) throw new Error("unknown tenant");
        const inc = data?.storageBytesUsed?.increment;
        if (inc === undefined) throw new Error("unexpected tenant update");
        state.storageBytesUsed += BigInt(inc);
        return { id: TENANT, storageBytesUsed: state.storageBytesUsed };
      },
    },
  };

  const main: Row = {
    freeForeverEnrolment: { findUnique: async () => ({ status: "ACTIVE" }) },
    clinic: {
      findFirst: async ({ where }: Row) =>
        where.id === CLINIC && where.tenantId === TENANT ? { id: CLINIC, tenantId: TENANT, defaultCurrency: "EGP" } : null,
    },
    expense: {
      findFirst: async ({ where }: Row) => {
        const row = findExpense(where);
        return row ? { ...row } : null;
      },
      update: async ({ where, data }: Row) => {
        record("expense.update.outer");
        const row = findExpense(where);
        if (!row) throw new Error("expense not found");
        Object.assign(row, data);
        return { ...row };
      },
    },
    tenant: {
      findFirst: async () => ({ storageBytesUsed: state.storageBytesUsed }),
      update: async () => {
        record("tenant.update.outer");
        throw new Error("storage gauge must be adjusted through the transaction client");
      },
    },
    $transaction: async (fn: (client: Row) => Promise<unknown>) => {
      record("transaction.begin");
      const snapshot = {
        expenses: state.expenses.map((e) => ({ ...e })),
        storageBytesUsed: state.storageBytesUsed,
      };
      state.inTx = true;
      currentTx = tx;
      try {
        return await fn(tx);
      } catch (err) {
        state.expenses = snapshot.expenses;
        state.storageBytesUsed = snapshot.storageBytesUsed;
        throw err;
      } finally {
        state.inTx = false;
        currentTx = null;
      }
    },
  };

  const uploads = {
    put: async (bucket: string, key: string, buf: Buffer, mime: string) => {
      record("uploads.put");
      state.puts.push({ bucket, key, size: buf.length, mime });
    },
    deleteObject: async (_bucket: string, key: string) => {
      record("uploads.delete");
      state.deletes.push(key);
    },
  };

  const freeForever = new FreeForeverService(
    main as never,
    { isEnabled: async () => true } as never,
    { getLimit: async () => limitMb } as never,
  );
  const realAssert = freeForever.assertCanStoreBytes.bind(freeForever);
  freeForever.assertCanStoreBytes = async (tenantId: string, bytes: number, o?: { tx?: unknown }) => {
    state.quotaChecks.push({
      tenantId,
      bytes,
      hasTx: Boolean(o?.tx),
      sameTx: o?.tx === currentTx,
      locksBefore: state.locks.length,
    });
    return realAssert(tenantId, bytes, o as never);
  };

  const svc = new ExpensesService(main as never, uploads as never, {} as never, freeForever);
  return { state, svc, uploads };
}

const createDto = (over: Row = {}) => ({
  clinicId: CLINIC,
  category: "RENT",
  amount: 12,
  currency: "EGP",
  incurredAt: "2027-01-05",
  ...over,
});

describe("S02 atomic expense-proof storage accounting", () => {
  it("create with proof: quota lock, gauge read, blob put, expense write and gauge increment all run inside one transaction", async () => {
    const { state, svc } = harness({ limitMb: 1, storageBytesUsed: 0n });
    const proof = proofOf(1000);
    const res = await svc.create(TENANT, createDto() as never, USER, proof);

    assert.equal(res.hasProof, true);
    assert.equal(res.proofOriginalName, "receipt.pdf");
    assert.equal(state.expenses.length, 1);
    const row = state.expenses[0]!;
    assert.equal(row.proofSizeBytes, 1000);
    assert.equal(row.proofMimeType, "application/pdf");
    assert.ok(row.proofRelativePath.startsWith(`${TENANT}/${row.id}/`));
    assert.ok(row.proofRelativePath.endsWith("-receipt.pdf"));
    assert.equal(state.storageBytesUsed, 1000n, "gauge incremented by the proof size");
    assert.deepEqual(state.locks, [`free-forever:${TENANT}`], "tenant advisory lock taken through the tx client");
    assert.deepEqual(state.quotaChecks, [{ tenantId: TENANT, bytes: 1000, hasTx: true, sameTx: true, locksBefore: 0 }]);
    assert.deepEqual(state.puts, [
      { bucket: "expenses", key: row.proofRelativePath, size: 1000, mime: "application/pdf" },
    ]);
    assert.deepEqual(state.deletes, []);
    assert.deepEqual(state.events, [
      "outside:transaction.begin",
      "tx:expense.create",
      "tx:quota.lock",
      "tx:tenant.findFirst",
      "tx:uploads.put",
      "tx:tenant.increment",
      "tx:expense.update",
    ]);
  });

  it("create with proof is refused at the cap: no expense row, no blob put and no gauge change survive the rollback", async () => {
    const before = BigInt(MB - 500);
    const { state, svc } = harness({ limitMb: 1, storageBytesUsed: before });
    await assert.rejects(svc.create(TENANT, createDto() as never, USER, proofOf(1000)), (err: unknown) => {
      assert.ok(err instanceof FreeForeverLimitException, "expected FreeForeverLimitException");
      assert.equal(err.getStatus(), 402);
      const body = err.getResponse() as Row;
      assert.equal(body.code, "FREE_FOREVER_LIMIT_REACHED");
      assert.equal(body.resource, "storage_mb");
      assert.equal(body.limit, 1);
      return true;
    });

    assert.equal(state.expenses.length, 0, "expense row rolled back");
    assert.equal(state.puts.length, 0, "blob is not put before the quota check passes");
    assert.equal(state.storageBytesUsed, before, "gauge untouched");
    assert.deepEqual(state.locks, [`free-forever:${TENANT}`]);
    assert.equal(state.quotaChecks.length, 1);
    assert.equal(state.quotaChecks[0]!.sameTx, true);
    assert.ok(state.events.includes("tx:expense.create"), "the create ran in the transaction before the guard");
    assert.ok(!state.events.includes("tx:uploads.put"));
    assert.ok(!state.events.includes("tx:tenant.increment"));
  });

  it("create succeeds when the proof lands exactly on the byte cap", async () => {
    const before = BigInt(MB - 1000);
    const { state, svc } = harness({ limitMb: 1, storageBytesUsed: before });
    await svc.create(TENANT, createDto() as never, USER, proofOf(1000));
    assert.equal(state.expenses.length, 1);
    assert.equal(state.storageBytesUsed, BigInt(MB));
    assert.equal(state.puts.length, 1);
  });

  it("create without a proof still creates the expense inside a transaction without touching quota or blobs", async () => {
    const { state, svc } = harness({ limitMb: 1, storageBytesUsed: 0n });
    const res = await svc.create(TENANT, createDto() as never, USER);
    assert.equal(res.hasProof, false);
    assert.equal(state.expenses.length, 1);
    assert.equal(state.storageBytesUsed, 0n);
    assert.deepEqual(state.locks, []);
    assert.equal(state.quotaChecks.length, 0);
    assert.equal(state.puts.length, 0);
    assert.deepEqual(state.events, ["outside:transaction.begin", "tx:expense.create"]);
  });

  it("update replacement reads the previous size through tx, bills only the delta and cleans up the old blob after commit", async () => {
    const oldPath = `${TENANT}/expense-1/old-receipt.pdf`;
    const { state, svc } = harness({
      limitMb: 1,
      storageBytesUsed: 5000n,
      seed: [
        seededExpense({
          proofRelativePath: oldPath,
          proofOriginalName: "old.pdf",
          proofMimeType: "application/pdf",
          proofSizeBytes: 5000,
        }),
      ],
    });

    const res = await svc.update(TENANT, "expense-1", { amount: 25 } as never, USER, proofOf(8000, "new-receipt.pdf"));
    assert.equal(res.amount, 25);
    assert.equal(res.hasProof, true);
    assert.equal(state.expenses.length, 1);
    const row = state.expenses[0]!;
    assert.equal(row.amount, 25);
    assert.equal(row.proofSizeBytes, 8000);
    assert.equal(row.proofOriginalName, "new-receipt.pdf");
    assert.notEqual(row.proofRelativePath, oldPath);
    assert.ok(row.proofRelativePath.startsWith(`${TENANT}/expense-1/`));
    assert.ok(row.proofRelativePath.endsWith("-new-receipt.pdf"));
    assert.equal(state.storageBytesUsed, 8000n, "only the 3000-byte delta was billed");
    assert.deepEqual(state.locks, [`free-forever:${TENANT}`]);
    assert.equal(state.quotaChecks.length, 1);
    assert.equal(state.quotaChecks[0]!.bytes, 3000);
    assert.equal(state.quotaChecks[0]!.hasTx, true);
    assert.equal(state.quotaChecks[0]!.sameTx, true);
    assert.equal(state.quotaChecks[0]!.locksBefore, 0);
    assert.deepEqual(state.events, [
      "outside:transaction.begin",
      "tx:expense.findFirst",
      "tx:quota.lock",
      "tx:tenant.findFirst",
      "tx:uploads.put",
      "tx:tenant.increment",
      "tx:expense.update",
      "outside:uploads.delete",
    ]);
    assert.deepEqual(state.deletes, [oldPath], "replaced blob cleaned up only after commit");
    assert.deepEqual(state.puts.map((p) => p.key), [row.proofRelativePath]);
  });

  it("update that shrinks the proof credits the gauge inside tx without a quota check and still cleans up the old blob", async () => {
    const oldPath = `${TENANT}/expense-1/old-receipt.pdf`;
    const { state, svc } = harness({
      limitMb: 1,
      storageBytesUsed: 5000n,
      seed: [
        seededExpense({
          proofRelativePath: oldPath,
          proofOriginalName: "old.pdf",
          proofMimeType: "application/pdf",
          proofSizeBytes: 5000,
        }),
      ],
    });

    await svc.update(TENANT, "expense-1", {} as never, USER, proofOf(2000, "smaller.pdf"));
    assert.equal(state.expenses[0]!.proofSizeBytes, 2000);
    assert.equal(state.storageBytesUsed, 2000n, "negative delta of -3000 credited");
    assert.equal(state.quotaChecks.length, 0, "no quota check for a shrinking replacement");
    assert.deepEqual(state.locks, []);
    assert.ok(state.events.includes("tx:uploads.put"));
    assert.ok(state.events.includes("tx:tenant.increment"));
    assert.ok(state.events.indexOf("tx:uploads.put") < state.events.indexOf("tx:tenant.increment"));
    assert.ok(state.events.indexOf("tx:tenant.increment") < state.events.indexOf("tx:expense.update"));
    assert.ok(state.events.indexOf("tx:expense.update") < state.events.indexOf("outside:uploads.delete"));
    assert.deepEqual(state.deletes, [oldPath]);
  });

  it("update rejected by the cap rolls back the new proof reference and gauge, leaving the old proof in place", async () => {
    const oldPath = `${TENANT}/expense-1/old-receipt.pdf`;
    const before = BigInt(MB - 500);
    const { state, svc } = harness({
      limitMb: 1,
      storageBytesUsed: before,
      seed: [
        seededExpense({
          proofRelativePath: oldPath,
          proofOriginalName: "old.pdf",
          proofMimeType: "application/pdf",
          proofSizeBytes: 5000,
        }),
      ],
    });

    await assert.rejects(
      svc.update(TENANT, "expense-1", { amount: 25 } as never, USER, proofOf(8000, "too-big.pdf")),
      FreeForeverLimitException,
    );
    assert.equal(state.expenses[0]!.amount, 10, "other expense edits rolled back too");
    assert.equal(state.expenses[0]!.proofSizeBytes, 5000);
    assert.equal(state.expenses[0]!.proofRelativePath, oldPath);
    assert.equal(state.storageBytesUsed, before, "gauge untouched");
    assert.equal(state.puts.length, 0, "no blob put when the quota guard rejects");
    assert.deepEqual(state.deletes, [], "old proof blob kept");
    assert.ok(!state.events.includes("tx:expense.update"));
    assert.equal(state.quotaChecks.length, 1);
    assert.equal(state.quotaChecks[0]!.bytes, 3000);
    assert.equal(state.quotaChecks[0]!.sameTx, true);
  });

  it("a failure writing the expense row after the blob put rolls the gauge back and keeps the old proof", async () => {
    const oldPath = `${TENANT}/expense-1/old-receipt.pdf`;
    const { state, svc } = harness({
      limitMb: 1,
      storageBytesUsed: 5000n,
      seed: [
        seededExpense({
          proofRelativePath: oldPath,
          proofOriginalName: "old.pdf",
          proofMimeType: "application/pdf",
          proofSizeBytes: 5000,
        }),
      ],
    });
    state.failExpenseUpdate = true;

    await assert.rejects(
      svc.update(TENANT, "expense-1", { amount: 25 } as never, USER, proofOf(8000, "new.pdf")),
      /simulated expense write failure/,
    );
    assert.equal(state.storageBytesUsed, 5000n, "gauge increment rolled back with the transaction");
    assert.equal(state.expenses[0]!.proofSizeBytes, 5000);
    assert.equal(state.expenses[0]!.proofRelativePath, oldPath);
    assert.equal(state.expenses[0]!.amount, 10);
    assert.deepEqual(state.deletes, [], "old blob is not deleted when the transaction rolls back");
    assert.equal(state.puts.length, 1, "the blob put ran inside the transaction before the write failed");
    assert.ok(state.events.indexOf("tx:uploads.put") < state.events.indexOf("tx:tenant.increment"));
    assert.ok(state.events.indexOf("tx:tenant.increment") < state.events.indexOf("tx:expense.update"));
  });
});
