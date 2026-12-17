import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Gender, UserRole } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import { DashboardService } from "./dashboard.service";

const prisma = createPrismaClient();
const ps = prisma as unknown as PrismaService;

/** The dashboard trend counts this organisation's finalized visits and posted money per clinic day. Synthetic data only. */
describe("dashboard trend (visits and collected per day)", () => {
  const suffix = `${Date.now()}`;
  const NOW = new Date("2026-12-17T10:00:00Z");
  const ids: string[] = [];
  let a: { tenantId: string; clinicId: string; userId: string; patientId: string };
  let b: { tenantId: string; clinicId: string; userId: string; patientId: string };

  async function seed(tag: string) {
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const tenant = await prisma.tenant.create({
      data: {
        name: `e2e_trend_${tag}_${suffix}`, nameAr: "اتجاه", deploymentCell: "frankfurt", marketId: market.id,
        clinics: { create: { nameEn: "Main", nameAr: "الرئيسي", country: "EG", city: "Cairo", addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/t", phone: "201000000008", email: `trend.${tag}.${suffix}@example.com`, licenseNumber: "L-8", defaultCurrency: "EGP" } },
      },
      include: { clinics: true },
    });
    ids.push(tenant.id);
    const u = await prisma.user.create({ data: { tenantId: tenant.id, email: `trend.${tag}.${suffix}@example.com`, displayName: "Dr T", role: UserRole.PHYSICIAN, isTenantOwner: true, passwordHash: "x" } });
    const p = await prisma.patient.create({ data: { tenantId: tenant.id, mrn: `T${tag}${suffix}`, firstNameEn: "Test", lastNameEn: "Patient", gender: Gender.F, phone: "201000000001" } });
    return { tenantId: tenant.id, clinicId: tenant.clinics[0]!.id, userId: u.id, patientId: p.id };
  }
  const visit = (x: typeof a, at: string) => prisma.encounter.create({ data: { tenantId: x.tenantId, clinicId: x.clinicId, patientId: x.patientId, clinicianId: x.userId, status: "FINALIZED", visitType: "CONSULT", finalizedAt: new Date(at) } });
  const pay = (x: typeof a, at: string, net: number, currency = "EGP") => prisma.revenueEntry.create({ data: { tenantId: x.tenantId, clinicId: x.clinicId, category: "VISIT", grossAmount: net, taxAmount: 0, netAmount: net, currency, postedAt: new Date(at), status: "POSTED" } });

  before(async () => {
    await prisma.$connect();
    a = await seed("a"); b = await seed("b");
    await visit(a, "2026-12-17T08:00:00Z"); await visit(a, "2026-12-17T09:00:00Z");
    await visit(a, "2026-12-16T22:30:00Z"); // already 17 Dec 00:30 in Cairo
    await visit(a, "2026-12-03T08:00:00Z"); // 14 days before today: inside the previous period
    await visit(b, "2026-12-17T08:00:00Z"); // another organisation
    await pay(a, "2026-12-17T08:00:00Z", 300); await pay(a, "2026-12-10T08:00:00Z", 100); await pay(b, "2026-12-17T08:00:00Z", 999);
  });
  after(async () => {
    for (const id of ids) await prisma.tenant.delete({ where: { id } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  const svc = () => new DashboardService(ps, {} as never);

  it("counts visits per clinic day, scoped to the organisation, with zeros for quiet days", async () => {
    const r = await svc().trend(a.tenantId, UserRole.GROUP_ADMIN, "14", undefined, NOW);
    assert.equal(r.visits.length, 14); assert.equal(r.previousVisits.length, 14); assert.equal(r.labels.length, 14);
    assert.equal(r.labels[13], "2026-12-17");
    assert.equal(r.visits[13], 3, "two on the day plus the 22:30Z one that is the 17th in Cairo");
    assert.equal(r.visits.reduce((x, y) => x + y, 0), 3, "the other organisation's visit is not counted");
    assert.ok(r.visits.filter((n) => n === 0).length >= 12);
    assert.equal(r.previousVisits.reduce((x, y) => x + y, 0), 1);
  });
  it("shows money in one currency to finance roles only", async () => {
    const r = await svc().trend(a.tenantId, UserRole.GROUP_ADMIN, "14", undefined, NOW);
    assert.equal(r.currency, "EGP"); assert.equal(r.collected![13], 300); assert.equal(r.collected!.reduce((x, y) => x + y, 0), 400);
    const n = await svc().trend(a.tenantId, UserRole.PHYSICIAN, "14", undefined, NOW);
    assert.equal(n.collected, null); assert.equal(n.currency, null);
  });
  it("gives no money total when the window mixes currencies", async () => {
    await pay(a, "2026-12-15T08:00:00Z", 50, "AED");
    const r = await svc().trend(a.tenantId, UserRole.GROUP_ADMIN, "14", undefined, NOW);
    assert.equal(r.collected, null);
  });
});
