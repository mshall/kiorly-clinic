import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { VerificationStatus } from "@prisma/client";
import { ClinicianVerificationService } from "./clinician-verification.service";
import { HrService } from "../hr/hr.service";

/**
 * S02 atomic storage quota wiring for the verification and HR ID-document uploads.
 * These tests drive the real service methods against an in-memory transaction double:
 * the quota check, blob put, row update and tenant gauge increment must all use the
 * same `tx`, and the previous document size must be read through that transaction.
 */

type QuotaCall = { tenantId: string; bytes: number; tx: unknown };

const TENANT = "tenant-1";
const CLINICIAN = { userId: "clinician-1", tenantId: TENANT } as never;
const VIEWER = { userId: "hr-viewer-1", tenantId: TENANT } as never;

function makeBaseTx(calls: string[], state: { inTx: boolean }) {
  return {
    $executeRaw: async (..._args: unknown[]) => {
      calls.push("lock");
      assert.equal(state.inTx, true);
      return 0;
    },
  };
}

function makeGauge(calls: string[], state: { inTx: boolean }, increments: number[]) {
  return {
    update: async (args: { data: { storageBytesUsed: { increment: bigint } } }) => {
      calls.push("tx.gauge");
      assert.equal(state.inTx, true);
      increments.push(Number(args.data.storageBytesUsed.increment));
      return {};
    },
  };
}

function makeClinicianHarness(options: { previous?: unknown[]; size: number; failQuota?: boolean; status?: VerificationStatus }) {
  const calls: string[] = [];
  const state = { inTx: false, putWhileInTx: false };
  const quotaCalls: QuotaCall[] = [];
  const gaugeIncrements: number[] = [];
  let updatedData: { documentKeys?: Array<Record<string, unknown>> } | null = null;
  const row: Record<string, unknown> = {
    id: "ver-1",
    userId: "clinician-1",
    tenantId: TENANT,
    status: options.status ?? VerificationStatus.VERIFIED,
    documentKeys: options.previous ?? [],
    updatedAt: new Date(),
  };

  const tx = {
    ...makeBaseTx(calls, state),
    clinicianVerification: {
      findUniqueOrThrow: async () => {
        calls.push("tx.findUniqueOrThrow");
        assert.equal(state.inTx, true);
        return row;
      },
      update: async (args: { data: { documentKeys: Array<Record<string, unknown>> } }) => {
        calls.push("tx.update");
        assert.equal(state.inTx, true);
        updatedData = args.data;
        return { ...row, ...args.data };
      },
    },
    tenant: makeGauge(calls, state, gaugeIncrements),
  };

  const prisma = {
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => {
      calls.push("$transaction");
      state.inTx = true;
      try {
        return await fn(tx);
      } finally {
        state.inTx = false;
      }
    },
    clinicianVerification: {
      findUniqueOrThrow: async () => {
        throw new Error("previous document size must be read through tx");
      },
      update: async () => {
        throw new Error("verification row must be updated through tx");
      },
    },
    tenant: {
      update: async () => {
        throw new Error("storage gauge must be adjusted through tx");
      },
    },
  };

  const uploads = {
    put: async () => {
      calls.push("put");
      state.putWhileInTx = state.inTx;
    },
  };
  const freeForever = {
    assertCanStoreBytes: async (tenantId: string, bytes: number, opts?: { tx?: unknown }) => {
      calls.push("assertCanStoreBytes");
      quotaCalls.push({ tenantId, bytes, tx: opts?.tx });
      if (options.failQuota) throw new Error("free forever storage limit reached");
    },
  };

  const svc = new ClinicianVerificationService(prisma as never, uploads as never, {} as never, undefined, undefined, freeForever as never);
  (svc as unknown as Record<string, unknown>).assertClinician = async () => ({
    profession: "PHYSICIAN",
    pack: {},
    tenantId: TENANT,
  });
  (svc as unknown as Record<string, unknown>).getOrCreateForUser = async () => ({ id: row.id });
  (svc as unknown as Record<string, unknown>).dtoFor = async (r: Record<string, unknown>) => r;

  return { svc, calls, state, tx, quotaCalls, gaugeIncrements, getUpdatedData: () => updatedData };
}

