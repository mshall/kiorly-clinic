/**
 * S02: invoice / prescription logo uploads must charge the tenant storage gauge atomically with the
 * clinic row update. The previous size is read through the transaction client, the quota check
 * receives that same tx, the blob put happens inside the transaction, and the gauge increments on
 * the tx; a failed transaction cleans up the newly uploaded blob and leaves the row/gauge untouched.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import { InvoicesService } from "./invoices.service";

const TENANT = "tenant-1";
const CLINIC = "clinic-1";
const VIEWER = {
  userId: "user-1",
  tenantId: TENANT,
  email: "admin@example.test",
  role: UserRole.GROUP_ADMIN,
  additionalRoles: [],
  isTenantOwner: true,
} as never;

type LogoKind = {
  label: string;
  method: "uploadClinicInvoiceLogo" | "uploadClinicPrescriptionLogo";
  sizeField: "invoiceLogoSizeBytes" | "prescriptionLogoSizeBytes";
  pathField: "invoiceLogoRelativePath" | "prescriptionLogoRelativePath";
  originalNameField: "invoiceLogoOriginalName" | "prescriptionLogoOriginalName";
  mimeField: "invoiceLogoMimeType" | "prescriptionLogoMimeType";
  resultKey: "hasInvoiceLogo" | "hasPrescriptionLogo";
  keyPattern: RegExp;
};

const KINDS: LogoKind[] = [
  {
    label: "invoice logo",
    method: "uploadClinicInvoiceLogo",
    sizeField: "invoiceLogoSizeBytes",
    pathField: "invoiceLogoRelativePath",
    originalNameField: "invoiceLogoOriginalName",
    mimeField: "invoiceLogoMimeType",
    resultKey: "hasInvoiceLogo",
    keyPattern: /^tenant-1\/clinic-1\/[0-9a-f-]{36}-logo\.png$/,
  },
  {
    label: "prescription logo",
    method: "uploadClinicPrescriptionLogo",
    sizeField: "prescriptionLogoSizeBytes",
    pathField: "prescriptionLogoRelativePath",
    originalNameField: "prescriptionLogoOriginalName",
    mimeField: "prescriptionLogoMimeType",
    resultKey: "hasPrescriptionLogo",
    keyPattern: /^tenant-1\/clinic-1\/rx-[0-9a-f-]{36}-logo\.png$/,
  },
];

type HarnessOptions = {
  /** Existing stored size for the logo being replaced; null/undefined = no previous logo. */
  prevSize?: number | null;
  fileSize: number;
  /** Throw this from the quota assertion (simulates the 250 MB cap being reached). */
  quotaError?: Error;
  /** Fail inside the transaction at this step. */
  failAt?: "row" | "gauge";
  /** Make blob cleanup itself fail (the original error must still surface). */
  cleanupError?: Error;
  /** Omit the optional FreeForeverService entirely. */
  noFreeForever?: boolean;
};

