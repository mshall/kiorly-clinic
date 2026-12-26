import {
  NOT_INTEGRATED_CODE,
  type PayActionResult, type PayRecoveryApi, type ProviderFinanceSnapshot,
} from "./pay-recovery-model";

export const UNINTEGRATED_EMPTY_SNAPSHOT: ProviderFinanceSnapshot = Object.freeze({
  integration: "NOT_INTEGRATED",
  providerRef: "",
  country: "",
  legalGate: Object.freeze({ country: "", state: "INACTIVE_UNVALIDATED" as const, missingKeys: Object.freeze([]) }),
  balances: Object.freeze([]),
  upcomingPayouts: Object.freeze([]),
  recoveries: Object.freeze([]),
  holds: Object.freeze([]),
  statements: Object.freeze([]),
  messages: Object.freeze([]),
});

/** Clearly synthetic fixture data for tests and explicit preview only — never used by default route mount. */
export const SYNTHETIC_PROVIDER_SNAPSHOT: ProviderFinanceSnapshot = Object.freeze({
  integration: "FIXTURE_PREVIEW",
  providerRef: "prov-syn-01",
  country: "EG",
  legalGate: Object.freeze({ country: "EG", state: "INACTIVE_UNVALIDATED" as const, missingKeys: Object.freeze(["EG.recoveryCapMinor", "EG.reviewWindowDays"]) }),
  balances: Object.freeze([
    Object.freeze({ currency: "EGP", availableMinor: 120000, pendingMinor: 45000, reservedMinor: 15000, heldMinor: 90000, negativeMinor: 0, inTransitMinor: 30000 }),
    Object.freeze({ currency: "SAR", availableMinor: 80000, pendingMinor: 20000, reservedMinor: 5000, heldMinor: 40000, negativeMinor: 1200, inTransitMinor: 15000 }),
  ]),
  upcomingPayouts: Object.freeze([
    Object.freeze({ id: "pay-out-syn-01", currency: "EGP", amountMinor: 50000, deductionMinor: 12000, netMinor: 38000, scheduledForIso: "2027-01-05T00:00:00.000Z" }),
    Object.freeze({ id: "pay-out-syn-02", currency: "EGP", amountMinor: 30000, deductionMinor: 0, netMinor: 30000, scheduledForIso: "2027-01-12T00:00:00.000Z" }),
  ]),
  recoveries: Object.freeze([
    Object.freeze({ id: "rec-syn-01", currency: "EGP", remainingMinor: 125000, installmentMinor: 12500, nextDateIso: "2027-01-06T00:00:00.000Z", state: "SCHEDULED" as const }),
    Object.freeze({ id: "rec-syn-02", currency: "EGP", remainingMinor: 450000, installmentMinor: 45000, nextDateIso: "2027-01-20T00:00:00.000Z", state: "PAUSED" as const }),
  ]),
  holds: Object.freeze([
    Object.freeze({ id: "hld-syn-a1", currency: "EGP", amountMinor: 90000, status: "HOLD_ACTIVE" as const, templateValidated: true, classKey: "hClassDispute" as const, reasonKey: "hReasonDocs" as const, reviewDueIso: "2027-01-10T00:00:00.000Z" }),
    Object.freeze({ id: "hld-syn-b2", currency: "EGP", amountMinor: 60000, status: "HOLD_REVIEW" as const, templateValidated: false, classKey: "hClassTiming" as const, reasonKey: "hReasonWindow" as const, reviewDueIso: "2027-01-08T00:00:00.000Z" }),
  ]),
  statements: Object.freeze([
    Object.freeze({ id: "stm-syn-2026-11", periodKey: "2026-11", currency: "EGP", closingMinor: 240000 }),
    Object.freeze({ id: "stm-syn-2026-12", periodKey: "2026-12", currency: "EGP", closingMinor: 260000 }),
  ]),
  messages: Object.freeze([
    Object.freeze({ id: "msg-syn-1", atIso: "2026-12-24T10:00:00.000Z", author: "FINANCE_OPS" as const, bodyKey: "msgDocsRequested" as const }),
    Object.freeze({ id: "msg-syn-2", atIso: "2026-12-25T11:00:00.000Z", author: "PROVIDER" as const, bodyKey: "msgCaseReceived" as const }),
  ]),
});

function notIntegrated(): PayActionResult {
  return { ok: false, code: NOT_INTEGRATED_CODE };
}

/** Explicit fixture adapter: reads return synthetic data; all real-write/download methods return typed NOT_INTEGRATED. */
export function createFixturePayRecoveryApi(snapshot: ProviderFinanceSnapshot = SYNTHETIC_PROVIDER_SNAPSHOT): PayRecoveryApi {
  return {
    getProviderSnapshot: async () => snapshot,
    downloadStatement: async () => notIntegrated(),
    submitDispute: async () => notIntegrated(),
    submitAppeal: async () => notIntegrated(),
  };
}

/** Default route adapter until U10 client exists: honest empty unintegrated snapshot, every write/download returns NOT_INTEGRATED. */
export function createNotIntegratedPayRecoveryApi(): PayRecoveryApi {
  return {
    getProviderSnapshot: async () => UNINTEGRATED_EMPTY_SNAPSHOT,
    downloadStatement: async () => notIntegrated(),
    submitDispute: async () => notIntegrated(),
    submitAppeal: async () => notIntegrated(),
  };
}