function makeHrHarness(options: { outerSize: number; txSize: number | null; size: number; failQuota?: boolean }) {
  const calls: string[] = [];
  const state = { inTx: false, putWhileInTx: false };
  const quotaCalls: QuotaCall[] = [];
  const gaugeIncrements: number[] = [];
  let updatedData: Record<string, unknown> | null = null;
  const employee = {
    id: "emp-1",
    tenantId: TENANT,
    clinicId: "clinic-1",
    userId: null as string | null,
    idDocSizeBytes: options.outerSize,
  };

  const tx = {
    ...makeBaseTx(calls, state),
    employee: {
      findFirst: async () => {
        calls.push("tx.employee.findFirst");
        assert.equal(state.inTx, true);
        return { idDocSizeBytes: options.txSize };
      },
      update: async (args: { data: Record<string, unknown> }) => {
        calls.push("tx.employee.update");
        assert.equal(state.inTx, true);
        updatedData = args.data;
        return { ...employee, ...args.data };
      },
    },
    tenant: makeGauge(calls, state, gaugeIncrements),
  };

  const prisma = {
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => {
      calls.push("$transaction");
      state.inTx = true;
      try {
        return await fn(tx);
      } finally {
        state.inTx = false;
      }
    },
    employee: {
      findFirst: async () => {
        calls.push("prisma.employee.findFirst");
        return employee;
      },
      update: async () => {
        throw new Error("employee row must be updated through tx");
      },
    },
    tenant: {
      update: async () => {
        throw new Error("storage gauge must be adjusted through tx");
      },
    },
  };

  const uploads = {
    put: async () => {
      calls.push("put");
      state.putWhileInTx = state.inTx;
    },
  };
  const freeForever = {
    assertCanStoreBytes: async (tenantId: string, bytes: number, opts?: { tx?: unknown }) => {
      calls.push("assertCanStoreBytes");
      quotaCalls.push({ tenantId, bytes, tx: opts?.tx });
      if (options.failQuota) throw new Error("free forever storage limit reached");
    },
  };

  const svc = new HrService(prisma as never, uploads as never, {} as never, freeForever as never);
  const anySvc = svc as unknown as Record<string, unknown>;
  anySvc.assertCanManageEmployees = async () => undefined;
  anySvc.assertEmployeeClinicAccess = async () => undefined;
  anySvc.assertCanEditEmployeeProfileLinkedUser = async () => undefined;
  anySvc.resolveOrgBaseCurrency = async () => "EGP";
  anySvc.mapEmployee = (r: Record<string, unknown>, currency: string) => ({ ...r, currency });

  return { svc, calls, state, tx, quotaCalls, gaugeIncrements, getUpdatedData: () => updatedData };
}

function assertOrder(calls: string[], expected: string[]) {
  let from = 0;
  for (const name of expected) {
    const at = calls.indexOf(name, from);
    assert.ok(at >= from, `expected ${name} after index ${from} in [${calls.join(", ")}]`);
    from = at + 1;
  }
}

describe("S02 atomic storage quota: verification documents", () => {
  it("reads the previous size via tx and runs check, put, update and gauge increment in one transaction", async () => {
    const previous = [
      {
        kind: "SYNDICATE_CARD",
        relativePath: `${TENANT}/clinician-1/old-syndicate.pdf`,
        originalFileName: "old-syndicate.pdf",
        mimeType: "application/pdf",
        uploadedAt: "2026-01-01T00:00:00.000Z",
        sizeBytes: 100,
      },
      {
        kind: "PROFILE_PHOTO",
        relativePath: `${TENANT}/clinician-1/photo.png`,
        originalFileName: "photo.png",
        mimeType: "image/png",
        uploadedAt: "2026-01-01T00:00:00.000Z",
        sizeBytes: 30,
      },
    ];
    const h = makeClinicianHarness({ previous, size: 150 });
    const result = (await h.svc.attachDocument(CLINICIAN, "SYNDICATE_CARD", {
      buffer: Buffer.alloc(150),
      mimetype: "application/pdf",
      originalname: "new-syndicate.pdf",
      size: 150,
    })) as unknown as { documentKeys: Array<Record<string, unknown>> };

    assertOrder(h.calls, ["$transaction", "lock", "tx.findUniqueOrThrow", "assertCanStoreBytes", "put", "tx.update", "tx.gauge"]);
    assert.equal(h.state.putWhileInTx, true);
    assert.equal(h.quotaCalls.length, 1);
    assert.deepEqual(h.quotaCalls[0], { tenantId: TENANT, bytes: 50, tx: h.tx });
    assert.deepEqual(h.gaugeIncrements, [50]);

    const stored = result.documentKeys;
    assert.equal(stored.length, 2);
    const card = stored.find((d) => d.kind === "SYNDICATE_CARD")!;
    assert.equal(card.sizeBytes, 150);
    assert.equal(card.originalFileName, "new-syndicate.pdf");
    assert.match(String(card.relativePath), /new-syndicate\.pdf$/);
    assert.ok(stored.find((d) => d.kind === "PROFILE_PHOTO"), "other document kinds stay untouched");
  });

  it("credits the gauge for a smaller replacement without a positive-delta quota check", async () => {
    const previous = [
      {
        kind: "SYNDICATE_CARD",
        relativePath: `${TENANT}/clinician-1/old.pdf`,
        originalFileName: "old.pdf",
        mimeType: "application/pdf",
        uploadedAt: "2026-01-01T00:00:00.000Z",
        sizeBytes: 200,
      },
    ];
    const h = makeClinicianHarness({ previous, size: 120 });
    await h.svc.attachDocument(CLINICIAN, "SYNDICATE_CARD", {
      buffer: Buffer.alloc(120),
      mimetype: "application/pdf",
      originalname: "smaller.pdf",
      size: 120,
    });

    assertOrder(h.calls, ["$transaction", "lock", "tx.findUniqueOrThrow", "put", "tx.update", "tx.gauge"]);
    assert.equal(h.quotaCalls.length, 0);
    assert.deepEqual(h.gaugeIncrements, [-80]);
    const card = h.getUpdatedData()!.documentKeys!.find((d) => d.kind === "SYNDICATE_CARD")!;
    assert.equal(card.sizeBytes, 120);
  });

  it("refuses an over-quota replacement before storing the blob, updating the row or billing", async () => {
    const h = makeClinicianHarness({ previous: [], size: 150, failQuota: true });
    await assert.rejects(
      () =>
        h.svc.attachDocument(CLINICIAN, "SYNDICATE_CARD", {
          buffer: Buffer.alloc(150),
          mimetype: "application/pdf",
          originalname: "too-big.pdf",
          size: 150,
        }),
      /free forever storage limit reached/,
    );

    assertOrder(h.calls, ["$transaction", "lock", "tx.findUniqueOrThrow", "assertCanStoreBytes"]);
    assert.ok(!h.calls.includes("put"), "blob must not be written when the quota check fails");
    assert.ok(!h.calls.includes("tx.update"), "verification row must not change when the quota check fails");
    assert.ok(!h.calls.includes("tx.gauge"), "gauge must not change when the quota check fails");
  });

  it("keeps the pending-review refusal inside the transaction", async () => {
    const h = makeClinicianHarness({ previous: [], size: 150, status: VerificationStatus.PENDING });
    await assert.rejects(
      () =>
        h.svc.attachDocument(CLINICIAN, "SYNDICATE_CARD", {
          buffer: Buffer.alloc(150),
          mimetype: "application/pdf",
          originalname: "pending.pdf",
          size: 150,
        }),
      /Cannot upload while pending review/,
    );
    assert.ok(!h.calls.includes("assertCanStoreBytes"));
    assert.ok(!h.calls.includes("put"));
    assert.ok(!h.calls.includes("tx.update"));
    assert.ok(!h.calls.includes("tx.gauge"));
  });
});

