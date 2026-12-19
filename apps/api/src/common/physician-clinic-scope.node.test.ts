/**
 * D-45 / D-46 — physician clinical scope is fail-closed and bounded to the assigned clinic group.
 *
 * Before this slice `fetchPhysicianNetworkClinicIds` returned EVERY active clinic in the tenant
 * when a PHYSICIAN had no Employee record, and accepted inactive / soft-deleted Employee links:
 * an unassigned doctor (or a revoked one) could read the whole organisation's patient registry,
 * encounters, invoices, appointments, revenue and FHIR exports. Now an active, non-deleted HR
 * Employee record is the explicit assignment; none → `[]` (deny). The assignment's group root
 * stays the organization-level boundary; clinics under another root / tenant, or inactive, stay out.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NotFoundException } from "@nestjs/common";
import type { JwtUser } from "../auth/jwt-user";
import { fetchPatientListClinicScopeIds, fetchPhysicianNetworkClinicIds } from "./clinic-scope";
import { assertPatientInClinicScope } from "../patients/patient-visibility";

type Role = "PHYSICIAN" | "GROUP_ADMIN" | "CLINIC_ADMIN" | "BRANCH_MANAGER";
type Status = "ACTIVE" | "INACTIVE";
type EmployeeRow = { tenantId: string; userId: string; clinicId: string; recordStatus: Status; deletedAt: Date | null };
type ClinicRow = { id: string; tenantId: string; parentClinicId: string | null; recordStatus: Status };
type EncounterRow = { id: string; tenantId: string; patientId: string; clinicId: string };
type ScopeRow = { tenantId: string; userId: string; clinicId: string };

const T = "tenant-1";
const OTHER_T = "tenant-2";

/** Minimal Prisma-shaped world: only the tables/fields the scope helpers touch. Filter semantics matter (a dropped filter must fail). */
function world(extra: { employees?: EmployeeRow[]; scopes?: ScopeRow[]; encounters?: EncounterRow[] } = {}) {
  const clinics: ClinicRow[] = [
    { id: "hq-a", tenantId: T, parentClinicId: null, recordStatus: "ACTIVE" },
    { id: "a1", tenantId: T, parentClinicId: "hq-a", recordStatus: "ACTIVE" },
    { id: "a2", tenantId: T, parentClinicId: "hq-a", recordStatus: "ACTIVE" },
    { id: "a-inactive", tenantId: T, parentClinicId: "hq-a", recordStatus: "INACTIVE" },
    { id: "hq-b", tenantId: T, parentClinicId: null, recordStatus: "ACTIVE" },
    { id: "b1", tenantId: T, parentClinicId: "hq-b", recordStatus: "ACTIVE" },
    { id: "other-hq", tenantId: OTHER_T, parentClinicId: null, recordStatus: "ACTIVE" },
    { id: "other-1", tenantId: OTHER_T, parentClinicId: "other-hq", recordStatus: "ACTIVE" },
  ];
  const employees: EmployeeRow[] = extra.employees ?? [];
  const scopes: ScopeRow[] = extra.scopes ?? [];
  const encounters: EncounterRow[] = extra.encounters ?? [];
  const calls: string[] = [];

  const match = (row: Record<string, unknown>, where: Record<string, unknown> | undefined): boolean => {
    if (!where) return true;
    return Object.entries(where).every(([k, v]) => {
      if (k === "OR") return (v as Record<string, unknown>[]).some((branch) => match(row, branch));
      if (v === null) return row[k] === null || row[k] === undefined;
      if (v && typeof v === "object" && Array.isArray((v as { in?: unknown[] }).in)) {
        return (v as { in: unknown[] }).in.includes(row[k]);
      }
      return row[k] === v;
    });
  };

  const prisma = {
    employee: {
      findMany: async (args: { where?: Record<string, unknown> }) => {
        calls.push("employee.findMany");
        return employees.filter((e) => match(e as unknown as Record<string, unknown>, args.where)).map((e) => ({ clinicId: e.clinicId }));
      },
    },
    clinic: {
      findFirst: async (args: { where?: Record<string, unknown> }) => {
        calls.push("clinic.findFirst");
        return clinics.find((c) => match(c as unknown as Record<string, unknown>, args.where)) ?? null;
      },
      findMany: async (args: { where?: Record<string, unknown> }) => {
        calls.push("clinic.findMany");
        return clinics.filter((c) => match(c as unknown as Record<string, unknown>, args.where)).map((c) => ({ id: c.id }));
      },
    },
    clinicAdminScope: {
      findMany: async (args: { where?: Record<string, unknown> }) => {
        calls.push("clinicAdminScope.findMany");
        return scopes.filter((s) => match(s as unknown as Record<string, unknown>, args.where)).map((s) => ({ clinicId: s.clinicId }));
      },
    },
    encounter: {
      findFirst: async (args: { where?: Record<string, unknown> }) => {
        calls.push("encounter.findFirst");
        return encounters.find((e) => match(e as unknown as Record<string, unknown>, args.where)) ?? null;
      },
    },
  };
  return { prisma, calls };
}

function principal(role: Role, extra: Partial<JwtUser> = {}): JwtUser {
  return { userId: "doc-1", tenantId: T, email: "doc@example.test", role: role as never, additionalRoles: [], ...extra };
}

