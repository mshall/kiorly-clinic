/**
 * FINAL-017 / FIN-01 consumer — Clinic (+ Nurse edition) authoritative billing projection.
 *
 * Pure types + assemblers (no Nest, no Prisma). Shape mirrors Marketplace
 * `kiorly.billing-subscription-projection.v1` so Control Center can ingest without
 * inventing zeros. Org×catalogue is never labelled contracted_authoritative.
 */

export type BillingVertical = "CLINIC" | "NURSING";

export type BillingRevenueKind =
  | "contracted_estimated"
  | "contracted_authoritative"
  | "recognized"
  | "cash"
  | "unavailable";

export type BillingAuthority = "authoritative" | "estimated" | "measured" | "unavailable";

export type BillingSourceFreshness =
  | "request_time"
  | "cached_stale_ok"
  | "eventual"
  | "unknown"
  | "unavailable";

export type BillingInterval = "MONTHLY" | "ANNUAL" | "UNKNOWN";

export type BillingSubscriptionStatus =
  | "ACTIVE"
  | "TRIALING"
  | "PAST_DUE"
  | "GRACE"
  | "READ_ONLY"
  | "CANCELLED"
  | "SUSPENDED"
  | "UNKNOWN"
  | "UNAVAILABLE";

/** Statuses that contribute to recognized / contracted MRR (Clinic PA-05). */
export const PAID_BILLING_STATUSES: readonly BillingSubscriptionStatus[] = [
  "ACTIVE",
  "PAST_DUE",
  "GRACE",
  "READ_ONLY",
] as const;

export interface BillingSubscriptionProjection {
  schema: "kiorly.billing-subscription-projection.v1";
  canonicalOrgId: string | null;
  subscriptionId: string | null;
  subscriptionStatus: BillingSubscriptionStatus;
  product: string;
  vertical: BillingVertical;
  country: string | null;
  currency: string | null;
  planVersion: string | null;
  contractualTerms: string | null;
  contractedRecurringMinor: number | null;
  billingInterval: BillingInterval;
  effectiveAt: string | null;
  trialEndsAt: string | null;
  renewalAt: string | null;
  discounts: readonly { code: string; amountMinor: number | null; note: string }[] | null;
  addOns: readonly { code: string; amountMinor: number | null; note: string }[] | null;
  invoiceRefs: readonly string[] | null;
  cancelExpandContract: {
    cancelAtPeriodEnd: boolean | null;
    expansionMinor: number | null;
    contractionMinor: number | null;
  } | null;
  revenueKind: BillingRevenueKind;
  authority: BillingAuthority;
  sourceFreshness: BillingSourceFreshness;
  reasonCode: string | null;
  limitation: string;
  asOf: string;
}

export interface BillingUnavailableSlot {
  vertical: BillingVertical;
  field: string;
  reasonCode: string;
  limitation: string;
  value: null;
}

/** Marketplace Control Center refuses NEVER_SUBSCRIBED unless these flags are all true. */
export const CLINIC_BILLING_SNAPSHOT_MAX_ROWS = 20_000;

export interface ClinicBillingSnapshotCompleteness {
  sourceComplete: boolean;
  paginationComplete: boolean;
  /** True only when terminal subscription rows are included and the current query was not truncated. */
  historyIncluded: boolean;
  sourceFreshness: BillingSourceFreshness;
  snapshotVersion: "kiorly.clinic-billing-read-snapshot.v1";
  rowCount: number;
  historyRowCount: number;
  organizationIdentity: "tenantId";
  limitation: string;
}

