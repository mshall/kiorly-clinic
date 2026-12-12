import { z } from "zod";

const trialCommissionPolicy = z.enum([
  "WAIVE_ALL",
  "WAIVE_UP_TO_PLAN_PRICE",
  "CHARGE",
  "waived",
  "standard",
]);

const trialSchema = z.object({
  standardDays: z.number().int().min(1).max(730),
  foundingDays: z.number().int().min(1).max(730),
  activation: z.object({
    minVisits: z.number().int().min(1).max(10_000),
    withinDays: z.number().int().min(1).max(365),
  }),
  commissionPolicy: trialCommissionPolicy,
  cohorts: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(64),
        trialDays: z.number().int().min(1).max(730),
      }),
    )
    .max(50)
    .optional(),
});

/** KX-06 — patient-initiated change windows on Kiorly bookings (hours before start). */
export const marketplaceCancellationPolicySchema = z.object({
  patientCancelMinHours: z.number().int().min(0).max(168),
  patientRescheduleMinHours: z.number().int().min(0).max(168),
  depositRefundMinHours: z.number().int().min(0).max(336),
  maxPatientReschedules: z.number().int().min(0).max(10),
});

export type MarketplaceCancellationPolicy = z.infer<typeof marketplaceCancellationPolicySchema>;

export const MARKETPLACE_CANCELLATION_POLICY_DEFAULTS: MarketplaceCancellationPolicy = {
  patientCancelMinHours: 12,
  patientRescheduleMinHours: 12,
  depositRefundMinHours: 24,
  maxPatientReschedules: 2,
};

const marketplaceSchema = z.object({
  newPatientLookbackMonths: z.number().int().min(1).max(120),
  disputeWindowDays: z.number().int().min(1).max(90),
  benchmarkTargetRatio: z.number().min(0.05).max(1.5),
  autoConfirmHours: z.number().int().min(1).max(168),
  cancellationPolicy: marketplaceCancellationPolicySchema.optional(),
});

const liteSchema = z.object({
  commissionMonthlyCap: z.number().min(0).nullable(),
  minInvoice: z.number().min(0).max(1_000_000),
});

const dunningSchema = z.object({
  graceDays: z.number().int().min(1).max(90),
  readOnlyAfterDays: z.number().int().min(2).max(180),
  suspendAfterDays: z.number().int().min(3).max(365),
  /** Payment reminder offsets before the due date (0 = on the due date). Absent = built-in default [3, 0]. */
  reminderDaysBeforeDue: z.array(z.number().int().min(0).max(90)).max(6).optional(),
  /** Payment reminder offsets after the due date (each >= 1). Absent = none (today's behaviour). */
  reminderDaysAfterDue: z.array(z.number().int().min(1).max(90)).max(6).optional(),
});

const referralSchema = z.object({
  rewardMonths: z.number().int().min(0).max(24),
  expiryMonths: z.number().int().min(1).max(60),
  maxPerYear: z.number().int().min(0).max(100),
});

/**
 * GRW-P2-W (ADR-048) — provider credit: expiry of promotional and recovery lots and the amounts of the platform's own grants.
 * Amounts default to 0 (no grant): the founder has not set onboarding or connect-bonus prices (KX-12, NEEDS_HUMAN), so nothing is granted until a pack sets them.
 */
export const creditSchema = z.object({
  onboardingAmount: z.number().min(0).max(1_000_000),
  connectBonusAmount: z.number().min(0).max(1_000_000),
  promotionalExpiryMonths: z.number().int().min(1).max(60),
  recoveryExpiryMonths: z.number().int().min(1).max(120),
  /** Usage bundle skeleton: off until pricing is decided (KX-12 H-2, H-25); the contracts flag `clinic.usage_bundles` is not launch-locked yet (1.12.1 request). */
  usageBundlesEnabled: z.boolean().optional(),
});
export type CreditConfig = z.infer<typeof creditSchema>;
export const CREDIT_CONFIG_DEFAULTS: CreditConfig = { onboardingAmount: 0, connectBonusAmount: 0, promotionalExpiryMonths: 12, recoveryExpiryMonths: 24 };

