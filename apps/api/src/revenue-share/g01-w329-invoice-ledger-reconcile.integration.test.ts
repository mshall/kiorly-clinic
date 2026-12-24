/**
 * G01 S05-R056/R057, S15 hand-total reconcile on REAL sources (real Postgres 18, real services, synthetic organisation): invoice lines, revenue ledger and
 * practitioner-statement lines matched through the invoice-line to ledger-entry reference by the pure three-way core.
 *
 * Hand-calculated (cents). Doctor on a 40 % rule. Visit 1: invoice CONS 300.00 + LAB 200.00 = 500.00, balance due 500.00, paid cash 300.50 + card 100.25.
 *   entries 30050 + 10025; per line collected CONS 24045, LAB 16030 (total 40075); outstanding 5955 + 3970 = 9925; PARTIAL.
 *   three-way by line: invoice 30000 / 20000 vs ledger 24045 / 16030 -> two AMOUNT_MISMATCH, invoice-vs-ledger 9925, statement-vs-ledger 0.
 * Visit 2: invoice 500.00 paid in full by one card payment (50000): PAID, reconciled, zero difference.
 * Period (all three collected entries, 30050 + 10025 + 50000 = 90075): statement 90075 = invoice 90075 = ledger 90075, reconciled; the owner dashboard
 *   (moneyPosition) agrees: billed 1000.00 = collected 900.75 + outstanding 99.25.
 * Then: a package sale with no visit (700.00) shows MISSING_IN_INVOICE (NO_VISIT_REFERENCE) and MISSING_IN_STATEMENT; a visit without an invoice (250.00) is
 *   VISIT_HAS_NO_INVOICE; an entry posted outside the money flows on an invoiced visit is NOT_LINKED_YET until refresh; a ledger edit 500.00 -> 480.00 is an
 *   AMOUNT_MISMATCH of 2000 (drift is never hidden) and a refresh books the adjustment so the books agree again.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RevenueStatus, UserRole, Prisma } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { SplitPaymentService } from "../billing/split-payment.service";
import { postRevenue } from "../compliance/post-revenue";
import { moneyPosition } from "../dashboard/money-position";
import { InvoicesService } from "../invoices/invoices.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { InvoiceLedgerReconcileService } from "./g01-w329-invoice-ledger-reconcile.service";
import { RevenueShareService } from "./revenue-share.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const invoices = new InvoicesService(svc, {} as never);
const split = new SplitPaymentService(svc);
const share = new RevenueShareService(svc);
const recon = new InvoiceLedgerReconcileService(svc, share);
const stamp = Date.now();

describe("G01 invoice <-> ledger <-> statement reconcile on real data", () => {
  let tenantId = "", clinicId = "", patientId = "", otherTenant = "";
  let desk: JwtUser, owner: JwtUser, doctor: JwtUser;
  let enc1 = "", enc2 = "", inv1 = "", inv2 = "";
  let fullEntry = "";

  const newEncounter = async () => (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 500, visitFeeCurrency: "EGP" } as never })).id;
  const post = (encounterId: string | null, amount: number, category = "VISIT_FEE", status: RevenueStatus = RevenueStatus.POSTED) =>
    prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, encounterId: encounterId ?? undefined, patientId, category, grossAmount: amount, taxAmount: 0, netAmount: amount, currency: "EGP", status })).then((r) => r.revenueEntryId);

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `W329 recon ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    otherTenant = (await prisma.tenant.create({ data: { name: `W329 recon other ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "W329 recon Branch", nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w329r", timezone: base.timezone, phone: base.phone, email: `w329.recon.${stamp}@example.com`, licenseNumber: `W329R-${stamp}`, defaultCurrency: base.defaultCurrency } as never })).id;
    const mk = async (role: UserRole, t: string) => {
      const u = await prisma.user.create({ data: { tenantId, email: `w329.recon.${t}.${stamp}@example.com`, passwordHash: "x", displayName: `Dr ${t}`, role } });
      return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser;
    };
    desk = await mk(UserRole.RECEPTIONIST, "desk");
    owner = await mk(UserRole.GROUP_ADMIN, "owner");
    doctor = await mk(UserRole.PHYSICIAN, "dr");
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W329R-${stamp}`, firstNameEn: "Recon", lastNameEn: "Fixture", gender: "UNKNOWN", phone: "+201055532903" } })).id;
    await share.createRule(tenantId, owner, { clinicianId: doctor.userId, ruleType: "PERCENT", percent: 40 });

    enc1 = await newEncounter();
    await post(enc1, 500, "VISIT_FEE", RevenueStatus.RECEIVABLE);
    inv1 = (await invoices.create(tenantId, { encounterId: enc1, lines: [{ purpose: "CONS", amountPaid: 300 }, { purpose: "LAB", amountPaid: 200 }] } as never, desk)).id;
    await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId: enc1 }, allocations: [{ method: "CASH", amount: 300.5 }, { method: "CARD", amount: 100.25 }] as never });

    enc2 = await newEncounter();
    await post(enc2, 500, "VISIT_FEE", RevenueStatus.RECEIVABLE);
    inv2 = (await invoices.create(tenantId, { encounterId: enc2, lines: [{ purpose: "FULL", amountPaid: 500 }] } as never, desk)).id;
    await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId: enc2 }, allocations: [{ method: "CARD", amount: 500 }] as never });
    fullEntry = (await prisma.revenueEntry.findFirstOrThrow({ where: { tenantId, encounterId: enc2, status: RevenueStatus.POSTED } })).id;
  });
  after(async () => {
    for (const t of [tenantId, otherTenant]) {
      await prisma.doctorStatement.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("invoice 1 (partial): expected 500.00, collected 400.75, outstanding 99.25, per line 59.55 + 39.70; ledger equals statement", async () => {
    const r = await recon.reconcileInvoice(tenantId, owner, inv1);
    assert.deepEqual([r.collection.totalMinor, r.collection.collectedMinor, r.collection.outstandingMinor, r.collection.state], [50000, 40075, 9925, "PARTIAL"]);
    assert.deepEqual(r.collection.lines.map((l) => [l.purpose, l.collectedMinor, l.outstandingMinor, l.state]), [["CONS", 24045, 5955, "PARTIAL"], ["LAB", 16030, 3970, "PARTIAL"]]);
    assert.deepEqual(r.threeWay.totalsMinor, { statement: 40075, invoice: 50000, ledger: 40075 });
    assert.deepEqual(r.threeWay.netDifferenceMinor, { invoiceVsLedger: 9925, statementVsLedger: 0 });
    assert.deepEqual(r.threeWay.differences.map((d) => d.issues), [["AMOUNT_MISMATCH"], ["AMOUNT_MISMATCH"]]);
    assert.equal(r.entries.length, 2, "drill-down: the two payments");
    assert.deepEqual(r.entries.map((e) => [e.allocatedMinor, e.statementEligible]).sort(), [[10025, true], [30050, true]]);
  });

  it("invoice 2 (paid in full): collected 500.00, outstanding 0, three-way reconciled with zero difference", async () => {
    const r = await recon.reconcileInvoice(tenantId, owner, inv2);
    assert.deepEqual([r.collection.collectedMinor, r.collection.outstandingMinor, r.collection.state], [50000, 0, "PAID"]);
    assert.equal(r.threeWay.reconciled, true);
    assert.deepEqual(r.threeWay.netDifferenceMinor, { invoiceVsLedger: 0, statementVsLedger: 0 });
  });

  it("period view: statement 900.75 = invoice references 900.75 = ledger 900.75, reconciled, nothing netted off", async () => {
    const r = await recon.reconcilePeriod(tenantId, owner);
    assert.deepEqual(r.totalsMinor, { statement: 90075, invoice: 90075, ledger: 90075 });
    assert.deepEqual(r.counts, { statement: 3, invoice: 3, ledger: 3 });
    assert.deepEqual(r.differences, []);
    assert.equal(r.reconciled, true);
    const list = await share.statements(tenantId, owner, r.periodKey);
    const mine = list.statements.find((s) => s.clinicianId === doctor.userId)!;
    assert.equal(Math.round(mine.totals.collectedNet * 100), 90075, "the doctor statement itself says 900.75 collected");
    assert.equal(Math.round(mine.totals.doctorShare * 100), 36030, "40 % of 900.75 = 360.30");
    // the owner dashboard says the same thing by hand: billed 500 + 500 = 1000.00 = collected 900.75 + outstanding 99.25, nothing refunded
    const pos = await moneyPosition(svc, tenantId, { from: new Date(Date.now() - 86_400_000), to: new Date(Date.now() + 86_400_000) });
    assert.deepEqual([pos.billed, pos.collected, pos.outstanding, pos.refunded, pos.balanced], [1000, 900.75, 99.25, 0, true]);
    assert.equal(Math.round(pos.collected * 100), r.totalsMinor.ledger, "dashboard collected = ledger total of the reconcile");
  });

  it("a package sale with no visit, a visit with no invoice and an unlinked entry are each listed with their reason", async () => {
    const pkg = await post(null, 700, "PACKAGE");
    const enc3 = await newEncounter();
    const noInv = await post(enc3, 250);
    const enc4 = await newEncounter();
    const inv4 = (await invoices.create(tenantId, { encounterId: enc4, lines: [{ purpose: "X", amountPaid: 100 }] } as never, desk)).id;
    const unlinked = await post(enc4, 100); // posted outside the payment flows: no hook ran
    const r = await recon.reconcilePeriod(tenantId, owner);
    const d = (id: string) => r.differences.find((x) => x.ref === id)!;
    assert.deepEqual([d(pkg).issues, d(pkg).invoiceMissingReason], [["MISSING_IN_STATEMENT", "MISSING_IN_INVOICE"], "NO_VISIT_REFERENCE"]);
    assert.deepEqual([d(noInv).issues, d(noInv).invoiceMissingReason], [["MISSING_IN_INVOICE"], "VISIT_HAS_NO_INVOICE"]);
    assert.deepEqual([d(unlinked).issues, d(unlinked).invoiceMissingReason], [["MISSING_IN_INVOICE"], "NOT_LINKED_YET"]);
    assert.equal(r.differenceCount, 3);
    assert.equal(r.reconciled, false);
    assert.deepEqual(r.totalsMinor, { statement: 90075 + 25000 + 10000, invoice: 90075, ledger: 90075 + 70000 + 25000 + 10000 });
    // refresh books the missing reference: only the unlinked entry's difference disappears
    const fixed = await recon.refreshInvoice(tenantId, owner, inv4);
    assert.equal(fixed.sync.rowsAppended, 1);
    const after = await recon.reconcilePeriod(tenantId, owner);
    assert.deepEqual(after.differences.map((x) => x.ref).sort(), [noInv, pkg].sort());
    assert.equal((await recon.refreshInvoice(tenantId, owner, inv4)).sync.rowsAppended, 0, "refresh is idempotent");
  });

  it("drift is never hidden: a ledger edit 500.00 -> 480.00 is an AMOUNT_MISMATCH of 20.00 until a refresh books the adjustment", async () => {
    await prisma.revenueEntry.update({ where: { id: fullEntry }, data: { grossAmount: new Prisma.Decimal(480), netAmount: new Prisma.Decimal(480) } });
    const r = await recon.reconcilePeriod(tenantId, owner);
    const d = r.differences.find((x) => x.ref === fullEntry)!;
    assert.deepEqual([d.issues, d.invoiceMinor, d.ledgerMinor, d.statementMinor], [["AMOUNT_MISMATCH"], 50000, 48000, 48000]);
    await recon.refreshInvoice(tenantId, owner, inv2);
    const fixed = await recon.reconcilePeriod(tenantId, owner);
    assert.equal(fixed.differences.find((x) => x.ref === fullEntry), undefined);
    const inv = await recon.reconcileInvoice(tenantId, owner, inv2);
    assert.deepEqual([inv.collection.collectedMinor, inv.collection.outstandingMinor, inv.collection.state], [48000, 2000, "PARTIAL"]);
  });

  it("only owners, admins and finance reconcile; another organisation's invoice is the same NotFound as a missing one", async () => {
    await assert.rejects(() => recon.reconcilePeriod(tenantId, desk), /Only owners, admins and finance/);
    await assert.rejects(() => recon.reconcileInvoice(tenantId, doctor, inv1), /Only owners, admins and finance/);
    await assert.rejects(() => recon.refreshInvoice(tenantId, desk, inv1), /Only owners, admins and finance/);
    const foreignOwner = { ...owner, tenantId: otherTenant } as JwtUser;
    await assert.rejects(() => recon.reconcileInvoice(otherTenant, foreignOwner, inv1), /Invoice not found/);
    await assert.rejects(() => recon.refreshInvoice(otherTenant, foreignOwner, inv1), /Invoice not found/);
    const p = await recon.reconcilePeriod(otherTenant, foreignOwner);
    assert.deepEqual([p.counts.ledger, p.counts.invoice, p.differences.length], [0, 0, 0]);
  });
});
