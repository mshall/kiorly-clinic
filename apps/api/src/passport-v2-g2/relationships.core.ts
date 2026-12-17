/**
 * V2 section 05. Patient relationships and reversible merge/unmerge.
 * A relationship is NOT consent: it records who is connected to whom and why, and access still needs a live grant. Permissions are never transitive.
 * Merging moves a person pointer only; local records stay in their own organisation and namespace and are never copied. Every merge is a stored
 * operation that can be reversed, and each merge or unmerge returns the list of caches, events, grants and derived indexes to reconcile.
 */
export const REL_TYPES = ["SELF", "PARENT_OF", "GUARDIAN_OF", "SPOUSE_OF", "CAREGIVER_OF", "PROVIDER_PATIENT", "REFERRER_OF"] as const;
export type RelType = (typeof REL_TYPES)[number];
export type RelStatus = "PENDING" | "ACTIVE" | "SUSPENDED" | "ENDED" | "REVOKED";
export interface Relationship {
  id: string; fromPerson: string; toPerson: string | null; orgId: string | null; localRecordKey: string | null; market: string; type: RelType;
  origin: "PATIENT_DECLARED" | "STAFF_REGISTERED" | "IMPORTED" | "CLAIM" | "REFERRAL"; purpose: string; scope: string[]; grantRefs: string[];
  effectiveFrom: number; effectiveTo: number | null; status: RelStatus; lastPermittedInteractionAt: number | null;
  revocations: { at: number; by: string; reason: string }[];
}
export interface Grant { id: string; subjectPerson: string; granteePerson: string; scope: string[]; status: "ACTIVE" | "REVOKED" | "EXPIRED"; expiresAt: number | null }
export interface LocalRecord { key: string; orgId: string; namespace: string; number: string; personRef: string; createdAt: number }
export interface MergeOp {
  id: string; survivor: string; mergedAway: string; at: number; by: string; reason: string; state: "APPLIED" | "REVERSED";
  movedRecords: { key: string; previousPerson: string }[]; movedRelationships: { id: string; side: "from" | "to"; previousPerson: string }[];
  reversedAt?: number; reversedBy?: string;
}
export interface Reconciliation { invalidateCachesFor: string[]; rebuildIndexesFor: string[]; revokeGrants: string[]; revalidateGrants: string[]; events: { type: "person.merged" | "person.unmerged"; correlation: string; persons: string[] }[] }

export class RelationshipError extends Error { constructor(public code: "DUPLICATE_LOCAL_NUMBER" | "UNKNOWN" | "SELF_MERGE" | "ALREADY_REVERSED" | "NEWER_MERGE_DEPENDS" | "BAD_TYPE" | "NOT_ACTIVE") { super(code); } }

/**
 * Pure access decision shared by the in-memory graph and the database-backed service. The relationship must be ACTIVE and in date AND a referenced
 * grant must be ACTIVE, unexpired, held by the actor, for this subject and cover the scope. Direct edge only: nothing is inherited through a third person.
 */
export function decideAccess(rels: readonly Relationship[], grants: readonly Grant[], actor: string, subject: string, scope: string, now: number): { allow: boolean; reason: string; relationshipId?: string } {
  const edges = rels.filter((r) => r.fromPerson === actor && r.toPerson === subject);
  if (!edges.length) return { allow: false, reason: "NO_DIRECT_RELATIONSHIP" };
  let last = "NO_GRANT";
  for (const r of edges) {
    if (r.status !== "ACTIVE" || r.effectiveFrom > now || (r.effectiveTo !== null && r.effectiveTo <= now)) { last = "RELATIONSHIP_NOT_ACTIVE"; continue; }
    if (!r.scope.includes(scope)) { last = "SCOPE_NOT_IN_RELATIONSHIP"; continue; }
    for (const gid of r.grantRefs) {
      const g = grants.find((x) => x.id === gid);
      if (g && g.status === "ACTIVE" && (g.expiresAt === null || g.expiresAt > now) && g.granteePerson === actor && g.subjectPerson === subject && g.scope.includes(scope)) return { allow: true, reason: "GRANT", relationshipId: r.id };
    }
    last = "NO_GRANT"; // the relationship exists but is not consent
  }
  return { allow: false, reason: last };
}

export class PersonGraph {
  records = new Map<string, LocalRecord>();
  private numberIndex = new Map<string, string>();
  relationships = new Map<string, Relationship>();
  grants = new Map<string, Grant>();
  merges = new Map<string, MergeOp>();
  private n = 0;
  constructor(private readonly clock: () => number = () => Date.now()) {}
  private id(p: string): string { return `${p}${(++this.n).toString(36)}`; }

  /** Local record numbers are unique per (organisation, namespace). The same number in two organisations is two records. Registration is atomic: the second writer of a same-namespace number loses. */
  registerLocalRecord(orgId: string, namespace: string, number: string, personRef: string): LocalRecord {
    const idx = `${orgId}|${namespace}|${number}`;
    if (this.numberIndex.has(idx)) throw new RelationshipError("DUPLICATE_LOCAL_NUMBER");
    const key = this.id("rec");
    const rec: LocalRecord = { key, orgId, namespace, number, personRef, createdAt: this.clock() };
    this.numberIndex.set(idx, key); this.records.set(key, rec);
    return rec;
  }
  recordsOf(person: string): LocalRecord[] { return [...this.records.values()].filter((r) => r.personRef === person); }

