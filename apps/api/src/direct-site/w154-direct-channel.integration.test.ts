/**
 * W154 (AH-C2.c G-02 and G-06): the `/direct/v1` channel on its own.
 *  G-02: direct slots are computed on a direct channel (no Marketplace bookable flag, no Marketplace daily cap) and every Marketplace handle may refuse.
 *  G-06: read, cancel and reschedule of a direct booking, with ownership + tenant (allowlist) + flag checks, and the CLINIC_PAUSED state.
 * Every Marketplace handle is made to refuse here: any read of `prisma.marketplaceListing` throws and the listing service is a stub that throws.
 * Regression (default access): the Marketplace channel keeps the bookable flag and the daily cap.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, BillingInterval, BookingSource, ClinicRecordStatus, PlanKey, SubscriptionStatus, UserRole, VerificationStatus } from "@prisma/client";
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

const prisma = createPrismaClient();
const raw = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`;
const DAY = 86_400_000;

/** Every access to the Marketplace listing table refuses. A direct path that still reads a listing fails loudly instead of quietly getting `null`. */
const refuse = (): never => {
  throw new Error("MARKETPLACE_HANDLE_USED: the direct channel must not touch a Marketplace listing");
};
const p = new Proxy(raw, {
  get(target, key) {
    if (key === "marketplaceListing") return refuse();
    const v = Reflect.get(target, key) as unknown;
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
  },
}) as PrismaService;

function stack(flagOn = true) {
  const audit = new AuditService(raw);
  const outbox = new OutboxEventService(raw);
  const slots = new SlotService(raw, outbox);
  const access = new MarketplaceAccessService(p);
  const holds = new SlotHoldService(p, slots, access);
  const bookings = new MarketplaceBookingService(
    p, access, new MarketplacePatientIntakeService(raw), {} as AppointmentsService, new ConsentPolicyService(raw, audit), audit, outbox,
    new AppointmentOutboxService(outbox), slots, new NewPatientService(raw), { notifyKiorlyBooking: async () => ({ queued: 0 }) } as never,
  );
  const snaps = new MarketplaceFlagSnapshotService(raw, {} as never);
  snaps.setSnapshotForTests(snapshotFor({ gates: { [DIRECT_SITE_FLAG_KEY]: flagOn } }));
  const flags = new FeatureFlagsService(raw, { resolve: async () => ({ entitlements: new Proxy({}, { get: () => true }) }) } as never, snaps);
  const api = new MarketplaceApiService({} as never, access, { listMarketplaceClinics: refuse } as never, p, slots);
  const clients = new DirectSiteClientService(raw);
  return { direct: new DirectSiteService(p, clients, flags, api, holds, bookings), clients, slots, holds, bookings, api };
}

async function codeOf(fn: () => Promise<unknown>): Promise<string | undefined> {
  try { await fn(); return undefined; } catch (e) {
    const r = (e as { getResponse?: () => unknown }).getResponse?.();
    return (r as { code?: string })?.code ?? (e instanceof Error ? e.message : String(r));
  }
}
async function statusOf(fn: () => Promise<unknown>): Promise<number | undefined> {
  try { await fn(); return undefined; } catch (e) { return (e as { getStatus?: () => number }).getStatus?.(); }
}

type Fixture = { tenantId: string; clinicId: string; clinicianId: string; typeId: string; slots: { s: string; e: string }[] };

