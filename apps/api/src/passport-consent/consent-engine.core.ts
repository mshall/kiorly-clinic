/**
 * Pure consent evaluation (P20-R001, R003, R005). One function decides every request, whatever the channel (API, image, background job, export, QR):
 * role ceiling, tenant, relationship (a grant names one grantee), resource and field, action, purpose, legal basis, status and time.
 * Nothing here reads a database or a clock; callers pass both.
 */
import { ACTIONS, ONGOING_ELIGIBLE, OPTIONAL_PURPOSES, PURPOSES, type Action, type Channel, type Duration, type Purpose } from "./passport-consent.constants";

export type ResourceKind = "DEMOGRAPHICS" | "REPORT" | "IMAGE" | "DOCUMENT" | "PRESCRIPTION" | "VAULT_ITEM" | "INVOICE" | "CONTACTS";
export const RESOURCE_KINDS: readonly ResourceKind[] = ["DEMOGRAPHICS", "REPORT", "IMAGE", "DOCUMENT", "PRESCRIPTION", "VAULT_ITEM", "INVOICE", "CONTACTS"];
export const CLINICAL_KINDS: readonly ResourceKind[] = ["REPORT", "IMAGE", "DOCUMENT", "PRESCRIPTION", "VAULT_ITEM"];
export const DEMOGRAPHIC_FIELDS = ["name", "dob", "sex", "phone", "email", "address", "locale", "nationalIdMasked"] as const;
/** The only fields an optional purpose may ever carry. */
export const OPTIONAL_PURPOSE_FIELDS: readonly string[] = ["name", "phone", "email", "locale"];

/** Roles that may be the grantee of each kind. A ceiling, never an entitlement: a grant is still required. Reception can never be granted clinical resources. */
export const ROLE_CEILING: Record<ResourceKind, readonly string[]> = {
  DEMOGRAPHICS: ["PHYSICIAN", "NURSE", "RECEPTIONIST", "CALL_CENTER", "CLINIC_ADMIN", "BRANCH_MANAGER", "CLINIC_ASSISTANT"],
  CONTACTS: ["PHYSICIAN", "NURSE", "RECEPTIONIST", "CALL_CENTER", "CLINIC_ADMIN", "BRANCH_MANAGER"],
  INVOICE: ["RECEPTIONIST", "FINANCE_OFFICER", "CLINIC_ADMIN", "BRANCH_MANAGER"],
  REPORT: ["PHYSICIAN", "NURSE"],
  IMAGE: ["PHYSICIAN", "NURSE"],
  DOCUMENT: ["PHYSICIAN", "NURSE"],
  PRESCRIPTION: ["PHYSICIAN", "NURSE"],
  VAULT_ITEM: ["PHYSICIAN", "NURSE"],
};

export interface GrantItem { resource: string; fields?: string[]; actions: Action[] }
export interface GrantRow {
  id: string;
  tenantId: string;
  subjectPatientId: string;
  granteeUserId: string;
  granteeRole: string;
  facilityId: string | null;
  purpose: Purpose;
  items: GrantItem[];
  duration: Duration;
  visitRef: string | null;
  expiresAt: Date | null;
  usedKeys: string[];
  status: "ACTIVE" | "REVOKED" | "EXPIRED";
}
export interface AccessRequest {
  now: Date;
  tenantId: string;
  subjectPatientId: string;
  actor: { userId: string; tenantId: string | null; roles: string[]; facilityId?: string | null };
  purpose: Purpose;
  resource: string;
  field?: string;
  action: Action;
  channel: Channel;
  visitRef?: string | null;
  visitOpen?: boolean;
}
export interface SubjectState { accountState: "ACTIVE" | "FROZEN" | "WITHDRAWN" | "CLOSED"; sharingBlocked?: boolean }
export type DenyReason =
  | "TENANT_MISMATCH" | "SUBJECT_BLOCKED" | "BAD_REQUEST" | "ROLE_CEILING" | "NO_GRANT" | "GRANT_REVOKED" | "GRANT_EXPIRED" | "GRANT_CONSUMED" | "PURPOSE_MISMATCH"
  | "RESOURCE_NOT_GRANTED" | "FIELD_NOT_GRANTED" | "ACTION_NOT_GRANTED" | "FACILITY_MISMATCH" | "ROLE_CHANGED" | "VISIT_CLOSED" | "OPTIONAL_PURPOSE_CLINICAL";