  addRelationship(i: Omit<Relationship, "id" | "revocations" | "lastPermittedInteractionAt" | "grantRefs"> & { grantRefs?: string[] }): Relationship {
    if (!(REL_TYPES as readonly string[]).includes(i.type)) throw new RelationshipError("BAD_TYPE");
    const r: Relationship = { ...i, id: this.id("rel"), grantRefs: i.grantRefs ?? [], revocations: [], lastPermittedInteractionAt: null };
    this.relationships.set(r.id, r);
    return r;
  }
  addGrant(g: Grant): void { this.grants.set(g.id, g); }
  revoke(relId: string, by: string, reason: string): Relationship {
    const r = this.relationships.get(relId); if (!r) throw new RelationshipError("UNKNOWN");
    r.status = "REVOKED"; r.effectiveTo = this.clock(); r.revocations.push({ at: this.clock(), by, reason });
    return r;
  }

  /**
   * Access decision. The relationship must be ACTIVE and in date, AND a referenced grant must be ACTIVE, unexpired, held by the actor, for this subject
   * and cover the scope. Direct edge only: nothing is inherited through a third person.
   */
  mayAccess(actor: string, subject: string, scope: string): { allow: boolean; reason: string; relationshipId?: string } {
    const now = this.clock();
    const d = decideAccess([...this.relationships.values()], [...this.grants.values()], actor, subject, scope, now);
    if (d.allow && d.relationshipId) { const r = this.relationships.get(d.relationshipId); if (r) r.lastPermittedInteractionAt = now; }
    return d;
  }

  /** Moves the person pointer of the merged-away person's records and relationship edges to the survivor. No record is copied or deleted. */
  merge(survivor: string, mergedAway: string, by: string, reason: string): { op: MergeOp; reconcile: Reconciliation } {
    if (survivor === mergedAway) throw new RelationshipError("SELF_MERGE");
    const op: MergeOp = { id: this.id("mrg"), survivor, mergedAway, at: this.clock(), by, reason, state: "APPLIED", movedRecords: [], movedRelationships: [] };
    for (const r of this.records.values()) if (r.personRef === mergedAway) { op.movedRecords.push({ key: r.key, previousPerson: mergedAway }); r.personRef = survivor; }
    for (const rel of this.relationships.values()) {
      if (rel.fromPerson === mergedAway) { op.movedRelationships.push({ id: rel.id, side: "from", previousPerson: mergedAway }); rel.fromPerson = survivor; }
      if (rel.toPerson === mergedAway) { op.movedRelationships.push({ id: rel.id, side: "to", previousPerson: mergedAway }); rel.toPerson = survivor; }
    }
    this.merges.set(op.id, op);
    // Grants held by or about the merged-away person are NOT silently widened to the survivor: they are listed for revalidation.
    const revalidate = [...this.grants.values()].filter((g) => g.status === "ACTIVE" && (g.subjectPerson === mergedAway || g.granteePerson === mergedAway)).map((g) => g.id);
    return { op, reconcile: { invalidateCachesFor: [survivor, mergedAway], rebuildIndexesFor: [survivor, mergedAway], revokeGrants: [], revalidateGrants: revalidate, events: [{ type: "person.merged", correlation: op.id, persons: [survivor, mergedAway] }] } };
  }

  /**
   * Reverses one merge. Refused while a later, still applied merge involves the survivor, because it may have moved the same pointers. Records created
   * after the merge keep the survivor. Grants created while merged that touch a restored record or edge are revoked and must be re-issued.
   */
  unmerge(opId: string, by: string): { op: MergeOp; reconcile: Reconciliation } {
    const op = this.merges.get(opId); if (!op) throw new RelationshipError("UNKNOWN");
    if (op.state === "REVERSED") throw new RelationshipError("ALREADY_REVERSED");
    for (const o of this.merges.values()) if (o.state === "APPLIED" && o.at > op.at && (o.survivor === op.survivor || o.mergedAway === op.survivor || o.mergedAway === op.mergedAway)) throw new RelationshipError("NEWER_MERGE_DEPENDS");
    for (const m of op.movedRecords) { const r = this.records.get(m.key); if (r) r.personRef = m.previousPerson; }
    for (const m of op.movedRelationships) { const rel = this.relationships.get(m.id); if (rel) { if (m.side === "from") rel.fromPerson = m.previousPerson; else rel.toPerson = m.previousPerson; } }
    op.state = "REVERSED"; op.reversedAt = this.clock(); op.reversedBy = by;
    const revoke: string[] = [];
    for (const g of this.grants.values()) {
      if (g.status !== "ACTIVE") continue;
      // a grant minted after the merge on the survivor may cover records that now belong to the restored person again
      if (g.subjectPerson === op.survivor && this.grantCreatedAfter(g, op.at)) { g.status = "REVOKED"; revoke.push(g.id); }
    }
    const revalidate = [...this.grants.values()].filter((g) => g.status === "ACTIVE" && (g.subjectPerson === op.mergedAway || g.granteePerson === op.mergedAway)).map((g) => g.id);
    return { op, reconcile: { invalidateCachesFor: [op.survivor, op.mergedAway], rebuildIndexesFor: [op.survivor, op.mergedAway], revokeGrants: revoke, revalidateGrants: revalidate, events: [{ type: "person.unmerged", correlation: op.id, persons: [op.survivor, op.mergedAway] }] } };
  }
  private grantMintedAt = new Map<string, number>();
  mintGrant(g: Grant): void { this.grantMintedAt.set(g.id, this.clock()); this.addGrant(g); }
  private grantCreatedAfter(g: Grant, t: number): boolean { return (this.grantMintedAt.get(g.id) ?? 0) >= t; }
}
