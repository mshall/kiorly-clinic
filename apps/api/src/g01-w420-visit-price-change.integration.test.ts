/**
 * G01 S15 leakage case "changed paid visit price" driven through the REAL visit-fee amend function (`upsertEncounterVisitFeeRevenue`, the function the
 * encounter update calls), on real Postgres with a synthetic organisation. Worked out on paper first, in cents:
 *   a visit billed 500.00 on invoice, collected in full by card 500.00           -> invoice 50000 = ledger 50000 = statement 50000
 *   the visit fee is then amended to 480.00 after payment                        -> ledger entry becomes 48000, the invoice still says 50000
 *   the period reconcile must name that entry as AMOUNT_MISMATCH of 2000 (nothing netted off) and the invoice must show 20.00 not collected
 *   amending to the same amount (500.00) changes nothing                         -> still reconciled
 * Lives at the source root because it crosses contexts on purpose (like the K1 day test).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "./auth/jwt-user";
import { SplitPaymentService } from "./billing/split-payment.service";
import { postRevenue } from "./compliance/post-revenue";
import { upsertEncounterVisitFeeRevenue } from "./common/visit-fee-ledger";
import { InvoicesService } from "./invoices/invoices.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";
import { InvoiceLedgerReconcileService } from "./revenue-share/g01-w329-invoice-ledger-reconcile.service";
import { RevenueShareService } from "./revenue-share/revenue-share.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const invoices = new InvoicesService(svc, {} as never);
const split = new SplitPaymentService(svc);
const share = new RevenueShareService(svc);
const recon = new InvoiceLedgerReconcileService(svc, share);
const stamp = `${Date.now()}`;

describe("G01 S15 leakage: a paid visit price changed afterwards (real amend flow)", () => {
  let tenantId = "", clinicId = "", patientId = "";
  let desk: JwtUser, owner: JwtUser, doctor: JwtUser;
  let encounterId = "", invoiceId = "", entryId = "";

  const amend = (amount: number) =>
    prisma.$transaction((tx) =>
      upsertEncounterVisitFeeRevenue(tx, { tenantId, clinicId, encounterId, appointmentId: null, amount, currency: "EGP", patientId, vatPercent: 0 }),
    );
  const entry = () => prisma.revenueEntry.findUniqueOrThrow({ where: { id: entryId } });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `W420 price ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "W420 price Branch", nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w420p", timezone: base.timezone, phone: base.phone, email: `w420.price.${stamp}@example.com`, licenseNumber: `W420P-${stamp}`, defaultCurrency: base.defaultCurrency } as never })).id;
    const mk = async (role: UserRole, t: string) => {
      const u = await prisma.user.create({ data: { tenantId, email: `w420.price.${t}.${stamp}@example.com`, passwordHash: "x", displayName: `Dr ${t}`, role } });
      return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser;
    };
    desk = await mk(UserRole.RECEPTIONIST, "desk");
    owner = await mk(UserRole.GROUP_ADMIN, "owner");
    doctor = await mk(UserRole.PHYSICIAN, "dr");
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W420P-${stamp}`, firstNameEn: "Price", lastNameEn: "Fixture", gender: "UNKNOWN", phone: "+201055532906" } })).id;
    await share.createRule(tenantId, owner, { clinicianId: doctor.userId, ruleType: "PERCENT", percent: 40 });
    encounterId = (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 500, visitFeeCurrency: "EGP" } as never })).id;
    await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, encounterId, patientId, category: "VISIT_FEE", description: "Visit fee balance due", grossAmount: 500, taxAmount: 0, netAmount: 500, currency: "EGP", status: RevenueStatus.RECEIVABLE }));
    invoiceId = (await invoices.create(tenantId, { encounterId, lines: [{ purpose: "FULL", amountPaid: 500 }] } as never, desk)).id;
    await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: [{ method: "CARD", amount: 500 }] as never });
    entryId = (await prisma.revenueEntry.findFirstOrThrow({ where: { tenantId, encounterId, category: "VISIT_FEE", status: RevenueStatus.POSTED } })).id;
  });
  after(async () => {
    await prisma.doctorStatement.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("baseline: invoice 500.00 = ledger 500.00 = statement 500.00, reconciled, nothing outstanding", async () => {
    const r = await recon.reconcilePeriod(tenantId, owner);
    assert.deepEqual(r.totalsMinor, { statement: 50000, invoice: 50000, ledger: 50000 });
    assert.equal(r.reconciled, true);
    assert.equal(r.differenceCount, 0);
  });

  it("amending to the same amount changes nothing (no false alarm)", async () => {
    await amend(500);
    assert.equal(Number((await entry()).netAmount), 500);
    assert.equal((await recon.reconcilePeriod(tenantId, owner)).reconciled, true);
  });

  it("amending the paid fee to 480.00 through the real flow shows as ONE named mismatch of 20.00, never netted off", async () => {
    await amend(480);
    const e = await entry();
    assert.deepEqual([Number(e.netAmount), Number(e.grossAmount), e.status], [480, 480, RevenueStatus.POSTED]);
    const r = await recon.reconcilePeriod(tenantId, owner);
    assert.equal(r.reconciled, false);
    assert.equal(r.differenceCount, 1);
    const d = r.differences.find((x) => x.ref === entryId)!;
    assert.deepEqual([d.issues, d.invoiceMinor, d.ledgerMinor, d.statementMinor], [["AMOUNT_MISMATCH"], 50000, 48000, 48000]);
    assert.equal(d.entry?.category, "VISIT_FEE");
    assert.deepEqual(d.invoices.map((i) => i.id), [invoiceId]);
  });

  it("the invoice side shows the 20.00 as not collected until the references are refreshed, then the books agree at 480.00 and the 20.00 stays open", async () => {
    const before = await recon.reconcileInvoice(tenantId, owner, invoiceId);
    assert.deepEqual([before.collection.collectedMinor, before.collection.outstandingMinor], [50000, 0], "the references still say 500.00 until refreshed: the drift is visible in the period view, not hidden here");
    await recon.refreshInvoice(tenantId, owner, invoiceId);
    const after = await recon.reconcileInvoice(tenantId, owner, invoiceId);
    assert.deepEqual([after.collection.collectedMinor, after.collection.outstandingMinor, after.collection.state], [48000, 2000, "PARTIAL"]);
    assert.equal((await recon.reconcilePeriod(tenantId, owner)).reconciled, true);
  });
});
