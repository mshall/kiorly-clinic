/**
 * W172 (V20.2 section 07 + AH-C2.c G-05): the direct-booking test matrix as an executable suite, synthetic data, private Postgres.
 *  - Fixture "direct" has NO Marketplace listing and every Marketplace handle refuses (any read of `prisma.marketplaceListing` throws, the listing service throws, the push notifier throws).
 *  - Fixture "both" has a LIVE Marketplace listing and Marketplace cap 1: proves ONE shared inventory and per-source caps (G-05).
 * Matrix: last available appointment; simultaneous requests; website vs reception; direct vs Marketplace; Marketplace unavailable during confirmation; provider temporarily
 * unavailable; cancellation; rescheduling; expired holds; duplicate submission; delayed confirmation; retry after timeout; staff-created appointments; no Marketplace account.
 * Commission is not changed here: a direct booking is the clinic's own commission-free CLINIC_LINK source (existing model), asserted only.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, BillingInterval, BookingSource, ClinicRecordStatus, ListingStatus, PlanKey, SlotHoldSource, SubscriptionStatus, UserRole, VerificationStatus } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { DateTime } from "luxon";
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
const PER_DAY = 16; // independent (non-overlapping) 30-minute slots per local day, 09:00-17:00

const refuse = (): never => {
  throw new Error("MARKETPLACE_HANDLE_USED: the direct channel must not touch a Marketplace listing");
};
/** `refuseListing`: every read of the Marketplace listing table throws (a direct path that still reads it fails loudly instead of getting `null`). */
const proxied = (refuseListing: boolean) =>
  new Proxy(raw, {
    get(target, key) {
      if (refuseListing && key === "marketplaceListing") return refuse();
      const v = Reflect.get(target, key) as unknown;
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
  }) as PrismaService;

function stack(opts: { refuseListing?: boolean; flagOn?: boolean; pushFails?: boolean } = {}) {
  const refuseListing = opts.refuseListing ?? true;
  const p = proxied(refuseListing);
  const audit = new AuditService(raw);
  const outbox = new OutboxEventService(raw);
  const slots = new SlotService(raw, outbox);
  const access = new MarketplaceAccessService(p);
  const holds = new SlotHoldService(p, slots, access);
  const push = { notifyKiorlyBooking: async () => { if (opts.pushFails) throw new Error("MARKETPLACE_DOWN: push/notify unavailable"); return { queued: 0 }; } } as never;
  const bookings = new MarketplaceBookingService(
    p, access, new MarketplacePatientIntakeService(raw), {} as AppointmentsService, new ConsentPolicyService(raw, audit), audit, outbox,
    new AppointmentOutboxService(outbox), slots, new NewPatientService(raw), push,
  );
  const snaps = new MarketplaceFlagSnapshotService(raw, {} as never);
  snaps.setSnapshotForTests(snapshotFor({ gates: { [DIRECT_SITE_FLAG_KEY]: opts.flagOn ?? true } }));
  const flags = new FeatureFlagsService(raw, { resolve: async () => ({ entitlements: new Proxy({}, { get: () => true }) }) } as never, snaps);
  const api = new MarketplaceApiService({} as never, access, { listMarketplaceClinics: refuseListing ? refuse : async () => [] } as never, p, slots);
  const clients = new DirectSiteClientService(raw);
  return { direct: new DirectSiteService(p, clients, flags, api, holds, bookings), clients, slots, holds, bookings, api };
}

async function codeOf(fn: () => Promise<unknown>): Promise<string | undefined> {
  try { await fn(); return undefined; } catch (e) {
    const r = (e as { getResponse?: () => unknown }).getResponse?.();
    return (r as { code?: string })?.code ?? (e instanceof Error ? e.message : String(r));
  }
}

type Fixture = { tenantId: string; clinicId: string; clinicianId: string; typeId: string; slots: { s: string; e: string }[]; last?: { s: string; e: string }[] };

describe("W172 section 07 matrix: direct booking and availability ownership", () => {
  const direct: Fixture = {} as never; // never listed, type NOT marketplace bookable, cap 1
  const both: Fixture = {} as never; // LIVE listing, type marketplace bookable, cap 1
  const lastOne: Fixture = {} as never; // exactly ONE bookable slot per day (a single 30-minute window)
  const clientIds: string[] = [];
  const tenants: string[] = [];

  async function build(tag: string, o: { listing: boolean; window?: { start: string; end: string }; need: number }): Promise<Fixture> {
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const plan = await prisma.plan.findFirstOrThrow({ where: { key: PlanKey.PRO } });
    const tenant = await prisma.tenant.create({ data: { name: `W172 ${tag} ${suffix}`, deploymentCell: "frankfurt", marketId: market.id } });
    tenants.push(tenant.id);
    const clinic = await prisma.clinic.create({ data: { tenantId: tenant.id, nameEn: "Branch", nameAr: "فرع", country: "EG", city: "Cairo", addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w172", timezone: "Africa/Cairo", phone: "201000000172", email: `w172.${tag}.${suffix}@example.com`, licenseNumber: `EG-W172-${tag}`, defaultCurrency: "EGP", marketplaceBookingAutoConfirm: true } });
    await prisma.subscription.create({ data: { tenantId: tenant.id, planId: plan.id, status: SubscriptionStatus.ACTIVE, interval: BillingInterval.MONTHLY, clinicianSeats: 1, currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * DAY) } });
    const doc = await prisma.user.create({ data: { tenantId: tenant.id, email: `w172.dr.${tag}.${suffix}@example.com`, passwordHash: bcrypt.hashSync("demo", 10), displayName: "Dr W172", role: UserRole.PHYSICIAN } });
    await prisma.clinicianVerification.create({ data: { userId: doc.id, tenantId: tenant.id, status: VerificationStatus.VERIFIED, specialty: "GENERAL_MEDICINE", verifiedSpecialty: "GENERAL_MEDICINE", syndicateNumber: `SYND-W172-${tag}`, documentKeys: [] } });
    const week = emptyAvailabilityWeek("Africa/Cairo");
    for (const d of [0, 1, 2, 3, 4, 5, 6]) week.days[d]!.slots.push(o.window ? { start: o.window.start, end: o.window.end } : { start: "09:00", end: "17:00" });
    await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, weekJson: week, marketplaceDailyCap: 1 } });
    if (o.listing) await prisma.marketplaceListing.create({ data: { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, status: ListingStatus.LIVE, profileJson: {} } });
    const type = await prisma.appointmentType.create({ data: { tenantId: tenant.id, clinicId: clinic.id, nameEn: "Visit", nameAr: "كشف", durationMinutes: 30, feeAmount: 300, colorHex: "#3b82f6", marketplaceBookable: o.listing, minNoticeMinutes: 0, maxDaysAhead: 60, isActive: true } });
    // Start at a clinic-local midnight, not "now + 3 days": at 09:00:30 Cairo the day's 09:00 slot is before `from`, the 15-minute phase shifts, a day then has 15 slots instead of 16
    // and the Marketplace channel (cap 1 = only the day's FIRST free start is offered) no longer offers the slot a test picked. Time-of-day dependent before this (W174 CI, 07:00Z).
    const fixtureFrom = DateTime.now().setZone("Africa/Cairo").plus({ days: 3 }).startOf("day").toUTC().toJSDate();
    const s = (await new SlotService(raw, new OutboxEventService(raw)).getSlots({ tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, typeId: type.id, from: fixtureFrom, to: new Date(fixtureFrom.getTime() + 9 * DAY), channel: "INTERNAL" })).slots;
    const free: { s: string; e: string }[] = [];
    for (const x of s) if (!free.length || new Date(x.startsAt).getTime() >= new Date(free[free.length - 1]!.e).getTime()) free.push({ s: x.startsAt, e: x.endsAt });
    assert.ok(free.length >= o.need, `fixture ${tag} needs ${o.need} independent slots, got ${free.length}`);
    return { tenantId: tenant.id, clinicId: clinic.id, clinicianId: doc.id, typeId: type.id, slots: free.slice(0, o.need) };
  }

  /** Slot `i` of local day `d` (days are blocks of PER_DAY non-overlapping slots). */
  const at = (f: Fixture, d: number, i: number) => f.slots[d * PER_DAY + i]!;

  before(async () => {
    await prisma.$connect();
    Object.assign(direct, await build("direct", { listing: false, need: PER_DAY * 6 }));
    Object.assign(both, await build("both", { listing: true, need: PER_DAY * 4 }));
    Object.assign(lastOne, await build("last", { listing: false, window: { start: "09:00", end: "09:30" }, need: 4 }));
  });

  after(async () => {
    for (const t of tenants) {
      await prisma.marketplaceListing.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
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
    const c = await stack().clients.create(`w172-${Math.random().toString(36).slice(2, 7)}`, { clinicIds });
    clientIds.push(c.id);
    const row = await prisma.platformIntegrationClient.findUniqueOrThrow({ where: { id: c.id } });
    return { id: row.id, clientKey: row.clientKey, name: row.name, scopes: row.scopes, ipAllowlist: row.ipAllowlist, allowedClinicIds: row.allowedClinicIds, allowedTenantIds: row.allowedTenantIds };
  };
  let phone = 0;
  const newPatient = () => ({ phone: `+2010${String(7_200_000 + ++phone).padStart(7, "0")}`, firstNameEn: "Mona", lastNameEn: `Direct${phone}`, gender: "F" as never });
  const bookBody = (f: Fixture, s: { s: string; e: string }, extra: Record<string, unknown> = {}) =>
    ({ clinicId: f.clinicId, clinicianId: f.clinicianId, typeId: f.typeId, startsAt: s.s, endsAt: s.e, patient: newPatient(), marketplaceConsentGranted: true, remindersConsentGranted: true, ...extra }) as never;
  const holdBody = (f: Fixture, s: { s: string; e: string }) => ({ clinicId: f.clinicId, clinicianId: f.clinicianId, typeId: f.typeId, startsAt: s.s, endsAt: s.e });
  const win = (s: { s: string }) => ({ clinicianId: "", typeId: "", from: new Date(new Date(s.s).getTime() - 3_600_000).toISOString(), to: new Date(new Date(s.s).getTime() + 3_600_000).toISOString() });
  const listAround = async (client: PlatformIntegrationPrincipal, f: Fixture, s: { s: string }) =>
    ((await stack().direct.listSlots(client, f.clinicId, { ...win(s), clinicianId: f.clinicianId, typeId: f.typeId })) as { slots: { startsAt: string }[] }).slots.map((x) => new Date(x.startsAt).getTime());
  const offered = async (client: PlatformIntegrationPrincipal, f: Fixture, s: { s: string }) => (await listAround(client, f, s)).includes(new Date(s.s).getTime());
  const apptCount = (f: Fixture, s: { s: string }) =>
    prisma.appointment.count({ where: { tenantId: f.tenantId, clinicianId: f.clinicianId, startsAt: new Date(s.s), status: { notIn: [AppointmentStatus.CANCELLED] } } });
  const book = async (client: PlatformIntegrationPrincipal, f: Fixture, s: { s: string; e: string }, key: string, extra: Record<string, unknown> = {}) =>
    (await stack().direct.confirmBooking(client, key, bookBody(f, s, extra))) as { appointmentId: string; externalReference: string };

  describe("1 last available appointment (and 14 provider with no Marketplace account)", () => {
    it("the only slot of the day is offered once, one booking takes it, the second is SLOT_TAKEN with no alternative that day", async () => {
      const client = await principalFor([lastOne.clinicId]);
      const only = lastOne.slots[0]!;
      assert.equal(await offered(client, lastOne, only), true);
      const made = await book(client, lastOne, only, `last-1-${suffix}`);
      assert.equal(made.externalReference, `last-1-${suffix}`);
      assert.equal(await offered(client, lastOne, only), false);
      const other = await principalFor([lastOne.clinicId]);
      assert.equal(await codeOf(() => book(other, lastOne, only, `last-2-${suffix}`)), "SLOT_TAKEN");
      assert.equal(await apptCount(lastOne, only), 1);
      const row = await prisma.appointment.findUniqueOrThrow({ where: { id: made.appointmentId } });
      assert.equal(row.bookingSource, BookingSource.CLINIC_LINK, "direct bookings are the clinic's own commission-free source (existing model, only verified)");
    });
  });

  describe("2 multiple simultaneous booking requests", () => {
    it("eight clients race for one slot with eight different keys: exactly one wins, the rest are SLOT_TAKEN, one appointment row", async () => {
      const s = at(direct, 0, 0);
      const clients = await Promise.all(Array.from({ length: 8 }, () => principalFor([direct.clinicId])));
      const res = await Promise.all(clients.map((c, i) => codeOf(() => book(c, direct, s, `race-${i}-${suffix}`))));
      assert.equal(res.filter((x) => x === undefined).length, 1, `winners: ${JSON.stringify(res)}`);
      assert.ok(res.filter((x) => x !== undefined).every((x) => x === "SLOT_TAKEN"), JSON.stringify(res));
      assert.equal(await apptCount(direct, s), 1);
    });

    it("a hold and an unheld booking race for one slot (different locks on the two paths): never both", async () => {
      for (let round = 0; round < 6; round++) {
        const s = at(direct, 1, round * 2);
        const a = await principalFor([direct.clinicId]);
        const b = await principalFor([direct.clinicId]);
        const [h, k] = await Promise.all([
          codeOf(() => stack().direct.createHold(a, `hr-${round}-${suffix}`, holdBody(direct, s))),
          codeOf(() => book(b, direct, s, `br-${round}-${suffix}`)),
        ]);
        const holds = await prisma.slotHold.count({ where: { tenantId: direct.tenantId, clinicianId: direct.clinicianId, startsAt: new Date(s.s), expiresAt: { gt: new Date() } } });
        const appts = await apptCount(direct, s);
        assert.ok(holds + appts <= 1, `round ${round}: hold=${h ?? "ok"} booking=${k ?? "ok"} holds=${holds} appts=${appts}`);
      }
    });
  });

  describe("3 direct website vs reception, 13 staff-created appointments", () => {
    it("a reception booking (FRONT_DESK row) removes the slot from direct availability and direct hold/booking are SLOT_TAKEN", async () => {
      const client = await principalFor([direct.clinicId]);
      const s = at(direct, 2, 0);
      const patient = await prisma.patient.create({ data: { tenantId: direct.tenantId, mrn: `MRN-W172-${suffix}`, firstNameEn: "Walk", lastNameEn: "In", phone: `+2010${String(7_900_000 + ++phone)}`, gender: "M" } });
      await prisma.appointment.create({ data: { tenantId: direct.tenantId, clinicId: direct.clinicId, patientId: patient.id, clinicianId: direct.clinicianId, appointmentTypeId: direct.typeId, startsAt: new Date(s.s), endsAt: new Date(s.e), status: AppointmentStatus.CONFIRMED, bookingSource: BookingSource.FRONT_DESK } });
      assert.equal(await offered(client, direct, s), false);
      assert.equal(await codeOf(() => stack().direct.createHold(client, `rc-h-${suffix}`, holdBody(direct, s))), "SLOT_TAKEN");
      assert.equal(await codeOf(() => book(client, direct, s, `rc-b-${suffix}`)), "SLOT_TAKEN");
    });

    it("a direct booking removes the slot from the reception (INTERNAL) channel too: one inventory", async () => {
      const client = await principalFor([direct.clinicId]);
      const s = at(direct, 2, 1);
      await book(client, direct, s, `dr-${suffix}`);
      const internal = await stack().slots.getSlots({ tenantId: direct.tenantId, clinicId: direct.clinicId, clinicianId: direct.clinicianId, typeId: direct.typeId, from: new Date(new Date(s.s).getTime() - 3_600_000), to: new Date(new Date(s.s).getTime() + 3_600_000), channel: "INTERNAL" });
      assert.ok(!internal.slots.some((x) => new Date(x.startsAt).getTime() === new Date(s.s).getTime()));
    });

    it("an active direct hold (source DIRECT) removes the slot from the reception channel too (staff do not book over a patient who is checking out)", async () => {
      const client = await principalFor([direct.clinicId]);
      const s = at(direct, 2, 2);
      await stack().direct.createHold(client, `rh-${suffix}`, holdBody(direct, s));
      const held = await prisma.slotHold.findFirstOrThrow({ where: { tenantId: direct.tenantId, startsAt: new Date(s.s), expiresAt: { gt: new Date() } } });
      assert.equal(held.source, SlotHoldSource.DIRECT);
      const internal = await stack().slots.getSlots({ tenantId: direct.tenantId, clinicId: direct.clinicId, clinicianId: direct.clinicianId, typeId: direct.typeId, from: new Date(new Date(s.s).getTime() - 3_600_000), to: new Date(new Date(s.s).getTime() + 3_600_000), channel: "INTERNAL" });
      assert.ok(!internal.slots.some((x) => new Date(x.startsAt).getTime() === new Date(s.s).getTime()));
    });
  });

  describe("4 direct vs Marketplace on one inventory, and G-05 per-source caps", () => {
    it("a Marketplace hold blocks the same slot for direct, and a direct booking blocks it for the Marketplace (SLOT_TAKEN both ways)", async () => {
      const s = stack({ refuseListing: false });
      const dc = await principalFor([both.clinicId]);
      const mc = await principalFor([both.clinicId]);
      const mHeld = at(both, 0, 0);
      await s.holds.createHold(mc, { ...holdBody(both, mHeld), externalRef: `m-hold-${suffix}` } as never);
      assert.equal(await codeOf(() => stack({ refuseListing: false }).direct.createHold(dc, `d-on-m-${suffix}`, holdBody(both, mHeld))), "SLOT_TAKEN");
      const dBooked = at(both, 1, 0);
      await stack({ refuseListing: false }).direct.confirmBooking(dc, `d-book-${suffix}`, bookBody(both, dBooked));
      assert.equal(await codeOf(() => s.bookings.createBooking(mc, `m-on-d-${suffix}`, bookBody(both, dBooked, { channel: "MARKETPLACE" }))), "SLOT_TAKEN");
    });

    it("G-05: direct holds do NOT count toward the Marketplace daily cap of a clinic that also lists (cap 1, three direct holds, then one Marketplace hold fits)", async () => {
      const s = stack({ refuseListing: false });
      const dc = await principalFor([both.clinicId]);
      const mc = await principalFor([both.clinicId]);
      for (let i = 0; i < 3; i++) await s.direct.createHold(dc, `g5-d${i}-${suffix}`, holdBody(both, at(both, 2, i)));
      const sources = await prisma.slotHold.findMany({ where: { tenantId: both.tenantId, externalRef: { startsWith: `ds:${dc.id}:g5-d` } }, select: { source: true } });
      assert.equal(sources.length, 3);
      assert.ok(sources.every((x) => x.source === SlotHoldSource.DIRECT));
      const mh = (await s.holds.createHold(mc, { ...holdBody(both, at(both, 2, 3)), externalRef: `g5-m1-${suffix}` } as never)) as { id?: string };
      assert.ok(mh);
      const row = await prisma.slotHold.findUniqueOrThrow({ where: { externalRef: `g5-m1-${suffix}` } });
      assert.equal(row.source, SlotHoldSource.MARKETPLACE);
      // the Marketplace cap itself still binds its own channel: the Marketplace slot list offers only the first free slot per day (cap 1); the next one, after the first is held, is refused on the write path
      assert.equal(await codeOf(() => s.holds.createHold(mc, { ...holdBody(both, at(both, 2, 4)), externalRef: `g5-m2-${suffix}` } as never)), "MARKETPLACE_DAILY_CAP_REACHED");
    });

    it("G-05: Marketplace holds never consume direct capacity (direct has no cap), and the inventory is still one pool (the held slot is gone for direct)", async () => {
      const s = stack({ refuseListing: false });
      const dc = await principalFor([both.clinicId]);
      const mc = await principalFor([both.clinicId]);
      const mSlot = at(both, 3, 0);
      await s.holds.createHold(mc, { ...holdBody(both, mSlot), externalRef: `g5b-m-${suffix}` } as never);
      assert.equal(await offered(dc, both, mSlot), false);
      for (let i = 1; i < 4; i++) await s.direct.createHold(dc, `g5b-d${i}-${suffix}`, holdBody(both, at(both, 3, i)));
    });
  });

  describe("5 Marketplace unavailable during confirmation (direct clinic, no listing)", () => {
    it("the booking commits although every Marketplace handle fails: listing reads throw and the Kiorly push notifier throws", async () => {
      const client = await principalFor([direct.clinicId]);
      const s = at(direct, 3, 0);
      const out = (await stack({ pushFails: true }).direct.confirmBooking(client, `mu-${suffix}`, bookBody(direct, s))) as { appointmentId: string };
      assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: out.appointmentId } })).status, AppointmentStatus.CONFIRMED);
    });
  });

  describe("6 provider temporarily unavailable", () => {
    it("clinic paused after the hold: confirm is 503 CLINIC_PAUSED, the hold stays, and confirm works again after resume", async () => {
      const client = await principalFor([direct.clinicId]);
      const s = at(direct, 3, 1);
      await stack().direct.createHold(client, `pu-${suffix}`, holdBody(direct, s));
      await prisma.clinic.update({ where: { id: direct.clinicId }, data: { recordStatus: ClinicRecordStatus.INACTIVE } });
      try {
        assert.equal(await codeOf(() => book(client, direct, s, `pu-b-${suffix}`, { holdExternalRef: `pu-${suffix}` })), "CLINIC_PAUSED");
      } finally {
        await prisma.clinic.update({ where: { id: direct.clinicId }, data: { recordStatus: ClinicRecordStatus.ACTIVE } });
      }
      assert.equal(await apptCount(direct, s), 0);
      const made = await book(client, direct, s, `pu-b-${suffix}`, { holdExternalRef: `pu-${suffix}` });
      assert.ok(made.appointmentId);
    });

    it("a blocked period on the clinician removes the slots (no hold, no booking), then lifting it restores them", async () => {
      const client = await principalFor([direct.clinicId]);
      const s = at(direct, 3, 2);
      const tpl = await prisma.clinicianAvailabilityTemplate.findFirstOrThrow({ where: { tenantId: direct.tenantId, clinicianId: direct.clinicianId } });
      await prisma.clinicianAvailabilityTemplate.update({ where: { id: tpl.id }, data: { blockedJson: [{ from: new Date(new Date(s.s).getTime() - 1_800_000).toISOString(), to: new Date(new Date(s.e).getTime() + 1_800_000).toISOString() }] as never } });
      await stack().slots.invalidateAndNotify(direct.tenantId, direct.clinicId, direct.clinicianId, "test_block"); // what the availability editor does on save
      try {
        assert.equal(await codeOf(() => stack().direct.createHold(client, `bl-${suffix}`, holdBody(direct, s))), "SLOT_TAKEN");
        assert.equal(await codeOf(() => book(client, direct, s, `bl-b-${suffix}`)), "SLOT_TAKEN");
      } finally {
        await prisma.clinicianAvailabilityTemplate.update({ where: { id: tpl.id }, data: { blockedJson: tpl.blockedJson as never } });
        await stack().slots.invalidateAndNotify(direct.tenantId, direct.clinicId, direct.clinicianId, "test_unblock");
      }
      assert.ok(await book(client, direct, s, `bl-b2-${suffix}`));
    });
  });

  describe("6b a booking or reschedule must land on an offered slot (not only a hold)", () => {
    it("an unheld booking outside the working hours is refused (SLOT_TAKEN with alternatives), no appointment row", async () => {
      const client = await principalFor([direct.clinicId]);
      const day = new Date(at(direct, 3, 3).s);
      const night = { s: new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 0, 0)).toISOString(), e: new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 0, 30)).toISOString() }; // 02:00 Cairo, outside 09:00-17:00
      assert.equal(await codeOf(() => book(client, direct, night, `oh-${suffix}`)), "SLOT_TAKEN");
      assert.equal(await prisma.appointment.count({ where: { tenantId: direct.tenantId, startsAt: new Date(night.s) } }), 0);
    });

    it("an unheld booking that starts 15 minutes after a live hold (overlapping, not equal start) is refused", async () => {
      const a = await principalFor([direct.clinicId]);
      const b = await principalFor([direct.clinicId]);
      const s = at(direct, 3, 4);
      await stack().direct.createHold(a, `ov-${suffix}`, holdBody(direct, s));
      const shifted = { s: new Date(new Date(s.s).getTime() + 900_000).toISOString(), e: new Date(new Date(s.e).getTime() + 900_000).toISOString() };
      assert.equal(await codeOf(() => book(b, direct, shifted, `ov-b-${suffix}`)), "SLOT_TAKEN");
      assert.equal(await prisma.appointment.count({ where: { tenantId: direct.tenantId, clinicianId: direct.clinicianId, startsAt: new Date(shifted.s) } }), 0);
    });

    it("a reschedule to a time outside the working hours is refused, and the booking stays where it was", async () => {
      const client = await principalFor([direct.clinicId]);
      const s = at(direct, 3, 5);
      const made = await book(client, direct, s, `rso-${suffix}`);
      const day = new Date(s.s);
      const night = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 0, 0)).toISOString();
      assert.equal(await codeOf(() => stack().direct.rescheduleBooking(client, made.externalReference, { startsAt: night })), "SLOT_TAKEN");
      assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: made.appointmentId } })).startsAt.toISOString(), new Date(s.s).toISOString());
    });
  });

  describe("7 cancellation, 8 rescheduling", () => {
    it("cancel frees the slot at once: it is offered again and another client can book it", async () => {
      const client = await principalFor([direct.clinicId]);
      const s = at(direct, 4, 0);
      const made = await book(client, direct, s, `cx-${suffix}`);
      assert.equal(await offered(client, direct, s), false);
      await stack().direct.cancelBooking(client, made.externalReference, {});
      assert.equal(await offered(client, direct, s), true);
      const other = await principalFor([direct.clinicId]);
      assert.ok(await book(other, direct, s, `cx2-${suffix}`));
    });

    it("reschedule frees the old slot and takes the new one; two bookings racing for one target slot: exactly one moves", async () => {
      const client = await principalFor([direct.clinicId]);
      const [s1, s2, target] = [at(direct, 4, 2), at(direct, 4, 3), at(direct, 4, 4)];
      const a = await book(client, direct, s1, `rs-a-${suffix}`);
      const b = await book(client, direct, s2, `rs-b-${suffix}`);
      const r = await Promise.all([a, b].map((m) => codeOf(() => stack().direct.rescheduleBooking(client, m.externalReference, { startsAt: target.s, endsAt: target.e }))));
      assert.equal(r.filter((x) => x === undefined).length, 1, JSON.stringify(r));
      assert.ok(r.filter((x) => x !== undefined).every((x) => x === "SLOT_TAKEN"), JSON.stringify(r));
      assert.equal(await apptCount(direct, target), 1);
      const moved = r[0] === undefined ? s1 : s2;
      assert.equal(await offered(client, direct, moved), true, "the slot the moved booking left is free again");
    });
  });

  describe("9 expired slot holds, 11 delayed confirmation", () => {
    it("an expired hold frees the slot for another client; the late first client cannot take it back (SLOT_TAKEN), no double booking", async () => {
      const a = await principalFor([direct.clinicId]);
      const b = await principalFor([direct.clinicId]);
      const s = at(direct, 4, 5);
      await stack().direct.createHold(a, `ex-${suffix}`, holdBody(direct, s));
      await prisma.slotHold.updateMany({ where: { externalRef: { startsWith: `ds:${a.id}:ex-` } }, data: { expiresAt: new Date(Date.now() - 1000) } });
      assert.equal(await offered(b, direct, s), true);
      assert.ok(await book(b, direct, s, `ex-b-${suffix}`));
      assert.equal(await codeOf(() => book(a, direct, s, `ex-a-${suffix}`, { holdExternalRef: `ex-${suffix}` })), "SLOT_TAKEN");
      assert.equal(await apptCount(direct, s), 1);
    });

    it("delayed confirmation: an expired hold on a slot nobody else took still books (the slot was free); the expired hold row never blocks", async () => {
      const a = await principalFor([direct.clinicId]);
      const s = at(direct, 4, 6);
      await stack().direct.createHold(a, `dl-${suffix}`, holdBody(direct, s));
      await prisma.slotHold.updateMany({ where: { externalRef: { startsWith: `ds:${a.id}:dl-` } }, data: { expiresAt: new Date(Date.now() - 1000) } });
      const made = await book(a, direct, s, `dl-b-${suffix}`, { holdExternalRef: `dl-${suffix}` });
      assert.ok(made.appointmentId);
      assert.equal(await apptCount(direct, s), 1);
    });

    it("confirming with a live hold consumes it (the hold row is gone, the appointment exists)", async () => {
      const a = await principalFor([direct.clinicId]);
      const s = at(direct, 4, 7);
      await stack().direct.createHold(a, `cn-${suffix}`, holdBody(direct, s));
      await book(a, direct, s, `cn-b-${suffix}`, { holdExternalRef: `cn-${suffix}` });
      assert.equal(await prisma.slotHold.count({ where: { externalRef: `ds:${a.id}:cn-${suffix}` } }), 0);
      assert.equal(await apptCount(direct, s), 1);
    });
  });

  describe("10 duplicate submission (idempotent), 12 retry after timeout", () => {
    it("the same key submitted five times in parallel: one appointment, the same id for all", async () => {
      const client = await principalFor([direct.clinicId]);
      const s = at(direct, 5, 0);
      const body = bookBody(direct, s);
      const out = await Promise.all(Array.from({ length: 5 }, () => stack().direct.confirmBooking(client, `dup-${suffix}`, body).then((r) => (r as { appointmentId: string }).appointmentId, (e: unknown) => `ERR:${(e as { getResponse?: () => { code?: string } }).getResponse?.().code ?? String(e)}`)));
      assert.ok(out.every((x) => x === out[0]), JSON.stringify(out));
      assert.ok(!String(out[0]).startsWith("ERR"), JSON.stringify(out));
      assert.equal(await apptCount(direct, s), 1);
    });

    it("the same key for a different slot is refused (IDEMPOTENCY_KEY_REUSED), and the same hold key twice returns the same hold", async () => {
      const client = await principalFor([direct.clinicId]);
      await book(client, direct, at(direct, 5, 1), `kr-${suffix}`);
      assert.equal(await codeOf(() => book(client, direct, at(direct, 5, 2), `kr-${suffix}`)), "IDEMPOTENCY_KEY_REUSED");
      const h1 = (await stack().direct.createHold(client, `hk-${suffix}`, holdBody(direct, at(direct, 5, 3)))) as { id: string };
      const h2 = (await stack().direct.createHold(client, `hk-${suffix}`, holdBody(direct, at(direct, 5, 3)))) as { id: string };
      assert.equal(h1.id, h2.id);
      assert.equal(await prisma.slotHold.count({ where: { externalRef: `ds:${client.id}:hk-${suffix}` } }), 1);
    });

    it("retry after a timeout (the client never saw the first answer): the retry with the same key returns the committed booking, no second row, no SLOT_TAKEN", async () => {
      const client = await principalFor([direct.clinicId]);
      const s = at(direct, 5, 4);
      const first = await book(client, direct, s, `rt-${suffix}`);
      const retry = await book(client, direct, s, `rt-${suffix}`);
      assert.equal(retry.appointmentId, first.appointmentId);
      assert.equal(await apptCount(direct, s), 1);
      // and a retry of the whole hold -> confirm flow after the hold was consumed
      const s2 = at(direct, 5, 5);
      await stack().direct.createHold(client, `rt-h-${suffix}`, holdBody(direct, s2));
      const c1 = await book(client, direct, s2, `rt-c-${suffix}`, { holdExternalRef: `rt-h-${suffix}` });
      const c2 = await book(client, direct, s2, `rt-c-${suffix}`, { holdExternalRef: `rt-h-${suffix}` });
      assert.equal(c2.appointmentId, c1.appointmentId);
      assert.equal(await apptCount(direct, s2), 1);
    });
  });
});
