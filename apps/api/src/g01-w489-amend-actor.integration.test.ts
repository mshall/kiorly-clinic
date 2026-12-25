/**
 * G01 S15-R056 (W489, FG-08 step 2): the staff member behind a visit-fee or contract amendment is stored in the amendment history.
 * Hand values: balance 300.00 revised to 250.00 by user A; balance 200.00 collected by user A; operation contract 1000.00 corrected to 900.00 by user A;
 * the same helpers without an actor (system paths) store null. Real Postgres, synthetic organisation.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RevenueStatus, UserRole, VisitCollectionMode } from "@prisma/client";
import { collectEncounterVisitFeeBalance, upsertEncounterVisitFeeRevenue } from "./common/visit-fee-ledger";
import { syncPostedOperationContractRevenue } from "./compliance/operation-revenue-ledger";
import { createPrismaClient } from "./prisma/create-prisma-client";

const prisma = createPrismaClient();
const stamp = Date.now();

describe("W489 amendment history records the actor", () => {
  let t = "", clinicId = "", patientId = "", userId = "";
  const history = (entryId: string) => prisma.revenueAmendmentHistory.findMany({ where: { tenantId: t, revenueEntryId: entryId }, orderBy: { amendedAt: "asc" } });
  const encounter = async (fee: number) => (await prisma.encounter.create({ data: { tenantId: t, clinicId, patientId, clinicianId: userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: fee, visitFeeCurrency: "EGP" } as never })).id;

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    t = (await prisma.tenant.create({ data: { name: `W489 actor ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId: t, nameEn: "W489 actor", nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w489a", timezone: base.timezone, phone: base.phone, email: `w489.actor.${stamp}@example.com`, licenseNumber: `W489A-${stamp}`, defaultCurrency: "EGP" } })).id;
    userId = (await prisma.user.create({ data: { tenantId: t, email: `w489.actor.user.${stamp}@example.com`, passwordHash: "x", displayName: "Desk", role: UserRole.RECEPTIONIST } })).id;
    patientId = (await prisma.patient.create({ data: { tenantId: t, mrn: `W489A-${stamp}`, firstNameEn: "Act", lastNameEn: "Or", gender: "UNKNOWN", phone: "+201055548902" } })).id;
  });
  after(async () => {
    await prisma.revenueAmendmentHistory.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("a revised visit balance stores the user; the same revision by a system path stores null", async () => {
    const encounterId = await encounter(300);
    const params = { tenantId: t, clinicId, encounterId, appointmentId: null, currency: "EGP", patientId, vatPercent: 0, pendingTransferCollection: true };
    await prisma.$transaction((tx) => upsertEncounterVisitFeeRevenue(tx, { ...params, amount: 300 }));
    const bal = await prisma.revenueEntry.findFirstOrThrow({ where: { tenantId: t, encounterId, category: "VISIT_FEE", status: RevenueStatus.RECEIVABLE } });
    await prisma.$transaction((tx) => upsertEncounterVisitFeeRevenue(tx, { ...params, amount: 250, actorUserId: userId }));
    await prisma.$transaction((tx) => upsertEncounterVisitFeeRevenue(tx, { ...params, amount: 220 }));
    const h = await history(bal.id);
    assert.deepEqual(h.map((r) => [r.kind, r.actorUserId]), [["BALANCE_REVISED", userId], ["BALANCE_REVISED", null]]);
  });

  it("collecting the balance stores the collecting user", async () => {
    const encounterId = await encounter(200);
    const bal = await prisma.revenueEntry.create({ data: { tenantId: t, clinicId, category: "VISIT_FEE", description: "w489 collect", grossAmount: 200, taxAmount: 0, netAmount: 200, currency: "EGP", postedAt: new Date("2027-02-10T10:00:00Z"), status: RevenueStatus.RECEIVABLE, encounterId } as never });
    await prisma.$transaction((tx) => collectEncounterVisitFeeBalance(tx, { tenantId: t, encounterId, collection: { collectionMode: VisitCollectionMode.CASH_ON_VISIT, transferChannel: null, transferReference: null }, actorUserId: userId }));
    const h = await history(bal.id);
    assert.deepEqual(h.map((r) => [r.kind, r.actorUserId]), [["BALANCE_COLLECTED", userId]]);
  });

  it("a corrected operation contract stores the admin; without one it stores null", async () => {
    const mk = async (tag: string) => {
      const operation = await prisma.operation.create({ data: { tenantId: t, clinicId, patientId, clinicianId: userId, totalCost: 1000, paidAmount: 0, feeCurrency: "EGP", operationDate: new Date("2027-02-10T09:00:00Z") } as never });
      const e = await prisma.revenueEntry.create({ data: { tenantId: t, clinicId, category: "OPERATION", description: `w489 ${tag}`, grossAmount: 1000, taxAmount: 0, netAmount: 1000, currency: "EGP", postedAt: new Date("2027-02-10T10:00:00Z"), status: RevenueStatus.POSTED, operationId: operation.id } as never });
      return { operation, e };
    };
    const a = await mk("with actor");
    await prisma.$transaction((tx) => syncPostedOperationContractRevenue(tx, t, a.operation.id, { grossAmount: 900, netAmount: 900 }, userId));
    assert.deepEqual((await history(a.e.id)).map((r) => [r.kind, r.actorUserId]), [["CONTRACT_SYNC", userId]]);
    const b = await mk("system");
    await prisma.$transaction((tx) => syncPostedOperationContractRevenue(tx, t, b.operation.id, { grossAmount: 900, netAmount: 900 }));
    assert.deepEqual((await history(b.e.id)).map((r) => r.actorUserId), [null]);
  });
});