describe("S02 atomic storage quota: HR employee ID documents", () => {
  it("reads the previous size via tx (not the pre-check row) and runs check, put, update and gauge increment in one transaction", async () => {
    // The outer authorization read sees a stale size; the transaction's locked read is authoritative.
    const h = makeHrHarness({ outerSize: 0, txSize: 100, size: 160 });
    const result = (await h.svc.attachEmployeeIdDocument(TENANT, "emp-1", VIEWER, {
      buffer: Buffer.alloc(160),
      mimetype: "application/pdf",
      originalname: "id-doc.pdf",
      size: 160,
    })) as unknown as Record<string, unknown>;

    assertOrder(h.calls, ["prisma.employee.findFirst", "$transaction", "lock", "tx.employee.findFirst", "assertCanStoreBytes", "put", "tx.employee.update", "tx.gauge"]);
    assert.equal(h.state.putWhileInTx, true);
    assert.equal(h.quotaCalls.length, 1);
    assert.deepEqual(h.quotaCalls[0], { tenantId: TENANT, bytes: 60, tx: h.tx });
    assert.deepEqual(h.gaugeIncrements, [60]);
    assert.equal(result.idDocSizeBytes, 160);
    assert.match(String(result.idDocRelativePath), /id-doc\.pdf$/);
    assert.equal(result.currency, "EGP");
  });

  it("credits the gauge for a smaller replacement without a positive-delta quota check", async () => {
    const h = makeHrHarness({ outerSize: 500, txSize: 500, size: 200 });
    await h.svc.attachEmployeeIdDocument(TENANT, "emp-1", VIEWER, {
      buffer: Buffer.alloc(200),
      mimetype: "image/png",
      originalname: "smaller.png",
      size: 200,
    });

    assertOrder(h.calls, ["$transaction", "lock", "tx.employee.findFirst", "put", "tx.employee.update", "tx.gauge"]);
    assert.equal(h.quotaCalls.length, 0);
    assert.deepEqual(h.gaugeIncrements, [-300]);
    assert.equal(h.getUpdatedData()!.idDocSizeBytes, 200);
  });

  it("refuses an over-quota replacement before storing the blob, updating the row or billing", async () => {
    const h = makeHrHarness({ outerSize: 0, txSize: 0, size: 160, failQuota: true });
    await assert.rejects(
      () =>
        h.svc.attachEmployeeIdDocument(TENANT, "emp-1", VIEWER, {
          buffer: Buffer.alloc(160),
          mimetype: "application/pdf",
          originalname: "too-big.pdf",
          size: 160,
        }),
      /free forever storage limit reached/,
    );

    assertOrder(h.calls, ["$transaction", "lock", "tx.employee.findFirst", "assertCanStoreBytes"]);
    assert.ok(!h.calls.includes("put"), "blob must not be written when the quota check fails");
    assert.ok(!h.calls.includes("tx.employee.update"), "employee row must not change when the quota check fails");
    assert.ok(!h.calls.includes("tx.gauge"), "gauge must not change when the quota check fails");
  });
});
