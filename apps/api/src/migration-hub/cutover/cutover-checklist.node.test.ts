import assert from "node:assert/strict";
import { test } from "node:test";
import { assertCanGoLive, evaluateCutoverChecklist } from "./cutover-checklist.core";

const evidenceOk = {
  authorizationStatus: "VERIFIED",
  reconciliationStatus: "VERIFIED",
  providerAccepted: true,
  validationEvidencePresent: true,
  freezeWindowActive: true,
} as const;

test("allows GO_LIVE only when all gates pass from CUTOVER_APPROVAL", () => {
  const r = evaluateCutoverChecklist({ currentStage: "CUTOVER_APPROVAL", ...evidenceOk });
  assert.equal(r.canGoLive, true);
  assert.deepEqual(r.blockers, []);
  assert.equal(r.gates.every((g) => g.ok), true);
});

test("fails closed when authorization is DRAFT or missing", () => {
  const draft = assertCanGoLive({ ...evidenceOk, authorizationStatus: "DRAFT" });
  assert.equal(draft.canGoLive, false);
  assert.ok(draft.blockers.includes("authorization_not_verified"));

  const missing = assertCanGoLive({ ...evidenceOk, authorizationStatus: null });
  assert.equal(missing.canGoLive, false);
  assert.ok(missing.blockers.includes("authorization_not_verified"));
});

test("fails closed when reconciliation is not VERIFIED", () => {
  const r = assertCanGoLive({ ...evidenceOk, reconciliationStatus: "DRAFT" });
  assert.equal(r.canGoLive, false);
  assert.ok(r.blockers.includes("reconciliation_not_verified"));
});

test("fails closed without provider acceptance, validation evidence, or freeze window", () => {
  const noProvider = assertCanGoLive({ ...evidenceOk, providerAccepted: false });
  assert.ok(noProvider.blockers.includes("provider_acceptance_required"));

  const noEvidence = assertCanGoLive({ ...evidenceOk, validationEvidencePresent: undefined });
  assert.ok(noEvidence.blockers.includes("validation_evidence_missing"));

  const noFreeze = assertCanGoLive({ ...evidenceOk, freezeWindowActive: false });
  assert.ok(noFreeze.blockers.includes("freeze_window_required"));
  assert.equal(noFreeze.canGoLive, false);
});

test("rejects GO_LIVE from stages other than CUTOVER_APPROVAL", () => {
  const r = evaluateCutoverChecklist({ currentStage: "GO_LIVE", ...evidenceOk });
  assert.equal(r.canGoLive, false);
  assert.ok(r.blockers.includes("stage_not_ready_for_go_live"));
});

test("empty input fails closed with multiple blockers", () => {
  const r = evaluateCutoverChecklist({ currentStage: "REQUESTED" });
  assert.equal(r.canGoLive, false);
  assert.ok(r.blockers.length >= 5);
});
