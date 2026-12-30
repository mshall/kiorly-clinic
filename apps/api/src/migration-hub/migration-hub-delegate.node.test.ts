/**
 * Q-332 fixture test (Hub handover step 2): `migration.hub.delegate`.
 *
 *  - OFF (or no flags service / flag not registered): createJob writes exactly what it wrote before (legacy façade),
 *    the Hub is never called and no link is stored.
 *  - ON: createJob calls the Hub with Idempotency-Key = the Clinic job id, stores only the Hub job id (through the
 *    injected ref store) and performs ZERO Clinic job-domain writes (no MhMigrationJob / MhStageEvent / MhJobLink /
 *    MhAuthorization / MhReconciliationReport row). Only the ADR-025 audit row is written.
 *  - ON: a timeout / ambiguous failure re-reads by the SAME key and never mints a new key.
 *  - ON: a Hub refusal (409 IDEMPOTENCY_KEY_REUSED, 409 DUPLICATE_JOB mismatch, 403) fails closed with a typed error.
 *  - ON without Hub config or without the link store: fails closed, never falls back to a Clinic job write.
 *
 * Synthetic users, ids and metadata only. Recording Prisma fake; scripted Hub client (the real client wire is covered
 * by hub-client/hub-job-client.node.test.ts); in-memory ref-store fake. No network, no database, no flag flip.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { MigrationHubService } from "./migration-hub.service";

/** Not registered in the flag catalogue yet (Q-332 flag-default REQUEST pending); the service reads the constant. */
const DELEGATE = "migration.hub.delegate";
const WRITE_OPS = new Set(["create", "update", "upsert", "delete", "createMany", "updateMany", "deleteMany"]);
/** Every Mh* job-domain model except the always-on ADR-025 audit helper. */
const JOB_DOMAIN_MODELS = [
  "mhMigrationJob",
  "mhStageEvent",
  "mhJobLink",
  "mhAuthorization",
  "mhReconciliationReport",
  "mhMappingTemplate",
  "mhConnectorPackage",
  "mhHistoricalArchiveItem",
  "mhPortabilityExportJob",
];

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

type Call = { model: string; op: string; args: Record<string, unknown> };

