/**
 * TEMPORARY_FACADE (ADR-211) → Hub handover step 2 (Q-332): Clinic client for the Migration Hub job API.
 *
 * Used only when `migration.hub.delegate` is ON. The Hub is the single writer of the job; Clinic keeps only the Hub
 * job id (through the `HubJobRefStore` seam, see hub-job-ref.store.ts).
 *
 * Contract = Q-422 (`cursor/q422-hub-idempotency`): `POST /api/v1/migration/jobs` honours `Idempotency-Key`
 * (same key + same body replays the original job with 200 `{replayed:true}`; same key + different body is 409
 * `IDEMPOTENCY_KEY_REUSED`; a taken `id` is 409 `DUPLICATE_JOB`) and accepts optional delegate metadata.
 *
 * Idempotency: the key is the Clinic job id, minted once by the caller. It is sent as `Idempotency-Key` and as the
 * requested Hub job id, so `GET /jobs/:key` re-reads a create whose response was lost. A timeout / network failure /
 * 5xx re-reads by that same key and only re-POSTs when the key is confirmed absent; this module never mints a key.
 *
 * Configuration by env reference only (the deploy injects it; nothing in code). Missing config ⇒ no client ⇒ the
 * delegate path fails closed (`MIGRATION_HUB_NOT_CONFIGURED`), never falling back to a Clinic job write.
 */

export type HubHttpRequest = {
  method: "GET" | "POST";
  url: string;
  headers: Record<string, string>;
  body?: string;
  timeoutMs: number;
};

/** Throws on timeout or network failure; any HTTP status is a response. */
export type HubHttp = (req: HubHttpRequest) => Promise<{ status: number; body: string }>;

export type MigrationHubClientConfig = {
  baseUrl: string;
  serviceToken: string;
  residencyCell: string;
  timeoutMs: number;
};

/**
 * Business context of the job (Hub `metadata`). Never patient data. Hub `scope` is never sent: Clinic `scopeJson` is
 * free-form operator JSON, so it stays in Clinic until a fixed, PHI-free schema exists.
 */
export type HubJobMetadata = {
  organizationName: string;
  vertical: string;
  sourceKind: string;
};

export type HubCreateJobInput = {
  projectId: string;
  residencyCell: string;
  requestedTenantId?: string | null;
  metadata?: HubJobMetadata | null;
};

export type HubJob = {
  id: string;
  projectId?: string;
  residencyCell?: string;
  tenantId?: string | null;
  /** Hub normalises stored metadata to include `scope` (Clinic never sends it; it is ignored when matching a request). */
  metadata?: (HubJobMetadata & { scope?: Record<string, unknown> }) | null;
};

export type HubCallResult =
  | { kind: "ok"; job: HubJob; replayed?: boolean }
  | { kind: "not_found" }
  | { kind: "rejected"; status: number; code: string }
  | { kind: "unavailable"; reason: "timeout" | "network" | "server"; status?: number };

export type HubJobApi = {
  readonly residencyCell: string;
  createJob(input: HubCreateJobInput, idempotencyKey: string): Promise<HubCallResult>;
  getJobByKey(idempotencyKey: string): Promise<HubCallResult>;
};

/** Nest injection token for the optional Hub job client (null when not configured). */
export const MIGRATION_HUB_JOB_CLIENT = Symbol("MIGRATION_HUB_JOB_CLIENT");

const DEFAULT_TIMEOUT_MS = 5000;
const MAX_TIMEOUT_MS = 30000;
const JOBS_PATH = "/api/v1/migration/jobs";
/** Q-422 error codes are upper-case tokens; anything else from the Hub is not surfaced. */
const SAFE_ERROR_CODE = /^[A-Z][A-Z0-9_]{0,63}$/;

/** IR finding 3: plain http is accepted ONLY for loopback (local stub/tests); every other host must be https. */
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function normalizeBaseUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol === "http:") {
      if (!LOOPBACK_HOSTS.has(url.hostname.toLowerCase())) return null;
    } else if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

