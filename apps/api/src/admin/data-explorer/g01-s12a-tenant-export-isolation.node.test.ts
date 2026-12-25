/**
 * G01 S12 R029 (lane s12a), Clinic part: an approved organisation export works for the organisation that asks and exposes no other organisation. Synthetic data only, no database.
 *
 * The production generator `generateTenantSqlExport` runs over a fake database that holds rows of TWO tenants for every exportable entity. The fake evaluates the `where` the generator
 * sends, so a query that lost its tenant filter returns the other tenant's rows and the output fails the marker check. An unknown filter shape is refused by the fake (fail closed), so a
 * new unscoped query cannot slip through as "no rows".
 *  1. the export of tenant A carries every tenant-A marker and no tenant-B marker, for every entity, and the other way round;
 *  2. every query is scoped by the tenant (directly, or through the employee for attendance and leave) and none reads another tenant's id;
 *  3. the global feature-flag table is exported only when the caller opts in, and then it is the only unscoped read;
 *  4. credential columns are never exported even if the database row carries them (already covered by the redaction test; asserted here for both tenants).
 * Red-first: the same run over a generator whose query dropped the tenant filter is shown to leak.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PrismaService } from "../../prisma/prisma.service";
import { generateTenantSqlExport, SQL_EXPORT_ENTITY_KEYS } from "./tenant-sql-export";

const DELEGATES = [
  "user", "clinic", "clinicAdminScope", "userNavTabGrant", "patient", "patientDocument", "employee", "appointment", "encounter", "diagnosis",
  "encounterMedication", "encounterDocument", "operation", "operationDocument", "operationMedication", "expense", "revenueEntry", "attendance", "leaveRequest", "auditLog",
] as const;
type Row = Record<string, unknown> & { id: string; marker: string };
type Call = { delegate: string; method: string; where: unknown };

function makeFake(opts: { dropTenantFilterOn?: string } = {}) {
  const calls: Call[] = [];
  const tables = new Map<string, Row[]>();
  for (const d of [...DELEGATES, "tenant", "featureFlag"]) {
    const rows: Row[] = [];
    for (const t of ["tenant-a", "tenant-b"]) {
      const base: Row = { id: `${d}-${t}`, marker: `MARK_${d}_${t}`, tenantId: t, createdAt: new Date("2027-01-01T00:00:00Z"), updatedAt: new Date("2027-01-01T00:00:00Z") };
      if (d === "attendance" || d === "leaveRequest") (base as Record<string, unknown>).employee = { tenantId: t };
      if (d === "user") Object.assign(base, { email: `${t}@example.test`, passwordHash: `HASH_${t}`, mfaTotpSecret: `TOTP_${t}`, mfaRecoveryHashes: [`REC_${t}`] });
      rows.push(base);
    }
    tables.set(d, rows);
  }
  const matches = (delegate: string, row: Row, where: Record<string, unknown> | undefined): boolean => {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (k === "tenantId") { if (row.tenantId !== v) return false; }
      else if (k === "id" && delegate === "tenant") { if (row.id !== `tenant-${String(v).replace("tenant-", "")}` && row.tenantId !== v) return false; }
      else if (k === "employee") { if ((row.employee as { tenantId: string }).tenantId !== (v as { tenantId: string }).tenantId) return false; }
      else throw new Error(`unknown filter ${delegate}.${k}`);
    }
    return true;
  };
  const prisma = new Proxy({}, {
    get: (_t, delegate: string) => ({
      findMany: async (args?: { where?: Record<string, unknown> }) => {
        const where = opts.dropTenantFilterOn === delegate ? undefined : args?.where;
        calls.push({ delegate, method: "findMany", where });
        return (tables.get(delegate) ?? []).filter((r) => matches(delegate, r, where)).map((r) => ({ ...r }));
      },
      findUnique: async (args: { where: Record<string, unknown> }) => {
        calls.push({ delegate, method: "findUnique", where: args.where });
        return (tables.get(delegate) ?? []).find((r) => r.id === `${delegate}-${String(args.where.id)}`) ?? null;
      },
    }),
  });
  return { prisma: prisma as unknown as PrismaService, calls };
}
const markers = (sql: string) => new Set([...sql.matchAll(/MARK_(\w+?)_(tenant-[ab])/g)].map((m) => `${m[1]}:${m[2]}`));

describe("S12-R029 the organisation export carries only the asking organisation", () => {
  it("exports every entity of tenant A and nothing of tenant B, and the other way round", async () => {
    for (const [mine, other] of [["tenant-a", "tenant-b"], ["tenant-b", "tenant-a"]]) {
      const { prisma } = makeFake();
      const sql = await generateTenantSqlExport(prisma, mine);
      const found = markers(sql);
      assert.equal([...found].filter((m) => m.endsWith(other)).length, 0, `${mine} export leaked ${other}`);
      for (const d of DELEGATES) assert.ok(found.has(`${d}:${mine}`), `${mine} export is missing ${d}`);
      assert.ok(sql.includes(`-- tenantId: ${mine}`));
      assert.equal(sql.includes(`${other}@example.test`), false);
    }
  });
  it("every query is scoped by the asking tenant: directly, by the employee, or by the tenant's own id; none names another tenant", async () => {
    const { prisma, calls } = makeFake();
    await generateTenantSqlExport(prisma, "tenant-a");
    assert.ok(calls.length >= SQL_EXPORT_ENTITY_KEYS.length - 1);
    for (const c of calls) {
      const w = JSON.stringify(c.where);
      assert.ok(w && w.includes("tenant-a"), `${c.delegate} query is not scoped: ${w}`);
      assert.equal(w.includes("tenant-b"), false);
    }
    assert.equal(calls.some((c) => c.delegate === "featureFlag"), false, "global flags are not read by default");
  });
  it("the global feature-flag table is exported only on request and is the only unscoped read", async () => {
    const { prisma, calls } = makeFake();
    const sql = await generateTenantSqlExport(prisma, "tenant-a", { allowFeatureFlags: true, tables: ["feature_flags", "patients"] });
    const unscoped = calls.filter((c) => !c.where || !JSON.stringify(c.where).includes("tenant-a")).map((c) => c.delegate);
    assert.deepEqual(unscoped, ["featureFlag"]);
    assert.ok(sql.includes("MARK_featureFlag_tenant-a"));
    const { prisma: p2, calls: c2 } = makeFake();
    await generateTenantSqlExport(p2, "tenant-a", { tables: ["feature_flags", "patients"] });
    assert.equal(c2.some((c) => c.delegate === "featureFlag"), false, "without the opt-in the flag table is skipped");
  });
  it("credential columns never leave, for either tenant", async () => {
    for (const t of ["tenant-a", "tenant-b"]) {
      const { prisma } = makeFake();
      const sql = await generateTenantSqlExport(prisma, t);
      for (const bad of ["HASH_", "TOTP_", "REC_", "passwordHash", "mfaTotpSecret", "mfaRecoveryHashes"]) assert.equal(sql.includes(bad), false, bad);
    }
  });
});

describe("S12-R029 red-first: the checks fail on a query that lost its tenant filter", () => {
  it("a patient query without the tenant filter leaks the other tenant into the export", async () => {
    const { prisma } = makeFake({ dropTenantFilterOn: "patient" });
    const sql = await generateTenantSqlExport(prisma, "tenant-a");
    assert.ok(markers(sql).has("patient:tenant-b"), "the leak is visible to the marker check");
  });
  it("an unknown filter shape is refused by the fake instead of reading as no rows", async () => {
    const { prisma } = makeFake();
    await assert.rejects(() => (prisma as unknown as { patient: { findMany: (a: unknown) => Promise<unknown> } }).patient.findMany({ where: { mrn: "x" } }), /unknown filter/);
  });
});
