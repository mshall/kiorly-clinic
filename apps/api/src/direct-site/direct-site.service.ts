import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { requireFeature } from "../feature-flags/feature-flags-public";
import { MarketplaceApiService } from "../marketplace/marketplace-api.service";
import { SlotHoldService } from "../marketplace/slot-hold.service";
import { MarketplaceBookingService, type MarketplaceBookingBody } from "../marketplace/marketplace-booking.service";
import type { PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";
import { DirectSiteClientService } from "./direct-site-client.service";
import { DIRECT_SITE_CHANNEL, DIRECT_SITE_ERROR, DIRECT_SITE_FLAG_KEY, directHoldRef } from "./direct-site.constants";

const MAX_KEY = 120;

export type DirectHoldInput = { clinicId: string; clinicianId: string; typeId: string; startsAt: string; endsAt?: string; market?: string; visitAddress?: unknown };

/** The minimal booking fields (same as the marketplace path). Everything else a caller sends (channel, acquisition, lt, sponsoredDiscount, attribution) is dropped. */
const BOOKING_FIELDS = ["clinicId", "clinicianId", "typeId", "market", "startsAt", "endsAt", "holdId", "holdExternalRef", "patient", "notes", "marketplaceConsentGranted", "remindersConsentGranted", "visitAddress", "serviceLocation", "bookingPageSlug"] as const;

/**
 * W104: the `/direct/v1` use cases. Order on every call: allowlist (server side) -> feature flag for that clinic's organisation -> the existing
 * marketplace service, unchanged. Slots, holds and bookings reuse `MarketplaceApiService`, `SlotHoldService` and `MarketplaceBookingService`
 * (same availability, capacity, consent and conflict rules, same error codes); this class only narrows who may call and forces the source.
 */
@Injectable()
export class DirectSiteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clients: DirectSiteClientService,
    private readonly flags: FeatureFlagsService,
    private readonly api: MarketplaceApiService,
    private readonly holds: SlotHoldService,
    private readonly bookings: MarketplaceBookingService,
  ) {}

  private async authorise(client: PlatformIntegrationPrincipal, clinicId: string | undefined): Promise<void> {
    const tenantId = await this.clients.assertClinicAllowed(client, clinicId);
    await requireFeature(this.flags, tenantId, DIRECT_SITE_FLAG_KEY); // 403 FEATURE_DISABLED
  }

  async listSlots(client: PlatformIntegrationPrincipal, clinicId: string, q: { clinicianId: string; typeId: string; from: string; to: string; serviceLocation?: string; district?: string; lat?: string; lng?: string }) {
    await this.authorise(client, clinicId);
    return this.api.listSlots(client, clinicId, q.clinicianId, q.typeId, q.from, q.to, { serviceLocation: q.serviceLocation, district: q.district, lat: q.lat, lng: q.lng }, "DIRECT");
  }

  /** Idempotent: the same key for the same slot returns the same hold; the same key for a different slot is refused (409 IDEMPOTENCY_KEY_REUSED). */
  async createHold(client: PlatformIntegrationPrincipal, idempotencyKey: string | undefined, body: DirectHoldInput) {
    const key = requireKey(idempotencyKey);
    await this.authorise(client, body?.clinicId);
    const ref = directHoldRef(client.id, key);
    const existing = await this.prisma.slotHold.findUnique({ where: { externalRef: ref } });
    if (existing && existing.expiresAt > new Date()) {
      const sameSlot = existing.clinicId === body.clinicId && existing.clinicianId === body.clinicianId && existing.appointmentTypeId === body.typeId && existing.startsAt.getTime() === new Date(body.startsAt).getTime();
      if (!sameSlot) throw reused();
    }
    const input = { ...pick(body, ["clinicId", "clinicianId", "typeId", "startsAt", "endsAt", "market", "visitAddress"]), externalRef: ref } as never;
    try {
      return { ...(await this.holds.createHold(client, input, "DIRECT")), externalRef: key };
    } catch (e) {
      // A parallel double submit: the other request created this key's hold between our check and our insert. Same key + same slot = same result, never "slot taken".
      if (e instanceof ConflictException) {
        const won = await this.prisma.slotHold.findUnique({ where: { externalRef: ref } });
        if (won && won.expiresAt > new Date() && won.clinicianId === body.clinicianId && won.startsAt.getTime() === new Date(body.startsAt).getTime()) return { ...(await this.holds.createHold(client, input, "DIRECT")), externalRef: key };
      }
      throw e;
    }
  }

  async releaseHold(client: PlatformIntegrationPrincipal, holdId: string) {
    return this.holds.releaseHold(client, holdId); // already scoped to the client that created it; an unknown or foreign id is a 404
  }

  /** Always CLINIC_LINK (commission-free); idempotent on the key (the existing replay), and a key reused for a different slot is refused. */
  async confirmBooking(client: PlatformIntegrationPrincipal, idempotencyKey: string | undefined, body: MarketplaceBookingBody) {
    const key = requireKey(idempotencyKey);
    await this.authorise(client, body?.clinicId);
    const existing = await this.prisma.appointment.findFirst({ where: { platformIntegrationClientId: client.id, externalReference: key } });
    if (existing && (existing.clinicId !== body.clinicId || existing.clinicianId !== body.clinicianId || existing.startsAt.getTime() !== new Date(body.startsAt).getTime())) throw reused();
    const safe = pick(body ?? ({} as MarketplaceBookingBody), BOOKING_FIELDS) as MarketplaceBookingBody;
    if (typeof safe.holdExternalRef === "string" && safe.holdExternalRef.trim()) safe.holdExternalRef = directHoldRef(client.id, safe.holdExternalRef.trim());
    return this.bookings.createBooking(client, key, { ...safe, channel: DIRECT_SITE_CHANNEL }, "DIRECT");
  }
}

function requireKey(raw: string | undefined): string {
  const key = raw?.trim() ?? "";
  if (!key) throw new BadRequestException({ code: DIRECT_SITE_ERROR.IDEMPOTENCY_KEY_REQUIRED, message: "Idempotency-Key header is required" });
  if (key.length > MAX_KEY) throw new BadRequestException({ code: DIRECT_SITE_ERROR.IDEMPOTENCY_KEY_REQUIRED, message: `Idempotency-Key is at most ${MAX_KEY} characters` });
  return key;
}

const reused = () => new ConflictException({ code: DIRECT_SITE_ERROR.IDEMPOTENCY_KEY_REUSED, message: "This Idempotency-Key was already used for a different request" });

function pick<T extends object>(src: T, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if ((src as Record<string, unknown>)[k] !== undefined) out[k] = (src as Record<string, unknown>)[k];
  return out;
}
