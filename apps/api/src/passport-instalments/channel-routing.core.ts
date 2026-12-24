/**
 * D-AC (founder, 26 Dec 2026): Passport instalments are collected through a hybrid model chosen by PLAN CHANNEL.
 *
 * - Standalone provider (direct booking, provider site, standalone Business product): the PROVIDER is the responsible
 *   collection party, through an authorised payment provider.
 * - Marketplace-originated plan: channel-specific payment orchestration and settlement.
 * - Passport keeps the patient-facing plan and payment RECORDS. Kiorly Pay is the shared orchestration capability.
 * - Kiorly NEVER advances funds, extends credit or takes custody of customer funds. The three `false` fields below are
 *   literal types, so a route that says otherwise does not compile.
 *
 * Merchant-of-record, settlement and country legal questions are EXPLICIT and UNVERIFIED data on every route. Nothing in
 * this module decides them; counsel review per market is open (ADR, section "Unverified legal items").
 * Pure module: no I/O, no clock, no network, no database.
 */

export const PLAN_CHANNELS = ["MARKETPLACE", "STANDALONE"] as const;
export type PlanChannel = (typeof PLAN_CHANNELS)[number];

/** Where the booking behind the plan was sold. Anything not listed is refused (fail closed), never defaulted to MARKETPLACE. */
export const PLAN_ORIGINS = ["MARKETPLACE_BOOKING", "DIRECT_BOOKING", "PROVIDER_SITE", "STANDALONE_PRODUCT"] as const;
export type PlanOrigin = (typeof PLAN_ORIGINS)[number];

export type MerchantModel = "STANDALONE" | "MARKETPLACE";
export type Collector = "PROVIDER_VIA_AUTHORISED_PSP" | "MARKETPLACE_CHANNEL_ORCHESTRATION";
export type SettlementModel = "PSP_SETTLES_TO_PROVIDER_ACCOUNT" | "CHANNEL_SPECIFIC_SETTLEMENT";

export type CountryCode = "EG" | "SA" | "AE";

export class RoutingError extends Error {
  constructor(public readonly code: "UNKNOWN_PLAN_ORIGIN" | "UNKNOWN_PLAN_CHANNEL" | "CHANNEL_SWITCH_NOT_ALLOWED", message: string) {
    super(message);
    this.name = "RoutingError";
  }
}

export type CollectionRoute = Readonly<{
  channel: PlanChannel;
  merchantModel: MerchantModel;
  collector: Collector;
  settlement: SettlementModel;
  /** Passport owns the patient-facing plan and payment records on both channels. */
  recordOwner: "PASSPORT_PATIENT_PLAN_RECORDS";
  /** Kiorly Pay is the shared orchestration capability on both channels (it orchestrates, it does not hold money). */
  orchestrator: "KIORLY_PAY";
  kiorlyHoldsFunds: false;
  kiorlyAdvancesFunds: false;
  kiorlyExtendsCredit: false;
  /** Always UNVERIFIED in this code base: only qualified counsel can change it, and then it is a configuration change, not code. */
  legalStatus: "UNVERIFIED";
  country: CountryCode;
  unverifiedLegalItems: readonly string[];
}>;

export function channelForOrigin(origin: string): PlanChannel {
  switch (origin) {
    case "MARKETPLACE_BOOKING":
      return "MARKETPLACE";
    case "DIRECT_BOOKING":
    case "PROVIDER_SITE":
    case "STANDALONE_PRODUCT":
      return "STANDALONE";
    default:
      throw new RoutingError("UNKNOWN_PLAN_ORIGIN", `plan origin "${origin}" is not routable`);
  }
}

/** Items that need qualified legal or regulatory review. Questions, not conclusions (D2 options memo section 3). Egypt first. */
const COMMON_UNVERIFIED: readonly string[] = [
  "merchant of record per channel and per payment provider terms",
  "disclosure of the collecting party to the patient before each payment",
  "card-scheme and payment-provider rules on who may collect for a third-party service",
  "consumer-protection cooling-off, refund and chargeback liability allocation",
  "whether a provider-run instalment plan counts as consumer finance in this market",
];

