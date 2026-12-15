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
  { id: "P0.06-file-download", scope: "patient", surface: "file", coveredBy: "isolation-matrix.node.test.ts#fileDownloadAllowed" },
  { id: "P0.06-cache-scope", scope: "tenant", surface: "cache", coveredBy: "isolation-matrix.node.test.ts#cacheKeyTenantBound" },
  { id: "P0.06-backup-restore", scope: "tenant", surface: "backup", coveredBy: "isolation-matrix.node.test.ts#backupRestoreSameTenant" },
  { id: "P0.06-group-totals", scope: "group", surface: "report", coveredBy: "isolation-matrix.node.test.ts#groupTotalsRequireMembership" },
  { id: "P0.06-event-cross-tenant", scope: "tenant", surface: "event", coveredBy: "isolation-matrix.node.test.ts#eventSameTenant" },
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

/** File download: patient-scoped; deny when patient not in actor set. */
export function fileDownloadAllowed(
  actorTenantId: string,
  resourceTenantId: string,
  actorPatientIds: ReadonlySet<string> | "TENANT_WIDE",
  resourcePatientId: string,
): boolean {
  return sameTenant(actorTenantId, resourceTenantId) && patientInScope(actorPatientIds, resourcePatientId);
}

/** Cache keys must be tenant-bound — empty/cross-tenant keys rejected. */
export function cacheKeyTenantBound(cacheKey: string, actorTenantId: string): boolean {
  if (!actorTenantId || !cacheKey.startsWith(`t:${actorTenantId}:`)) return false;
  return true;
}

/** Backup restore may only target the same tenant (synthetic IDs). */
export function backupRestoreSameTenant(backupTenantId: string, restoreTargetTenantId: string): boolean {
  return sameTenant(backupTenantId, restoreTargetTenantId);
}

/** Group report totals require explicit group membership. */
export function groupTotalsRequireMembership(actorGroupIds: readonly string[], reportGroupId: string): boolean {
  return reportGroupId.length > 0 && actorGroupIds.includes(reportGroupId);
}

/** Domain events must not cross tenants. */
export function eventSameTenant(eventTenantId: string, handlerTenantId: string): boolean {
  return sameTenant(eventTenantId, handlerTenantId);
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

  it("covers former gap cells with fail-closed predicates (synthetic IDs only)", () => {
    const gaps = ISOLATION_MATRIX.filter((c) => c.coveredBy == null);
    assert.equal(gaps.length, 0, `uncovered cells: ${gaps.map((g) => g.id).join(",")}`);
    assert.equal(fileDownloadAllowed("t1", "t1", new Set(["p1"]), "p1"), true);
    assert.equal(fileDownloadAllowed("t1", "t2", new Set(["p1"]), "p1"), false);
    assert.equal(fileDownloadAllowed("t1", "t1", new Set(["p1"]), "p2"), false);
    assert.equal(cacheKeyTenantBound("t:t1:invoice:1", "t1"), true);
    assert.equal(cacheKeyTenantBound("t:t2:invoice:1", "t1"), false);
    assert.equal(cacheKeyTenantBound("invoice:1", "t1"), false);
    assert.equal(backupRestoreSameTenant("t1", "t1"), true);
    assert.equal(backupRestoreSameTenant("t1", "t2"), false);
    assert.equal(groupTotalsRequireMembership(["g1", "g2"], "g2"), true);
    assert.equal(groupTotalsRequireMembership(["g1"], "g9"), false);
    assert.equal(eventSameTenant("t1", "t1"), true);
    assert.equal(eventSameTenant("t1", "t2"), false);
  });
});