/** Env-only config: URL + service token + residency cell are all required; absent/invalid ⇒ null (fail closed). */
export function migrationHubClientConfig(env: NodeJS.ProcessEnv = process.env): MigrationHubClientConfig | null {
  const baseUrl = normalizeBaseUrl(env.MIGRATION_HUB_URL);
  const serviceToken = env.MIGRATION_HUB_TOKEN?.trim();
  const residencyCell = env.MIGRATION_HUB_RESIDENCY_CELL?.trim();
  if (!baseUrl || !serviceToken || !residencyCell) return null;
  // A bearer token is one visible-ASCII token (no whitespace/control characters); the value is never logged.
  if (!/^[\x21-\x7e]+$/.test(serviceToken)) return null;
  const raw = Number(env.MIGRATION_HUB_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(raw) && raw > 0 ? Math.min(Math.trunc(raw), MAX_TIMEOUT_MS) : DEFAULT_TIMEOUT_MS;
  return { baseUrl, serviceToken, residencyCell, timeoutMs };
}

export const fetchHubHttp: HubHttp = async (r) => {
  const res = await fetch(r.url, {
    method: r.method,
    headers: r.headers,
    body: r.body,
    signal: AbortSignal.timeout(r.timeoutMs),
  });
  return { status: res.status, body: await res.text() };
};

function parse(body: string): Record<string, unknown> {
  try {
    const v = JSON.parse(body) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Surface only a safe error-code token; never echo Hub response text, request bodies or credentials. */
function errorCode(body: string): string {
  const v = parse(body);
  return typeof v.error === "string" && SAFE_ERROR_CODE.test(v.error) ? v.error : "UNKNOWN";
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function readJob(raw: unknown): HubJob | null {
  if (!isPlainObject(raw) || typeof raw.id !== "string" || !raw.id) return null;
  const job: HubJob = { id: raw.id };
  if (typeof raw.projectId === "string") job.projectId = raw.projectId;
  if (typeof raw.residencyCell === "string") job.residencyCell = raw.residencyCell;
  if ("tenantId" in raw) job.tenantId = typeof raw.tenantId === "string" ? raw.tenantId : null;
  if ("metadata" in raw) {
    job.metadata = isPlainObject(raw.metadata)
      ? (raw.metadata as HubJobMetadata & { scope?: Record<string, unknown> })
      : null;
  }
  return job;
}

/** Only these three metadata fields leave Clinic (no `scope`, nothing else by accident). */
function wireMetadata(m: HubJobMetadata): HubJobMetadata {
  return { organizationName: m.organizationName, vertical: m.vertical, sourceKind: m.sourceKind };
}

function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (isPlainObject(v)) return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical(v[k])]));
  return v;
}

/** The compared metadata fields, Hub-normalised (trimmed name). `scope` is ignored: Clinic never sends it. */
function comparableMetadata(m: Partial<HubJobMetadata> | null | undefined, trimName: boolean): unknown {
  if (!m) return null;
  const name = typeof m.organizationName === "string" && trimName ? m.organizationName.trim() : m.organizationName;
  return canonical({ organizationName: name, vertical: m.vertical, sourceKind: m.sourceKind });
}

/** True when the job stored under `key` is the job this request asks for (a DUPLICATE_JOB is only accepted on a match). */
function matchesRequest(job: HubJob, input: HubCreateJobInput, key: string): boolean {
  if (job.id !== key) return false;
  if (job.projectId !== input.projectId.trim() || job.residencyCell !== input.residencyCell.trim()) return false;
  // IR finding 2: compare the tenant STRICTLY on both sides — a tenant-less request (null) accepts only a tenant-less stored job,
  // and a tenant request accepts only that exact tenant. (Previously a tenant-carrying job matched a tenant-less request.)
  const tenant = (input.requestedTenantId ?? "").trim() || null;
  const jobTenant = typeof job.tenantId === "string" && job.tenantId.trim() ? job.tenantId.trim() : null;
  if (jobTenant !== tenant) return false;
  return JSON.stringify(comparableMetadata(job.metadata, false)) === JSON.stringify(comparableMetadata(input.metadata, true));
}

export class MigrationHubJobClient implements HubJobApi {
  constructor(
    private readonly config: MigrationHubClientConfig,
    private readonly http: HubHttp = fetchHubHttp,
  ) {}

  get residencyCell(): string {
    return this.config.residencyCell;
  }

  private headers(idempotencyKey: string): Record<string, string> {
    return {
      authorization: `Bearer ${this.config.serviceToken}`,
      "content-type": "application/json",
      "idempotency-key": idempotencyKey,
    };
  }

