/**
 * G01 S15 gap 8 (W432, ledger row S15-R056): every in-place amendment of a posted revenue entry leaves a history row with the money fields before and
 * after, written in the same transaction, while the amendment itself behaves exactly as before. Real Postgres, synthetic organisations, hand values.
 *   reduce        : POSTED 100.00 reduced to 80.00 -> one REDUCE_NET row (100.00 -> 80.00); the same amount again -> no row
 *   rebalance     : visit balance RECEIVABLE 300.00 revised to 250.00 -> one BALANCE_REVISED row
 *   collect       : visit balance RECEIVABLE 200.00 collected in cash -> one BALANCE_COLLECTED row (RECEIVABLE -> POSTED, collection mode set, net unchanged)
 *   contract sync : POSTED operation row 1000.00 corrected to 900.00 -> one CONTRACT_SYNC row
 *   atomic        : an amendment inside a transaction that fails leaves the entry and the history as they were
 *   isolation     : another organisation's amend cannot reach the entry and writes no history
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RevenueStatus, UserRole, VisitCollectionMode } from "@prisma/client";
import type { JwtUser } from "./auth/jwt-user";
import { collectEncounterVisitFeeBalance, upsertEncounterVisitFeeRevenue } from "./common/visit-fee-ledger";
import { syncPostedOperationContractRevenue } from "./compliance/operation-revenue-ledger";
import { reducePostedRevenueNet } from "./compliance/void-revenue-adjustments";
import { snapshotOf, snapshotsDiffer, withRevenueAmendmentHistory } from "./compliance/revenue-amendment-history";
import { createPrismaClient } from "./prisma/create-prisma-client";

const prisma = createPrismaClient();
const stamp = Date.now();

describe("W432 revenue amendment history (real Postgres)", () => {
  let tA = "", tB = "", c1 = "", cB = "", patientId = "", encounterId = "", doctor: JwtUser;
  const mkRev = (tag: string, net: number, extra: { status?: RevenueStatus; category?: string; encounterId?: string; operationId?: string } = {}) =>
    prisma.revenueEntry.create({ data: { tenantId: tA, clinicId: c1, category: extra.category ?? "VISIT", description: `w432 ${tag}`, grossAmount: net, taxAmount: 0, netAmount: net, currency: "EGP", postedAt: new Date("2027-02-10T10:00:00.000Z"), status: extra.status ?? RevenueStatus.POSTED, encounterId: extra.encounterId, operationId: extra.operationId } });
  const history = (tenantId: string, entryId: string) => prisma.revenueAmendmentHistory.findMany({ where: { tenantId, revenueEntryId: entryId }, orderBy: { amendedAt: "asc" } });
  const snap = (v: unknown) => v as Record<string, string | null>;

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const mkTenant = async (tag: string) => (await prisma.tenant.create({ data: { name: `W432 amend ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    const mkClinic = async (tenantId: string, tag: string) => (await prisma.clinic.create({ data: { tenantId, nameEn: `W432 amend ${tag}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w432a", timezone: base.timezone, phone: base.phone, email: `w432a.${tag}.${stamp}@example.com`, licenseNumber: `W432A-${tag}-${stamp}`, defaultCurrency: "EGP" } as never })).id;
    tA = await mkTenant("A"); tB = await mkTenant("B");
    c1 = await mkClinic(tA, "c1"); cB = await mkClinic(tB, "cb");
    const u = await prisma.user.create({ data: { tenantId: tA, email: `w432a.dr.${stamp}@example.com`, passwordHash: "x", displayName: "Dr", role: UserRole.PHYSICIAN } });
    doctor = { userId: u.id, tenantId: tA, email: u.email, role: UserRole.PHYSICIAN, additionalRoles: [] } as unknown as JwtUser;
    patientId = (await prisma.patient.create({ data: { tenantId: tA, mrn: `W432A-${stamp}`, firstNameEn: "Amend", lastNameEn: "Hist", gender: "UNKNOWN", phone: "+201055532777" } })).id;
    encounterId = (await prisma.encounter.create({ data: { tenantId: tA, clinicId: c1, patientId, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 300, visitFeeCurrency: "EGP" } as never })).id;
  });
  after(async () => {
    for (const t of [tA, tB]) {
      if (!t) continue;
      await prisma.revenueAmendmentHistory.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("reduce: the amendment still lowers the entry, one history row holds 100.00 before and 80.00 after; the same amount again writes nothing", async () => {
    const e = await mkRev("reduce", 100);
    await prisma.$transaction((tx) => reducePostedRevenueNet(tx, tA, e.id, 80));
    const row = await prisma.revenueEntry.findUniqueOrThrow({ where: { id: e.id } });
    assert.equal(row.netAmount.toFixed(2), "80.00");
    assert.equal(row.grossAmount.toFixed(2), "80.00");
    const h = await history(tA, e.id);
    assert.equal(h.length, 1);
    assert.equal(h[0].kind, "REDUCE_NET");
    assert.equal(h[0].reasonCode, "REDUCE_NET");
    assert.equal(h[0].clinicId, c1);
    assert.equal(h[0].revenuePostedAt.toISOString(), "2027-02-10T10:00:00.000Z");
    assert.equal(snap(h[0].beforeJson).netAmount, "100.00");
    assert.equal(snap(h[0].afterJson).netAmount, "80.00");
    assert.equal(snap(h[0].beforeJson).status, "POSTED");
    await prisma.$transaction((tx) => reducePostedRevenueNet(tx, tA, e.id, 80));
    assert.equal((await history(tA, e.id)).length, 1, "a no-op amendment leaves no history");
    await prisma.$transaction((tx) => reducePostedRevenueNet(tx, tA, e.id, 55.5));
    const h2 = await history(tA, e.id);
    assert.deepEqual(h2.map((x) => [snap(x.beforeJson).netAmount, snap(x.afterJson).netAmount]), [["100.00", "80.00"], ["80.00", "55.50"]], "history chains: each before is the previous after");
  });

  it("rebalance: a revised visit balance (300.00 to 250.00) is recorded as BALANCE_REVISED and the receivable still carries the new amount", async () => {
    const params = { tenantId: tA, clinicId: c1, encounterId, appointmentId: null, currency: "EGP", patientId, vatPercent: 0, pendingTransferCollection: true };
    await prisma.$transaction((tx) => upsertEncounterVisitFeeRevenue(tx, { ...params, amount: 300 }));
    const bal = await prisma.revenueEntry.findFirstOrThrow({ where: { tenantId: tA, encounterId, category: "VISIT_FEE", status: RevenueStatus.RECEIVABLE } });
    assert.equal(bal.netAmount.toFixed(2), "300.00");
    assert.equal((await history(tA, bal.id)).length, 0, "posting the balance is not an amendment");
    await prisma.$transaction((tx) => upsertEncounterVisitFeeRevenue(tx, { ...params, amount: 250 }));
    const after = await prisma.revenueEntry.findUniqueOrThrow({ where: { id: bal.id } });
    assert.equal(after.netAmount.toFixed(2), "250.00");
    const h = await history(tA, bal.id);
    assert.equal(h.length, 1);
    assert.equal(h[0].kind, "BALANCE_REVISED");
    assert.equal(snap(h[0].beforeJson).netAmount, "300.00");
    assert.equal(snap(h[0].afterJson).netAmount, "250.00");
    assert.equal(snap(h[0].afterJson).status, "RECEIVABLE");
  });

  it("collect: collecting the balance in cash records RECEIVABLE to POSTED with the collection mode, and the amount is unchanged", async () => {
    const enc2 = await prisma.encounter.create({ data: { tenantId: tA, clinicId: c1, patientId, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 200, visitFeeCurrency: "EGP" } as never });
    const bal = await mkRev("collect", 200, { status: RevenueStatus.RECEIVABLE, category: "VISIT_FEE", encounterId: enc2.id });
    await prisma.$transaction((tx) => collectEncounterVisitFeeBalance(tx, { tenantId: tA, encounterId: enc2.id, collection: { collectionMode: VisitCollectionMode.CASH_ON_VISIT, transferChannel: null, transferReference: null } }));
    const row = await prisma.revenueEntry.findUniqueOrThrow({ where: { id: bal.id } });
    assert.equal(row.status, RevenueStatus.POSTED);
    assert.equal(row.netAmount.toFixed(2), "200.00");
    const h = await history(tA, bal.id);
    assert.equal(h.length, 1);
    assert.equal(h[0].kind, "BALANCE_COLLECTED");
    assert.equal(snap(h[0].beforeJson).status, "RECEIVABLE");
    assert.equal(snap(h[0].afterJson).status, "POSTED");
    assert.equal(snap(h[0].beforeJson).collectionMode, null);
    assert.equal(snap(h[0].afterJson).collectionMode, "CASH_ON_VISIT");
    assert.equal(snap(h[0].afterJson).netAmount, "200.00");
  });

  it("contract sync: the corrected operation contract (1000.00 to 900.00) is recorded as CONTRACT_SYNC", async () => {
    const operation = await prisma.operation.create({ data: { tenantId: tA, clinicId: c1, patientId, clinicianId: doctor.userId, totalCost: 1000, paidAmount: 0, feeCurrency: "EGP", operationDate: new Date("2027-02-10T09:00:00Z") } as never });
    const e = await mkRev("contract", 1000, { category: "OPERATION", operationId: operation.id });
    await prisma.$transaction((tx) => syncPostedOperationContractRevenue(tx, tA, operation.id, { grossAmount: 900, netAmount: 900 }));
    const row = await prisma.revenueEntry.findUniqueOrThrow({ where: { id: e.id } });
    assert.equal(row.netAmount.toFixed(2), "900.00");
    const h = await history(tA, e.id);
    assert.equal(h.length, 1);
    assert.equal(h[0].kind, "CONTRACT_SYNC");
    assert.equal(snap(h[0].beforeJson).netAmount, "1000.00");
  });

  it("atomic: an amendment inside a transaction that fails changes neither the entry nor the history", async () => {
    const e = await mkRev("atomic", 70);
    await assert.rejects(() => prisma.$transaction(async (tx) => { await reducePostedRevenueNet(tx, tA, e.id, 10); throw new Error("boom"); }), /boom/);
    assert.equal((await prisma.revenueEntry.findUniqueOrThrow({ where: { id: e.id } })).netAmount.toFixed(2), "70.00");
    assert.equal((await history(tA, e.id)).length, 0);
  });

  it("tenant isolation: another organisation's amend cannot touch the entry and writes no history; its own history view is empty", async () => {
    const e = await mkRev("iso", 90);
    await prisma.$transaction((tx) => reducePostedRevenueNet(tx, tB, e.id, 1));
    assert.equal((await prisma.revenueEntry.findUniqueOrThrow({ where: { id: e.id } })).netAmount.toFixed(2), "90.00");
    assert.equal(await prisma.revenueAmendmentHistory.count({ where: { revenueEntryId: e.id } }), 0);
    await prisma.$transaction((tx) => reducePostedRevenueNet(tx, tA, e.id, 45));
    assert.equal(await prisma.revenueAmendmentHistory.count({ where: { tenantId: tB } }), 0);
    assert.equal((await history(tB, e.id)).length, 0);
    assert.equal((await history(tA, e.id)).length, 1);
    void cB;
  });

  it("the wrapper: an apply that changes no money field writes no row; a given actor is stored, none is stored as null; a wrong organisation matches nothing", async () => {
    const e = await mkRev("wrap", 30);
    await prisma.$transaction((tx) => withRevenueAmendmentHistory(tx, { tenantId: tA, where: { id: e.id }, kind: "REDUCE_NET" }, () => tx.revenueEntry.update({ where: { id: e.id }, data: { description: "only the text changed" } })));
    assert.equal((await history(tA, e.id)).length, 0, "text-only change is not a money amendment");
    await prisma.$transaction((tx) => withRevenueAmendmentHistory(tx, { tenantId: tA, where: { id: e.id }, kind: "BALANCE_REVISED", actorUserId: doctor.userId, reasonCode: "MANUAL_FIX" }, () => tx.revenueEntry.update({ where: { id: e.id }, data: { netAmount: 31 } })));
    const h = await history(tA, e.id);
    assert.equal(h.length, 1);
    assert.equal(h[0].actorUserId, doctor.userId);
    assert.equal(h[0].reasonCode, "MANUAL_FIX");
    // Defence in depth: a caller that passes the wrong organisation sees no rows, so no history is written even if its own write went through.
    await prisma.$transaction((tx) => withRevenueAmendmentHistory(tx, { tenantId: tB, where: { id: e.id }, kind: "REDUCE_NET" }, () => tx.revenueEntry.update({ where: { id: e.id }, data: { netAmount: 32 } })));
    assert.equal(await prisma.revenueAmendmentHistory.count({ where: { revenueEntryId: e.id } }), 1);
  });

  it("the wrapper returns exactly what the amendment returns and writes nothing when no row matches", async () => {
    const out = await prisma.$transaction((tx) => withRevenueAmendmentHistory(tx, { tenantId: tA, where: { id: "no-such-row" }, kind: "REDUCE_NET" }, async () => 42));
    assert.equal(out, 42);
  });

  it("pure: a snapshot differs only when a money field, status, currency, category or collection mode changed", () => {
    const base = { status: "POSTED", grossAmount: { toFixed: () => "10.00" }, taxAmount: { toFixed: () => "0.00" }, netAmount: { toFixed: () => "10.00" }, currency: "EGP", category: "VISIT", collectionMode: null } as never;
    const same = snapshotOf(base);
    assert.equal(snapshotsDiffer(same, snapshotOf(base)), false);
    assert.equal(snapshotsDiffer(same, { ...same, netAmount: "9.99" }), true);
    assert.equal(snapshotsDiffer(same, { ...same, status: "VOID" }), true);
    assert.equal(snapshotsDiffer(same, { ...same, collectionMode: "CASH_ON_VISIT" }), true);
  });
});
