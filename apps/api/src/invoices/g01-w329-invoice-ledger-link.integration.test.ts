/**
 * G01 S05-R009 / R024 (unblocks R008, R046, R047): invoice line to revenue-ledger-entry reference on real Postgres 18, synthetic organisations only.
 *
 * Hand-calculated fixture (integer cents, worked out on paper before the implementation):
 *   Invoice INV-A, three lines: CONS 500.00, LAB 300.00, DRESS 200.00 (total 1000.00). Collected in two payments (two ledger entries).
 *   e1 = 600.00 -> 300.00 / 180.00 / 120.00        e2 = 400.00 -> 200.00 / 120.00 / 80.00        line sums 500 / 300 / 200 = invoice
 *   refund e3 = -100.00 -> -50.00 / -30.00 / -20.00                                               line sums 450 / 270 / 180 = 900
 *   e1 amended to 800.00 (ledger edit) -> adjustment +100.00 -> 400.00 / 240.00 / 160.00 (+100 / +60 / +40)
 *   e1 voided (status VOID, net 0) -> adjustments cancel the pair to 0.00
 * Properties: idempotent (second run appends nothing, audits nothing), append-only (UPDATE and direct DELETE refused by the DB), tenant isolation
 * (service and DB trigger), concurrency (parallel syncs append once), no revenue posted and no invoice/ledger row changed by linking.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Prisma, RevenueStatus, TransferVerificationStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { postRevenue } from "../compliance/post-revenue";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { backfillInvoiceLedgerLinks, scopeOfInvoice, syncInvoiceLedgerLinks } from "./g01-w329-invoice-ledger-link";
import { InvoicesService } from "./invoices.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const invoices = new InvoicesService(svc, {} as never);
const stamp = Date.now();

type Org = { tenantId: string; clinicId: string; patientId: string; desk: JwtUser; doctor: JwtUser; base: Awaited<ReturnType<typeof baseClinic>> };
const baseClinic = () => prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });

async function makeOrg(tag: string): Promise<Org> {
  const base = await baseClinic();
  const tenantId = (await prisma.tenant.create({ data: { name: `W329 ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
  const clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: `W329 ${tag} Branch`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w329", timezone: base.timezone, phone: base.phone, email: `w329.${tag}.${stamp}@example.com`, licenseNumber: `W329-${tag}-${stamp}`, defaultCurrency: base.defaultCurrency } as never })).id;
  const mk = async (role: UserRole, t: string) => {
    const u = await prisma.user.create({ data: { tenantId, email: `w329.${tag}.${t}.${stamp}@example.com`, passwordHash: "x", displayName: t, role } });
    return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser;
  };
  const desk = await mk(UserRole.RECEPTIONIST, "desk");
  const doctor = await mk(UserRole.PHYSICIAN, "dr");
  const patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W329-${tag}-${stamp}`, firstNameEn: "Link", lastNameEn: tag, gender: "UNKNOWN", phone: "+201055532901" } })).id;
  return { tenantId, clinicId, patientId, desk, doctor, base };
}
const newEncounter = async (o: Org) => (await prisma.encounter.create({ data: { tenantId: o.tenantId, clinicId: o.clinicId, patientId: o.patientId, clinicianId: o.doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 1000, visitFeeCurrency: "EGP" } as never })).id;
const newInvoice = (o: Org, encounterId: string, lines: [string, number][]) => invoices.create(o.tenantId, { encounterId, lines: lines.map(([purpose, amountPaid]) => ({ purpose, amountPaid })) } as never, o.desk);
const post = (o: Org, encounterId: string, amount: number, category = amount < 0 ? "REFUND" : "VISIT_FEE") =>
  prisma.$transaction((tx) => postRevenue(tx, { tenantId: o.tenantId, clinicId: o.clinicId, encounterId, patientId: o.patientId, category, grossAmount: amount, taxAmount: 0, netAmount: amount, currency: "EGP" })).then((r) => r.revenueEntryId);
/** Sum of cents per line, from the links. */
const lineSums = async (tenantId: string, invoiceId: string) => {
  const rows = await prisma.invoiceLineLedgerLink.findMany({ where: { tenantId, invoiceId }, include: { invoiceLine: { select: { purpose: true } } } });
  const m: Record<string, number> = {};
  for (const r of rows) m[r.invoiceLine.purpose] = (m[r.invoiceLine.purpose] ?? 0) + Math.round(Number(r.allocatedAmount) * 100);
  return m;
};
const entrySum = async (tenantId: string, entryId: string) => (await prisma.invoiceLineLedgerLink.findMany({ where: { tenantId, revenueEntryId: entryId } })).reduce((s, r) => s + Math.round(Number(r.allocatedAmount) * 100), 0);