describe("D-45/D-46 physician clinic scope — fail closed on missing/inactive assignment", () => {
  it("a physician with NO Employee record gets [] and never falls back to the tenant's clinics", async () => {
    const w = world();
    const ids = await fetchPhysicianNetworkClinicIds(w.prisma as never, T, "doc-no-link");
    assert.deepEqual(ids, []);
    assert.deepEqual(w.calls, ["employee.findMany"], "the clinic list must not even be read without an assignment");
  });

  it("a soft-deleted or INACTIVE Employee link grants no clinic scope", async () => {
    const w = world({
      employees: [
        { tenantId: T, userId: "doc-deleted", clinicId: "a1", recordStatus: "ACTIVE", deletedAt: new Date("2026-12-01T00:00:00Z") },
        { tenantId: T, userId: "doc-inactive", clinicId: "a1", recordStatus: "INACTIVE", deletedAt: null },
      ],
    });
    assert.deepEqual(await fetchPhysicianNetworkClinicIds(w.prisma as never, T, "doc-deleted"), []);
    assert.deepEqual(await fetchPhysicianNetworkClinicIds(w.prisma as never, T, "doc-inactive"), []);
  });

  it("a link in another tenant never grants scope in this tenant", async () => {
    const w = world({
      employees: [{ tenantId: OTHER_T, userId: "doc-1", clinicId: "other-1", recordStatus: "ACTIVE", deletedAt: null }],
    });
    assert.deepEqual(await fetchPhysicianNetworkClinicIds(w.prisma as never, T, "doc-1"), []);
  });

  it("another physician's active link does not leak into this physician's scope", async () => {
    const w = world({
      employees: [{ tenantId: T, userId: "doc-other", clinicId: "a1", recordStatus: "ACTIVE", deletedAt: null }],
    });
    assert.deepEqual(await fetchPhysicianNetworkClinicIds(w.prisma as never, T, "doc-1"), []);
    assert.deepEqual((await fetchPhysicianNetworkClinicIds(w.prisma as never, T, "doc-other")).sort(), ["a1", "a2", "hq-a"]);
  });
});

describe("D-46 physician clinic scope — explicit assignment, branch and organization boundaries", () => {
  const assigned = world({
    employees: [{ tenantId: T, userId: "doc-1", clinicId: "a1", recordStatus: "ACTIVE", deletedAt: null }],
  });

  it("an active assignment grants its HQ group only: HQ-A + its ACTIVE branches", async () => {
    const ids = await fetchPhysicianNetworkClinicIds(assigned.prisma as never, T, "doc-1");
    assert.deepEqual([...ids].sort(), ["a1", "a2", "hq-a"], "other group (hq-b/b1), inactive branch and other tenant excluded");
  });

  it("a patient registered at a sibling branch of the assigned group is visible", async () => {
    await assert.doesNotReject(() =>
      assertPatientInClinicScope(assigned.prisma as never, T, { id: "p-own-group", homeBranchId: "a2" }, principal("PHYSICIAN")),
    );
  });

  it("a patient whose home branch is in another clinic group of the same tenant is denied", async () => {
    await assert.rejects(
      () => assertPatientInClinicScope(assigned.prisma as never, T, { id: "p-other-group", homeBranchId: "b1" }, principal("PHYSICIAN")),
      NotFoundException,
    );
  });

  it("a patient without a home branch is visible only through an encounter in the assigned group", async () => {
    const w = world({
      employees: [{ tenantId: T, userId: "doc-1", clinicId: "a1", recordStatus: "ACTIVE", deletedAt: null }],
      encounters: [{ id: "enc-own", tenantId: T, patientId: "p-own-visit", clinicId: "a2" }],
    });
    await assert.doesNotReject(() =>
      assertPatientInClinicScope(w.prisma as never, T, { id: "p-own-visit", homeBranchId: null }, principal("PHYSICIAN")),
    );
    await assert.rejects(
      () => assertPatientInClinicScope(w.prisma as never, T, { id: "p-ghost", homeBranchId: null }, principal("PHYSICIAN")),
      NotFoundException,
    );
  });

  it("a patient in the assigned group is denied to a physician without an active assignment", async () => {
    const w = world();
    await assert.rejects(
      () => assertPatientInClinicScope(w.prisma as never, T, { id: "p-own-group", homeBranchId: "a1" }, principal("PHYSICIAN")),
      NotFoundException,
    );
  });

  it("the patient list scope is [] (deny), not null (tenant-wide), for an unassigned physician", async () => {
    const unassigned = world();
    assert.deepEqual(await fetchPatientListClinicScopeIds(unassigned.prisma as never, T, principal("PHYSICIAN")), []);
    assert.deepEqual([...(await fetchPatientListClinicScopeIds(assigned.prisma as never, T, principal("PHYSICIAN")))!].sort(), ["a1", "a2", "hq-a"]);
  });
});

describe("non-physician scopes stay as they were (no widening from this slice)", () => {
  it("GROUP_ADMIN keeps tenant-wide (null) access", async () => {
    const w = world();
    assert.equal(await fetchPatientListClinicScopeIds(w.prisma as never, T, principal("GROUP_ADMIN")), null);
  });

  it("CLINIC_ADMIN keeps the explicit ClinicAdminScope clinic list", async () => {
    const w = world({ scopes: [{ tenantId: T, userId: "doc-1", clinicId: "b1" }] });
    assert.deepEqual(await fetchPatientListClinicScopeIds(w.prisma as never, T, principal("CLINIC_ADMIN")), ["b1"]);
  });
});
