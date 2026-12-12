import { Injectable, Logger } from "@nestjs/common";
import { signKiorlyRequest } from "@kiorly/contracts";
import { providerOnboarding as po, type providerOnboardingWorkflow as wf } from "@kiorly/engines";
import { marketplaceApiBase } from "../../marketplace/kiorly-connect.service";

/**
 * Wave 3: the Clinic mirrors its onboarding record to Kiorly's saved provider application (OB-09) and reads back the server-side activation decision
 * (OB-11), per contracts 1.78.0 openapi/kiorex-provider-onboarding.v1: the product-facing base /api/v1/partners/v1, signed, the organisation from
 * X-Kiorly-Org-Ref only (never a body field). The Clinic only creates, submits and points at its own evidence; a task becomes VERIFIED
 * only by a Kiorly person, and only Kiorly decides activation. Ids, statuses and codes travel; never a name, phone, licence number or document.
 */
export type ContractGate = { gate: string; scope: { level: string; ref: string }; open: boolean; blockedBy?: string[]; policyPackVersion?: string; evaluatedAt: string };
export type PlatformSync = { platformApplicationId: string; platformStatus: string; gates: ContractGate[]; unmetMandatory?: string[]; restrictedCapabilities?: string[] };
/** contracts 1.78.0: the product-facing base under the Kiorly API base. */
export const PARTNER_APPLICATIONS_PREFIX = "/partners/v1/provider-applications";
export type SyncInput = { orgRef: string; record: wf.OnboardingRecord; platformApplicationId: string | null };

export class PlatformApplicationError extends Error {
  constructor(readonly code: string, message: string, readonly status?: number) {
    super(message);
  }
}

export abstract class ProviderApplicationPort {
  abstract readonly mode: "MOCK" | "LIVE";
  abstract sync(i: SyncInput): Promise<PlatformSync>;
}

/** The contract's gate names for the engine's five gates. */
export const CONTRACT_GATE: Record<keyof po.ActivationGates, string> = {
  softwareSubscription: "SOFTWARE_SUBSCRIPTION", marketplaceParticipation: "MARKETPLACE_PARTICIPATION", paymentAcceptance: "PAYMENT_ACCEPTANCE", payoutEligibility: "PAYOUT_ELIGIBILITY", regulatedClinical: "REGULATED_CLINICAL",
};

/** Tests and development (default): no network. Gates as the engine decides them for the record, labelled per the contract. */
@Injectable()
export class MockProviderApplicationPort extends ProviderApplicationPort {
  readonly mode = "MOCK" as const;
  async sync(i: SyncInput): Promise<PlatformSync> {
    const pack = po.packFor(i.record.countryCode);
    const draft = { applicationId: i.record.applicationId, countryCode: i.record.countryCode, verticals: i.record.verticals, organizationType: i.record.organizationType, operatingMode: i.record.operatingMode, status: i.record.status, verificationMode: i.record.verificationMode, tasks: Object.fromEntries(Object.values(i.record.tasks).map((t) => [t.key, t.status])), riskSignals: i.record.riskSignals, ...i.record.facts, policyVersion: i.record.policyVersion } as po.ProviderApplicationDraft;
    const d = po.activationDecision(draft, po.assessRisk(draft, pack), pack);
    const at = new Date().toISOString();
    return {
      platformApplicationId: i.platformApplicationId ?? `pap_mock_${i.orgRef.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100) || "org"}`,
      platformStatus: i.record.status,
      gates: (Object.keys(CONTRACT_GATE) as Array<keyof po.ActivationGates>).map((g) => ({ gate: CONTRACT_GATE[g], scope: { level: "ORGANISATION", ref: i.orgRef }, open: d.gates[g], blockedBy: d.reasons[g].map((r) => r.code), policyPackVersion: i.record.policyVersion, evaluatedAt: at })),
    };
  }
}

type Fetch = typeof fetch;
type LiveConfig = { base: string; clientKey: string; clientSecret: string; fetch?: Fetch; timeoutMs?: number };

/**
 * LIVE: the platform application API with the Kiorly partner request signature (contracts signKiorlyRequest: client key, timestamp, single-use nonce,
 * HMAC over method, full path and body hash) and `X-Kiorly-Org-Ref` = this organisation, as Kiorly verifies partner calls (verifyKiorlyRequest).
 * Creation and submission carry an Idempotency-Key, so a retry never creates a second application.
 */
export class LiveProviderApplicationPort extends ProviderApplicationPort {
  readonly mode = "LIVE" as const;
  private readonly log = new Logger("ProviderApplicationPort(LIVE)");
  constructor(private readonly cfg: LiveConfig) {
    super();
  }