export interface ClinicBillingReadSnapshot {
  schema: "kiorly.clinic-billing-read-snapshot.v1";
  snapshotVersion: "kiorly.clinic-billing-read-snapshot.v1";
  asOf: string;
  market: string;
  product: "Kiorly Clinic";
  owningRepo: "mshall/kiorly-clinic";
  sourceComplete: boolean;
  paginationComplete: boolean;
  historyIncluded: boolean;
  sourceFreshness: BillingSourceFreshness;
  /** Terminal Clinic subscription rows (CANCELLED / SUSPENDED). Current rows stay in `subscriptions`. */
  history: BillingSubscriptionProjection[];
  completeness: ClinicBillingSnapshotCompleteness;
  subscriptions: BillingSubscriptionProjection[];
  aggregates: {
    recognizedMrrMinor: number | null;
    contractedAuthoritativeMrrMinor: number | null;
    currency: string | null;
    paidSubscriptionCount: number;
    trialSubscriptionCount: number;
  };
  unavailable: BillingUnavailableSlot[];
  guards: {
    orgCountTimesCatalogueIsNotAuthoritativeContractedMrr: true;
    neverFabricateZeroForUnavailable: true;
    nurseIsClinicEdition: true;
  };
}

export interface ClinicSubscriptionFact {
  subscriptionId: string;
  tenantId: string;
  /** OrganizationEdition: CLINIC | NURSE */
  edition: string;
  status: string;
  interval: string;
  planKey: string | null;
  planPriceVersion: number | null;
  /** Major units as decimal string (PlanPrice.amount). */
  planPriceAmount: string | null;
  planPriceCurrency: string | null;
  planPriceInterval: string | null;
  marketCode: string | null;
  activatedAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  trialEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  invoiceRefs: readonly string[];
}

export function moneyMulDiv(a: number, b: number, div: number): number {
  if (div === 0) return 0;
  return Math.floor((a * b) / div + 0.5);
}

