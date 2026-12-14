/**
 * P0.06 — defensive isolation matrix (synthetic IDs only).
 * Documents required surfaces and asserts pure scope predicates used by services.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

export type IsolationSurface =
  | "read"
  | "mutation"
  | "file"
  | "search"
  | "cache"
  | "export"
  | "event"
  | "job"
  | "report"
  | "backup";

export type IsolationScope = "group" | "tenant" | "branch" | "patient";

export type IsolationCase = {
  id: string;
  scope: IsolationScope;
  surface: IsolationSurface;
  /** Existing suite covering this cell, or null if gap. */
  coveredBy: string | null;
};

/** Crosswalk of mandate cells → known suites (gaps stay null). */
export const ISOLATION_MATRIX: readonly IsolationCase[] = [
  { id: "P0.06-tenant-read", scope: "tenant", surface: "read", coveredBy: "e03-tenant-isolation.integration.test.ts" },
  { id: "P0.06-tenant-mutation", scope: "tenant", surface: "mutation", coveredBy: "e03-tenant-isolation.integration.test.ts" },
  { id: "P0.06-tenant-search", scope: "tenant", surface: "search", coveredBy: "e11-e12-tenant-isolation.integration.test.ts" },
  { id: "P0.06-branch-invoice", scope: "branch", surface: "read", coveredBy: "e04-clinic-scope.integration.test.ts" },
  { id: "P0.06-branch-stale-membership", scope: "branch", surface: "mutation", coveredBy: "e04-clinic-scope.integration.test.ts" },
  { id: "P0.06-patient-encounter", scope: "patient", surface: "read", coveredBy: "e11-e12-tenant-isolation.integration.test.ts" },
  { id: "P0.06-tenant-export-fhir", scope: "tenant", surface: "export", coveredBy: "e12-fhir-export.integration.test.ts" },
  { id: "P0.06-mh-job-idor", scope: "tenant", surface: "job", coveredBy: "migration-hub/security/job-access.node.test.ts" },
  { id: "P0.06-bg-lead-idor", scope: "tenant", surface: "read", coveredBy: "business-growth/crm/bg-authz-adversarial.node.test.ts" },
  { id: "P0.06-file-download", scope: "patient", surface: "file", coveredBy: null },
  { id: "P0.06-cache-scope", scope: "tenant", surface: "cache", coveredBy: null },
  { id: "P0.06-backup-restore", scope: "tenant", surface: "backup", coveredBy: null },
  { id: "P0.06-group-totals", scope: "group", surface: "report", coveredBy: null },
  { id: "P0.06-event-cross-tenant", scope: "tenant", surface: "event", coveredBy: null },
];

export function sameTenant(actorTenantId: string, resourceTenantId: string): boolean {
  return actorTenantId === resourceTenantId && actorTenantId.length > 0;
}

export function sameBranch(actorBranchIds: readonly string[], resourceBranchId: string | null): boolean {
  if (resourceBranchId == null) return true;
  return actorBranchIds.includes(resourceBranchId);
}

export function patientInScope(actorPatientIds: ReadonlySet<string> | "TENANT_WIDE", resourcePatientId: string): boolean {
  if (actorPatientIds === "TENANT_WIDE") return true;
  return actorPatientIds.has(resourcePatientId);
}

describe("P0.06 isolation matrix", () => {
  it("enumerates all four scopes and ten surfaces", () => {
    const scopes = new Set(ISOLATION_MATRIX.map((c) => c.scope));
    const surfaces = new Set(ISOLATION_MATRIX.map((c) => c.surface));
    assert.deepEqual([...scopes].sort(), ["branch", "group", "patient", "tenant"]);
    for (const s of ["read", "mutation", "file", "search", "cache", "export", "event", "job", "report", "backup"] as IsolationSurface[]) {
      assert.ok(surfaces.has(s), `missing surface ${s}`);
    }
  });

  it("denies cross-tenant access", () => {
    assert.equal(sameTenant("t-a", "t-b"), false);
    assert.equal(sameTenant("t-a", "t-a"), true);
    assert.equal(sameTenant("", "t-a"), false);
  });

  it("denies out-of-branch clinic scope", () => {
    assert.equal(sameBranch(["b1"], "b2"), false);
    assert.equal(sameBranch(["b1", "b2"], "b2"), true);
    assert.equal(sameBranch(["b1"], null), true);
  });

  it("denies cross-patient when not tenant-wide", () => {
    assert.equal(patientInScope(new Set(["p1"]), "p2"), false);
    assert.equal(patientInScope(new Set(["p1"]), "p1"), true);
    assert.equal(patientInScope("TENANT_WIDE", "p9"), true);
  });

  it("records open gaps explicitly (never silent PASS)", () => {
    const gaps = ISOLATION_MATRIX.filter((c) => c.coveredBy == null);
    assert.ok(gaps.length >= 4, "expected documented gaps for file/cache/backup/group/event");
    for (const g of gaps) {
      assert.equal(g.coveredBy, null);
    }
  });
});