export type Decision = { allow: true; grantId: string; consumeKey: string | null; reason: "GRANT" } | { allow: false; reason: DenyReason };

export function parseResource(key: string): { kind: ResourceKind; id: string | null } | null {
  if (typeof key !== "string") return null; // a malformed line is a validation problem, never an unhandled error
  const [k, ...rest] = key.split(":");
  if (!(RESOURCE_KINDS as readonly string[]).includes(k)) return null;
  return { kind: k as ResourceKind, id: rest.length ? rest.join(":") : null };
}
export const isOptionalPurpose = (p: Purpose): boolean => (OPTIONAL_PURPOSES as readonly string[]).includes(p);
export const isClinical = (kind: ResourceKind): boolean => (CLINICAL_KINDS as readonly string[]).includes(kind);

/** Validation shared by requests, challenges and direct grants. Returns a list of problems (empty = valid). Optional purposes never reach clinical resources or fields beyond name/contact. */
export function validateItems(items: GrantItem[], purpose: Purpose): string[] {
  const problems: string[] = [];
  if (!(PURPOSES as readonly string[]).includes(purpose)) problems.push("unknown purpose");
  if (!Array.isArray(items) || items.length === 0) problems.push("at least one item is required");
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || typeof it !== "object") { problems.push("each item must be an object"); continue; }
    const r = parseResource(it.resource);
    if (!r) { problems.push(`unknown resource ${it.resource}`); continue; }
    if (!it.actions?.length || it.actions.some((a) => !(ACTIONS as readonly string[]).includes(a))) problems.push(`${it.resource}: actions must be a non-empty subset of ${ACTIONS.join(",")}`);
    if (r.kind !== "DEMOGRAPHICS" && it.fields?.length) problems.push(`${it.resource}: fields apply to DEMOGRAPHICS only`);
    if (r.kind === "DEMOGRAPHICS") {
      if (!it.fields?.length) problems.push("DEMOGRAPHICS needs an explicit field list (no whole-record grant)");
      else if (it.fields.some((f) => !(DEMOGRAPHIC_FIELDS as readonly string[]).includes(f))) problems.push("unknown demographic field");
    }
    if (isOptionalPurpose(purpose)) {
      if (isClinical(r.kind) || r.kind === "INVOICE") problems.push(`${it.resource}: optional purposes can never reach clinical or financial data`);
      else if (r.kind === "DEMOGRAPHICS" && it.fields?.some((f) => !OPTIONAL_PURPOSE_FIELDS.includes(f))) problems.push("optional purposes may carry name and contact fields only");
    }
  }
  return problems;
}

export interface ExpiryInput { duration: Duration; purpose: Purpose; now: Date; visitRef?: string | null; visitEndsAt?: Date | null; ongoingAllowed?: boolean }
const H = 3_600_000;
/** ONE_TIME: each listed resource/action may be used once; the unused grant lapses after 24 h. VISIT_BOUND ends with the visit (24 h ceiling). ONGOING exists only where authorized and still needs a yearly re-confirmation. */
export function resolveExpiry(i: ExpiryInput): { ok: true; expiresAt: Date } | { ok: false; reason: string } {
  const t = i.now.getTime();
  switch (i.duration) {
    case "ONE_TIME": return { ok: true, expiresAt: new Date(t + 24 * H) };
    case "H1": return { ok: true, expiresAt: new Date(t + H) };
    case "H24": return { ok: true, expiresAt: new Date(t + 24 * H) };
    case "D7": return { ok: true, expiresAt: new Date(t + 7 * 24 * H) };
    case "VISIT_BOUND": {
      if (!i.visitRef) return { ok: false, reason: "VISIT_REF_REQUIRED" };
      const end = i.visitEndsAt ? i.visitEndsAt.getTime() : t + 12 * H;
      if (end <= t) return { ok: false, reason: "VISIT_ALREADY_ENDED" };
      return { ok: true, expiresAt: new Date(Math.min(end, t + 24 * H)) };
    }
    case "ONGOING": {
      if (!i.ongoingAllowed || !(ONGOING_ELIGIBLE as readonly string[]).includes(i.purpose)) return { ok: false, reason: "ONGOING_NOT_AUTHORIZED" };
      return { ok: true, expiresAt: new Date(t + 365 * 24 * H) };
    }
    default: return { ok: false, reason: "UNKNOWN_DURATION" };
  }
}

