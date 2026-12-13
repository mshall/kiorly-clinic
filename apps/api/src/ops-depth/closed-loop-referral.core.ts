/**
 * Closed-loop clinical referral scaffold (V5 P1). Tenant-scoped. Consent revoke stops access.
 * Writes stay behind clinic.ops_depth_v4 (OFF). No AI, no I/O.
 */

import { V5_MIGRATION_RECOVERY_FLAG } from "./csv-import-preview.core";

export const REFERRAL_STATES = [
  "REQUESTED",
  "ACKNOWLEDGED",
  "ACCEPTED",
  "SCHEDULED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const;

export type ReferralState = (typeof REFERRAL_STATES)[number];

const FORWARD: Record<ReferralState, readonly ReferralState[]> = {
  REQUESTED: ["ACKNOWLEDGED", "CANCELLED"],
  ACKNOWLEDGED: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["SCHEDULED", "CANCELLED"],
  SCHEDULED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export interface Referral {
  id: string;
  tenantId: string;
  state: ReferralState;
  /** Patient share / partner-read consent currently in force. */
  consentActive: boolean;
}

export function canTransition(from: ReferralState, to: ReferralState): boolean {
  return FORWARD[from].includes(to);
}

export function transitionReferral(r: Referral, to: ReferralState, flagEnabled: boolean): Referral {
  if (!flagEnabled) throw Object.assign(new Error("FEATURE_DISABLED"), { code: "FEATURE_DISABLED", key: V5_MIGRATION_RECOVERY_FLAG });
  if (!canTransition(r.state, to)) {
    throw Object.assign(new Error("ILLEGAL_REFERRAL_TRANSITION"), { code: "ILLEGAL_REFERRAL_TRANSITION", from: r.state, to });
  }
  return { ...r, state: to };
}

/** Consent revoke is always allowed (safety): access stops even when the flag is OFF. */
export function revokeReferralConsent(r: Referral): Referral {
  return { ...r, consentActive: false };
}

/**
 * Partner / receiving-clinic access: same tenant, consent still active, and not a terminal cancel
 * after revoke. Completed stays readable for the originating tenant only while consent holds.
 */
export function canAccessReferral(actorTenantId: string, r: Referral): boolean {
  if (actorTenantId !== r.tenantId) return false;
  if (!r.consentActive) return false;
  return true;
}
