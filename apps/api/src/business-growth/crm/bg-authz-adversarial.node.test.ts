import assert from "node:assert/strict";
import { test } from "node:test";
import { assertLeadAccess, leadListScope } from "./lead-access.core";
import { canMarkMigrationSuccessful } from "../switch/migration-assessment.core";
import { buildCommissionLedger } from "../channels/commission-milestones.core";
import { resolveReferralRewardMonths } from "../channels/referral-rewards.core";

test("IDOR: rep B cannot mutate rep A lead", () => {
  const r = assertLeadAccess(
    { userId: "rep-b", salesRepId: "sr-b", isPlatformSuperAdmin: false },
    { id: "lead-a", ownerUserId: "rep-a", ownerSalesRepId: "sr-a" },
  );
  assert.equal(r.ok, false);
});

test("listLeads default scope is portfolio not global", () => {
  const s = leadListScope({ userId: "u1", salesRepId: "sr1", isPlatformSuperAdmin: false }, { allPortfolios: true });
  // allPortfolios ignored for non-platform
  assert.equal(s.unrestricted, false);
});

test("switch success rejects client-only acceptance without validation evidence", () => {
  const r = canMarkMigrationSuccessful({
    stage: "CUTOVER",
    criticalValidationFailures: 0,
    providerAccepted: true,
    validationEvidencePresent: false,
    authorizedAccessRecordPresent: true,
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "validation_evidence_missing");
});

test("switch success rejects without durable authorization record", () => {
  const r = canMarkMigrationSuccessful({
    stage: "CUTOVER",
    criticalValidationFailures: 0,
    providerAccepted: true,
    validationEvidencePresent: true,
    authorizedAccessRecordPresent: false,
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "authorization_record_missing");
});

test("commission ledger with empty events stays PENDING (no client earn)", () => {
  const lines = buildCommissionLedger({ totalCommissionMinor: 10000, events: [] });
  assert.ok(lines.every((l) => l.status === "PENDING"));
  assert.ok(lines.every((l) => l.earnedAt == null));
});

test("referral reward months derived from count not client booleans", () => {
  const r0 = resolveReferralRewardMonths({ qualifiedActivatedReferrals: 0 });
  const r1 = resolveReferralRewardMonths({ qualifiedActivatedReferrals: 1 });
  assert.ok(r1.freeMonths >= r0.freeMonths);
});
