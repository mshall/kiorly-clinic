/**
 * Q-332 durable mapping (stacked slice): the real `MigrationHubService` delegate path with the real
 * `PrismaHubJobRefStore` over a recording Prisma fake (mhHubJobRef model delegate + generic model proxy).
 *
 * Proves:
 *  - flag ON: the ref row is PENDING before the Hub create call and LINKED with the Hub job id after; zero
 *    `mhMigrationJob` / `mhStageEvent` / `mhJobLink` / `mhAuthorization` / `mhReconciliationReport` writes; the only
 *    Clinic writes are `mhHubJobRef` (create + update) and the ADR-025 audit row;
 *  - Hub refusal: ref becomes REJECTED, zero job-domain writes;
 *  - OFF: the legacy path is unchanged and never touches `mhHubJobRef`;
 *  - a duplicate Hub job id surfaces as a store error (fail closed, ref stays PENDING);
 *  - flag ON without Hub config fails before any ref write.
 * Synthetic ids only; no network, no database. The wire contract is covered by hub-client/hub-job-client.node.test.ts.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { PrismaHubJobRefStore } from "./hub-job-ref.prisma-store";
import { MigrationHubService } from "./migration-hub.service";

const DELEGATE = "migration.hub.delegate";
const WRITE_OPS = new Set(["create", "update", "upsert", "delete", "createMany", "updateMany", "deleteMany"]);
const JOB_DOMAIN_MODELS = ["mhMigrationJob", "mhStageEvent", "mhJobLink", "mhAuthorization", "mhReconciliationReport"];
const ALLOWED_FIELDS = ["clinicJobId", "createdAt", "createdBy", "hubJobId", "status", "tenantId", "updatedAt"];

const operator: JwtUser = {
  userId: "user_fixture_op",
  tenantId: "tenant_fixture",
  email: "op@fixture.invalid",
  role: UserRole.GROUP_ADMIN,
};
const INPUT = {
  organizationName: "Fixture Clinic Org",
  vertical: "PHARMACY",
  sourceKind: "CSV",
  switchProjectId: "switch_fixture",
};

type RefRow = {
  clinicJobId: string;
  hubJobId: string | null;
  status: string;
  tenantId: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
};
type DbCall = { seq: number; model: string; op: string; args: Record<string, unknown> };
type Select = Record<string, boolean> | undefined;

function fakePrisma() {
  const rows = new Map<string, RefRow>();
  const calls: DbCall[] = [];
  let seq = 0;
  let n = 0;
  let clock = 0;
  const now = () => new Date(Date.UTC(2026, 11, 29, 6, 0, ++clock));
  const record = (model: string, op: string, args: Record<string, unknown>) => {
    calls.push({ seq: ++seq, model, op, args });
  };
  const project = (row: RefRow, select: Select): RefRow => {
    const full: Record<string, unknown> = { ...row };
    if (!select) return full as unknown as RefRow;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(select)) if (select[k]) out[k] = full[k];
    return out as unknown as RefRow;
  };
  const unique = () => Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
  const mhHubJobRef = {
    async create(args: { data: Record<string, unknown>; select?: Select }): Promise<RefRow> {
      record("mhHubJobRef", "create", args);
      const clinicJobId = String(args.data.clinicJobId);
      if (rows.has(clinicJobId)) throw unique();
      const t = now();
      const row: RefRow = {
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
    async update(args: { where: { clinicJobId: string }; data: Record<string, unknown>; select?: Select }): Promise<RefRow> {
      record("mhHubJobRef", "update", args);
      const row = rows.get(args.where.clinicJobId);
      if (!row) throw Object.assign(new Error("Record to update not found"), { code: "P2025" });
      if (typeof args.data.hubJobId === "string") {
        for (const other of rows.values()) {
          if (other.clinicJobId !== row.clinicJobId && other.hubJobId === args.data.hubJobId) throw unique();
        }
      }
      const updated: RefRow = {
        ...row,
        ...(args.data as Partial<RefRow>),
        clinicJobId: row.clinicJobId,
        createdAt: row.createdAt,
        updatedAt: now(),
      };
      rows.set(row.clinicJobId, updated);
      return project(updated, args.select);
    },
    async findUnique(args: { where: { clinicJobId: string }; select?: Select }): Promise<RefRow | null> {
      record("mhHubJobRef", "findUnique", args);
      const row = rows.get(args.where.clinicJobId);
      return row ? project(row, args.select) : null;
    },
  };
  const generic = (name: string) =>
    new Proxy(
      {},
      {
        get: (_t, op: string) => async (args: Record<string, unknown> = {}) => {
          record(name, op, args);
          if (name === "bgSwitchProject" && op === "findUnique") {
            return { id: "switch_fixture", createdBy: operator.userId, tenantId: operator.tenantId };
          }
          if (op === "create") return { id: `${name}_${++n}`, ...((args.data as Record<string, unknown>) ?? {}) };
          if (op === "update") return { id: `${name}_${n}`, ...((args.data as Record<string, unknown>) ?? {}) };
          if (op === "findMany") return [];
          if (op === "count") return 0;
          return null;
        },
      },
    );
  const prisma = new Proxy({}, { get: (_t, name: string) => (name === "mhHubJobRef" ? mhHubJobRef : generic(name)) });
  const writes = () => calls.filter((c) => WRITE_OPS.has(c.op));
  const jobWrites = () => writes().filter((c) => JOB_DOMAIN_MODELS.includes(c.model));
  const snapshot = () => ({
    rows: [...rows.values()].map((r) => ({ ...r })),
    calls: calls.map((c) => ({ seq: c.seq, model: c.model, op: c.op })),
  });
  return {
    prisma,
    rows,
    calls,
    writes,
    jobWrites,
    snapshot,
    seed(row: Partial<RefRow> & { clinicJobId: string }) {
      rows.set(row.clinicJobId, {
        hubJobId: null,
        status: "PENDING",
        tenantId: operator.tenantId,
        createdBy: operator.userId,
        createdAt: now(),
        updatedAt: now(),
        ...row,
      });
    },
  };
}

function flags(keys: readonly string[]) {
  const set = new Set(keys);
  return {
    evaluate: async (_tenantId: string | null, key: string) => ({
      key,
      effective: set.has(key),
      source: "global",
      scope: "global",
    }),
  };
}

type HubReply =
  | { kind: "ok"; job: Record<string, unknown>; replayed?: boolean }
  | { kind: "rejected"; status: number; code: string };

type HubCall = { method: "POST" | "GET"; key: string; input?: Record<string, unknown> };

function scriptedHub(steps: HubReply[], onCreate?: (key: string, input: Record<string, unknown>) => void) {
  const calls: HubCall[] = [];
  let i = 0;
  return {
    calls,
    client: {
      residencyCell: "fixture-cell",
      async createJob(input: Record<string, unknown>, key: string): Promise<HubReply> {
        calls.push({ method: "POST", key, input });
        onCreate?.(key, input);
        return steps[i++] ?? { kind: "rejected", status: 500, code: "UNEXPECTED" };
      },
      async getJobByKey(key: string): Promise<HubReply> {
        calls.push({ method: "GET", key });
        return steps[i++] ?? { kind: "rejected", status: 500, code: "UNEXPECTED" };
      },
    },
  };
}

function serviceWith(db: ReturnType<typeof fakePrisma>, flagSvc: unknown, hub: unknown, store: PrismaHubJobRefStore) {
  return new MigrationHubService(db.prisma as never, flagSvc as never, hub as never, store);
}

function httpError(e: unknown): { status: number; body: Record<string, unknown> } {
  assert.ok(e && typeof e === "object" && "getStatus" in e && "getResponse" in e, "expected an HttpException");
  const err = e as { getStatus(): number; getResponse(): Record<string, unknown> };
  return { status: err.getStatus(), body: err.getResponse() };
}

describe("Q-332 delegate path with the durable PrismaHubJobRefStore (stacked slice)", () => {
  it("flag ON: ref is PENDING before the Hub call and LINKED after; zero Clinic job-domain writes", async () => {
    const db = fakePrisma();
    const store = new PrismaHubJobRefStore(db.prisma as never);
    let atHub: ReturnType<typeof db.snapshot> | null = null;
    const hub = scriptedHub([{ kind: "ok", job: { id: "hub_job_A" } }], () => {
      atHub = db.snapshot();
    });
    const res = (await serviceWith(db, flags([DELEGATE]), hub.client, store).createJob(operator, INPUT)) as unknown as Record<
      string,
      unknown
    >;

    assert.equal(hub.calls.length, 1);
    const clinicJobId = hub.calls[0]!.key;
    assert.ok(atHub, "Hub create was called");
    const snap = atHub as ReturnType<typeof db.snapshot>;
    assert.equal(snap.rows.length, 1, "exactly one ref row exists at Hub-call time");
    assert.equal(snap.rows[0]!.clinicJobId, clinicJobId);
    assert.equal(snap.rows[0]!.status, "PENDING", "ref is written PENDING before the Hub call");
    assert.equal(snap.rows[0]!.hubJobId, null);
    assert.ok(
      snap.calls.some((c) => c.model === "mhHubJobRef" && c.op === "create"),
      "mhHubJobRef.create happened before the Hub call",
    );
    assert.deepEqual(
      snap.calls.filter((c) => JOB_DOMAIN_MODELS.includes(c.model)),
      [],
      "no Clinic job-domain write before the Hub call",
    );

    const ref = await store.find(clinicJobId);
    assert.equal(ref?.status, "LINKED");
    assert.equal(ref?.hubJobId, "hub_job_A");
    assert.equal(ref?.clinicJobId, clinicJobId);
    assert.deepEqual(Object.keys(db.rows.get(clinicJobId)!).sort(), ALLOWED_FIELDS);

    assert.deepEqual(db.jobWrites(), [], "zero mhMigrationJob/mhStageEvent/mhJobLink/... writes when delegate is ON");
    assert.deepEqual(
      db.writes().map((c) => `${c.model}.${c.op}`),
      ["mhHubJobRef.create", "mhHubJobRef.update", "mhAuditEvent.create"],
      "the only Clinic writes on the delegated create path: ref create + ref link update + ADR-025 audit",
    );
    assert.equal(res.delegated, true);
    assert.equal(res.hubJobId, "hub_job_A");
    assert.equal(res.clinicJobId, clinicJobId);
  });

  it("flag ON: Hub refusal marks the ref REJECTED and writes zero Clinic job-domain rows", async () => {
    const db = fakePrisma();
    const store = new PrismaHubJobRefStore(db.prisma as never);
    let atHub: ReturnType<typeof db.snapshot> | null = null;
    const hub = scriptedHub([{ kind: "rejected", status: 409, code: "IDEMPOTENCY_KEY_REUSED" }], () => {
      atHub = db.snapshot();
    });
    await assert.rejects(
      () => serviceWith(db, flags([DELEGATE]), hub.client, store).createJob(operator, INPUT),
      (e: unknown) => {
        const { status, body } = httpError(e);
        assert.equal(status, 409);
        assert.equal(body.code, "MIGRATION_HUB_IDEMPOTENCY_KEY_REUSED");
        return true;
      },
    );
    const clinicJobId = hub.calls[0]!.key;
    assert.equal((atHub as ReturnType<typeof db.snapshot> | null)?.rows[0]?.status, "PENDING");
    const ref = await store.find(clinicJobId);
    assert.equal(ref?.status, "REJECTED");
    assert.equal(ref?.hubJobId, null);
    assert.deepEqual(db.jobWrites(), []);
    assert.deepEqual(
      db.writes().map((c) => `${c.model}.${c.op}`),
      ["mhHubJobRef.create", "mhHubJobRef.update", "mhAuditEvent.create"],
    );
    const audit = db.writes().find((c) => c.model === "mhAuditEvent")!;
    assert.equal((audit.args as { data: Record<string, unknown> }).data.action, "DELEGATE_CREATE_JOB_REFUSED");
  });

  it("flag OFF with the Prisma store injected: legacy path unchanged, mhHubJobRef never touched", async () => {
    const db = fakePrisma();
    const store = new PrismaHubJobRefStore(db.prisma as never);
    const hub = scriptedHub([{ kind: "ok", job: { id: "hub_job_should_not_be_used" } }]);
    const job = (await serviceWith(db, flags([]), hub.client, store).createJob(operator, INPUT)) as unknown as Record<
      string,
      unknown
    >;
    assert.equal(hub.calls.length, 0);
    assert.equal(db.calls.some((c) => c.model === "mhHubJobRef"), false, "OFF never reads or writes MhHubJobRef");
    assert.deepEqual(
      db.writes().map((c) => `${c.model}.${c.op}`),
      ["mhMigrationJob.create", "mhStageEvent.create", "mhAuditEvent.create", "mhJobLink.create"],
    );
    assert.equal(job.stage, "REQUESTED");
    assert.equal(job.organizationName, "Fixture Clinic Org");
  });

  it("flag ON: a duplicate Hub job id surfaces as an error and the new ref stays PENDING (fail closed)", async () => {
    const db = fakePrisma();
    db.seed({ clinicJobId: "mhc_existing", hubJobId: "hub_job_A", status: "LINKED" });
    const store = new PrismaHubJobRefStore(db.prisma as never);
    const hub = scriptedHub([{ kind: "ok", job: { id: "hub_job_A" } }]);
    await assert.rejects(
      () => serviceWith(db, flags([DELEGATE]), hub.client, store).createJob(operator, INPUT),
      /hub_job_ref_hub_job_id_conflict/,
    );
    const newKey = hub.calls[0]!.key;
    assert.notEqual(newKey, "mhc_existing");
    const newRef = await store.find(newKey);
    assert.equal(newRef?.status, "PENDING", "the failed link leaves the new ref PENDING rather than overwriting");
    assert.equal(newRef?.hubJobId, null);
    assert.equal((await store.find("mhc_existing"))?.hubJobId, "hub_job_A");
    assert.deepEqual(db.jobWrites(), []);
  });

  it("flag ON without Hub config fails before writing any ref row", async () => {
    const db = fakePrisma();
    const store = new PrismaHubJobRefStore(db.prisma as never);
    await assert.rejects(
      () => serviceWith(db, flags([DELEGATE]), null, store).createJob(operator, INPUT),
      (e: unknown) => {
        const { status, body } = httpError(e);
        assert.equal(status, 503);
        assert.equal(body.code, "MIGRATION_HUB_NOT_CONFIGURED");
        return true;
      },
    );
    assert.equal(
      db.calls.some((c) => c.model === "mhHubJobRef"),
      false,
      "no ref row is read or written when the Hub client is missing",
    );
    assert.deepEqual(db.writes(), [], "no Clinic write at all when the Hub client is missing");
  });
});