  private async call<T>(orgRef: string, method: "GET" | "POST", path: string, body?: unknown, idempotencyKey?: string): Promise<{ status: number; json: T }> {
    const url = new URL(`${this.cfg.base}${PARTNER_APPLICATIONS_PREFIX}${path}`);
    const raw = body === undefined ? "" : JSON.stringify(body);
    const signed = signKiorlyRequest({ clientKey: this.cfg.clientKey, clientSecret: this.cfg.clientSecret, method, path: url.pathname, body: raw });
    const headers: Record<string, string> = { ...signed.headers, "x-kiorly-org-ref": orgRef, accept: "application/json", ...(raw ? { "content-type": "application/json" } : {}), ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}) };
    const res = await (this.cfg.fetch ?? fetch)(url, { method, headers, ...(raw ? { body: raw } : {}), signal: AbortSignal.timeout(this.cfg.timeoutMs ?? 8000) });
    const text = await res.text();
    let json: unknown = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (res.status >= 400) {
      const code = (json as { code?: string } | null)?.code ?? `HTTP_${res.status}`;
      throw new PlatformApplicationError(code, `provider application ${method} ${url.pathname} answered ${res.status}`, res.status);
    }
    return { status: res.status, json: json as T };
  }

  async sync(i: SyncInput): Promise<PlatformSync> {
    const r = i.record;
    let app: { applicationId: string; status: string; tasks?: Array<{ taskKey: string; status: string }> };
    if (!i.platformApplicationId) {
      const created = await this.call<typeof app>(i.orgRef, "POST", "", { market: r.countryCode, verticals: r.verticals, organizationType: r.organizationType, operatingMode: r.operatingMode }, `kiorly-clinic:create:${i.orgRef}`);
      app = created.json;
    } else {
      app = (await this.call<typeof app>(i.orgRef, "GET", `/${encodeURIComponent(i.platformApplicationId)}`)).json;
    }
    const id = app.applicationId;
    // the Clinic submits once its own record is submitted (the platform refuses an illegal transition with 409: already past it)
    if (r.status !== "DRAFT" && (app.status === "DRAFT" || app.status === "AWAITING_SUBMISSION")) {
      try {
        app = (await this.call<typeof app>(i.orgRef, "POST", `/${encodeURIComponent(id)}/submit`, undefined, `kiorly-clinic:submit:${i.orgRef}`)).json;
      } catch (e) {
        if (!(e instanceof PlatformApplicationError && e.status === 409)) throw e;
      }
    }
    // evidence: a pointer to the Clinic's own PRVER review of that task (opaque; the documents stay in the Clinic)
    const local = Object.values(r.tasks).filter((t) => ["SUBMITTED", "PROCESSING", "VERIFIED"].includes(t.status));
    for (const t of local) {
      const remote = app.tasks?.find((x) => x.taskKey === t.key);
      if (!remote || remote.status !== "REQUIRED") continue;
      try {
        app = (await this.call<typeof app>(i.orgRef, "POST", `/${encodeURIComponent(id)}/tasks/${encodeURIComponent(t.key)}/evidence`, { evidenceRef: `kiorly-clinic:${i.orgRef}:prver:${t.key}` }, `kiorly-clinic:evidence:${i.orgRef}:${t.key}`)).json;
      } catch (e) {
        if (!(e instanceof PlatformApplicationError && (e.status === 409 || e.status === 404))) throw e; // TASK_CLOSED / unknown task: nothing to add
      }
    }
    // contracts 1.78.0: the activation decision { applicationId, risk, unmetMandatory, restrictedCapabilities, gates }
    const d = (await this.call<{ gates?: ContractGate[]; unmetMandatory?: string[]; restrictedCapabilities?: string[] }>(i.orgRef, "GET", `/${encodeURIComponent(id)}/activation-gates`)).json;
    const gates = d?.gates ?? [];
    this.log.debug(`synced ${id} ${app.status} (${gates.filter((g) => g.open).length} gates open)`);
    return { platformApplicationId: id, platformStatus: app.status, gates, unmetMandatory: d?.unmetMandatory ?? [], restrictedCapabilities: d?.restrictedCapabilities ?? [] };
  }
}

/** LIVE only when explicitly configured (KIORLY_PROVIDER_APPLICATIONS_MODE=live) with the Kiorly API base and the partner signing key; else MOCK. */
export function providerApplicationPortFromEnv(env: Record<string, string | undefined> = process.env): ProviderApplicationPort {
  if ((env.KIORLY_PROVIDER_APPLICATIONS_MODE ?? "").trim().toLowerCase() !== "live") return new MockProviderApplicationPort();
  const base = marketplaceApiBase(env);
  const clientKey = env.KIORLY_EVIDENCE_CLIENT_KEY?.trim() || env.KIORLY_MARKETPLACE_CLIENT_KEY?.trim();
  const clientSecret = env.KIORLY_OUTBOX_WEBHOOK_SECRET?.trim();
  if (!base || !clientKey || !clientSecret) return new MockProviderApplicationPort();
  return new LiveProviderApplicationPort({ base, clientKey, clientSecret });
}