describe("W154 direct channel (G-02 slots, G-06 lifecycle, CLINIC_PAUSED)", () => {
  const main: Fixture = {} as never; // never listed, type NOT marketplace bookable, marketplace daily cap = 1
  const other: Fixture = {} as never; // a second organisation
  const clientIds: string[] = [];

  async function build(tag: string): Promise<Fixture> {
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const plan = await prisma.plan.findFirstOrThrow({ where: { key: PlanKey.PRO } });
    const tenant = await prisma.tenant.create({ data: { name: `W154 ${tag} ${suffix}`, deploymentCell: "frankfurt", marketId: market.id } });
    const clinic = await prisma.clinic.create({ data: { tenantId: tenant.id, nameEn: "Branch", nameAr: "فرع", country: "EG", city: "Cairo", addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w154", timezone: "Africa/Cairo", phone: "201000000154", email: `w154.${tag}.${suffix}@example.com`, licenseNumber: `EG-W154-${tag}`, defaultCurrency: "EGP", marketplaceBookingAutoConfirm: true } });
    await prisma.subscription.create({ data: { tenantId: tenant.id, planId: plan.id, status: SubscriptionStatus.ACTIVE, interval: BillingInterval.MONTHLY, clinicianSeats: 1, currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * DAY) } });
    const doc = await prisma.user.create({ data: { tenantId: tenant.id, email: `w154.dr.${tag}.${suffix}@example.com`, passwordHash: bcrypt.hashSync("demo", 10), displayName: "Dr W154", role: UserRole.PHYSICIAN } });
    await prisma.clinicianVerification.create({ data: { userId: doc.id, tenantId: tenant.id, status: VerificationStatus.VERIFIED, specialty: "GENERAL_MEDICINE", verifiedSpecialty: "GENERAL_MEDICINE", syndicateNumber: `SYND-W154-${tag}`, documentKeys: [] } });
    const week = emptyAvailabilityWeek("Africa/Cairo");
    for (const d of [0, 1, 2, 3, 4, 5, 6]) week.days[d]!.slots.push({ start: "09:00", end: "17:00" });
    await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, weekJson: week, marketplaceDailyCap: 1 } });
    // NOT marketplace bookable: a direct-only clinic never opted a type into the Marketplace.
    const type = await prisma.appointmentType.create({ data: { tenantId: tenant.id, clinicId: clinic.id, nameEn: "Visit", nameAr: "كشف", durationMinutes: 30, feeAmount: 300, colorHex: "#3b82f6", marketplaceBookable: false, minNoticeMinutes: 0, maxDaysAhead: 60, isActive: true } });
    // The fixture slots come from the internal channel (not under test), at least 3 days out so the default reschedule window is open.
    const s = (await new SlotService(raw, new OutboxEventService(raw)).getSlots({ tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, typeId: type.id, from: new Date(Date.now() + 3 * DAY), to: new Date(Date.now() + 5 * DAY), channel: "INTERNAL" })).slots;
    // Slots start every 15 minutes and last 30: keep a non-overlapping run so each index is an independent slot.
    const free: { s: string; e: string }[] = [];
    for (const x of s) if (!free.length || new Date(x.startsAt).getTime() >= new Date(free[free.length - 1]!.e).getTime()) free.push({ s: x.startsAt, e: x.endsAt });
    assert.ok(free.length >= 12, "fixture needs at least 12 independent slots");
    return { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, typeId: type.id, slots: free.slice(0, 12) };
  }

  before(async () => {
    await prisma.$connect();
    Object.assign(main, await build("main"));
    Object.assign(other, await build("other"));
  });

  after(async () => {
    for (const t of [main.tenantId, other.tenantId]) {
      await prisma.slotHold.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.appointment.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.clinicianAvailabilityTemplate.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.appointmentType.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.clinicianVerification.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.subscription.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.patient.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.clinic.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.deleteMany({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.platformIntegrationClient.deleteMany({ where: { id: { in: clientIds } } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  const principalFor = async (clinicIds: string[]): Promise<PlatformIntegrationPrincipal> => {
    const c = await stack().clients.create(`w154-${Math.random().toString(36).slice(2, 6)}`, { clinicIds });
    clientIds.push(c.id);
    const row = await prisma.platformIntegrationClient.findUniqueOrThrow({ where: { id: c.id } });
    return { id: row.id, clientKey: row.clientKey, name: row.name, scopes: row.scopes, ipAllowlist: row.ipAllowlist, allowedClinicIds: row.allowedClinicIds, allowedTenantIds: row.allowedTenantIds };
  };
  const patient = { phone: "+201011110154", firstNameEn: "Mona", lastNameEn: "Direct", gender: "F" as never };
  const bookBody = (f: Fixture, i: number) => ({ clinicId: f.clinicId, clinicianId: f.clinicianId, typeId: f.typeId, startsAt: f.slots[i]!.s, endsAt: f.slots[i]!.e, patient, marketplaceConsentGranted: true, remindersConsentGranted: true }) as never;
  const q = (f: Fixture) => ({ clinicianId: f.clinicianId, typeId: f.typeId, from: new Date(Date.now() + 3 * DAY).toISOString(), to: new Date(Date.now() + 5 * DAY).toISOString() });
  const book = async (client: PlatformIntegrationPrincipal, f: Fixture, i: number, key: string) =>
    (await stack().direct.confirmBooking(client, key, bookBody(f, i))) as { appointmentId: string; externalReference: string };

  describe("G-02: direct slots are computed on the direct channel", () => {
    it("a type that is not Marketplace bookable still yields slots (no Marketplace flag needed)", async () => {
      const out = (await stack().direct.listSlots(await principalFor([main.clinicId]), main.clinicId, q(main))) as { slots: unknown[]; channel: string };
      assert.ok(out.slots.length > 0);
      assert.equal(out.channel, "DIRECT");
    });

    it("the Marketplace daily cap (1) does not truncate direct slots", async () => {
      const out = (await stack().direct.listSlots(await principalFor([main.clinicId]), main.clinicId, q(main))) as { slots: { startsAt: string }[] };
      const perDay = new Map<string, number>();
      for (const s of out.slots) perDay.set(s.startsAt.slice(0, 10), (perDay.get(s.startsAt.slice(0, 10)) ?? 0) + 1);
      assert.ok(Math.max(...perDay.values()) > 1, "more than the Marketplace cap of 1 per day");
    });

    it("direct hold and booking work with the cap at 1, a non-bookable type and no listing; the source is CLINIC_LINK", async () => {
      const client = await principalFor([main.clinicId]);
      const { direct } = stack();
      await direct.createHold(client, `h1-${suffix}`, { clinicId: main.clinicId, clinicianId: main.clinicianId, typeId: main.typeId, startsAt: main.slots[1]!.s, endsAt: main.slots[1]!.e });
      await direct.createHold(client, `h2-${suffix}`, { clinicId: main.clinicId, clinicianId: main.clinicianId, typeId: main.typeId, startsAt: main.slots[2]!.s, endsAt: main.slots[2]!.e });
      const a = await book(client, main, 3, `cap-a-${suffix}`);
      const b = await book(client, main, 4, `cap-b-${suffix}`);
      for (const x of [a, b]) assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: x.appointmentId } })).bookingSource, BookingSource.CLINIC_LINK);
    });

    it("regression: the Marketplace channel keeps the bookable flag and the daily cap", async () => {
      const s = stack();
      const code = await codeOf(() => s.slots.getSlots({ tenantId: main.tenantId, clinicId: main.clinicId, clinicianId: main.clinicianId, typeId: main.typeId, from: new Date(Date.now() + 3 * DAY), to: new Date(Date.now() + 5 * DAY), channel: "MARKETPLACE" }));
      assert.match(String(code), /not marketplace bookable/i);
      await prisma.appointmentType.update({ where: { id: main.typeId }, data: { marketplaceBookable: true } });
      try {
        const { slots } = await s.slots.getSlots({ tenantId: main.tenantId, clinicId: main.clinicId, clinicianId: main.clinicianId, typeId: main.typeId, from: new Date(Date.now() + 3 * DAY), to: new Date(Date.now() + 5 * DAY), channel: "MARKETPLACE" });
        const perDay = new Map<string, number>();
        for (const x of slots) perDay.set(new Date(x.startsAt).toISOString().slice(0, 10), (perDay.get(new Date(x.startsAt).toISOString().slice(0, 10)) ?? 0) + 1);
        assert.ok(Math.max(...perDay.values()) <= 1, "the Marketplace channel still offers at most the cap per day");
      } finally {
        await prisma.appointmentType.update({ where: { id: main.typeId }, data: { marketplaceBookable: false } });
      }
    });
  });

  describe("G-06: read, cancel, reschedule on /direct/v1", () => {
    it("read returns the client's own booking; unknown, another client's and another organisation's are the same 404", async () => {
      const client = await principalFor([main.clinicId]);
      const made = await book(client, main, 5, `rd-${suffix}`);
      const got = (await stack().direct.getBooking(client, made.externalReference)) as { appointmentId: string; bookingSource: string };
      assert.equal(got.appointmentId, made.appointmentId);
      assert.equal(got.bookingSource, "CLINIC_LINK");
      const stranger = await principalFor([main.clinicId]);
      assert.equal(await statusOf(() => stack().direct.getBooking(stranger, made.externalReference)), 404);
      const foreign = await principalFor([other.clinicId]);
      assert.equal(await statusOf(() => stack().direct.getBooking(foreign, made.externalReference)), 404);
      assert.equal(await statusOf(() => stack().direct.getBooking(client, `nope-${suffix}`)), 404);
    });

    it("a direct client cannot reach a Marketplace-sourced booking of its own id (source must be CLINIC_LINK)", async () => {
      const client = await principalFor([main.clinicId]);
      const made = await book(client, main, 6, `src-${suffix}`);
      await prisma.appointment.update({ where: { id: made.appointmentId }, data: { bookingSource: BookingSource.KIORLY_MARKETPLACE } });
      try {
        assert.equal(await statusOf(() => stack().direct.getBooking(client, made.externalReference)), 404);
        assert.equal(await statusOf(() => stack().direct.cancelBooking(client, made.externalReference, {})), 404);
      } finally {
        await prisma.appointment.update({ where: { id: made.appointmentId }, data: { bookingSource: BookingSource.CLINIC_LINK } });
      }
    });

    it("cancel by the owner works with no listing, is idempotent, and a stranger gets 404", async () => {
      const client = await principalFor([main.clinicId]);
      const made = await book(client, main, 7, `cx-${suffix}`);
      const stranger = await principalFor([main.clinicId]);
      assert.equal(await statusOf(() => stack().direct.cancelBooking(stranger, made.externalReference, {})), 404);
      const out = (await stack().direct.cancelBooking(client, made.externalReference, { reason: "changed plans" })) as { status: string; cancelledBy: string };
      assert.equal(out.status, AppointmentStatus.CANCELLED);
      assert.equal(out.cancelledBy, "PATIENT");
      assert.equal(((await stack().direct.cancelBooking(client, made.externalReference, {})) as { status: string }).status, AppointmentStatus.CANCELLED);
      const row = await prisma.appointment.findUniqueOrThrow({ where: { id: made.appointmentId } });
      assert.equal(row.status, AppointmentStatus.CANCELLED);
    });

    it("tenant check at call time: a clinic removed from the allowlist, or the flag switched off, refuses even the owner", async () => {
      const client = await principalFor([main.clinicId]);
      const made = await book(client, main, 8, `al-${suffix}`);
      const flagOff = stack(false);
      assert.equal(await codeOf(() => flagOff.direct.getBooking(client, made.externalReference)), "FEATURE_DISABLED");
      assert.equal(await codeOf(() => flagOff.direct.cancelBooking(client, made.externalReference, {})), "FEATURE_DISABLED");
      assert.equal(await codeOf(() => flagOff.direct.rescheduleBooking(client, made.externalReference, { startsAt: main.slots[9]!.s })), "FEATURE_DISABLED");
      await stack().clients.setAllowlist(client.id, { clinicIds: [other.clinicId] });
      const narrowed = { ...client, allowedClinicIds: [other.clinicId] };
      assert.equal(await codeOf(() => stack().direct.getBooking(narrowed, made.externalReference)), "DIRECT_SITE_CLINIC_NOT_ALLOWED");
      assert.equal(await codeOf(() => stack().direct.cancelBooking(narrowed, made.externalReference, {})), "DIRECT_SITE_CLINIC_NOT_ALLOWED");
      assert.equal(await codeOf(() => stack().direct.rescheduleBooking(narrowed, made.externalReference, { startsAt: main.slots[9]!.s })), "DIRECT_SITE_CLINIC_NOT_ALLOWED");
    });

    it("reschedule moves the booking to a free slot with no listing and the cap at 1; the source stays CLINIC_LINK", async () => {
      const client = await principalFor([main.clinicId]);
      const made = await book(client, main, 9, `rs-${suffix}`);
      const out = (await stack().direct.rescheduleBooking(client, made.externalReference, { startsAt: main.slots[10]!.s, endsAt: main.slots[10]!.e })) as { startsAt: string; rescheduleCount: number };
      assert.equal(new Date(out.startsAt).getTime(), new Date(main.slots[10]!.s).getTime());
      assert.equal(out.rescheduleCount, 1);
      const row = await prisma.appointment.findUniqueOrThrow({ where: { id: made.appointmentId } });
      assert.equal(row.bookingSource, BookingSource.CLINIC_LINK);
    });

    it("reschedule onto a taken slot is 409 SLOT_TAKEN; a stranger gets 404", async () => {
      const client = await principalFor([main.clinicId]);
      const made = await book(client, main, 11, `rt-${suffix}`);
      assert.equal(await codeOf(() => stack().direct.rescheduleBooking(client, made.externalReference, { startsAt: main.slots[10]!.s, endsAt: main.slots[10]!.e })), "SLOT_TAKEN");
      const stranger = await principalFor([main.clinicId]);
      assert.equal(await statusOf(() => stack().direct.rescheduleBooking(stranger, made.externalReference, { startsAt: main.slots[0]!.s })), 404);
    });
  });

  describe("CLINIC_PAUSED", () => {
    it("a paused (INACTIVE) clinic answers 503 CLINIC_PAUSED to slots, hold, booking and reschedule, but read and cancel still work; resuming restores it", async () => {
      const client = await principalFor([main.clinicId]);
      const made = await book(client, main, 0, `ps-${suffix}`);
      await prisma.clinic.update({ where: { id: main.clinicId }, data: { recordStatus: ClinicRecordStatus.INACTIVE } });
      try {
        const d = stack().direct;
        assert.equal(await codeOf(() => d.listSlots(client, main.clinicId, q(main))), "CLINIC_PAUSED");
        assert.equal(await statusOf(() => d.listSlots(client, main.clinicId, q(main))), 503);
        assert.equal(await codeOf(() => d.createHold(client, `pz-${suffix}`, { clinicId: main.clinicId, clinicianId: main.clinicianId, typeId: main.typeId, startsAt: main.slots[1]!.s, endsAt: main.slots[1]!.e })), "CLINIC_PAUSED");
        assert.equal(await codeOf(() => d.confirmBooking(client, `pb-${suffix}`, bookBody(main, 2))), "CLINIC_PAUSED");
        assert.equal(await codeOf(() => d.rescheduleBooking(client, made.externalReference, { startsAt: main.slots[1]!.s })), "CLINIC_PAUSED");
        assert.equal(((await d.getBooking(client, made.externalReference)) as { appointmentId: string }).appointmentId, made.appointmentId);
        assert.equal(((await d.cancelBooking(client, made.externalReference, {})) as { status: string }).status, AppointmentStatus.CANCELLED);
      } finally {
        await prisma.clinic.update({ where: { id: main.clinicId }, data: { recordStatus: ClinicRecordStatus.ACTIVE } });
      }
      assert.ok(((await stack().direct.listSlots(client, main.clinicId, q(main))) as { slots: unknown[] }).slots.length > 0);
    });

    it("a disabled clinic (disabledAt set) is paused too", async () => {
      const client = await principalFor([main.clinicId]);
      await prisma.clinic.update({ where: { id: main.clinicId }, data: { disabledAt: new Date() } });
      try {
        assert.equal(await codeOf(() => stack().direct.listSlots(client, main.clinicId, q(main))), "CLINIC_PAUSED");
      } finally {
        await prisma.clinic.update({ where: { id: main.clinicId }, data: { disabledAt: null } });
      }
    });

    it("the allowlist and the flag are checked before the pause state (no state leak to a client that may not act on the clinic)", async () => {
      await prisma.clinic.update({ where: { id: main.clinicId }, data: { recordStatus: ClinicRecordStatus.INACTIVE } });
      try {
        const stranger = await principalFor([other.clinicId]);
        assert.equal(await codeOf(() => stack().direct.listSlots(stranger, main.clinicId, q(main))), "DIRECT_SITE_CLINIC_NOT_ALLOWED");
        const own = await principalFor([main.clinicId]);
        assert.equal(await codeOf(() => stack(false).direct.listSlots(own, main.clinicId, q(main))), "FEATURE_DISABLED");
      } finally {
        await prisma.clinic.update({ where: { id: main.clinicId }, data: { recordStatus: ClinicRecordStatus.ACTIVE } });
      }
    });
  });
});