function makeHarness(kind: LogoKind, opts: HarnessOptions) {
  const events: string[] = [];
  const puts: { store: string; key: string; mime: string }[] = [];
  const deleted: { store: string; key: string }[] = [];
  const quotaCalls: { tenantId: string; bytes: number; tx?: unknown }[] = [];
  const rowUpdates: unknown[] = [];
  const gaugeUpdates: unknown[] = [];
  const stepError = new Error(`${opts.failAt} failed inside transaction`);

  const tx = {
    clinic: {
      findFirst: async (args: { where?: { id?: string; tenantId?: string }; select?: Record<string, boolean> }) => {
        events.push("prev:read");
        assert.deepEqual(args.where, { id: CLINIC, tenantId: TENANT });
        assert.deepEqual(args.select, { [kind.sizeField]: true });
        return opts.prevSize == null ? null : { [kind.sizeField]: opts.prevSize };
      },
      update: async (args: unknown) => {
        events.push("row:update");
        if (opts.failAt === "row") throw stepError;
        rowUpdates.push(args);
        return {};
      },
    },
    tenant: {
      update: async (args: unknown) => {
        events.push("gauge:update");
        if (opts.failAt === "gauge") throw stepError;
        gaugeUpdates.push(args);
        return {};
      },
    },
    $executeRaw: async () => {
      throw new Error("unexpected raw SQL from the invoice service");
    },
  };

  let transactionCount = 0;
  const base = {
    clinic: {
      // The only base-client read allowed is the access check, which selects only the clinic id.
      findFirst: async (args: { where?: unknown; select?: Record<string, boolean> }) => {
        if (args?.select?.id) return { id: CLINIC };
        throw new Error("previous logo size was read outside the transaction");
      },
      update: async () => {
        throw new Error("clinic row was updated outside the transaction");
      },
    },
    tenant: {
      update: async () => {
        throw new Error("storage gauge was adjusted outside the transaction");
      },
    },
    $transaction: async <T>(cb: (client: typeof tx) => Promise<T>): Promise<T> => {
      transactionCount += 1;
      events.push("tx:start");
      try {
        const out = await cb(tx);
        events.push("tx:commit");
        return out;
      } catch (e) {
        events.push("tx:rollback");
        throw e;
      }
    },
  };

  const uploads = {
    put: async (store: string, key: string, _buffer: Buffer, mime: string) => {
      events.push("blob:put");
      puts.push({ store, key, mime });
    },
    deleteObject: async (store: string, key: string) => {
      events.push("blob:delete");
      deleted.push({ store, key });
      if (opts.cleanupError) throw opts.cleanupError;
    },
    assertExists: async () => undefined,
    getReadStream: () => {
      throw new Error("not used");
    },
  };

  const freeForever = {
    assertCanStoreBytes: async (tenantId: string, bytes: number, o?: { tx?: unknown }) => {
      events.push(`quota:${bytes}`);
      quotaCalls.push({ tenantId, bytes, tx: o?.tx });
      if (opts.quotaError) throw opts.quotaError;
    },
  };

  const service = new InvoicesService(
    base as never,
    uploads as never,
    opts.noFreeForever ? undefined : (freeForever as never),
  );
  const file = {
    originalname: "logo.png",
    mimetype: "image/png",
    size: opts.fileSize,
    buffer: Buffer.alloc(1),
  } as Express.Multer.File;

  const upload = () => (service as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)[kind.method](
    TENANT,
    CLINIC,
    VIEWER,
    file,
  );

  return {
    events,
    puts,
    deleted,
    quotaCalls,
    rowUpdates,
    gaugeUpdates,
    tx,
    stepError,
    upload,
    transactionCount: () => transactionCount,
  };
}

