/**
 * G01 S15 FG-11: doctor statements must not mix currencies.
 * All money figures are hand-computed integer amounts in minor/major units matching seeded amounts (tax 0):
 * market-currency line 1000 (or per test value) vs other-currency line at fixed distinct amounts, rule percent chosen per doctor.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, Prisma, RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { postRevenue } from "../compliance/post-revenue";
import { resolveMarketForTenant } from "../markets/market-resolver";
import type { PrismaService } from "../prisma/prisma.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import { periodRange, type StatementTotals } from "./revenue-share-engine";
import { RevenueShareService } from "./revenue-share.service";

const prisma = createPrismaClient();
const ps = prisma as unknown as PrismaService;
const share = new RevenueShareService(ps);

describe("FG-11 doctor statements respect statement currency (real Postgres)", () => {
  const stamp = Date.now();
  const period = "2027-04";
  let tenantId = "";
  let clinicId = "";
  let patientId = "";
  let currency = "";
  let otherCurrency = "";
  let inPeriod: Date;
  let owner: JwtUser;

  const mkDoctor = async (tag: string, percent: number) => {
    const u = await prisma.user.create({ data: { tenantId, email: `fg11.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: `Dr ${tag}`, role: UserRole.PHYSICIAN } });
    await share.createRule(tenantId, owner, { clinicianId: u.id, ruleType: "PERCENT", percent });
    return u.id;
  };

  const postFor = async (clinicianId: string, amount: number, currencyCode: string, tag: string) => {
    const ap = await prisma.appointment.create({
      data: {
        tenantId, clinicId, clinicianId, patientId, startsAt: inPeriod, endsAt: new Date(inPeriod.getTime() + 30 * 60_000),
        feeAmount: new Prisma.Decimal(amount), status: AppointmentStatus.COMPLETED,
      },
    });
    await prisma.$transaction((tx) =>
      postRevenue(tx, {
        tenantId, clinicId, category: "VISIT_FEE", grossAmount: amount, taxAmount: 0, netAmount: amount, currency: currencyCode,
        patientId, appointmentId: ap.id, postedAt: inPeriod, status: RevenueStatus.POSTED,
      }),
    );
    return tag;
  };

  const dbTotals = async (id: string): Promise<StatementTotals> =>
    (await prisma.doctorStatement.findUniqueOrThrow({ where: { id } })).totalsJson as unknown as StatementTotals;

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    tenantId = (
      await prisma.tenant.create({
        data: { name: `FG11 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: market.id, baseCurrency: market.defaultCurrency },
      })
    ).id;
    const marketInfo = await resolveMarketForTenant(ps, tenantId);
    currency = marketInfo.currency;
    otherCurrency = currency === "AED" ? "USD" : "AED";
    const range = periodRange(period, marketInfo.timezone);
    inPeriod = new Date(range.start.getTime() + 5 * 86_400_000);
    clinicId = (
      await prisma.clinic.create({
        data: {
          tenantId, nameEn: `FG11 Branch ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع",
          locationUrl: "https://maps.example/fg11", timezone: base.timezone, phone: base.phone, email: `fg11.${stamp}@example.com`,
          licenseNumber: `FG11-${stamp}`, defaultCurrency: currency,
        },
      })
    ).id;
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `FG11-${stamp}`, firstNameEn: "Cur", lastNameEn: "Test", gender: "UNKNOWN", phone: "+201055509911" } })).id;
    const ou = await prisma.user.create({ data: { tenantId, email: `fg11.owner.${stamp}@example.com`, passwordHash: "x", displayName: "Owner", role: UserRole.GROUP_ADMIN } });
    owner = { userId: ou.id, tenantId, email: ou.email, role: UserRole.GROUP_ADMIN, additionalRoles: [] } as unknown as JwtUser;
  });

  after(async () => {
    await prisma.doctorStatement.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("statements list excludes other-currency lines while reconciliation keeps all-currency ledger totals balanced", async () => {
    const dr = await mkDoctor("s1", 40);
    await postFor(dr, 1000, currency, "egp");
    await postFor(dr, 600, otherCurrency, "other");

    const list = await share.statements(tenantId, owner, period);
    const s = list.statements.find((x) => x.clinicianId === dr)!;
    assert.ok(s, "statement exists for doctor");
    assert.equal(s.currency, currency);
    assert.equal(s.totals.collectedNet, 1000, "other-currency 600 must not enter a statement in statement currency");
    assert.equal(s.totals.doctorShare, 400, "40% of 1000 only, never 40% of 1600");
    assert.equal(s.totals.lineCount, 1);

    const rec = await share.reconciliation(tenantId, owner, period);
    assert.equal(rec.balanced, true);
    const marketInfo = await resolveMarketForTenant(ps, tenantId);
    const range = periodRange(period, marketInfo.timezone);
    const sum = await prisma.revenueEntry.aggregate({
      where: { tenantId, status: RevenueStatus.POSTED, postedAt: { gte: range.start, lt: range.end }, currency: { in: [currency, otherCurrency] } },
      _sum: { netAmount: true },
    });
    assert.ok(Number(sum._sum.netAmount) >= 1600 && rec.revenueNet >= 1600, "ledger reconciliation still accounts for both currencies (at least 1000 + 600)");
  });

  it("addAdjustment recomputes draft totals without pulling in other-currency rows", async () => {
    const dr = await mkDoctor("s2", 50);
    await postFor(dr, 800, currency, "egp");
    await postFor(dr, 300, otherCurrency, "other");
    const list = await share.statements(tenantId, owner, period);
    const s = list.statements.find((x) => x.clinicianId === dr)!;
    await prisma.doctorStatement.update({ where: { id: s.id }, data: { totalsJson: { collectedNet: 9999 } as never } });

    await share.addAdjustment(tenantId, owner, s.id, { amount: 20, note: "Manual correction" });
    const afterRow = await dbTotals(s.id);
    assert.equal(afterRow.collectedNet, 800, "adjustment recompute must stay in statement currency");
  });

  it("approve recomputes with currency filter even for other-currency rows arriving after draft list, and locks result", async () => {
    const dr = await mkDoctor("s3", 25);
    await postFor(dr, 1200, currency, "egp");
    const list = await share.statements(tenantId, owner, period);
    const s = list.statements.find((x) => x.clinicianId === dr)!;
    await postFor(dr, 700, otherCurrency, "late-other");

    const approved = await share.approve(tenantId, owner, s.id);
    assert.equal(approved.status, "APPROVED");
    assert.equal(approved.totals.collectedNet, 1200, "approve must not mix the 700 other-currency row");
    assert.equal((await dbTotals(s.id)).collectedNet, 1200);

    const again = await share.statements(tenantId, owner, period);
    assert.equal(again.statements.find((x) => x.id === s.id)!.totals.collectedNet, 1200);
  });

  it("pre-existing APPROVED mixed row stays locked and unchanged; mixed DRAFT row is cleaned on read", async () => {
    const drApproved = await mkDoctor("s4a", 30);
    await postFor(drApproved, 1000, currency, "egp");
    const drDraft = await mkDoctor("s4b", 30);
    await postFor(drDraft, 1000, currency, "egp");
    await postFor(drDraft, 700, otherCurrency, "draft-other");

    const initial = await share.statements(tenantId, owner, period);
    const apRow = initial.statements.find((x) => x.clinicianId === drApproved)!;
    await prisma.doctorStatement.update({
      where: { id: apRow.id },
      data: { status: "APPROVED", approvedBy: owner.userId, approvedAt: new Date(), totalsJson: { ...(apRow.totals as object), collectedNet: 1700, doctorShare: 510 } as never },
    });
    await prisma.doctorStatement.upsert({
      where: { tenantId_clinicianId_periodKey: { tenantId, clinicianId: drDraft, periodKey: period } },
      create: { tenantId, clinicianId: drDraft, periodKey: period, currency, totalsJson: { collectedNet: 4242 } as never },
      update: { totalsJson: { collectedNet: 4242 } as never },
    });

    const afterList = await share.statements(tenantId, owner, period);
    const locked = afterList.statements.find((x) => x.clinicianId === drApproved)!;
    assert.equal(locked.status, "APPROVED");
    assert.equal(locked.totals.collectedNet, 1700, "locked historical approved rows are never silently rewritten");
    const draft = afterList.statements.find((x) => x.clinicianId === drDraft)!;
    assert.equal(draft.totals.collectedNet, 1000, "dirty mixed draft row recomputes clean on read");
  });

  it("pdf draft recompute updates stored totals in statement currency only", async () => {
    const dr = await mkDoctor("s5", 50);
    await postFor(dr, 500, currency, "egp");
    await postFor(dr, 250, otherCurrency, "other");
    const list = await share.statements(tenantId, owner, period);
    const s = list.statements.find((x) => x.clinicianId === dr)!;
    await prisma.doctorStatement.update({ where: { id: s.id }, data: { totalsJson: { collectedNet: 8888 } as never } });

    const pdf = await share.pdf(tenantId, owner, s.id);
    assert.ok(Buffer.isBuffer(pdf.pdf) && pdf.pdf.length > 0);
    assert.equal((await dbTotals(s.id)).collectedNet, 500, "recomputeOne inside pdf must filter by statement currency");
  });
});
