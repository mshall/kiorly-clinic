/**
 * Depth Master 12.2 (slice L): standalone operation and reconnection. Pure, no I/O, no AI.
 *
 * The clinic keeps working when the marketplace is unreachable. Every change made meanwhile carries a client-generated operation id; on reconnection
 * the same changes may be sent twice, late, or out of order, and the result must be identical to sending them once. A change that touched a record
 * that someone else changed since its base version is never overwritten: it becomes a review item with both sides kept.
 * The guard below is evaluated on EVERY protected request (never cached for a session), so staff departure, a permission change, a closed branch or a
 * suspended service take effect on the next call.
 */

export interface LocalChange {
  opId: string;
  entityType: string;
  entityId: string;
  /** Per-entity sequence from the device, so two edits of one record apply in the order they were made. */
  seq: number;
  baseVersion: number;
  actorId: string;
  at: Date;
  /** Hash of the payload: the same opId with a different payload is a client bug and is refused, not applied. */
  payloadHash: string;
  /** Money-bearing changes must never double count. */
  amountMinor?: number;
}

export interface RemoteEntity { version: number; appliedOps: ReadonlySet<string>; changedByOther: boolean }

export type ReconcileResult =
  | { opId: string; outcome: "APPLIED"; newVersion: number }
  | { opId: string; outcome: "DUPLICATE_SKIPPED" }
  | { opId: string; outcome: "CONFLICT_FOR_REVIEW"; baseVersion: number; remoteVersion: number }
  | { opId: string; outcome: "REFUSED"; reason: "PAYLOAD_MISMATCH" | "ORDER_GAP" };

export interface ReconcileSummary {
  results: ReconcileResult[];
  applied: number;
  duplicates: number;
  conflicts: number;
  refused: number;
  /** Sum of money applied: a replay must add nothing. */
  appliedMinor: number;
}

export interface OpLedger { applied: Map<string, string> /* opId -> payloadHash */ }

/**
 * Reconciles a batch. `remote` is read once per entity and updated in memory as changes apply, so two edits of the same record in one batch are
 * judged against each other. Calling it again with the same batch and the returned ledger applies nothing.
 */
export function reconcile(batch: readonly LocalChange[], remote: Map<string, RemoteEntity>, ledger: OpLedger): ReconcileSummary {
  const ordered = [...batch].sort((a, b) => (a.entityType + a.entityId).localeCompare(b.entityType + b.entityId) || a.seq - b.seq || a.at.getTime() - b.at.getTime());
  const results: ReconcileResult[] = [];
  const lastSeq = new Map<string, number>();
  let appliedMinor = 0;
  for (const c of ordered) {
    const key = `${c.entityType}:${c.entityId}`;
    const known = ledger.applied.get(c.opId);
    if (known !== undefined) {
      results.push(known === c.payloadHash ? { opId: c.opId, outcome: "DUPLICATE_SKIPPED" } : { opId: c.opId, outcome: "REFUSED", reason: "PAYLOAD_MISMATCH" });
      continue;
    }
    const prev = lastSeq.get(key);
    if (prev !== undefined && c.seq === prev) { // same seq twice in one batch with a different opId: ambiguous order
      results.push({ opId: c.opId, outcome: "REFUSED", reason: "ORDER_GAP" });
      continue;
    }
    const ent = remote.get(key) ?? { version: 0, appliedOps: new Set<string>(), changedByOther: false };
    if (ent.appliedOps.has(c.opId)) { // the server already has it from an earlier connection
      ledger.applied.set(c.opId, c.payloadHash);
      results.push({ opId: c.opId, outcome: "DUPLICATE_SKIPPED" });
      continue;
    }
    if (ent.version > c.baseVersion && ent.changedByOther) {
      results.push({ opId: c.opId, outcome: "CONFLICT_FOR_REVIEW", baseVersion: c.baseVersion, remoteVersion: ent.version });
      lastSeq.set(key, c.seq);
      continue;
    }
    const newVersion = ent.version + 1;
    remote.set(key, { version: newVersion, appliedOps: new Set([...ent.appliedOps, c.opId]), changedByOther: false });
    ledger.applied.set(c.opId, c.payloadHash);
    lastSeq.set(key, c.seq);
    appliedMinor += c.amountMinor ?? 0;
    results.push({ opId: c.opId, outcome: "APPLIED", newVersion });
  }
  const count = (o: ReconcileResult["outcome"]) => results.filter((r) => r.outcome === o).length;
  return { results, applied: count("APPLIED"), duplicates: count("DUPLICATE_SKIPPED"), conflicts: count("CONFLICT_FOR_REVIEW"), refused: count("REFUSED"), appliedMinor };
}

// ---------------------------------------------------------------- per-request guard

export interface StaffEntry { status: "ACTIVE" | "DEPARTED"; departedAt?: Date; permissions: readonly string[]; branchIds: readonly string[] }
export interface BranchEntry { status: "OPEN" | "CLOSED"; closedAt?: Date }
export interface ServiceEntry { status: "ACTIVE" | "SUSPENDED" }
export interface FamilyGrant { granteeId: string; personId: string; scopes: readonly string[]; revokedAt?: Date | null; expiresAt?: Date | null }
export interface Directory {
  staff: Map<string, StaffEntry>;
  branches: Map<string, BranchEntry>;
  services: Map<string, ServiceEntry>;
  grants: FamilyGrant[];
}

