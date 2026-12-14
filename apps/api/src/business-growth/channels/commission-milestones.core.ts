import { DEFAULT_COMMISSION_MILESTONES } from "../business-growth.constants";

export type CommissionMilestoneKey = "FIRST_PAYMENT" | "ACTIVATION" | "DAY_90_RETAINED";

export type CommissionMilestoneRule = {
  key: CommissionMilestoneKey;
  /** Portion of the approved total commission (0–100), not of customer revenue. */
  portionPercent: number;
};

export type CommissionEvent = {
  key: CommissionMilestoneKey;
  occurredAt: Date;
};

export type CommissionLedgerLine = {
  key: CommissionMilestoneKey;
  portionPercent: number;
  amountMinor: number;
  status: "PENDING" | "EARNED" | "REVERSED";
  earnedAt: Date | null;
};

/**
 * Split an approved commission total across configurable milestones.
 * Amounts are integer minor units; remainder goes to the last earned/pending line.
 */
export function buildCommissionLedger(args: {
  totalCommissionMinor: number;
  rules?: readonly CommissionMilestoneRule[];
  events: CommissionEvent[];
  reversed?: boolean;
  asOf?: Date;
}): CommissionLedgerLine[] {
  const rules = [...(args.rules ?? DEFAULT_COMMISSION_MILESTONES)];
  const totalPct = rules.reduce((s, r) => s + r.portionPercent, 0);
  if (Math.abs(totalPct - 100) > 0.001) {
    throw new Error(`commission_rules_must_sum_to_100_got_${totalPct}`);
  }
  if (args.totalCommissionMinor < 0) throw new Error("commission_total_negative");
  if (args.reversed) {
    return rules.map((r) => ({
      key: r.key,
      portionPercent: r.portionPercent,
      amountMinor: 0,
      status: "REVERSED" as const,
      earnedAt: null,
    }));
  }

  const asOf = args.asOf ?? new Date();
  const occurred = new Map(args.events.filter((e) => e.occurredAt.getTime() <= asOf.getTime()).map((e) => [e.key, e.occurredAt]));

  const amounts = allocateMinor(args.totalCommissionMinor, rules.map((r) => r.portionPercent));
  return rules.map((r, i) => {
    const earnedAt = occurred.get(r.key) ?? null;
    return {
      key: r.key,
      portionPercent: r.portionPercent,
      amountMinor: amounts[i]!,
      status: earnedAt ? ("EARNED" as const) : ("PENDING" as const),
      earnedAt,
    };
  });
}

export function earnedCommissionMinor(lines: CommissionLedgerLine[]): number {
  return lines.filter((l) => l.status === "EARNED").reduce((s, l) => s + l.amountMinor, 0);
}

function allocateMinor(total: number, percents: number[]): number[] {
  const raw = percents.map((p) => Math.floor((total * p) / 100));
  let allocated = raw.reduce((s, n) => s + n, 0);
  let i = raw.length - 1;
  while (allocated < total && i >= 0) {
    raw[i]! += 1;
    allocated += 1;
    i -= 1;
  }
  return raw;
}
