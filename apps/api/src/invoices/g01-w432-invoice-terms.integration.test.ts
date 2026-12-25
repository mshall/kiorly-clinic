/**
 * G01 S15 gap 1 (W432): invoice due date and payment terms, on real Postgres and the real services. Fresh organisations per run.
 * Hand-set fixtures: invoices are issued "now" and then back-dated by whole days so every age below is a hand count.
 *   create: dueDate only, terms only (issue date + N days), both (explicit date wins), neither (null, as before), invalid input stores nothing
 *   update: set, clear, audit row with before and after, issue date and lines untouched, other organisation gets 404 and no change
 *   aging : due date when present (days past due), issue date otherwise, a not-yet-due invoice is flagged, buckets add up to the outstanding total
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { InvoiceLedgerReconcileService } from "../revenue-share/g01-s15a-reconcile.contract";
import { RevenueShareService } from "../revenue-share/revenue-share.service";
import { InvoiceTermsService } from "./g01-w432-invoice-terms.service";
import { InvoicesService } from "./invoices.service";

const prisma = createPrismaClient();
const ps = prisma as unknown as PrismaService;
const invoices = new InvoicesService(ps, {} as never);
const terms = new InvoiceTermsService(ps, invoices);
const recon = new InvoiceLedgerReconcileService(ps, new RevenueShareService(ps));
const stamp = Date.now();
const DAY = 86_400_000;
const utcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

type Org = { tenantId: string; clinicId: string; encounterId: string; desk: JwtUser; owner: JwtUser };

async function makeOrg(tag: string): Promise<Org> {
  const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
  const tenantId = (await prisma.tenant.create({ data: { name: `W432 ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
  const clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: `W432 ${tag} Branch`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w432", timezone: base.timezone, phone: base.phone, email: `w432.${tag}.${stamp}@example.com`, licenseNumber: `W432-${tag}-${stamp}`, defaultCurrency: "EGP" } as never })).id;
  const mk = async (role: UserRole, t: string) => {
    const u = await prisma.user.create({ data: { tenantId, email: `w432.${tag}.${t}.${stamp}@example.com`, passwordHash: "x", displayName: t, role } });
    return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser;
  };
  const desk = await mk(UserRole.RECEPTIONIST, "desk");
  const owner = await mk(UserRole.GROUP_ADMIN, "owner");
  const doctor = await mk(UserRole.PHYSICIAN, "dr");
  const patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W432-${tag}-${stamp}`, firstNameEn: "Terms", lastNameEn: tag, gender: "UNKNOWN", phone: "+201055532001" } })).id;
  const encounterId = (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 300, visitFeeCurrency: "EGP" } as never })).id;
  return { tenantId, clinicId, encounterId, desk, owner };
}

const rejectedCode = (code: string) => (e: unknown) => {
  const body = (e as { getResponse?: () => unknown }).getResponse?.() as { code?: string } | undefined;
  return body?.code === code;
};

describe("W432 invoice due date and payment terms (real Postgres)", () => {
  let A: Org;
  let B: Org;
  before(async () => {
    await prisma.$connect();
    A = await makeOrg("A");
    B = await makeOrg("B");
  });
  after(async () => {
    for (const o of [A, B]) {
      if (!o) continue;
      await prisma.auditLog.deleteMany({ where: { tenantId: o.tenantId } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: o.tenantId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  const create = (extra: Record<string, unknown> = {}, org: Org = A, amount = 100) =>
    invoices.create(org.tenantId, { encounterId: org.encounterId, lines: [{ purpose: "Visit", amountPaid: amount }], ...extra } as never, org.desk);

  it("an invoice created with no terms keeps a null due date and null terms (nothing changes for existing callers)", async () => {
    const inv = await create();
    assert.equal(inv.dueDate, null);
    assert.equal(inv.paymentTermsDays, null);
    const row = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    assert.equal(row.dueDate, null);
  });

  it("an explicit due date is stored and returned", async () => {
    const due = new Date(utcDay(new Date()).getTime() + 14 * DAY).toISOString().slice(0, 10);
    const inv = await create({ dueDate: due });
    assert.equal(inv.dueDate, `${due}T00:00:00.000Z`);
    assert.equal(inv.paymentTermsDays, null);
  });

  it("terms only: the due date is the issue day plus exactly N days (0 means due on the issue day)", async () => {
    const inv30 = await create({ paymentTermsDays: 30 });
    assert.equal(inv30.dueDate, new Date(utcDay(new Date(inv30.issueDate)).getTime() + 30 * DAY).toISOString());
    assert.equal(inv30.paymentTermsDays, 30);
    const inv0 = await create({ paymentTermsDays: 0 });
    assert.equal(inv0.dueDate, utcDay(new Date(inv0.issueDate)).toISOString());
  });

  it("both given: the explicit due date wins and the terms are kept as information", async () => {
    const due = new Date(utcDay(new Date()).getTime() + 7 * DAY).toISOString().slice(0, 10);
    const inv = await create({ dueDate: due, paymentTermsDays: 30 });
    assert.equal(inv.dueDate, `${due}T00:00:00.000Z`);
    assert.equal(inv.paymentTermsDays, 30);
  });

  it("invalid input is refused with a code and stores nothing", async () => {
    const before = await prisma.invoice.count({ where: { tenantId: A.tenantId } });
    const yesterday = new Date(utcDay(new Date()).getTime() - 2 * DAY).toISOString().slice(0, 10);
    await assert.rejects(() => create({ dueDate: yesterday }), rejectedCode("DUE_BEFORE_ISSUE"));
    await assert.rejects(() => create({ dueDate: "2027-02-30" }), rejectedCode("INVALID_DUE_DATE"));
    await assert.rejects(() => create({ dueDate: "next week" }), rejectedCode("INVALID_DUE_DATE"));
    await assert.rejects(() => create({ paymentTermsDays: -1 }), rejectedCode("INVALID_TERMS_DAYS"));
    await assert.rejects(() => create({ paymentTermsDays: 366 }), rejectedCode("INVALID_TERMS_DAYS"));
    await assert.rejects(() => create({ paymentTermsDays: 1.5 }), rejectedCode("INVALID_TERMS_DAYS"));
    assert.equal(await prisma.invoice.count({ where: { tenantId: A.tenantId } }), before);
  });

  it("update: sets, then clears, the terms; writes one audit row each time with before and after; the issue date and lines never change", async () => {
    const inv = await create({}, A, 250);
    const due = new Date(utcDay(new Date()).getTime() + 10 * DAY).toISOString().slice(0, 10);
    const set = await terms.update(A.tenantId, inv.id, { dueDate: due, paymentTermsDays: 10 }, A.desk);
    assert.equal(set.dueDate, `${due}T00:00:00.000Z`);
    assert.equal(set.paymentTermsDays, 10);
    assert.equal(set.issueDate, inv.issueDate);
    assert.equal(set.totalAmount, 250);
    const cleared = await terms.update(A.tenantId, inv.id, { dueDate: null, paymentTermsDays: null }, A.desk);
    assert.equal(cleared.dueDate, null);
    assert.equal(cleared.paymentTermsDays, null);
    const audits = await prisma.auditLog.findMany({ where: { tenantId: A.tenantId, resourceId: inv.id, action: "INVOICE_TERMS_UPDATE" }, orderBy: { createdAt: "asc" } });
    assert.equal(audits.length, 2);
    assert.equal(audits[0].actorId, A.desk.userId);
    const m0 = audits[0].metadata as { before: { dueDate: string | null }; after: { dueDate: string | null; paymentTermsDays: number | null } };
    assert.equal(m0.before.dueDate, null);
    assert.equal(m0.after.dueDate, `${due}T00:00:00.000Z`);
    const m1 = audits[1].metadata as { before: { dueDate: string | null }; after: { dueDate: string | null } };
    assert.equal(m1.before.dueDate, `${due}T00:00:00.000Z`);
    assert.equal(m1.after.dueDate, null);
  });

  it("update: terms alone recompute the due date from the issue day; a due date before the issue day and an empty body are refused and change nothing", async () => {
    const inv = await create();
    const out = await terms.update(A.tenantId, inv.id, { paymentTermsDays: 45 }, A.desk);
    assert.equal(out.dueDate, new Date(utcDay(new Date(inv.issueDate)).getTime() + 45 * DAY).toISOString());
    const yesterday = new Date(utcDay(new Date()).getTime() - 2 * DAY).toISOString().slice(0, 10);
    await assert.rejects(() => terms.update(A.tenantId, inv.id, { dueDate: yesterday }, A.desk), rejectedCode("DUE_BEFORE_ISSUE"));
    await assert.rejects(() => terms.update(A.tenantId, inv.id, {}, A.desk), rejectedCode("NOTHING_TO_UPDATE"));
    const row = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    assert.equal(row.paymentTermsDays, 45);
    assert.equal(await prisma.auditLog.count({ where: { tenantId: A.tenantId, resourceId: inv.id, action: "INVOICE_TERMS_UPDATE" } }), 1);
  });

  it("tenant isolation: another organisation gets 404 on update and the invoice and audit trail are unchanged; a role outside the invoice set is refused", async () => {
    const inv = await create({ paymentTermsDays: 5 });
    await assert.rejects(() => terms.update(B.tenantId, inv.id, { paymentTermsDays: 99 }, B.desk), /not found/i);
    const row = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    assert.equal(row.paymentTermsDays, 5);
    assert.equal(await prisma.auditLog.count({ where: { resourceId: inv.id, action: "INVOICE_TERMS_UPDATE" } }), 0);
    const nurse = { ...A.desk, role: UserRole.NURSE } as JwtUser;
    await assert.rejects(() => terms.update(A.tenantId, inv.id, { paymentTermsDays: 9 }, nurse), /permission/i);
    assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } })).paymentTermsDays, 5);
  });

  it("aging: due date when present, issue date otherwise, not-yet-due flagged, buckets add up, other organisation never mixed in", async () => {
    // A fresh organisation so these four invoices are the only open ones. asOf is fixed; every invoice is back-dated by whole days.
    const C = await makeOrg("C");
    const asOf = new Date("2027-06-30T12:00:00.000Z");
    const mk = async (amount: number, issuedDaysAgo: number, dueDay: string | null) => {
      const inv = await create({}, C, amount);
      await prisma.invoice.update({ where: { id: inv.id }, data: { issueDate: new Date(asOf.getTime() - issuedDaysAgo * DAY), dueDate: dueDay ? new Date(`${dueDay}T00:00:00.000Z`) : null } });
      return inv.id;
    };
    try {
      const noDue = await mk(100, 100, null); // issue 100 days ago, no due date: ages 100 -> 90+ (issue date)
      const overdue10 = await mk(200, 100, "2027-06-20"); // due 2027-06-20 12:00 asOf: 10.5 -> 10 days past due -> 0-30 (due date, NOT the 90+ it would be by issue date)
      const overdue50 = await mk(400, 100, "2027-05-10"); // 51 days past due (12:00 on 30 June minus 00:00 on 10 May) -> 31-60
      const notDue = await mk(800, 5, "2027-07-20"); // not yet due -> first bucket, flagged
      const r = await recon.receivables(C.tenantId, C.owner, { asOf });
      const byId = new Map(r.invoices.map((i) => [i.invoiceId, i]));
      assert.equal(byId.get(noDue)?.agingBasis, "ISSUE_DATE");
      assert.equal(byId.get(noDue)?.bucket, "90+");
      assert.equal(byId.get(overdue10)?.agingBasis, "DUE_DATE");
      assert.equal(byId.get(overdue10)?.ageDays, 10);
      assert.equal(byId.get(overdue10)?.bucket, "0-30");
      assert.equal(byId.get(overdue50)?.ageDays, 51);
      assert.equal(byId.get(overdue50)?.bucket, "31-60");
      assert.equal(byId.get(notDue)?.notYetDue, true);
      assert.equal(byId.get(notDue)?.bucket, "0-30");
      assert.equal(byId.get(overdue10)?.notYetDue, false);
      assert.equal(r.agingBasis, "MIXED");
      const bucket = (b: string) => r.buckets.find((x) => x.bucket === b)!;
      assert.equal(bucket("0-30").outstandingMinor, 20_000 + 80_000);
      assert.equal(bucket("31-60").outstandingMinor, 40_000);
      assert.equal(bucket("61-90").outstandingMinor, 0);
      assert.equal(bucket("90+").outstandingMinor, 10_000);
      assert.equal(r.outstandingMinor, 150_000);
      assert.equal(r.buckets.reduce((s, b) => s + b.outstandingMinor, 0), r.outstandingMinor);
      // The other organisation sees none of it.
      const other = await recon.receivables(B.tenantId, B.owner, { asOf });
      assert.equal(other.invoices.filter((i) => byId.has(i.invoiceId)).length, 0);
    } finally {
      await prisma.auditLog.deleteMany({ where: { tenantId: C.tenantId } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: C.tenantId } }).catch(() => undefined);
    }
  });

  it("aging with no due dates anywhere is labelled ISSUE_DATE, exactly as before", async () => {
    const C = await makeOrg("D");
    try {
      const inv = await create({}, C, 120);
      await prisma.invoice.update({ where: { id: inv.id }, data: { issueDate: new Date("2027-03-01T00:00:00.000Z") } });
      const r = await recon.receivables(C.tenantId, C.owner, { asOf: new Date("2027-06-30T00:00:00.000Z") });
      assert.equal(r.agingBasis, "ISSUE_DATE");
      assert.equal(r.invoices[0].agingBasis, "ISSUE_DATE");
      assert.equal(r.invoices[0].ageDays, 121);
      assert.equal(r.invoices[0].bucket, "90+");
    } finally {
      await prisma.auditLog.deleteMany({ where: { tenantId: C.tenantId } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: C.tenantId } }).catch(() => undefined);
    }
  });
});
