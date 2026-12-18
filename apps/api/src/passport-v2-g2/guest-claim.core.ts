/**
 * V2 section 04. Guest conversion: later claim of a guest receipt, appointment, report, result, plan, payment or order.
 * Pure rules: proof strength per sensitivity, the nine-state machine, atomic ownership and release recheck (compare-and-set on a version), neutral answers
 * that do not reveal whether an asset exists, and no automatic Marketplace activation. The store applies `version` as an optimistic lock.
 */
export const CLAIM_STATES = ["ISSUED", "CHALLENGED", "VERIFIED", "PENDING_REVIEW", "CLAIMED", "EXPIRED", "CANCELED", "DISPUTED", "REVERSED"] as const;
export type ClaimState = (typeof CLAIM_STATES)[number];
export const ASSET_KINDS = ["RECEIPT", "APPOINTMENT", "PAYMENT", "ORDER", "PUBLISHED_REPORT", "LAB_RESULT", "TREATMENT_PLAN"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];
export type Sensitivity = "ADMIN" | "MEDICAL";
export const SENSITIVITY: Record<AssetKind, Sensitivity> = { RECEIPT: "ADMIN", APPOINTMENT: "ADMIN", PAYMENT: "ADMIN", ORDER: "ADMIN", PUBLISHED_REPORT: "MEDICAL", LAB_RESULT: "MEDICAL", TREATMENT_PLAN: "MEDICAL" };

export const TRANSITIONS: Record<ClaimState, readonly ClaimState[]> = {
  ISSUED: ["CHALLENGED", "EXPIRED", "CANCELED"],
  CHALLENGED: ["VERIFIED", "PENDING_REVIEW", "EXPIRED", "CANCELED", "ISSUED"],
  VERIFIED: ["CLAIMED", "PENDING_REVIEW", "EXPIRED", "CANCELED", "DISPUTED"],
  PENDING_REVIEW: ["CLAIMED", "CANCELED", "DISPUTED", "EXPIRED"],
  CLAIMED: ["DISPUTED", "REVERSED"],
  DISPUTED: ["CLAIMED", "REVERSED", "CANCELED"],
  REVERSED: [], // terminal: a corrected link is a new claim record
  EXPIRED: [],
  CANCELED: [],
};

/** Proof types. WEAK ones never unlock anything on their own and never count toward a medical claim. */
export type Proof = "TOKEN_POSSESSION" | "INVOICE_NUMBER" | "RECEIPT_PHOTO" | "SHARED_PHONE_OTP" | "CONTACT_OTP" | "IDENTITY_IA2" | "DOB_MATCH" | "NATIONAL_ID_MATCH";
const WEAK: readonly Proof[] = ["TOKEN_POSSESSION", "INVOICE_NUMBER", "RECEIPT_PHOTO", "SHARED_PHONE_OTP"];

export interface ProofContext {
  /** Contact bound at issue time; the OTP must have gone to this contact. */
  contactBoundAt: number;
  /** Set when the carrier or the subject reported the number as recycled to a new holder after this time. */
  contactRecycledAt: number | null;
  /** More than one person is associated with the contact (family or shared phone). */
  contactShared: boolean;
}
export type ProofVerdict = "SUFFICIENT" | "REVIEW" | "INSUFFICIENT";
export function evaluateProof(kind: AssetKind, proofs: readonly Proof[], ctx: ProofContext): ProofVerdict {
  const set = new Set(proofs);
  const strong = proofs.filter((p) => !WEAK.includes(p));
  if (!strong.length) return "INSUFFICIENT"; // a photographed receipt, a token or an invoice number alone is never enough
  const recycled = ctx.contactRecycledAt !== null && ctx.contactRecycledAt >= ctx.contactBoundAt;
  const contactOk = set.has("CONTACT_OTP") && !ctx.contactShared && !recycled;
  if (SENSITIVITY[kind] === "ADMIN") {
    if (contactOk) return "SUFFICIENT";
    if (set.has("CONTACT_OTP")) return "REVIEW"; // shared or recycled contact: a human decides
    return set.has("IDENTITY_IA2") && (set.has("DOB_MATCH") || set.has("NATIONAL_ID_MATCH")) ? "SUFFICIENT" : "INSUFFICIENT";
  }
  // MEDICAL: verified identity plus an independent personal-data match, plus a clean contact. Anything less goes to review or is refused.
  const identity = set.has("IDENTITY_IA2") && (set.has("DOB_MATCH") || set.has("NATIONAL_ID_MATCH"));
  if (identity && contactOk) return "SUFFICIENT";
  if (identity) return "REVIEW";
  return "INSUFFICIENT";
}

