/**
 * W137 (AH-C2.c G-01): the `/direct/v1` booking use cases must not need a Marketplace listing.
 * A clinic that never listed on the Marketplace, or whose listing is PAUSED, still takes direct (CLINIC_LINK) bookings.
 * The W104 suite seeds a LIVE listing, so it could not see this. Here NO listing row exists (and a PAUSED one in the second clinic).
 * Regression: the same services called the Marketplace way (default access) still refuse without a LIVE listing, byte for byte.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BillingInterval, BookingSource, ListingStatus, PlanKey, SubscriptionStatus, UserRole, VerificationStatus } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import type { AppointmentsService } from "../appointments/appointments.service";
import { AuditService } from "../audit/audit.service";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { MarketplaceFlagSnapshotService } from "../feature-flags/kiorly-flag-snapshot.service";
import { snapshotFor } from "../home-visits/hv-test-kit";
import { MarketplaceAccessService } from "../marketplace/marketplace-access.service";
import { MarketplaceApiService } from "../marketplace/marketplace-api.service";
import { MarketplaceBookingService } from "../marketplace/marketplace-booking.service";
import { MarketplacePatientIntakeService } from "../marketplace/marketplace-patient-intake.service";
import type { PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";
import { SlotHoldService } from "../marketplace/slot-hold.service";
import { AppointmentOutboxService } from "../messaging/appointment-outbox.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { NewPatientService } from "../patients/new-patient.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { emptyAvailabilityWeek } from "../scheduling/availability-week-schema";
import { SlotService } from "../scheduling/slot.service";
import { DIRECT_SITE_FLAG_KEY } from "./direct-site.constants";
import { DirectSiteClientService } from "./direct-site-client.service";
import { DirectSiteService } from "./direct-site.service";
import { clinicDayWindow } from "../../test/helpers/clock-anchor";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`;

function stack() {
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
  snaps.setSnapshotForTests(snapshotFor({ gates: { [DIRECT_SITE_FLAG_KEY]: true } }));
  const flags = new FeatureFlagsService(p, { resolve: async () => ({ entitlements: new Proxy({}, { get: () => true }) }) } as never, snaps);
  const api = new MarketplaceApiService({} as never, access, { listMarketplaceClinics: async () => [] } as never, p, slots);
  const clients = new DirectSiteClientService(p);
  return { direct: new DirectSiteService(p, clients, flags, api, holds, bookings), clients, slots, holds, bookings, api };
}

async function codeOf(fn: () => Promise<unknown>): Promise<string | undefined> {
  try { await fn(); return undefined; } catch (e) { const r = (e as { getResponse?: () => unknown }).getResponse?.(); return (r as { code?: string })?.code ?? String(r); }
}

type Fixture = { tenantId: string; clinicId: string; clinicianId: string; typeId: string };

describe("W137 direct booking without a Marketplace listing (G-01)", () => {
  const none: Fixture = {} as never; // never listed
  const paused: Fixture = {} as never; // listing PAUSED
  const live: Fixture = {} as never; // LIVE listing (marketplace regression control)
  const cleanupClients: string[] = [];
  const slotAt: Record<string, { s: string; e: string; s2: string; e2: string }> = {};

  async function build(tag: string, listing: ListingStatus | null): Promise<Fixture> {
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const plan = await prisma.plan.findFirstOrThrow({ where: { key: PlanKey.PRO } });
    const tenant = await prisma.tenant.create({ data: { name: `W137 ${tag} ${suffix}`, deploymentCell: "frankfurt", marketId: market.id } });
    const clinic = await prisma.clinic.create({ data: { tenantId: tenant.id, nameEn: "Branch", nameAr: "فرع", country: "EG", city: "Cairo", addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w137", timezone: "Africa/Cairo", phone: "201000000137", email: `w137.${tag}.${suffix}@example.com`, licenseNumber: `EG-W137-${tag}`, defaultCurrency: "EGP", marketplaceBookingAutoConfirm: true } });
    await prisma.subscription.create({ data: { tenantId: tenant.id, planId: plan.id, status: SubscriptionStatus.ACTIVE, interval: BillingInterval.MONTHLY, clinicianSeats: 1, currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000) } });
    const doc = await prisma.user.create({ data: { tenantId: tenant.id, email: `w137.dr.${tag}.${suffix}@example.com`, passwordHash: bcrypt.hashSync("demo", 10), displayName: "Dr W137", role: UserRole.PHYSICIAN } });
    await prisma.clinicianVerification.create({ data: { userId: doc.id, tenantId: tenant.id, status: VerificationStatus.VERIFIED, specialty: "GENERAL_MEDICINE", verifiedSpecialty: "GENERAL_MEDICINE", syndicateNumber: `SYND-W137-${tag}`, documentKeys: [] } });
    const week = emptyAvailabilityWeek("Africa/Cairo");
    for (const d of [0, 1, 2, 3, 4, 5, 6]) week.days[d]!.slots.push({ start: "09:00", end: "17:00" });
    await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, weekJson: week } });
    const type = await prisma.appointmentType.create({ data: { tenantId: tenant.id, clinicId: clinic.id, nameEn: "Visit", nameAr: "كشف", durationMinutes: 30, feeAmount: 300, colorHex: "#3b82f6", marketplaceBookable: true, minNoticeMinutes: 0, maxDaysAhead: 60, isActive: true } });
    if (listing) await prisma.marketplaceListing.create({ data: { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, status: listing, profileJson: {} } });
    const s = (await stack().slots.getSlots({ tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, typeId: type.id, ...clinicDayWindow(1, 10), channel: "MARKETPLACE" })).slots;
    slotAt[clinic.id] = { s: s[0]!.startsAt, e: s[0]!.endsAt, s2: s[3]!.startsAt, e2: s[3]!.endsAt };
    return { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, typeId: type.id };
  }

  before(async () => {
    await prisma.$connect();
    Object.assign(none, await build("nolisting", null));
    Object.assign(paused, await build("paused", ListingStatus.PAUSED));
    Object.assign(live, await build("live", ListingStatus.LIVE));
  });

  after(async () => {
    for (const t of [none.tenantId, paused.tenantId, live.tenantId]) {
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

  const principalFor = async (f: Fixture): Promise<PlatformIntegrationPrincipal> => {
    const c = await stack().clients.create(`w137-${Math.random().toString(36).slice(2, 6)}`, { clinicIds: [f.clinicId] });
    cleanupClients.push(c.id);
    const row = await prisma.platformIntegrationClient.findUniqueOrThrow({ where: { id: c.id } });
    return { id: row.id, clientKey: row.clientKey, name: row.name, scopes: row.scopes, ipAllowlist: row.ipAllowlist, allowedClinicIds: row.allowedClinicIds, allowedTenantIds: row.allowedTenantIds };
  };
  const patient = { phone: "+201011110137", firstNameEn: "Sara", lastNameEn: "Direct", gender: "F" as never };
  const bookBody = (f: Fixture, over: Record<string, unknown> = {}) => ({ clinicId: f.clinicId, clinicianId: f.clinicianId, typeId: f.typeId, startsAt: slotAt[f.clinicId]!.s, endsAt: slotAt[f.clinicId]!.e, patient, marketplaceConsentGranted: true, remindersConsentGranted: true, ...over }) as never;
  const q = (f: Fixture) => ({ clinicianId: f.clinicianId, typeId: f.typeId, from: clinicDayWindow(1, 5).from.toISOString(), to: clinicDayWindow(1, 5).to.toISOString() });

  for (const [label, f] of [["never listed (no MarketplaceListing row)", none], ["listing PAUSED", paused]] as const) {
    describe(`direct API, ${label}`, () => {
      it("slots are returned", async () => {
        const out = (await stack().direct.listSlots(await principalFor(f), f.clinicId, q(f))) as { slots: unknown[] };
        assert.ok(out.slots.length > 0);
      });

      it("hold then confirm books the slot, source CLINIC_LINK", async () => {
        const client = await principalFor(f);
        const { direct } = stack();
        const hold = await direct.createHold(client, `h-${label.length}-${suffix}`, { clinicId: f.clinicId, clinicianId: f.clinicianId, typeId: f.typeId, startsAt: slotAt[f.clinicId]!.s2, endsAt: slotAt[f.clinicId]!.e2 });
        assert.ok(hold);
        const booked = (await direct.confirmBooking(client, `b-${label.length}-${suffix}`, bookBody(f, { startsAt: slotAt[f.clinicId]!.s2, endsAt: slotAt[f.clinicId]!.e2, holdExternalRef: `h-${label.length}-${suffix}` }))) as { appointmentId: string };
        const row = await prisma.appointment.findUniqueOrThrow({ where: { id: booked.appointmentId } });
        assert.equal(row.bookingSource, BookingSource.CLINIC_LINK);
        assert.equal(row.clinicId, f.clinicId);
      });

      it("direct confirm without a hold also books (CLINIC_LINK)", async () => {
        const client = await principalFor(f);
        const booked = (await stack().direct.confirmBooking(client, `nh-${label.length}-${suffix}`, bookBody(f))) as { appointmentId: string };
        const row = await prisma.appointment.findUniqueOrThrow({ where: { id: booked.appointmentId } });
        assert.equal(row.bookingSource, BookingSource.CLINIC_LINK);
      });
    });
  }

  describe("direct API still refuses what it must", () => {
    it("a clinician that is not in the clinic's organisation is refused even without a listing", async () => {
      const client = await principalFor(none);
      const code = await codeOf(() => stack().direct.confirmBooking(client, `x-${suffix}`, bookBody(none, { clinicianId: live.clinicianId })));
      assert.equal(code, "DIRECT_CLINICIAN_UNAVAILABLE");
    });

    it("a clinician whose billing seat is switched off is refused", async () => {
      const client = await principalFor(paused);
      await prisma.user.update({ where: { id: paused.clinicianId }, data: { billingSeatActive: false } });
      try {
        assert.equal(await codeOf(() => stack().direct.listSlots(client, paused.clinicId, q(paused))), "DIRECT_CLINICIAN_UNAVAILABLE");
        assert.equal(await codeOf(() => stack().direct.createHold(client, `i-${suffix}`, { clinicId: paused.clinicId, clinicianId: paused.clinicianId, typeId: paused.typeId, startsAt: slotAt[paused.clinicId]!.s, endsAt: slotAt[paused.clinicId]!.e })), "DIRECT_CLINICIAN_UNAVAILABLE");
      } finally {
        await prisma.user.update({ where: { id: paused.clinicianId }, data: { billingSeatActive: true } });
      }
    });
  });

  describe("regression: marketplace-sourced calls are unchanged (default access)", () => {
    it("no listing: slots, hold and booking are 403 MARKETPLACE_LISTING_REQUIRED", async () => {
      const client = await principalFor(none);
      const s = stack();
      assert.equal(await codeOf(() => s.api.listSlots(client, none.clinicId, none.clinicianId, none.typeId, clinicDayWindow(1, 5).from.toISOString(), clinicDayWindow(1, 5).to.toISOString())), "MARKETPLACE_LISTING_REQUIRED");
      assert.equal(await codeOf(() => s.holds.createHold(client, { clinicId: none.clinicId, clinicianId: none.clinicianId, typeId: none.typeId, startsAt: slotAt[none.clinicId]!.s, endsAt: slotAt[none.clinicId]!.e } as never)), "MARKETPLACE_LISTING_REQUIRED");
      assert.equal(await codeOf(() => s.bookings.createBooking(client, `m-${suffix}`, bookBody(none))), "MARKETPLACE_LISTING_REQUIRED");
    });

    it("paused listing: readable, but hold and booking are 403 MARKETPLACE_LISTING_PAUSED", async () => {
      const client = await principalFor(paused);
      const s = stack();
      assert.equal(await codeOf(() => s.api.listSlots(client, paused.clinicId, paused.clinicianId, paused.typeId, clinicDayWindow(1, 5).from.toISOString(), clinicDayWindow(1, 5).to.toISOString())), undefined);
      assert.equal(await codeOf(() => s.holds.createHold(client, { clinicId: paused.clinicId, clinicianId: paused.clinicianId, typeId: paused.typeId, startsAt: slotAt[paused.clinicId]!.s, endsAt: slotAt[paused.clinicId]!.e } as never)), "MARKETPLACE_LISTING_PAUSED");
      assert.equal(await codeOf(() => s.bookings.createBooking(client, `mp-${suffix}`, bookBody(paused))), "MARKETPLACE_LISTING_PAUSED");
    });

    it("LIVE listing: a marketplace booking still works and keeps the marketplace source", async () => {
      const client = await principalFor(live);
      const booked = (await stack().bookings.createBooking(client, `ml-${suffix}`, bookBody(live, { channel: "MARKETPLACE" }))) as { appointmentId: string };
      const row = await prisma.appointment.findUniqueOrThrow({ where: { id: booked.appointmentId } });
      assert.equal(row.bookingSource, BookingSource.KIORLY_MARKETPLACE);
    });

    it("an unknown access value is never treated as DIRECT", async () => {
      const client = await principalFor(none);
      const s = stack();
      const code = await codeOf(() => (s.holds.createHold as (c: unknown, b: unknown, a: unknown) => Promise<unknown>)(client, { clinicId: none.clinicId, clinicianId: none.clinicianId, typeId: none.typeId, startsAt: slotAt[none.clinicId]!.s, endsAt: slotAt[none.clinicId]!.e }, "direct"));
      assert.equal(code, "MARKETPLACE_LISTING_REQUIRED");
    });
  });
});