const REASON_PRIORITY: DenyReason[] = ["ACTION_NOT_GRANTED", "FIELD_NOT_GRANTED", "PURPOSE_MISMATCH", "VISIT_CLOSED", "GRANT_CONSUMED", "FACILITY_MISMATCH", "ROLE_CHANGED", "GRANT_EXPIRED", "GRANT_REVOKED", "NO_GRANT"];

/** Deny by default. Every channel (image, job, export, QR) must call this with its own `channel`; there is no cached allow. */
export function evaluateAccess(req: AccessRequest, subject: SubjectState, grants: GrantRow[]): Decision {
  const res = parseResource(req.resource);
  if (!res || !(ACTIONS as readonly string[]).includes(req.action) || !(PURPOSES as readonly string[]).includes(req.purpose)) return { allow: false, reason: "BAD_REQUEST" };
  if (!req.actor.tenantId || req.actor.tenantId !== req.tenantId) return { allow: false, reason: "TENANT_MISMATCH" };
  if (subject.accountState !== "ACTIVE" || subject.sharingBlocked) return { allow: false, reason: "SUBJECT_BLOCKED" };
  if (isOptionalPurpose(req.purpose) && (isClinical(res.kind) || res.kind === "INVOICE")) return { allow: false, reason: "OPTIONAL_PURPOSE_CLINICAL" };
  if (!req.actor.roles.some((r) => ROLE_CEILING[res.kind].includes(r))) return { allow: false, reason: "ROLE_CEILING" };
  const mine = grants.filter((g) => g.tenantId === req.tenantId && g.subjectPatientId === req.subjectPatientId && g.granteeUserId === req.actor.userId);
  if (!mine.length) return { allow: false, reason: "NO_GRANT" };
  // Only grants that name this exact resource explain a refusal. A grant on "REPORT:abc" covers only that report; a bare kind never covers a specific id and a specific id never widens to the kind.
  const covering = mine.filter((g) => g.items.some((it) => it.resource === req.resource));
  if (!covering.length) return { allow: false, reason: "RESOURCE_NOT_GRANTED" };
  const reasons: DenyReason[] = [];
  const nowMs = req.now.getTime();
  for (const g of covering) {
    if (g.status === "REVOKED") { reasons.push("GRANT_REVOKED"); continue; }
    if (g.status === "EXPIRED" || (g.expiresAt && g.expiresAt.getTime() <= nowMs)) { reasons.push("GRANT_EXPIRED"); continue; }
    if (g.purpose !== req.purpose) { reasons.push("PURPOSE_MISMATCH"); continue; }
    if (g.facilityId && req.actor.facilityId !== g.facilityId) { reasons.push("FACILITY_MISMATCH"); continue; }
    if (!req.actor.roles.includes(g.granteeRole)) { reasons.push("ROLE_CHANGED"); continue; }
    if (g.duration === "VISIT_BOUND" && (req.visitOpen === false || (g.visitRef && req.visitRef !== g.visitRef))) { reasons.push("VISIT_CLOSED"); continue; }
    const hit = g.items.find((it) => it.resource === req.resource)!;
    if (!hit.actions.includes(req.action)) { reasons.push("ACTION_NOT_GRANTED"); continue; }
    if (res.kind === "DEMOGRAPHICS") {
      if (!req.field || !hit.fields?.includes(req.field)) { reasons.push("FIELD_NOT_GRANTED"); continue; }
    }
    const key = `${req.resource}|${req.action}${req.field ? `|${req.field}` : ""}`;
    if (g.duration === "ONE_TIME" && g.usedKeys.includes(key)) { reasons.push("GRANT_CONSUMED"); continue; }
    return { allow: true, grantId: g.id, consumeKey: g.duration === "ONE_TIME" ? key : null, reason: "GRANT" };
  }
  for (const r of REASON_PRIORITY) if (reasons.includes(r)) return { allow: false, reason: r };
  return { allow: false, reason: "NO_GRANT" };
}

