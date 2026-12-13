import { ConflictException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { signEvidenceRequest } from "../kiorly/attribution-evidence.service";
import { statementSigningSecret } from "../kiorly/commission-statement-signing.contract";
import { marketplaceApiBase } from "../marketplace/kiorly-connect.service";

/**
 * Medical travel agencies ask this organisation for a consultation or a nursing visit through Kiorly; the patient agrees there before the
 * organisation can see it. Kiorly keeps the requests: this lists and answers them over the signed partner API (`X-Kiorly-Org-Ref` = tenant).
 * Nothing is stored in the Clinic. MODE mock (default, workspace rule) or real (`KIORLY_AGENCY_REQUESTS_MODE=real`).
 */
export type AgencyRequest = {
  id: string;
  product: "CLINIC" | "NURSE";
  service: string;
  status: "REQUESTED" | "ACCEPTED";
  preferredAt: string | null;
  scheduledAt: string | null;
  patientName: string | null;
  agency: { nameEn: string; nameAr: string; supportContact: string | null } | null;
};
export type AgencyAnswer = { status: "ACCEPTED" | "DECLINED" | "COMPLETED"; scheduledAt?: string };

export interface AgencyRequestsClient {
  list(tenantId: string): Promise<AgencyRequest[]>;
  respond(tenantId: string, id: string, answer: AgencyAnswer): Promise<void>;
}
export const AGENCY_REQUESTS_CLIENT = Symbol("AGENCY_REQUESTS_CLIENT");

const PATH = "/vertical/medical-travel/coordinations"; // appended to the Kiorly API base, which ends in /api/v1
const gone = () => new NotFoundException({ code: "AGENCY_REQUEST_NOT_FOUND", message: "The request is no longer open" });
const moved = () => new ConflictException({ code: "AGENCY_REQUEST_STATE", message: "The request has already moved on" });

/** Synthetic requests, one set per organisation, held in memory. */
export class MockAgencyRequestsClient implements AgencyRequestsClient {
  private readonly rows = new Map<string, Array<Omit<AgencyRequest, "status"> & { status: string }>>();

  private of(tenantId: string) {
    let r = this.rows.get(tenantId);
    type Stored = Omit<AgencyRequest, "status"> & { status: string };
    if (!r) {
      const agency = { nameEn: "Synthetic Travel", nameAr: "سفر تجريبي", supportContact: "+20000000000" };
      const seed: Stored[] = [
        { id: "mock-request-1", product: "CLINIC", service: "CONSULTATION", status: "REQUESTED", preferredAt: "2027-03-01T09:00:00.000Z", scheduledAt: null, patientName: "Synthetic Person", agency },
        { id: "mock-request-2", product: "NURSE", service: "NURSING_VISIT", status: "REQUESTED", preferredAt: null, scheduledAt: null, patientName: "Second Person", agency },
      ];
      r = seed;
      this.rows.set(tenantId, r);
    }
    return r;
  }

  async list(tenantId: string): Promise<AgencyRequest[]> {
    return this.of(tenantId).filter((x) => x.status === "REQUESTED" || x.status === "ACCEPTED") as AgencyRequest[];
  }

  async respond(tenantId: string, id: string, answer: AgencyAnswer): Promise<void> {
    const row = this.of(tenantId).find((x) => x.id === id);
    if (!row) throw gone();
    if (row.status !== (answer.status === "COMPLETED" ? "ACCEPTED" : "REQUESTED")) throw moved();
    row.status = answer.status;
    if (answer.scheduledAt) row.scheduledAt = answer.scheduledAt;
  }
}

export class RealAgencyRequestsClient implements AgencyRequestsClient {
  constructor(private readonly env: Record<string, string | undefined> = process.env, private readonly fetchImpl: typeof fetch = fetch) {}

  private async call(tenantId: string, method: "GET" | "POST", path: string, body?: unknown): Promise<unknown> {
    const base = marketplaceApiBase(this.env);
    const secret = statementSigningSecret(this.env.KIORLY_OUTBOX_WEBHOOK_SECRET?.trim() ?? "", this.env);
    if (!base || !secret) throw new ServiceUnavailableException({ code: "AGENCY_REQUESTS_NOT_CONFIGURED", message: "Kiorly is not connected yet" });
    const url = new URL(`${base}${path}`);
    const raw = body === undefined ? undefined : JSON.stringify(body);
    const headers = signEvidenceRequest({ secret, clientKey: this.env.KIORLY_EVIDENCE_CLIENT_KEY?.trim() || this.env.KIORLY_MARKETPLACE_CLIENT_KEY?.trim() || "kx_dev_client", method, path: url.pathname, orgRef: tenantId, body: raw });
    const res = await this.fetchImpl(url, { method, headers: { ...headers, accept: "application/json", ...(raw ? { "content-type": "application/json" } : {}) }, body: raw, signal: AbortSignal.timeout(8000) }).catch(() => null);
    // never echo the cause: it could carry the URL or the body
    if (res?.status === 404 && method === "POST") throw gone();
    if (res?.status === 409) throw moved();
    if (!res?.ok) throw new ServiceUnavailableException({ code: "AGENCY_REQUESTS_UNAVAILABLE", message: "Kiorly could not be reached" });
    return res.json().catch(() => null);
  }

  async list(tenantId: string): Promise<AgencyRequest[]> {
    const json = await this.call(tenantId, "GET", PATH);
    return Array.isArray(json) ? (json as AgencyRequest[]) : [];
  }

  async respond(tenantId: string, id: string, answer: AgencyAnswer): Promise<void> {
    await this.call(tenantId, "POST", `${PATH}/${encodeURIComponent(id)}/response`, answer);
  }
}

export function agencyRequestsClientFromEnv(env: Record<string, string | undefined> = process.env): AgencyRequestsClient {
  return (env.KIORLY_AGENCY_REQUESTS_MODE ?? "mock").trim().toLowerCase() === "real" ? new RealAgencyRequestsClient(env) : new MockAgencyRequestsClient();
}
