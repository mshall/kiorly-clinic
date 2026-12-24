import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { Prisma, SlotHoldSource } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { SlotService } from "../scheduling/slot.service";
import type { PlatformIntegrationPrincipal } from "./platform-integration-client.service";
import { defaultSlotHoldMinutes, SLOT_TAKEN_CODE } from "./marketplace-booking.constants";
import { MarketplaceAccessService, slotChannelFor, type BookingAccess } from "./marketplace-access.service";
import { ACTIVE_APPOINTMENT_STATUSES, addMinutes } from "../common/appointment-scheduling";
import { encryptVisitAddress } from "../home-visits/address-crypto";
import { FeatureFlagsService, requireFeature } from "../feature-flags/feature-flags-public";
import { HomeVisitRuleException } from "../home-visits/home-visit.errors";
import { HomeVisitService } from "../home-visits/home-visit.service";
import { parseVisitAddress, VisitAddressError } from "../home-visits/visit-address";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { assertTelehealthBookable } from "../telehealth/telehealth-availability";

export type CreateSlotHoldInput = {
  clinicId: string;
  clinicianId: string;
  typeId: string;
  startsAt: string;
  endsAt?: string;
  externalRef: string;
  /** KX-09 §03 / HVBK03 — required for HOME visit types, ignored (never stored) for in-clinic types. */
  visitAddress?: unknown;
};

