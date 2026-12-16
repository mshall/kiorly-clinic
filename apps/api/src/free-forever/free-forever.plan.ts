import { PlanKey } from "@prisma/client";
import { MODULE_ENTITLEMENT_KEYS } from "../entitlements";

/**
 * Free Forever plan (flag `clinic.free_forever_v1`, default OFF). Limits and module switches are DATA here; nothing else
 * in the code base hard-codes a number. The plan is an OVERLAY on the entitlement model (EntitlementsService.resolve),
 * not a new PlanKey, so no enum migration and no Record<PlanKey, ...> table changes.
 *
 * Out of scope by design: collecting money. There is no price, no card step and no charge; an upgrade only records an
 * intent, behind the existing blocked payment gate (`clinic.kiorly_pay_gateway`, launch-locked).
 */
export const FREE_FOREVER_FLAG = "clinic.free_forever_v1" as const;
export const FREE_FOREVER_PAYMENT_GATE_FLAG = "clinic.kiorly_pay_gateway" as const;
export const FREE_FOREVER_PLAN_ID = "FREE_FOREVER" as const;

/** Countable resources the plan limits (beyond the entitlement `max_*` keys). */
export const FREE_FOREVER_RESOURCES = ["patients", "monthly_appointments", "storage_mb", "clinicians", "branches", "assistant_seats"] as const;
export type FreeForeverResource = (typeof FREE_FOREVER_RESOURCES)[number];

export const FREE_FOREVER_LIMITS: Readonly<Record<FreeForeverResource, number>> = {
  patients: 100,
  monthly_appointments: 60,
  storage_mb: 250,
  clinicians: 1,
  branches: 1,
  assistant_seats: 1,
};

/** Which entitlement key carries each limit when it is also a plan entitlement (so assertWithinLimit keeps working). */
export const FREE_FOREVER_LIMIT_ENTITLEMENT: Readonly<Partial<Record<FreeForeverResource, string>>> = {
  clinicians: "max_clinicians",
  branches: "max_branches",
  assistant_seats: "max_assistant_seats",
};

/** Modules ON. Everything else in MODULE_ENTITLEMENT_KEYS is OFF (see freeForeverEntitlements). */
export const FREE_FOREVER_MODULES_ON: readonly string[] = ["mod_clinical", "mod_front_desk", "mod_invoices"];

/**
 * No messaging cost: every paid-per-message or per-transaction channel is OFF, so a Free Forever clinic can never
 * generate a messaging or payment-rail cost for Kiorly. Marketplace commission is NOT touched by this plan: the plan
 * neither adds nor removes commission rules (see `commissionRules`).
 */
export const FREE_FOREVER_PLAN = {
  id: FREE_FOREVER_PLAN_ID,
  nameEn: "Free Forever",
  nameAr: "مجاني للأبد",
  /** The paid base plan row a Free Forever organisation still sits on (no PlanKey is added). */
  basePlanKey: PlanKey.LITE,
  priceMinor: 0,
  collectsMoney: false,
  messagingCost: "NONE",
  commissionRules: "UNCHANGED",
  limits: FREE_FOREVER_LIMITS,
  modulesOn: FREE_FOREVER_MODULES_ON,
  /** Upgrade ladder, smallest first. ENTERPRISE is contact-sales (quote only). */
  upgradeLadder: [PlanKey.LITE, PlanKey.PRO, PlanKey.CLINIC, PlanKey.ENTERPRISE] as readonly PlanKey[],
} as const;

/** Full entitlement map of the plan: every module key is explicit (true or false), limits are numbers. */
export function freeForeverEntitlements(): Record<string, boolean | number> {
  const out: Record<string, boolean | number> = {};
  for (const key of MODULE_ENTITLEMENT_KEYS) {
    if (key === "max_clinicians") out[key] = FREE_FOREVER_LIMITS.clinicians;
    else if (key === "max_branches") out[key] = FREE_FOREVER_LIMITS.branches;
    else if (key === "max_assistant_seats") out[key] = FREE_FOREVER_LIMITS.assistant_seats;
    else out[key] = FREE_FOREVER_MODULES_ON.includes(key);
  }
  // S02: the 250 MB storage cap must be visible to entitlements.getLimit("storage_mb") for an enrolled tenant.
  out.storage_mb = FREE_FOREVER_LIMITS.storage_mb;
  return out;
}
