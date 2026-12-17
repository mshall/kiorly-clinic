/**
 * V2 section 03. Registration by context: minimum fields by market, service, channel and assurance level, reuse of approved fields after preview, and
 * P50/P90 measurement of first action to confirmed registration. Verification is never weakened to be faster: a blocker is reported instead.
 */
export const SERVICES = ["CLINIC_VISIT", "PHARMACY_SALE", "DENTAL_PLAN", "LAB_ORDER", "RADIOLOGY_STUDY", "NURSING_VISIT", "MARKETPLACE_BOOKING"] as const;
export type Service = (typeof SERVICES)[number];
export const CHANNELS = ["WALK_IN", "PHONE", "WEB", "APP", "KIOSK", "MANUAL", "ASSISTED"] as const;
export type RegChannel = (typeof CHANNELS)[number];
export type Assurance = "IA0" | "IA1" | "IA2" | "IA3";
const IA_RANK: Record<Assurance, number> = { IA0: 0, IA1: 1, IA2: 2, IA3: 3 };

export type Field =
  | "name" | "phone" | "dob" | "sex" | "nationalId" | "address" | "contactPerson" | "insurancePlan" | "planMemberId" | "serviceLocation"
  | "specimenId" | "studyId" | "orderingProvider" | "preferredSlot" | "consentToBook" | "locale";

/** Secrets that staff must never collect. Any such key in a submission is rejected, not stored. */
export const FORBIDDEN_SECRET_KEYS = ["password", "pin", "otp", "passcode", "recoveryCode", "securityAnswer", "cvv", "cardNumber"] as const;

export interface RegContext { market: string; service: Service; channel: RegChannel; assurance: Assurance; stage?: "BOOKING" | "FIRST_VISIT" | "TREATMENT_PLAN"; anonymousRequested?: boolean }
export interface RegRules {
  /** Markets where anonymous pharmacy sale is permitted. Empty by default: a market must opt in. */
  anonymousSaleMarkets: readonly string[];
  /** Markets that additionally require a national id for clinic registration. */
  nationalIdMarkets: readonly string[];
}
export const DEFAULT_RULES: RegRules = { anonymousSaleMarkets: [], nationalIdMarkets: [] };

const BASE: Record<Service, Field[]> = {
  CLINIC_VISIT: ["name", "phone"], // minimal visit registration
  PHARMACY_SALE: ["name", "phone"],
  DENTAL_PLAN: ["name", "phone", "dob"],
  LAB_ORDER: ["name", "phone", "dob", "sex"],
  RADIOLOGY_STUDY: ["name", "phone", "dob", "sex"],
  NURSING_VISIT: ["name", "phone", "dob", "serviceLocation", "contactPerson"],
  MARKETPLACE_BOOKING: ["name", "phone", "preferredSlot", "consentToBook"], // booking prerequisites only
};

export interface Requirement { required: Field[]; optional: Field[]; anonymousAllowed: boolean; stageDeferred: Field[]; passportRequired: false; smartphoneRequired: false }

export function requirements(ctx: RegContext, rules: RegRules = DEFAULT_RULES): Requirement {
  const req = new Set<Field>(BASE[ctx.service]);
  const deferred: Field[] = [];
  const anonymousAllowed = ctx.service === "PHARMACY_SALE" && rules.anonymousSaleMarkets.includes(ctx.market);
  if (anonymousAllowed && ctx.anonymousRequested) { req.clear(); }
  if (ctx.service === "DENTAL_PLAN") {
    // plan-specific fields at the stage that needs them, not at the front desk
    if (ctx.stage === "TREATMENT_PLAN") { req.add("insurancePlan"); req.add("planMemberId"); } else { deferred.push("insurancePlan", "planMemberId"); }
  }
  if (ctx.service === "LAB_ORDER") { req.add("specimenId"); }
  if (ctx.service === "RADIOLOGY_STUDY") { req.add("studyId"); }
  if (ctx.service === "CLINIC_VISIT" && rules.nationalIdMarkets.includes(ctx.market) && IA_RANK[ctx.assurance] >= 2) req.add("nationalId");
  // Higher assurance asks for more proof of identity, never for more medical detail.
  if (IA_RANK[ctx.assurance] >= 3 && ctx.service !== "MARKETPLACE_BOOKING" && !anonymousAllowed) req.add("dob");
  // An existing, verified returning patient needs only to be selected: handled by reuse, not here.
  const optional = (["address", "locale"] as Field[]).filter((f) => !req.has(f) && ctx.service !== "MARKETPLACE_BOOKING");
  return { required: [...req], optional, anonymousAllowed, stageDeferred: deferred, passportRequired: false, smartphoneRequired: false };
}

