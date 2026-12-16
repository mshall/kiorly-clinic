import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decideAfterTerminalAttempt,
  decideAfterTerminalInquiry,
  retryReferenceIsFresh,
} from "./terminal-retry-guard.core";

const dispatch = "disp-2026-0001";

describe("S07 — ambiguous terminal status requires an inquiry before any retry", () => {
  it("an approved attempt is final and never retried", () => {
    const d = decideAfterTerminalAttempt({ dispatchId: dispatch, outcome: "APPROVED" });
    assert.equal(d.action, "FINAL_APPROVED");
    assert.equal(d.retryAllowed, false);
    assert.equal(d.reference, dispatch);
  });

  it("PENDING and UNKNOWN both require inquiry by the original reference and forbid a retry", () => {
    for (const outcome of ["PENDING", "UNKNOWN"] as const) {
      const d = decideAfterTerminalAttempt({ dispatchId: dispatch, outcome });
      assert.equal(d.action, "QUERY_ORIGINAL_REFERENCE");
      assert.equal(d.code, "AMBIGUOUS_STATUS_REQUIRES_INQUIRY");
      assert.equal(d.retryAllowed, false);
      assert.equal(d.reference, dispatch, "the inquiry uses the stable original reference");
    }
  });

  it("a definitive no-effect outcome is the only safe base for a new attempt", () => {
    for (const outcome of ["DECLINED", "NO_EFFECT", "CANCELLED_BEFORE_DISPATCH"] as const) {
      const d = decideAfterTerminalAttempt({ dispatchId: dispatch, outcome });
      assert.equal(d.action, "NEW_ATTEMPT_ALLOWED");
      assert.equal(d.retryAllowed, true);
      assert.equal(d.reference, dispatch);
    }
  });

  it("an inquiry returning APPROVED turns the uncertain attempt final; no second debit", () => {
    const d = decideAfterTerminalInquiry({ dispatchId: dispatch, outcome: "UNKNOWN" }, "APPROVED");
    assert.equal(d.action, "FINAL_APPROVED");
    assert.equal(d.retryAllowed, false);
  });

  it("an inquiry returning DECLINED permits exactly a new separately authorized attempt on a fresh reference", () => {
    const d = decideAfterTerminalInquiry({ dispatchId: dispatch, outcome: "PENDING" }, "DECLINED");
    assert.equal(d.action, "NEW_ATTEMPT_ALLOWED");
    assert.equal(d.retryAllowed, true);
    assert.equal(d.reference, dispatch);
    assert.equal(retryReferenceIsFresh(dispatch, "disp-2026-0002"), true);
    assert.equal(retryReferenceIsFresh(dispatch, dispatch), false, "replaying the same reference cannot start a new debit");
  });

  it("NOT_FOUND only permits a retry when inquiry by reference is authoritative; inconclusive keeps querying", () => {
    const notAuthoritative = decideAfterTerminalInquiry({ dispatchId: dispatch, outcome: "UNKNOWN" }, "NOT_FOUND");
    assert.equal(notAuthoritative.action, "QUERY_ORIGINAL_REFERENCE");
    assert.equal(notAuthoritative.retryAllowed, false);
    const authoritative = decideAfterTerminalInquiry({ dispatchId: dispatch, outcome: "UNKNOWN" }, "NOT_FOUND", { inquiryAuthoritative: true });
    assert.equal(authoritative.action, "NEW_ATTEMPT_ALLOWED");
    const inconclusive = decideAfterTerminalInquiry({ dispatchId: dispatch, outcome: "PENDING" }, "INCONCLUSIVE");
    assert.equal(inconclusive.action, "QUERY_ORIGINAL_REFERENCE");
    assert.equal(inconclusive.retryAllowed, false);
  });

  it("an inquiry can never reopen a definitive outcome and a blank reference requires review", () => {
    const declined = decideAfterTerminalInquiry({ dispatchId: dispatch, outcome: "DECLINED" }, "APPROVED");
    assert.equal(declined.action, "NEW_ATTEMPT_ALLOWED", "stays the definitive decline outcome");
    const blank = decideAfterTerminalAttempt({ dispatchId: "  ", outcome: "UNKNOWN" });
    assert.equal(blank.action, "REQUIRES_REVIEW");
    assert.equal(blank.retryAllowed, false);
  });
});
