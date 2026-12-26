import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { formSubmitAvailability, nextFocusIndex, dialogKeyAction, pickFocusReturnCandidate, providerPayEntryVisible, DISPUTE_REASON_CODES } from "./pay-recovery-model";

const draft = { providerRef: "prov-1", country: "EG", subjectRef: "po-100", reasonCode: "DUPLICATE_DEDUCTION" };

describe("W585-K4 pure keyboard, dialog focus and entry-gate helpers", () => {
  it("formSubmitAvailability disables invalid or busy drafts with specific reason keys and enables valid draft", () => {
    assert.deepEqual(formSubmitAvailability(draft, DISPUTE_REASON_CODES, false), { disabled: false, reasonKey: null });
    assert.deepEqual(formSubmitAvailability({ ...draft, subjectRef: "12345" }, DISPUTE_REASON_CODES, false), { disabled: true, reasonKey: "errorSubjectRef" });
    assert.deepEqual(formSubmitAvailability({ ...draft, subjectRef: "ab" }, DISPUTE_REASON_CODES, false), { disabled: true, reasonKey: "errorSubjectRef" });
    assert.deepEqual(formSubmitAvailability({ ...draft, reasonCode: "BAD_REASON" }, DISPUTE_REASON_CODES, false), { disabled: true, reasonKey: "errorReasonCode" });
    assert.deepEqual(formSubmitAvailability(draft, DISPUTE_REASON_CODES, true), { disabled: true, reasonKey: null });
  });

  it("nextFocusIndex wraps both directions, handles empty count and out-of-range current index", () => {
    assert.equal(nextFocusIndex(0, 1, 0), -1);
    assert.equal(nextFocusIndex(2, -1, 0), -1);
    assert.equal(nextFocusIndex(-1, 1, 4), 0);
    assert.equal(nextFocusIndex(-1, -1, 4), 3);
    assert.equal(nextFocusIndex(4, 1, 4), 0);
    assert.equal(nextFocusIndex(5, -1, 4), 3);
    assert.equal(nextFocusIndex(1, 1, 4), 2);
    assert.equal(nextFocusIndex(1, -1, 4), 0);
    assert.equal(nextFocusIndex(3, 1, 4), 0);
    assert.equal(nextFocusIndex(0, -1, 4), 3);
    assert.equal(nextFocusIndex(0, 1, 1), 0);
    assert.equal(nextFocusIndex(0, -1, 1), 0);
  });

  it("dialogKeyAction traps Tab both directions, closes on Escape only when dismissible and ignores other keys", () => {
    assert.deepEqual(dialogKeyAction("Tab", false, 1, 4, true), { preventDefault: true, close: false, focusIndex: 2 });
    assert.deepEqual(dialogKeyAction("Tab", true, 0, 4, true), { preventDefault: true, close: false, focusIndex: 3 });
    assert.deepEqual(dialogKeyAction("Tab", false, 3, 4, true), { preventDefault: true, close: false, focusIndex: 0 });
    assert.deepEqual(dialogKeyAction("Tab", false, -1, 4, true), { preventDefault: true, close: false, focusIndex: 0 });
    assert.deepEqual(dialogKeyAction("Tab", true, -1, 4, true), { preventDefault: true, close: false, focusIndex: 3 });
    assert.deepEqual(dialogKeyAction("Tab", false, 0, 0, true), { preventDefault: true, close: false, focusIndex: null });
    assert.deepEqual(dialogKeyAction("Escape", false, 1, 4, true), { preventDefault: true, close: true, focusIndex: null });
    assert.deepEqual(dialogKeyAction("Escape", false, 1, 4, false), { preventDefault: true, close: false, focusIndex: null });
    assert.deepEqual(dialogKeyAction("Enter", false, 1, 4, true), { preventDefault: false, close: false, focusIndex: null });
  });

  it("pickFocusReturnCandidate prefers connected trigger and falls back only when trigger disconnected", () => {
    assert.equal(pickFocusReturnCandidate(true, true), "saved");
    assert.equal(pickFocusReturnCandidate(true, false), "saved");
    assert.equal(pickFocusReturnCandidate(false, true), "fallback");
    assert.equal(pickFocusReturnCandidate(false, false), "none");
  });

  it("providerPayEntryVisible enforces nav gate and default-ON flag independently", () => {
    assert.equal(providerPayEntryVisible({ navAllowed: true, flagValue: undefined }), true);
    assert.equal(providerPayEntryVisible({ navAllowed: true, flagValue: true }), true);
    assert.equal(providerPayEntryVisible({ navAllowed: false, flagValue: undefined }), false);
    assert.equal(providerPayEntryVisible({ navAllowed: false, flagValue: true }), false);
    assert.equal(providerPayEntryVisible({ navAllowed: true, flagValue: false }), false);
    assert.equal(providerPayEntryVisible({ navAllowed: false, flagValue: false }), false);
  });

  it("PayPage mounts ProviderPayRecoveryEntryLink inside its /pay page tree", () => {
    const src = readFileSync(new URL("../pay/PayPage.tsx", import.meta.url), "utf8");
    assert.ok(src.includes("ProviderPayRecoveryEntryContainer"), "PayPage must render ProviderPayRecoveryEntryContainer");
    assert.ok(src.includes('from "@/features/pay-recovery/ProviderPayRecoveryEntryContainer"'), "PayPage imports link container from pay-recovery feature");
  });
});