/** ON-07 — field-sales rep commission; optional so existing packs stay valid. */
const salesRepSchema = z.object({
  commissionPercent: z.number().min(0).max(100),
  retentionDays: z.number().int().min(0).max(730),
});

/** FS-04 — when a booking needs a deposit and how the payment link behaves; optional so existing packs stay valid. */
export const depositPolicySchema = z.object({
  noShowThreshold: z.number().int().min(1).max(50),
  riskScoreThreshold: z.number().int().min(1).max(100),
  defaultPercentOfFee: z.number().min(1).max(100),
  linkExpiryHours: z.number().int().min(1).max(168),
  autoCancelUnpaid: z.boolean(),
});

export type DepositPolicy = z.infer<typeof depositPolicySchema>;

export const DEPOSIT_POLICY_DEFAULTS: DepositPolicy = {
  noShowThreshold: 2,
  riskScoreThreshold: 60,
  defaultPercentOfFee: 30,
  linkExpiryHours: 24,
  autoCancelUnpaid: false,
};

/** CR-10 — optional "cut no-shows or get N months free"; off by default. */
export const noShowGuaranteeSchema = z.object({
  enabled: z.boolean(),
  targetReductionPercent: z.number().min(1).max(100),
  creditMonths: z.number().int().min(1).max(12),
  baselineDays: z.number().int().min(7).max(90),
  evaluationDay: z.number().int().min(30).max(365),
  minBaselineAppointments: z.number().int().min(1).max(10_000),
});

export type NoShowGuaranteeConfig = z.infer<typeof noShowGuaranteeSchema>;

export const NO_SHOW_GUARANTEE_DEFAULTS: NoShowGuaranteeConfig = {
  enabled: false,
  targetReductionPercent: 30,
  creditMonths: 3,
  baselineDays: 30,
  evaluationDay: 120,
  minBaselineAppointments: 100,
};

/**
 * SUB-01: recurring subscription policy. Money-affecting, so it is changed ONLY through the maker-checker flow
 * (`SubscriptionPolicyService`), never by the plain commercial-config PUT. Engineering defaults; proration values are NEEDS_HUMAN (LG-SUB-3).
 */
export const subscriptionPolicySchema = z.object({
  autoRenewDefault: z.boolean(),
  orgMayDisableAutoRenew: z.boolean(),
  renewalReminderDaysBefore: z.array(z.number().int().min(0).max(90)).max(6),
  lapseAction: z.enum(["DOWNGRADE_TO_LITE", "READ_ONLY_SUSPEND"]),
  downgradeAfterDays: z.number().int().min(1).max(365),
  liteReadOnlyGraceDays: z.number().int().min(0).max(365),
  proration: z.object({
    upgradeTiming: z.enum(["IMMEDIATE", "PERIOD_END"]),
    downgradeTiming: z.enum(["IMMEDIATE", "PERIOD_END"]),
    creditUnusedOnDowngrade: z.boolean(),
  }),
  reminderQuietHours: z.object({ start: z.number().int().min(0).max(23), end: z.number().int().min(0).max(23) }),
});
export type SubscriptionPolicyConfig = z.infer<typeof subscriptionPolicySchema>;

export const SUBSCRIPTION_POLICY_DEFAULTS: SubscriptionPolicyConfig = {
  autoRenewDefault: true,
  orgMayDisableAutoRenew: true,
  renewalReminderDaysBefore: [7, 3, 1],
  lapseAction: "DOWNGRADE_TO_LITE",
  downgradeAfterDays: 15,
  liteReadOnlyGraceDays: 30,
  proration: { upgradeTiming: "IMMEDIATE", downgradeTiming: "PERIOD_END", creditUnusedOnDowngrade: false },
  reminderQuietHours: { start: 21, end: 8 },
};

