/**
 * Q-332 durable mapping (stacked slice): schema ↔ migration consistency for the additive `MhHubJobRef` table.
 *
 * Pins:
 *  - `apps/api/prisma/schema.prisma` carries exactly the approved model (seven fields, two indexes, no relation to
 *    MhMigrationJob) — the table is the Clinic→Hub job-id mapping, not a Clinic job row;
 *  - the migration lives only under the claimed prefix `20271231640000_mh_hub_job_ref` and is strictly additive
 *    (CREATE TABLE + unique/index statements only; no DROP/ALTER/DML and no foreign key);
 *  - the SQL columns and indexes match the model field list one-to-one.
 * The live database proof is `prisma validate` + `scripts/separation/clinic-migrate-diff-gate.mjs --deploy` on a scratch
 * database (reported in the task evidence); this test is the deterministic offline companion.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const API = join(__dirname, "..", "..");
const SCHEMA = join(API, "prisma", "schema.prisma");
const MIGRATIONS = join(API, "prisma", "migrations");
const MIGRATION_NAME = "20271231640000_mh_hub_job_ref";
const MIGRATION_DIR = join(MIGRATIONS, MIGRATION_NAME);
const SQL_FILE = join(MIGRATION_DIR, "migration.sql");
const FIELDS = ["clinicJobId", "hubJobId", "status", "tenantId", "createdBy", "createdAt", "updatedAt"];

function modelBlock(schema: string, name: string): string {
  const m = new RegExp(`model ${name} \\{`).exec(schema);
  assert.ok(m, `model ${name} missing from schema.prisma`);
  const start = schema.indexOf("{", m.index);
  let depth = 0;
  for (let i = start; i < schema.length; i++) {
    if (schema[i] === "{") depth++;
    else if (schema[i] === "}" && --depth === 0) return schema.slice(start, i + 1);
  }
  throw new Error(`unbalanced model ${name}`);
}

function sqlWithoutComments(sql: string): string {
  return sql
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");
}

function createTableBlock(sql: string, table: string): string {
  const m = new RegExp(`CREATE TABLE "${table}" \\(`).exec(sql);
  assert.ok(m, `CREATE TABLE "${table}" missing`);
  const start = sql.indexOf("(", m.index);
  let depth = 0;
  for (let i = start; i < sql.length; i++) {
    if (sql[i] === "(") depth++;
    else if (sql[i] === ")" && --depth === 0) return sql.slice(start, i + 1);
  }
  throw new Error(`unbalanced CREATE TABLE ${table}`);
}

describe("Q-332 MhHubJobRef model in schema.prisma", () => {
  const schema = readFileSync(SCHEMA, "utf8");
  const block = modelBlock(schema, "MhHubJobRef");

  it("declares exactly the seven approved fields, in order, with the approved types/defaults", () => {
    const fields = [...block.matchAll(/^\s{2}(\w+)\s+(String|DateTime|Int|Boolean|Json)\??/gm)].map((m) => m[1]);
    assert.deepEqual(fields, FIELDS);
    assert.match(block, /clinicJobId\s+String\s+@id/);
    assert.match(block, /hubJobId\s+String\?\s+@unique/);
    assert.match(block, /status\s+String\s+@default\("PENDING"\)/);
    assert.match(block, /tenantId\s+String\?/);
    assert.match(block, /^\s{2}createdBy\s+String\s*$/m);
    assert.match(block, /createdAt\s+DateTime\s+@default\(now\(\)\)/);
    assert.match(block, /updatedAt\s+DateTime\s+@updatedAt/);
  });

  it("has the two approved indexes and no relation/foreign key to MhMigrationJob (the mapping is not a Clinic job row)", () => {
    assert.match(block, /@@index\(\[tenantId,\s*createdAt\]\)/);
    assert.match(block, /@@index\(\[status,\s*createdAt\]\)/);
    assert.doesNotMatch(block, /@relation|MhMigrationJob|migrationJobId|migrationJob\b/);
  });
});

describe("Q-332 MhHubJobRef additive migration", () => {
  it("exists only under the claimed prefix 20271231640000_mh_hub_job_ref (no other migration defines the table)", () => {
    assert.ok(existsSync(MIGRATION_DIR), `missing migration dir ${MIGRATION_NAME}`);
    assert.ok(existsSync(SQL_FILE), "missing migration.sql");
    const dirs = readdirSync(MIGRATIONS).filter((d) => existsSync(join(MIGRATIONS, d, "migration.sql")));
    const defining = dirs.filter((d) => readFileSync(join(MIGRATIONS, d, "migration.sql"), "utf8").includes('CREATE TABLE "MhHubJobRef"'));
    assert.deepEqual(defining, [MIGRATION_NAME]);
  });

  it("creates the table with the same seven columns and primary key as the model", () => {
    const raw = readFileSync(SQL_FILE, "utf8");
    const sql = sqlWithoutComments(raw);
    const table = createTableBlock(sql, "MhHubJobRef");
    const columns = [...table.matchAll(/^\s+"(\w+)"\s+/gm)].map((m) => m[1]);
    assert.deepEqual(columns, FIELDS);
    assert.match(table, /"clinicJobId" TEXT NOT NULL/);
    assert.match(table, /"hubJobId" TEXT(?! NOT NULL)/);
    assert.match(table, /"status" TEXT NOT NULL DEFAULT 'PENDING'/);
    assert.match(table, /"tenantId" TEXT(?! NOT NULL)/);
    assert.match(table, /"createdBy" TEXT NOT NULL/);
    assert.match(table, /"createdAt" TIMESTAMP\(3\) NOT NULL DEFAULT CURRENT_TIMESTAMP/);
    assert.match(table, /"updatedAt" TIMESTAMP\(3\) NOT NULL/);
    assert.match(table, /CONSTRAINT "MhHubJobRef_pkey" PRIMARY KEY \("clinicJobId"\)/);
  });

  it("creates the unique hubJobId index and both model indexes", () => {
    const sql = sqlWithoutComments(readFileSync(SQL_FILE, "utf8"));
    assert.match(sql, /CREATE UNIQUE INDEX "MhHubJobRef_hubJobId_key" ON "MhHubJobRef"\("hubJobId"\);/);
    assert.match(sql, /CREATE INDEX "MhHubJobRef_tenantId_createdAt_idx" ON "MhHubJobRef"\("tenantId", "createdAt"\);/);
    assert.match(sql, /CREATE INDEX "MhHubJobRef_status_createdAt_idx" ON "MhHubJobRef"\("status", "createdAt"\);/);
  });

  it("is strictly additive: only CREATE TABLE/INDEX statements, no DROP/ALTER/DML and no foreign key", () => {
    const sql = sqlWithoutComments(readFileSync(SQL_FILE, "utf8")).trim();
    const statements = sql
      .split(/;\s*(?:\n|$)/)
      .map((s) => s.trim())
      .filter(Boolean);
    assert.ok(statements.length >= 4, "CREATE TABLE + three indexes expected");
    for (const stmt of statements) {
      assert.match(
        stmt,
        /^CREATE (?:UNIQUE )?(?:TABLE|INDEX) /,
        `migration must be additive only, found: ${stmt.slice(0, 80)}`,
      );
    }
    assert.doesNotMatch(sql, /\b(?:DROP|ALTER|DELETE|UPDATE|INSERT|TRUNCATE|RENAME|FOREIGN KEY|REFERENCES)\b/i);
  });
});
