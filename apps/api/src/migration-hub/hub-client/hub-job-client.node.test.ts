/**
 * Q-332 Hub job client tests (fixture only, no network beyond a loopback stub server).
 *
 * Contract under test = Q-422 (`cursor/q422-hub-idempotency`):
 *  - POST /api/v1/migration/jobs with `Idempotency-Key: <clinic job id>` and body
 *    `{id, projectId, residencyCell, requestedTenantId, metadata?}`;
 *  - same key + same body: 200 `{job, replayed: true}`; same key + different body: 409 `IDEMPOTENCY_KEY_REUSED`;
 *  - duplicate id: 409 `DUPLICATE_JOB`; malformed key: 400 `IDEMPOTENCY_KEY_INVALID`; unknown fields: 400 `UNKNOWN_FIELDS`;
 *    metadata invalid: 400 `METADATA_INVALID`; store unavailable: 503 `JOB_STORE_UNAVAILABLE`;
 *  - GET /api/v1/migration/jobs/:id re-reads the job by its id (= the idempotency key) after a lost response.
 *
 * The client mints no keys: the caller passes the Clinic job id once. A timeout / network failure / 5xx re-reads with
 * the SAME key; only a key confirmed absent is POSTed again, with the same key and body (bounded); other refusals are final.
 */
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../../auth/jwt-user";
import { MigrationHubService } from "../migration-hub.service";
import {
  createHubJobIdempotent,
  createMigrationHubJobClientFromEnv,
  migrationHubClientConfig,
  MigrationHubJobClient,
  type HubCallResult,
  type HubCreateJobInput,
  type HubHttp,
  type HubHttpRequest,
  type MigrationHubClientConfig,
} from "./hub-job-client";
import { InMemoryHubJobRefStore } from "./hub-job-ref.store";

const operator: JwtUser = {
  userId: "user_fixture_op",
  tenantId: "tenant_fixture",
  email: "op@fixture.invalid",
  role: UserRole.GROUP_ADMIN,
};
const INPUT: HubCreateJobInput = {
  projectId: "switch_fixture",
  residencyCell: "fixture-cell",
  requestedTenantId: "tenant_fixture",
  metadata: { organizationName: "Fixture Clinic Org", vertical: "PHARMACY", sourceKind: "CSV" },
};
const CONFIG: MigrationHubClientConfig = {
  baseUrl: "https://hub.fixture.invalid:3040",
  serviceToken: "fixture-token",
  residencyCell: "fixture-cell",
  timeoutMs: 1234,
};
const ENV = {
  MIGRATION_HUB_URL: "https://hub.fixture.invalid:3040/",
  MIGRATION_HUB_TOKEN: "fixture-token",
  MIGRATION_HUB_RESIDENCY_CELL: "fixture-cell",
};

type HttpCall = HubHttpRequest;

function stubHttp(
  handler: (req: HubHttpRequest) => { status: number; body: string } | Promise<{ status: number; body: string }>,
) {
  const calls: HttpCall[] = [];
  const http: HubHttp = async (req) => {
    calls.push(req);
    return handler(req);
  };
  return { http, calls };
}

const jobReply = (id: string, extra: Record<string, unknown> = {}) => ({
  kind: "ok" as const,
  job: { id, ...extra },
});
/** A stored job that really is this request's job (id = idempotency key, same project/cell/tenant/metadata). */
const matchingJob = (key: string, extra: Record<string, unknown> = {}): HubCallResult => ({
  kind: "ok",
  job: {
    id: key,
    projectId: INPUT.projectId,
    residencyCell: INPUT.residencyCell,
    tenantId: "tenant_fixture",
    metadata: { organizationName: "Fixture Clinic Org", vertical: "PHARMACY", sourceKind: "CSV", scope: {} },
    ...extra,
  },
});

type ApiCall =
  | { method: "POST"; key: string; input: HubCreateJobInput }
  | { method: "GET"; key: string };

function scriptedApi(steps: Array<HubCallResult | ((key: string) => HubCallResult)>, residencyCell = "fixture-cell") {
  const calls: ApiCall[] = [];
  let i = 0;
  const next = (key: string): HubCallResult => {
    const step = steps[i++];
    if (step === undefined) return { kind: "unavailable", reason: "timeout" };
    return typeof step === "function" ? step(key) : step;
  };
  return {
    calls,
    api: {
      residencyCell,
      async createJob(input: HubCreateJobInput, key: string): Promise<HubCallResult> {
        calls.push({ method: "POST", key, input });
        return next(key);
      },
      async getJobByKey(key: string): Promise<HubCallResult> {
        calls.push({ method: "GET", key });
        return next(key);
      },
    },
  };
}

const timeoutError = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });

