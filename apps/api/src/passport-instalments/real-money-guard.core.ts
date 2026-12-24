import { getFlagDefinition } from "../feature-flags/feature-flag-keys";
import type { PayMode } from "./pay-port";

/**
 * Real-money mode is never the default and never implied. It needs an EXPLICIT, registered, launch-locked flag that is ON.
 * `clinic.pay_collections` is the existing launch-locked key whose gate is "mock providers only until LG-COM-18 funds-flow
 * sign-off", which is exactly this decision. A new key is deliberately not added here (it would need the contracts flag
 * catalogue and inventories); the coordinator can swap the key through the governed flag path. This module never flips a flag.
 */
export const REAL_MONEY_FLAG_KEY = "clinic.pay_collections";

export class RealMoneyGuardError extends Error {
  constructor(public readonly code: "REAL_MONEY_NOT_ENABLED" | "REAL_MONEY_FLAG_NOT_LAUNCH_LOCKED" | "ADAPTER_MODE_MISMATCH", message: string) {
    super(message);
    this.name = "RealMoneyGuardError";
  }
}

export type FlagReader = (key: string) => boolean;

/** Throws unless the requested mode is allowed. SYNTHETIC is always allowed and must be paired with a SYNTHETIC adapter. */
export function resolveCollectionMode(requested: PayMode, adapterMode: PayMode, isFlagOn: FlagReader): PayMode {
  if (requested !== adapterMode) throw new RealMoneyGuardError("ADAPTER_MODE_MISMATCH", `requested ${requested} but adapter is ${adapterMode}`);
  if (requested === "SYNTHETIC") return "SYNTHETIC";
  const def = getFlagDefinition(REAL_MONEY_FLAG_KEY);
  if (!def || !def.launchLocked) throw new RealMoneyGuardError("REAL_MONEY_FLAG_NOT_LAUNCH_LOCKED", `${REAL_MONEY_FLAG_KEY} must be a registered launch-locked flag`);
  if (isFlagOn(REAL_MONEY_FLAG_KEY) !== true) throw new RealMoneyGuardError("REAL_MONEY_NOT_ENABLED", `real-money mode needs ${REAL_MONEY_FLAG_KEY} (launch-locked) to be ON`);
  return "REAL";
}