export interface ClaimRecord {
  id: string; version: number; state: ClaimState; assetKind: AssetKind; sourceType: string; sourceId: string; ownerOrg: string;
  claimantRef: string | null; expiresAt: number; history: { at: number; from: ClaimState; to: ClaimState; actor: string; reason: string }[];
}
export interface AssetStatus { releaseStatus: "RELEASED" | "REVOKED" | "WITHDRAWN" | "NOT_RELEASED"; financialStatus?: "PAID" | "PARTIAL_REFUND" | "REFUNDED" | "UNPAID"; subjectCorrected?: boolean }
export class StaleVersion extends Error { constructor() { super("STALE_VERSION"); } }
export class IllegalTransition extends Error { constructor(public from: ClaimState, public to: ClaimState) { super(`ILLEGAL_TRANSITION ${from}->${to}`); } }

export function transition(r: ClaimRecord, to: ClaimState, expectedVersion: number, actor: string, reason: string, now: number): ClaimRecord {
  if (r.version !== expectedVersion) throw new StaleVersion();
  if (!TRANSITIONS[r.state].includes(to)) throw new IllegalTransition(r.state, to);
  return { ...r, state: to, version: r.version + 1, history: [...r.history, { at: now, from: r.state, to, actor, reason }] };
}

/** Internal outcome (audited). The caller receives only `NEUTRAL`. */
export type Outcome = "CLAIMED" | "PENDING_REVIEW" | "NO_SUCH_ASSET" | "EXPIRED" | "WRONG_STATE" | "INSUFFICIENT_PROOF" | "RELEASE_NOT_ACTIVE" | "COMPETING_CLAIM" | "STALE" | "ALREADY_CLAIMED_BY_SAME";
export interface Neutral { received: true; message: "CLAIM_RECEIVED_CHECK_YOUR_CONTACT"; marketplaceActivated: false; marketingEnrolled: false }
export const NEUTRAL: Neutral = { received: true, message: "CLAIM_RECEIVED_CHECK_YOUR_CONTACT", marketplaceActivated: false, marketingEnrolled: false };
/** Every outcome maps to the same public body, so a caller cannot learn whether an asset exists, is claimed, expired or revoked. */
export const publicResponse = (_o: Outcome): Neutral => NEUTRAL;

export interface AttemptInput { record: ClaimRecord | null; claimantRef: string; proofs: readonly Proof[]; proofCtx: ProofContext; asset: AssetStatus | null; now: number; expectedVersion: number }
export interface AttemptResult { outcome: Outcome; record: ClaimRecord | null; response: Neutral; accessGranted: boolean; sideEffects: { marketplaceActivation: false; marketing: false } }

/**
 * One claim attempt. Ownership, expiry and release status are rechecked against `asset` (the live source) inside the same decision that changes the state;
 * the store must persist with a compare-and-set on `expectedVersion`, so two simultaneous claimants cannot both win.
 */