for (const kind of KINDS) {
  describe(`S02 atomic storage quota: ${kind.label} upload`, () => {
    it("reads the previous size, checks quota, puts the blob, updates the row and adjusts the gauge in one transaction", async () => {
      const h = makeHarness(kind, { prevSize: 1000, fileSize: 4000 });
      const result = await h.upload();

      assert.deepEqual(result, { clinicId: CLINIC, [kind.resultKey]: true });
      assert.deepEqual(h.events, [
        "tx:start",
        "prev:read",
        "quota:3000",
        "blob:put",
        "row:update",
        "gauge:update",
        "tx:commit",
      ]);
      assert.equal(h.transactionCount(), 1);
      assert.deepEqual(h.quotaCalls, [{ tenantId: TENANT, bytes: 3000, tx: h.tx }]);

      assert.equal(h.puts.length, 1);
      const key = h.puts[0].key;
      assert.match(key, kind.keyPattern);
      assert.deepEqual(h.puts[0].store, "clinics");

      assert.deepEqual(h.rowUpdates, [
        {
          where: { id: CLINIC },
          data: {
            [kind.pathField]: key,
            [kind.originalNameField]: "logo.png",
            [kind.mimeField]: "image/png",
            [kind.sizeField]: 4000,
          },
        },
      ]);
      assert.deepEqual(h.gaugeUpdates, [
        { where: { id: TENANT }, data: { storageBytesUsed: { increment: 3000n } } },
      ]);
    });

    it("first upload (no previous logo) charges the full file size through the transaction", async () => {
      const h = makeHarness(kind, { prevSize: null, fileSize: 2048 });
      await h.upload();

      assert.deepEqual(h.quotaCalls, [{ tenantId: TENANT, bytes: 2048, tx: h.tx }]);
      assert.deepEqual(h.gaugeUpdates, [
        { where: { id: TENANT }, data: { storageBytesUsed: { increment: 2048n } } },
      ]);
    });

    it("a smaller replacement skips the quota assertion and credits only the negative delta", async () => {
      const h = makeHarness(kind, { prevSize: 5000, fileSize: 2000 });
      await h.upload();

      assert.deepEqual(h.events, [
        "tx:start",
        "prev:read",
        "blob:put",
        "row:update",
        "gauge:update",
        "tx:commit",
      ]);
      assert.equal(h.quotaCalls.length, 0, "shrinking does not consume quota");
      assert.deepEqual(h.gaugeUpdates, [
        { where: { id: TENANT }, data: { storageBytesUsed: { increment: -3000n } } },
      ]);
      assert.equal((h.rowUpdates[0] as { data: Record<string, unknown> }).data[kind.sizeField], 2000);
    });

    it("a same-size replacement skips both the quota assertion and the gauge adjustment", async () => {
      const h = makeHarness(kind, { prevSize: 4000, fileSize: 4000 });
      await h.upload();

      assert.deepEqual(h.events, ["tx:start", "prev:read", "blob:put", "row:update", "tx:commit"]);
      assert.equal(h.quotaCalls.length, 0);
      assert.equal(h.gaugeUpdates.length, 0);
      assert.equal(h.rowUpdates.length, 1);
    });

    it("a quota rejection aborts the transaction before any blob write, row update or gauge adjustment", async () => {
      const quotaError = new Error("FREE_FOREVER_LIMIT_REACHED");
      const h = makeHarness(kind, { prevSize: 1000, fileSize: 4000, quotaError });

      await assert.rejects(h.upload(), (e) => e === quotaError);

      assert.deepEqual(h.events, ["tx:start", "prev:read", "quota:3000", "tx:rollback", "blob:delete"]);
      assert.equal(h.quotaCalls.length, 1);
      assert.equal(h.quotaCalls[0].tx, h.tx);
      assert.equal(h.puts.length, 0, "no blob written after the quota refusal");
      assert.equal(h.rowUpdates.length, 0, "clinic row untouched after the quota refusal");
      assert.equal(h.gaugeUpdates.length, 0, "gauge untouched after the quota refusal");
    });

    for (const failAt of ["row", "gauge"] as const) {
      it(`cleans up the uploaded blob and rethrows when the ${failAt === "row" ? "row update" : "gauge adjustment"} fails`, async () => {
        const h = makeHarness(kind, { prevSize: 1000, fileSize: 4000, failAt });

        await assert.rejects(h.upload(), (e) => e === h.stepError);

        const key = h.puts[0].key;
        assert.match(key, kind.keyPattern);
        assert.deepEqual(h.deleted, [{ store: "clinics", key }]);
        assert.equal(h.events.at(-1), "blob:delete", "cleanup happens after the transaction rolls back");
        if (failAt === "row") {
          assert.equal(h.rowUpdates.length, 0);
          assert.equal(h.gaugeUpdates.length, 0);
        } else {
          assert.equal(h.rowUpdates.length, 1);
          assert.equal(h.gaugeUpdates.length, 0, "the gauge is not credited to the failed transaction");
        }
      });
    }

    it("still surfaces the transaction error when the blob cleanup itself fails", async () => {
      const h = makeHarness(kind, {
        prevSize: 1000,
        fileSize: 4000,
        failAt: "row",
        cleanupError: new Error("storage unavailable"),
      });

      await assert.rejects(h.upload(), (e) => e === h.stepError);
      assert.equal(h.deleted.length, 1);
    });

    it("without FreeForeverService the row update and gauge adjustment still run in one transaction", async () => {
      const h = makeHarness(kind, { prevSize: 1000, fileSize: 4000, noFreeForever: true });
      await h.upload();

      assert.deepEqual(h.events, [
        "tx:start",
        "prev:read",
        "blob:put",
        "row:update",
        "gauge:update",
        "tx:commit",
      ]);
      assert.equal(h.quotaCalls.length, 0);
    });
  });
}

describe("S02 atomic storage quota: upload validation is unchanged", () => {
  it("rejects a missing file before opening any transaction", async () => {
    let transactions = 0;
    const prisma = {
      clinic: { findFirst: async () => ({ id: CLINIC }) },
      $transaction: async () => {
        transactions += 1;
        return {};
      },
    };
    const service = new InvoicesService(prisma as never, {} as never, undefined);
    await assert.rejects(
      () => service.uploadClinicInvoiceLogo(TENANT, CLINIC, VIEWER, undefined),
      (e: Error) => e.message === "File is required",
    );
    assert.equal(transactions, 0);
  });

  it("rejects an unsupported MIME type before opening any transaction", async () => {
    let transactions = 0;
    const prisma = {
      clinic: { findFirst: async () => ({ id: CLINIC }) },
      $transaction: async () => {
        transactions += 1;
        return {};
      },
    };
    const service = new InvoicesService(prisma as never, {} as never, undefined);
    const file = {
      originalname: "logo.txt",
      mimetype: "text/plain",
      size: 10,
      buffer: Buffer.alloc(1),
    } as Express.Multer.File;
    await assert.rejects(
      () => service.uploadClinicInvoiceLogo(TENANT, CLINIC, VIEWER, file),
      (e: Error) => e.message === "Unsupported file type: text/plain",
    );
    assert.equal(transactions, 0);
  });
});
