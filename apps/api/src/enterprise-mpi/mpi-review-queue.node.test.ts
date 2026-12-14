import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mpiReviewQueueSummary } from "./mpi-review-queue.core";

describe("mpi review queue summary", () => {
  it("counts unsafe duplicate clusters", () => {
    const summary = mpiReviewQueueSummary([
      { kind: "DUPLICATE_CLUSTER", reason: "phone", matchKey: "x", patientIds: ["a", "b"], safeToAutoMerge: false, priority: "HIGH" },
      { kind: "IMPORT_REVIEW", pendingRows: 2, jobIds: ["j1"], priority: "MEDIUM" },
    ]);
    assert.equal(summary.unsafeDuplicateClusters, 1);
  });
});
