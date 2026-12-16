/**
 * S07 (POS-02b follow-up) — after a terminal dispatch, a second debit may never be started against an uncertain
 * outcome. The attempt is identified by its stable dispatch reference. Only the provider's answer for that same
 * reference (an inquiry) or a definitive no-effect result permits a new, separately authorized attempt.
 * Pure, no I/O, no provider call, no card data.
 */

export type TerminalAttemptOutcome =
  | "APPROVED"
  | "DECLINED"
  | "NO_EFFECT"
  | "CANCELLED_BEFORE_DISPATCH"
  | "PENDING"
  | "UNKNOWN";

export type TerminalInquiryResult = "APPROVED" | "DECLINED" | "NOT_FOUND" | "INCONCLUSIVE";

export type RetryAction = "FINAL_APPROVED" | "QUERY_ORIGINAL_REFERENCE" | "NEW_ATTEMPT_ALLOWED" | "REQUIRES_REVIEW";

export type RetryDecision = {
  action: RetryAction;
  code: string;
  /** The original stable reference this decision is about (never a freshly generated need-retry reference). */
  reference: string;
  retryAllowed: boolean;
};

const refOf = (dispatchId: unknown): string => (typeof dispatchId === "string" ? dispatchId.trim() : "");

/**
 * Decide what may happen after a terminal attempt. `PENDING` and `UNKNOWN` must be queried by the original
 * reference; they never allow another attempt. A new attempt after a definitive decline/no-effect still needs
 * a fresh dispatch authorization (new dispatchId), not a replay of this one.
 */
export function decideAfterTerminalAttempt(input: { dispatchId: unknown; outcome: TerminalAttemptOutcome }): RetryDecision {
  const reference = refOf(input.dispatchId);
  if (!reference) return { action: "REQUIRES_REVIEW", code: "DISPATCH_REFERENCE_REQUIRED", reference: "", retryAllowed: false };
  switch (input.outcome) {
    case "APPROVED":
      return { action: "FINAL_APPROVED", code: "APPROVED_FINAL_NO_RETRY", reference, retryAllowed: false };
    case "DECLINED":
      return { action: "NEW_ATTEMPT_ALLOWED", code: "DEFINITIVE_DECLINE_NO_CHARGE", reference, retryAllowed: true };
    case "NO_EFFECT":
      return { action: "NEW_ATTEMPT_ALLOWED", code: "DEFINITIVE_NO_EFFECT", reference, retryAllowed: true };
    case "CANCELLED_BEFORE_DISPATCH":
      return { action: "NEW_ATTEMPT_ALLOWED", code: "NEVER_SENT", reference, retryAllowed: true };
    case "PENDING":
    case "UNKNOWN":
    default:
      return { action: "QUERY_ORIGINAL_REFERENCE", code: "AMBIGUOUS_STATUS_REQUIRES_INQUIRY", reference, retryAllowed: false };
  }
}

/**
 * Apply the provider inquiry for the same stable reference to an unresolved attempt. An inquiry that is
 * inconclusive or fails leaves the attempt unresolved (query again, no retry). A NOT_FOUND answer only
 * permits a retry when the caller declares that provider inquiry by reference is authoritative; otherwise
 * it stays unresolved.
 */
export function decideAfterTerminalInquiry(
  input: { dispatchId: unknown; outcome: TerminalAttemptOutcome },
  inquiry: TerminalInquiryResult,
  opts: { inquiryAuthoritative?: boolean } = {},
): RetryDecision {
  const reference = refOf(input.dispatchId);
  if (!reference) return { action: "REQUIRES_REVIEW", code: "DISPATCH_REFERENCE_REQUIRED", reference: "", retryAllowed: false };
  if (input.outcome === "APPROVED") {
    return { action: "FINAL_APPROVED", code: "APPROVED_FINAL_NO_RETRY", reference, retryAllowed: false };
  }
  if (input.outcome !== "PENDING" && input.outcome !== "UNKNOWN") {
    // An inquiry cannot reopen an already definitive outcome.
    return decideAfterTerminalAttempt(input);
  }
  switch (inquiry) {
    case "APPROVED":
      return { action: "FINAL_APPROVED", code: "APPROVED_BY_ORIGINAL_REFERENCE_NO_RETRY", reference, retryAllowed: false };
    case "DECLINED":
      return { action: "NEW_ATTEMPT_ALLOWED", code: "DECLINED_BY_ORIGINAL_REFERENCE", reference, retryAllowed: true };
    case "INCONCLUSIVE":
      return { action: "QUERY_ORIGINAL_REFERENCE", code: "INQUIRY_INCONCLUSIVE_KEEP_QUERYING", reference, retryAllowed: false };
    case "NOT_FOUND":
      if (opts.inquiryAuthoritative === true) {
        return { action: "NEW_ATTEMPT_ALLOWED", code: "AUTHORITATIVE_INQUIRY_NOT_FOUND", reference, retryAllowed: true };
      }
      return { action: "QUERY_ORIGINAL_REFERENCE", code: "INQUIRY_NOT_FOUND_NOT_AUTHORITATIVE", reference, retryAllowed: false };
    default:
      return { action: "QUERY_ORIGINAL_REFERENCE", code: "AMBIGUOUS_STATUS_REQUIRES_INQUIRY", reference, retryAllowed: false };
  }
}

/** The retry (if allowed) must use a fresh reference so a replayed original reference can never start a second debit. */
export function retryReferenceIsFresh(originalReference: string, newReference: string): boolean {
  const o = originalReference.trim();
  const n = newReference.trim();
  return o.length > 0 && n.length > 0 && o !== n;
}