export type Provided = Partial<Record<string, unknown>>;
export function forbiddenKeys(provided: Provided): string[] {
  return Object.keys(provided).filter((k) => (FORBIDDEN_SECRET_KEYS as readonly string[]).some((s) => k.toLowerCase() === s.toLowerCase()));
}
export type RegEvaluation = { ok: true; missing: [] } | { ok: false; missing: Field[]; rejected: string[] };
export function evaluate(ctx: RegContext, provided: Provided, rules: RegRules = DEFAULT_RULES): RegEvaluation {
  const rejected = forbiddenKeys(provided);
  const missing = requirements(ctx, rules).required.filter((f) => provided[f] === undefined || provided[f] === null || String(provided[f]).trim() === "");
  if (rejected.length || missing.length) return { ok: false, missing, rejected };
  return { ok: true, missing: [] };
}

export interface KnownField { field: Field; value: string; approvedForReuse: boolean; sourceOrg: string }
/** Reuse of approved fields after preview: nothing is applied until the patient or staff confirms the preview, and unapproved fields are asked again. */
export function previewReuse(ctx: RegContext, known: readonly KnownField[], sameOrg: (org: string) => boolean = () => false, rules: RegRules = DEFAULT_RULES): { reuse: KnownField[]; ask: Field[]; needsConfirmation: boolean } {
  const need = requirements(ctx, rules).required;
  const reuse: KnownField[] = [];
  const ask: Field[] = [];
  for (const f of need) {
    const k = known.find((x) => x.field === f && (x.approvedForReuse || sameOrg(x.sourceOrg)));
    if (k) reuse.push(k); else ask.push(f);
  }
  return { reuse, ask, needsConfirmation: reuse.length > 0 };
}

// ---- measurement ------------------------------------------------------------------------------------------------------------------------------
export type Cohort = "EXISTING_UNCOMPLICATED" | "FIRST_VISIT" | "RECEIPT_LINK" | "FAMILY_SELECTION" | "MANUAL";
export interface Timing { sessionId: string; product: string; cohort: Cohort; startedAt: number; confirmedAt: number | null; verificationMs: number; outcome: "CONFIRMED" | "REFUSED" | "DUPLICATE_SUBMISSION" | "ABANDONED" | "BLOCKED"; blocker?: string }

/** Nearest-rank percentile. Empty input returns null, never zero: an unmeasured cohort must not look fast. */
export function percentile(values: readonly number[], p: number): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
}
export const TARGETS_MS: Record<Cohort, { p50: number; p90: number } | null> = {
  EXISTING_UNCOMPLICATED: { p50: 10_000, p90: 15_000 },
  RECEIPT_LINK: { p50: 5_000, p90: 10_000 }, // "seconds": 5 s / 10 s is a stated assumption, to be confirmed by the founder
  FIRST_VISIT: null, FAMILY_SELECTION: null, MANUAL: null,
};
export interface CohortReport { product: string; cohort: Cohort; n: number; confirmed: number; totalP50: number | null; totalP90: number | null; activeP50: number | null; activeP90: number | null; verificationP50: number | null; meetsTarget: boolean | null; blockers: Record<string, number>; note: string }
export function report(timings: readonly Timing[]): CohortReport[] {
  const keys = new Map<string, Timing[]>();
  for (const t of timings) { const k = `${t.product}|${t.cohort}`; keys.set(k, [...(keys.get(k) ?? []), t]); }
  const out: CohortReport[] = [];
  for (const [k, rows] of keys) {
    const [product, cohort] = k.split("|") as [string, Cohort];
    const done = rows.filter((r) => r.outcome === "CONFIRMED" && r.confirmedAt !== null);
    const total = done.map((r) => (r.confirmedAt as number) - r.startedAt);
    const active = done.map((r) => Math.max(0, (r.confirmedAt as number) - r.startedAt - r.verificationMs));
    const t = TARGETS_MS[cohort];
    const blockers: Record<string, number> = {};
    for (const r of rows) if (r.outcome !== "CONFIRMED") { const b = r.blocker ?? r.outcome; blockers[b] = (blockers[b] ?? 0) + 1; }
    const p50 = percentile(total, 50), p90 = percentile(total, 90);
    out.push({
      product, cohort, n: rows.length, confirmed: done.length, totalP50: p50, totalP90: p90, activeP50: percentile(active, 50), activeP90: percentile(active, 90),
      verificationP50: percentile(done.map((r) => r.verificationMs), 50),
      meetsTarget: t && p50 !== null && p90 !== null ? p50 <= t.p50 && p90 <= t.p90 : null, blockers,
      note: done.length < 30 ? "FEWER_THAN_30_SAMPLES: indicative only" : "",
    });
  }
  return out.sort((a, b) => (a.product + a.cohort).localeCompare(b.product + b.cohort));
}
/** A repeated submission with the same key within a window is one registration, not two. */
export function dedupeSubmissions<T extends { key: string; at: number }>(subs: readonly T[], windowMs = 60_000): T[] {
  const last = new Map<string, number>();
  const kept: T[] = [];
  for (const s of [...subs].sort((a, b) => a.at - b.at)) {
    const prev = last.get(s.key);
    if (prev !== undefined && s.at - prev <= windowMs) continue;
    last.set(s.key, s.at); kept.push(s);
  }
  return kept;
}
