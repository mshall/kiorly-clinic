import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OpsDepthMigrationService } from "./ops-depth-migration.service";
import type { JwtUser } from "../auth/jwt-user";

const flags = { isEnabled: async () => false };
const prisma = {
  opsMigrationJob: {
    create: async (args: { data: Record<string, unknown> }) => ({ id: "job1", ...args.data }),
    findMany: async () => [],
    findFirst: async () => null,
    update: async () => ({}),
  },
};
const audit = { recordEvent: async () => undefined };
const svc = new OpsDepthMigrationService(flags as never, prisma as never, audit as never);

const admin = { tenantId: "t1", userId: "u1", role: "GROUP_ADMIN" } as unknown as JwtUser;

describe("ops-depth migration service (V6 L3 API surface)", () => {
  it("opening-balance preview rejects abc and keeps quoted name", () => {
    const bad = svc.previewOpeningBalances(admin, "sourceId,name,amountMinor\n1,X,abc\n");
    assert.equal(bad.accepted.length, 0);
    assert.equal(bad.errors[0]!.category, "INVALID_AMOUNT");

    const good = svc.previewOpeningBalances(
      admin,
      'sourceId,name,amountMinor\n2,"Branch, Test",50000\n',
    );
    assert.equal(good.accepted[0]!.name, "Branch, Test");
    assert.equal(good.totalMinor, 50000);
  });

  it("repeated opening-balance preview does not mutate caller ids", () => {
    const existing = ["KEEP"];
    const csv = "sourceId,name,amountMinor\nN1,New,100\n";
    const a = svc.previewOpeningBalances(admin, csv, existing);
    const b = svc.previewOpeningBalances(admin, csv, existing);
    assert.deepEqual(existing, ["KEEP"]);
    assert.equal(a.accepted.length, 1);
    assert.equal(b.accepted.length, 1);
  });

  it("commit refuses while ops-depth flag is OFF", async () => {
    await assert.rejects(() => svc.commitPatients(admin, "phone,firstNameEn\n0100,Amina\n", []));
  });
});
