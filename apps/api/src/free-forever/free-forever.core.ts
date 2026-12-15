import { PlanKey } from "@prisma/client";
import { PLAN_MATRIX } from "../entitlements/plans-matrix";
import { FREE_FOREVER_LIMITS, FREE_FOREVER_MODULES_ON, FREE_FOREVER_RESOURCES, type FreeForeverResource } from "./free-forever.plan";

/** Pure rules (no I/O): limit checks, the downgrade rule, upgrade recommendation and the intent shape. */

export type FreeForeverUsage = Partial<Record<FreeForeverResource, number>>;
export type LimitState = "OK" | "AT_LIMIT" | "OVER_LIMIT";

export type ResourceStatus = { resource: FreeForeverResource; used: number; limit: number; state: LimitState };

export function limitState(used: number, limit: number): LimitState {
  if (used > limit) return "OVER_LIMIT";
  if (used === limit) return "AT_LIMIT";
  return "OK";
}

export function usageStatus(usage: FreeForeverUsage, limits: Readonly<Record<FreeForeverResource, number>> = FREE_FOREVER_LIMITS): ResourceStatus[] {
  return FREE_FOREVER_RESOURCES.map((resource) => {
    const used = Math.max(0, usage[resource] ?? 0);
    const limit = limits[resource];
    return { resource, used, limit, state: limitState(used, limit) };
  });
}

export type CreateDecision =
  | { allowed: true }
  | { allowed: false; code: "FREE_FOREVER_LIMIT_REACHED"; resource: FreeForeverResource; used: number; limit: number; upgradeIntentPath: string };

/** May ONE more record of `resource` be created? Only creation is ever refused; reads and edits are never affected. */
export function canCreate(resource: FreeForeverResource, used: number, adding = 1, limits: Readonly<Record<FreeForeverResource, number>> = FREE_FOREVER_LIMITS): CreateDecision {
  const limit = limits[resource];
  if (used + adding <= limit) return { allowed: true };
  return { allowed: false, code: "FREE_FOREVER_LIMIT_REACHED", resource, used, limit, upgradeIntentPath: "/free-forever/upgrade-intent" };
}

export type DowngradePlan = {
  /** Always 0: a downgrade never deletes or archives data. */
  deleteCount: 0;
  /** Resources already past the Free Forever limit: existing rows stay fully readable; only NEW rows are refused. */
  creationBlocked: FreeForeverResource[];
  /** Modules the previous plan had that Free Forever does not: reads keep working, writes need an upgrade. */
  readOnlyModules: string[];
  overLimit: ResourceStatus[];
};

/** Downgrade rule: nothing is deleted. Past a limit => creation blocked. Modules switched off => read-only (not hidden). */
export function planDowngrade(usage: FreeForeverUsage, previousEntitlements: Record<string, unknown>): DowngradePlan {
  const overLimit = usageStatus(usage).filter((s) => s.state === "OVER_LIMIT");
  const readOnlyModules = Object.keys(previousEntitlements)
    .filter((k) => k.startsWith("mod_") && previousEntitlements[k] && !FREE_FOREVER_MODULES_ON.includes(k))
    .sort();
  return { deleteCount: 0, creationBlocked: overLimit.map((s) => s.resource), readOnlyModules, overLimit };
}

export type UpgradeRecommendation = { targetPlan: PlanKey; reasons: string[] };

function planLimit(plan: PlanKey, key: string): number {
  const v = (PLAN_MATRIX as Record<string, Record<string, unknown>>)[plan]?.[key];
  return typeof v === "number" ? v : 0;
}

/** Smallest paid plan on the ladder that fits current usage and the wanted modules. Never charges anything. */
export function recommendUpgrade(usage: FreeForeverUsage, wantedModules: readonly string[] = [], ladder: readonly PlanKey[] = [PlanKey.LITE, PlanKey.PRO, PlanKey.CLINIC, PlanKey.ENTERPRISE]): UpgradeRecommendation {
  const reasons: string[] = [];
  for (const plan of ladder) {
    const m = (PLAN_MATRIX as Record<string, Record<string, unknown>>)[plan];
    if (!m) continue;
    const unlimited = (key: string) => planLimit(plan, key) < 0;
    const fitsClin = unlimited("max_clinicians") || (usage.clinicians ?? 0) <= planLimit(plan, "max_clinicians");
    const fitsBr = unlimited("max_branches") || (usage.branches ?? 0) <= planLimit(plan, "max_branches");
    const fitsSeats = unlimited("max_assistant_seats") || (usage.assistant_seats ?? 0) <= planLimit(plan, "max_assistant_seats");
    const missing = wantedModules.filter((k) => !m[k]);
    if (fitsClin && fitsBr && fitsSeats && missing.length === 0) {
      return { targetPlan: plan, reasons: reasons.length ? reasons : ["next_step"] };
    }
    if (!fitsClin) reasons.push(`${plan}:clinicians`);
    if (!fitsBr) reasons.push(`${plan}:branches`);
    if (!fitsSeats) reasons.push(`${plan}:assistant_seats`);
    for (const k of missing) reasons.push(`${plan}:${k}`);
  }
  return { targetPlan: PlanKey.ENTERPRISE, reasons };
}

export type UpgradeIntentShape = {
  targetPlan: PlanKey;
  /** The intent never collects money: no price, no card step, no charge. */
  collectsMoney: false;
  paymentStep: "BLOCKED_BY_PAYMENT_GATE";
  status: "OPEN";
};

export function buildUpgradeIntent(targetPlan: PlanKey, paymentGateOpen: boolean): UpgradeIntentShape {
  if (!(PLAN_MATRIX as Record<string, unknown>)[targetPlan]) throw new Error(`Unknown target plan ${targetPlan}`);
  // Even with the gate flag ON in the future this module records an intent only; completing payment is another unit.
  void paymentGateOpen;
  return { targetPlan, collectsMoney: false, paymentStep: "BLOCKED_BY_PAYMENT_GATE", status: "OPEN" };
}
