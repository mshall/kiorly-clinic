import { ServiceUnavailableException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { signEvidenceRequest } from "../kiorly/attribution-evidence.service";
import { statementSigningSecret } from "../kiorly/commission-statement-signing.contract";
import { marketplaceApiBase } from "../marketplace/kiorly-connect.service";

/**
 * Provider side of the Kiorly Digital Health Passport (kiorly-marketplace Docs/HEALTH_PASSPORT.md): redeem a scanned `kxhp1` token and poll the patient's approval.
 * MODE mock (default, workspace rule) or real (`KIORLY_PASSPORT_MODE=real`): the real client signs like the other Kiorly partner calls (`signKiorlyRequest` scheme: client key, timestamp, nonce, signature,
 * `X-Kiorly-Org-Ref` = tenant) against `KIORLY_API_BASE_URL`. The token is never logged, stored or put in an error.
 */
export type PassportField = "name" | "dob" | "sex" | "phone" | "nationalIdLast4" | "nationalIdFull";

export interface PassportReleasedFields {
  name?: { ar?: string; en?: string };
  dob?: string;
  sex?: "MALE" | "FEMALE";
  phone?: string;
  nationalIdLast4?: string;
  nationalIdFull?: string;
}

export interface PassportGranted {
  kind: "GRANTED";
  kiorlyPatientRef: string;
  subjectKind: "SELF" | "DEPENDANT";
  purpose?: string;
  grantedFields: string[];
  notGrantedFields: string[];
  fields: PassportReleasedFields;
}
export interface PassportPending { kind: "PENDING"; approvalId: string; expiresAt: string; pollAfterSeconds: number }
export type PassportRefusalCode =
  | "PASSPORT_TOKEN_INVALID" | "PASSPORT_TOKEN_EXPIRED" | "PASSPORT_TOKEN_REPLAYED" | "PASSPORT_TOKEN_REVOKED" | "PASSPORT_WRONG_SCOPE"
  | "PASSPORT_WRONG_PURPOSE" | "PASSPORT_SUBJECT_UNAVAILABLE" | "PASSPORT_GRANT_REQUIRED" | "PARTNER_RATE_LIMITED" | "PASSPORT_UNAVAILABLE";
export interface PassportRefused { kind: "REFUSED"; code: PassportRefusalCode }
export type PassportRedeemResult = PassportGranted | PassportPending | PassportRefused;
export type PassportPollResult = PassportGranted | PassportPending | { kind: "DENIED" | "EXPIRED" | "REVOKED" | "ALREADY_DELIVERED" | "NOT_FOUND" } | PassportRefused;

export interface MarketplacePassportClient {
  readonly mode: "mock" | "real";
  redeem(i: { tenantId: string; token: string; requestedFields: PassportField[]; purpose?: string; providerName?: string }): Promise<PassportRedeemResult>;
  poll(i: { tenantId: string; approvalId: string }): Promise<PassportPollResult>;
}
export const MARKETPLACE_PASSPORT_CLIENT = Symbol("KIORLY_PASSPORT_CLIENT");

// ---------------------------------------------------------------------------------------------------------------------------------- mock

/** Identities the mock can release (synthetic people). `kxhp1.mock.<scenario>.<seed>[.<nonce>]`. */
export const MOCK_PASSPORT_IDENTITIES: Record<string, PassportReleasedFields> = {
  a: { name: { ar: "منى حسن علي", en: "Mona Hassan Ali" }, dob: "1990-05-17", sex: "FEMALE", phone: "+201000000111", nationalIdLast4: "4567" },
  b: { name: { ar: "كريم عادل مراد", en: "Karim Adel Mourad" }, dob: "1985-02-03", sex: "MALE", phone: "+201000000222", nationalIdLast4: "1122" },
  c: { name: { ar: "ليلى سامي نصر", en: "Layla Sami Nasr" }, dob: "2001-11-30", sex: "FEMALE", phone: "+201000000333", nationalIdLast4: "7788" },
};

/** Mock scenarios: valid (pending, then approved), granted (grant exists: released at once), partial (only name and date of birth granted), denied, expired, replayed, revoked, wrongscope, wrongpurpose, invalid, subject, grantrequired, ratelimited. */
export class MockMarketplacePassportClient implements MarketplacePassportClient {
  readonly mode = "mock" as const;
  private readonly consumed = new Set<string>();
  private readonly approvals = new Map<string, { tenantId: string; scenario: string; seed: string; polls: number }>();
  private seq = 0;
  constructor(private readonly opts: { identities?: Record<string, PassportReleasedFields>; approveAfterPolls?: number } = {}) {}

  private identity(seed: string): PassportReleasedFields { return (this.opts.identities ?? MOCK_PASSPORT_IDENTITIES)[seed] ?? (this.opts.identities ?? MOCK_PASSPORT_IDENTITIES).a ?? MOCK_PASSPORT_IDENTITIES.a!; }

  private ref(tenantId: string, seed: string): string {
    // per provider (tenant) pseudonym, stable for this tenant, different for every other one
    return `kxpr_${createHash("sha256").update(`mock|${tenantId}|${seed}`).digest("base64url").slice(0, 22)}`;
  }

  private release(tenantId: string, seed: string, scenario: string, requested: PassportField[]): PassportGranted {
    const all = this.identity(seed);
    const allowed: PassportField[] = scenario === "partial" ? ["name", "dob"] : ["name", "dob", "sex", "phone", "nationalIdLast4"];
    const granted = requested.filter((f) => allowed.includes(f) && f !== "nationalIdFull");
    const fields: PassportReleasedFields = {};
    for (const f of granted) if (all[f] !== undefined) (fields as Record<string, unknown>)[f] = all[f];
    return { kind: "GRANTED", kiorlyPatientRef: this.ref(tenantId, seed), subjectKind: "SELF", purpose: "IDENTITY_SHARE", grantedFields: granted, notGrantedFields: requested.filter((f) => !granted.includes(f)), fields };
  }

  async redeem(i: { tenantId: string; token: string; requestedFields: PassportField[] }): Promise<PassportRedeemResult> {
    const parts = i.token.trim().split(".");
    if (parts[0] !== "kxhp1" || parts[1] !== "mock" || !parts[2]) return { kind: "REFUSED", code: "PASSPORT_TOKEN_INVALID" };
    const scenario = parts[2]!;
    const seed = parts[3] ?? "a";
    const refusals: Record<string, PassportRefusalCode> = { invalid: "PASSPORT_TOKEN_INVALID", expired: "PASSPORT_TOKEN_EXPIRED", replayed: "PASSPORT_TOKEN_REPLAYED", revoked: "PASSPORT_TOKEN_REVOKED", wrongscope: "PASSPORT_WRONG_SCOPE", wrongpurpose: "PASSPORT_WRONG_PURPOSE", subject: "PASSPORT_SUBJECT_UNAVAILABLE", grantrequired: "PASSPORT_GRANT_REQUIRED", ratelimited: "PARTNER_RATE_LIMITED" };
    if (refusals[scenario]) return { kind: "REFUSED", code: refusals[scenario]! };
    if (!["valid", "granted", "partial", "denied"].includes(scenario)) return { kind: "REFUSED", code: "PASSPORT_TOKEN_INVALID" };
    // single use, exactly like the platform: the second redeem of the same token is a replay
    if (this.consumed.has(i.token)) return { kind: "REFUSED", code: "PASSPORT_TOKEN_REPLAYED" };
    this.consumed.add(i.token);
    if (scenario === "granted") return this.release(i.tenantId, seed, scenario, i.requestedFields);
    this.seq += 1;
    const approvalId = `mockappr_${this.seq}_${createHash("sha256").update(i.token).digest("hex").slice(0, 8)}`;
    this.approvals.set(approvalId, { tenantId: i.tenantId, scenario, seed, polls: 0 });
    return { kind: "PENDING", approvalId, expiresAt: new Date(Date.now() + 600_000).toISOString(), pollAfterSeconds: 1 };
  }

  async poll(i: { tenantId: string; approvalId: string }): Promise<PassportPollResult> {
    const a = this.approvals.get(i.approvalId);
    if (!a || a.tenantId !== i.tenantId) return { kind: "NOT_FOUND" }; // another organisation's id is a 404, like the platform
    a.polls += 1;
    if (a.scenario === "denied") return { kind: "DENIED" };
    if (a.polls <= (this.opts.approveAfterPolls ?? 1)) return { kind: "PENDING", approvalId: i.approvalId, expiresAt: new Date(Date.now() + 600_000).toISOString(), pollAfterSeconds: 1 };
    if (a.polls > (this.opts.approveAfterPolls ?? 1) + 1) return { kind: "ALREADY_DELIVERED" }; // data is released once
    return this.release(i.tenantId, a.seed, a.scenario, ["name", "dob", "sex", "phone", "nationalIdLast4"]);
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------- real

const STATUS_CODES: Record<string, PassportRefusalCode> = {
  PASSPORT_TOKEN_INVALID: "PASSPORT_TOKEN_INVALID", PASSPORT_TOKEN_EXPIRED: "PASSPORT_TOKEN_EXPIRED", PASSPORT_TOKEN_REPLAYED: "PASSPORT_TOKEN_REPLAYED", PASSPORT_TOKEN_REVOKED: "PASSPORT_TOKEN_REVOKED",
  PASSPORT_WRONG_SCOPE: "PASSPORT_WRONG_SCOPE", PASSPORT_WRONG_PURPOSE: "PASSPORT_WRONG_PURPOSE", PASSPORT_SUBJECT_UNAVAILABLE: "PASSPORT_SUBJECT_UNAVAILABLE", PASSPORT_GRANT_REQUIRED: "PASSPORT_GRANT_REQUIRED", PARTNER_RATE_LIMITED: "PARTNER_RATE_LIMITED",
};

export function refusalFromResponse(status: number, body: unknown): PassportRefusalCode {
  const code = (body as { code?: unknown } | null)?.code;
  if (typeof code === "string" && STATUS_CODES[code]) return STATUS_CODES[code]!;
  if (status === 410) return "PASSPORT_TOKEN_EXPIRED";
  if (status === 409) return "PASSPORT_TOKEN_REPLAYED";
  if (status === 401) return "PASSPORT_TOKEN_INVALID";
  if (status === 429) return "PARTNER_RATE_LIMITED";
  return "PASSPORT_UNAVAILABLE";
}

/**
 * TEMPORARY (readers-first deploy sequencing, 20 Dec 2026): the marketplace still emits the legacy-spelled key on the redeem
 * and poll response until its rename PR merges. Prefer kiorlyPatientRef; fall back to the old key ONLY here.
 * TODO(remove with the marketplace passport-redeem rename PR): delete the fallback so only kiorlyPatientRef is read.
 */
export function readRedeemPatientRef(b: Record<string, unknown>): unknown {
  return b.kiorlyPatientRef ?? b.kiorexPatientRef;
}

/** Platform answer to the shape this module uses; fields not granted are absent, nothing is guessed. */
export function normalizeGranted(body: unknown): PassportGranted | null {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== "object" || typeof readRedeemPatientRef(b) !== "string") return null;
  const f = (b.fields && typeof b.fields === "object" ? b.fields : {}) as Record<string, unknown>;
  const name = f.name as { ar?: unknown; en?: unknown } | undefined;
  const fields: PassportReleasedFields = {};
  if (name && (typeof name.ar === "string" || typeof name.en === "string")) fields.name = { ...(typeof name.ar === "string" ? { ar: name.ar } : {}), ...(typeof name.en === "string" ? { en: name.en } : {}) };
  if (typeof f.dob === "string") fields.dob = f.dob;
  if (f.sex === "MALE" || f.sex === "FEMALE") fields.sex = f.sex;
  if (typeof f.phone === "string") fields.phone = f.phone;
  if (typeof f.nationalIdLast4 === "string") fields.nationalIdLast4 = f.nationalIdLast4;
  if (typeof f.nationalIdFull === "string") fields.nationalIdFull = f.nationalIdFull;
  const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return { kind: "GRANTED", kiorlyPatientRef: readRedeemPatientRef(b) as string, subjectKind: b.subjectKind === "DEPENDANT" ? "DEPENDANT" : "SELF", purpose: typeof b.purpose === "string" ? b.purpose : undefined, grantedFields: strs(b.grantedFields), notGrantedFields: strs(b.notGrantedFields), fields };
}

export class RealMarketplacePassportClient implements MarketplacePassportClient {
  readonly mode = "real" as const;
  constructor(private readonly env: Record<string, string | undefined> = process.env, private readonly fetchImpl: typeof fetch = fetch) {}

  private async call(tenantId: string, method: "GET" | "POST", path: string, body?: unknown): Promise<{ status: number; json: unknown }> {
    const base = marketplaceApiBase(this.env);
    const secret = statementSigningSecret(this.env.KIORLY_OUTBOX_WEBHOOK_SECRET?.trim() ?? "", this.env);
    if (!base || !secret) throw new ServiceUnavailableException({ code: "PASSPORT_NOT_CONFIGURED", message: "The Kiorly Health Passport is not connected yet" });
    const url = new URL(`${base}${path}`);
    const raw = body === undefined ? undefined : JSON.stringify(body);
    const headers = signEvidenceRequest({ secret, clientKey: this.env.KIORLY_PASSPORT_CLIENT_KEY?.trim() || this.env.KIORLY_EVIDENCE_CLIENT_KEY?.trim() || this.env.KIORLY_MARKETPLACE_CLIENT_KEY?.trim() || "kx_dev_client", method, path: url.pathname, orgRef: tenantId, body: raw });
    try {
      const res = await this.fetchImpl(url, { method, headers: { ...headers, accept: "application/json", ...(raw ? { "content-type": "application/json" } : {}) }, body: raw, signal: AbortSignal.timeout(8000) });
      const json = await res.json().catch(() => null);
      return { status: res.status, json };
    } catch {
      // never echo the cause: it could carry the URL or body
      throw new ServiceUnavailableException({ code: "PASSPORT_UNAVAILABLE", message: "The Kiorly Health Passport could not be reached" });
    }
  }

  async redeem(i: { tenantId: string; token: string; requestedFields: PassportField[]; purpose?: string; providerName?: string }): Promise<PassportRedeemResult> {
    const { status, json } = await this.call(i.tenantId, "POST", "/partner/passport/redeem", { token: i.token, providerProduct: "CLINIC", requestedFields: i.requestedFields, ...(i.purpose ? { purpose: i.purpose } : {}), ...(i.providerName ? { providerName: i.providerName } : {}) });
    if (status === 200) { const g = normalizeGranted(json); return g ?? { kind: "REFUSED", code: "PASSPORT_UNAVAILABLE" }; }
    if (status === 202) {
      const b = json as { approvalId?: unknown; expiresAt?: unknown; pollAfterSeconds?: unknown } | null;
      if (b && typeof b.approvalId === "string") return { kind: "PENDING", approvalId: b.approvalId, expiresAt: typeof b.expiresAt === "string" ? b.expiresAt : new Date(Date.now() + 600_000).toISOString(), pollAfterSeconds: Number(b.pollAfterSeconds) > 0 ? Number(b.pollAfterSeconds) : 4 };
      return { kind: "REFUSED", code: "PASSPORT_UNAVAILABLE" };
    }
    return { kind: "REFUSED", code: refusalFromResponse(status, json) };
  }

  async poll(i: { tenantId: string; approvalId: string }): Promise<PassportPollResult> {
    const { status, json } = await this.call(i.tenantId, "GET", `/partner/passport/approvals/${encodeURIComponent(i.approvalId)}`);
    if (status === 404) return { kind: "NOT_FOUND" };
    if (status === 200) {
      const st = (json as { status?: unknown } | null)?.status;
      if (st === "DENIED" || st === "EXPIRED" || st === "REVOKED" || st === "ALREADY_DELIVERED") return { kind: st };
      const g = normalizeGranted(json);
      return g ?? { kind: "REFUSED", code: "PASSPORT_UNAVAILABLE" };
    }
    if (status === 202) {
      const b = json as { expiresAt?: unknown; pollAfterSeconds?: unknown } | null;
      return { kind: "PENDING", approvalId: i.approvalId, expiresAt: typeof b?.expiresAt === "string" ? b.expiresAt : new Date(Date.now() + 600_000).toISOString(), pollAfterSeconds: Number(b?.pollAfterSeconds) > 0 ? Number(b?.pollAfterSeconds) : 4 };
    }
    if (status === 410) return { kind: "EXPIRED" };
    return { kind: "REFUSED", code: refusalFromResponse(status, json) };
  }
}

/** `KIORLY_PASSPORT_MODE=mock|real`, default mock. */
export function passportClientFromEnv(env: Record<string, string | undefined> = process.env): MarketplacePassportClient {
  return (env.KIORLY_PASSPORT_MODE ?? "mock").trim().toLowerCase() === "real" ? new RealMarketplacePassportClient(env) : new MockMarketplacePassportClient();
}