const COUNTRY_UNVERIFIED: Readonly<Record<CountryCode, readonly string[]>> = {
  EG: [
    "Central Bank of Egypt: whether the marketplace channel needs a payment-facilitation licence or a licensed acquirer or aggregator partner",
    "Financial Regulatory Authority: consumer-finance treatment and any merchant-own-service exemption or threshold for instalments",
    "healthcare price-display and refund rules for patients",
    "tax invoice duties per collecting entity (ADR-011: providers file their own taxes; no tax-authority integration here)",
  ],
  SA: [
    "SAMA: whether the marketplace channel needs a payment-services licence",
    "whether a healthcare-provider instalment plan is treated as BNPL or consumer finance",
    "PDPL effects on payer data held by the payment owner",
  ],
  AE: [
    "Central Bank: retail-payment-services or stored-value licence for the marketplace channel",
    "emirate-level health regulator rules on pre-payment and refunds",
    "DIFC and ADGM free-zone differences",
  ],
};

const NOT_REVIEWED: readonly string[] = ["country not reviewed: every legal and regulatory item is open"];

export function unverifiedLegalItems(channel: PlanChannel, country: string): readonly string[] {
  const perCountry = COUNTRY_UNVERIFIED[country as CountryCode] ?? NOT_REVIEWED;
  const channelItem =
    channel === "MARKETPLACE"
      ? "marketplace channel: who the payment provider settles to, and whether any Kiorly-side settlement step exists, is undecided"
      : "standalone channel: the provider's own authorised payment provider agreement and its settlement terms are not reviewed here";
  return [channelItem, ...perCountry, ...COMMON_UNVERIFIED];
}

/** Resolve the route for a plan. The route is derived from explicit data (`channel`), never searched for or guessed. */
export function routeFor(channel: string, country: string): CollectionRoute {
  if (channel !== "MARKETPLACE" && channel !== "STANDALONE") {
    throw new RoutingError("UNKNOWN_PLAN_CHANNEL", `plan channel "${channel}" is not routable`);
  }
  const cc = (COUNTRY_UNVERIFIED[country as CountryCode] ? country : "EG") as CountryCode;
  const common = {
    recordOwner: "PASSPORT_PATIENT_PLAN_RECORDS",
    orchestrator: "KIORLY_PAY",
    kiorlyHoldsFunds: false,
    kiorlyAdvancesFunds: false,
    kiorlyExtendsCredit: false,
    legalStatus: "UNVERIFIED",
    country: cc,
    unverifiedLegalItems: unverifiedLegalItems(channel, country),
  } as const;
  return channel === "STANDALONE"
    ? { ...common, channel, merchantModel: "STANDALONE", collector: "PROVIDER_VIA_AUTHORISED_PSP", settlement: "PSP_SETTLES_TO_PROVIDER_ACCOUNT" }
    : { ...common, channel, merchantModel: "MARKETPLACE", collector: "MARKETPLACE_CHANNEL_ORCHESTRATION", settlement: "CHANNEL_SPECIFIC_SETTLEMENT" };
}

/** A plan's channel may change only while no instalment is in flight or collected (D2 memo: the idempotency key carries the channel). */
export function assertChannelSwitchAllowed(from: PlanChannel, to: PlanChannel, instalmentStates: readonly string[]): void {
  if (from === to) return;
  const blocking = instalmentStates.some((s) => s === "COLLECTION_PENDING" || s === "COLLECTION_UNKNOWN" || s === "COLLECTED");
  if (blocking) throw new RoutingError("CHANNEL_SWITCH_NOT_ALLOWED", "channel switch refused while an instalment is pending, unknown or collected");
}
