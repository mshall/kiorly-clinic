/**
 * V6 closed-loop referral state machine (pure). Service layer stays behind flags OFF.
 * Consent revoke stops unauthorized future access; historical audit remains with the record.
 */
export const REFERRAL_STATES = [
  "draft",
  "requested",
  "sent",
  "received",
  "accepted",
  "declined",
  "scheduled",
  "in_progress",
  "completed",
  "report_available",
  "reviewed",
  "follow_up_required",
  "follow_up_scheduled",
  "followed_up",
  "expired",
  "cancelled",
  "consent_withdrawn",
  "unable_to_complete",
] as const;
export type ReferralState = (typeof REFERRAL_STATES)[number];

const EDGES: Record<ReferralState, readonly ReferralState[]> = {
  draft: ["requested", "cancelled"],
  // Short path (same-org / partner desk): requested → accepted.
  // Long path (marketplace / external): requested → sent → received → accepted.
  requested: ["sent", "accepted", "declined", "expired", "cancelled", "consent_withdrawn"],
  sent: ["received", "accepted", "declined", "expired", "cancelled", "consent_withdrawn"],
  received: ["accepted", "declined", "expired", "cancelled", "consent_withdrawn"],
  accepted: ["scheduled", "cancelled", "expired", "consent_withdrawn", "unable_to_complete"],
  declined: [],
  // Short path may complete without an explicit in_progress tick.
  scheduled: ["in_progress", "completed", "report_available", "cancelled", "expired", "consent_withdrawn", "unable_to_complete"],
  in_progress: ["completed", "report_available", "cancelled", "unable_to_complete", "consent_withdrawn"],
  completed: ["report_available", "reviewed", "cancelled"],
  report_available: ["reviewed", "cancelled"],
  reviewed: ["follow_up_required", "followed_up"],
  follow_up_required: ["follow_up_scheduled", "followed_up", "expired", "cancelled"],
  follow_up_scheduled: ["followed_up", "cancelled", "expired"],
  followed_up: [],
  expired: [],
  cancelled: [],
  consent_withdrawn: ["cancelled"],
  unable_to_complete: ["cancelled"],
};

export type Referral = {
  id: string;
  state: ReferralState;
  requesterId: string;
  destinationId: string;
  /** Purpose-specific consent version string. */
  consentVersion: string;
  consentActive: boolean;
  /** Optional service / specialty code requested. */
  serviceCode?: string;
  purpose?: string;
};

export function canTransition(from: ReferralState, to: ReferralState): boolean {
  return EDGES[from].includes(to);
}

export function applyTransition(r: Referral, to: ReferralState): Referral {
  if (!r.consentActive && to !== "cancelled" && to !== "expired" && to !== "consent_withdrawn") {
    throw new Error("CONSENT_REVOKED");
  }
  if (!canTransition(r.state, to)) throw new Error("ILLEGAL_TRANSITION");
  return { ...r, state: to };
}

export function revokeConsent(r: Referral): Referral {
  const next: Referral = { ...r, consentActive: false };
  if (canTransition(r.state, "consent_withdrawn")) {
    return { ...next, state: "consent_withdrawn" };
  }
  return next;
}

/** Destination may see clinical result only while consent is active and a result state holds. */
export function destinationSeesResult(r: Referral): boolean {
  return (
    r.consentActive &&
    (r.state === "completed" ||
      r.state === "report_available" ||
      r.state === "reviewed" ||
      r.state === "follow_up_required" ||
      r.state === "follow_up_scheduled" ||
      r.state === "followed_up")
  );
}

/** After consent withdrawal, no future result access even if historically completed. */
export function destinationMayAccessGoingForward(r: Referral): boolean {
  return r.consentActive && r.state !== "consent_withdrawn" && r.state !== "cancelled" && r.state !== "expired";
}
