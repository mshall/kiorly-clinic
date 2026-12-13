import { DELEGATION_SCOPES, RELATIONSHIP_TYPES, canActFor, isMinorForCountry, type DelegationScope, type Relationship, type RelationshipType } from "@kiorly/patient-identity";
import { PatientFamilyRelation } from "@prisma/client";

/** Pure rules for delegated access between patients. No I/O. `fromPatientId` is the person who may act, `toPatientId` the patient. */
export const GUARDIAN_ROLES: readonly RelationshipType[] = ["PARENT", "LEGAL_GUARDIAN"];

export const ROLE_TO_FAMILY_RELATION: Record<RelationshipType, PatientFamilyRelation> = {
  PARENT: PatientFamilyRelation.PARENT,
  LEGAL_GUARDIAN: PatientFamilyRelation.GUARDIAN,
  CHILD: PatientFamilyRelation.CHILD,
  SPOUSE: PatientFamilyRelation.SPOUSE,
  CAREGIVER: PatientFamilyRelation.OTHER,
  REPRESENTATIVE: PatientFamilyRelation.OTHER,
  EMERGENCY_CONTACT: PatientFamilyRelation.OTHER,
  PRESCRIPTION_COLLECTOR: PatientFamilyRelation.OTHER,
};

export interface GrantInput { scope: string; expiresAt?: string }

export type RelationshipProblem =
  | "ROLE_INVALID" | "ROLES_REQUIRED" | "SCOPE_INVALID" | "GRANTS_REQUIRED" | "EXPIRY_IN_PAST" | "EXPIRY_INVALID"
  | "GUARDIAN_REQUIRES_MINOR" | "GUARDIAN_DOB_UNKNOWN" | "ACTOR_MUST_BE_ADULT" | "WINDOW_INVALID";

/** Checks a proposed delegation. Returns every problem found (empty = acceptable). */
export function validateDelegation(input: {
  roles: string[]; grants: GrantInput[]; now: Date; country: string;
  patientDob: string | null; actorDob: string | null; startsAt?: string; endsAt?: string;
}): RelationshipProblem[] {
  const out: RelationshipProblem[] = [];
  if (!input.roles.length) out.push("ROLES_REQUIRED");
  if (input.roles.some((r) => !(RELATIONSHIP_TYPES as readonly string[]).includes(r))) out.push("ROLE_INVALID");
  if (!input.grants.length) out.push("GRANTS_REQUIRED");
  for (const g of input.grants) {
    if (!(DELEGATION_SCOPES as readonly string[]).includes(g.scope)) out.push("SCOPE_INVALID");
    if (g.expiresAt !== undefined) {
      const t = Date.parse(g.expiresAt);
      if (Number.isNaN(t)) out.push("EXPIRY_INVALID");
      else if (t <= input.now.getTime()) out.push("EXPIRY_IN_PAST");
    }
  }
  if (input.startsAt && input.endsAt && Date.parse(input.endsAt) <= Date.parse(input.startsAt)) out.push("WINDOW_INVALID");
  if (input.roles.some((r) => (GUARDIAN_ROLES as readonly string[]).includes(r))) {
    const minor = isMinorForCountry(input.patientDob, input.now, input.country);
    if (minor === null) out.push("GUARDIAN_DOB_UNKNOWN");
    else if (!minor) out.push("GUARDIAN_REQUIRES_MINOR");
  }
  // A child cannot act for someone else (an unknown date of birth is not blocked: it is not a guess).
  if (input.roles.length && isMinorForCountry(input.actorDob, input.now, input.country) === true) out.push("ACTOR_MUST_BE_ADULT");
  return [...new Set(out)];
}

export type LinkStatus = "ACTIVE" | "REVOKED" | "ENDED" | "NOT_STARTED";

export interface StoredLink {
  id?: string; fromPatientId: string; toPatientId: string; roles: string[]; grantsJson: unknown;
  startsAt: Date | null; endsAt: Date | null; revokedAt: Date | null;
}

export function grantsOf(raw: unknown): Array<{ scope: DelegationScope; expiresAt?: string }> {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((g) => {
    const o = g as { scope?: unknown; expiresAt?: unknown };
    return typeof o?.scope === "string" && (DELEGATION_SCOPES as readonly string[]).includes(o.scope)
      ? [{ scope: o.scope as DelegationScope, ...(typeof o.expiresAt === "string" ? { expiresAt: o.expiresAt } : {}) }]
      : [];
  });
}

export function toEngineRelationship(l: StoredLink): Relationship {
  const type = ((l.roles[0] as RelationshipType | undefined) ?? "REPRESENTATIVE") as RelationshipType;
  return {
    type, patientId: l.toPatientId, relatedPersonId: l.fromPatientId, grants: grantsOf(l.grantsJson),
    ...(l.startsAt ? { startsAt: l.startsAt.toISOString() } : {}), ...(l.endsAt ? { endsAt: l.endsAt.toISOString() } : {}), ...(l.revokedAt ? { revokedAt: l.revokedAt.toISOString() } : {}),
  };
}

export function linkStatus(l: StoredLink, now: Date): LinkStatus {
  if (l.revokedAt && l.revokedAt.getTime() <= now.getTime()) return "REVOKED";
  if (l.startsAt && l.startsAt.getTime() > now.getTime()) return "NOT_STARTED";
  if (l.endsAt && l.endsAt.getTime() <= now.getTime()) return "ENDED";
  return "ACTIVE";
}

/** True when any ACTIVE link of the list lets `actor` perform `scope` for the patient. A shared phone or household is NOT a relationship and never counts. */
export function actorMay(links: StoredLink[], actorPatientId: string, patientId: string, scope: DelegationScope, now: Date): { allowed: boolean; relation: RelationshipType | null; code: string } {
  let code = "NO_RELATIONSHIP";
  for (const l of links) {
    if (l.fromPatientId !== actorPatientId || l.toPatientId !== patientId) continue;
    const r = canActFor(toEngineRelationship(l), scope, now);
    if (r.allowed) return { allowed: true, relation: toEngineRelationship(l).type, code: "OK" };
    code = r.code;
  }
  return { allowed: false, relation: null, code };
}
