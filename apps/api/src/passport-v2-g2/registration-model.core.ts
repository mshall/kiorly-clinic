import { percentile, requirements, previewReuse, TARGETS_MS, type Cohort, type Field, type RegContext, type RegRules, type Service } from "./registration-context.core";

/**
 * V2 section 03: admin-editable minimum-field overrides, and a MODELED (never measured) per-product timing from the real requirement matrix.
 * The model only answers "how many things must the person do for this context", with declared per-step costs. Real P50/P90 come from recorded samples.
 */
export interface FieldOverride { market: string; service: Service; channel: string | null; assurance: string | null; add: Field[]; remove: Field[] }
/** Fields an admin can never remove: clinical identifiers and the person's name outside an anonymous sale. */
const FLOOR: Partial<Record<Service, Field[]>> = { LAB_ORDER: ["name", "specimenId"], RADIOLOGY_STUDY: ["name", "studyId"], CLINIC_VISIT: ["name"], DENTAL_PLAN: ["name"], NURSING_VISIT: ["name", "serviceLocation"], MARKETPLACE_BOOKING: ["name", "consentToBook"], PHARMACY_SALE: [] };
export class OverrideRejected extends Error { constructor(public fields: Field[]) { super(`OVERRIDE_REJECTED:${fields.join(",")}`); } }

export function validateOverride(o: Pick<FieldOverride, "service" | "remove">): void {
  const bad = (FLOOR[o.service] ?? []).filter((f) => o.remove.includes(f));
  if (bad.length) throw new OverrideRejected(bad);
}
const matches = (o: FieldOverride, c: RegContext): boolean => o.market === c.market && o.service === c.service && (o.channel === null || o.channel === c.channel) && (o.assurance === null || o.assurance === c.assurance);
/** Most specific override last: market+service, then channel, then assurance. Anonymous pharmacy sales keep an empty set unless explicitly added. */
export function requirementsWithOverrides(ctx: RegContext, overrides: readonly FieldOverride[], rules?: RegRules): { required: Field[]; optional: Field[]; applied: number } {
  const base = requirements(ctx, rules);
  const set = new Set<Field>(base.required);
  const ranked = overrides.filter((o) => matches(o, ctx)).sort((a, b) => Number(a.channel !== null) + Number(a.assurance !== null) - (Number(b.channel !== null) + Number(b.assurance !== null)));
  for (const o of ranked) { validateOverride(o); for (const f of o.add) set.add(f); for (const f of o.remove) set.delete(f); }
  return { required: [...set], optional: base.optional.filter((f) => !set.has(f)), applied: ranked.length };
}

/** Declared per-step human cost in ms. A model, not a measurement. */
export const STEP_COST_MS = { select: 1500, field: 2500, verifyWait: 3000, confirm: 1000, previewConfirm: 1500 } as const;
export interface ModeledRun { product: Service; cohort: Cohort; steps: number; totalMs: number; verificationMs: number; activeMs: number }
export function modelRun(product: Service, cohort: Cohort, ctx: Omit<RegContext, "service">, jitter = 1): ModeledRun {
  const c: RegContext = { ...ctx, service: product };
  const req = requirements(c).required;
  const perVisit: Field[] = ["specimenId", "studyId", "serviceLocation", "preferredSlot", "consentToBook"];
  const reusable: Field[] = cohort === "EXISTING_UNCOMPLICATED" || cohort === "RECEIPT_LINK" ? req.filter((f) => !perVisit.includes(f)) : [];
  const known = reusable.map((f) => ({ field: f, value: "x", approvedForReuse: true, sourceOrg: "o" }));
  const reuse = previewReuse(c, known);
  const typed = reuse.ask.length + (cohort === "FIRST_VISIT" ? 0 : 0);
  const verification = cohort === "RECEIPT_LINK" ? 0 : cohort === "EXISTING_UNCOMPLICATED" ? 0 : STEP_COST_MS.verifyWait;
  const active = STEP_COST_MS.select + typed * STEP_COST_MS.field + (reuse.needsConfirmation ? STEP_COST_MS.previewConfirm : 0) + STEP_COST_MS.confirm;
  const scale = (n: number): number => Math.round(n * jitter);
  return { product, cohort, steps: 1 + typed + (reuse.needsConfirmation ? 1 : 0) + 1, totalMs: scale(active + verification), verificationMs: verification, activeMs: scale(active) };
}
/** Deterministic spread (0.8x to 1.4x) so a fixture run has a distribution without randomness. */
export function modeledReport(products: readonly Service[], ctx: Omit<RegContext, "service">): { label: "MODELED_NOT_MEASURED"; rows: { product: Service; cohort: Cohort; p50: number | null; p90: number | null; target: { p50: number; p90: number } | null; meetsTarget: boolean | null }[] } {
  const cohorts: Cohort[] = ["EXISTING_UNCOMPLICATED", "FIRST_VISIT", "RECEIPT_LINK"];
  const rows = [];
  for (const product of products) for (const cohort of cohorts) {
    const totals = Array.from({ length: 50 }, (_, i) => modelRun(product, cohort, ctx, 0.8 + (i / 49) * 0.6).totalMs);
    const p50 = percentile(totals, 50), p90 = percentile(totals, 90), target = TARGETS_MS[cohort];
    rows.push({ product, cohort, p50, p90, target, meetsTarget: target && p50 !== null && p90 !== null ? p50 <= target.p50 && p90 <= target.p90 : null });
  }
  return { label: "MODELED_NOT_MEASURED", rows };
}
