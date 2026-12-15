import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RevenueStatus, UserRole } from "@prisma/client";
import { DateTime } from "luxon";
import type { JwtUser } from "../auth/jwt-user";
import type { AuditService } from "../audit/audit.service";
import type { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { postRevenue } from "../compliance/post-revenue";
import { OpsDepthDailyCloseService } from "../ops-depth/ops-depth-daily-close.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { PatientMoneyService } from "./patient-money.service";
import { SplitPaymentService } from "./split-payment.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
let flagOn = false;
const flags = { isEnabled: async () => flagOn } as unknown as FeatureFlagsService;
const split = new SplitPaymentService(svc, flags);
const code = (c: string) => (e: { response?: { code?: string } }) => e.response?.code === c;

describe("V5 FIN-05 overpayment policy wired into payment recording", () => {
  const stamp = Date.now();
  let tenantId: string;
  let clinicId: string;
  let patientId: string;
  let doctorId: string;
  let desk: JwtUser;
  let finance: JwtUser;
  let finance2: JwtUser;

  const user = (id: string, email: string, role: UserRole) => ({ userId: id, tenantId, email, role, additionalRoles: [] }) as unknown as JwtUser;

  async function encounterWithBalance(balance: number, currency = "EGP") {
    const enc = await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: doctorId, visitType: "CONSULTATION" } });
    await prisma.$transaction((tx) =>
      postRevenue(tx, {
        tenantId,
        clinicId,
        patientId,
        encounterId: enc.id,
        category: "VISIT_FEE",
        description: "Visit fee balance due",
        grossAmount: balance,
        taxAmount: 0,
        netAmount: balance,
        currency,
        status: RevenueStatus.RECEIVABLE,
      }),
    );
    return enc.id;
  }
  const setPolicy = (p: string) => prisma.clinic.update({ where: { id: clinicId }, data: { overpaymentPolicy: p } });
  const posted = (encounterId: string) => prisma.revenueEntry.findMany({ where: { tenantId, encounterId, category: "VISIT_FEE", status: RevenueStatus.POSTED } });
  const receivable = (encounterId: string) => prisma.revenueEntry.findMany({ where: { tenantId, encounterId, category: "VISIT_FEE", status: RevenueStatus.RECEIVABLE } });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `FIN05 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (
      await prisma.clinic.create({
        data: {
          tenantId,
          nameEn: `FIN05 Branch ${stamp}`,
          nameAr: "فرع",
          country: base.country,
          city: base.city,
          addressEn: "Street",
          addressAr: "شارع",
          locationUrl: "https://maps.example/fin05",
          timezone: base.timezone,
          phone: base.phone,
          email: `fin05.${stamp}@example.com`,
          licenseNumber: `FIN05-${stamp}`,
          defaultCurrency: base.defaultCurrency,
        },
      })
    ).id;
    const mk = (email: string, role: UserRole) => prisma.user.create({ data: { tenantId, email: `${email}.${stamp}@example.com`, passwordHash: "x", displayName: email, role } });
    const d = await mk("fin05.desk", UserRole.RECEPTIONIST);
    const f = await mk("fin05.fin", UserRole.FINANCE_OFFICER);
    const f2 = await mk("fin05.fin2", UserRole.FINANCE_OFFICER);
    desk = user(d.id, d.email, UserRole.RECEPTIONIST);
    finance = user(f.id, f.email, UserRole.FINANCE_OFFICER);
    finance2 = user(f2.id, f2.email, UserRole.FINANCE_OFFICER);
    doctorId = (await mk("fin05.dr", UserRole.PHYSICIAN)).id;
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `FIN05-${stamp}`, firstNameEn: "Over", lastNameEn: "Pay", gender: "UNKNOWN", phone: "+201055506005" } })).id;
  });

  after(async () => {
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("flag OFF: a stored CREDIT policy is ignored and 600 vs 500 is refused with the legacy code", async () => {
    flagOn = false;
    await setPolicy("CREDIT_ON_ACCOUNT");
    const encounterId = await encounterWithBalance(500);
    await assert.rejects(split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: [{ method: "CASH", amount: 600 }] }), code("VISIT_BALANCE_EXCEEDED"));
    assert.equal((await receivable(encounterId)).length, 1);
    assert.equal(await prisma.billingOverpayment.count({ where: { tenantId } }), 0);
  });

  it("flag ON + REJECT: refused with OVERPAYMENT_PREVENTED and nothing is recorded (rollback)", async () => {
    flagOn = true;
    await setPolicy("REJECT");
    const encounterId = await encounterWithBalance(500);
    const before = await prisma.billingPayment.count({ where: { tenantId } });
    await assert.rejects(split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: [{ method: "CASH", amount: 600 }] }), code("OVERPAYMENT_PREVENTED"));
    assert.equal(await prisma.billingPayment.count({ where: { tenantId } }), before);
    assert.equal((await posted(encounterId)).length, 0);
    const rec = await receivable(encounterId);
    assert.equal(rec.length, 1);
    assert.equal(Number(rec[0]!.netAmount), 500);
  });

  it("CREDIT_ON_ACCOUNT: 600 vs 500 applies 500 as revenue, holds 100 as credit, receipt and daily close show the split", async () => {
    flagOn = true;
    await setPolicy("CREDIT_ON_ACCOUNT");
    const encounterId = await encounterWithBalance(500);
    const r = await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: [{ method: "CASH", amount: 600 }] });
    assert.equal(r.total, 600);
    assert.equal(r.remainingBalance, 0);
    const res = r as unknown as { appliedAmount: number; excessAmount: number; overpayment: { policy: string; status: string } };
    assert.equal(res.appliedAmount, 500);
    assert.equal(res.excessAmount, 100);
    assert.equal(res.overpayment.policy, "CREDIT_ON_ACCOUNT");
    const rows = await posted(encounterId);
    assert.equal(rows.reduce((s, x) => s + Number(x.grossAmount), 0), 500);
    assert.equal((await receivable(encounterId)).length, 0);
    const receipt = await split.receipt(tenantId, desk, r.paymentId);
    assert.deepEqual([receipt.receivedAmount, receipt.appliedAmount, receipt.excessAmount, receipt.excessTreatment, receipt.currency], [600, 500, 100, "CREDIT_ON_ACCOUNT", "EGP"]);
    assert.equal(receipt.allocations[0]!.amount, 600, "the drawer still counts all cash received");
    const bal = await new PatientMoneyService(svc).patientBalances(tenantId, desk, patientId);
    assert.equal(bal.overpayments.EGP?.creditOnAccount, 100);
    const close = new OpsDepthDailyCloseService(svc, flags, { recordEvent: async () => undefined } as unknown as AuditService);
    const tz = (await prisma.clinic.findUniqueOrThrow({ where: { id: clinicId }, select: { timezone: true } })).timezone || "Africa/Cairo";
    const today = DateTime.now().setZone(tz).toFormat("yyyy-MM-dd");
    const prev = await close.preview(finance, clinicId, today);
    assert.equal(prev.overpayments.EGP?.creditOnAccountMinor, 10000);
    assert.equal(prev.overpayments.EGP?.refundPendingMinor, 0);
  });

  it("REFUND_PENDING with a split payment: revenue only for the applied part; cash split stays whole for the drawer", async () => {
    flagOn = true;
    await setPolicy("REFUND_PENDING");
    const encounterId = await encounterWithBalance(500);
    const r = await split.record(tenantId, desk, {
      clinicId,
      patientId,
      target: { kind: "VISIT", encounterId },
      allocations: [
        { method: "CASH", amount: 400 },
        { method: "CARD", amount: 200 },
      ],
    });
    assert.equal(r.total, 600);
    assert.deepEqual((await posted(encounterId)).map((x) => Number(x.grossAmount)).sort(), [100, 400]);
    const allocs = await prisma.billingPaymentAllocation.findMany({ where: { paymentId: r.paymentId }, orderBy: { amount: "asc" } });
    assert.deepEqual(allocs.map((a) => Number(a.amount)), [200, 400]);
    const o = await prisma.billingOverpayment.findUniqueOrThrow({ where: { paymentId: r.paymentId } });
    assert.deepEqual([o.policy, o.status, Number(o.excessAmount), Number(o.appliedAmount)], ["REFUND_PENDING", "OPEN", 100, 500]);
  });

  it("an allocation that is entirely excess is kept as cash received with no revenue row", async () => {
    flagOn = true;
    await setPolicy("CREDIT_ON_ACCOUNT");
    const encounterId = await encounterWithBalance(100);
    const r = await split.record(tenantId, desk, {
      clinicId,
      patientId,
      target: { kind: "VISIT", encounterId },
      allocations: [
        { method: "CASH", amount: 100 },
        { method: "CARD", amount: 50 },
      ],
    });
    const allocs = await prisma.billingPaymentAllocation.findMany({ where: { paymentId: r.paymentId }, orderBy: { amount: "asc" } });
    assert.deepEqual(allocs.map((a) => [Number(a.amount), a.revenueEntryId === null]), [[50, true], [100, false]]);
  });

  it("idempotent: the same key replays the first result and holds the excess once", async () => {
    flagOn = true;
    await setPolicy("CREDIT_ON_ACCOUNT");
    const encounterId = await encounterWithBalance(500);
    const body = { clinicId, patientId, target: { kind: "VISIT" as const, encounterId }, allocations: [{ method: "CASH", amount: 650 }] };
    const a = await split.record(tenantId, desk, body, `fin05-idem-${stamp}`);
    const b = (await split.record(tenantId, desk, body, `fin05-idem-${stamp}`)) as typeof a & { idempotentReplay?: boolean };
    assert.equal(b.paymentId, a.paymentId);
    assert.equal(b.idempotentReplay, true);
    assert.equal(await prisma.billingOverpayment.count({ where: { paymentId: a.paymentId } }), 1);
    assert.equal((await posted(encounterId)).reduce((s, x) => s + Number(x.grossAmount), 0), 500);
  });

  it("per currency: EGP and AED excess are held and reported separately; an unsupported currency is refused", async () => {
    flagOn = true;
    await setPolicy("CREDIT_ON_ACCOUNT");
    const egp = await encounterWithBalance(500, "EGP");
    const aed = await encounterWithBalance(300, "AED");
    await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId: egp }, allocations: [{ method: "CASH", amount: 510 }] });
    await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId: aed }, allocations: [{ method: "CASH", amount: 330 }] });
    const sar = await encounterWithBalance(300, "SAR");
    await assert.rejects(split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId: sar }, allocations: [{ method: "CASH", amount: 330 }] }), code("OVERPAYMENT_CURRENCY_UNSUPPORTED"));
    assert.equal((await receivable(sar)).length, 1, "rolled back");
    const open = await split.overpaymentBalances(tenantId, desk, { clinicId, patientId });
    assert.ok((open.byCurrency.EGP?.creditOnAccount ?? 0) >= 10);
    assert.equal(open.byCurrency.AED?.creditOnAccount, 30);
    assert.equal(open.byCurrency.SAR, undefined);
  });

  it("a service payment has no balance, so it is never an overpayment", async () => {
    flagOn = true;
    await setPolicy("REJECT");
    const r = await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "SERVICE", description: "Dressing" }, allocations: [{ method: "CASH", amount: 75 }] });
    assert.equal(await prisma.billingOverpayment.count({ where: { paymentId: r.paymentId } }), 0);
  });

  it("resolution: desk cannot approve, the taker cannot approve their own, a second approver can, replay is idempotent, a different action conflicts", async () => {
    flagOn = true;
    await setPolicy("REFUND_PENDING");
    const encounterId = await encounterWithBalance(500);
    const r = await split.record(tenantId, finance, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: [{ method: "CASH", amount: 560 }] });
    const o = await prisma.billingOverpayment.findUniqueOrThrow({ where: { paymentId: r.paymentId } });
    await assert.rejects(split.resolveOverpayment(tenantId, desk, o.id, { action: "REFUND" }), code("APPROVER_NOT_AUTHORISED"));
    await assert.rejects(split.resolveOverpayment(tenantId, finance, o.id, { action: "REFUND" }), code("DISTINCT_APPROVER_REQUIRED"));
    await assert.rejects(split.resolveOverpayment(tenantId, finance2, o.id, { action: "BOGUS" as "REFUND" }), code("ACTION_INVALID"));
    const done = await split.resolveOverpayment(tenantId, finance2, o.id, { action: "REFUND" });
    assert.deepEqual([done.status, done.resolution, done.replay], ["RESOLVED", "REFUND", false]);
    const again = await split.resolveOverpayment(tenantId, finance2, o.id, { action: "REFUND" });
    assert.equal(again.replay, true);
    await assert.rejects(split.resolveOverpayment(tenantId, finance2, o.id, { action: "APPLY" }), code("ALREADY_RESOLVED_DIFFERENTLY"));
    assert.equal(await prisma.auditLog.count({ where: { tenantId, action: "OVERPAYMENT_RESOLVED", resourceId: o.id } }), 1);
    const receipt = await split.receipt(tenantId, desk, r.paymentId);
    assert.equal(receipt.overpaymentStatus, "RESOLVED");
  });

  it("policy admin: needs the flag and a finance approver; the change is audited; reads show stored vs effective", async () => {
    flagOn = false;
    await assert.rejects(split.setOverpaymentPolicy(tenantId, finance, { clinicId, policy: "CREDIT_ON_ACCOUNT" }), code("FEATURE_DISABLED"));
    flagOn = true;
    await assert.rejects(split.setOverpaymentPolicy(tenantId, desk, { clinicId, policy: "CREDIT_ON_ACCOUNT" }), code("APPROVER_NOT_AUTHORISED"));
    await assert.rejects(split.setOverpaymentPolicy(tenantId, finance, { clinicId, policy: "KEEP_IT" }), code("POLICY_INVALID"));
    await split.setOverpaymentPolicy(tenantId, finance, { clinicId, policy: "REFUND_PENDING" });
    assert.equal((await split.getOverpaymentPolicy(tenantId, desk, clinicId)).effective, "REFUND_PENDING");
    flagOn = false;
    const off = await split.getOverpaymentPolicy(tenantId, desk, clinicId);
    assert.deepEqual([off.stored, off.effective], ["REFUND_PENDING", "REJECT"]);
    assert.ok(await prisma.auditLog.findFirst({ where: { tenantId, action: "OVERPAYMENT_POLICY_SET" } }));
  });
});
