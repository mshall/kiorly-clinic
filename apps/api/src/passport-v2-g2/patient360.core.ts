/**
 * V2 section 02. Patient 360: one role-aware, facility-scoped overview. Pure policy: the service loads facts, this module decides what each role may see and do.
 * One projection serves the API, export, print, thumbnails and navigation, so a rule cannot be bypassed by choosing another channel.
 */
export const SECTIONS = ["IDENTITY", "VISITS", "BOOKINGS", "DOCUMENTS", "GRANTS", "BALANCES", "SERVICE_REQUESTS", "FOLLOW_UPS", "CLINICAL"] as const;
export type Section = (typeof SECTIONS)[number];
export type Provenance = "SELF_REPORTED" | "IMPORTED" | "CLINICIAN_ISSUED";
export type Sensitivity = "ADMIN" | "FINANCIAL" | "CLINICAL";
export type Channel = "API" | "EXPORT" | "PRINT" | "THUMBNAIL" | "NAVIGATION";

/** Canonical role groups. Product roles (cashier, lab technician, radiographer) map onto these; an unknown role maps to NONE and sees nothing. */
export type RoleGroup = "CLINICIAN" | "FRONT_DESK" | "CASHIER" | "TECHNICIAN" | "MANAGER" | "NONE";
const ROLE_MAP: Record<string, RoleGroup> = {
  PHYSICIAN: "CLINICIAN", NURSE: "CLINICIAN", PHARMACIST: "CLINICIAN", DENTIST: "CLINICIAN", RADIOLOGIST: "CLINICIAN", PATHOLOGIST: "CLINICIAN",
  RECEPTIONIST: "FRONT_DESK", CALL_CENTER: "FRONT_DESK", CLINIC_ASSISTANT: "FRONT_DESK",
  FINANCE_OFFICER: "CASHIER", CASHIER: "CASHIER",
  TECHNICIAN: "TECHNICIAN", LAB_TECHNICIAN: "TECHNICIAN", RADIOGRAPHER: "TECHNICIAN",
  CLINIC_ADMIN: "MANAGER", BRANCH_MANAGER: "MANAGER", GROUP_ADMIN: "MANAGER", GROUP_SUPERVISOR: "MANAGER",
};
export function roleGroup(roles: readonly string[]): RoleGroup {
  const order: RoleGroup[] = ["CLINICIAN", "TECHNICIAN", "CASHIER", "FRONT_DESK", "MANAGER"];
  const groups = roles.map((r) => ROLE_MAP[r] ?? "NONE");
  // The most clinical group present wins only when the user actually holds that role; a manager never inherits clinical sections.
  return order.find((g) => groups.includes(g)) ?? "NONE";
}

/** Sections each group may see at all. MANAGER is operational: no clinical sections. */
export const SECTION_ACCESS: Record<RoleGroup, readonly Section[]> = {
  CLINICIAN: SECTIONS,
  TECHNICIAN: ["IDENTITY", "BOOKINGS", "DOCUMENTS", "SERVICE_REQUESTS", "FOLLOW_UPS"],
  CASHIER: ["IDENTITY", "BALANCES", "BOOKINGS", "VISITS"],
  FRONT_DESK: ["IDENTITY", "BOOKINGS", "VISITS", "BALANCES", "SERVICE_REQUESTS", "FOLLOW_UPS", "GRANTS"],
  MANAGER: ["IDENTITY", "BOOKINGS", "VISITS", "BALANCES", "SERVICE_REQUESTS", "FOLLOW_UPS", "GRANTS"],
  NONE: [],
};
/** Highest sensitivity a group may read inside a section. */
export const SENSITIVITY_CEILING: Record<RoleGroup, readonly Sensitivity[]> = {
  CLINICIAN: ["ADMIN", "FINANCIAL", "CLINICAL"],
  TECHNICIAN: ["ADMIN", "CLINICAL"], // technicians see the worklist item, not billing
  CASHIER: ["ADMIN", "FINANCIAL"],
  FRONT_DESK: ["ADMIN", "FINANCIAL"],
  MANAGER: ["ADMIN", "FINANCIAL"],
  NONE: [],
};

export interface Fact {
  id: string; section: Section; sensitivity: Sensitivity; provenance: Provenance; source: string; updatedAt: string;
  facilityId: string; label: string; data: Record<string, unknown>;
  /** Field names inside `data` that are clinical and are removed for groups without CLINICAL ceiling. */
  clinicalFields?: string[];
  /** Fact exists because of a relationship to another subject or facility (family link, referral): hidden unless independently authorized. */
  viaRelationshipId?: string;
}
export interface Actor { userId: string; roles: readonly string[]; facilityId: string; }
export interface Authorizer {
  /** Independent authorization for a fact held by another facility (a live consent grant). Defaults to deny. */
  crossFacility?: (f: Fact) => boolean;
  /** Independent authorization for relationship-derived facts. Defaults to deny. */
  relationship?: (f: Fact) => boolean;
}
export interface Overview {
  roleGroup: RoleGroup; channel: Channel;
  link: { verification: string; linkStatus: string; provider: string; branch: string };
  sections: Partial<Record<Section, { items: Record<string, unknown>[]; provenanceCounts: Record<Provenance, number>; lastUpdate: string | null; hiddenCount: number }>>;
  navigation: Section[];
  actions: ActionId[];
}

