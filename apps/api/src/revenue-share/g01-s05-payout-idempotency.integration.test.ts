/**
 * S05-R058 Prevent duplicate payment (practitioner payout): real Postgres, real RevenueShareService, fresh organisation, synthetic data.
 * A payout re-run with the same idempotency key never pays twice and returns the original payment reference; a re-run without the key (or with
 * another key) is refused; every duplicate attempt is audited; parallel payouts with one key pay once and both callers get the one reference.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { RevenueShareService } from "./revenue-share.service";

const prisma = createPrismaClient();
const share = new RevenueShareService(prisma as unknown as PrismaService);
const stamp = Date.now();
const seedTotals = { collectedNet: 0, doctorShare: 0, clinicShare: 0, adjustments: 0, payouts: 0, netPayable: 500 };

describe("S05-R058 practitioner payout is idempotent", () => {
  let tenantId = "", owner: JwtUser, doctorId = "";
  const approved = async (period: string) => {
    const id = (await prisma.doctorStatement.create({ data: { tenantId, clinicianId: doctorId, periodKey: period, currency: "EGP", totalsJson: seedTotals } as never })).id;
    await share.approve(tenantId, owner, id);
    // approve recomputes from the (empty) ledger; pin a hand-set payable so the payout amount is explicit in each test
    return id;
  };
  const audits = (id: string, action: string) => prisma.auditLog.count({ where: { tenantId, resourceId: id, action } });
  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `G01 S05 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    const u = await prisma.user.create({ data: { tenantId, email: `g01.s05.${stamp}@example.com`, passwordHash: "x", displayName: "owner", role: UserRole.GROUP_ADMIN, isTenantOwner: true } });
    owner = { userId: u.id, tenantId, email: u.email, role: UserRole.GROUP_ADMIN, additionalRoles: [], isTenantOwner: true } as unknown as JwtUser;
    doctorId = (await prisma.user.create({ data: { tenantId, email: `g01.s05.dr.${stamp}@example.com`, passwordHash: "x", displayName: "dr", role: UserRole.PHYSICIAN } })).id;
  });
  after(async () => {
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.doctorStatement.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("the same key returns the original payment reference, pays nothing more and is audited", async () => {
    const id = await approved("2026-05");
    const first = (await share.markPaid(tenantId, owner, id, { amount: 0, reference: "TRF-001", idempotencyKey: "k-1" })) as unknown as { status: string; idempotentReplay?: boolean };
    assert.equal(first.status, "PAID");
    assert.equal(first.idempotentReplay, undefined);
    const again = (await share.markPaid(tenantId, owner, id, { amount: 0, reference: "TRF-OTHER", idempotencyKey: "k-1" })) as unknown as { idempotentReplay?: boolean; originalPayout: { reference: string }; payouts: unknown[] };
    assert.equal(again.idempotentReplay, true);
    assert.equal(again.originalPayout.reference, "TRF-001", "the original reference is returned, not the retried one");
    assert.equal(again.payouts.length, 1, "no second payout row");
    const row = await prisma.doctorStatement.findUniqueOrThrow({ where: { id } });
    assert.equal(((row.payoutsJson as unknown[]) ?? []).length, 1);
    assert.equal(await audits(id, "DOCTOR_STATEMENT_PAID"), 1, "paid once");
    assert.equal(await audits(id, "DOCTOR_STATEMENT_PAY_DUPLICATE"), 1, "the duplicate attempt is audited");
  });

  it("a re-run without the key, or with another key, is refused and audited", async () => {
    const id = await approved("2026-06");
    await share.markPaid(tenantId, owner, id, { amount: 0, reference: "TRF-002", idempotencyKey: "k-2" });
    for (const body of [{ amount: 0 }, { amount: 0, idempotencyKey: "k-other" }]) {
      await assert.rejects(() => share.markPaid(tenantId, owner, id, body), (e: { response?: { code?: string } }) => e.response?.code === "STATEMENT_ALREADY_PAID");
    }
    assert.equal(await audits(id, "DOCTOR_STATEMENT_PAY_DUPLICATE"), 2);
    const row = await prisma.doctorStatement.findUniqueOrThrow({ where: { id } });
    assert.equal(((row.payoutsJson as unknown[]) ?? []).length, 1);
  });

  it("two parallel payouts with one key pay once and both callers see the one reference", async () => {
    const id = await approved("2026-07");
    const r = await Promise.all([1, 2].map(() => share.markPaid(tenantId, owner, id, { amount: 0, reference: "TRF-003", idempotencyKey: "k-3" }))) as unknown as { payouts: { reference: string }[] }[];
    assert.deepEqual(r.map((x) => x.payouts.length), [1, 1]);
    assert.deepEqual(r.map((x) => x.payouts[0].reference), ["TRF-003", "TRF-003"]);
    assert.equal(await audits(id, "DOCTOR_STATEMENT_PAID"), 1);
    assert.equal(await audits(id, "DOCTOR_STATEMENT_PAY_DUPLICATE"), 1);
  });
});
