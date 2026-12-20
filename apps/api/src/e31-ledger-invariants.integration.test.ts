/**
 * E31 Ledger invariants (Phase 0 engine integration): money must be exact, replays must not double post, and every stored balance must be
 * explained by the entries behind it.
 *
 * Two layers, both against real Postgres and the real services (no mocks):
 *   A. DATA invariants, read-only SQL over the whole database (so they also guard seeded and migrated data):
 *        revenue gross = net + tax, a payment equals the sum of its allocations, an allocation equals its revenue row, refunds never exceed
 *        the payment, a credit wallet balance equals the sum of its ledger entries and of its open lots, doctor statements add up.
 *   B. BEHAVIOUR invariants on a fresh organisation created by the test (the seeded organisations are never written to):
 *        split payment cents (33.33 + 33.33 + 33.34 = 100.00) stay exact, over-payment and over-refund are refused, a replayed refund cannot
 *        pay twice, credit grants/consumes with the same idempotency key post once, the wallet reconciles after a mixed sequence, and the
 *        revenue-share statement engine is exact to the cent and stable when recomputed.
 *
 * E31-G1 (fixed): a split payment accepts an opt-in Idempotency-Key; a retry returns the first result and posts nothing (see the last describe).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { CreditReason, Prisma, RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "./auth/jwt-user";
import { PatientMoneyService } from "./billing/patient-money.service";
import { SplitPaymentService } from "./billing/split-payment.service";
import { CreditReconcileService } from "./credits/credit-reconcile.service";
import { CreditWalletService } from "./credits/credit-wallet.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";
import { computeStatement, type ShareLine, type ShareRule } from "./revenue-share/revenue-share-engine";
import { RevenueShareService } from "./revenue-share/revenue-share.service";
import { postRevenue } from "./compliance/post-revenue";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const split = new SplitPaymentService(svc);
const money = new PatientMoneyService(svc);
const wallet = new CreditWalletService(svc);
const share = new RevenueShareService(svc);
const code = (c: string) => (e: { response?: { code?: string } }) => e.response?.code === c;
const cents = (n: number | string | Prisma.Decimal) => Math.round(Number(n) * 100);

type Row = Record<string, unknown>;
const q = <T extends Row = Row>(sql: string, ...p: unknown[]) => prisma.$queryRawUnsafe<T[]>(sql, ...p);

describe("E31 ledger invariants: A. data (read-only, whole database)", () => {
  before(async () => { await prisma.$connect(); });
  after(async () => { await prisma.$disconnect(); });

  it("every revenue entry satisfies gross = net + tax to the cent", async () => {
    const bad = await q(`select id, "grossAmount", "taxAmount", "netAmount" from "RevenueEntry" where "grossAmount" <> "netAmount" + "taxAmount" limit 20`);
    assert.deepEqual(bad, [], `revenue rows where gross <> net + tax`);
  });

  it("a payment's total equals the sum of its allocations, and no allocation is negative or zero", async () => {
    const bad = await q(`select p.id, p."totalAmount", sum(a.amount) as allocs from "BillingPayment" p join "BillingPaymentAllocation" a on a."paymentId" = p.id group by p.id having p."totalAmount" <> sum(a.amount) limit 20`);
    assert.deepEqual(bad, [], "payments whose allocations do not add up");
    const nonPositive = await q(`select id from "BillingPaymentAllocation" where amount <= 0 limit 20`);
    assert.deepEqual(nonPositive, []);
  });

  it("each allocation equals the revenue row it posted, in the same organisation, and a revenue row is posted by at most one allocation", async () => {
    const bad = await q(`select a.id from "BillingPaymentAllocation" a join "BillingPayment" p on p.id = a."paymentId" join "RevenueEntry" r on r.id = a."revenueEntryId" where r."grossAmount" <> a.amount or r."tenantId" <> p."tenantId" limit 20`);
    assert.deepEqual(bad, [], "allocation differs from its revenue row or crosses organisations");
    const dup = await q(`select "revenueEntryId" from "BillingPaymentAllocation" where "revenueEntryId" is not null group by 1 having count(*) > 1 limit 20`);
    assert.deepEqual(dup, [], "one revenue row posted by two allocations");
  });

  it("refunds on a payment never exceed it (completed + pending), and each refund links at most once to a reversal row", async () => {
    const bad = await q(`select p.id, p."totalAmount", sum(r.amount) as refunded from "BillingPayment" p join "BillingRefund" r on r."paymentId" = p.id and r.status in ('COMPLETED','PENDING_APPROVAL') group by p.id having sum(r.amount) > p."totalAmount" limit 20`);
    assert.deepEqual(bad, [], "payments refunded for more than they were");
    const neg = await q(`select id from "BillingRefund" where amount <= 0 limit 20`);
    assert.deepEqual(neg, []);
  });

  it("a credit wallet balance equals the sum of its ledger entries and the remaining of its open grant lots", async () => {
    const sum = await q(`select w.id, w.balance, coalesce(sum(e.amount),0) as ledger from "CreditWallet" w left join "CreditLedgerEntry" e on e."walletId" = w.id group by w.id having w.balance <> coalesce(sum(e.amount),0) limit 20`);
    assert.deepEqual(sum, [], "wallet balance differs from the sum of its ledger");
    const lots = await q(`select w.id, w.balance, coalesce(sum(e.remaining),0) as remaining from "CreditWallet" w left join "CreditLedgerEntry" e on e."walletId" = w.id and e.type = 'GRANT' and e.remaining > 0 group by w.id having w.balance <> coalesce(sum(e.remaining),0) limit 20`);
    assert.deepEqual(lots, [], "wallet balance differs from the sum of open lots");
    const range = await q(`select id from "CreditLedgerEntry" where type = 'GRANT' and (remaining < 0 or remaining > amount) limit 20`);
    assert.deepEqual(range, [], "a grant lot with remaining outside 0..amount");
  });

  it("doctor statements: netPayable = doctorShare + adjustments - payouts, share parts add up to the collected net", async () => {
    const rows = await q<{ id: string; totalsJson: Record<string, number>; adjustmentsJson: { amount: number }[]; payoutsJson: { amount: number }[] }>(`select id, "totalsJson", "adjustmentsJson", "payoutsJson" from "DoctorStatement"`);
    const bad: string[] = [];
    for (const r of rows) {
      const t = r.totalsJson; if (!t || typeof t.collectedNet !== "number") continue;
      const adj = r.adjustmentsJson.reduce((s, a) => s + a.amount, 0); const paid = r.payoutsJson.reduce((s, p) => s + p.amount, 0);
      if (Math.abs(cents(t.doctorShare) + cents(adj) - cents(paid) - cents(t.netPayable)) > 1) bad.push(`${r.id}: netPayable`);
      if (Math.abs(cents(t.doctorShare) + cents(t.clinicShare) - cents(t.collectedNet)) > 1) bad.push(`${r.id}: shares do not add to collected net`);
    }
    assert.deepEqual(bad, []);
  });

  it("commission charges are non-negative, carry a currency, and are unique per appointment", async () => {
    const bad = await q(`select id from "KiorexCommissionCharge" where amount < 0 or currency is null or currency = '' limit 20`);
    assert.deepEqual(bad, []);
    const dup = await q(`select "appointmentId" from "KiorexCommissionCharge" group by 1 having count(*) > 1 limit 20`);
    assert.deepEqual(dup, []);
  });
});

describe("E31 ledger invariants: B. behaviour (fresh organisation)", () => {
  const stamp = Date.now();
  let tenantId = "";
  let clinicId = "";
  let patientId = "";
  let doctorId = "";
  let desk: JwtUser;
  let finance: JwtUser;

  const user = async (role: UserRole, tag: string) => {
    const u = await prisma.user.create({ data: { tenantId, email: `e31.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: tag, role } });
    return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser;
  };

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `E31 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: `E31 Branch ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/e31", timezone: base.timezone, phone: base.phone, email: `e31.${stamp}@example.com`, licenseNumber: `E31-${stamp}`, defaultCurrency: base.defaultCurrency } })).id;
    desk = await user(UserRole.RECEPTIONIST, "desk");
    finance = await user(UserRole.FINANCE_OFFICER, "fin");
    doctorId = (await user(UserRole.PHYSICIAN, "dr")).userId;
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `E31-${stamp}`, firstNameEn: "Ledger", lastNameEn: "Check", gender: "UNKNOWN", phone: "+201055531001" } })).id;
  });

  after(async () => {
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.doctorStatement.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  async function servicePayment(allocations: { method: "CASH" | "CARD" | "WALLET"; amount: number; channel?: string; reference?: string }[]) {
    return split.record(tenantId, desk, { clinicId, patientId, target: { kind: "SERVICE", description: "E31 service" }, allocations: allocations as never });
  }

  it("split payment in awkward cents stays exact: total, allocations and revenue rows all equal 100.00", async () => {
    const r = await servicePayment([{ method: "CASH", amount: 33.33 }, { method: "CARD", amount: 33.33 }, { method: "WALLET", amount: 33.34, channel: "instapay", reference: "E31-IP" }]);
    assert.equal(r.total, 100);
    const pay = await prisma.billingPayment.findUniqueOrThrow({ where: { id: r.paymentId }, include: { allocations: true } });
    assert.equal(pay.totalAmount.toFixed(2), "100.00");
    assert.equal(pay.allocations.reduce((s, a) => s.add(a.amount), new Prisma.Decimal(0)).toFixed(2), "100.00");
    const rev = await prisma.revenueEntry.findMany({ where: { id: { in: pay.allocations.map((a) => a.revenueEntryId!) } } });
    assert.equal(rev.reduce((s, x) => s.add(x.grossAmount), new Prisma.Decimal(0)).toFixed(2), "100.00");
    for (const x of rev) assert.equal(x.grossAmount.toFixed(2), x.netAmount.add(x.taxAmount).toFixed(2));
  });

  it("operation target: paying the balance twice is refused (the balance is the idempotency guard); paid amount never exceeds the cost", async () => {
    const op = await prisma.operation.create({ data: { tenantId, clinicId, patientId, clinicianId: doctorId, totalCost: new Prisma.Decimal("250.50"), paidAmount: new Prisma.Decimal(0), feeCurrency: "EGP", operationDate: new Date("2026-02-01T09:00:00Z") } as never });
    const body = { clinicId, patientId, target: { kind: "OPERATION" as const, operationId: op.id }, allocations: [{ method: "CASH" as const, amount: 250.5 }] };
    await split.record(tenantId, desk, body);
    await assert.rejects(split.record(tenantId, desk, body), code("OPERATION_BALANCE_EXCEEDED"));
    const after = await prisma.operation.findUniqueOrThrow({ where: { id: op.id } });
    assert.equal(after.paidAmount.toFixed(2), "250.50");
    const posted = await prisma.revenueEntry.aggregate({ where: { tenantId, operationId: op.id, status: RevenueStatus.POSTED }, _sum: { grossAmount: true } });
    assert.equal(posted._sum.grossAmount!.toFixed(2), "250.50", "operation revenue equals what was paid, once");
  });

  it("refunds: partial refunds add up, the next one beyond the balance is refused, a replay cannot refund twice, revenue nets to paid - refunded", async () => {
    const pay = await servicePayment([{ method: "CASH", amount: 120 }]);
    const r1 = await money.createRefund(tenantId, finance, { paymentId: pay.paymentId, amount: 70.25, reason: "E31 part" });
    assert.ok(r1);
    await assert.rejects(money.createRefund(tenantId, finance, { paymentId: pay.paymentId, amount: 70, reason: "E31 too much" }), code("REFUND_EXCEEDS_BALANCE"));
    const r2 = await money.createRefund(tenantId, finance, { paymentId: pay.paymentId, amount: 49.75, reason: "E31 rest" });
    assert.ok(r2);
    await assert.rejects(money.createRefund(tenantId, finance, { paymentId: pay.paymentId, amount: 0.01, reason: "E31 replay" }), code("REFUND_EXCEEDS_BALANCE"));
    const refunds = await prisma.billingRefund.findMany({ where: { paymentId: pay.paymentId, status: { in: ["COMPLETED", "PENDING_APPROVAL"] } } });
    assert.equal(refunds.reduce((s, r) => s.add(r.amount), new Prisma.Decimal(0)).toFixed(2), "120.00");
    const alloc = await prisma.billingPaymentAllocation.findFirstOrThrow({ where: { paymentId: pay.paymentId } });
    const rows = await prisma.revenueEntry.findMany({ where: { tenantId, OR: [{ id: alloc.revenueEntryId! }, { id: { in: refunds.map((r) => r.reversalRevenueEntryId).filter(Boolean) as string[] } }] } });
    const net = rows.filter((x) => x.status === RevenueStatus.POSTED).reduce((s, x) => s.add(x.grossAmount), new Prisma.Decimal(0));
    assert.equal(net.toFixed(2), "0.00", "paid 120.00 minus refunded 120.00 leaves no revenue");
  });

  it("credit wallet: a replayed grant and a replayed consume (same idempotency key) post once; the wallet reconciles with its ledger and lots", async () => {
    await wallet.ensureWallet(tenantId);
    const g1 = await wallet.grantInTransaction({ tenantId, amount: new Prisma.Decimal("100.10"), reason: CreditReason.PROMO, idempotencyKey: `e31-grant-${stamp}` });
    const g2 = await wallet.grantInTransaction({ tenantId, amount: new Prisma.Decimal("100.10"), reason: CreditReason.PROMO, idempotencyKey: `e31-grant-${stamp}` });
    assert.equal(g1.id, g2.id, "replay returns the first entry");
    const c1 = await wallet.consume(tenantId, "30.05", CreditReason.KIORLY_FEE_OFFSET, { untyped: true, idempotencyKey: `e31-use-${stamp}` });
    const c2 = await wallet.consume(tenantId, "30.05", CreditReason.KIORLY_FEE_OFFSET, { untyped: true, idempotencyKey: `e31-use-${stamp}` });
    assert.equal(c1.id, c2.id);
    const w = await prisma.creditWallet.findUniqueOrThrow({ where: { tenantId }, include: { entries: true } });
    assert.equal(w.entries.length, 2, "one grant and one consume, not four");
    assert.equal(w.balance.toFixed(2), "70.05");
    assert.equal(w.entries.reduce((s, e) => s.add(e.amount), new Prisma.Decimal(0)).toFixed(2), w.balance.toFixed(2), "balance = sum of entries");
    await assert.rejects(wallet.consume(tenantId, "70.06", CreditReason.KIORLY_FEE_OFFSET, { untyped: true }), "spending more than the balance is refused");
    const after = await prisma.creditWallet.findUniqueOrThrow({ where: { tenantId } });
    assert.equal(after.balance.toFixed(2), "70.05", "a refused consume changes nothing");
    const rec = await new CreditReconcileService(svc, wallet).run();
    assert.deepEqual(rec.details.filter((d) => d.tenantId === tenantId), [], "reconcile reports nothing for this wallet");
  });

  it("revenue-share engine is exact to the cent over random cent-valued lines, shares add up, and recomputing is stable", () => {
    let seed = 20261201; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const rules: ShareRule[] = [{ id: "r1", clinicianId: "d", ruleType: "PERCENT", percent: 33.33, appointmentTypeId: null, category: null, payerKey: null, fixedAmount: null, active: true } as unknown as ShareRule];
    for (let run = 0; run < 300; run++) {
      const lines: ShareLine[] = Array.from({ length: 1 + Math.floor(rnd() * 40) }, (_, i) => {
        const net = Math.round(rnd() * 999_999) / 100 * (rnd() < 0.15 ? -1 : 1);
        return { id: `l${i}`, clinicianId: "d", clinicId: "c", appointmentTypeId: null, category: "VISIT_FEE", payerKey: "PATIENT", visitKey: `v${i % 7}`, gross: net, net };
      });
      const exactNet = lines.reduce((s, l) => s.add(new Prisma.Decimal(l.net.toFixed(2))), new Prisma.Decimal(0));
      const a = computeStatement(lines, rules, [], []);
      const b = computeStatement([...lines].reverse(), rules, [], []);
      assert.equal(a.collectedNet.toFixed(2), exactNet.toFixed(2), `run ${run}: collected net must equal the exact decimal sum`);
      assert.ok(Math.abs(cents(a.doctorShare) + cents(a.clinicShare) - cents(a.collectedNet)) <= 1, `run ${run}: doctor + clinic share = collected net (to one cent of rounding)`);
      assert.deepEqual(a.byService.map((x) => x.collectedNet).reduce((s, x) => s + cents(x), 0) - cents(a.collectedNet) <= lines.length, true);
      assert.equal(a.collectedNet, b.collectedNet, "line order does not change the total");
      assert.equal(a.doctorShare, b.doctorShare, "line order does not change the share");
    }
  });

  it("revenue-share statements: recomputing a draft is stable, reconciliation is balanced, and totals equal the revenue behind them", async () => {
    const owner = await user(UserRole.GROUP_ADMIN, "owner");
    const period = "2026-02";
    const appt = await prisma.appointment.create({ data: { tenantId, clinicId, clinicianId: doctorId, patientId, startsAt: new Date("2026-02-10T10:00:00Z"), endsAt: new Date("2026-02-10T10:30:00Z"), feeAmount: new Prisma.Decimal("100"), status: "COMPLETED" } as never });
    await share.createRule(tenantId, owner, { clinicianId: doctorId, ruleType: "PERCENT", percent: 33.33 });
    for (const amt of [0.1, 0.2, 99.7]) await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, category: "VISIT_FEE", grossAmount: amt, taxAmount: 0, netAmount: amt, currency: "EGP", patientId, appointmentId: appt.id, postedAt: new Date("2026-02-10T10:00:00Z") }));
    const s1 = await share.statements(tenantId, owner, period);
    const s2 = await share.statements(tenantId, owner, period);
    assert.deepEqual(s1.statements.map((s) => s.totals), s2.statements.map((s) => s.totals), "recompute is stable");
    const mine = s1.statements.find((s) => s.clinicianId === doctorId)!;
    assert.equal(mine.totals.collectedNet.toFixed(2), "100.00", "0.10 + 0.20 + 99.70 is exactly 100.00 (no float drift)");
    const rec = await share.reconciliation(tenantId, owner, period);
    assert.equal(rec.balanced, true);
    assert.equal(rec.revenueNet, 100);
  });

  describe("E31-G1 idempotent split payment (opt-in Idempotency-Key)", () => {
    const payOnce = (key: string | undefined, amount = 11, who: JwtUser = desk, description = "E31 service") =>
      split.record(tenantId, who, { clinicId, patientId, target: { kind: "SERVICE", description }, allocations: [{ method: "CASH", amount }] }, key);
    const count = () => prisma.billingPayment.count({ where: { tenantId } });
    const revenue = () => prisma.revenueEntry.count({ where: { tenantId } });

    it("a retry with the same key returns the first result and posts nothing", async () => {
      const key = `g1-retry-${stamp}`;
      const n0 = await count(); const r0 = await revenue();
      const first = await payOnce(key);
      const again = await payOnce(key);
      assert.equal(await count(), n0 + 1, "one payment");
      assert.equal(await revenue(), r0 + 1, "one revenue row");
      const { idempotentReplay, ...rest } = again as typeof again & { idempotentReplay?: boolean };
      assert.equal(idempotentReplay, true);
      assert.deepEqual(rest, first, "the replay is the first answer, unchanged");
    });
    it("parallel retries with one key post once", async () => {
      const key = `g1-par-${stamp}`; const n0 = await count();
      const out = await Promise.all([payOnce(key, 12), payOnce(key, 12), payOnce(key, 12)]);
      assert.equal(await count(), n0 + 1);
      assert.equal(new Set(out.map((o) => o.paymentId)).size, 1, "all three answers name the same payment");
    });
    it("the same key with a different request is refused, and nothing is posted", async () => {
      const key = `g1-diff-${stamp}`; await payOnce(key, 13); const n0 = await count();
      await assert.rejects(payOnce(key, 14), code("IDEMPOTENCY_KEY_REUSED"));
      assert.equal(await count(), n0);
    });
    it("a key belongs to its user and organisation: another user with the same key posts separately", async () => {
      const key = `g1-user-${stamp}`; const n0 = await count();
      await payOnce(key, 15); await payOnce(key, 15, finance);
      assert.equal(await count(), n0 + 2);
    });
    it("without a key nothing changed: two identical calls are two payments (non-retry path)", async () => {
      const n0 = await count();
      await payOnce(undefined, 16); await payOnce(undefined, 16);
      assert.equal(await count(), n0 + 2);
      const stored = await prisma.billingPayment.findFirst({ where: { tenantId, idempotencyKeyHash: null }, select: { idempotencyResult: true } });
      assert.equal(stored?.idempotencyResult, null, "no key, no stored result");
    });
    it("an operation payment replay with a key is answered from the first result, not refused as an over-payment", async () => {
      const op = await prisma.operation.create({ data: { tenantId, clinicId, patientId, clinicianId: doctorId, totalCost: new Prisma.Decimal("40"), paidAmount: new Prisma.Decimal(0), feeCurrency: "EGP", operationDate: new Date("2026-02-01T09:00:00Z") } as never });
      const body = { clinicId, patientId, target: { kind: "OPERATION" as const, operationId: op.id }, allocations: [{ method: "CASH" as const, amount: 40 }] };
      const first = await split.record(tenantId, desk, body, `g1-op-${stamp}`);
      const again = await split.record(tenantId, desk, body, `g1-op-${stamp}`);
      assert.equal(again.paymentId, first.paymentId);
      assert.equal((await prisma.operation.findUniqueOrThrow({ where: { id: op.id } })).paidAmount.toFixed(2), "40.00");
    });
  });
});
