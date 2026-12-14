/**
 * §04 Dental display example — staged plan balance (money arithmetic only).
 * EGP 35,000 total · 15,000 paid · 20,000 due across six stages.
 * No clinical tooth/procedure invention — stage slots are opaque labels.
 */

export type DentalStageSlot = {
  index: number; // 1..n
  label: string;
  amountMinor: number;
  status: "PLANNED" | "COMPLETED" | "CANCELLED";
};

export type DentalStagedBalance = {
  currency: "EGP";
  totalMinor: number;
  paidMinor: number;
  dueMinor: number;
  stages: readonly DentalStageSlot[];
};

/** Integer minor units (piastres). */
export function egpMajorToMinor(major: number): number {
  if (!Number.isFinite(major)) throw Object.assign(new Error("AMOUNT_INVALID"), { code: "AMOUNT_INVALID" });
  return Math.round(major * 100);
}

/**
 * Build a six-stage plan for the mandate display example.
 * Remaining due is allocated across unfinished stages; paid amount is not tied to clinical content.
 */
export function buildSixStageDisplayExample(input?: {
  totalMajor?: number;
  paidMajor?: number;
}): DentalStagedBalance {
  const totalMinor = egpMajorToMinor(input?.totalMajor ?? 35_000);
  const paidMinor = egpMajorToMinor(input?.paidMajor ?? 15_000);
  if (paidMinor < 0 || totalMinor < 0 || paidMinor > totalMinor) {
    throw Object.assign(new Error("BALANCE_INVALID"), { code: "BALANCE_INVALID" });
  }
  const dueMinor = totalMinor - paidMinor;
  const stageCount = 6;
  const base = Math.floor(totalMinor / stageCount);
  const remainder = totalMinor - base * stageCount;
  const stages: DentalStageSlot[] = [];
  for (let i = 0; i < stageCount; i++) {
    stages.push({
      index: i + 1,
      label: `Stage ${i + 1}`,
      amountMinor: base + (i < remainder ? 1 : 0),
      status: "PLANNED",
    });
  }
  return { currency: "EGP", totalMinor, paidMinor, dueMinor, stages };
}

export function assertStagedBalanceInvariants(b: DentalStagedBalance): void {
  const sum = b.stages.reduce((a, s) => a + s.amountMinor, 0);
  if (sum !== b.totalMinor) {
    throw Object.assign(new Error("STAGE_SUM_MISMATCH"), { code: "STAGE_SUM_MISMATCH", sum, total: b.totalMinor });
  }
  if (b.paidMinor + b.dueMinor !== b.totalMinor) {
    throw Object.assign(new Error("PAID_DUE_MISMATCH"), { code: "PAID_DUE_MISMATCH" });
  }
  if (b.stages.length !== 6) {
    throw Object.assign(new Error("STAGE_COUNT"), { code: "STAGE_COUNT", n: b.stages.length });
  }
}