export const ACTIONS = ["BOOK", "ARRIVE", "REQUEST_DOCUMENT", "REQUEST_CONSENT", "PAYMENT_LINK", "SETTLE_PAYMENT", "PUBLISH_REPORT", "AUTHORIZE_RESULT", "FOLLOW_UP", "INVITE", "LINK", "SECURE_MESSAGE"] as const;
export type ActionId = (typeof ACTIONS)[number];
const ACTION_ACCESS: Record<RoleGroup, readonly ActionId[]> = {
  CLINICIAN: ["BOOK", "ARRIVE", "REQUEST_DOCUMENT", "REQUEST_CONSENT", "PUBLISH_REPORT", "AUTHORIZE_RESULT", "FOLLOW_UP", "INVITE", "SECURE_MESSAGE"],
  TECHNICIAN: ["ARRIVE", "REQUEST_DOCUMENT", "FOLLOW_UP"], // may prepare a result, never authorize or publish one
  CASHIER: ["PAYMENT_LINK", "SETTLE_PAYMENT", "ARRIVE"],
  FRONT_DESK: ["BOOK", "ARRIVE", "REQUEST_DOCUMENT", "REQUEST_CONSENT", "PAYMENT_LINK", "SETTLE_PAYMENT", "INVITE", "LINK", "SECURE_MESSAGE"],
  MANAGER: ["BOOK", "ARRIVE", "INVITE", "LINK", "PAYMENT_LINK"],
  NONE: [],
};
export const allowedActions = (roles: readonly string[]): ActionId[] => [...ACTION_ACCESS[roleGroup(roles)]];
export const can = (roles: readonly string[], a: ActionId): boolean => ACTION_ACCESS[roleGroup(roles)].includes(a);

/** Removes clinical fields from a fact the actor may see only in part. */
function redact(f: Fact, ceiling: readonly Sensitivity[]): Record<string, unknown> {
  const data = { ...f.data };
  if (!ceiling.includes("CLINICAL")) for (const k of f.clinicalFields ?? []) delete data[k];
  return { id: f.id, label: f.label, provenance: f.provenance, source: f.source, updatedAt: f.updatedAt, ...data };
}

/** The only projection. `channel` is recorded but never relaxes a rule: export, print and thumbnails get exactly what the API gets. */
export function buildOverview(facts: readonly Fact[], actor: Actor, ctx: { link: Overview["link"]; channel: Channel }, auth: Authorizer = {}): Overview {
  const group = roleGroup(actor.roles);
  const sectionsAllowed = SECTION_ACCESS[group];
  const ceiling = SENSITIVITY_CEILING[group];
  const out: Overview["sections"] = {};
  for (const s of sectionsAllowed) out[s] = { items: [], provenanceCounts: { SELF_REPORTED: 0, IMPORTED: 0, CLINICIAN_ISSUED: 0 }, lastUpdate: null, hiddenCount: 0 };
  for (const f of facts) {
    const slot = out[f.section];
    if (!slot) continue; // section not allowed for this role: not even a count leaks
    const foreign = f.facilityId !== actor.facilityId && !auth.crossFacility?.(f);
    const viaRel = f.viaRelationshipId !== undefined && !auth.relationship?.(f);
    const tooSensitive = f.sensitivity === "CLINICAL" ? !ceiling.includes("CLINICAL") : !ceiling.includes(f.sensitivity);
    if (foreign || viaRel || tooSensitive) { continue; } // withheld entirely, no count: the existence of another facility's or a relation's record is itself private
    slot.items.push(redact(f, ceiling));
    slot.provenanceCounts[f.provenance]++;
    if (!slot.lastUpdate || f.updatedAt > slot.lastUpdate) slot.lastUpdate = f.updatedAt;
  }
  return { roleGroup: group, channel: ctx.channel, link: ctx.link, sections: out, navigation: [...sectionsAllowed], actions: allowedActions(actor.roles) };
}

/** Result authorization: only a clinician group member. With `requireIndependent` (a facility policy) never the person who prepared it. */
export function mayAuthorizeResult(roles: readonly string[], actorId: string, preparedBy: string, requireIndependent = false): { ok: boolean; reason?: "ROLE" | "SELF_AUTHORIZATION" } {
  if (!can(roles, "AUTHORIZE_RESULT")) return { ok: false, reason: "ROLE" };
  if (requireIndependent && actorId === preparedBy) return { ok: false, reason: "SELF_AUTHORIZATION" };
  return { ok: true };
}
