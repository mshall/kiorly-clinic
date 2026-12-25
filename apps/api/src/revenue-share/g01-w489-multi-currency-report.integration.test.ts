/**
 * G01 S15 FG-07 (W489): the invoice-ledger report answers per currency (real Postgres 18, real services, synthetic organisation, no conversion, no rates).
 * Hand-calculated, as of 2027-03-31T00:00Z, aged by ISSUE date (no due dates):
 *   EGP  E1 100.00 issued 2027-03-21 (10 days, 0-30)    E2 250.50 issued 2027-02-10 (49 days, 31-60)  -> 35050 minor, buckets 10000 / 25050 / 0 / 0
 *   AED  A1  50.00 issued 2027-03-01 (30 days, 0-30)    A2  80.25 issued 2026-12-01 (120 days, 90+)    -> 13025 minor, buckets  5000 /     0 / 0 / 8025
 *   a naive sum would be 48075 (never produced). Other tenant: one USD invoice 12.00 (never visible here) and a single-currency EGP tenant for the legacy shape.
 * Period view (current month): EGP ledger 100.00 + 40.50 = 14050 (2 rows), AED ledger 70.00 = 7000 (1 row).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { postRevenue } from "../compliance/post-revenue";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { InvoiceLedgerReconcileService } from "./g01-w329-invoice-ledger-reconcile.service";
import { RevenueShareService } from "./revenue-share.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const recon = new InvoiceLedgerReconcileService(svc, new RevenueShareService(svc));
const stamp = Date.now();
const AS_OF = new Date("2027-03-31T00:00:00.000Z");

describe("G01 FG-07 invoice-ledger report per currency (no conversion)", () => {
  const tenants: string[] = [];
  let tenantId = "", usdTenant = "", singleTenant = "";
  let clinicId = "", patientId = "";
  let owner: JwtUser, desk: JwtUser, usdOwner: JwtUser, singleOwner: JwtUser;

  const mkTenant = async (label: string, base: { tenant: { deploymentCell: string; marketId: string | null }; country: string; city: string; timezone: string | null; phone: string }) => {
    const t = (await prisma.tenant.create({ data: { name: `W489 ${label} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    tenants.push(t);
    const clinic = await prisma.clinic.create({ data: { tenantId: t, nameEn: `W489 ${label}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w489", timezone: base.timezone ?? "Africa/Cairo", phone: base.phone, email: `w489.${label}.${stamp}@example.com`, licenseNumber: `W489-${label}-${stamp}`, defaultCurrency: "EGP" } });
    const patient = await prisma.patient.create({ data: { tenantId: t, mrn: `W489-${label}-${stamp}`, firstNameEn: "Cur", lastNameEn: "Fixture", gender: "UNKNOWN", phone: "+201055548901" } });
    const user = async (role: UserRole, tag: string): Promise<JwtUser> => {
      const u = await prisma.user.create({ data: { tenantId: t, email: `w489.${label}.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: tag, role } });
      return { userId: u.id, tenantId: t, email: u.email, role, additionalRoles: [] } as unknown as JwtUser;
    };
    return { t, clinicId: clinic.id, patientId: patient.id, user };
  };
  const invoice = (t: string, c: string, p: string, n: string, currency: string, amount: number, issued: string) =>
    prisma.invoice.create({
      data: { tenantId: t, clinicId: c, patientId: p, invoiceNumber: `W489-${n}-${stamp}`, issueDate: new Date(issued), currency, backgroundColor: "white", sectionsSnapshot: [], patientName: "Cur Fixture", clinicNameEn: "W", clinicNameAr: "ع", clinicAddressEn: "A", clinicAddressAr: "ع", clinicPhone: "1", clinicEmail: "a@example.com", clinicLicenseNumber: "L", lines: { create: [{ purpose: n, amountPaid: amount }] } },
    });
  const post = async (c: string, p: string, label: string, amount: number, currency: string, t = tenantId) => {
    const enc = await prisma.encounter.create({ data: { tenantId: t, clinicId: c, patientId: p, clinicianId: owner.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 1, visitFeeCurrency: currency } as never });
    await prisma.$transaction((tx) => postRevenue(tx, { tenantId: t, clinicId: c, encounterId: enc.id, patientId: p, category: "VISIT_FEE", description: label, grossAmount: amount, taxAmount: 0, netAmount: amount, currency, status: RevenueStatus.POSTED }));
  };

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const main = await mkTenant("main", base);
    tenantId = main.t; clinicId = main.clinicId; patientId = main.patientId;
    owner = await main.user(UserRole.GROUP_ADMIN, "owner");
    desk = await main.user(UserRole.RECEPTIONIST, "desk");
    await invoice(tenantId, clinicId, patientId, "E1", "EGP", 100, "2027-03-21T00:00:00.000Z");
    await invoice(tenantId, clinicId, patientId, "E2", "EGP", 250.5, "2027-02-10T00:00:00.000Z");
    await invoice(tenantId, clinicId, patientId, "A1", "AED", 50, "2027-03-01T00:00:00.000Z");
    await invoice(tenantId, clinicId, patientId, "A2", "AED", 80.25, "2026-12-01T00:00:00.000Z");
    await post(clinicId, patientId, "egp-1", 100, "EGP");
    await post(clinicId, patientId, "egp-2", 40.5, "EGP");
    await post(clinicId, patientId, "aed-1", 70, "AED");

    const usd = await mkTenant("usd", base);
    usdTenant = usd.t;
    usdOwner = await usd.user(UserRole.GROUP_ADMIN, "owner");
    await invoice(usd.t, usd.clinicId, usd.patientId, "U1", "USD", 12, "2027-03-20T00:00:00.000Z");
    await post(usd.clinicId, usd.patientId, "usd-1", 12, "USD", usd.t);

    const single = await mkTenant("single", base);
    singleTenant = single.t;
    singleOwner = await single.user(UserRole.GROUP_ADMIN, "owner");
    await invoice(single.t, single.clinicId, single.patientId, "S1", "EGP", 75, "2027-03-11T00:00:00.000Z");
  });
  after(async () => {
    for (const t of tenants) {
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("unfiltered with two currencies: one section per currency with its own hand totals, never a mixed total", async () => {
    const r = await recon.receivables(tenantId, owner, { asOf: AS_OF });
    assert.deepEqual(r.byCurrency.map((s) => [s.currency, s.outstandingMinor]), [["AED", 13025], ["EGP", 35050]]);
    const aed = r.byCurrency.find((s) => s.currency === "AED")!;
    const egp = r.byCurrency.find((s) => s.currency === "EGP")!;
    assert.deepEqual(aed.buckets.map((b) => [b.bucket, b.outstandingMinor, b.count]), [["0-30", 5000, 1], ["31-60", 0, 0], ["61-90", 0, 0], ["90+", 8025, 1]]);
    assert.deepEqual(egp.buckets.map((b) => [b.bucket, b.outstandingMinor, b.count]), [["0-30", 10000, 1], ["31-60", 25050, 1], ["61-90", 0, 0], ["90+", 0, 0]]);
    assert.equal(aed.invoices.length, 2);
    assert.equal(egp.invoices.length, 2);
    // the single-currency top-level answer is withheld with a reason, never a sum across currencies
    assert.equal(r.outstandingMinor, null);
    assert.match(r.reason ?? "", /^MIXED_CURRENCIES/);
    assert.deepEqual(r.invoices, []);
    assert.ok(JSON.stringify(r).indexOf("48075") === -1, "no cross-currency total anywhere");
  });

  it("filter EGP: only the EGP invoices, the top-level fields describe that currency, AED is listed as excluded and never added in", async () => {
    const r = await recon.receivables(tenantId, owner, { asOf: AS_OF, currency: "EGP" });
    assert.equal(r.currency, "EGP");
    assert.equal(r.reason, null);
    assert.equal(r.outstandingMinor, 35050);
    assert.deepEqual(r.buckets.map((b) => b.outstandingMinor), [10000, 25050, 0, 0]);
    assert.equal(r.invoices.length, 2);
    assert.deepEqual(r.byCurrency.map((s) => s.currency), ["EGP"]);
    assert.deepEqual(r.excluded, [{ currency: "AED", invoices: 2 }]);
  });

  it("filter AED (case-insensitive input is normalised by the caller; here the exact code) returns exactly AED with the 90+ bucket", async () => {
    const r = await recon.receivables(tenantId, owner, { asOf: AS_OF, currency: "AED" });
    assert.equal(r.outstandingMinor, 13025);
    assert.deepEqual(r.buckets.map((b) => b.outstandingMinor), [5000, 0, 0, 8025]);
    assert.deepEqual(r.excluded, [{ currency: "EGP", invoices: 2 }]);
  });

  it("a currency the organisation never invoiced in answers zero with everything else excluded (not an error, not another currency)", async () => {
    const r = await recon.receivables(tenantId, owner, { asOf: AS_OF, currency: "SAR" });
    assert.equal(r.outstandingMinor, 0);
    assert.equal(r.invoices.length, 0);
    assert.deepEqual(r.excluded.map((e) => [e.currency, e.invoices]), [["AED", 2], ["EGP", 2]]);
  });

  it("single-currency organisation keeps the legacy shape: top-level fields filled, one section, nothing excluded", async () => {
    const r = await recon.receivables(singleTenant, singleOwner, { asOf: AS_OF });
    assert.equal(r.outstandingMinor, 7500);
    assert.equal(r.reason, null);
    assert.equal(r.invoices.length, 1);
    assert.equal(r.agingBasis, "ISSUE_DATE");
    assert.deepEqual(r.buckets.map((b) => b.outstandingMinor), [7500, 0, 0, 0]);
    assert.deepEqual(r.byCurrency.map((s) => [s.currency, s.outstandingMinor]), [["EGP", 7500]]);
    assert.deepEqual(r.excluded, []);
  });

  it("tenant isolation: another organisation's USD invoice never appears, and this organisation never appears there", async () => {
    const mine = await recon.receivables(tenantId, owner, { asOf: AS_OF });
    assert.ok(!mine.byCurrency.some((s) => s.currency === "USD"));
    const filtered = await recon.receivables(tenantId, owner, { asOf: AS_OF, currency: "USD" });
    assert.equal(filtered.outstandingMinor, 0);
    const theirs = await recon.receivables(usdTenant, usdOwner, { asOf: AS_OF });
    assert.deepEqual(theirs.byCurrency.map((s) => [s.currency, s.outstandingMinor]), [["USD", 1200]]);
    assert.equal(theirs.outstandingMinor, 1200);
  });

  it("permissions unchanged: a receptionist cannot read the report", async () => {
    await assert.rejects(() => recon.receivables(tenantId, desk, { asOf: AS_OF, currency: "EGP" }), /Only owners, admins and finance/);
    await assert.rejects(() => recon.reconcilePeriod(tenantId, desk, undefined, "EGP"), /Only owners, admins and finance/);
  });

  it("period view: the currency parameter selects the ledger rows, the default is the market currency, and currencies never mix", async () => {
    const egp = await recon.reconcilePeriod(tenantId, owner, undefined, "EGP");
    assert.equal(egp.currency, "EGP");
    assert.equal(egp.counts.ledger, 2);
    assert.equal(egp.totalsMinor.ledger, 14050);
    const aed = await recon.reconcilePeriod(tenantId, owner, undefined, "AED");
    assert.equal(aed.currency, "AED");
    assert.equal(aed.counts.ledger, 1);
    assert.equal(aed.totalsMinor.ledger, 7000);
    assert.deepEqual(egp.otherCurrencies, [{ currency: "AED", ledgerEntries: 1 }]);
    assert.deepEqual(aed.otherCurrencies, [{ currency: "EGP", ledgerEntries: 2 }]);
    const dflt = await recon.reconcilePeriod(tenantId, owner);
    assert.equal(dflt.currency, "EGP", "default = the market currency of the organisation");
    assert.equal(dflt.totalsMinor.ledger, 14050);
    // tenant isolation on the ledger side
    const usd = await recon.reconcilePeriod(usdTenant, usdOwner, undefined, "USD");
    assert.equal(usd.totalsMinor.ledger, 1200);
    const none = await recon.reconcilePeriod(tenantId, owner, undefined, "USD");
    assert.equal(none.counts.ledger, 0);
  });
});
