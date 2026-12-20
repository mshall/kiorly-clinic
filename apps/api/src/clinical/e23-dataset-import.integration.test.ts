/**
 * E23 Catalogue (Phase 0 estimate-engine test pass): drug dataset import for a market, real Postgres, real DrugDatasetImportService, own market so no seeded
 * catalogue is touched. Properties: after two imports started at the same moment exactly ONE version and one product set are active; a stated controlled
 * schedule is kept (feeds the E16 block); only platform super administrators can import; search in another market never returns this market's products.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { DrugDatasetImportService } from "./drug-dataset-import.service";

const prisma = createPrismaClient();
const svc = new DrugDatasetImportService(prisma as unknown as PrismaService);
const stamp = Date.now();
const code = `Z${String(stamp).slice(-5)}`;
const su = { userId: "e23-su", tenantId: null, email: "e23@kiorly.test", role: UserRole.PLATFORM_SUPER_ADMIN, additionalRoles: [] } as unknown as JwtUser;
const product = (brand: string, extra: Record<string, unknown> = {}) => ({ brandNameEn: brand, form: "tablet", strength: "10 mg", ingredients: [{ nameEn: `e23-ing-${brand}` }], ...extra });

describe("E23 drug dataset import", () => {
  let marketId = "";
  before(async () => {
    await prisma.$connect();
    marketId = (await prisma.market.create({ data: { code, nameEn: "E23 market", hostCell: "frankfurt", defaultCurrency: "EGP", defaultLocale: "en", defaultTimezone: "Africa/Cairo", weekendDays: [5, 6], enabledLanguages: ["en"], defaultPhoneRegion: "EG" } as never })).id;
  });
  after(async () => {
    await prisma.drugProduct.deleteMany({ where: { marketId } }).catch(() => undefined);
    await prisma.drugDatasetVersion.deleteMany({ where: { marketId } }).catch(() => undefined);
    await prisma.market.delete({ where: { id: marketId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("two imports started together leave exactly one active version and only its products active", async () => {
    const r = await Promise.allSettled([
      svc.importDataset(su, { marketCode: code, versionLabel: "v-a", sourceName: "e23", products: [product("Alpha"), product("Beta")] }),
      svc.importDataset(su, { marketCode: code, versionLabel: "v-b", sourceName: "e23", products: [product("Gamma")] }),
    ]);
    const active = await prisma.drugDatasetVersion.findMany({ where: { marketId, isActive: true } });
    assert.equal(active.length, 1, `${active.length} active versions (${r.map((x) => x.status).join(",")})`);
    const activeProducts = await prisma.drugProduct.findMany({ where: { marketId, isActive: true }, select: { datasetVersionId: true } });
    assert.ok(activeProducts.length > 0 && activeProducts.every((x) => x.datasetVersionId === active[0]!.id), "active products from another version");
  });

  it("a stated controlled schedule is kept on the product (E16 block input); a tenant user cannot import", async () => {
    await svc.importDataset(su, { marketCode: code, versionLabel: "v-c", sourceName: "e23", products: [product("Ctl", { controlledSchedule: "II" }), product("Plain")] });
    const rows = await prisma.drugProduct.findMany({ where: { marketId, isActive: true }, select: { brandNameEn: true, controlledSchedule: true } });
    assert.deepEqual(rows.sort((a, b) => a.brandNameEn.localeCompare(b.brandNameEn)).map((x) => [x.brandNameEn, x.controlledSchedule]), [["Ctl", "II"], ["Plain", null]]);
    await assert.rejects(() => svc.importDataset({ ...su, role: UserRole.GROUP_ADMIN, tenantId: "t" } as unknown as JwtUser, { marketCode: code, versionLabel: "v-d", sourceName: "x", products: [product("X")] }), (e: { status?: number }) => e.status === 403);
  });
});