describe("G01 invoice line to ledger entry reference (real Postgres)", () => {
  let A: Org, B: Org;
  before(async () => {
    await prisma.$connect();
    A = await makeOrg("A");
    B = await makeOrg("B");
  });
  after(async () => {
    for (const t of [A?.tenantId, B?.tenantId].filter(Boolean) as string[]) {
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  let encA = "", inv: Awaited<ReturnType<typeof newInvoice>>, e1 = "", e2 = "", e3 = "";

  it("two payments are spread over the lines by hand-calculated shares and every entry is fully allocated", async () => {
    encA = await newEncounter(A);
    inv = await newInvoice(A, encA, [["CONS", 500], ["LAB", 300], ["DRESS", 200]]);
    e1 = await post(A, encA, 600);
    e2 = await post(A, encA, 400);
    const r = await syncInvoiceLedgerLinks(svc, A.tenantId, { encounterId: encA }, A.desk.userId);
    assert.equal(r.rowsAppended, 6, "2 entries x 3 lines");
    assert.deepEqual(await lineSums(A.tenantId, inv.id), { CONS: 50000, LAB: 30000, DRESS: 20000 }, "500 / 300 / 200 = the invoice");
    assert.equal(await entrySum(A.tenantId, e1), 60000);
    assert.equal(await entrySum(A.tenantId, e2), 40000);
    const l1 = await prisma.invoiceLineLedgerLink.findMany({ where: { tenantId: A.tenantId, revenueEntryId: e1 }, include: { invoiceLine: true }, orderBy: { invoiceLine: { sortOrder: "asc" } } });
    assert.deepEqual(l1.map((l) => [l.invoiceLine.purpose, Number(l.allocatedAmount), l.source, l.actorId === A.desk.userId]), [["CONS", 300, "SYNC", true], ["LAB", 180, "SYNC", true], ["DRESS", 120, "SYNC", true]]);
  });

  it("a second sync appends nothing and writes no second audit row (idempotent)", async () => {
    const before = await prisma.invoiceLineLedgerLink.count({ where: { tenantId: A.tenantId } });
    const audits = () => prisma.auditLog.count({ where: { tenantId: A.tenantId, action: "INVOICE_LEDGER_LINKED" } });
    const a0 = await audits();
    const r = await syncInvoiceLedgerLinks(svc, A.tenantId, { encounterId: encA });
    assert.equal(r.rowsAppended, 0);
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId: A.tenantId } }), before);
    assert.equal(await audits(), a0);
    assert.equal(a0, 1, "the first sync was audited once, with actor and counts");
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { tenantId: A.tenantId, action: "INVOICE_LEDGER_LINKED" } });
    assert.equal(audit.actorId, A.desk.userId);
    assert.equal((audit.metadata as { rowsAppended: number }).rowsAppended, 6);
  });

  it("linking changes no invoice line, no ledger entry and posts no revenue (the invoice stays a printout)", async () => {
    const entries = await prisma.revenueEntry.findMany({ where: { tenantId: A.tenantId }, orderBy: { id: "asc" } });
    const lines = await prisma.invoiceLine.findMany({ where: { invoiceId: inv.id }, orderBy: { id: "asc" } });
    await syncInvoiceLedgerLinks(svc, A.tenantId, { encounterId: encA });
    assert.deepEqual(await prisma.revenueEntry.findMany({ where: { tenantId: A.tenantId }, orderBy: { id: "asc" } }), entries);
    assert.deepEqual(await prisma.invoiceLine.findMany({ where: { invoiceId: inv.id }, orderBy: { id: "asc" } }), lines);
    assert.equal(entries.length, 2);
  });

  it("a later refund of 100.00 appends only its own rows (-50 / -30 / -20); earlier rows are untouched", async () => {
    const ids = (await prisma.invoiceLineLedgerLink.findMany({ where: { tenantId: A.tenantId }, select: { id: true } })).map((r) => r.id).sort();
    e3 = await post(A, encA, -100);
    const r = await syncInvoiceLedgerLinks(svc, A.tenantId, { encounterId: encA });
    assert.equal(r.rowsAppended, 3);
    assert.deepEqual(await lineSums(A.tenantId, inv.id), { CONS: 45000, LAB: 27000, DRESS: 18000 }, "450 / 270 / 180 = 900");
    assert.equal(await entrySum(A.tenantId, e3), -10000);
    const still = (await prisma.invoiceLineLedgerLink.findMany({ where: { tenantId: A.tenantId, id: { in: ids } }, select: { id: true } })).map((r) => r.id).sort();
    assert.deepEqual(still, ids);
  });

  it("when the ledger entry is amended to 800.00 an ADJUSTMENT of +100/+60/+40 is appended (never an update)", async () => {
    await prisma.revenueEntry.update({ where: { id: e1 }, data: { grossAmount: new Prisma.Decimal(800), netAmount: new Prisma.Decimal(800) } });
    const r = await syncInvoiceLedgerLinks(svc, A.tenantId, { encounterId: encA });
    assert.deepEqual([r.rowsAppended, r.adjustments], [3, 3]);
    const adj = await prisma.invoiceLineLedgerLink.findMany({ where: { tenantId: A.tenantId, revenueEntryId: e1, source: "ADJUSTMENT" }, include: { invoiceLine: true }, orderBy: { invoiceLine: { sortOrder: "asc" } } });
    assert.deepEqual(adj.map((a) => [a.invoiceLine.purpose, Number(a.allocatedAmount), a.linkKey.endsWith(":1")]), [["CONS", 100, true], ["LAB", 60, true], ["DRESS", 40, true]]);
    assert.equal(await entrySum(A.tenantId, e1), 80000, "400 + 240 + 160");
    assert.equal((await syncInvoiceLedgerLinks(svc, A.tenantId, { encounterId: encA })).rowsAppended, 0);
  });

  it("a voided entry is cancelled by negative adjustments so its pair sums to zero; a receivable and a rejected transfer never count", async () => {
    await prisma.revenueEntry.update({ where: { id: e2 }, data: { status: RevenueStatus.VOID, netAmount: new Prisma.Decimal(0), grossAmount: new Prisma.Decimal(0) } });
    const receivable = await prisma.$transaction((tx) => postRevenue(tx, { tenantId: A.tenantId, clinicId: A.clinicId, encounterId: encA, patientId: A.patientId, category: "VISIT_FEE", grossAmount: 70, taxAmount: 0, netAmount: 70, currency: "EGP", status: RevenueStatus.RECEIVABLE })).then((r) => r.revenueEntryId);
    const rejected = await post(A, encA, 55);
    await prisma.revenueEntry.update({ where: { id: rejected }, data: { transferVerificationStatus: TransferVerificationStatus.REJECTED } });
    await syncInvoiceLedgerLinks(svc, A.tenantId, { encounterId: encA });
    assert.equal(await entrySum(A.tenantId, e2), 0);
    assert.equal(await entrySum(A.tenantId, receivable), 0);
    assert.equal(await entrySum(A.tenantId, rejected), 0);
    assert.deepEqual(await lineSums(A.tenantId, inv.id), { CONS: 40000 - 5000, LAB: 24000 - 3000, DRESS: 16000 - 2000 }, "e1 800 + refund -100 = 700: 350 / 210 / 140");
  });

  it("append-only: the database refuses UPDATE and a direct DELETE of a link", async () => {
    const row = await prisma.invoiceLineLedgerLink.findFirstOrThrow({ where: { tenantId: A.tenantId } });
    await assert.rejects(() => prisma.$executeRaw`UPDATE "InvoiceLineLedgerLink" SET "allocatedAmount" = 1 WHERE "id" = ${row.id}`, /append-only/);
    await assert.rejects(() => prisma.invoiceLineLedgerLink.update({ where: { id: row.id }, data: { source: "SYNC" } }), /append-only/);
    await assert.rejects(() => prisma.invoiceLineLedgerLink.delete({ where: { id: row.id } }), /append-only/);
    await assert.rejects(() => prisma.invoiceLineLedgerLink.deleteMany({ where: { tenantId: A.tenantId } }), /append-only/);
    assert.ok(await prisma.invoiceLineLedgerLink.findUnique({ where: { id: row.id } }));
  });

  it("tenant isolation: another organisation gets the same NotFound as a missing id and appends nothing", async () => {
    await assert.rejects(() => scopeOfInvoice(svc, B.tenantId, inv.id), /Invoice not found/);
    await assert.rejects(() => scopeOfInvoice(svc, B.tenantId, "does-not-exist"), /Invoice not found/);
    const r = await syncInvoiceLedgerLinks(svc, B.tenantId, { encounterId: encA });
    assert.deepEqual([r.invoices, r.entries, r.rowsAppended], [0, 0, 0]);
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId: B.tenantId } }), 0);
  });

  it("the database itself refuses a cross-tenant or cross-branch reference whatever the caller", async () => {
    const line = await prisma.invoiceLine.findFirstOrThrow({ where: { invoiceId: inv.id } });
    const foreignEntry = await (async () => { const enc = await newEncounter(B); return post(B, enc, 10); })();
    const base = { invoiceId: inv.id, invoiceLineId: line.id, allocatedAmount: new Prisma.Decimal(1), source: "EXPLICIT" };
    await assert.rejects(() => prisma.invoiceLineLedgerLink.create({ data: { ...base, tenantId: A.tenantId, clinicId: A.clinicId, revenueEntryId: foreignEntry, linkKey: "x:1" } }), /tenant, branch and invoice must match/);
    await assert.rejects(() => prisma.invoiceLineLedgerLink.create({ data: { ...base, tenantId: B.tenantId, clinicId: B.clinicId, revenueEntryId: foreignEntry, linkKey: "x:2" } }), /tenant, branch and invoice must match/);
    await assert.rejects(() => prisma.invoiceLineLedgerLink.create({ data: { ...base, tenantId: A.tenantId, clinicId: "other-branch", revenueEntryId: e1, linkKey: "x:3" } }), /tenant, branch and invoice must match/);
    await assert.rejects(() => prisma.invoiceLineLedgerLink.create({ data: { ...base, tenantId: A.tenantId, clinicId: A.clinicId, invoiceId: "other-invoice", revenueEntryId: e1, linkKey: "x:4" } }), /tenant, branch and invoice must match/);
    await assert.rejects(() => prisma.invoiceLineLedgerLink.create({ data: { ...base, tenantId: A.tenantId, clinicId: A.clinicId, revenueEntryId: e1, linkKey: "x:5", source: "MAGIC" } }), /unknown source/);
  });

  it("the same key cannot be written twice (unique per tenant): replay is refused by the database", async () => {
    const row = await prisma.invoiceLineLedgerLink.findFirstOrThrow({ where: { tenantId: A.tenantId } });
    await assert.rejects(() => prisma.invoiceLineLedgerLink.create({ data: { tenantId: row.tenantId, clinicId: row.clinicId, invoiceId: row.invoiceId, invoiceLineId: row.invoiceLineId, revenueEntryId: row.revenueEntryId, allocatedAmount: row.allocatedAmount, source: "SYNC", linkKey: row.linkKey } }), /Unique constraint/);
  });

  it("concurrency: five parallel syncs of a fresh visit append the rows exactly once", async () => {
    const enc = await newEncounter(A);
    const inv2 = await newInvoice(A, enc, [["X", 70], ["Y", 30]]);
    const ent = await post(A, enc, 100);
    const rs = await Promise.all([1, 2, 3, 4, 5].map(() => syncInvoiceLedgerLinks(svc, A.tenantId, { encounterId: enc })));
    assert.equal(rs.reduce((s, r) => s + r.rowsAppended, 0), 2);
    assert.deepEqual(await lineSums(A.tenantId, inv2.id), { X: 7000, Y: 3000 });
    assert.equal(await entrySum(A.tenantId, ent), 10000);
  });

  it("two invoices for one visit share the entry by line weight: 1.00 over 0.50 + 0.50 + 1.00 is 25 / 25 / 50 cents", async () => {
    const enc = await newEncounter(A);
    const i1 = await newInvoice(A, enc, [["P", 0.5], ["Q", 0.5]]);
    const i2 = await newInvoice(A, enc, [["R", 1]]);
    await post(A, enc, 1);
    await syncInvoiceLedgerLinks(svc, A.tenantId, { encounterId: enc });
    assert.deepEqual(await lineSums(A.tenantId, i1.id), { P: 25, Q: 25 });
    assert.deepEqual(await lineSums(A.tenantId, i2.id), { R: 50 });
  });

  it("an invoice with no positive line cannot take an allocation: reported, nothing invented", async () => {
    const enc = await newEncounter(A);
    await newInvoice(A, enc, [["FREE", 0]]);
    const ent = await post(A, enc, 50);
    const r = await syncInvoiceLedgerLinks(svc, A.tenantId, { encounterId: enc });
    assert.deepEqual([r.rowsAppended, r.unallocatableEntries], [0, [ent]]);
  });

  it("backfill of existing invoices (no links yet) is idempotent and keyset-paged", async () => {
    const o = await makeOrg("BF");
    const encs = [await newEncounter(o), await newEncounter(o), await newEncounter(o)];
    for (const [i, enc] of encs.entries()) { await newInvoice(o, enc, [["L1", 10 * (i + 1)], ["L2", 10 * (i + 1)]]); await post(o, enc, 20 * (i + 1)); }
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId: o.tenantId } }), 0);
    const p1 = await backfillInvoiceLedgerLinks(svc, o.tenantId, { limit: 2 });
    assert.deepEqual([p1.processed, p1.rowsAppended, p1.nextCursor !== null], [2, 4, true]);
    const p2 = await backfillInvoiceLedgerLinks(svc, o.tenantId, { limit: 2, afterInvoiceId: p1.nextCursor! });
    assert.deepEqual([p2.processed, p2.rowsAppended, p2.nextCursor], [1, 2, null]);
    const again = await backfillInvoiceLedgerLinks(svc, o.tenantId, { limit: 500 });
    assert.equal(again.rowsAppended, 0);
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId: o.tenantId } }), 6);
    const other = await backfillInvoiceLedgerLinks(svc, B.tenantId, { limit: 500 });
    assert.equal(other.rowsAppended, 0, "another tenant's backfill never touches this tenant");
    await prisma.auditLog.deleteMany({ where: { tenantId: o.tenantId } });
    await prisma.tenant.delete({ where: { id: o.tenantId } });
  });

  it("removing an invoice removes its references (cascade is the only allowed delete) and leaves the ledger entry", async () => {
    const enc = await newEncounter(A);
    const i = await newInvoice(A, enc, [["Z", 5]]);
    const ent = await post(A, enc, 5);
    await syncInvoiceLedgerLinks(svc, A.tenantId, { encounterId: enc });
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId: A.tenantId, invoiceId: i.id } }), 1);
    await prisma.invoice.delete({ where: { id: i.id } });
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId: A.tenantId, invoiceId: i.id } }), 0);
    assert.ok(await prisma.revenueEntry.findUnique({ where: { id: ent } }));
  });
});
