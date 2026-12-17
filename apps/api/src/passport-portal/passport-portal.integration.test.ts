/**
 * PASSPORT_SCALE_01 ps-03, real Postgres. Check-in codes (single use under a concurrent double scan, wrong branch, expiry, re-issue revokes), branded portal
 * (draft is invisible publicly, publish exposes only the projection, unpublish hides it, slug owned by one tenant), inbox (dedupe, transitions, snooze),
 * activation invitations (decline blocks, no medical source) and tenant isolation. Synthetic data only; nothing is sent anywhere.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { AppointmentStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { PassportPortalService } from "./passport-portal.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const svc = new PassportPortalService(prisma as unknown as PrismaService);
const suffix = `${Date.now()}`.slice(-8);
const staff = (w: ThWorld, role: UserRole = UserRole.CLINIC_ADMIN): JwtUser => ({ userId: w.doctor.row.id, tenantId: w.tenantId, email: "x@example.com", role, additionalRoles: [] }) as JwtUser;

describe("ps-03 Passport front door", () => {
  let a: ThWorld, b: ThWorld;
  before(async () => { await prisma.$connect(); a = await buildThWorld(prisma, `${suffix}1`); b = await buildThWorld(prisma, `${suffix}2`); });
  after(async () => {
    for (const x of [a, b]) if (x) {
      for (const t of ["passportCheckinCode", "passportInboxItem", "passportTouchpointInvite", "passportPortalProfile"] as const) await (prisma as never as Record<string, { deleteMany: (q: unknown) => Promise<unknown> }>)[t].deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: x.tenantId } }).catch(() => undefined);
      await prisma.market.delete({ where: { id: x.marketId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  async function appt(w: ThWorld) {
    const base = Date.now() + 3_600_000;
    return prisma.appointment.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: w.patient.id, clinicianId: w.doctor.row.id, startsAt: new Date(base), endsAt: new Date(base + 300_000), feeAmount: 0, status: AppointmentStatus.CONFIRMED } as never });
  }

  it("a personal code works once: two concurrent scans give exactly one success; the loser is told the code is not accepted", async () => {
    const ap = await appt(a);
    const { code } = await svc.issuePersonalCode(a.tenantId, staff(a), ap.id);
    const results = await Promise.allSettled([svc.redeemPersonalCode(a.tenantId, staff(a), code, a.clinicId), svc.redeemPersonalCode(a.tenantId, staff(a), code, a.clinicId)]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const lost = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    assert.ok(lost.reason instanceof BadRequestException || lost.reason instanceof ConflictException);
    const ok = results.find((r) => r.status === "fulfilled") as PromiseFulfilledResult<{ appointmentId: string }>;
    assert.equal(ok.value.appointmentId, ap.id);
  });

  it("wrong branch and another organisation are refused; the raw code is never stored; re-issuing revokes the previous code", async () => {
    const ap = await appt(a);
    const first = await svc.issuePersonalCode(a.tenantId, staff(a), ap.id);
    await assert.rejects(() => svc.redeemPersonalCode(a.tenantId, staff(a), first.code, "some-other-branch"), (e: unknown) => e instanceof BadRequestException);
    await assert.rejects(() => svc.redeemPersonalCode(b.tenantId, staff(b), first.code, b.clinicId), (e: unknown) => e instanceof BadRequestException);
    const stored = await prisma.passportCheckinCode.findMany({ where: { tenantId: a.tenantId, appointmentId: ap.id } });
    assert.ok(stored.every((r) => r.codeHash !== first.code && !r.codeHash.includes(first.code)));
    const second = await svc.issuePersonalCode(a.tenantId, staff(a), ap.id);
    await assert.rejects(() => svc.redeemPersonalCode(a.tenantId, staff(a), first.code, a.clinicId), (e: unknown) => e instanceof BadRequestException);
    assert.equal((await svc.redeemPersonalCode(a.tenantId, staff(a), second.code, a.clinicId)).appointmentId, ap.id);
  });

  it("an expired code is refused; a role without front-desk rights cannot issue", async () => {
    const ap = await appt(a);
    const t0 = new Date(Date.now() - 3_600_000);
    const { code } = await svc.issuePersonalCode(a.tenantId, staff(a), ap.id, t0);
    await assert.rejects(() => svc.redeemPersonalCode(a.tenantId, staff(a), code, a.clinicId), (e: unknown) => e instanceof BadRequestException);
    await assert.rejects(() => svc.issuePersonalCode(a.tenantId, staff(a, UserRole.PHYSICIAN), ap.id), ForbiddenException);
  });

  it("the facility code differs by branch and never carries a patient", async () => {
    const f = await svc.facilityCodeFor(a.tenantId, staff(a), a.clinicId);
    assert.equal(f.scope, "FACILITY_CONTEXT_ONLY");
    assert.match(f.code, /^F-[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    await assert.rejects(() => svc.facilityCodeFor(a.tenantId, staff(a), b.clinicId));
  });

  it("branded portal: a draft has no public face, publish exposes only the projection, unpublish hides it, and a slug belongs to one organisation", async () => {
    const slug = `noor-${suffix}`;
    const draft = await svc.upsertPortal(a.tenantId, staff(a), { slug, displayName: "Al Noor", services: [{ name: "Consultation", priceMinor: 30000, currency: "EGP" }], hours: "9-5" });
    assert.equal(draft.status, "DRAFT");
    assert.equal(await svc.publicPortal(slug), null);
    await svc.setPortalStatus(a.tenantId, staff(a), "PUBLISHED");
    const pub = (await svc.publicPortal(slug)) as Record<string, unknown>;
    assert.equal(pub.displayName, "Al Noor");
    assert.ok(!("tenantId" in pub) && !("allowedWidgetOrigins" in pub) && !("returnHosts" in pub) && !("id" in pub));
    await svc.setPortalStatus(a.tenantId, staff(a), "UNPUBLISHED");
    assert.equal(await svc.publicPortal(slug), null);
    await assert.rejects(() => svc.upsertPortal(b.tenantId, staff(b), { slug, displayName: "Impostor" }), ConflictException);
    await assert.rejects(() => svc.upsertPortal(b.tenantId, staff(b), { slug: "admin", displayName: "x" }), BadRequestException);
    await assert.rejects(() => svc.upsertPortal(b.tenantId, staff(b), { slug: `ok-${suffix}`, displayName: "x", allowedWidgetOrigins: ["http://insecure.example"] }), BadRequestException);
  });

  it("flag OFF for the organisation: a published portal answers like an unknown slug", async () => {
    const slug = `flagged-${suffix}`;
    await svc.upsertPortal(b.tenantId, staff(b), { slug, displayName: "Flagged", services: [{ name: "Visit", priceMinor: 100, currency: "EGP" }] });
    await svc.setPortalStatus(b.tenantId, staff(b), "PUBLISHED");
    const off = new PassportPortalService(prisma as unknown as PrismaService, { isEnabled: async () => false } as never);
    const on = new PassportPortalService(prisma as unknown as PrismaService, { isEnabled: async () => true } as never);
    assert.equal(await off.publicPortal(slug), null);
    assert.equal(((await on.publicPortal(slug)) as unknown as { displayName: string }).displayName, "Flagged");
    await svc.setPortalStatus(b.tenantId, staff(b), "UNPUBLISHED");
  });

  it("portal extras: physicians, own branches, social, booking and widget origin restriction; nothing from another organisation", async () => {
    const slug = `extras-${suffix}`;
    await svc.upsertPortal(a.tenantId, staff(a), {
      slug, displayName: "Extras", services: [{ name: "Visit", priceMinor: 100, currency: "EGP" }], physicians: [{ name: "Dr A", specialty: "ENT", clinicianId: a.doctor.row.id }],
      locationClinicIds: [a.clinicId], social: { whatsapp: "+201001234567", instagram: "https://instagram.com/x" }, booking: { enabled: true, url: "https://book.example.test/a" },
      returnHosts: ["book.example.test"], allowedWidgetOrigins: ["https://clinic.example.test"],
    });
    await svc.setPortalStatus(a.tenantId, staff(a), "PUBLISHED");
    const pub = (await svc.publicPortal(slug)) as unknown as { physicians: Record<string, unknown>[]; locations: { id: string }[]; social: { whatsapp: string }; booking: { url: string }; card: { path: string } };
    assert.deepEqual(Object.keys(pub.physicians[0]!).sort(), ["name", "specialty"]);
    assert.equal(pub.locations[0]!.id, a.clinicId); assert.equal(pub.social.whatsapp, "https://wa.me/201001234567"); assert.equal(pub.booking.url, "https://book.example.test/a");
    assert.ok(pub.card.path.endsWith("card.vcf"));
    assert.ok(await svc.widgetFor(slug, "https://clinic.example.test"));
    assert.equal(await svc.widgetFor(slug, "https://evil.example.test"), null);
    assert.equal(await svc.widgetFor(slug, undefined), null);
    await assert.rejects(() => svc.upsertPortal(a.tenantId, staff(a), { slug, displayName: "x", locationClinicIds: [b.clinicId] }), BadRequestException);
    await assert.rejects(() => svc.upsertPortal(a.tenantId, staff(a), { slug, displayName: "x", social: { instagram: "https://evil.test/x" } }), BadRequestException);
    await assert.rejects(() => svc.upsertPortal(a.tenantId, staff(a), { slug, displayName: "x", booking: { enabled: true, url: "https://evil.test/a" } }), BadRequestException);
    await svc.setPortalStatus(a.tenantId, staff(a), "UNPUBLISHED");
    assert.equal(await svc.widgetFor(slug, "https://clinic.example.test"), null);
  });

  it("publishing needs a name and at least one public service", async () => {
    await svc.upsertPortal(b.tenantId, staff(b), { slug: `empty-${suffix}`, displayName: "Empty" });
    await assert.rejects(() => svc.setPortalStatus(b.tenantId, staff(b), "PUBLISHED"), BadRequestException);
  });

  it("inbox: duplicate dedupe key stores once, promotion without opt-in is not stored, transitions are ordered, lock screen text carries no clinical content, snooze hides", async () => {
    const pid = a.patient.id;
    const one = await svc.enqueueInbox(a.tenantId, { patientId: pid, kind: "RESULT_AVAILABLE", dedupeKey: "r1", locale: "en" });
    assert.equal(one.stored, true);
    assert.equal((one as { lockScreen: string }).lockScreen, "You have a new message");
    assert.deepEqual(await svc.enqueueInbox(a.tenantId, { patientId: pid, kind: "RESULT_AVAILABLE", dedupeKey: "r1" }), { stored: false, reason: "DUPLICATE" });
    assert.deepEqual(await svc.enqueueInbox(a.tenantId, { patientId: pid, kind: "PROMOTION", dedupeKey: "p1" }), { stored: false, reason: "PROMO_OPT_OUT" });
    const id = (one as { id: string }).id;
    await assert.rejects(() => svc.transitionInbox(a.tenantId, id, "ACTION_COMPLETED"), BadRequestException);
    assert.equal((await svc.transitionInbox(a.tenantId, id, "DELIVERED")).state, "DELIVERED");
    assert.equal((await svc.transitionInbox(a.tenantId, id, "READ")).state, "READ");
    assert.equal((await svc.transitionInbox(a.tenantId, id, "ACTION_COMPLETED")).state, "ACTION_COMPLETED");
    await svc.snoozeInbox(a.tenantId, id, new Date(Date.now() + 3_600_000));
    assert.equal((await svc.listInbox(a.tenantId, pid)).filter((x) => x.id === id).length, 0);
    await assert.rejects(() => svc.transitionInbox(b.tenantId, id, "READ"));
  });

  it("inbox quiet hours hold an item QUEUED instead of delivering; a wrong family subject is refused", async () => {
    const quiet = { startMin: 0, endMin: 1439, tzOffsetMin: 0 };
    const held = await svc.enqueueInbox(a.tenantId, { patientId: a.patient.id, kind: "BILL_READY", dedupeKey: "q1", quiet });
    assert.equal((held as { held: boolean }).held, true);
    assert.equal((held as { state: string }).state, "QUEUED");
    assert.deepEqual(await svc.enqueueInbox(a.tenantId, { patientId: a.patient.id, kind: "BILL_READY", dedupeKey: "q2", activeSubjectId: "a-child" }), { stored: false, reason: "WRONG_SUBJECT" });
  });

  it("invitations: sent once, a repeat inside the cooldown is not offered, a decline stops it, medical source keys are refused", async () => {
    const pid = a.patient.id;
    assert.equal((await svc.recordInvite(a.tenantId, staff(a), { patientId: pid, touchpoint: "RECEPTION", channel: "sms", source: { campaign: "winter" } })).send, true);
    assert.equal((await svc.recordInvite(a.tenantId, staff(a), { patientId: pid, touchpoint: "RECEPTION", channel: "sms" })).send, false);
    await svc.answerInvite(a.tenantId, pid, "RECEPTION", "DECLINED");
    assert.equal((await svc.recordInvite(a.tenantId, staff(a), { patientId: pid, touchpoint: "QUEUE", channel: "web" })).reason, "DECLINED_RECENTLY");
    await assert.rejects(() => svc.recordInvite(a.tenantId, staff(a), { patientId: pid, touchpoint: "QUEUE", channel: "web", source: { diagnosis: "x" } }), BadRequestException);
    await assert.rejects(() => svc.recordInvite(a.tenantId, staff(a), { patientId: pid, touchpoint: "NOT_A_TOUCHPOINT", channel: "web" }), BadRequestException);
  });
});