describe("Q-332 migrationHubClientConfig (env only; no secret in code)", () => {
  it("returns null while URL, token or residency cell is missing or blank", () => {
    assert.equal(migrationHubClientConfig({}), null);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_URL: "  " }), null);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_TOKEN: "" }), null);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_RESIDENCY_CELL: " " }), null);
  });

  it("normalises the base URL, defaults timeout to 5000ms and clamps it to 30000ms", () => {
    assert.deepEqual(migrationHubClientConfig(ENV), { ...CONFIG, timeoutMs: 5000 });
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_TIMEOUT_MS: "1200" })?.timeoutMs, 1200);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_TIMEOUT_MS: "999999" })?.timeoutMs, 30000);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_TIMEOUT_MS: "not-a-number" })?.timeoutMs, 5000);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_TIMEOUT_MS: "0" })?.timeoutMs, 5000);
  });

  it("rejects a non-http(s) URL and a token containing whitespace", () => {
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_URL: "file:///etc/passwd" }), null);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_URL: "not a url" }), null);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_TOKEN: "fixture token" }), null);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_TOKEN: "fixture-token\nx" }), null);
  });

  it("IR finding 3: plain http is refused outside loopback; https is accepted anywhere; http is accepted only for loopback", () => {
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_URL: "http://hub.fixture.invalid:3040" }), null);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_URL: "http://10.0.0.5:3040" }), null);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_URL: "http://[2001:db8::1]:3040" }), null);
    assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_URL: "https://hub.example.test:3040/" })?.baseUrl, "https://hub.example.test:3040");
    for (const loop of ["http://127.0.0.1:3040", "http://localhost:3040", "http://[::1]:3040"]) {
      assert.equal(migrationHubClientConfig({ ...ENV, MIGRATION_HUB_URL: loop })?.baseUrl, loop, loop);
    }
  });

  it("createMigrationHubJobClientFromEnv returns null for incomplete env and a client otherwise", () => {
    assert.equal(createMigrationHubJobClientFromEnv({}), null);
    assert.ok(createMigrationHubJobClientFromEnv(ENV) instanceof MigrationHubJobClient);
  });
});

describe("Q-332 MigrationHubJobClient wire contract (Q-422)", () => {
  it("POST /api/v1/migration/jobs: Idempotency-Key = Clinic job id, id = key, metadata only org/vertical/sourceKind", async () => {
    const { http, calls } = stubHttp(() => ({
      status: 201,
      body: JSON.stringify({ job: { id: "mhc_fixture_key", projectId: "switch_fixture" }, phi: false }),
    }));
    const client = new MigrationHubJobClient(CONFIG, http);
    const out = await client.createJob(INPUT, "mhc_fixture_key");

    assert.equal(out.kind, "ok");
    assert.equal(calls.length, 1);
    const req = calls[0]!;
    assert.equal(req.method, "POST");
    assert.equal(req.url, "https://hub.fixture.invalid:3040/api/v1/migration/jobs");
    assert.equal(req.timeoutMs, 1234);
    assert.equal(req.headers.authorization, "Bearer fixture-token");
    assert.equal(req.headers["content-type"], "application/json");
    assert.equal(req.headers["idempotency-key"], "mhc_fixture_key");
    assert.deepEqual(JSON.parse(req.body!), {
      id: "mhc_fixture_key",
      projectId: "switch_fixture",
      residencyCell: "fixture-cell",
      requestedTenantId: "tenant_fixture",
      metadata: { organizationName: "Fixture Clinic Org", vertical: "PHARMACY", sourceKind: "CSV" },
    });
  });

  it("omits metadata when absent and sends requestedTenantId: null", async () => {
    const { http, calls } = stubHttp(() => ({
      status: 201,
      body: JSON.stringify({ job: { id: "mhc_no_meta" }, phi: false }),
    }));
    const client = new MigrationHubJobClient(CONFIG, http);
    await client.createJob({ projectId: "proj_fixture", residencyCell: "fixture-cell" }, "mhc_no_meta");
    assert.deepEqual(JSON.parse(calls[0]!.body!), {
      id: "mhc_no_meta",
      projectId: "proj_fixture",
      residencyCell: "fixture-cell",
      requestedTenantId: null,
    });
  });

  it("GET /api/v1/migration/jobs/:key: URL-encodes the key and sends it in Idempotency-Key too", async () => {
    const { http, calls } = stubHttp(() => ({ status: 200, body: JSON.stringify({ job: { id: "mhc_a/b" }, phi: false }) }));
    const client = new MigrationHubJobClient(CONFIG, http);
    const out = await client.getJobByKey("mhc_a/b");
    assert.equal(out.kind, "ok");
    assert.equal(calls[0]!.method, "GET");
    assert.equal(calls[0]!.url, "https://hub.fixture.invalid:3040/api/v1/migration/jobs/mhc_a%2Fb");
    assert.equal(calls[0]!.headers["idempotency-key"], "mhc_a/b");
    assert.equal(calls[0]!.headers.authorization, "Bearer fixture-token");
  });

  it("maps 404, 409, 400, 503, malformed 200, network failure and timeout without leaking bodies or tokens", async () => {
    const cases: Array<{
      label: string;
      step: (req: HubHttpRequest) => { status: number; body: string } | Promise<{ status: number; body: string }>;
      expected: HubCallResult;
    }> = [
      { label: "404", step: () => ({ status: 404, body: JSON.stringify({ error: "NOT_FOUND" }) }), expected: { kind: "not_found" } },
      {
        label: "409 reused (extra fields are not echoed)",
        step: () => ({
          status: 409,
          body: JSON.stringify({ error: "IDEMPOTENCY_KEY_REUSED", echo: "Bearer fixture-token", detail: "secret-echo" }),
        }),
        expected: { kind: "rejected", status: 409, code: "IDEMPOTENCY_KEY_REUSED" },
      },
      {
        label: "400 malformed-metadata code",
        step: () => ({ status: 400, body: JSON.stringify({ error: "METADATA_INVALID" }) }),
        expected: { kind: "rejected", status: 400, code: "METADATA_INVALID" },
      },
      {
        label: "401 with a non-token error body is sanitised",
        step: () => ({ status: 401, body: JSON.stringify({ error: "invalid token fixture-token secret-echo" }) }),
        expected: { kind: "rejected", status: 401, code: "UNKNOWN" },
      },
      {
        label: "503 store unavailable",
        step: () => ({ status: 503, body: JSON.stringify({ error: "JOB_STORE_UNAVAILABLE" }) }),
        expected: { kind: "unavailable", reason: "server", status: 503 },
      },
      {
        label: "500 body with token is not surfaced",
        step: () => ({ status: 500, body: JSON.stringify({ error: "JOB_STORE_UNAVAILABLE", detail: "fixture-token" }) }),
        expected: { kind: "unavailable", reason: "server", status: 500 },
      },
      { label: "malformed 200 body", step: () => ({ status: 200, body: "not json" }), expected: { kind: "unavailable", reason: "server", status: 200 } },
      { label: "network error", step: () => { throw new Error("connect failed Bearer fixture-token"); }, expected: { kind: "unavailable", reason: "network" } },
      { label: "timeout", step: () => { throw timeoutError(); }, expected: { kind: "unavailable", reason: "timeout" } },
    ];
    for (const c of cases) {
      const { http } = stubHttp(c.step);
      const out = await new MigrationHubJobClient(CONFIG, http).createJob(INPUT, "mhc_error_key");
      assert.deepEqual(out, c.expected, c.label);
      assert.doesNotMatch(JSON.stringify(out), /fixture-token|secret-echo|Bearer/, `${c.label}: no token or Hub body leaked`);
    }
  });

  it("reports replayed: true from a 200 replay", async () => {
    const { http } = stubHttp(() => ({ status: 200, body: JSON.stringify({ job: { id: "mhc_replay" }, replayed: true, phi: false }) }));
    const out = await new MigrationHubJobClient(CONFIG, http).createJob(INPUT, "mhc_replay");
    assert.deepEqual(out, { kind: "ok", job: { id: "mhc_replay" }, replayed: true });
  });
});

