import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mpiUnmergeEligibility } from "./mpi-unmerge.core";

describe("mpi unmerge gates", () => {
  it("blocks when clinical rows moved", () => {
    assert.deepEqual(mpiUnmergeEligibility({ encounters: 1, appointments: 0, operations: 0, documents: 0, invoices: 0 }, null), {
      eligible: false,
      code: "CLINICAL_ROWS_MOVED",
    });
  });
});