export function amountStringToMinor(amount: string): number | null {
  const s = String(amount ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export function monthlyEquivalentMinor(priceMinor: number, interval: string): number | null {
  const i = interval.trim().toUpperCase();
  if (i === "MONTHLY") return priceMinor;
  if (i === "ANNUAL") return moneyMulDiv(priceMinor, 1, 12);
  return null;
}

export function mapSubscriptionStatus(raw: string): BillingSubscriptionStatus {
  const u = String(raw ?? "").trim().toUpperCase();
  const allowed: BillingSubscriptionStatus[] = [
    "ACTIVE",
    "TRIALING",
    "PAST_DUE",
    "GRACE",
    "READ_ONLY",
    "CANCELLED",
    "SUSPENDED",
  ];
  return (allowed as string[]).includes(u) ? (u as BillingSubscriptionStatus) : "UNKNOWN";
}

export function verticalForEdition(edition: string): BillingVertical {
  const u = String(edition ?? "").trim().toUpperCase();
  return u === "NURSE" || u === "NURSING" ? "NURSING" : "CLINIC";
}

export function productLabel(vertical: BillingVertical): string {
  return vertical === "NURSING" ? "Kiorly Nurse (Clinic edition)" : "Kiorly Clinic";
}

export function projectClinicSubscription(
  fact: ClinicSubscriptionFact,
  asOf: Date = new Date(),
): BillingSubscriptionProjection {
  const vertical = verticalForEdition(fact.edition);
  const status = mapSubscriptionStatus(fact.status);
  const intervalRaw = (fact.planPriceInterval ?? fact.interval ?? "").toUpperCase();
  const billingInterval: BillingInterval =
    intervalRaw === "MONTHLY" || intervalRaw === "ANNUAL" ? intervalRaw : "UNKNOWN";

  let contractedRecurringMinor: number | null = null;
  let reasonCode: string | null = null;
  let limitation =
    "Clinic Subscription × PlanPrice is the SaaS billing SoT. Amounts are monthly-equivalent contractual recurring in minor units.";
  let revenueKind: BillingRevenueKind = "unavailable";
  let authority: BillingAuthority = "unavailable";

  if (!fact.planPriceAmount || !fact.planPriceInterval) {
    reasonCode = "SUBSCRIPTION_MISSING_PLAN_PRICE";
    limitation =
      "Subscription has no bound PlanPrice; contractedRecurringMinor stays null (never coerce to 0).";
  } else {
    const priceMinor = amountStringToMinor(fact.planPriceAmount);
    if (priceMinor == null) {
      reasonCode = "PLAN_PRICE_AMOUNT_UNPARSEABLE";
      limitation = "PlanPrice.amount could not be parsed to minor units; value left null.";
    } else {
      const monthly = monthlyEquivalentMinor(priceMinor, fact.planPriceInterval);
      if (monthly == null) {
        reasonCode = "UNSUPPORTED_BILLING_INTERVAL";
        limitation = `Interval ${fact.planPriceInterval} is not MONTHLY/ANNUAL; contracted amount unavailable.`;
      } else if ((PAID_BILLING_STATUSES as readonly string[]).includes(status) || status === "TRIALING") {
        contractedRecurringMinor = monthly;
        revenueKind = "contracted_authoritative";
        authority = "authoritative";
        if (status === "TRIALING") {
          limitation =
            "Trialing subscription: contractual catalogue amount is projected for visibility; recognized MRR aggregates exclude TRIALING (PA-05 paid statuses only).";
        }
      } else {
        // Cancelled / suspended / unknown — still expose the bound price for CS, but do not call it active contracted MRR.
        contractedRecurringMinor = monthly;
        revenueKind = "contracted_authoritative";
        authority = "authoritative";
        reasonCode = "SUBSCRIPTION_NOT_IN_PAID_OR_TRIAL_STATUS";
        limitation = `Status ${status}: row is authoritative history; exclude from active contracted MRR aggregates.`;
      }
    }
  }

  return {
    schema: "kiorly.billing-subscription-projection.v1",
    canonicalOrgId: fact.tenantId,
    subscriptionId: fact.subscriptionId,
    subscriptionStatus: status,
    product: productLabel(vertical),
    vertical,
    country: fact.marketCode,
    currency: fact.planPriceCurrency,
    planVersion:
      fact.planPriceVersion != null
        ? `${fact.planKey ?? "PLAN"}:v${fact.planPriceVersion}`
        : fact.planKey,
    contractualTerms: fact.planKey
      ? `${fact.planKey}/${billingInterval}`
      : null,
    contractedRecurringMinor,
    billingInterval,
    effectiveAt: fact.activatedAt ?? fact.currentPeriodStart,
    trialEndsAt: fact.trialEndsAt,
    renewalAt: fact.currentPeriodEnd,
    discounts: null,
    addOns: null,
    invoiceRefs: fact.invoiceRefs.length ? [...fact.invoiceRefs] : null,
    cancelExpandContract: {
      cancelAtPeriodEnd: fact.cancelAtPeriodEnd,
      expansionMinor: null,
      contractionMinor: null,
    },
    revenueKind,
    authority,
    sourceFreshness: "request_time",
    reasonCode,
    limitation,
    asOf: asOf.toISOString(),
  };
}

/**
 * Assemble Clinic (+ Nurse) FIN-01 read snapshot for a market.
 * Recognized MRR = Σ monthlyEquivalent for PAID statuses only (PA-05).
 * Never fabricates 0 for unavailable fields at the row level.
 */
const TERMINAL_HISTORY_STATUSES = new Set(["CANCELLED", "SUSPENDED", "EXPIRED"]);

export function assembleClinicBillingReadSnapshot(input: {
  market: string;
  facts: readonly ClinicSubscriptionFact[];
  asOf?: Date;
  /** False when the producer truncated, dropped, or could not read the subscription source. */
  sourceComplete?: boolean;
  paginationComplete?: boolean;
  historyIncluded?: boolean;
}): ClinicBillingReadSnapshot {
  const asOf = input.asOf ?? new Date();
  const market = input.market.trim().toUpperCase();
  const inMarket = input.facts.filter(
    (f) => !f.marketCode || f.marketCode.toUpperCase() === market,
  );
  const subscriptions = inMarket.map((f) => projectClinicSubscription(f, asOf));

  let recognized = 0;
  let contracted = 0;
  let currency: string | null = null;
  let paidCount = 0;
  let trialCount = 0;
  let hasRecognized = false;
  let hasContracted = false;

  for (const row of subscriptions) {
    if (row.subscriptionStatus === "TRIALING") trialCount += 1;
    if ((PAID_BILLING_STATUSES as readonly string[]).includes(row.subscriptionStatus)) {
      paidCount += 1;
      if (row.contractedRecurringMinor != null) {
        recognized += row.contractedRecurringMinor;
        contracted += row.contractedRecurringMinor;
        hasRecognized = true;
        hasContracted = true;
        currency = row.currency ?? currency;
      }
    } else if (
      row.subscriptionStatus === "TRIALING" &&
      row.contractedRecurringMinor != null
    ) {
      // Trial contractual visibility does not enter recognized MRR.
      currency = row.currency ?? currency;
    }
  }

  const unavailable: BillingUnavailableSlot[] = [];
  if (!hasRecognized && paidCount === 0) {
    // Empty market is a real zero count of paid orgs — recognized MRR is 0, not unavailable.
    // Only mark unavailable when paid rows exist but every price is missing.
  }
  const paidMissingPrice = subscriptions.filter(
    (s) =>
      (PAID_BILLING_STATUSES as readonly string[]).includes(s.subscriptionStatus) &&
      s.contractedRecurringMinor == null,
  );
  for (const s of paidMissingPrice) {
    unavailable.push({
      vertical: s.vertical,
      field: `subscriptions[${s.subscriptionId}].contractedRecurringMinor`,
      reasonCode: s.reasonCode ?? "SUBSCRIPTION_MISSING_PLAN_PRICE",
      limitation: s.limitation,
      value: null,
    });
  }

  // Cohort expansion / NRR stay unavailable (no warehouse).
  for (const v of ["CLINIC", "NURSING"] as const) {
    unavailable.push({
      vertical: v,
      field: "expansionMrrMinor",
      reasonCode: "NO_SUBSCRIPTION_COHORT_SNAPSHOTS",
      limitation: "Expansion/contraction/churn cohort snapshots are not projected from Clinic yet.",
      value: null,
    });
  }

  const sourceComplete = input.sourceComplete !== false;
  const paginationComplete = input.paginationComplete !== false && sourceComplete;
  const historyIncluded = input.historyIncluded !== false && paginationComplete;
  const history = historyIncluded
    ? subscriptions.filter((row) => TERMINAL_HISTORY_STATUSES.has(row.subscriptionStatus) || row.subscriptionStatus === "CANCELLED")
    : [];
  const limitation = historyIncluded
    ? "Clinic keeps one Subscription row per tenant. Cancelled and suspended rows stay in this snapshot and are repeated in history. Absence after a complete read means the tenant has no subscription row."
    : "History or pagination was not proven complete. Consumers must not treat a missing organisation as NEVER_SUBSCRIBED.";

  return {
    schema: "kiorly.clinic-billing-read-snapshot.v1",
    snapshotVersion: "kiorly.clinic-billing-read-snapshot.v1",
    asOf: asOf.toISOString(),
    market,
    product: "Kiorly Clinic",
    owningRepo: "mshall/kiorly-clinic",
    sourceComplete,
    paginationComplete,
    historyIncluded,
    sourceFreshness: "request_time",
    history,
    completeness: {
      sourceComplete,
      paginationComplete,
      historyIncluded,
      sourceFreshness: "request_time",
      snapshotVersion: "kiorly.clinic-billing-read-snapshot.v1",
      rowCount: subscriptions.length,
      historyRowCount: history.length,
      organizationIdentity: "tenantId",
      limitation,
    },
    subscriptions,
    aggregates: {
      // Empty paid set → measured 0 (not fabricated unavailable).
      recognizedMrrMinor: hasRecognized || paidCount === 0 ? recognized : null,
      contractedAuthoritativeMrrMinor: hasContracted || paidCount === 0 ? contracted : null,
      currency,
      paidSubscriptionCount: paidCount,
      trialSubscriptionCount: trialCount,
    },
    unavailable,
    guards: {
      orgCountTimesCatalogueIsNotAuthoritativeContractedMrr: true,
      neverFabricateZeroForUnavailable: true,
      nurseIsClinicEdition: true,
    },
  };
}