  private async call(req: Omit<HubHttpRequest, "timeoutMs">): Promise<HubCallResult> {
    let res: { status: number; body: string };
    try {
      res = await this.http({ ...req, timeoutMs: this.config.timeoutMs });
    } catch (e) {
      const name = (e as { name?: string })?.name;
      return { kind: "unavailable", reason: name === "TimeoutError" || name === "AbortError" ? "timeout" : "network" };
    }
    if (res.status >= 500) return { kind: "unavailable", reason: "server", status: res.status };
    if (res.status === 404) return { kind: "not_found" };
    if (res.status === 200 || res.status === 201) {
      const body = parse(res.body);
      const job = readJob(body.job);
      if (job) return { kind: "ok", job, ...(body.replayed === true ? { replayed: true } : {}) };
      return { kind: "unavailable", reason: "server", status: res.status };
    }
    return { kind: "rejected", status: res.status, code: errorCode(res.body) };
  }

  createJob(input: HubCreateJobInput, idempotencyKey: string): Promise<HubCallResult> {
    return this.call({
      method: "POST",
      url: `${this.config.baseUrl}${JOBS_PATH}`,
      headers: this.headers(idempotencyKey),
      body: JSON.stringify({
        id: idempotencyKey,
        projectId: input.projectId,
        residencyCell: input.residencyCell,
        requestedTenantId: input.requestedTenantId ?? null,
        ...(input.metadata ? { metadata: wireMetadata(input.metadata) } : {}),
      }),
    });
  }

  getJobByKey(idempotencyKey: string): Promise<HubCallResult> {
    return this.call({
      method: "GET",
      url: `${this.config.baseUrl}${JOBS_PATH}/${encodeURIComponent(idempotencyKey)}`,
      headers: this.headers(idempotencyKey),
    });
  }
}

/**
 * Final (non-retryable) create failures:
 *  - `idempotency_key_reused`: Hub 409 IDEMPOTENCY_KEY_REUSED (same key, different request);
 *  - `duplicate_job_mismatch`: Hub 409 DUPLICATE_JOB and the job stored under the key is not this request;
 *  - `invalid_request`: Hub 400 (IDEMPOTENCY_KEY_INVALID, UNKNOWN_FIELDS, METADATA_INVALID, INVALID_INPUT, …);
 *  - `rejected`: any other refusal (auth, policy).
 */
export type HubCreateFailureReason = "idempotency_key_reused" | "duplicate_job_mismatch" | "invalid_request" | "rejected";

export type HubCreateOutcome =
  | { ok: true; hubJobId: string; replayed: boolean; posts: number; reads: number }
  | { ok: false; reason: "unavailable"; posts: number; reads: number }
  | {
      ok: false;
      reason: HubCreateFailureReason;
      status: number;
      code: string;
      posts: number;
      reads: number;
    };

function refusalReason(r: { status: number; code: string }): HubCreateFailureReason {
  if (r.code === "IDEMPOTENCY_KEY_REUSED") return "idempotency_key_reused";
  if (r.status === 400) return "invalid_request";
  return "rejected";
}

/**
 * Create a Hub job exactly once for `idempotencyKey`.
 *  - 201 is a first create; 200 `replayed:true` is the Hub replaying the original job for the same key and request.
 *  - Lost or failed responses (timeout, network, 5xx incl. 503 JOB_STORE_UNAVAILABLE) and retryable POST refusals
 *    (408, 429) re-read the key. A stored job found under the key is accepted ONLY when it matches this request
 *    (`matchesRequest`: id = key, project/cell/tenant/metadata); a different job stored under the key fails closed
 *    `duplicate_job_mismatch` (409 `DUPLICATE_JOB` fallback, never linked to our ref). 408/429 retry the POST only
 *    when the key is confirmed absent; timeout/5xx retry it (same key and body, bounded by `maxPosts`) when the
 *    re-read says absent OR failed — the Hub's own (key, body) idempotency makes the same-body replay safe.
 *  - 409 DUPLICATE_JOB re-reads the key and is accepted only when the stored job matches this request.
 *  - Every other refusal on the FIRST, unambiguous POST is final: no re-read, no retry (409 IDEMPOTENCY_KEY_REUSED, 400s, auth).
 *  - **After ANY ambiguous POST** (timeout/network/5xx/`unavailable`, or a retryable 408/429 refusal), a later refusal of the retried POST
 *    (or a `not_found` create reply) is NOT a create refusal: it returns `unavailable`, so the caller keeps the ref PENDING and the same
 *    key remains recoverable — the first POST may still land late, so marking the ref REJECTED would orphan a real Hub job (IR finding 1).
 *  - A refused/failed re-read is NOT a create refusal: it returns `unavailable` (the caller keeps the ref PENDING and
 *    the same key remains recoverable), never `rejected` or `duplicate_job_mismatch` (nothing was compared); when the
 *    re-read itself returns a job, that job IS compared and a mismatch is `duplicate_job_mismatch`.
 * The key is never re-minted here: the caller owns it and passes the same value for the whole operation.
 */
