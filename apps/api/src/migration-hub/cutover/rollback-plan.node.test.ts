import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertNoHardDeleteInventory,
  buildRollbackPlan,
  rollbackModeForStage,
  ROLLBACK_PROHIBITED,
} from "./rollback-plan.core";

test("maps stages to rollback modes", () => {
  assert.equal(rollbackModeForStage("REQUESTED"), "CANCEL_ONLY");
  assert.equal(rollbackModeForStage("INITIAL_IMPORT"), "SOFT_ROLLBACK");
  assert.equal(rollbackModeForStage("GO_LIVE"), "POST_CUTOVER_ROLLBACK");
  assert.equal(rollbackModeForStage("COMPLETED"), "NOT_ELIGIBLE");
  assert.equal(rollbackModeForStage("not-a-stage"), "NOT_ELIGIBLE");
});

test("cancel-only plan before materialisation", () => {
  const r = buildRollbackPlan({ stage: "DRY_RUN" });
  assert.equal(r.eligible, true);
  assert.equal(r.mode, "CANCEL_ONLY");
  assert.ok(r.steps.includes("move_stage_to_cancelled"));
  assert.ok(!r.steps.some((s) => /rm |aws |shell|bash|kubectl/i.test(s)));
});

test("soft rollback requires intact source and produces soft-delete inventory", () => {
  const blocked = buildRollbackPlan({
    stage: "FINAL_RECONCILIATION",
    sourceSystemIntact: false,
    rollbackRequested: true,
  });
  assert.equal(blocked.eligible, false);
  assert.ok(blocked.blockers.includes("source_system_not_intact"));
  assert.deepEqual(blocked.steps, []);

  const ok = buildRollbackPlan({
    stage: "FINAL_RECONCILIATION",
    sourceSystemIntact: true,
    linkedJobIds: ["ops-1", "import-2"],
    rollbackRequested: true,
  });
  assert.equal(ok.eligible, true);
  assert.equal(ok.mode, "SOFT_ROLLBACK");
  assert.ok(ok.steps.includes("soft_delete_migrated_only_conflicts"));
  assert.ok(ok.steps.includes("retain_document_blobs"));
  assert.ok(ok.inventory.some((i) => i.kind === "OPS_MIGRATION_JOB_ROLLBACK"));
  assert.equal(assertNoHardDeleteInventory(ok.inventory), true);
});

test("post-cutover rollback inventories activity and never hard-deletes PHI", () => {
  const r = buildRollbackPlan({
    stage: "GO_LIVE",
    sourceSystemIntact: true,
    rollbackRequested: true,
    postCutoverActivity: { appointments: 2, encounters: 1, payments: 0, uploads: 1 },
  });
  assert.equal(r.eligible, true);
  assert.equal(r.mode, "POST_CUTOVER_ROLLBACK");
  assert.ok(r.steps.includes("inventory_post_cutover_activity"));
  assert.ok(r.steps.includes("export_post_cutover_activity_metadata"));
  assert.ok(r.inventory.some((i) => i.kind === "PRESERVE_POST_CUTOVER_ACTIVITY"));
  assert.ok(r.prohibited.includes("hard_delete_document_blobs"));
  assert.ok(r.prohibited.includes("aws_s3_rm_uploads"));
  assert.equal(assertNoHardDeleteInventory(r.inventory), true);
  for (const step of r.steps) {
    assert.equal(typeof step, "string");
    assert.ok(!step.trimStart().startsWith("rm"));
    assert.ok(!step.includes("aws s3"));
  }
});

test("post-cutover without explicit request fails closed", () => {
  const r = buildRollbackPlan({
    stage: "POST_VERIFICATION",
    sourceSystemIntact: true,
    rollbackRequested: false,
  });
  assert.equal(r.eligible, false);
  assert.ok(r.blockers.includes("rollback_not_explicitly_requested"));
});

test("prohibited list is stable and includes PHI hard-delete bans", () => {
  assert.ok(ROLLBACK_PROHIBITED.includes("hard_delete_patient_rows"));
  assert.ok(ROLLBACK_PROHIBITED.includes("shell_destructive_commands"));
});
