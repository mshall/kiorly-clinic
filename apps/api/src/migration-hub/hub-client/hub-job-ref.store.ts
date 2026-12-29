/**
 * Q-332 (Hub handover step 2): Clinic-side mapping "Clinic job id → Hub job id" for delegated job creates.
 *
 * Why this seam exists: the handover says Clinic stores only the Hub job id in `MhJobLink`, but
 * `MhJobLink.migrationJobId` is a required FK to `MhMigrationJob` (schema.prisma `MhJobLink`). Writing an
 * `MhJobLink` row would therefore require creating a Clinic `MhMigrationJob` row — exactly what the delegate
 * path must NOT do (zero Clinic job writes when the flag is ON). A durable mapping needs an additive schema
 * decision (for example a dedicated `MhHubJobRef` table keyed by the Clinic job id, or a Hub-only link shape).
 * Q-332 is a fixture-only slice, so this module defines the seam and a non-durable in-memory implementation for
 * fixtures/tests; no migration or Prisma model is added here. The app wiring injects `null` until the schema
 * decision is approved, so flag ON fails closed (`MIGRATION_HUB_JOB_REF_STORE_NOT_CONFIGURED`) and never falls
 * back to a Clinic job write.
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
}

/** Nest injection token for the optional link store (null until the durable mapping schema is approved). */
export const MIGRATION_HUB_JOB_REF_STORE = Symbol("MIGRATION_HUB_JOB_REF_STORE");

/**
 * In-memory implementation for fixtures/tests only. NOT durable: a process restart loses it, so it must not be
 * used as the production mapping. The durable implementation is a separate schema-approved change.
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
}