export async function createHubJobIdempotent(
  client: HubJobApi,
  input: HubCreateJobInput,
  idempotencyKey: string,
  opts: { maxPosts?: number } = {},
): Promise<HubCreateOutcome> {
  const key = idempotencyKey.trim();
  if (!key) throw new Error("idempotency_key_required");
  const maxPosts = Math.max(1, opts.maxPosts ?? 2);
  let posts = 0;
  let reads = 0;
  // True once any POST was ambiguous (lost response/5xx/408/429): a later refusal must stay recoverable (IR finding 1).
  let ambiguousPost = false;

  while (posts < maxPosts) {
    posts++;
    const created = await client.createJob(input, key);
    if (created.kind === "ok") {
      return { ok: true, hubJobId: created.job.id, replayed: created.replayed === true, posts, reads };
    }
    if (created.kind === "not_found") {
      // A 404 from a retried POST after an ambiguous POST is not proof that nothing was created: keep the ref PENDING.
      if (ambiguousPost) return { ok: false, reason: "unavailable", posts, reads };
      return { ok: false, reason: "rejected", status: 404, code: "NOT_FOUND", posts, reads };
    }
    if (created.kind === "unavailable") ambiguousPost = true;
    // 408 / 429 on POST are retryable like a lost response; every other refusal is final on an unambiguous POST only.
    const retryablePostRefusal = created.kind === "rejected" && (created.status === 408 || created.status === 429);
    if (retryablePostRefusal) ambiguousPost = true;
    if (created.kind === "rejected" && created.code !== "DUPLICATE_JOB" && !retryablePostRefusal) {
      // IR finding 1: after an ambiguous POST the Hub may already own the job; a later 401/403/400/409 refusal of the retried POST
      // (or of the create call) is `unavailable`, never a final rejection that would mark the ref REJECTED.
      if (ambiguousPost) return { ok: false, reason: "unavailable", posts, reads };
      return {
        ok: false,
        reason: refusalReason(created),
        status: created.status,
        code: created.code,
        posts,
        reads,
      };
    }

    reads++;
    const existing = await client.getJobByKey(key);
    if (created.kind === "rejected") {
      // A refused/failed re-read says nothing about the create: keep the ref recoverable with the same key.
      if (existing.kind === "unavailable" || existing.kind === "rejected") {
        return { ok: false, reason: "unavailable", posts, reads };
      }
      if (existing.kind === "ok" && matchesRequest(existing.job, input, key)) {
        return { ok: true, hubJobId: existing.job.id, replayed: true, posts, reads };
      }
      if (created.code !== "DUPLICATE_JOB") {
        // retryable POST refusal (408/429): retry only when the key is confirmed absent.
        if (existing.kind === "not_found") continue;
        // the key is already taken by a job that is not this request.
        return { ok: false, reason: "duplicate_job_mismatch", status: created.status, code: created.code, posts, reads };
      }
      return { ok: false, reason: "duplicate_job_mismatch", status: created.status, code: created.code, posts, reads };
    }

    if (existing.kind === "ok") {
      // A lost POST response may be followed by a stored job under the same key; only accept it when it is THIS request's job.
      // A different job under the key (key reuse / namespace collision) must never be linked to our ref: fail closed like the 409 branch.
      if (matchesRequest(existing.job, input, key)) return { ok: true, hubJobId: existing.job.id, replayed: true, posts, reads };
      return { ok: false, reason: "duplicate_job_mismatch", status: 409, code: "DUPLICATE_JOB", posts, reads };
    }
    if (existing.kind === "rejected") {
      // A refused re-read after a timeout/5xx is not a create refusal (the Hub may own the job; the ref stays PENDING).
      return { ok: false, reason: "unavailable", posts, reads };
    }
    // existing is not_found or unavailable: loop (bounded) and retry the POST with the same key.
  }
  return { ok: false, reason: "unavailable", posts, reads };
}

export function createMigrationHubJobClientFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  http?: HubHttp,
): HubJobApi | null {
  const config = migrationHubClientConfig(env);
  return config ? new MigrationHubJobClient(config, http) : null;
}
