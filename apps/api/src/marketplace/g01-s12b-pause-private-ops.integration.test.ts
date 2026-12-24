/**
 * G01 S12-R028: disconnecting the Marketplace listing through the REAL owner action (`pauseByOwner`) does not disable private operations.
 * Real Postgres (private test database), synthetic clinic and patient. W137 seeds a PAUSED row directly; this drives the action itself:
 *  - before: a LIVE listing, a direct (CLINIC_LINK) booking, a front-desk appointment and a patient exist;
 *  - after the pause: the listing is PAUSED, the Marketplace channel refuses (the intended effect), and every private record is unchanged;
 *  - direct booking still works, source CLINIC_LINK, and a front-desk appointment can still be created.
 * Complements w137-direct-no-listing.integration.test.ts and the structural guards in g01-s12-boundary.node.test.ts; not a TEST-window journey.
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
import { MarketplaceAccessService } from "./marketplace-access.service";
import { MarketplaceApiService } from "./marketplace-api.service";
import { MarketplaceBookingService } from "./marketplace-booking.service";
import { MarketplacePatientIntakeService } from "./marketplace-patient-intake.service";
import type { PlatformIntegrationPrincipal } from "./platform-integration-client.service";
import { SlotHoldService } from "./slot-hold.service";
import { AppointmentOutboxService } from "../messaging/appointment-outbox.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { NewPatientService } from "../patients/new-patient.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { emptyAvailabilityWeek } from "../scheduling/availability-week-schema";
import { MarketplaceListingService } from "./marketplace-listing.service";
import { SlotService } from "../scheduling/slot.service";
import { DIRECT_SITE_FLAG_KEY } from "../direct-site/direct-site.constants";
import { DirectSiteClientService } from "../direct-site/direct-site-client.service";
import { DirectSiteService } from "../direct-site/direct-site.service";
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

describe("S12-R028 pausing the Marketplace listing keeps private operations (Postgres)", () => {
  const f: Fixture = {} as never;
  const cleanupClients: string[] = [];
  const slotAt: { s: string; e: string; s2: string; e2: string; s3: string; e3: string; s4: string; e4: string } = {} as never;
  let listingId = "";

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
    if (listing) listingId = (await prisma.marketplaceListing.create({ data: { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, status: listing, profileJson: {} } })).id;
    const s = (await stack().slots.getSlots({ tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, typeId: type.id, ...clinicDayWindow(1, 10), channel: "MARKETPLACE" })).slots;
    Object.assign(slotAt, { s: s[0]!.startsAt, e: s[0]!.endsAt, s2: s[3]!.startsAt, e2: s[3]!.endsAt, s3: s[5]!.startsAt, e3: s[5]!.endsAt, s4: s[7]!.startsAt, e4: s[7]!.endsAt });
    return { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, typeId: type.id };
  }

  before(async () => {
    await prisma.$connect();
    Object.assign(f, await build("pause", ListingStatus.LIVE));
  });

  after(async () => {
    const t = f.tenantId;
    await prisma.slotHold.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
    await prisma.outboxEvent.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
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
    await prisma.platformIntegrationClient.deleteMany({ where: { id: { in: cleanupClients } } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  const principal = async (): Promise<PlatformIntegrationPrincipal> => {
    const c = await stack().clients.create(`s12b-${Math.random().toString(36).slice(2, 6)}`, { clinicIds: [f.clinicId] });
    cleanupClients.push(c.id);
    const row = await prisma.platformIntegrationClient.findUniqueOrThrow({ where: { id: c.id } });
    return { id: row.id, clientKey: row.clientKey, name: row.name, scopes: row.scopes, ipAllowlist: row.ipAllowlist, allowedClinicIds: row.allowedClinicIds, allowedTenantIds: row.allowedTenantIds };
  };
  const patient = { phone: "+201011110428", firstNameEn: "Sara", lastNameEn: "Direct", gender: "F" as never };
  const bookBody = (over: Record<string, unknown> = {}) => ({ clinicId: f.clinicId, clinicianId: f.clinicianId, typeId: f.typeId, startsAt: slotAt.s, endsAt: slotAt.e, patient, marketplaceConsentGranted: true, remindersConsentGranted: true, ...over });
  const admin = () => ({ sub: "s12b-admin", tenantId: f.tenantId, role: UserRole.CLINIC_ADMIN, email: "admin@example.com" }) as never;

  it("the real pause action pauses only the listing: private records are unchanged, the Marketplace channel refuses, direct booking and front-desk booking continue", async () => {
    const client = await principal();
    const s = stack();
    // before the pause: one direct booking and one front-desk appointment exist
    const first = (await s.direct.confirmBooking(client, `a-${suffix}`, bookBody())) as { appointmentId: string };
    const frontDesk = await prisma.appointment.create({ data: { tenantId: f.tenantId, clinicId: f.clinicId, clinicianId: f.clinicianId, appointmentTypeId: f.typeId, patientId: (await prisma.appointment.findUniqueOrThrow({ where: { id: first.appointmentId } })).patientId, startsAt: new Date(slotAt.s2), endsAt: new Date(slotAt.e2), status: "SCHEDULED", bookingSource: BookingSource.FRONT_DESK } });
    const snapshot = async () => ({
      appointments: await prisma.appointment.findMany({ where: { tenantId: f.tenantId }, orderBy: { id: "asc" }, select: { id: true, status: true, bookingSource: true, startsAt: true } }),
      patients: await prisma.patient.count({ where: { tenantId: f.tenantId } }),
      clinicians: await prisma.user.count({ where: { tenantId: f.tenantId, billingSeatActive: true } }),
      types: await prisma.appointmentType.count({ where: { tenantId: f.tenantId, isActive: true } }),
    });
    const before = await snapshot();
    assert.equal((await prisma.marketplaceListing.findUniqueOrThrow({ where: { id: listingId } })).status, ListingStatus.LIVE);

    const listings = new MarketplaceListingService(p, new OutboxEventService(p));
    await listings.pauseByOwner(admin(), listingId, true);
    const row = await prisma.marketplaceListing.findUniqueOrThrow({ where: { id: listingId } });
    assert.equal(row.status, ListingStatus.PAUSED);
    assert.equal(row.pausedReason, "owner");
    assert.deepEqual(await snapshot(), before, "the pause changed no appointment, patient, clinician seat or appointment type");

    // the intended effect: the Marketplace channel is closed
    assert.equal(await codeOf(() => s.bookings.createBooking(client, `m-${suffix}`, bookBody({ channel: "MARKETPLACE", startsAt: slotAt.s3, endsAt: slotAt.e3 }))), "MARKETPLACE_LISTING_PAUSED");
    // private operations continue
    const afterBooking = (await s.direct.confirmBooking(client, `b-${suffix}`, bookBody({ startsAt: slotAt.s4, endsAt: slotAt.e4, patient: { ...patient, phone: "+201011110429" } }))) as { appointmentId: string };
    assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: afterBooking.appointmentId } })).bookingSource, BookingSource.CLINIC_LINK);
    const kept = await prisma.appointment.findUniqueOrThrow({ where: { id: frontDesk.id } });
    assert.equal(kept.status, "SCHEDULED");
    const frontDeskAfter = await prisma.appointment.create({ data: { tenantId: f.tenantId, clinicId: f.clinicId, clinicianId: f.clinicianId, appointmentTypeId: f.typeId, patientId: kept.patientId, startsAt: new Date(Date.now() + 2 * 86_400_000), endsAt: new Date(Date.now() + 2 * 86_400_000 + 1_800_000), status: "SCHEDULED", bookingSource: BookingSource.FRONT_DESK } });
    assert.ok(frontDeskAfter.id);
  });
});