export const SALES_REP_COMMISSION_DEFAULTS = { commissionPercent: 10, retentionDays: 90 } as const;

export const commercialConfigSchema = z
  .object({
    trial: trialSchema,
    kiorex: marketplaceSchema,
    lite: liteSchema,
    dunning: dunningSchema,
    referral: referralSchema,
    credit: creditSchema.optional(),
    salesRep: salesRepSchema.optional(),
    deposits: depositPolicySchema.optional(),
    noShowGuarantee: noShowGuaranteeSchema.optional(),
    subscription: subscriptionPolicySchema.optional(),
  })
  .superRefine((val, ctx) => {
    if (val.subscription && val.subscription.lapseAction === "DOWNGRADE_TO_LITE" && val.subscription.downgradeAfterDays <= val.dunning.graceDays) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "downgradeAfterDays must be greater than dunning.graceDays",
        path: ["subscription", "downgradeAfterDays"],
      });
    }
    if (val.noShowGuarantee && val.noShowGuarantee.evaluationDay <= val.noShowGuarantee.baselineDays) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "evaluationDay must be greater than baselineDays",
        path: ["noShowGuarantee", "evaluationDay"],
      });
    }
    if (val.dunning.readOnlyAfterDays <= val.dunning.graceDays) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "readOnlyAfterDays must be greater than graceDays",
        path: ["dunning", "readOnlyAfterDays"],
      });
    }
    if (val.dunning.suspendAfterDays <= val.dunning.readOnlyAfterDays) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "suspendAfterDays must be greater than readOnlyAfterDays",
        path: ["dunning", "suspendAfterDays"],
      });
    }
    if (val.trial.foundingDays < val.trial.standardDays) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "foundingDays must be >= standardDays",
        path: ["trial", "foundingDays"],
      });
    }
  });

export type CommercialConfig = z.infer<typeof commercialConfigSchema>;

export const DEFAULT_COMMERCIAL_CONFIG: CommercialConfig = {
  trial: {
    standardDays: 90,
    foundingDays: 180,
    activation: { minVisits: 20, withinDays: 30 },
    commissionPolicy: "WAIVE_UP_TO_PLAN_PRICE",
    cohorts: [],
  },
  kiorex: {
    newPatientLookbackMonths: 24,
    disputeWindowDays: 7,
    benchmarkTargetRatio: 0.5,
    autoConfirmHours: 24,
  },
  lite: {
    commissionMonthlyCap: null,
    minInvoice: 100,
  },
  dunning: {
    graceDays: 14,
    readOnlyAfterDays: 15,
    suspendAfterDays: 45,
  },
  referral: {
    rewardMonths: 1,
    expiryMonths: 12,
    maxPerYear: 12,
  },
  noShowGuarantee: { ...NO_SHOW_GUARANTEE_DEFAULTS },
};

export function resolveNoShowGuaranteeConfig(commercialConfig: unknown): NoShowGuaranteeConfig {
  const parsed = safeParseCommercialConfig(commercialConfig);
  if (parsed.success) {
    return { ...NO_SHOW_GUARANTEE_DEFAULTS, ...(parsed.data.noShowGuarantee ?? {}) };
  }
  // Loose read when pack is partial (tests / legacy rows) — still defaults to off.
  const raw =
    commercialConfig && typeof commercialConfig === "object"
      ? (commercialConfig as { noShowGuarantee?: Partial<NoShowGuaranteeConfig> }).noShowGuarantee
      : undefined;
  const loose = noShowGuaranteeSchema.safeParse({ ...NO_SHOW_GUARANTEE_DEFAULTS, ...(raw ?? {}) });
  return loose.success ? loose.data : { ...NO_SHOW_GUARANTEE_DEFAULTS };
}

export function parseCommercialConfig(input: unknown): CommercialConfig {
  return commercialConfigSchema.parse(input);
}

export function safeParseCommercialConfig(input: unknown) {
  return commercialConfigSchema.safeParse(input);
}