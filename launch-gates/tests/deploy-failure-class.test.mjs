import test from "node:test";
import assert from "node:assert/strict";
import { classifyDeployFailure } from "../../scripts/deploy-failure-class.mjs";

const LAUNCH_BLOCK_BUNDLE = `
NOTE: Stack is UPDATE_COMPLETE. If deploy-full.log is missing, the job likely failed before
  the CDK deploy step finished.
"Status": "RUNNING"
(deploy-full.log artifact missing)
LAUNCH BLOCK: REFUSED [GATED] target=clinic-live-pilot repo=kiorly-clinic
  - release evaluator verdict NO_GO ({"PASS":0,"FAIL":7,"BLOCKED":6,"STALE":0,"NOT_RUN":7,"mandatory":20,"declaredMismatches":0})
`;

test("launch-block refusal is classified and skips auto-fix", () => {
  const r = classifyDeployFailure(LAUNCH_BLOCK_BUNDLE);
  assert.equal(r.kind, "launch-block");
  assert.equal(r.skipAutoFix, true);
  assert.match(r.reason, /launch block/i);
});

test("GitHub job log timestamps still classify a launch-block refusal", () => {
  const r = classifyDeployFailure(`
2026-12-23T10:44:29.1327280Z LAUNCH BLOCK: REFUSED [GATED] target=clinic-live-pilot repo=kiorly-clinic
2026-12-23T10:44:29.1328772Z   - release evaluator verdict NO_GO ({"PASS":0,"FAIL":7,"BLOCKED":6,"STALE":0,"NOT_RUN":7,"mandatory":20,"declaredMismatches":0})
`);
  assert.equal(r.kind, "launch-block");
  assert.equal(r.skipAutoFix, true);
});

test("allowed launch block plus missing CDK log is pre-cdk, not a skip", () => {
  const r = classifyDeployFailure(`
Stack is UPDATE_COMPLETE
LAUNCH BLOCK: allowed [GATED_APPROVED] target=clinic-live-pilot
(deploy-full.log artifact missing)
`);
  assert.equal(r.kind, "pre-cdk");
  assert.equal(r.skipAutoFix, false);
});

test("healthy App Runner snapshot without a launch-block line is not a skip", () => {
  const r = classifyDeployFailure(`
NOTE: Stack is UPDATE_COMPLETE.
"Status": "RUNNING"
(deploy-full.log artifact missing)
`);
  assert.equal(r.kind, "pre-cdk");
  assert.equal(r.skipAutoFix, false);
});

test("CDK / App Runner failure with a deploy log is unclassified for skip", () => {
  const r = classifyDeployFailure(`
FULL DEPLOY JOB LOG
Resource handler returned message: "Error occurred during operation 'UpdateService'."
`);
  assert.equal(r.kind, "unknown");
  assert.equal(r.skipAutoFix, false);
});
