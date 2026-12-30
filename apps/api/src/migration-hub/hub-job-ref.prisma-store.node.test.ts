/**
 * Q-332 durable mapping store (stacked slice): `PrismaHubJobRefStore` fixture tests with a recording Prisma model fake.
 *
 * Covers the approved additive `MhHubJobRef` table semantics:
 *  - createPending → find → link → find → markRejected (statuses, Hub job id, seven stored fields only, Dates);
 *  - duplicate clinicJobId fails; link/markRejected on a missing ref fail; a duplicate hubJobId surfaces as an error;
 *  - the store selects/maps only the seven allowed columns (no job metadata, no PHI).
 * Synthetic ids only. No network, no database; the real scratch-DB proof is the migrate gate + scratch run reported separately.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PrismaHubJobRefStore } from "./hub-job-ref.prisma-store";

const ALLOWED_FIELDS = ["clinicJobId", "createdAt", "createdBy", "hubJobId", "status", "tenantId", "updatedAt"];

type Row = {
  clinicJobId: string;
  hubJobId: string | null;
  status: string;
  tenantId: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
};
type Select = Record<string, boolean> | undefined;

function fakePrisma(
  seed: Array<Partial<Row> & { clinicJobId: string }> = [],
  opts: { serializeDates?: boolean } = {},
) {
  const rows = new Map<string, Row>();
  const calls: Array<{ op: string; args: Record<string, unknown> }> = [];
  let clock = 0;
  const now = () => new Date(Date.UTC(2026, 11, 29, 6, 0, ++clock));
  for (const s of seed) {
    rows.set(s.clinicJobId, {
      hubJobId: null,
      status: "PENDING",
      tenantId: null,
      createdBy: "user_fixture_seed",
      createdAt: now(),
      updatedAt: now(),
      ...s,
    });
  }
  const project = (row: Row, select: Select): Row => {
    const full: Record<string, unknown> = { ...row };
    if (opts.serializeDates) {
      full.createdAt = row.createdAt.toISOString();
      full.updatedAt = row.updatedAt.toISOString();
    }
    if (!select) return full as unknown as Row;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(select)) if (select[k]) out[k] = full[k];
    return out as unknown as Row;
  };
  const unique = () => Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
  const mhHubJobRef = {
    async create(args: { data: Record<string, unknown>; select?: Select }): Promise<Row> {
      calls.push({ op: "create", args });
      const clinicJobId = String(args.data.clinicJobId);
      if (rows.has(clinicJobId)) throw unique();
      const t = now();
      const row: Row = {
        clinicJobId,
        hubJobId: null,
        status: String(args.data.status ?? "PENDING"),
        tenantId: (args.data.tenantId as string | null | undefined) ?? null,
        createdBy: String(args.data.createdBy),
        createdAt: t,
        updatedAt: t,
      };
      rows.set(clinicJobId, row);
      return project(row, args.select);
    },
    async update(args: { where: { clinicJobId: string }; data: Record<string, unknown>; select?: Select }): Promise<Row> {
      calls.push({ op: "update", args });
      const row = rows.get(args.where.clinicJobId);
      if (!row) throw Object.assign(new Error("Record to update not found"), { code: "P2025" });
      if (typeof args.data.hubJobId === "string") {
        for (const other of rows.values()) {
          if (other.clinicJobId !== row.clinicJobId && other.hubJobId === args.data.hubJobId) throw unique();
        }
      }
      const updated: Row = {
        ...row,
        ...(args.data as Partial<Row>),
        clinicJobId: row.clinicJobId,
        createdAt: row.createdAt,
        updatedAt: now(),
      };
      rows.set(row.clinicJobId, updated);
      return project(updated, args.select);
    },
    async findUnique(args: { where: { clinicJobId: string }; select?: Select }): Promise<Row | null> {
      calls.push({ op: "findUnique", args });
      const row = rows.get(args.where.clinicJobId);
      return row ? project(row, args.select) : null;
    },
    async findMany(args: { where: { status?: string; createdAt?: { lt?: Date } }; orderBy?: { createdAt?: "asc" | "desc" }; take?: number; select?: Select }): Promise<Row[]> {
      calls.push({ op: "findMany", args });
      let out = [...rows.values()].filter((r) => {
        if (args.where.status !== undefined && r.status !== args.where.status) return false;
        const lt = args.where.createdAt?.lt;
        if (lt instanceof Date && !(r.createdAt.getTime() < lt.getTime())) return false;
        return true;
      });
      out = out.sort((a, b) => (args.orderBy?.createdAt === "desc" ? b.createdAt.getTime() - a.createdAt.getTime() : a.createdAt.getTime() - b.createdAt.getTime()));
      if (typeof args.take === "number") out = out.slice(0, args.take);
      return out.map((r) => project(r, args.select));
    },
    async updateMany(args: { where: { clinicJobId?: { in?: string[] }; status?: string }; data: Record<string, unknown> }): Promise<{ count: number }> {
      calls.push({ op: "updateMany", args });
      const ids = args.where.clinicJobId?.in ?? [];
      let count = 0;
      for (const id of ids) {
        const row = rows.get(id);
        if (!row) continue;
        if (args.where.status !== undefined && row.status !== args.where.status) continue;
        rows.set(id, { ...row, ...(args.data as Partial<Row>), clinicJobId: row.clinicJobId, createdAt: row.createdAt, updatedAt: now() });
        count++;
      }
      return { count };
    },
  };
  return { prisma: { mhHubJobRef }, rows, calls };
}

function storeWith(fake: { prisma: unknown }) {
  return new PrismaHubJobRefStore(fake.prisma as never);
}

describe("Q-332 PrismaHubJobRefStore: durable PENDING → LINKED / REJECTED mapping", () => {
  it("createPending → find → link → find (LINKED + hubJobId) → markRejected; only seven fields; timestamps are Dates", async () => {
    const fake = fakePrisma();
    const store = storeWith(fake);

    const pending = await store.createPending({
      clinicJobId: "mhc_store_1",
      tenantId: "tenant_fixture",
      createdBy: "user_fixture_op",
    });
    assert.deepEqual(Object.keys(pending).sort(), ALLOWED_FIELDS);
    assert.equal(pending.clinicJobId, "mhc_store_1");
    assert.equal(pending.hubJobId, null);
    assert.equal(pending.status, "PENDING");
    assert.equal(pending.tenantId, "tenant_fixture");
    assert.equal(pending.createdBy, "user_fixture_op");
    assert.ok(pending.createdAt instanceof Date);
    assert.ok(pending.updatedAt instanceof Date);

    const foundPending = await store.find("mhc_store_1");
    assert.deepEqual(foundPending, pending);

    const linked = await store.link("mhc_store_1", "hub_job_A");
    assert.deepEqual(Object.keys(linked).sort(), ALLOWED_FIELDS);
    assert.equal(linked.status, "LINKED");
    assert.equal(linked.hubJobId, "hub_job_A");
    assert.equal(linked.clinicJobId, "mhc_store_1");
    assert.ok(linked.createdAt instanceof Date);
    assert.ok(linked.updatedAt instanceof Date);
    assert.ok(linked.updatedAt.getTime() >= linked.createdAt.getTime());

    const foundLinked = await store.find("mhc_store_1");
    assert.equal(foundLinked?.status, "LINKED");
    assert.equal(foundLinked?.hubJobId, "hub_job_A");

    const rejected = await store.markRejected("mhc_store_1");
    assert.equal(rejected.status, "REJECTED");
    assert.ok(rejected.updatedAt instanceof Date);
    const foundRejected = await store.find("mhc_store_1");
    assert.equal(foundRejected?.status, "REJECTED");

    assert.deepEqual(
      fake.calls.map((c) => c.op),
      ["create", "findUnique", "update", "findUnique", "update", "findUnique"],
    );
    // Only the seven allowed columns are requested from the database (no job fields, no PHI).
    for (const c of fake.calls) {
      const select = (c.args as { select?: Record<string, boolean> }).select;
      assert.ok(select, "the store passes an explicit column select");
      assert.deepEqual(Object.keys(select!).sort(), ALLOWED_FIELDS);
    }
    // The stored row itself carries only the seven fields.
    assert.deepEqual(Object.keys(fake.rows.get("mhc_store_1")!).sort(), ALLOWED_FIELDS);
  });

  it("allows a null tenantId (platform user without a tenant) and an unknown find returns null", async () => {
    const fake = fakePrisma();
    const store = storeWith(fake);
    const created = await store.createPending({ clinicJobId: "mhc_no_tenant", tenantId: null, createdBy: "user_platform" });
    assert.equal(created.tenantId, null);
    assert.equal(created.status, "PENDING");
    assert.equal(await store.find("mhc_missing"), null);
  });

  it("coerces stored timestamp strings to Dates when the client returns strings", async () => {
    const fake = fakePrisma([{ clinicJobId: "mhc_string_dates", status: "PENDING" }], { serializeDates: true });
    const store = storeWith(fake);
    const found = await store.find("mhc_string_dates");
    assert.ok(found);
    assert.ok(found.createdAt instanceof Date);
    assert.ok(found.updatedAt instanceof Date);
    assert.equal(found.createdAt.toISOString(), "2026-12-29T06:00:01.000Z");
  });

  it("duplicate createPending fails and leaves the original PENDING row unchanged", async () => {
    const fake = fakePrisma();
    const store = storeWith(fake);
    await store.createPending({ clinicJobId: "mhc_dup", tenantId: "tenant_fixture", createdBy: "user_fixture_op" });
    await assert.rejects(
      () => store.createPending({ clinicJobId: "mhc_dup", tenantId: "tenant_other", createdBy: "user_other" }),
      /hub_job_ref_exists/,
    );
    const row = await store.find("mhc_dup");
    assert.equal(row?.status, "PENDING");
    assert.equal(row?.tenantId, "tenant_fixture");
    assert.equal(row?.createdBy, "user_fixture_op");
    assert.equal(fake.rows.size, 1);
  });

  it("link/markRejected on a missing ref fail with hub_job_ref_not_found", async () => {
    const fake = fakePrisma();
    const store = storeWith(fake);
    await assert.rejects(() => store.link("mhc_missing", "hub_job_x"), /hub_job_ref_not_found/);
    await assert.rejects(() => store.markRejected("mhc_missing"), /hub_job_ref_not_found/);
    assert.equal(fake.rows.size, 0);
  });

  it("a duplicate hubJobId surfaces as an error and leaves the conflicting ref PENDING", async () => {
    const fake = fakePrisma();
    const store = storeWith(fake);
    await store.createPending({ clinicJobId: "mhc_first", tenantId: "tenant_fixture", createdBy: "user_fixture_op" });
    await store.createPending({ clinicJobId: "mhc_second", tenantId: "tenant_fixture", createdBy: "user_fixture_op" });
    await store.link("mhc_first", "hub_job_taken");
    await assert.rejects(() => store.link("mhc_second", "hub_job_taken"), /hub_job_ref_hub_job_id_conflict/);
    const second = await store.find("mhc_second");
    assert.equal(second?.status, "PENDING");
    assert.equal(second?.hubJobId, null);
    assert.equal((await store.find("mhc_first"))?.hubJobId, "hub_job_taken");
  });

  it("rejects empty clinicJobId / hubJobId before touching the database", async () => {
    const fake = fakePrisma();
    const store = storeWith(fake);
    await assert.rejects(
      () => store.createPending({ clinicJobId: "   ", tenantId: "tenant_fixture", createdBy: "user_fixture_op" }),
      /hub_job_ref_clinic_job_id_required/,
    );
    await store.createPending({ clinicJobId: "mhc_empty_hub", tenantId: "tenant_fixture", createdBy: "user_fixture_op" });
    const before = fake.calls.length;
    await assert.rejects(() => store.link("mhc_empty_hub", "   "), /hub_job_ref_hub_job_id_required/);
    assert.equal(fake.calls.length, before);
  });

  it("refuses an unexpected stored status instead of passing it through", async () => {
    const fake = fakePrisma([{ clinicJobId: "mhc_bad_status", status: "CORRUPT" }]);
    const store = storeWith(fake);
    await assert.rejects(() => store.find("mhc_bad_status"), /hub_job_ref_status_invalid/);
  });
});

describe("Q-332 IR finding 4: PrismaHubJobRefStore.reapStalePending", () => {
  it("moves only PENDING rows older than the cutoff to REJECTED, bounded by limit, leaving recent PENDING and LINKED rows untouched", async () => {
    const old = new Date("2026-12-28T00:00:00.000Z");
    const recent = new Date("2026-12-29T05:00:00.000Z");
    const fake = fakePrisma([
      { clinicJobId: "mhc_old_1", status: "PENDING", createdAt: old, updatedAt: old },
      { clinicJobId: "mhc_old_2", status: "PENDING", createdAt: old, updatedAt: old },
      { clinicJobId: "mhc_recent", status: "PENDING", createdAt: recent, updatedAt: recent },
      { clinicJobId: "mhc_linked_old", status: "LINKED", hubJobId: "hub_job_L", createdAt: old, updatedAt: old },
      { clinicJobId: "mhc_rejected_old", status: "REJECTED", createdAt: old, updatedAt: old },
    ]);
    const store = storeWith(fake);
    const cutoff = new Date("2026-12-28T12:00:00.000Z");
    assert.equal(await store.reapStalePending(cutoff, 1), 1, "limit 1: one oldest PENDING row reaped");
    assert.equal(fake.rows.get("mhc_old_1")?.status, "REJECTED");
    assert.equal(fake.rows.get("mhc_old_2")?.status, "PENDING");
    assert.equal(await store.reapStalePending(cutoff, 10), 1, "second batch reaps the other old PENDING row");
    assert.equal(fake.rows.get("mhc_old_2")?.status, "REJECTED");
    assert.equal(fake.rows.get("mhc_recent")?.status, "PENDING");
    assert.equal(fake.rows.get("mhc_linked_old")?.status, "LINKED");
    assert.equal(fake.rows.get("mhc_linked_old")?.hubJobId, "hub_job_L");
    assert.equal(fake.rows.get("mhc_rejected_old")?.status, "REJECTED");
    assert.equal(await store.reapStalePending(cutoff, 10), 0, "idempotent: nothing left to reap");
    const findMany = fake.calls.filter((c) => c.op === "findMany");
    assert.equal(findMany[0]!.args.where && (findMany[0]!.args.where as Row).status, "PENDING");
    assert.deepEqual((findMany[0]!.args.where as Row).createdAt, { lt: cutoff });
    const updateMany = fake.calls.filter((c) => c.op === "updateMany");
    assert.deepEqual((updateMany[0]!.args.where as Row).status, "PENDING");
    assert.deepEqual((updateMany[0]!.args.data as Row).status, "REJECTED");
    await assert.rejects(() => store.reapStalePending(new Date("not a date")), /older_than_required/);
  });
});
