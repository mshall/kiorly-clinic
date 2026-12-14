import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createDraftReconciliationPack,
  evaluateVerifyReconciliationPack,
  isVerifiedReconciliationEvidence,
  promoteReconciliationPackToVerified,
} from "./reconciliation-pack.core";

const rowCounts = {
  source: 10,
  target: 10,
  matched: 10,
  unmatchedSource: 0,
  unmatchedTarget: 0,
};

test("createDraft starts as DRAFT without reviewer", () => {
  const pack = createDraftReconciliationPack({
    id: "DEMO-RECON-001",
    checksum: "abc123",
    rowCounts,
  });
  assert.equal(pack.status, "DRAFT");
  assert.equal(pack.reviewerUserId, null);
  assert.equal(isVerifiedReconciliationEvidence(pack), false);
});

test("VERIFIED requires checksum, row counts, reviewerUserId", () => {
  const bare = createDraftReconciliationPack({ id: "DEMO-RECON-002" });
  const r = evaluateVerifyReconciliationPack(bare, { reviewerUserId: "" });
  assert.equal(r.ok, false);
  assert.ok(r.blockers.includes("checksum_required"));
  assert.ok(r.blockers.includes("row_counts_required"));
  assert.ok(r.blockers.includes("reviewer_user_id_required"));
});

test("cannot verify with open critical failures", () => {
  const pack = createDraftReconciliationPack({
    id: "DEMO-RECON-003",
    checksum: "sha256:demo",
    rowCounts,
    criticalFailuresOpen: 2,
  });
  const r = evaluateVerifyReconciliationPack(pack, { reviewerUserId: "DEMO-USER-REVIEWER" });
  assert.equal(r.ok, false);
  assert.ok(r.blockers.some((b) => b.startsWith("open_critical_failures")));
  assert.throws(
    () => promoteReconciliationPackToVerified(pack, { reviewerUserId: "DEMO-USER-REVIEWER" }),
    /reconciliation_verify_blocked/,
  );
});

test("promote to VERIFIED when evidence complete and no criticals", () => {
  const pack = createDraftReconciliationPack({
    id: "DEMO-RECON-004",
    checksum: "sha256:demo",
    rowCounts,
    criticalFailuresOpen: 0,
  });
  const verified = promoteReconciliationPackToVerified(pack, {
    reviewerUserId: "DEMO-USER-REVIEWER",
    verifiedAtIso: "1970-01-01T00:00:00.000Z",
  });
  assert.equal(verified.status, "VERIFIED");
  assert.equal(verified.reviewerUserId, "DEMO-USER-REVIEWER");
  assert.equal(isVerifiedReconciliationEvidence(verified), true);
});

test("rejects non-DEMO pack ids", () => {
  assert.throws(() => createDraftReconciliationPack({ id: "prod-1" }), /demo_prefixed/);
});