function recordingPrisma() {
  const calls: Call[] = [];
  let n = 0;
  const model = (name: string) =>
    new Proxy(
      {},
      {
        get: (_t, op: string) => async (args: Record<string, unknown> = {}) => {
          calls.push({ model: name, op, args });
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
  const prisma = new Proxy({}, { get: (_t, name: string) => model(name) });
  const writes = () => calls.filter((c) => WRITE_OPS.has(c.op));
  const jobWrites = () => writes().filter((c) => JOB_DOMAIN_MODELS.includes(c.model));
  return { prisma, calls, writes, jobWrites };
}

function flags(keys: readonly string[]) {
  const seen: Array<{ tenantId: string | null; key: string }> = [];
  const set = new Set(keys);
  return {
    seen,
    svc: {
      evaluate: async (tenantId: string | null, key: string) => {
        seen.push({ tenantId, key });
        return { key, effective: set.has(key), source: "global", scope: "global" };
      },
    },
  };
}

type HubReply =
  | { kind: "ok"; job: Record<string, unknown>; replayed?: boolean }
  | { kind: "not_found" }
  | { kind: "rejected"; status: number; code: string }
  | { kind: "unavailable"; reason: "timeout" | "network" | "server"; status?: number };

type ScriptStep = HubReply | ((key: string) => HubReply);

type HubCall = { method: "POST" | "GET"; key: string; input?: Record<string, unknown> };

function scriptedHub(steps: ScriptStep[], residencyCell = "fixture-cell") {
  const calls: HubCall[] = [];
  let i = 0;
  const next = (key: string): HubReply => {
    const step = steps[i++];
    if (step === undefined) return { kind: "unavailable", reason: "timeout" };
    return typeof step === "function" ? step(key) : step;
  };
  return {
    calls,
    client: {
      residencyCell,
      async createJob(input: Record<string, unknown>, key: string): Promise<HubReply> {
        calls.push({ method: "POST", key, input });
        return next(key);
      },
      async getJobByKey(key: string): Promise<HubReply> {
        calls.push({ method: "GET", key });
        return next(key);
      },
    },
  };
}

type Ref = {
  clinicJobId: string;
  hubJobId: string | null;
  status: "PENDING" | "LINKED" | "REJECTED";
  tenantId: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
};

function refStore() {
  const refs = new Map<string, Ref>();
  const calls: string[] = [];
  const now = () => new Date("2026-12-29T06:00:00.000Z");
  return {
    refs,
    calls,
    async createPending(input: { clinicJobId: string; tenantId: string | null; createdBy: string }): Promise<Ref> {
      calls.push(`createPending:${input.clinicJobId}`);
      if (refs.has(input.clinicJobId)) throw new Error("hub_job_ref_exists");
      const ref: Ref = {
        clinicJobId: input.clinicJobId,
        hubJobId: null,
        status: "PENDING",
        tenantId: input.tenantId,
        createdBy: input.createdBy,
        createdAt: now(),
        updatedAt: now(),
      };
      refs.set(input.clinicJobId, ref);
      return ref;
    },
    async link(clinicJobId: string, hubJobId: string): Promise<Ref> {
      calls.push(`link:${clinicJobId}`);
      const ref = refs.get(clinicJobId);
      if (!ref) throw new Error("hub_job_ref_not_found");
      ref.hubJobId = hubJobId;
      ref.status = "LINKED";
      ref.updatedAt = now();
      return ref;
    },
    async markRejected(clinicJobId: string): Promise<Ref> {
      calls.push(`markRejected:${clinicJobId}`);
      const ref = refs.get(clinicJobId);
      if (!ref) throw new Error("hub_job_ref_not_found");
      ref.status = "REJECTED";
      ref.updatedAt = now();
      return ref;
    },
    async find(clinicJobId: string): Promise<Ref | null> {
      return refs.get(clinicJobId) ?? null;
    },
    async reapStalePending(olderThan: Date, limit = 100): Promise<number> {
      let reaped = 0;
      for (const ref of refs.values()) {
        if (reaped >= limit) break;
        if (ref.status !== "PENDING" || ref.createdAt.getTime() >= olderThan.getTime()) continue;
        ref.status = "REJECTED";
        ref.updatedAt = now();
        reaped++;
      }
      return reaped;
    },
  };
}

function svc(prisma: unknown, flagSvc?: unknown, hub?: unknown, store?: unknown) {
  return new (MigrationHubService as unknown as new (...args: unknown[]) => MigrationHubService)(
    prisma,
    flagSvc,
    hub,
    store,
  );
}

function httpError(e: unknown): { status: number; body: Record<string, unknown> } {
  assert.ok(e && typeof e === "object" && "getStatus" in e && "getResponse" in e, "expected an HttpException");
  const err = e as { getStatus(): number; getResponse(): Record<string, unknown> };
  return { status: err.getStatus(), body: err.getResponse() };
}

describe("Q-332 migration.hub.delegate OFF: legacy Clinic createJob unchanged", () => {
  for (const [label, flagSvc] of [
    ["flag service reports OFF", flags([]).svc],
    ["no flag service (unregistered flag / unit-built service)", undefined],
  ] as const) {
    it(`${label}: writes job + initial stage event + audit + switch link; Hub and ref store are never touched`, async () => {
      const db = recordingPrisma();
      const hub = scriptedHub([{ kind: "ok", job: { id: "hub_job_should_not_be_used" } }]);
      const store = refStore();
      const job = (await svc(db.prisma, flagSvc, hub.client, store).createJob(operator, INPUT)) as Record<string, unknown>;

      assert.equal(hub.calls.length, 0, "Hub is never called when the delegate flag is OFF");
      assert.equal(store.calls.length, 0, "no Hub job reference is stored when the delegate flag is OFF");
      assert.deepEqual(
        db.writes().map((c) => `${c.model}.${c.op}`),
        ["mhMigrationJob.create", "mhStageEvent.create", "mhAuditEvent.create", "mhJobLink.create"],
      );
      assert.equal(job.stage, "REQUESTED");
      assert.equal(job.organizationName, "Fixture Clinic Org");
      assert.equal(db.calls.some((c) => c.model === "mhHubJobRef"), false);
    });
  }

  it("consults migration.hub.delegate for the caller's tenant and keeps the legacy path when it is OFF", async () => {
    const db = recordingPrisma();
    const f = flags([]);
    await svc(db.prisma, f.svc, scriptedHub([]).client, refStore()).createJob(operator, INPUT);
    assert.deepEqual(f.seen, [{ tenantId: operator.tenantId, key: DELEGATE }]);
    assert.deepEqual(
      db.jobWrites().map((c) => `${c.model}.${c.op}`),
      ["mhMigrationJob.create", "mhStageEvent.create", "mhJobLink.create"],
      "legacy createJob still writes its job-domain rows when the flag is OFF",
    );
  });
});

describe("Q-332 migration.hub.delegate ON: Hub is the single writer of the created job", () => {
  it("createJob makes ZERO Clinic job writes, calls Hub once with key = Clinic job id, stores only the Hub job id", async () => {
    const db = recordingPrisma();
    const hub = scriptedHub([{ kind: "ok", job: { id: "hub_job_A" } }]);
    const store = refStore();
    const res = (await svc(db.prisma, flags([DELEGATE]).svc, hub.client, store).createJob(operator, INPUT)) as Record<
      string,
      unknown
    >;

    assert.deepEqual(db.jobWrites(), [], "no Mh* job-domain write when delegate is ON");
    assert.equal(db.calls.some((c) => c.model === "mhMigrationJob"), false, "mhMigrationJob is never touched");
    assert.deepEqual(
      db.writes().map((c) => `${c.model}.${c.op}`),
      ["mhAuditEvent.create"],
      "only the ADR-025 audit row is written; the Hub job id lives in the ref store",
    );

    assert.equal(hub.calls.length, 1, "exactly one Hub call (POST create) on the happy path");
    const call = hub.calls[0]!;
    assert.equal(call.method, "POST");
    const clinicJobId = call.key;
    assert.match(clinicJobId, /^mhc_[0-9a-f-]{36}$/, "the Clinic job id is minted once");
    assert.deepEqual(
      call.input,
      {
        projectId: "switch_fixture",
        residencyCell: "fixture-cell",
        requestedTenantId: operator.tenantId,
        metadata: { organizationName: "Fixture Clinic Org", vertical: "PHARMACY", sourceKind: "CSV" },
      },
      "Hub create input: linked Switch project, residency cell, tenant, delegate metadata",
    );

    // The stub Hub returns a Hub job id different from the Clinic job id, so storing the returned Hub id is observable.
    const ref = store.refs.get(clinicJobId)!;
    assert.equal(ref.status, "LINKED");
    assert.equal(ref.clinicJobId, clinicJobId);
    assert.equal(ref.hubJobId, "hub_job_A");
    assert.equal(ref.tenantId, operator.tenantId);
    assert.equal(ref.createdBy, operator.userId);
    for (const k of ["organizationName", "vertical", "sourceKind", "scopeJson", "assessmentJson", "stage"]) {
      assert.equal(k in ref, false, `ref stores only the Hub job id, not job field ${k}`);
    }

    assert.equal(res.delegated, true);
    assert.equal(res.clinicJobId, clinicJobId);
    assert.equal(res.hubJobId, "hub_job_A");
    assert.equal(res.stage, "REQUESTED");

    const audit = db.writes().find((c) => c.model === "mhAuditEvent")!;
    const data = (audit.args as { data: Record<string, unknown> }).data;
    assert.equal(data.action, "DELEGATE_CREATE_JOB");
    assert.equal(data.entityId, clinicJobId);
    assert.deepEqual(data.afterJson, { hubJobId: "hub_job_A", replayed: false });
  });

  it("sends only {organizationName, vertical, sourceKind}: free-form scopeJson/assessmentJson never leave Clinic", async () => {
    const db = recordingPrisma();
    const hub = scriptedHub([{ kind: "ok", job: { id: "hub_job_meta" } }]);
    await svc(db.prisma, flags([DELEGATE]).svc, hub.client, refStore()).createJob(operator, {
      ...INPUT,
      organizationName: "  Fixture Clinic Org ",
      scopeJson: { modules: ["inventory"] },
      assessmentJson: { notes: "fixture" },
    });
    assert.equal(hub.calls.length, 1);
    const input = hub.calls[0]!.input!;
    assert.deepEqual(input.metadata, { organizationName: "Fixture Clinic Org", vertical: "PHARMACY", sourceKind: "CSV" });
    assert.equal("scopeJson" in input, false);
    assert.equal("assessmentJson" in input, false);
    assert.doesNotMatch(JSON.stringify(input), /scope|assessment/i);
  });

  it("without a switch project the Hub projectId is the Clinic job id (stable, not a new key)", async () => {
    const db = recordingPrisma();
    const hub = scriptedHub([{ kind: "ok", job: { id: "hub_job_noswitch" } }]);
    const store = refStore();
    await svc(db.prisma, flags([DELEGATE]).svc, hub.client, store).createJob(operator, {
      organizationName: "Fixture Clinic Org",
      vertical: "PHARMACY",
      sourceKind: "CSV",
    });
    const call = hub.calls[0]!;
    assert.equal(call.input!.projectId, call.key);
    assert.equal(store.refs.get(call.key)!.hubJobId, "hub_job_noswitch");
    assert.deepEqual(db.jobWrites(), []);
  });

  it("timeout path: re-reads by the SAME key (POST then GET) and never mints a new key; zero Clinic job writes", async () => {
    const db = recordingPrisma();
    const hub = scriptedHub([
      { kind: "unavailable", reason: "timeout" },
      // Q-999: the stored job found under the key must be THIS request's job (id = key, same project/cell/tenant/metadata).
      (key): HubReply => ({
        kind: "ok",
        replayed: true,
        job: {
          id: key,
          projectId: "switch_fixture",
          residencyCell: "fixture-cell",
          tenantId: operator.tenantId,
          metadata: { organizationName: "Fixture Clinic Org", vertical: "PHARMACY", sourceKind: "CSV", scope: {} },
        },
      }),
    ]);
    const store = refStore();
    const res = (await svc(db.prisma, flags([DELEGATE]).svc, hub.client, store).createJob(operator, INPUT)) as Record<
      string,
      unknown
    >;
    assert.deepEqual(
      hub.calls.map((c) => c.method),
      ["POST", "GET"],
      "after a timeout the client re-reads the original job by key instead of minting another key",
    );
    assert.equal(new Set(hub.calls.map((c) => c.key)).size, 1, "one key across every Hub call");
    const key = hub.calls[0]!.key;
    assert.equal(res.hubJobId, key);
    assert.equal(store.refs.get(key)!.status, "LINKED");
    assert.equal(store.refs.get(key)!.hubJobId, key);
    assert.deepEqual(db.jobWrites(), []);
  });

  it("ambiguous failure then 404 re-read: the retry POST reuses the SAME key and the SAME body", async () => {
    const db = recordingPrisma();
    const hub = scriptedHub([
      { kind: "unavailable", reason: "network" },
      { kind: "not_found" },
      { kind: "ok", job: { id: "hub_job_C" } },
    ]);
    const store = refStore();
    const res = (await svc(db.prisma, flags([DELEGATE]).svc, hub.client, store).createJob(operator, INPUT)) as Record<
      string,
      unknown
    >;
    assert.deepEqual(hub.calls.map((c) => c.method), ["POST", "GET", "POST"]);
    assert.equal(new Set(hub.calls.map((c) => c.key)).size, 1, "the retry never mints a new key");
    assert.deepEqual(hub.calls[2]!.input, hub.calls[0]!.input, "the retry sends the same body");
    assert.equal(res.hubJobId, "hub_job_C");
    assert.deepEqual(db.jobWrites(), []);
  });

  it("Hub down after the bounded retry budget: 503 MIGRATION_HUB_UNAVAILABLE, one key, ref kept PENDING, zero job writes", async () => {
    const db = recordingPrisma();
    const hub = scriptedHub([
      { kind: "unavailable", reason: "timeout" },
      { kind: "not_found" },
      { kind: "unavailable", reason: "server", status: 503 },
      { kind: "not_found" },
    ]);
    const store = refStore();
    await assert.rejects(
      () => svc(db.prisma, flags([DELEGATE]).svc, hub.client, store).createJob(operator, INPUT),
      (e: unknown) => {
        const { status, body } = httpError(e);
        assert.equal(status, 503);
        assert.equal(body.code, "MIGRATION_HUB_UNAVAILABLE");
        assert.equal(body.clinicJobId, hub.calls[0]!.key);
        return true;
      },
    );
    assert.deepEqual(hub.calls.map((c) => c.method), ["POST", "GET", "POST", "GET"]);
    assert.equal(new Set(hub.calls.map((c) => c.key)).size, 1, "no new key anywhere in the retry loop");
    assert.deepEqual(db.jobWrites(), []);
    const ref = store.refs.get(hub.calls[0]!.key)!;
    assert.equal(ref.status, "PENDING");
    assert.equal(ref.hubJobId, null);
    assert.equal(db.writes().length, 0, "no audit row on an unavailable outcome");
  });

  it("Hub 409 IDEMPOTENCY_KEY_REUSED: final 409 MIGRATION_HUB_IDEMPOTENCY_KEY_REUSED, one POST, no re-read, ref REJECTED", async () => {
    const db = recordingPrisma();
    const hub = scriptedHub([{ kind: "rejected", status: 409, code: "IDEMPOTENCY_KEY_REUSED" }]);
    const store = refStore();
    await assert.rejects(
      () => svc(db.prisma, flags([DELEGATE]).svc, hub.client, store).createJob(operator, INPUT),
      (e: unknown) => {
        const { status, body } = httpError(e);
        assert.equal(status, 409);
        assert.equal(body.code, "MIGRATION_HUB_IDEMPOTENCY_KEY_REUSED");
        assert.equal(body.clinicJobId, hub.calls[0]!.key);
        assert.equal(body.hubStatus, 409);
        assert.equal(body.hubCode, "IDEMPOTENCY_KEY_REUSED");
        return true;
      },
    );
    assert.deepEqual(hub.calls.map((c) => c.method), ["POST"], "IDEMPOTENCY_KEY_REUSED is final: no GET, no retry");
    assert.deepEqual(db.jobWrites(), []);
    const ref = store.refs.get(hub.calls[0]!.key)!;
    assert.equal(ref.status, "REJECTED");
    const audit = db.writes().find((c) => c.model === "mhAuditEvent")!;
    const data = (audit.args as { data: Record<string, unknown> }).data;
    assert.equal(data.action, "DELEGATE_CREATE_JOB_REFUSED");
    assert.deepEqual(data.afterJson, {
      reason: "idempotency_key_reused",
      hubStatus: 409,
      hubCode: "IDEMPOTENCY_KEY_REUSED",
    });
  });

  it("Hub 409 DUPLICATE_JOB where the stored job differs: fails closed 409 MIGRATION_HUB_DUPLICATE_JOB_MISMATCH, ref REJECTED", async () => {
    const db = recordingPrisma();
    const hub = scriptedHub([
      { kind: "rejected", status: 409, code: "DUPLICATE_JOB" },
      (key) => ({
        kind: "ok",
        job: {
          id: key,
          projectId: "other_project",
          residencyCell: "fixture-cell",
          tenantId: operator.tenantId,
          metadata: { organizationName: "Other Org", vertical: "PHARMACY", sourceKind: "CSV" },
        },
      }),
    ]);
    const store = refStore();
    await assert.rejects(
      () => svc(db.prisma, flags([DELEGATE]).svc, hub.client, store).createJob(operator, INPUT),
      (e: unknown) => {
        const { status, body } = httpError(e);
        assert.equal(status, 409);
        assert.equal(body.code, "MIGRATION_HUB_DUPLICATE_JOB_MISMATCH");
        assert.equal(body.hubCode, "DUPLICATE_JOB");
        return true;
      },
    );
    assert.deepEqual(hub.calls.map((c) => c.method), ["POST", "GET"]);
    assert.equal(new Set(hub.calls.map((c) => c.key)).size, 1);
    assert.equal(store.refs.get(hub.calls[0]!.key)!.status, "REJECTED");
    assert.deepEqual(db.jobWrites(), []);
  });

  it("Hub 409 DUPLICATE_JOB where the stored job matches this request: accepted as the original job (replayed)", async () => {
    const db = recordingPrisma();
    const hub = scriptedHub([
      { kind: "rejected", status: 409, code: "DUPLICATE_JOB" },
      (key): HubReply => ({
        kind: "ok",
        job: {
          id: key,
          projectId: "switch_fixture",
          residencyCell: "fixture-cell",
          tenantId: operator.tenantId,
          // Hub normalises metadata: scope defaults to {} and is not part of the delegate comparison.
          metadata: { organizationName: "Fixture Clinic Org", vertical: "PHARMACY", sourceKind: "CSV", scope: {} },
        },
      }),
    ]);
    const store = refStore();
    const res = (await svc(db.prisma, flags([DELEGATE]).svc, hub.client, store).createJob(operator, INPUT)) as Record<
      string,
      unknown
    >;
    const key = hub.calls[0]!.key;
    assert.equal(res.hubJobId, key);
    assert.equal(store.refs.get(key)!.status, "LINKED");
    assert.deepEqual(hub.calls.map((c) => c.method), ["POST", "GET"]);
    assert.deepEqual(db.jobWrites(), []);
  });

  it("Hub refusal (403): fails closed 502 MIGRATION_HUB_REJECTED, no retry, ref REJECTED, zero job writes", async () => {
    const db = recordingPrisma();
    const hub = scriptedHub([{ kind: "rejected", status: 403, code: "FORBIDDEN" }]);
    const store = refStore();
    await assert.rejects(
      () => svc(db.prisma, flags([DELEGATE]).svc, hub.client, store).createJob(operator, INPUT),
      (e: unknown) => {
        const { status, body } = httpError(e);
        assert.equal(status, 502);
        assert.equal(body.code, "MIGRATION_HUB_REJECTED");
        assert.equal(body.hubStatus, 403);
        assert.equal(body.hubCode, "FORBIDDEN");
        return true;
      },
    );
    assert.deepEqual(hub.calls.map((c) => c.method), ["POST"], "auth refusals are final: no retry");
    assert.equal(store.refs.get(hub.calls[0]!.key)!.status, "REJECTED");
    assert.deepEqual(db.jobWrites(), []);
  });

  it("flag ON but Hub client not configured: fails closed 503 MIGRATION_HUB_NOT_CONFIGURED, never falls back to a Clinic write", async () => {
    const db = recordingPrisma();
    const store = refStore();
    await assert.rejects(
      () => svc(db.prisma, flags([DELEGATE]).svc, null, store).createJob(operator, INPUT),
      (e: unknown) => {
        const { status, body } = httpError(e);
        assert.equal(status, 503);
        assert.equal(body.code, "MIGRATION_HUB_NOT_CONFIGURED");
        return true;
      },
    );
    assert.deepEqual(db.writes(), []);
    assert.equal(store.calls.length, 0);
  });

  it("flag ON but the durable link store is not configured (schema decision pending): fails closed 503, no Hub call, no Clinic write", async () => {
    const db = recordingPrisma();
    const hub = scriptedHub([{ kind: "ok", job: { id: "hub_job_unused" } }]);
    await assert.rejects(
      () => svc(db.prisma, flags([DELEGATE]).svc, hub.client, undefined).createJob(operator, INPUT),
      (e: unknown) => {
        const { status, body } = httpError(e);
        assert.equal(status, 503);
        assert.equal(body.code, "MIGRATION_HUB_JOB_REF_STORE_NOT_CONFIGURED");
        return true;
      },
    );
    assert.equal(hub.calls.length, 0, "no Hub job is minted when its id cannot be stored");
    assert.deepEqual(db.writes(), []);
  });
});

describe("Q-332 IR finding 4: service reaper path for orphaned PENDING refs", () => {
  const superAdmin = { userId: "user_fixture_super", tenantId: null, email: "super@fixture.invalid", role: UserRole.PLATFORM_SUPER_ADMIN };
  it("platform super-admin reaps stale PENDING refs (not LINKED) and writes an audit row; non-super operators are refused", async () => {
    const db = recordingPrisma();
    const store = refStore();
    await store.createPending({ clinicJobId: "mhc_stale_1", tenantId: "t", createdBy: "u" });
    await store.createPending({ clinicJobId: "mhc_stale_2", tenantId: "t", createdBy: "u" });
    await store.createPending({ clinicJobId: "mhc_live", tenantId: "t", createdBy: "u" });
    await store.link("mhc_live", "hub_job_live");
    const service = svc(db.prisma, flags([DELEGATE]).svc, undefined, store);
    const res = await service.reapStalePendingRefs(superAdmin, { olderThanMs: 60_000, limit: 10 });
    assert.deepEqual(res, { reaped: 2 });
    assert.equal(store.refs.get("mhc_stale_1")?.status, "REJECTED");
    assert.equal(store.refs.get("mhc_stale_2")?.status, "REJECTED");
    assert.equal(store.refs.get("mhc_live")?.status, "LINKED");
    const audit = db.writes().find((c) => c.model === "mhAuditEvent" && (c.args.data as Record<string, unknown>).action === "DELEGATE_REAP_STALE_PENDING");
    assert.ok(audit, "reaper audit row written");
    const auditData = audit.args.data as Record<string, unknown>;
    assert.equal(auditData.actorUserId, superAdmin.userId);
    assert.deepEqual(auditData.afterJson, { reaped: 2, olderThanMs: 60_000, limit: 10 });
    // second call is a no-op; the stale rows are already REJECTED
    assert.deepEqual(await service.reapStalePendingRefs(superAdmin, { olderThanMs: 60_000, limit: 10 }), { reaped: 0 });
    // non-super operators are refused before touching the store
    await assert.rejects(async () => service.reapStalePendingRefs(operator, { olderThanMs: 60_000 }), (e: unknown) => httpError(e).status === 403);
    // no durable store -> fail closed 503
    const noStore = svc(recordingPrisma().prisma, flags([DELEGATE]).svc, undefined, null);
    await assert.rejects(async () => noStore.reapStalePendingRefs(superAdmin, { olderThanMs: 60_000 }), (e: unknown) => httpError(e).status === 503);
    // invalid window / limit -> 400
    await assert.rejects(async () => service.reapStalePendingRefs(superAdmin, { olderThanMs: 1000 }), (e: unknown) => httpError(e).status === 400);
    await assert.rejects(async () => service.reapStalePendingRefs(superAdmin, { olderThanMs: 60_000, limit: 0 }), (e: unknown) => httpError(e).status === 400);
  });
});
