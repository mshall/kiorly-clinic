/**
 * P0.06 — defensive isolation matrix (synthetic IDs only).
 * Documents required surfaces and asserts pure scope predicates used by services.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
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
  // AH-C6 T-07 (G-06): refund of a payment is platform-operator only; a clinic's own finance officer is refused.
  { id: "P0.06-pay-refund-operator-only", scope: "tenant", surface: "mutation", coveredBy: "billing-platform/ws5-kiorly-pay-refunds.integration.test.ts" },
  // AH-C6 T-02: a tenant-owned id in the body or query of any method (E03 covers path ids). Route list generated from OpenAPI.
  { id: "P0.06-tenant-body-query-id", scope: "tenant", surface: "mutation", coveredBy: "e03b-body-id-sweep.integration.test.ts" },
  { id: "P0.06-tenant-body-query-id-gate", scope: "tenant", surface: "read", coveredBy: "common/isolation-checks/body-id-sweep.node.test.ts" },
  // AH-C6 F-10: static ratchet on unscoped tenant-keyed Prisma calls (negative fixtures included).
  { id: "P0.06-tenant-unscoped-query-ratchet", scope: "tenant", surface: "read", coveredBy: "common/isolation-checks/tenant-id-scan.node.test.ts" },
];

/**
 * AH-C6 gaps that are known and tracked, kept apart from ISOLATION_MATRIX so the "no uncovered cell" rule
 * above stays strict. Each entry names the check and gap id in
 * `_docs/architecture-hardening/AH-C6_TENANT_REGION_ISOLATION_CHECKS_2026-12-24.md`. Closing one means
 * adding a real suite, moving the cell into ISOLATION_MATRIX and deleting the entry here (the pinned id list
 * in the test below then has to change in the same PR).
 */
export const ISOLATION_KNOWN_GAPS: readonly { id: string; check: string; why: string }[] = [
  { id: "P0.06-outbox-fairness", check: "T-17", why: "OutboxEvent processBatch takes N rows across all tenants; no test shows tenant A cannot starve tenant B" },
  { id: "P0.06-rls-fi-action", check: "T-23 / G-04", why: "fi_action and fi_action_event enable RLS without FORCE and no test runs under a non-owner role" },
  { id: "P0.06-messaging-tenant-market", check: "T-15", why: "no messaging suite read that asserts tenant or market separation of contact windows (UNVERIFIED)" },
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

  it("every coveredBy suite exists in apps/api/src (a renamed or deleted suite cannot leave a cell silently covered)", () => {
    const srcRoot = join(__dirname, "..");
    const files: string[] = [];
    const walk = (d: string): void => {
      for (const e of readdirSync(d)) {
        if (e === "node_modules") continue;
        const full = join(d, e);
        if (statSync(full).isDirectory()) walk(full);
        else files.push(relative(srcRoot, full).split("\\").join("/"));
      }
    };
    walk(srcRoot);
    const missing = ISOLATION_MATRIX.map((c) => ({ id: c.id, file: (c.coveredBy ?? "").split("#")[0] })).filter(
      ({ file }) => !files.some((f) => f === file || f.endsWith(`/${file}`)),
    );
    assert.deepEqual(missing, [], `coveredBy points at a missing suite: ${missing.map((m) => `${m.id}:${m.file}`).join(",")}`);
  });

  it("tracked gaps are explicit, unique, not duplicated in the matrix, and pinned", () => {
    const ids = ISOLATION_KNOWN_GAPS.map((g) => g.id);
    assert.equal(new Set(ids).size, ids.length);
    const covered = new Set(ISOLATION_MATRIX.map((c) => c.id));
    for (const id of ids) assert.equal(covered.has(id), false, `${id} is both covered and a known gap`);
    assert.deepEqual([...ids].sort(), ["P0.06-messaging-tenant-market", "P0.06-outbox-fairness", "P0.06-rls-fi-action"]);
  });
});
