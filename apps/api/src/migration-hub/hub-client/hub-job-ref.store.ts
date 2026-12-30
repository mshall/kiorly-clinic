/**
 * Q-332 (Hub handover step 2): Clinic-side mapping "Clinic job id → Hub job id" for delegated job creates.
 *
 * Why this seam exists: the handover says Clinic stores only the Hub job id in `MhJobLink`, but
 * `MhJobLink.migrationJobId` is a required FK to `MhMigrationJob` (schema.prisma `MhJobLink`). Writing an
 * `MhJobLink` row would therefore require creating a Clinic `MhMigrationJob` row — exactly what the delegate
 * path must NOT do (zero Clinic job writes when the flag is ON). The approved additive mapping is the dedicated
 * `MhHubJobRef` table keyed by the Clinic job id (migration `20271231640000_mh_hub_job_ref`).
 * The durable Prisma implementation lives OUTSIDE this `hub-client/` directory in
 * `../hub-job-ref.prisma-store.ts` (`PrismaHubJobRefStore`), wired by `migration-hub.module.ts`; this file stays
 * Prisma-free and keeps `InMemoryHubJobRefStore` for fixtures/tests.
 *
 * The ref row holds ONLY the identifiers and ownership metadata: clinicJobId (the Idempotency-Key sent to the
 * Hub), hubJobId (the Hub job id returned by the Hub), status, tenantId, createdBy and timestamps. No job fields
 * (organisation name, vertical, source kind, scope/assessment JSON, stage) and no PHI.
 *
 * Deliberately no database client import here: the Hub client / mapping seam must never write a Clinic job row.
 */

export type HubJobRefStatus = "PENDING" | "LINKED" | "REJECTED";

export type HubJobRef = {
  /** The Clinic job id; minted once per delegated create and used as the Hub Idempotency-Key. */
  clinicJobId: string;
  /** The Hub job id returned by the Hub; null while PENDING/REJECTED. */
  hubJobId: string | null;
  /** PENDING (sent, response not yet confirmed) | LINKED | REJECTED. */
  status: HubJobRefStatus;
  tenantId: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateHubJobRefInput = {
  clinicJobId: string;
  tenantId: string | null;
  createdBy: string;
};

export interface HubJobRefStore {
  createPending(input: CreateHubJobRefInput): Promise<HubJobRef>;
  link(clinicJobId: string, hubJobId: string): Promise<HubJobRef>;
  markRejected(clinicJobId: string): Promise<HubJobRef>;
  find(clinicJobId: string): Promise<HubJobRef | null>;
  /**
   * IR finding 4 (PENDING recovery/reaper): mark PENDING refs created before `olderThan` as REJECTED, at most `limit` rows per call.
   * Only PENDING rows move (LINKED/REJECTED are untouched); returns the number actually reaped. Bounded and idempotent.
   */
  reapStalePending(olderThan: Date, limit?: number): Promise<number>;
}

/** Nest injection token for the link store (production: PrismaHubJobRefStore; tests may inject InMemoryHubJobRefStore). */
export const MIGRATION_HUB_JOB_REF_STORE = Symbol("MIGRATION_HUB_JOB_REF_STORE");

/**
 * In-memory implementation for fixtures/tests only. NOT durable: a process restart loses it, so it must not be
 * used as the production mapping. Production wiring uses `PrismaHubJobRefStore` over `MhHubJobRef`.
 */
export class InMemoryHubJobRefStore implements HubJobRefStore {
  private readonly refs = new Map<string, HubJobRef>();

  private copy(ref: HubJobRef): HubJobRef {
    return { ...ref };
  }

  async createPending(input: CreateHubJobRefInput): Promise<HubJobRef> {
    const clinicJobId = input.clinicJobId.trim();
    if (!clinicJobId) throw new Error("hub_job_ref_clinic_job_id_required");
    if (this.refs.has(clinicJobId)) throw new Error("hub_job_ref_exists");
    const now = new Date();
    const ref: HubJobRef = {
      clinicJobId,
      hubJobId: null,
      status: "PENDING",
      tenantId: input.tenantId,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
    };
    this.refs.set(clinicJobId, ref);
    return this.copy(ref);
  }

  async link(clinicJobId: string, hubJobId: string): Promise<HubJobRef> {
    const ref = this.refs.get(clinicJobId);
    if (!ref) throw new Error("hub_job_ref_not_found");
    if (!hubJobId) throw new Error("hub_job_ref_hub_job_id_required");
    ref.hubJobId = hubJobId;
    ref.status = "LINKED";
    ref.updatedAt = new Date();
    return this.copy(ref);
  }

  async markRejected(clinicJobId: string): Promise<HubJobRef> {
    const ref = this.refs.get(clinicJobId);
    if (!ref) throw new Error("hub_job_ref_not_found");
    ref.status = "REJECTED";
    ref.updatedAt = new Date();
    return this.copy(ref);
  }

  async find(clinicJobId: string): Promise<HubJobRef | null> {
    const ref = this.refs.get(clinicJobId);
    return ref ? this.copy(ref) : null;
  }

  async reapStalePending(olderThan: Date, limit = 100): Promise<number> {
    if (!(olderThan instanceof Date) || Number.isNaN(olderThan.getTime())) throw new Error("hub_job_ref_older_than_required");
    const cap = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 1000) : 100;
    let reaped = 0;
    for (const ref of this.refs.values()) {
      if (reaped >= cap) break;
      if (ref.status !== "PENDING" || ref.createdAt.getTime() >= olderThan.getTime()) continue;
      ref.status = "REJECTED";
      ref.updatedAt = new Date();
      reaped++;
    }
    return reaped;
  }
}
