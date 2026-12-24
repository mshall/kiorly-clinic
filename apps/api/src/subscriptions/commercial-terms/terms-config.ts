/**
 * D-Y commercial terms: the CONFIGURABLE terms of a market (free months, percentage discount per billing interval, pause, immediate cancel, package-change
 * timing). This file holds NO commercial value: with nothing configured the terms are neutral (disabled, no free months, 0 percent, no pause). The numbers
 * come from the market pack path `featureDefaults.kiorlyBilling.commercialTerms`, which Kiorly Control Center writes through the commercial-config bridge
 * (maker-checker); the contract is in `_docs/architecture-hardening/D_Y_PRICING_ENGINE_AUDIT_2026-12-26.md`. Invalid configuration fails CLOSED to the
 * neutral terms and reports why; it never applies a half-read discount.
 */
import { createHash } from "node:crypto";
import { z } from "zod";

export const BILLING_INTERVALS = ["MONTHLY", "ANNUAL"] as const;
export type BillingIntervalName = (typeof BILLING_INTERVALS)[number];

/** A percentage with at most two decimals, 0 to 100. */
const percent = z.number().min(0).max(100).refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-9, "at most two decimals");
const timing = z.enum(["IMMEDIATE", "PERIOD_END"]);

export const commercialTermsSchema = z
  .object({
    /** The switch. Off: the lifecycle engine refuses every command. */
    enabled: z.boolean(),
    trial: z.object({ freeMonths: z.number().int().min(0).max(24) }).strict(),
    intervalDiscountPercent: z.object({ MONTHLY: percent, ANNUAL: percent }).strict(),
    pause: z.object({ allowed: z.boolean(), maxDays: z.number().int().min(1).max(365) }).strict(),
    cancel: z.object({ allowImmediate: z.boolean() }).strict(),
    packageChange: z.object({ upgradeTiming: timing, downgradeTiming: timing }).strict(),
  })
  .strict();

export type CommercialTerms = z.infer<typeof commercialTermsSchema>;

export const NEUTRAL_COMMERCIAL_TERMS: CommercialTerms = {
  enabled: false,
  trial: { freeMonths: 0 },
  intervalDiscountPercent: { MONTHLY: 0, ANNUAL: 0 },
  pause: { allowed: false, maxDays: 1 },
  cancel: { allowImmediate: false },
  packageChange: { upgradeTiming: "IMMEDIATE", downgradeTiming: "PERIOD_END" },
};

export type ResolvedTerms = { terms: CommercialTerms; source: "DEFAULT" | "MARKET_PACK" | "INVALID_FALLBACK"; issues: string[] };

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function resolveCommercialTerms(featureDefaults: unknown): ResolvedTerms {
  const raw = rec(rec(featureDefaults).kiorlyBilling).commercialTerms;
  if (raw === undefined || raw === null) return { terms: structuredClone(NEUTRAL_COMMERCIAL_TERMS), source: "DEFAULT", issues: [] };
  const parsed = commercialTermsSchema.safeParse(raw);
  if (!parsed.success) {
    return { terms: structuredClone(NEUTRAL_COMMERCIAL_TERMS), source: "INVALID_FALLBACK", issues: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  }
  return { terms: parsed.data, source: "MARKET_PACK", issues: [] };
}

/** Basis points (1 percent = 100) of an interval's discount. */
export const discountBpsOf = (terms: CommercialTerms, interval: BillingIntervalName): number => Math.round(terms.intervalDiscountPercent[interval] * 100);

function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canonical(x)]));
  return v;
}
/** A stable hash of the terms in force, written on every audit entry so a past transition can be explained. */
export const termsFingerprint = (terms: CommercialTerms): string => createHash("sha256").update(JSON.stringify(canonical(terms))).digest("hex").slice(0, 16);
