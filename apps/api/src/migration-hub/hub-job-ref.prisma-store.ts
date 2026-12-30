/**
 * Q-332 durable mapping store (Hub handover step 2): Prisma implementation of `HubJobRefStore`.
 *
 * Kept OUTSIDE `hub-client/` on purpose: the Hub client and the ref-store seam stay Prisma-free (architecture guard
 * `single-writer-architecture.node.test.ts`); this file is the only approved place besides `migration-hub.service.ts`
 * that writes an Mh* table, and it writes ONLY `mhHubJobRef` (the durable Clinic job id → Hub job id mapping).
 *
 * The stored row carries ONLY the seven approved fields: clinicJobId (the Idempotency-Key sent to the Hub), hubJobId,
 * status (PENDING | LINKED | REJECTED), tenantId, createdBy, createdAt, updatedAt. No job metadata, no scope/assessment
 * JSON and no PHI; there is deliberately no relation/FK to `MhMigrationJob` (a delegated create writes no Clinic job row).
 *
 * Error mapping (Prisma client error codes, no Prisma runtime import needed):
 *  - createPending duplicate clinicJobId (P2002) → `hub_job_ref_exists`;
 *  - link/markRejected missing ref (P2025) → `hub_job_ref_not_found`;
 *  - link duplicate hubJobId (P2002) → `hub_job_ref_hub_job_id_conflict`;
 *  - every other error propagates unchanged.
 */
import type { PrismaService } from "../prisma/prisma.service";
import type { CreateHubJobRefInput, HubJobRef, HubJobRefStatus, HubJobRefStore } from "./hub-client/hub-job-ref.store";

/** The seven approved columns; every query selects exactly these. */
const REF_SELECT = {
  clinicJobId: true,
  hubJobId: true,
  status: true,
  tenantId: true,
  createdBy: true,
  createdAt: true,
  updatedAt: true,
} as const;

type StoredHubJobRef = {
  clinicJobId: string;
  hubJobId: string | null;
  status: string;
  tenantId: string | null;
  createdBy: string;
  createdAt: Date | string;
  updatedAt: Date | string;
};

const ALLOWED_STATUSES: readonly HubJobRefStatus[] = ["PENDING", "LINKED", "REJECTED"];

function toRef(row: StoredHubJobRef): HubJobRef {
  if (!ALLOWED_STATUSES.includes(row.status as HubJobRefStatus)) throw new Error("hub_job_ref_status_invalid");
  return {
    clinicJobId: row.clinicJobId,
    hubJobId: row.hubJobId,
    status: row.status as HubJobRefStatus,
    tenantId: row.tenantId,
    createdBy: row.createdBy,
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
  };
}

function prismaErrorCode(e: unknown): string | undefined {
  if (typeof e === "object" && e !== null && "code" in e) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}

/** Durable `HubJobRefStore` over the additive `MhHubJobRef` table. */
export class PrismaHubJobRefStore implements HubJobRefStore {
  constructor(private readonly prisma: Pick<PrismaService, "mhHubJobRef">) {}

  async createPending(input: CreateHubJobRefInput): Promise<HubJobRef> {
    const clinicJobId = input.clinicJobId.trim();
    if (!clinicJobId) throw new Error("hub_job_ref_clinic_job_id_required");
    try {
      const row = await this.prisma.mhHubJobRef.create({
        data: { clinicJobId, status: "PENDING", tenantId: input.tenantId, createdBy: input.createdBy },
        select: REF_SELECT,
      });
      return toRef(row);
    } catch (e) {
      if (prismaErrorCode(e) === "P2002") throw new Error("hub_job_ref_exists");
      throw e;
    }
  }

  async link(clinicJobId: string, hubJobId: string): Promise<HubJobRef> {
    const key = clinicJobId.trim();
    const hubId = hubJobId.trim();
    if (!key) throw new Error("hub_job_ref_clinic_job_id_required");
    if (!hubId) throw new Error("hub_job_ref_hub_job_id_required");
    try {
      // tenant-scope: by-id-verified clinicJobId is a server-minted `mhc_<uuid>` primary key (the Hub Idempotency-Key); the row is created PENDING and linked within the same createJob request, and there is no caller-supplied id or cross-tenant read path.
      const row = await this.prisma.mhHubJobRef.update({
        where: { clinicJobId: key },
        data: { status: "LINKED", hubJobId: hubId },
        select: REF_SELECT,
      });
      return toRef(row);
    } catch (e) {
      const code = prismaErrorCode(e);
      if (code === "P2025") throw new Error("hub_job_ref_not_found");
      if (code === "P2002") throw new Error("hub_job_ref_hub_job_id_conflict");
      throw e;
    }
  }

  async markRejected(clinicJobId: string): Promise<HubJobRef> {
    const key = clinicJobId.trim();
    if (!key) throw new Error("hub_job_ref_clinic_job_id_required");
    try {
      // tenant-scope: by-id-verified clinicJobId is the server-minted `mhc_<uuid>` key of this same createJob request (no caller-supplied id, no cross-tenant path).
      const row = await this.prisma.mhHubJobRef.update({
        where: { clinicJobId: key },
        data: { status: "REJECTED" },
        select: REF_SELECT,
      });
      return toRef(row);
    } catch (e) {
      if (prismaErrorCode(e) === "P2025") throw new Error("hub_job_ref_not_found");
      throw e;
    }
  }

  async find(clinicJobId: string): Promise<HubJobRef | null> {
    // tenant-scope: by-id-verified lookup by the server-minted `mhc_<uuid>` primary key; no read route exposes it and no caller-supplied id reaches this store.
    const row = await this.prisma.mhHubJobRef.findUnique({
      where: { clinicJobId: clinicJobId.trim() },
      select: REF_SELECT,
    });
    return row ? toRef(row) : null;
  }

  async reapStalePending(olderThan: Date, limit = 100): Promise<number> {
    if (!(olderThan instanceof Date) || Number.isNaN(olderThan.getTime())) throw new Error("hub_job_ref_older_than_required");
    const cap = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 1000) : 100;
    // tenant-scope: system maintenance across tenants — a SYSTEM reaper over PENDING rows older than the cutoff, no caller-supplied id; bounded batch, moves only PENDING rows.
    const stale = await this.prisma.mhHubJobRef.findMany({
      where: { status: "PENDING", createdAt: { lt: olderThan } },
      orderBy: { createdAt: "asc" },
      take: cap,
      select: { clinicJobId: true },
    });
    const ids = (Array.isArray(stale) ? stale : []).map((r) => r.clinicJobId).filter((id): id is string => typeof id === "string" && id.length > 0);
    if (ids.length === 0) return 0;
    // tenant-scope: system maintenance — idempotent status move for the bounded PENDING ids selected above; `status: "PENDING"` keeps a concurrent LINKED row untouched.
    const res = await this.prisma.mhHubJobRef.updateMany({ where: { clinicJobId: { in: ids }, status: "PENDING" }, data: { status: "REJECTED" } });
    return Number(res?.count ?? 0);
  }
}
