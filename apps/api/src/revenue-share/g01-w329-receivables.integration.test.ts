/**
 * G01 S15 receivables / aging from invoices (real Postgres 18, real services, synthetic organisation). Aging basis is the ISSUE date (an invoice has no due date).
 * Hand-calculated (cents), as of "now":
 *   A  1000.00, nothing collected, issued 10 days ago   -> UNPAID, outstanding 100000, bucket 0-30
 *   B   500.00 (300 + 200), collected 300.50 + 100.25   -> PARTIAL, outstanding 500.00 - 400.75 = 9925, issued 45 days ago, bucket 31-60
 *   C   300.00, nothing collected, issued 100 days ago  -> UNPAID, outstanding 30000, bucket 90+
 *   D   200.00 paid in full                             -> not a receivable
 *   E   150.00 invoice whose money was posted outside the payment flows (no reference yet) -> listed apart (needsSync), not counted as unpaid
 *   total outstanding 100000 + 9925 + 30000 = 139925; buckets 0-30 = 100000, 31-60 = 9925, 61-90 = 0, 90+ = 30000
 *   after a refresh of E: E is PAID, needsSync empties, totals unchanged.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { SplitPaymentService } from "../billing/split-payment.service";
import { postRevenue } from "../compliance/post-revenue";
import { InvoicesService } from "../invoices/invoices.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { InvoiceLedgerReconcileService } from "./g01-w329-invoice-ledger-reconcile.service";
import { RevenueShareService } from "./revenue-share.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const invoices = new InvoicesService(svc, {} as never);
const split = new SplitPaymentService(svc);
const recon = new InvoiceLedgerReconcileService(svc, new RevenueShareService(svc));
const stamp = Date.now();
const DAY = 86_400_000;

describe("G01 receivables from invoices (expected minus collected, aged by issue date)", () => {
  let tenantId = "", otherTenant = "", clinicId = "", patientId = "";
  let desk: JwtUser, owner: JwtUser;
  let invE = "";
  const ids: Record<string, string> = {};

  const encounter = async () => (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: desk.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 1, visitFeeCurrency: "EGP" } as never })).id;
  const issue = async (tag: string, enc: string, lines: [string, number][], ageDays: number) => {
    const inv = await invoices.create(tenantId, { encounterId: enc, lines: lines.map(([purpose, amountPaid]) => ({ purpose, amountPaid })) } as never, desk);
    await prisma.invoice.update({ where: { id: inv.id }, data: { issueDate: new Date(Date.now() - ageDays * DAY) } });
    ids[tag] = inv.id;
  };
  const due = (enc: string, amount: number) => prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, encounterId: enc, patientId, category: "VISIT_FEE", grossAmount: amount, taxAmount: 0, netAmount: amount, currency: "EGP", status: RevenueStatus.RECEIVABLE }));

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `W329 recv ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    otherTenant = (await prisma.tenant.create({ data: { name: `W329 recv other ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "W329 recv Branch", nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w329v", timezone: base.timezone, phone: base.phone, email: `w329.recv.${stamp}@example.com`, licenseNumber: `W329V-${stamp}`, defaultCurrency: base.defaultCurrency } as never })).id;
    const mk = async (role: UserRole, t: string) => {
      const u = await prisma.user.create({ data: { tenantId, email: `w329.recv.${t}.${stamp}@example.com`, passwordHash: "x", displayName: t, role } });
      return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser;
    };
    desk = await mk(UserRole.RECEPTIONIST, "desk");
    owner = await mk(UserRole.GROUP_ADMIN, "owner");
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W329V-${stamp}`, firstNameEn: "Recv", lastNameEn: "Fixture", gender: "UNKNOWN", phone: "+201055532904" } })).id;

    await issue("A", await encounter(), [["A1", 1000]], 10);
    const encB = await encounter();
    await due(encB, 500);
    await issue("B", encB, [["B1", 300], ["B2", 200]], 45);
    await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId: encB }, allocations: [{ method: "CASH", amount: 300.5 }, { method: "CARD", amount: 100.25 }] as never });
    await issue("C", await encounter(), [["C1", 300]], 100);
    const encD = await encounter();
    await due(encD, 200);
    await issue("D", encD, [["D1", 200]], 5);
    await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId: encD }, allocations: [{ method: "CARD", amount: 200 }] as never });
    const encE = await encounter();
    await issue("E", encE, [["E1", 150]], 3);
    invE = ids.E!;
    await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, encounterId: encE, patientId, category: "VISIT_FEE", grossAmount: 150, taxAmount: 0, netAmount: 150, currency: "EGP" }));
  });
  after(async () => {
    for (const t of [tenantId, otherTenant]) {
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("outstanding 1399.25 in the right buckets; the paid invoice is absent; the invoice without references is listed apart, not as unpaid", async () => {
    const r = await recon.receivables(tenantId, owner);
    assert.equal(r.agingBasis, "ISSUE_DATE");
    assert.equal(r.outstandingMinor, 139925);
    assert.deepEqual(r.buckets.map((b) => [b.bucket, b.outstandingMinor, b.count]), [["0-30", 100000, 1], ["31-60", 9925, 1], ["61-90", 0, 0], ["90+", 30000, 1]]);
    const by = Object.fromEntries(r.invoices.map((i) => [i.invoiceId, i]));
    assert.deepEqual([by[ids.A!]!.state, by[ids.A!]!.outstandingMinor, by[ids.A!]!.ageDays], ["UNPAID", 100000, 10]);
    assert.deepEqual([by[ids.B!]!.state, by[ids.B!]!.collectedMinor, by[ids.B!]!.outstandingMinor, by[ids.B!]!.ageDays], ["PARTIAL", 40075, 9925, 45]);
    assert.deepEqual([by[ids.C!]!.state, by[ids.C!]!.outstandingMinor, by[ids.C!]!.bucket], ["UNPAID", 30000, "90+"]);
    assert.equal(by[ids.D!], undefined, "paid in full is not a receivable");
    assert.equal(by[invE], undefined);
    assert.deepEqual(r.needsSync.map((x) => x.invoiceId), [invE]);
  });

  it("an as-of date before an invoice was issued leaves it out", async () => {
    const r = await recon.receivables(tenantId, owner, { asOf: new Date(Date.now() - 50 * DAY) });
    assert.deepEqual(r.invoices.map((i) => i.invoiceId), [ids.C!], "only C (issued 100 days ago) already existed 50 days ago");
  });

  it("after a refresh the invoice with missing references is PAID and leaves the list; totals are unchanged", async () => {
    await recon.refreshInvoice(tenantId, owner, invE);
    const r = await recon.receivables(tenantId, owner);
    assert.deepEqual(r.needsSync, []);
    assert.equal(r.outstandingMinor, 139925);
    assert.equal(r.invoices.length, 3);
  });

  it("a clinic filter narrows it; another organisation sees nothing; roles outside owner/admin/finance are refused", async () => {
    assert.equal((await recon.receivables(tenantId, owner, { clinicId: "no-such-clinic" })).invoices.length, 0);
    assert.equal((await recon.receivables(tenantId, owner, { clinicId })).invoices.length, 3);
    const foreign = await recon.receivables(otherTenant, { ...owner, tenantId: otherTenant } as JwtUser);
    assert.deepEqual([foreign.invoices.length, foreign.needsSync.length, foreign.outstandingMinor], [0, 0, 0]);
    await assert.rejects(() => recon.receivables(tenantId, desk), /Only owners, admins and finance/);
  });
});
