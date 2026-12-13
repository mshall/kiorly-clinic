/**
 * V5 closed-loop referral (pure). Flags stay OFF at the service layer.
 * Consent revoke stops unauthorized future access; historical audit remains.
 */
export const REFERRAL_STATES = [
  "requested",
  "accepted",
  "scheduled",
  "completed",
  "reviewed",
  "followed_up",
  "declined",
  "expired",
  "cancelled",
] as const;
export type ReferralState = (typeof REFERRAL_STATES)[number];

const EDGES: Record<ReferralState, readonly ReferralState[]> = {
  requested: ["accepted", "declined", "expired", "cancelled"],
  accepted: ["scheduled", "cancelled", "expired"],
  scheduled: ["completed", "cancelled", "expired"],
  completed: ["reviewed", "cancelled"],
  reviewed: ["followed_up"],
  followed_up: [],
  declined: [],
  expired: [],
  cancelled: [],
};

export type Referral = {
  id: string;
  state: ReferralState;
  requesterId: string;
  destinationId: string;
  consentVersion: string;
  consentActive: boolean;
};

export function canTransition(from: ReferralState, to: ReferralState): boolean {
  return EDGES[from].includes(to);
}

export function applyTransition(r: Referral, to: ReferralState): Referral {
  if (!r.consentActive && to !== "cancelled" && to !== "expired") {
    throw new Error("CONSENT_REVOKED");
  }
  if (!canTransition(r.state, to)) throw new Error("ILLEGAL_TRANSITION");
  return { ...r, state: to };
}

export function revokeConsent(r: Referral): Referral {
  return { ...r, consentActive: false };
}

export function destinationSeesResult(r: Referral): boolean {
  return r.consentActive && (r.state === "completed" || r.state === "reviewed" || r.state === "followed_up");
}