@Injectable()
export class SlotHoldService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly slots: SlotService,
    private readonly access: MarketplaceAccessService,
    @Optional() private readonly homeVisits?: HomeVisitService,
    @Optional() private readonly flags?: FeatureFlagsService,
    @Optional() private readonly entitlements?: EntitlementsService,
  ) {}

  async createHold(client: PlatformIntegrationPrincipal, body: CreateSlotHoldInput, access?: BookingAccess) {
    const tenantId = await this.access.resolveTenant(access, body.clinicId, body.clinicianId);
    await this.access.assertBookable(access, body.clinicId, body.clinicianId);
    await this.access.assertSameMarket(tenantId, (body as { market?: unknown }).market);
    const start = new Date(body.startsAt);
    const end = body.endsAt ? new Date(body.endsAt) : addMinutes(start, 30);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new BadRequestException("Invalid startsAt/endsAt");
    }
    const ref = body.externalRef.trim();
    if (!ref) throw new BadRequestException("externalRef is required");

    const existingRef = await this.prisma.slotHold.findUnique({ where: { externalRef: ref } });
    if (existingRef && existingRef.expiresAt > new Date()) {
      return this.serializeHold(existingRef);
    }
    // Slice C T03: a lapsed hold under the same reference (the patient came back after the five minutes) is swept now; otherwise the unique externalRef made the re-hold fail as a false SLOT_TAKEN until the sweeper ran.
    if (existingRef) await this.prisma.slotHold.deleteMany({ where: { id: existingRef.id, expiresAt: { lte: new Date() } } });

    // HVBK03: a HOME visit type needs the patient's address on the hold (stored encrypted; never echoed back, never logged).
    const holdType = await this.prisma.appointmentType.findFirst({ where: { id: body.typeId, tenantId, clinicId: body.clinicId }, select: { serviceLocation: true } });
    // ADR-039: a telehealth hold needs flag + entitlement + a doctor who offers telehealth (403 FEATURE_DISABLED / TELEHEALTH_NOT_OFFERED).
    if (holdType?.serviceLocation === "VIDEO") {
      await assertTelehealthBookable({ prisma: this.prisma as never, flags: this.flags, entitlements: this.entitlements }, tenantId, body.clinicianId);
    }
    let visitAddressCiphertext: string | null = null;
    let visitDistrict: string | null = null;
    if (holdType?.serviceLocation === "HOME") {
      if (this.flags) await requireFeature(this.flags, tenantId, "clinic.home_visits"); // new home bookings are launch-locked
      let address;
      try {
        address = parseVisitAddress(body.visitAddress, { requireLine1: true });
      } catch (e) {
        if (e instanceof VisitAddressError) throw new HomeVisitRuleException(e.code, e.message);
        throw e;
      }
      if (!this.homeVisits) throw new BadRequestException("Home visits are not available");
      await this.homeVisits.assertCovered(tenantId, body.clinicianId, address.district); // 422 OUT_OF_COVERAGE
      visitAddressCiphertext = encryptVisitAddress(address, tenantId);
      visitDistrict = address.district;
    }

    const available = await this.slots.getSlots({
      tenantId,
      clinicId: body.clinicId,
      clinicianId: body.clinicianId,
      typeId: body.typeId,
      from: addMinutes(start, -1),
      to: addMinutes(end, 1),
      channel: slotChannelFor(access),
    });
    const ok = available.slots.some(
      (s) => new Date(s.startsAt).getTime() === start.getTime() && new Date(s.endsAt).getTime() === end.getTime(),
    );
    if (!ok) {
      throw new ConflictException({
        code: SLOT_TAKEN_CODE,
        message: "Slot is not available",
        alternatives: await this.nearestAlternatives(tenantId, body, start, access),
      });
    }

    try {
      // BK-04: serialise per clinician so two parallel holds for one slot cannot both pass the availability check
      // above (check-then-insert race). The overlap re-check runs under the lock against committed rows, not the cache.
      const hold = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`slot-hold:${body.clinicianId}`}))`;
        if (access !== "DIRECT") { // the daily cap is a Marketplace rule; the clinic's own channel has none (AH-C2.c G-02)
          await this.slots.lockMarketplaceDay(tx, tenantId, body.clinicId, body.clinicianId, start);
          await this.slots.assertMarketplaceDailyCapRoom(tx, { tenantId, clinicId: body.clinicId, clinicianId: body.clinicianId, startsAt: start });
        }
        const clashingHold = await tx.slotHold.findFirst({
          where: { clinicianId: body.clinicianId, startsAt: { lt: end }, endsAt: { gt: start }, expiresAt: { gt: new Date() } },
          select: { id: true },
        });
        if (clashingHold) return null;
        const clashingAppointment = await tx.appointment.findFirst({
          where: {
            clinicianId: body.clinicianId,
            startsAt: { lt: end },
            endsAt: { gt: start },
            status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
          },
          select: { id: true },
        });
        if (clashingAppointment) return null;
        return tx.slotHold.create({
          data: {
            tenantId,
            clinicId: body.clinicId,
            clinicianId: body.clinicianId,
            appointmentTypeId: body.typeId,
            startsAt: start,
            endsAt: end,
            externalRef: ref,
            platformIntegrationClientId: client.id,
            source: access === "DIRECT" ? SlotHoldSource.DIRECT : SlotHoldSource.MARKETPLACE, // G-05: caps count per source; the inventory (clash checks) stays ONE pool
            visitAddressCiphertext,
            visitDistrict,
            expiresAt: addMinutes(new Date(), defaultSlotHoldMinutes()),
          },
        });
      });
      if (!hold) {
        await this.slots.invalidateAndNotify(tenantId, body.clinicId, body.clinicianId, "slot_hold_conflict");
        throw new ConflictException({
          code: SLOT_TAKEN_CODE,
          message: "Slot is not available",
          alternatives: await this.nearestAlternatives(tenantId, body, start, access),
        });
      }
      await this.slots.invalidateAndNotify(tenantId, body.clinicId, body.clinicianId, "slot_hold_created");
      return this.serializeHold(hold);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException({ code: SLOT_TAKEN_CODE, message: "Hold or slot conflict" });
      }
      throw e;
    }
  }

  /** BK-04: the 3 free slots nearest the requested one (the plain availability window around it is empty by definition). */
  private async nearestAlternatives(tenantId: string, body: CreateSlotHoldInput, start: Date, access?: BookingAccess) {
    const target = start.getTime();
    const { slots } = await this.slots.getSlots({
      tenantId,
      clinicId: body.clinicId,
      clinicianId: body.clinicianId,
      typeId: body.typeId,
      from: addMinutes(start, -12 * 60),
      to: addMinutes(start, 14 * 24 * 60),
      channel: slotChannelFor(access),
    });
    return [...slots]
      .filter((x) => new Date(x.startsAt).getTime() !== target)
      .sort((a, b) => Math.abs(new Date(a.startsAt).getTime() - target) - Math.abs(new Date(b.startsAt).getTime() - target))
      .slice(0, 3);
  }

  async releaseHold(client: PlatformIntegrationPrincipal, holdId: string) {
    const hold = await this.prisma.slotHold.findUnique({ where: { id: holdId } });
    if (!hold || hold.platformIntegrationClientId !== client.id) {
      throw new NotFoundException("Hold not found");
    }
    await this.prisma.slotHold.delete({ where: { id: holdId } });
    await this.slots.invalidateAndNotify(hold.tenantId, hold.clinicId, hold.clinicianId, "slot_hold_released");
    return { ok: true, id: holdId };
  }

  async releaseExpired(batch = 200): Promise<number> {
    const now = new Date();
    const expired = await this.prisma.slotHold.findMany({
      where: { expiresAt: { lt: now } },
      take: batch,
      select: { id: true, tenantId: true, clinicId: true, clinicianId: true },
    });
    if (!expired.length) return 0;
    await this.prisma.slotHold.deleteMany({ where: { id: { in: expired.map((h) => h.id) } } });
    const seen = new Set<string>();
    for (const h of expired) {
      const key = `${h.tenantId}:${h.clinicId}:${h.clinicianId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      await this.slots.invalidateAndNotify(h.tenantId, h.clinicId, h.clinicianId, "slot_hold_expired");
    }
    return expired.length;
  }

  private serializeHold(hold: {
    id: string;
    clinicId: string;
    clinicianId: string;
    appointmentTypeId: string;
    startsAt: Date;
    endsAt: Date;
    externalRef: string;
    expiresAt: Date;
    createdAt: Date;
    visitDistrict?: string | null;
  }) {
    return {
      // Only the district is ever echoed (KX-09: addresses are carried Kiorly -> Kiorly, not back).
      ...(hold.visitDistrict ? { serviceLocation: "HOME" as const, district: hold.visitDistrict } : {}),
      id: hold.id,
      clinicId: hold.clinicId,
      clinicianId: hold.clinicianId,
      typeId: hold.appointmentTypeId,
      startsAt: hold.startsAt.toISOString(),
      endsAt: hold.endsAt.toISOString(),
      externalRef: hold.externalRef,
      expiresAt: hold.expiresAt.toISOString(),
      createdAt: hold.createdAt.toISOString(),
    };
  }
}