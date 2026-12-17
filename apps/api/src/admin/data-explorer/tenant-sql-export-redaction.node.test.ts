import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { USER_SQL_EXPORT_SELECT, generateTenantSqlExport } from "./tenant-sql-export";

const CREDENTIAL_FIELDS = ["passwordHash", "mfaTotpSecret", "mfaRecoveryHashes"] as const;
const CREDENTIAL_VALUES = {
  passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$EXPORT_TEST_PASSWORD_HASH_VALUE",
  mfaTotpSecret: "JBSWY3DPEHPK3PXP_EXPORT_TEST_TOTP_SECRET",
  mfaRecoveryHashes: ["EXPORT_TEST_RECOVERY_HASH_1", "EXPORT_TEST_RECOVERY_HASH_2"],
} as const;

const SAFE_USER_FIELDS = [
  "id",
  "tenantId",
  "email",
  "displayName",
  "role",
  "additionalRoles",
  "isTenantOwner",
  "billingSeatActive",
  "profession",
  "supervisorUserId",
  "mfaEnabled",
  "mfaWhatsAppEnabled",
  "avatarRelativePath",
  "avatarMimeType",
  "avatarSizeBytes",
  "uiPrefs",
  "createdAt",
  "updatedAt",
  "deactivatedAt",
  "deletedAt",
] as const;

/** Fake Prisma capturing the users query args; returns an unredacted row on purpose. */
function makeFakePrisma() {
  const calls: { args: unknown }[] = [];
  const row = {
    id: "user-1",
    tenantId: "tenant-1",
    email: "owner@example.com",
    displayName: "Clinic Owner",
    role: "TENANT_OWNER",
    additionalRoles: ["ADMIN"],
    isTenantOwner: true,
    billingSeatActive: true,
    profession: "PHYSICIAN",
    supervisorUserId: null,
    mfaEnabled: true,
    mfaWhatsAppEnabled: false,
    avatarRelativePath: "tenants/tenant-1/avatars/user-1.png",
    avatarMimeType: "image/png",
    avatarSizeBytes: 1234,
    uiPrefs: { dismissedCards: ["billing-banner"] },
    createdAt: new Date("2025-01-01T00:00:00.000Z"),
    updatedAt: new Date("2025-01-02T00:00:00.000Z"),
    deactivatedAt: null,
    deletedAt: null,
    // Simulate an unredacted row: the export must still never emit these.
    ...CREDENTIAL_VALUES,
  };
  return {
    calls,
    prisma: {
      user: {
        findMany: async (args: unknown) => {
          calls.push({ args });
          return [row];
        },
      },
    },
  };
}

describe("tenant SQL export user credential redaction (KX-PT-L4)", () => {
  it("never emits credential columns or their values, while keeping safe user fields", async () => {
    const { prisma } = makeFakePrisma();
    const sql = await generateTenantSqlExport(prisma as never, "tenant-1", { tables: ["users"] });

    assert.match(sql, /INSERT INTO "User" /);
    assert.match(sql, /'owner@example\.com'/);
    assert.match(sql, /'Clinic Owner'/);

    for (const field of CREDENTIAL_FIELDS) {
      assert.ok(!sql.includes(`"${field}"`), `SQL must not contain credential column "${field}"`);
      assert.ok(!sql.includes(field), `SQL must not mention credential field "${field}"`);
    }
    assert.ok(!sql.includes(CREDENTIAL_VALUES.passwordHash), "SQL must not contain the password hash value");
    assert.ok(!sql.includes(CREDENTIAL_VALUES.mfaTotpSecret), "SQL must not contain the TOTP secret value");
    for (const hash of CREDENTIAL_VALUES.mfaRecoveryHashes) {
      assert.ok(!sql.includes(hash), "SQL must not contain recovery hash values");
    }

    for (const field of SAFE_USER_FIELDS) {
      assert.ok(sql.includes(`"${field}"`), `SQL should retain safe user column "${field}"`);
    }
    assert.match(sql, /VALUES \([^;]*TRUE/);
    assert.match(sql, /'\["ADMIN"\]'::jsonb/);
    assert.match(sql, /'tenants\/tenant-1\/avatars\/user-1\.png'/);
  });

  it("users query uses an explicit safe select that excludes credential fields", async () => {
    const { prisma, calls } = makeFakePrisma();
    await generateTenantSqlExport(prisma as never, "tenant-1", { tables: ["users"] });

    assert.equal(calls.length, 1);
    const args = calls[0]!.args as {
      where?: unknown;
      orderBy?: unknown;
      select?: Record<string, unknown>;
    };
    assert.deepEqual(args.where, { tenantId: "tenant-1" });
    assert.deepEqual(args.orderBy, { email: "asc" });
    assert.ok(args.select && typeof args.select === "object", "users query must pass select");
    for (const field of SAFE_USER_FIELDS) {
      assert.equal(args.select![field], true, `users query select should include "${field}"`);
    }
    for (const field of CREDENTIAL_FIELDS) {
      assert.equal(args.select![field], undefined, `users query select must exclude "${field}"`);
    }
    assert.deepEqual(
      Object.keys(args.select!).sort(),
      [...SAFE_USER_FIELDS].sort(),
      "users query select must be exactly the audited allow-list",
    );
  });

  it("exported select constant never opts credential columns in", () => {
    for (const field of CREDENTIAL_FIELDS) {
      assert.equal((USER_SQL_EXPORT_SELECT as Record<string, unknown>)[field], undefined);
    }
    for (const field of SAFE_USER_FIELDS) {
      assert.equal((USER_SQL_EXPORT_SELECT as Record<string, unknown>)[field], true);
    }
  });

  it("source keeps an explicit safe select on the users export query", () => {
    const source = readFileSync(join(__dirname, "tenant-sql-export.ts"), "utf8");
    const usersCase = source.slice(source.indexOf('case "users":'), source.indexOf('case "clinics":'));
    assert.match(usersCase, /prisma\.user\.findMany\(\{/);
    assert.match(usersCase, /select:\s*USER_SQL_EXPORT_SELECT/);
    assert.doesNotMatch(usersCase, /include:/);
    const selectBlock = source.slice(
      source.indexOf("export const USER_SQL_EXPORT_SELECT"),
      source.indexOf("} as const satisfies Prisma.UserSelect"),
    );
    for (const field of CREDENTIAL_FIELDS) {
      assert.ok(!selectBlock.includes(field), `USER_SQL_EXPORT_SELECT must not list "${field}"`);
    }
  });
});