export function attemptClaim(i: AttemptInput): AttemptResult {
  const done = (outcome: Outcome, record: ClaimRecord | null, accessGranted = false): AttemptResult => ({ outcome, record, response: publicResponse(outcome), accessGranted, sideEffects: { marketplaceActivation: false, marketing: false } });
  const r = i.record;
  if (!r || !i.asset) return done("NO_SUCH_ASSET", r);
  if (r.version !== i.expectedVersion) return done("STALE", r);
  if (i.now >= r.expiresAt) return done("EXPIRED", r.state === "EXPIRED" ? r : transition(r, "EXPIRED", r.version, "system", "ttl", i.now));
  const sensitivity = SENSITIVITY[r.assetKind];
  if (sensitivity === "MEDICAL" && i.asset.releaseStatus !== "RELEASED") return done("RELEASE_NOT_ACTIVE", r);
  if (i.asset.subjectCorrected) return done("INSUFFICIENT_PROOF", r);
  if (r.state === "CLAIMED") {
    if (r.claimantRef === i.claimantRef) return done("ALREADY_CLAIMED_BY_SAME", r, true);
    // A different person with sufficient proof against an already claimed asset: freeze it for review, never a second owner.
    if (evaluateProof(r.assetKind, i.proofs, i.proofCtx) === "SUFFICIENT") return done("COMPETING_CLAIM", transition(r, "DISPUTED", r.version, i.claimantRef, "competing claim", i.now));
    return done("INSUFFICIENT_PROOF", r);
  }
  if (!["ISSUED", "CHALLENGED", "VERIFIED", "PENDING_REVIEW"].includes(r.state)) return done("WRONG_STATE", r);
  const verdict = evaluateProof(r.assetKind, i.proofs, i.proofCtx);
  if (verdict === "INSUFFICIENT") return done("INSUFFICIENT_PROOF", r);
  let cur = r;
  if (cur.state === "ISSUED") cur = transition(cur, "CHALLENGED", cur.version, i.claimantRef, "claim started", i.now);
  if (verdict === "REVIEW") return done("PENDING_REVIEW", cur.state === "PENDING_REVIEW" ? cur : transition(cur, "PENDING_REVIEW", cur.version, i.claimantRef, "shared, recycled or partial proof", i.now));
  if (cur.state === "CHALLENGED") cur = transition(cur, "VERIFIED", cur.version, i.claimantRef, "proof sufficient", i.now);
  if (cur.state === "PENDING_REVIEW") return done("PENDING_REVIEW", cur);
  const claimed = transition(cur, "CLAIMED", cur.version, i.claimantRef, "claimed", i.now);
  return done("CLAIMED", { ...claimed, claimantRef: i.claimantRef }, true);
}

/** Re-evaluated on every read of a claimed asset: a revoked release or a corrected subject reverses access, a late refund keeps the claim but changes the financial view. */
export function recheckClaimed(r: ClaimRecord, asset: AssetStatus, now: number): { record: ClaimRecord; access: boolean; financialView: string } {
  const fin = asset.financialStatus ?? "PAID";
  if (r.state !== "CLAIMED") return { record: r, access: false, financialView: fin };
  if (SENSITIVITY[r.assetKind] === "MEDICAL" && asset.releaseStatus !== "RELEASED") return { record: transition(r, "DISPUTED", r.version, "system", `release ${asset.releaseStatus}`, now), access: false, financialView: fin };
  if (asset.subjectCorrected) return { record: transition(r, "DISPUTED", r.version, "system", "subject corrected at source", now), access: false, financialView: fin };
  return { record: r, access: true, financialView: fin };
}

/** Mistaken link correction: two distinct reviewers, then REVERSED (terminal). The asset is re-issued as a new record, never reopened. */
export function reverseClaim(r: ClaimRecord, reviewers: readonly string[], now: number): ClaimRecord {
  if (new Set(reviewers).size < 2) throw new Error("TWO_REVIEWERS_REQUIRED");
  const t = transition(r, "REVERSED", r.version, reviewers.join("+"), "mistaken link corrected", now);
  return { ...t, claimantRef: null };
}
export function reissue(r: ClaimRecord, newId: string, now: number, ttlMs: number): ClaimRecord {
  if (r.state !== "REVERSED") throw new Error("ONLY_REVERSED_MAY_BE_REISSUED");
  return { id: newId, version: 1, state: "ISSUED", assetKind: r.assetKind, sourceType: r.sourceType, sourceId: r.sourceId, ownerOrg: r.ownerOrg, claimantRef: null, expiresAt: now + ttlMs, history: [] };
}
