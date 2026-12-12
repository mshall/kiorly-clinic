/**
 * E41 Ratings and reputation (Phase 0 estimate-engine test pass): review reading and replying, real Postgres, real KiorexReviewsService.
 * Another organisation cannot list or reply to this organisation's reviews (id guessing); a hidden (moderated) review is never listed; a reply is bounded and
 * leaves exactly one outbox event per post; a role that cannot manage the clinic cannot reply.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { MarketplaceReviewsService } from "./kiorly-reviews.service";
import { MarketplaceListingService } from "./marketplace-listing.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const outbox = new OutboxEventService(p);
const svc = new MarketplaceReviewsService(p, {} as never, new MarketplaceListingService(p, outbox), outbox, new AuditService(p));
const stamp = Date.now();
const refused = (e: unknown) => [403, 404].includes((e as { status?: number }).status ?? 0);

describe("E41 reviews: isolation, moderation and reply rules", () => {
  const tenants: string[] = [];
  let A = { t: "", clinic: "", admin: null as unknown as JwtUser, desk: null as unknown as JwtUser, visible: "", hidden: "" };
  let B = { t: "", clinic: "", admin: null as unknown as JwtUser, review: "" };
  async function org(tag: string) {
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const t = (await prisma.tenant.create({ data: { name: `E41 ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id; tenants.push(t);
    const clinic = (await prisma.clinic.create({ data: { tenantId: t, nameEn: `E41 ${tag}`, nameAr: "ف", country: base.country, city: base.city, addressEn: "S", addressAr: "ش", locationUrl: "https://maps.example/e41", timezone: base.timezone, phone: base.phone, email: `e41.${tag}.${stamp}@example.com`, licenseNumber: `E41-${tag}-${stamp}`, defaultCurrency: base.defaultCurrency } })).id;
    const mk = async (role: UserRole, n: string) => { const u = await prisma.user.create({ data: { tenantId: t, email: `e41.${tag}.${n}.${stamp}@example.com`, passwordHash: "x", displayName: n, role } }); return { id: u.id, jwt: { userId: u.id, tenantId: t, email: u.email, role, additionalRoles: [], isTenantOwner: role === UserRole.GROUP_ADMIN } as unknown as JwtUser }; };
    const admin = await mk(UserRole.GROUP_ADMIN, "admin"), desk = await mk(UserRole.RECEPTIONIST, "desk"), doc = await mk(UserRole.PHYSICIAN, "dr");
    const review = (n: string, status: string) => prisma.kiorexReview.create({ data: { tenantId: t, clinicId: clinic, clinicianId: doc.id, kiorexReviewId: `kxr-${tag}-${n}-${stamp}`, appointmentId: `apt-${tag}-${n}`, rating: 5, comment: `c ${tag} ${n}`, moderationStatus: status, reviewedAt: new Date() } }).then((r) => r.id);
    return { t, clinic, admin: admin.jwt, desk: desk.jwt, visible: await review("v", "VISIBLE"), hidden: await review("h", "HIDDEN") };
  }
  before(async () => { await prisma.$connect(); A = await org("A"); const b = await org("B"); B = { t: b.t, clinic: b.clinic, admin: b.admin, review: b.visible }; });
  after(async () => { for (const id of tenants) { await prisma.outboxEvent.deleteMany({ where: { tenantId: id } }).catch(() => undefined); await prisma.auditLog.deleteMany({ where: { tenantId: id } }).catch(() => undefined); await prisma.tenant.delete({ where: { id } }).catch(() => undefined); } await prisma.$disconnect(); });

  it("A lists only A's visible reviews; a HIDDEN review is never listed; B's clinic id is not listable by A", async () => {
    const r = await svc.listForClinic(A.admin, A.clinic);
    assert.deepEqual(r.reviews.map((x) => x.id), [A.visible]);
    await assert.rejects(() => svc.listForClinic(A.admin, B.clinic), refused);
  });

  it("A cannot reply to B's review by guessing its id, and B's review is unchanged", async () => {
    await assert.rejects(() => svc.reply(A.admin, B.review, "thanks for coming"), refused);
    assert.equal((await prisma.kiorexReview.findUniqueOrThrow({ where: { id: B.review } })).replyText, null);
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId: B.t } }), 0);
  });

  it("a reply is bounded (2 to 1000 characters), refused for a role that cannot manage the clinic, and queues exactly one event per post", async () => {
    await assert.rejects(() => svc.reply(A.admin, A.visible, "x"), /Reply must be/);
    await assert.rejects(() => svc.reply(A.admin, A.visible, "y".repeat(1001)), /Reply must be/);
    await assert.rejects(() => svc.reply(A.desk, A.visible, "thank you"), /Clinic admin role required/); // refused (as a 400, not 403: noted in the evidence doc)
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId: A.t } }), 0);
    await svc.reply(A.admin, A.visible, "thank you for your feedback");
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId: A.t } }), 1);
    assert.equal((await prisma.kiorexReview.findUniqueOrThrow({ where: { id: A.visible } })).replyText, "thank you for your feedback");
  });
});