export type GuardAction = "BOOK_NEW" | "CHECK_IN_EXISTING" | "COLLECT_PAYMENT" | "VIEW_RECORD" | "EXPORT" | "CLOSE_VISIT";
export const ACTION_PERMISSION: Record<GuardAction, string> = {
  BOOK_NEW: "appointments.create",
  CHECK_IN_EXISTING: "front_desk.check_in",
  COLLECT_PAYMENT: "billing.collect",
  VIEW_RECORD: "records.view",
  EXPORT: "reports.export",
  CLOSE_VISIT: "encounters.close",
};

export interface GuardRequest { actorId: string; action: GuardAction; branchId: string; serviceId?: string; /** the person whose record is acted on, when it is not the actor's own */ onBehalfOfPersonId?: string; ownPersonId?: string; now: Date }
export type GuardDecision = { allowed: true } | { allowed: false; reason: "STAFF_DEPARTED" | "UNKNOWN_STAFF" | "PERMISSION_REVOKED" | "BRANCH_NOT_PERMITTED" | "BRANCH_CLOSED" | "SERVICE_SUSPENDED" | "NO_GRANT_FOR_PERSON" | "GRANT_SCOPE" };

export function guard(dir: Directory, r: GuardRequest): GuardDecision {
  const s = dir.staff.get(r.actorId);
  if (!s) return { allowed: false, reason: "UNKNOWN_STAFF" };
  if (s.status === "DEPARTED" && (!s.departedAt || s.departedAt.getTime() <= r.now.getTime())) return { allowed: false, reason: "STAFF_DEPARTED" };
  if (!s.permissions.includes(ACTION_PERMISSION[r.action])) return { allowed: false, reason: "PERMISSION_REVOKED" };
  if (!s.branchIds.includes(r.branchId)) return { allowed: false, reason: "BRANCH_NOT_PERMITTED" };
  const br = dir.branches.get(r.branchId);
  // a closed branch takes no new bookings; existing patients can still be checked in elsewhere or paid, exports of its history stay allowed
  if (br?.status === "CLOSED" && (r.action === "BOOK_NEW" || r.action === "CHECK_IN_EXISTING")) return { allowed: false, reason: "BRANCH_CLOSED" };
  // a suspended service stops NEW supply only; visits already booked are honoured
  if (r.serviceId && r.action === "BOOK_NEW" && dir.services.get(r.serviceId)?.status === "SUSPENDED") return { allowed: false, reason: "SERVICE_SUSPENDED" };
  if (r.onBehalfOfPersonId && r.onBehalfOfPersonId !== r.ownPersonId) {
    const g = dir.grants.find((x) => x.granteeId === r.actorId && x.personId === r.onBehalfOfPersonId && !x.revokedAt && (!x.expiresAt || x.expiresAt.getTime() > r.now.getTime()));
    if (!g) return { allowed: false, reason: "NO_GRANT_FOR_PERSON" };
    if (r.action === "VIEW_RECORD" && !g.scopes.includes("records")) return { allowed: false, reason: "GRANT_SCOPE" };
  }
  return { allowed: true };
}

/** Cache keys for anything shown to a person always include WHO it is shown about: switching family members can never reuse the previous person's rows. */
export const personCacheKey = (viewerId: string, personId: string, resource: string) => `${viewerId}|${personId}|${resource}`;

export interface AffectedVisit { appointmentId: string; startsAt: Date; branchId: string; serviceId: string; paidMinor: number; patientRef: string }
export type Resolution = { appointmentId: string; options: Array<"RESCHEDULE_SAME_BRANCH" | "TRANSFER_TO_OPEN_BRANCH" | "REFUND" | "CONTACT_PATIENT">; refundMinor: number; trace: string };

/** For a suspended service or closed branch: every future visit gets traceable options; paid amounts are listed as refundable, never silently kept. */
export function resolutionOptions(dir: Directory, visits: readonly AffectedVisit[], now: Date, openBranchIds: readonly string[]): Resolution[] {
  const out: Resolution[] = [];
  for (const v of visits) {
    if (v.startsAt.getTime() <= now.getTime()) continue;
    const branchClosed = dir.branches.get(v.branchId)?.status === "CLOSED";
    const serviceSuspended = dir.services.get(v.serviceId)?.status === "SUSPENDED";
    if (!branchClosed && !serviceSuspended) continue;
    const options: Resolution["options"] = ["CONTACT_PATIENT"];
    if (!branchClosed) options.unshift("RESCHEDULE_SAME_BRANCH");
    if (openBranchIds.some((b) => b !== v.branchId)) options.unshift("TRANSFER_TO_OPEN_BRANCH");
    if (v.paidMinor > 0) options.push("REFUND");
    out.push({ appointmentId: v.appointmentId, options, refundMinor: v.paidMinor, trace: `${branchClosed ? "BRANCH_CLOSED" : "SERVICE_SUSPENDED"}:${v.appointmentId}` });
  }
  return out;
}