describe("Q-332 createHubJobIdempotent: create once, re-read by the same key, never mint a new key", () => {
  it("201 created: one POST, no GET", async () => {
    const { api, calls } = scriptedApi([jobReply("hub_job_A")]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_a");
    assert.deepEqual(out, { ok: true, hubJobId: "hub_job_A", replayed: false, posts: 1, reads: 0 });
    assert.deepEqual(calls.map((c) => c.method), ["POST"]);
    assert.equal(calls[0]!.key, "mhc_key_a");
  });

  it("200 replay: the original Hub job is returned, posts 1", async () => {
    const { api } = scriptedApi([{ ...jobReply("hub_job_A"), replayed: true }]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_a");
    assert.deepEqual(out, { ok: true, hubJobId: "hub_job_A", replayed: true, posts: 1, reads: 0 });
  });

  it("timeout then GET found: POST + GET with the SAME key, original job returned, no second POST", async () => {
    const { api, calls } = scriptedApi([{ kind: "unavailable", reason: "timeout" }, matchingJob]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_b");
    assert.deepEqual(out, { ok: true, hubJobId: "mhc_key_b", replayed: true, posts: 1, reads: 1 });
    assert.deepEqual(calls.map((c) => c.method), ["POST", "GET"]);
    assert.deepEqual(new Set(calls.map((c) => c.key)), new Set(["mhc_key_b"]));
  });

  it("Q-999 blocker: POST timeout then GET a DIFFERENT stored job fails closed duplicate_job_mismatch (never links the wrong Hub id)", async () => {
    const other = (key: string): HubCallResult => ({
      kind: "ok",
      job: { id: key, projectId: "other_project", residencyCell: "fixture-cell", tenantId: "tenant_fixture", metadata: { organizationName: "SOMEONE ELSE", vertical: "other", sourceKind: "API" } },
    });
    for (const first of [
      { kind: "unavailable" as const, reason: "timeout" as const },
      { kind: "unavailable" as const, reason: "server" as const, status: 503 },
      { kind: "unavailable" as const, reason: "network" as const },
    ]) {
      const { api, calls } = scriptedApi([first, other]);
      const out = await createHubJobIdempotent(api, INPUT, "mhc_key_mismatch");
      assert.deepEqual(out, {
        ok: false,
        reason: "duplicate_job_mismatch",
        status: 409,
        code: "DUPLICATE_JOB",
        posts: 1,
        reads: 1,
      });
      assert.equal("hubJobId" in out, false, "a mismatched stored job must not be linked as this request's Hub job");
      assert.deepEqual(calls.map((c) => c.method), ["POST", "GET"]);
      assert.deepEqual(new Set(calls.map((c) => c.key)), new Set(["mhc_key_mismatch"]));
    }
  });

  it("Q-999 blocker: POST timeout then GET a stored job with the same id but different metadata fails closed duplicate_job_mismatch", async () => {
    const sameIdWrongMetadata = (key: string): HubCallResult => matchingJob(key, { metadata: { organizationName: "SOMEONE ELSE", vertical: "other", sourceKind: "API", scope: {} } });
    const { api, calls } = scriptedApi([{ kind: "unavailable", reason: "timeout" }, sameIdWrongMetadata]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_meta");
    assert.deepEqual(out, { ok: false, reason: "duplicate_job_mismatch", status: 409, code: "DUPLICATE_JOB", posts: 1, reads: 1 });
    assert.equal("hubJobId" in out, false);
    assert.deepEqual(calls.map((c) => c.method), ["POST", "GET"]);
  });

  it("timeout, GET 404, then POST again: same key, same body, one job", async () => {
    const { api, calls } = scriptedApi([{ kind: "unavailable", reason: "timeout" }, { kind: "not_found" }, jobReply("hub_job_C")]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_c");
    assert.deepEqual(out, { ok: true, hubJobId: "hub_job_C", replayed: false, posts: 2, reads: 1 });
    assert.deepEqual(calls.map((c) => c.method), ["POST", "GET", "POST"]);
    assert.deepEqual(new Set(calls.map((c) => c.key)), new Set(["mhc_key_c"]));
    const posts = calls.filter((c): c is Extract<ApiCall, { method: "POST" }> => c.method === "POST");
    assert.deepEqual(posts[0]!.input, posts[1]!.input, "the retry sends the same body");
  });

  it("5xx, GET 404, then POST again: same key, same body", async () => {
    const { api, calls } = scriptedApi([
      { kind: "unavailable", reason: "server", status: 503 },
      { kind: "not_found" },
      jobReply("hub_job_D"),
    ]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_d");
    assert.deepEqual(out, { ok: true, hubJobId: "hub_job_D", replayed: false, posts: 2, reads: 1 });
    assert.deepEqual(calls.map((c) => c.method), ["POST", "GET", "POST"]);
    assert.deepEqual(new Set(calls.map((c) => c.key)), new Set(["mhc_key_d"]));
  });

  it("bounded retry: maxPosts: 1 stops after the first POST + GET, still one key", async () => {
    const { api, calls } = scriptedApi([{ kind: "unavailable", reason: "timeout" }, { kind: "not_found" }]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_e", { maxPosts: 1 });
    assert.deepEqual(out, { ok: false, reason: "unavailable", posts: 1, reads: 1 });
    assert.deepEqual(calls.map((c) => c.method), ["POST", "GET"]);
    assert.deepEqual(new Set(calls.map((c) => c.key)), new Set(["mhc_key_e"]));
  });

  it("409 IDEMPOTENCY_KEY_REUSED is final: no GET, no retry", async () => {
    const { api, calls } = scriptedApi([{ kind: "rejected", status: 409, code: "IDEMPOTENCY_KEY_REUSED" }]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_f");
    assert.deepEqual(out, {
      ok: false,
      reason: "idempotency_key_reused",
      status: 409,
      code: "IDEMPOTENCY_KEY_REUSED",
      posts: 1,
      reads: 0,
    });
    assert.deepEqual(calls.map((c) => c.method), ["POST"]);
  });

  it("409 DUPLICATE_JOB + GET matching job: accepted as the original, one POST + one GET, same key", async () => {
    const matching = (key: string): HubCallResult => ({
      kind: "ok",
      job: {
        id: key,
        projectId: INPUT.projectId,
        residencyCell: INPUT.residencyCell,
        tenantId: "tenant_fixture",
        metadata: { organizationName: "Fixture Clinic Org", vertical: "PHARMACY", sourceKind: "CSV", scope: {} },
      },
    });
    const { api, calls } = scriptedApi([{ kind: "rejected", status: 409, code: "DUPLICATE_JOB" }, matching]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_g");
    assert.deepEqual(out, { ok: true, hubJobId: "mhc_key_g", replayed: true, posts: 1, reads: 1 });
    assert.deepEqual(calls.map((c) => c.method), ["POST", "GET"]);
    assert.deepEqual(new Set(calls.map((c) => c.key)), new Set(["mhc_key_g"]));
  });

  it("409 DUPLICATE_JOB + GET different job: fails closed duplicate_job_mismatch (never overwrites)", async () => {
    const other = (key: string): HubCallResult => ({
      kind: "ok",
      job: { id: key, projectId: "other_project", residencyCell: "fixture-cell", tenantId: "tenant_fixture", metadata: null },
    });
    const { api } = scriptedApi([{ kind: "rejected", status: 409, code: "DUPLICATE_JOB" }, other]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_h");
    assert.deepEqual(out, {
      ok: false,
      reason: "duplicate_job_mismatch",
      status: 409,
      code: "DUPLICATE_JOB",
      posts: 1,
      reads: 1,
    });
  });

  it("400 METADATA_INVALID is final invalid_request; 403 is final rejected; neither retries", async () => {
    const bad = scriptedApi([{ kind: "rejected", status: 400, code: "METADATA_INVALID" }]);
    const outBad = await createHubJobIdempotent(bad.api, INPUT, "mhc_key_i");
    assert.deepEqual(outBad, {
      ok: false,
      reason: "invalid_request",
      status: 400,
      code: "METADATA_INVALID",
      posts: 1,
      reads: 0,
    });
    assert.deepEqual(bad.calls.map((c) => c.method), ["POST"]);

    const denied = scriptedApi([{ kind: "rejected", status: 403, code: "FORBIDDEN" }]);
    const outDenied = await createHubJobIdempotent(denied.api, INPUT, "mhc_key_j");
    assert.deepEqual(outDenied, { ok: false, reason: "rejected", status: 403, code: "FORBIDDEN", posts: 1, reads: 0 });
    assert.deepEqual(denied.calls.map((c) => c.method), ["POST"]);
  });

  it("POST timeout then a refused re-read (429) is unavailable, not rejected: the ref stays PENDING and the key recoverable", async () => {
    const { api, calls } = scriptedApi([
      { kind: "unavailable", reason: "timeout" },
      { kind: "rejected", status: 429, code: "RATE_LIMITED" },
    ]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_k");
    assert.deepEqual(out, { ok: false, reason: "unavailable", posts: 1, reads: 1 });
    assert.deepEqual(calls.map((c) => c.method), ["POST", "GET"]);
    assert.deepEqual(new Set(calls.map((c) => c.key)), new Set(["mhc_key_k"]));
  });

  it("POST timeout then a refused re-read (401) is unavailable, not rejected", async () => {
    const { api, calls } = scriptedApi([
      { kind: "unavailable", reason: "timeout" },
      { kind: "rejected", status: 401, code: "UNAUTHENTICATED" },
    ]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_l");
    assert.deepEqual(out, { ok: false, reason: "unavailable", posts: 1, reads: 1 });
    assert.deepEqual(calls.map((c) => c.method), ["POST", "GET"]);
    assert.deepEqual(new Set(calls.map((c) => c.key)), new Set(["mhc_key_l"]));
  });

  it("409 DUPLICATE_JOB then a refused re-read (429) is unavailable, never duplicate_job_mismatch (nothing was compared)", async () => {
    const { api, calls } = scriptedApi([
      { kind: "rejected", status: 409, code: "DUPLICATE_JOB" },
      { kind: "rejected", status: 429, code: "RATE_LIMITED" },
    ]);
    const out = await createHubJobIdempotent(api, INPUT, "mhc_key_m");
    assert.deepEqual(out, { ok: false, reason: "unavailable", posts: 1, reads: 1 });
    assert.deepEqual(calls.map((c) => c.method), ["POST", "GET"]);
    assert.deepEqual(new Set(calls.map((c) => c.key)), new Set(["mhc_key_m"]));
  });

  it("retryable POST refusals (429 and 408) re-read and retry the same key only when it is confirmed absent", async () => {
    for (const [status, code, key, job] of [
      [429, "RATE_LIMITED", "mhc_key_n", "hub_job_N"],
      [408, "REQUEST_TIMEOUT", "mhc_key_o", "hub_job_O"],
    ] as const) {
      const { api, calls } = scriptedApi([
        { kind: "rejected", status, code },
        { kind: "not_found" },
        jobReply(job),
      ]);
      const out = await createHubJobIdempotent(api, INPUT, key);
      assert.deepEqual(out, { ok: true, hubJobId: job, replayed: false, posts: 2, reads: 1 }, `${status}`);
      assert.deepEqual(calls.map((c) => c.method), ["POST", "GET", "POST"], `${status}`);
      assert.deepEqual(new Set(calls.map((c) => c.key)), new Set([key]), `${status}`);
    }
  });

  it("IR finding 1: after an ambiguous POST (timeout/5xx/network/408/429) a later refusal of the retried POST is unavailable, never rejected", async () => {
    const ambiguousFirst = [
      { kind: "unavailable" as const, reason: "timeout" as const },
      { kind: "unavailable" as const, reason: "network" as const },
      { kind: "unavailable" as const, reason: "server" as const, status: 503 },
      { kind: "rejected" as const, status: 408, code: "REQUEST_TIMEOUT" },
      { kind: "rejected" as const, status: 429, code: "RATE_LIMITED" },
    ];
    const laterRefusals = [
      { kind: "rejected" as const, status: 401, code: "UNAUTHORIZED" },
      { kind: "rejected" as const, status: 403, code: "FORBIDDEN" },
      { kind: "rejected" as const, status: 400, code: "METADATA_INVALID" },
      { kind: "rejected" as const, status: 409, code: "IDEMPOTENCY_KEY_REUSED" },
      { kind: "not_found" as const },
    ];
    for (const first of ambiguousFirst) {
      for (const second of laterRefusals) {
        const { api, calls } = scriptedApi([first, { kind: "not_found" }, second]);
        const out = await createHubJobIdempotent(api, INPUT, "mhc_ambiguous");
        assert.deepEqual(out, { ok: false, reason: "unavailable", posts: 2, reads: 1 }, `${first.kind}/${first.reason ?? first.status} then ${second.kind}/${second.status ?? second.code}`);
        assert.deepEqual(calls.map((c) => c.method), ["POST", "GET", "POST"]);
        assert.deepEqual(new Set(calls.map((c) => c.key)), new Set(["mhc_ambiguous"]));
      }
    }
  });

  it("IR finding 1 control: a refusal on the FIRST unambiguous POST is still final (no re-read, no retry)", async () => {
    for (const [status, code, reason] of [[401, "UNAUTHORIZED", "rejected"], [403, "FORBIDDEN", "rejected"], [400, "METADATA_INVALID", "invalid_request"], [409, "IDEMPOTENCY_KEY_REUSED", "idempotency_key_reused"]] as const) {
      const { api, calls } = scriptedApi([{ kind: "rejected", status, code }, jobReply("hub_job_never")]);
      const out = await createHubJobIdempotent(api, INPUT, "mhc_final");
      assert.deepEqual(out, { ok: false, reason, status, code, posts: 1, reads: 0 }, `${status}`);
      assert.deepEqual(calls.map((c) => c.method), ["POST"]);
    }
  });

  it("IR finding 2: the tenant is compared strictly — a tenant-carrying stored job never matches a tenant-less request, and vice versa", async () => {
    const TENANTLESS = { ...INPUT, requestedTenantId: null };
    const stored = (key: string, tenantId: string | null): HubCallResult => ({
      kind: "ok",
      job: { id: key, projectId: INPUT.projectId, residencyCell: INPUT.residencyCell, tenantId, metadata: { organizationName: "Fixture Clinic Org", vertical: "PHARMACY", sourceKind: "CSV", scope: {} } },
    });
    // tenant-less request + stored job carrying a tenant -> mismatch, never linked
    const a = await createHubJobIdempotent(scriptedApi([{ kind: "unavailable", reason: "timeout" }, stored("mhc_tenant_x", "tenant_fixture")]).api, TENANTLESS, "mhc_tenant_x");
    assert.deepEqual(a, { ok: false, reason: "duplicate_job_mismatch", status: 409, code: "DUPLICATE_JOB", posts: 1, reads: 1 });
    // tenant-less request + tenant-less stored job -> accepted as the original
    const b = await createHubJobIdempotent(scriptedApi([{ kind: "unavailable", reason: "timeout" }, stored("mhc_tenant_y", null)]).api, TENANTLESS, "mhc_tenant_y");
    assert.deepEqual(b, { ok: true, hubJobId: "mhc_tenant_y", replayed: true, posts: 1, reads: 1 });
    // tenant request + tenant-less stored job -> mismatch
    const c = await createHubJobIdempotent(scriptedApi([{ kind: "unavailable", reason: "timeout" }, stored("mhc_tenant_z", null)]).api, INPUT, "mhc_tenant_z");
    assert.deepEqual(c, { ok: false, reason: "duplicate_job_mismatch", status: 409, code: "DUPLICATE_JOB", posts: 1, reads: 1 });
    // tenant request + different tenant stored job -> mismatch (existing behaviour, re-pinned)
    const d = await createHubJobIdempotent(scriptedApi([{ kind: "unavailable", reason: "timeout" }, stored("mhc_tenant_w", "other_tenant")]).api, INPUT, "mhc_tenant_w");
    assert.deepEqual(d, { ok: false, reason: "duplicate_job_mismatch", status: 409, code: "DUPLICATE_JOB", posts: 1, reads: 1 });
  });

  it("refuses an empty idempotency key and never calls the Hub", async () => {
    const { api, calls } = scriptedApi([jobReply("hub_job_unused")]);
    await assert.rejects(() => createHubJobIdempotent(api, INPUT, "   "), /idempotency_key_required/);
    assert.equal(calls.length, 0);
  });
});

describe("Q-332 InMemoryHubJobRefStore (fixture-level mapping seam)", () => {
  it("creates PENDING (no hubJobId), links the Hub job id, marks rejected, and returns copies", async () => {
    const store = new InMemoryHubJobRefStore();
    assert.equal(await store.find("mhc_fixture"), null);

    const pending = await store.createPending({ clinicJobId: "mhc_fixture", tenantId: "tenant_fixture", createdBy: "user_fixture_op" });
    assert.equal(pending.status, "PENDING");
    assert.equal(pending.hubJobId, null);

    const linked = await store.link("mhc_fixture", "hub_job_A");
    assert.equal(linked.status, "LINKED");
    assert.equal(linked.hubJobId, "hub_job_A");
    assert.equal((await store.find("mhc_fixture"))?.hubJobId, "hub_job_A");

    const rejected = await store.markRejected("mhc_fixture");
    assert.equal(rejected.status, "REJECTED");
    const read = (await store.find("mhc_fixture"))!;
    read.hubJobId = "mutated_by_caller";
    assert.equal((await store.find("mhc_fixture"))?.hubJobId, "hub_job_A", "find returns a copy");
  });

  it("IR finding 4: reapStalePending marks only stale PENDING refs REJECTED, bounded by limit, and leaves LINKED/REJECTED alone", async () => {
    const store = new InMemoryHubJobRefStore();
    await store.createPending({ clinicJobId: "mhc_reap_a", tenantId: "t", createdBy: "u" });
    await store.createPending({ clinicJobId: "mhc_reap_b", tenantId: "t", createdBy: "u" });
    await store.createPending({ clinicJobId: "mhc_reap_linked", tenantId: "t", createdBy: "u" });
    await store.link("mhc_reap_linked", "hub_job_linked");
    const future = new Date(Date.now() + 1000);
    assert.equal(await store.reapStalePending(new Date(0), 10), 0, "nothing is older than epoch");
    assert.equal(await store.reapStalePending(future, 1), 1, "bounded batch of one");
    assert.equal(await store.reapStalePending(future, 10), 1, "second call reaps the remaining stale PENDING row");
    assert.equal(await store.reapStalePending(future, 10), 0, "idempotent: already REJECTED rows are not reaped again");
    assert.equal((await store.find("mhc_reap_linked"))?.status, "LINKED");
    const statuses = [(await store.find("mhc_reap_a"))?.status, (await store.find("mhc_reap_b"))?.status].sort();
    assert.deepEqual(statuses, ["REJECTED", "REJECTED"]);
    await assert.rejects(() => store.reapStalePending(new Date("not a date")), /older_than_required/);
  });

  it("refuses duplicate refs and unknown links", async () => {
    const store = new InMemoryHubJobRefStore();
    await store.createPending({ clinicJobId: "mhc_dup", tenantId: null, createdBy: "user_fixture_op" });
    await assert.rejects(() => store.createPending({ clinicJobId: "mhc_dup", tenantId: null, createdBy: "user_fixture_op" }));
    await assert.rejects(() => store.link("mhc_missing", "hub_job_x"));
    await assert.rejects(() => store.markRejected("mhc_missing"));
  });
});

// ─── Real service + real client + real ref store against a loopback stub Hub HTTP server ───

const WRITE_OPS = new Set(["create", "update", "upsert", "delete", "createMany", "updateMany", "deleteMany"]);
const JOB_DOMAIN_MODELS = ["mhMigrationJob", "mhStageEvent", "mhJobLink", "mhAuthorization", "mhReconciliationReport"];

function recordingPrisma() {
  const calls: Array<{ model: string; op: string; args: Record<string, unknown> }> = [];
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
  return { prisma, writes, jobWrites: () => writes().filter((c) => JOB_DOMAIN_MODELS.includes(c.model)) };
}

const flagsOn = {
  evaluate: async (_tenantId: string | null, key: string) => ({
    key,
    effective: key === "migration.hub.delegate",
    source: "global",
    scope: "global",
  }),
};

type ServerRequest = { method: string; url: string; headers: Record<string, string | string[] | undefined>; body: string };

async function withHubServer(
  handler: (req: IncomingMessage, res: ServerResponse, raw: string) => void,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => handler(req, res, raw));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  try {
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  }
}

function realService(db: ReturnType<typeof recordingPrisma>, client: MigrationHubJobClient, store: InMemoryHubJobRefStore) {
  return new MigrationHubService(db.prisma as never, flagsOn as never, client, store);
}

describe("Q-332 real service fixture through a loopback stub Hub HTTP server", () => {
  it("flag ON: one POST with Idempotency-Key = Clinic job id, zero Clinic job writes, stores only the Hub job id", async () => {
    const db = recordingPrisma();
    const store = new InMemoryHubJobRefStore();
    const requests: ServerRequest[] = [];
    await withHubServer(
      (req, res, raw) => {
        requests.push({ method: req.method ?? "", url: req.url ?? "", headers: req.headers, body: raw });
        if (req.method === "POST" && req.url === "/api/v1/migration/jobs") {
          const body = JSON.parse(raw) as Record<string, unknown>;
          res.writeHead(201, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              job: {
                id: body.id,
                projectId: body.projectId,
                residencyCell: body.residencyCell,
                tenantId: body.requestedTenantId ?? null,
                metadata: body.metadata ?? null,
              },
              replayed: false,
              phi: false,
            }),
          );
          return;
        }
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "NOT_FOUND" }));
      },
      async (baseUrl) => {
        const client = new MigrationHubJobClient({
          baseUrl,
          serviceToken: "fixture-token",
          residencyCell: "fixture-cell",
          timeoutMs: 2000,
        });
        const res = (await realService(db, client, store).createJob(operator, {
          organizationName: "Fixture Clinic Org",
          vertical: "PHARMACY",
          sourceKind: "CSV",
          switchProjectId: "switch_fixture",
        })) as unknown as Record<string, unknown>;

        assert.equal(requests.length, 1, "one Hub request on the happy path");
        const req = requests[0]!;
        assert.equal(req.method, "POST");
        assert.equal(req.url, "/api/v1/migration/jobs");
        const body = JSON.parse(req.body) as Record<string, unknown>;
        const clinicJobId = String(body.id);
        assert.match(clinicJobId, /^mhc_[0-9a-f-]{36}$/);
        assert.equal(req.headers["idempotency-key"], clinicJobId, "Idempotency-Key = Clinic job id");
        assert.equal(req.headers.authorization, "Bearer fixture-token");
        assert.deepEqual(Object.keys(body).sort(), ["id", "metadata", "projectId", "requestedTenantId", "residencyCell"]);
        assert.equal(body.projectId, "switch_fixture");
        assert.equal(body.residencyCell, "fixture-cell");
        assert.equal(body.requestedTenantId, operator.tenantId);
        assert.deepEqual(body.metadata, {
          organizationName: "Fixture Clinic Org",
          vertical: "PHARMACY",
          sourceKind: "CSV",
        });

        assert.deepEqual(db.jobWrites(), [], "zero Clinic job writes when delegate is ON");
        assert.deepEqual(db.writes().map((c) => `${c.model}.${c.op}`), ["mhAuditEvent.create"]);
        const ref = await store.find(clinicJobId);
        assert.equal(ref?.status, "LINKED");
        assert.equal(ref?.hubJobId, clinicJobId, "real Q-422 Hub returns the requested id as the Hub job id");
        assert.equal(res.hubJobId, clinicJobId);
        assert.equal(res.clinicJobId, clinicJobId);
        assert.equal(res.delegated, true);
      },
    );
  });

  it("flag ON timeout path: POST times out, GET re-reads the SAME key, no second POST, zero Clinic job writes", async () => {
    const db = recordingPrisma();
    const store = new InMemoryHubJobRefStore();
    const requests: ServerRequest[] = [];
    const jobs = new Map<string, Record<string, unknown>>();
    await withHubServer(
      (req, res, raw) => {
        requests.push({ method: req.method ?? "", url: req.url ?? "", headers: req.headers, body: raw });
        if (req.method === "POST" && req.url === "/api/v1/migration/jobs") {
          const body = JSON.parse(raw) as Record<string, unknown>;
          const key = String(body.id);
          jobs.set(key, {
            id: key,
            projectId: body.projectId,
            residencyCell: body.residencyCell,
            tenantId: body.requestedTenantId ?? null,
            metadata: body.metadata ?? null,
          });
          // Deliberately slower than the client timeout: the creation reaches the Hub but the response is lost.
          const timer = setTimeout(() => {
            if (res.destroyed || res.writableEnded) return;
            try {
              res.writeHead(201, { "content-type": "application/json" });
              res.end(JSON.stringify({ job: jobs.get(key), replayed: false, phi: false }));
            } catch {
              /* client already aborted */
            }
          }, 400);
          timer.unref?.();
          return;
        }
        if (req.method === "GET" && req.url?.startsWith("/api/v1/migration/jobs/")) {
          const id = decodeURIComponent(req.url.slice("/api/v1/migration/jobs/".length));
          const job = jobs.get(id);
          if (!job) {
            res.writeHead(404, { "content-type": "application/json" });
            res.end(JSON.stringify({ error: "NOT_FOUND" }));
            return;
          }
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ job, replayed: false, phi: false }));
          return;
        }
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "NOT_FOUND" }));
      },
      async (baseUrl) => {
        const client = new MigrationHubJobClient({
          baseUrl,
          serviceToken: "fixture-token",
          residencyCell: "fixture-cell",
          timeoutMs: 100,
        });
        const res = (await realService(db, client, store).createJob(operator, {
          organizationName: "Fixture Clinic Org",
          vertical: "PHARMACY",
          sourceKind: "CSV",
          switchProjectId: "switch_fixture",
        })) as unknown as Record<string, unknown>;

        assert.deepEqual(
          requests.map((r) => r.method),
          ["POST", "GET"],
          "a timed-out POST is followed by a GET by key, never by a fresh key",
        );
        const clinicJobId = String((JSON.parse(requests[0]!.body) as Record<string, unknown>).id);
        assert.equal(requests[1]!.url, `/api/v1/migration/jobs/${clinicJobId}`);
        assert.equal(requests[0]!.headers["idempotency-key"], clinicJobId);
        assert.equal(requests[1]!.headers["idempotency-key"], clinicJobId);
        assert.equal(new Set(requests.map((r) => r.headers["idempotency-key"])).size, 1);
        assert.equal(res.hubJobId, clinicJobId);
        const ref = await store.find(clinicJobId);
        assert.equal(ref?.status, "LINKED");
        assert.equal(ref?.hubJobId, clinicJobId);
        assert.deepEqual(db.jobWrites(), [], "zero Clinic job writes on the timeout path");
      },
    );
  });

  it("Hub refusal body is not echoed into the Clinic error (no token / Hub detail leak)", async () => {
    const db = recordingPrisma();
    const store = new InMemoryHubJobRefStore();
    const { http } = stubHttp(() => ({
      status: 409,
      body: JSON.stringify({ error: "IDEMPOTENCY_KEY_REUSED", echo: "Bearer fixture-token", detail: "secret-echo" }),
    }));
    const client = new MigrationHubJobClient(CONFIG, http);
    await assert.rejects(
      () =>
        realService(db, client, store).createJob(operator, {
          organizationName: "Fixture Clinic Org",
          vertical: "PHARMACY",
          sourceKind: "CSV",
          switchProjectId: "switch_fixture",
        }),
      (e: unknown) => {
        const err = e as { getStatus(): number; getResponse(): Record<string, unknown> };
        assert.equal(err.getStatus(), 409);
        assert.equal(err.getResponse().code, "MIGRATION_HUB_IDEMPOTENCY_KEY_REUSED");
        assert.doesNotMatch(JSON.stringify(err.getResponse()), /fixture-token|secret-echo|Bearer/);
        return true;
      },
    );
    assert.deepEqual(db.jobWrites(), []);
  });
});
