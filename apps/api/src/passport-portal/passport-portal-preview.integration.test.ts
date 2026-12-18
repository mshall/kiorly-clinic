/**
 * Staff draft preview of the branded page, real Postgres. The preview shows an UNPUBLISHED profile exactly as the public projection, writes nothing,
 * is 404 with the flag OFF, refused for the wrong role, and never shows another organisation. Synthetic data only.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { PassportPortalService } from "./passport-portal.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const suffix = `${Date.now()}`.slice(-8);
const staff = (w: ThWorld, role: UserRole = UserRole.CLINIC_ADMIN): JwtUser => ({ userId: w.doctor.row.id, tenantId: w.tenantId, email: "x@example.com", role, additionalRoles: [] }) as JwtUser;
const flagged = (on: boolean) => new PassportPortalService(prisma as unknown as PrismaService, { isEnabled: async () => on } as never);

describe("staff portal preview", () => {
  let a: ThWorld, b: ThWorld;
  before(async () => { await prisma.$connect(); a = await buildThWorld(prisma, `${suffix}7`); b = await buildThWorld(prisma, `${suffix}8`); });
  after(async () => {
    for (const x of [a, b]) if (x) {
      await prisma.passportPortalProfile.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: x.tenantId } }).catch(() => undefined);
      await prisma.market.delete({ where: { id: x.marketId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("no profile yet: empty state with the fields to fill, and nothing is created", async () => {
    const r = await flagged(true).previewPortal(a.tenantId, staff(a));
    assert.equal(r.preview, true); assert.equal(r.portal, null); assert.equal(r.status, null);
    assert.ok(r.emptyState!.missingFields.includes("displayName"));
    assert.equal(await prisma.passportPortalProfile.count({ where: { tenantId: a.tenantId } }), 0);
  });

  it("an unpublished draft previews as the public projection, public stays 404, and the preview writes nothing", async () => {
    const svc = flagged(true);
    const slug = `pv-${suffix}`;
    await svc.upsertPortal(a.tenantId, staff(a), { slug, displayName: "Preview Clinic", services: [{ name: "Visit", priceMinor: 100, currency: "EGP" }] });
    const before = await prisma.passportPortalProfile.findUnique({ where: { tenantId: a.tenantId } });
    const r = await svc.previewPortal(a.tenantId, staff(a));
    assert.equal(r.status, "DRAFT"); assert.equal(r.published, false); assert.equal(r.preview, true); assert.equal(r.noindex, true);
    assert.equal((r.portal as unknown as { displayName: string }).displayName, "Preview Clinic");
    assert.ok(!("tenantId" in (r.portal as object)) && !("allowedWidgetOrigins" in (r.portal as object)) && !("id" in (r.portal as object)));
    assert.equal(await svc.publicPortal(slug), null);
    const after = await prisma.passportPortalProfile.findUnique({ where: { tenantId: a.tenantId } });
    assert.deepEqual(after, before); // identical row: no status flip, no publishedAt, no updatedAt change
    assert.equal(after!.status, "DRAFT");
  });

  it("negative paths: flag OFF is 404, wrong role is 403, another organisation never sees this profile", async () => {
    await assert.rejects(() => flagged(false).previewPortal(a.tenantId, staff(a)), NotFoundException);
    await assert.rejects(() => flagged(true).previewPortal(a.tenantId, staff(a, UserRole.RECEPTIONIST)), ForbiddenException);
    const other = await flagged(true).previewPortal(b.tenantId, staff(b));
    assert.equal(other.portal, null); // b has no profile; a's draft is not reachable through b's tenant
  });
});