/** Care is never blocked by an optional choice: this answers whether a care request depends on any optional grant (it never does). */
export function careDependsOnOptional(): false { return false; }

// ---- patient-facing wording (English and Arabic) --------------------------------------------------------------------------------------------------
type Loc = "en" | "ar";
const PURPOSE_TEXT: Record<Purpose, Record<Loc, string>> = {
  CARE: { en: "Your care", ar: "رعايتك الصحية" },
  ADMINISTRATION: { en: "Administration (appointments, billing)", ar: "الأمور الإدارية (المواعيد والفواتير)" },
  REMINDERS: { en: "Reminders", ar: "التذكيرات" },
  FAMILY_ACCESS: { en: "Family access", ar: "وصول أفراد العائلة" },
  SHARING: { en: "Sharing with a provider you choose", ar: "المشاركة مع مقدم رعاية تختاره" },
  MARKETING: { en: "Marketing (optional)", ar: "التسويق (اختياري)" },
  OFFERS: { en: "Offers (optional)", ar: "العروض (اختياري)" },
  WAITLIST: { en: "Waitlist (optional)", ar: "قائمة الانتظار (اختياري)" },
  MARKETPLACE_PARTICIPATION: { en: "Marketplace participation (optional)", ar: "المشاركة في السوق (اختياري)" },
};
const DURATION_TEXT: Record<Duration, Record<Loc, string>> = {
  ONE_TIME: { en: "One time only", ar: "مرة واحدة فقط" },
  VISIT_BOUND: { en: "Until this visit ends", ar: "حتى انتهاء هذه الزيارة" },
  H1: { en: "1 hour", ar: "ساعة واحدة" },
  H24: { en: "24 hours", ar: "24 ساعة" },
  D7: { en: "7 days", ar: "7 أيام" },
  ONGOING: { en: "Ongoing (until you withdraw, reviewed yearly)", ar: "مستمر (حتى تسحبه، ويُراجع سنويا)" },
};
const ACTION_TEXT: Record<Action, Record<Loc, string>> = {
  VIEW: { en: "view", ar: "عرض" },
  DOWNLOAD: { en: "download", ar: "تنزيل" },
  IMPORT: { en: "import into their records", ar: "استيراد إلى سجلاتهم" },
  SYNC: { en: "keep in sync", ar: "المزامنة المستمرة" },
};
export interface RequestView {
  requester: { name: string; role: string; facility: string };
  purpose: Purpose;
  purposeText: string;
  optional: boolean;
  durations: { value: Duration; text: string; preselected: false }[];
  items: { resource: string; fields: string[]; actions: { value: Action; text: string; preselected: false }[]; preselected: false }[];
  impact: string;
  expiresText: string;
}
/** What the patient sees before deciding. Nothing is preselected, in either language; optional purposes say so and say that care does not depend on them. */
export function describeRequest(r: { requesterName: string; requesterRole: string; facilityName: string; purpose: Purpose; items: GrantItem[]; durations: Duration[]; impact?: string | null }, locale: Loc): RequestView {
  const optional = isOptionalPurpose(r.purpose);
  const impact = r.impact?.trim() || (locale === "ar" ? "لن تتأثر رعايتك إذا رفضت." : "Your care is not affected if you decline.");
  return {
    requester: { name: r.requesterName, role: r.requesterRole, facility: r.facilityName },
    purpose: r.purpose,
    purposeText: PURPOSE_TEXT[r.purpose][locale],
    optional,
    durations: r.durations.map((d) => ({ value: d, text: DURATION_TEXT[d][locale], preselected: false as const })),
    items: r.items.map((it) => ({ resource: it.resource, fields: it.fields ?? [], preselected: false as const, actions: it.actions.map((a) => ({ value: a, text: ACTION_TEXT[a][locale], preselected: false as const })) })),
    impact: optional ? `${impact} ${locale === "ar" ? "هذا الطلب اختياري تماما." : "This request is entirely optional."}` : impact,
    expiresText: locale === "ar" ? "يمكنك سحب الموافقة في أي وقت." : "You can withdraw this at any time.",
  };
}
