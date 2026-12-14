/**
 * §04 Nursing / Home Care — agency quote net example (money arithmetic only).
 * Revenue EGP 1,000 − cost 200 − cost 600 = net 200.
 * Six periods at that net recover EGP 1,200 setup.
 */

export type NursingAgencyQuote = {
  currency: "EGP";
  revenueMinor: number;
  costAMinor: number;
  costBMinor: number;
  netMinor: number;
  setupMinor: number;
  periodsToRecoverSetup: number;
};

export function egpMajorToMinor(major: number): number {
  if (!Number.isFinite(major)) throw Object.assign(new Error("AMOUNT_INVALID"), { code: "AMOUNT_INVALID" });
  return Math.round(major * 100);
}

export function buildMandateAgencyQuote(input?: {
  revenueMajor?: number;
  costAMajor?: number;
  costBMajor?: number;
  setupMajor?: number;
}): NursingAgencyQuote {
  const revenueMinor = egpMajorToMinor(input?.revenueMajor ?? 1_000);
  const costAMinor = egpMajorToMinor(input?.costAMajor ?? 200);
  const costBMinor = egpMajorToMinor(input?.costBMajor ?? 600);
  const setupMinor = egpMajorToMinor(input?.setupMajor ?? 1_200);
  const netMinor = revenueMinor - costAMinor - costBMinor;
  if (netMinor <= 0) {
    throw Object.assign(new Error("NET_NON_POSITIVE"), { code: "NET_NON_POSITIVE", netMinor });
  }
  if (setupMinor % netMinor !== 0) {
    throw Object.assign(new Error("SETUP_NOT_EVENLY_RECOVERABLE"), {
      code: "SETUP_NOT_EVENLY_RECOVERABLE",
      setupMinor,
      netMinor,
    });
  }
  return {
    currency: "EGP",
    revenueMinor,
    costAMinor,
    costBMinor,
    netMinor,
    setupMinor,
    periodsToRecoverSetup: setupMinor / netMinor,
  };
}

export function assertAgencyQuoteInvariants(q: NursingAgencyQuote): void {
  if (q.revenueMinor - q.costAMinor - q.costBMinor !== q.netMinor) {
    throw Object.assign(new Error("NET_MISMATCH"), { code: "NET_MISMATCH" });
  }
  if (q.periodsToRecoverSetup !== 6) {
    throw Object.assign(new Error("PERIODS_NOT_SIX"), {
      code: "PERIODS_NOT_SIX",
      periods: q.periodsToRecoverSetup,
    });
  }
  if (q.netMinor * q.periodsToRecoverSetup !== q.setupMinor) {
    throw Object.assign(new Error("SETUP_RECOVERY_MISMATCH"), { code: "SETUP_RECOVERY_MISMATCH" });
  }
}
