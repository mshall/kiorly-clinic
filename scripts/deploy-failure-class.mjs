#!/usr/bin/env node
/**
 * Classify a failed "Deploy to AWS" diagnostics bundle.
 * Used by the post-failure Cursor agent so a V20 launch-block refusal is not
 * treated as an App Runner / CDK crash.
 */

export function classifyDeployFailure(text) {
  const s = String(text ?? "");
  if (s.includes("LAUNCH BLOCK: REFUSED")) {
    return {
      kind: "launch-block",
      skipAutoFix: true,
      reason:
        "Deploy job stopped at the V20 launch block (clinic-live-pilot). CDK and App Runner were not updated. Do not weaken the launch gate.",
    };
  }
  if (
    s.includes("(deploy-full.log artifact missing)") &&
    (s.includes("UPDATE_COMPLETE") || s.includes("CREATE_COMPLETE"))
  ) {
    return {
      kind: "pre-cdk",
      skipAutoFix: false,
      reason:
        "CDK deploy step did not produce deploy-full.log. Use the launch-guard / deploy job log, not stale App Runner status.",
    };
  }
  return { kind: "unknown", skipAutoFix: false, reason: "" };
}
