/**
 * W104 (founder decision 5): the direct provider-site API on a real database.
 * Proves: a separate DIRECT_SITE credential (no sharing with MARKETPLACE, rotation), server-side clinic/organisation allowlist (cross-clinic, wrong scope,
 * replay, unknown client all refused), feature flag OFF by default, idempotent hold and confirm (double submit = same result, no double booking),
 * forced CLINIC_LINK source, and that the unchanged MARKETPLACE guard still refuses a DIRECT_SITE credential.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BillingInterval, BookingSource, ListingStatus, PlanKey, SubscriptionStatus, UserRole, VerificationStatus } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import type { ExecutionContext } from "@nestjs/common";
import { AppointmentsService } from "../appointments/appointments.service";
import { AuditService } from "../audit/audit.service";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { AppointmentOutboxService } from "../messaging/appointment-outbox.service";
import { NewPatientService } from "../patients/new-patient.service";
import type { PrismaService } from "../prisma/prisma.service";
import { emptyAvailabilityWeek } from "../scheduling/availability-week-schema";
import { SlotService } from "../scheduling/slot.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { MarketplaceFlagSnapshotService } from "../feature-flags/kiorly-flag-snapshot.service";
import { snapshotFor } from "../home-visits/hv-test-kit";
import { DIRECT_SITE_FLAG_KEY } from "./direct-site.constants";
import { DirectSiteAuthGuard } from "./direct-site-auth.guard";
import { DirectSiteClientService } from "./direct-site-client.service";
import { DirectSiteService } from "./direct-site.service";
import { MarketplaceAccessService } from "../marketplace/marketplace-access.service";
import { MarketplaceApiService } from "../marketplace/marketplace-api.service";
import { MarketplaceAuthGuard } from "../marketplace/marketplace-auth.guard";
import { MarketplaceBookingService } from "../marketplace/marketplace-booking.service";
import { MarketplacePatientIntakeService } from "../marketplace/marketplace-patient-intake.service";
import { marketplaceCanonicalString, sha256BodyHex, signMarketplaceRequest } from "../marketplace/marketplace-hmac.contract";
import { PlatformIntegrationClientService, type PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";
import { SlotHoldService } from "../marketplace/slot-hold.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`;

function stack(flagOn: boolean) {
  const audit = new AuditService(p);
  const outbox = new OutboxEventService(p);
  const slots = new SlotService(p, outbox);
  const access = new MarketplaceAccessService(p);
  const holds = new SlotHoldService(p, slots, access);
  const bookings = new MarketplaceBookingService(
    p, access, new MarketplacePatientIntakeService(p), {} as AppointmentsService, new ConsentPolicyService(p, audit), audit, outbox,
    new AppointmentOutboxService(outbox), slots, new NewPatientService(p), { notifyKiorlyBooking: async () => ({ queued: 0 }) } as never,
  );
  const snaps = new MarketplaceFlagSnapshotService(p, {} as never);
  snaps.setSnapshotForTests(snapshotFor({ gates: { [DIRECT_SITE_FLAG_KEY]: flagOn } }));
  const flags = new FeatureFlagsService(p, { resolve: async () => ({ entitlements: new Proxy({}, { get: () => true }) }) } as never, snaps);
  const api = new MarketplaceApiService({} as never, access, { listMarketplaceClinics: async () => [] } as never, p, slots);
  const clients = new DirectSiteClientService(p);
  return { direct: new DirectSiteService(p, clients, flags, api, holds, bookings), clients, slots };
}

type Fake = { headers: Record<string, string>; method: string; originalUrl: string; url: string; body: unknown; rawBody?: Buffer; ip: string; socket: { remoteAddress: string } };
function signed(c: { clientKey: string; secret: string }, method: string, path: string, body?: unknown, over: { nonce?: string; secret?: string; signWith?: string } = {}): Fake {
  const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
  const timestamp = String(Date.now());
  const nonce = over.nonce ?? `n-${Math.random().toString(36).slice(2)}-${Date.now()}`;
  const canonical = marketplaceCanonicalString({ timestamp, nonce, method, path, bodySha256: sha256BodyHex(raw) });
  return {
    headers: { "x-kiorly-client-key": c.clientKey, "x-kiorly-client-secret": over.secret ?? c.secret, "x-kiorly-timestamp": timestamp, "x-kiorly-nonce": nonce, "x-kiorly-signature": signMarketplaceRequest(over.signWith ?? c.secret, canonical) },
    method, originalUrl: path, url: path, body: body ?? {}, rawBody: raw, ip: "10.0.0.1", socket: { remoteAddress: "10.0.0.1" },
  };
}
const ctx = (req: Fake) => ({ switchToHttp: () => ({ getRequest: () => req }) }) as unknown as ExecutionContext;
async function status(fn: () => Promise<unknown>): Promise<number | string> {
  try { await fn(); return 200; } catch (e) { return (e as { getStatus?: () => number }).getStatus?.() ?? (e as Error).message; }
}
async function codeOf(fn: () => Promise<unknown>): Promise<string | undefined> {
  try { await fn(); return undefined; } catch (e) { const r = (e as { getResponse?: () => unknown }).getResponse?.(); return (r as { code?: string; errorCode?: string })?.code ?? (r as { errorCode?: string })?.errorCode ?? String(r); }
}

describe("W104 direct provider-site API", () => {
  const w: { tenantId: string; clinicId: string; clinicianId: string; typeId: string; otherTenantId: string; otherClinicId: string; otherClinicianId: string; otherTypeId: string } = {} as never;
  const cleanupClients: string[] = [];
  let slotStart: string;
  let slotEnd: string;
  let slotStart2: string;
  let slotEnd2: string;

  async function buildClinic(tag: string) {
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const plan = await prisma.plan.findFirstOrThrow({ where: { key: PlanKey.PRO } });
    const tenant = await prisma.tenant.create({ data: { name: `W104 ${tag} ${suffix}`, deploymentCell: "frankfurt", marketId: market.id } });
    const clinic = await prisma.clinic.create({ data: { tenantId: tenant.id, nameEn: "Branch", nameAr: "فرع", country: "EG", city: "Cairo", addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w104", timezone: "Africa/Cairo", phone: "201000000104", email: `w104.${tag}.${suffix}@example.com`, licenseNumber: `EG-W104-${tag}`, defaultCurrency: "EGP", marketplaceBookingAutoConfirm: true } });
    await prisma.subscription.create({ data: { tenantId: tenant.id, planId: plan.id, status: SubscriptionStatus.ACTIVE, interval: BillingInterval.MONTHLY, clinicianSeats: 1, currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000) } });
    const doc = await prisma.user.create({ data: { tenantId: tenant.id, email: `w104.dr.${tag}.${suffix}@example.com`, passwordHash: bcrypt.hashSync("demo", 10), displayName: "Dr W104", role: UserRole.PHYSICIAN } });
    await prisma.clinicianVerification.create({ data: { userId: doc.id, tenantId: tenant.id, status: VerificationStatus.VERIFIED, specialty: "GENERAL_MEDICINE", verifiedSpecialty: "GENERAL_MEDICINE", syndicateNumber: `SYND-W104-${tag}`, documentKeys: [] } });
    const week = emptyAvailabilityWeek("Africa/Cairo");
    for (const d of [0, 1, 2, 3, 4, 5, 6]) week.days[d]!.slots.push({ start: "09:00", end: "17:00" });
    await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, weekJson: week } });
    const type = await prisma.appointmentType.create({ data: { tenantId: tenant.id, clinicId: clinic.id, nameEn: "Visit", nameAr: "كشف", durationMinutes: 30, feeAmount: 300, colorHex: "#3b82f6", marketplaceBookable: true, minNoticeMinutes: 0, maxDaysAhead: 60, isActive: true } });
    await prisma.marketplaceListing.create({ data: { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, status: ListingStatus.LIVE, profileJson: {} } });
    return { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, typeId: type.id };
  }

  before(async () => {
    await prisma.$connect();
    const a = await buildClinic("a");
    const b = await buildClinic("b");
    Object.assign(w, { ...a, otherTenantId: b.tenantId, otherClinicId: b.clinicId, otherClinicianId: b.clinicianId, otherTypeId: b.typeId });
    const s = (await stack(true).slots.getSlots({ tenantId: w.tenantId, clinicId: w.clinicId, clinicianId: w.clinicianId, typeId: w.typeId, from: new Date(Date.now() + 3_600_000), to: new Date(Date.now() + 10 * 86_400_000), channel: "MARKETPLACE" })).slots;
    slotStart = s[0]!.startsAt; slotEnd = s[0]!.endsAt; slotStart2 = s[3]!.startsAt; slotEnd2 = s[3]!.endsAt;
  });

  after(async () => {
    for (const t of [w.tenantId, w.otherTenantId]) {
      await prisma.slotHold.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.appointment.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.marketplaceListing.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.clinicianAvailabilityTemplate.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.appointmentType.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.clinicianVerification.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.subscription.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.patient.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.clinic.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.deleteMany({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.platformIntegrationClient.deleteMany({ where: { id: { in: cleanupClients } } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  const principalOf = async (id: string): Promise<PlatformIntegrationPrincipal> => {
    const row = await prisma.platformIntegrationClient.findUniqueOrThrow({ where: { id } });
    return { id: row.id, clientKey: row.clientKey, name: row.name, scopes: row.scopes, ipAllowlist: row.ipAllowlist, allowedClinicIds: row.allowedClinicIds, allowedTenantIds: row.allowedTenantIds };
  };
  const newClient = async (allow: { clinicIds?: string[]; tenantIds?: string[] }) => {
    const c = await stack(true).clients.create(`site-${Math.random().toString(36).slice(2, 6)}`, allow);
    cleanupClients.push(c.id);
    return { ...c, principal: await principalOf(c.id) };
  };
  const patient = { phone: "+201011110104", firstNameEn: "Sara", lastNameEn: "Direct", gender: "F" as never };
  const bookBody = (over: Record<string, unknown> = {}) => ({ clinicId: w.clinicId, clinicianId: w.clinicianId, typeId: w.typeId, startsAt: slotStart, endsAt: slotEnd, patient, marketplaceConsentGranted: true, remindersConsentGranted: true, ...over }) as never;

  describe("credentials and signing guard", () => {
    it("a DIRECT_SITE client signs and passes; the request is bound to the client", async () => {
      const c = await newClient({ clinicIds: [w.clinicId] });
      const guard = new DirectSiteAuthGuard(new PlatformIntegrationClientService(p));
      const req = signed(c, "GET", `/direct/v1/clinics/${w.clinicId}/slots`);
      assert.equal(await guard.canActivate(ctx(req)), true);
      assert.equal((req as unknown as { directSiteClient: { id: string } }).directSiteClient.id, c.id);
    });

    it("replay (same nonce), wrong secret, forged signature and unknown client are all refused (401)", async () => {
      const c = await newClient({ clinicIds: [w.clinicId] });
      const guard = new DirectSiteAuthGuard(new PlatformIntegrationClientService(p));
      const path = "/direct/v1/holds";
      await guard.canActivate(ctx(signed(c, "POST", path, { a: 1 }, { nonce: `rp-${suffix}` })));
      assert.equal(await status(() => guard.canActivate(ctx(signed(c, "POST", path, { a: 1 }, { nonce: `rp-${suffix}` })))), 401);
      assert.equal(await status(() => guard.canActivate(ctx(signed(c, "GET", path, undefined, { secret: "x".repeat(40) })))), 401);
      assert.equal(await status(() => guard.canActivate(ctx(signed(c, "GET", path, undefined, { signWith: "y".repeat(40) })))), 401);
      assert.equal(await status(() => guard.canActivate(ctx(signed({ clientKey: "ic_dsite_unknown", secret: c.secret }, "GET", path)))), 401);
    });

    it("scope separation: a MARKETPLACE credential cannot call /direct/v1; a DIRECT_SITE credential cannot call /marketplace/v1; a client holding both is refused", async () => {
      const svc = new PlatformIntegrationClientService(p);
      const mp = await svc.createClient(`mp-${suffix}`);
      cleanupClients.push(mp.id);
      const direct = new DirectSiteAuthGuard(svc);
      const market = new MarketplaceAuthGuard(svc);
      assert.equal(await status(() => direct.canActivate(ctx(signed(mp, "GET", "/direct/v1/x")))), 403);
      const dc = await newClient({ clinicIds: [w.clinicId] });
      assert.equal(await status(() => market.canActivate(ctx(signed(dc, "GET", "/marketplace/v1/clinics")))), 403);
      const both = await svc.createClient(`both-${suffix}`);
      cleanupClients.push(both.id);
      await prisma.platformIntegrationClient.update({ where: { id: both.id }, data: { scopes: ["MARKETPLACE", "DIRECT_SITE"] } });
      assert.equal(await status(() => direct.canActivate(ctx(signed(both, "GET", "/direct/v1/x")))), 403);
      assert.equal(await market.canActivate(ctx(signed(both, "GET", "/marketplace/v1/clinics"))), true, "the existing marketplace guard is unchanged");
    });

    it("rotation: the old secret stops working at once, the new one works, the client key is kept; a marketplace client cannot be rotated here", async () => {
      const { clients } = stack(true);
      const c = await newClient({ clinicIds: [w.clinicId] });
      const svc = new PlatformIntegrationClientService(p);
      const guard = new DirectSiteAuthGuard(svc);
      await guard.canActivate(ctx(signed(c, "GET", "/direct/v1/a"))); // warm the verified-secret cache
      const r = await clients.rotateSecret(c.id);
      assert.equal(r.clientKey, c.clientKey);
      assert.notEqual(r.secret, c.secret);
      assert.equal(await status(() => guard.canActivate(ctx(signed(c, "GET", "/direct/v1/a")))), 401);
      assert.equal(await guard.canActivate(ctx(signed(r, "GET", "/direct/v1/a"))), true);
      const mp = await svc.createClient(`mp2-${suffix}`);
      cleanupClients.push(mp.id);
      assert.equal(await status(() => clients.rotateSecret(mp.id)), 404);
    });

    it("a client with no allowed clinic or organisation cannot be created", async () => {
      assert.equal(await status(() => stack(true).clients.create("empty", {})), 400);
    });
  });

  describe("allowlist and flag", () => {
    it("slots: allowed clinic works; another organisation's clinic, an unknown clinic and an empty allowlist are the same 403", async () => {
      const { direct } = stack(true);
      const c = await newClient({ clinicIds: [w.clinicId] });
      const q = { clinicianId: w.clinicianId, typeId: w.typeId, from: new Date().toISOString(), to: new Date(Date.now() + 5 * 86_400_000).toISOString() };
      const ok = await direct.listSlots(c.principal, w.clinicId, q);
      assert.ok(ok.slots.length > 0);
      assert.equal(await codeOf(() => direct.listSlots(c.principal, w.otherClinicId, { ...q, clinicianId: w.otherClinicianId, typeId: w.otherTypeId })), "DIRECT_SITE_CLINIC_NOT_ALLOWED");
      assert.equal(await codeOf(() => direct.listSlots(c.principal, "no-such-clinic", q)), "DIRECT_SITE_CLINIC_NOT_ALLOWED");
      assert.equal(await codeOf(() => direct.listSlots({ ...c.principal, allowedClinicIds: [], allowedTenantIds: [] }, w.clinicId, q)), "DIRECT_SITE_CLINIC_NOT_ALLOWED");
    });

    it("an organisation allowlist covers that organisation's clinics only", async () => {
      const { direct } = stack(true);
      const c = await newClient({ tenantIds: [w.tenantId] });
      const q = { clinicianId: w.clinicianId, typeId: w.typeId, from: new Date().toISOString(), to: new Date(Date.now() + 3 * 86_400_000).toISOString() };
      assert.ok((await direct.listSlots(c.principal, w.clinicId, q)).slots.length > 0);
      assert.equal(await codeOf(() => direct.listSlots(c.principal, w.otherClinicId, q)), "DIRECT_SITE_CLINIC_NOT_ALLOWED");
    });

    it("hold and confirm for another clinic are refused before anything is written (cross-clinic)", async () => {
      const { direct } = stack(true);
      const c = await newClient({ clinicIds: [w.clinicId] });
      const before = await prisma.slotHold.count({ where: { tenantId: w.otherTenantId } });
      assert.equal(await codeOf(() => direct.createHold(c.principal, "k-x", { clinicId: w.otherClinicId, clinicianId: w.otherClinicianId, typeId: w.otherTypeId, startsAt: slotStart, endsAt: slotEnd })), "DIRECT_SITE_CLINIC_NOT_ALLOWED");
      assert.equal(await codeOf(() => direct.confirmBooking(c.principal, "k-y", bookBody({ clinicId: w.otherClinicId, clinicianId: w.otherClinicianId, typeId: w.otherTypeId }))), "DIRECT_SITE_CLINIC_NOT_ALLOWED");
      assert.equal(await prisma.slotHold.count({ where: { tenantId: w.otherTenantId } }), before);
      assert.equal(await prisma.appointment.count({ where: { tenantId: w.otherTenantId } }), 0);
    });

    it("the feature flag is OFF unless enabled: allowed client + allowed clinic still answers FEATURE_DISABLED", async () => {
      const off = stack(false);
      const c = await newClient({ clinicIds: [w.clinicId] });
      const q = { clinicianId: w.clinicianId, typeId: w.typeId, from: new Date().toISOString(), to: new Date(Date.now() + 3 * 86_400_000).toISOString() };
      assert.equal(await status(() => off.direct.listSlots(c.principal, w.clinicId, q)), 403);
      assert.equal(await status(() => off.direct.createHold(c.principal, "k-off", { clinicId: w.clinicId, clinicianId: w.clinicianId, typeId: w.typeId, startsAt: slotStart })), 403);
      assert.equal(await prisma.slotHold.count({ where: { tenantId: w.tenantId, externalRef: { contains: c.id } } }), 0);
    });
  });

  describe("idempotent hold and confirm", () => {
    it("an Idempotency-Key is required (400) on hold and on confirm", async () => {
      const { direct } = stack(true);
      const c = await newClient({ clinicIds: [w.clinicId] });
      assert.equal(await codeOf(() => direct.createHold(c.principal, undefined, { clinicId: w.clinicId, clinicianId: w.clinicianId, typeId: w.typeId, startsAt: slotStart })), "IDEMPOTENCY_KEY_REQUIRED");
      assert.equal(await codeOf(() => direct.confirmBooking(c.principal, " ", bookBody())), "IDEMPOTENCY_KEY_REQUIRED");
    });

    it("hold: double submit returns the same hold and creates one row; the key is echoed without the internal namespace; a different slot under the same key is 409", async () => {
      const { direct } = stack(true);
      const c = await newClient({ clinicIds: [w.clinicId] });
      const body = { clinicId: w.clinicId, clinicianId: w.clinicianId, typeId: w.typeId, startsAt: slotStart, endsAt: slotEnd };
      const key = `hold-${suffix}`;
      const parallel = await Promise.all([direct.createHold(c.principal, key, body), direct.createHold(c.principal, key, body), direct.createHold(c.principal, key, body)]);
      assert.equal(new Set(parallel.map((h) => h.id)).size, 1, "parallel double submit = one hold");
      const again = await direct.createHold(c.principal, key, body);
      assert.equal(again.externalRef, key);
      assert.equal(again.id, parallel[0]!.id);
      assert.equal(await prisma.slotHold.count({ where: { clinicianId: w.clinicianId, startsAt: new Date(slotStart), platformIntegrationClientId: c.id } }), 1);
      assert.equal(await codeOf(() => direct.createHold(c.principal, key, { ...body, startsAt: slotStart2, endsAt: slotEnd2 })), "IDEMPOTENCY_KEY_REUSED");
      await direct.releaseHold(c.principal, again.id);
    });

    it("hold: another site using the same key string gets its own namespace (cannot read or take over the first site's hold) and the slot is refused as taken", async () => {
      const { direct } = stack(true);
      const c1 = await newClient({ clinicIds: [w.clinicId] });
      const c2 = await newClient({ clinicIds: [w.clinicId] });
      const body = { clinicId: w.clinicId, clinicianId: w.clinicianId, typeId: w.typeId, startsAt: slotStart2, endsAt: slotEnd2 };
      const h1 = await direct.createHold(c1.principal, "shared-key", body);
      assert.equal(await codeOf(() => direct.createHold(c2.principal, "shared-key", body)), "SLOT_TAKEN");
      assert.equal(await status(() => direct.releaseHold(c2.principal, h1.id)), 404, "a site cannot release another site's hold");
      await direct.releaseHold(c1.principal, h1.id);
    });

    it("confirm: the same key sent 5 times in parallel creates ONE appointment, every caller gets its id, source is CLINIC_LINK even when the body asks for MARKETPLACE", async () => {
      const { direct } = stack(true);
      const c = await newClient({ clinicIds: [w.clinicId] });
      const key = `book-${suffix}-par`;
      const rs = await Promise.allSettled(Array.from({ length: 5 }, () => direct.confirmBooking(c.principal, key, bookBody({ channel: "MARKETPLACE", acquisition: { origin: "MARKETPLACE" }, lt: "x", sponsoredDiscount: { x: 1 } }))));
      const ok = rs.filter((r) => r.status === "fulfilled") as PromiseFulfilledResult<{ appointmentId: string; bookingSource: string }>[];
      assert.ok(ok.length >= 1, JSON.stringify(rs.map((r) => (r.status === "rejected" ? String(r.reason?.message) : "ok"))));
      assert.equal(new Set(ok.map((r) => r.value.appointmentId)).size, 1);
      assert.equal(ok[0]!.value.bookingSource, BookingSource.CLINIC_LINK);
      const again = await direct.confirmBooking(c.principal, key, bookBody());
      assert.equal(again.appointmentId, ok[0]!.value.appointmentId, "double submit = same result");
      assert.equal(await prisma.appointment.count({ where: { platformIntegrationClientId: c.id, externalReference: key } }), 1);
      const row = await prisma.appointment.findFirstOrThrow({ where: { id: again.appointmentId } });
      assert.equal(row.bookingSource, BookingSource.CLINIC_LINK);
    });

    it("confirm: no double booking: another key for the booked slot is 409 SLOT_TAKEN; the same key for a different slot is 409 IDEMPOTENCY_KEY_REUSED", async () => {
      const { direct } = stack(true);
      const c = await newClient({ clinicIds: [w.clinicId] });
      assert.equal(await codeOf(() => direct.confirmBooking(c.principal, `other-${suffix}`, bookBody())), "SLOT_TAKEN");
      const key = `book-${suffix}-par`;
      const owner = await prisma.platformIntegrationClient.findFirstOrThrow({ where: { appointments: { some: { externalReference: key } } } });
      const ownerPrincipal = await principalOf(owner.id);
      assert.equal(await codeOf(() => direct.confirmBooking(ownerPrincipal, key, bookBody({ startsAt: slotStart2, endsAt: slotEnd2 }))), "IDEMPOTENCY_KEY_REUSED");
      assert.equal(await prisma.appointment.count({ where: { clinicianId: w.clinicianId, startsAt: new Date(slotStart) } }), 1);
    });

    it("hold then confirm with the hold's own key (holdExternalRef) books the held slot once and consumes the hold", async () => {
      const { direct, slots } = stack(true);
      const c = await newClient({ clinicIds: [w.clinicId] });
      const free = (await slots.getSlots({ tenantId: w.tenantId, clinicId: w.clinicId, clinicianId: w.clinicianId, typeId: w.typeId, from: new Date(Date.now() + 3_600_000), to: new Date(Date.now() + 10 * 86_400_000), channel: "MARKETPLACE" })).slots;
      const s = free.find((x) => x.startsAt !== slotStart && x.startsAt !== slotStart2)!;
      const hold = await direct.createHold(c.principal, `hk-${suffix}`, { clinicId: w.clinicId, clinicianId: w.clinicianId, typeId: w.typeId, startsAt: s.startsAt, endsAt: s.endsAt });
      assert.equal(hold.externalRef, `hk-${suffix}`);
      const booking = await direct.confirmBooking(c.principal, `bk-${suffix}`, bookBody({ startsAt: s.startsAt, endsAt: s.endsAt, holdExternalRef: `hk-${suffix}` }));
      assert.equal(booking.bookingSource, BookingSource.CLINIC_LINK);
      const replay = await direct.confirmBooking(c.principal, `bk-${suffix}`, bookBody({ startsAt: s.startsAt, endsAt: s.endsAt, holdExternalRef: `hk-${suffix}` }));
      assert.equal(replay.appointmentId, booking.appointmentId);
      assert.equal(await prisma.slotHold.count({ where: { externalRef: `ds:${c.id}:hk-${suffix}` } }), 0, "the confirmed hold is consumed");
      assert.equal(await prisma.appointment.count({ where: { clinicianId: w.clinicianId, startsAt: new Date(s.startsAt) } }), 1);
    });
  });
});
