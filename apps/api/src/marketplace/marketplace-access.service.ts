import { ConflictException, ForbiddenException, Injectable } from "@nestjs/common";
import { ListingStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Who is asking. `MARKETPLACE` (the default everywhere, so `/marketplace/v1` is byte-identical) needs a LIVE or PAUSED listing, LIVE to book.
 * `DIRECT` is the `/direct/v1` provider-site API: the clinic's own channel, which needs no Marketplace listing (AH-C2.c G-01).
 */
export type BookingAccess = "MARKETPLACE" | "DIRECT";

@Injectable()
export class MarketplaceAccessService {
  constructor(private readonly prisma: PrismaService) {}

  /** KX-01: marketplace reads require a LIVE or PAUSED listing for the clinic (and clinician when provided). */
  async resolveTenantForMarketplaceClinic(clinicId: string, clinicianId?: string): Promise<string> {
    const row = await this.prisma.marketplaceListing.findFirst({
      where: {
        clinicId,
        status: { in: [ListingStatus.LIVE, ListingStatus.PAUSED] },
        ...(clinicianId ? { clinicianId } : {}),
      },
      select: { tenantId: true },
    });
    if (!row) {
      throw new ForbiddenException({
        code: "MARKETPLACE_LISTING_REQUIRED",
        message: "No LIVE or PAUSED marketplace listing for this clinic",
      });
    }
    return row.tenantId;
  }

  /**
   * AH-C2.c G-01: tenant of a clinic for the direct provider-site API, from the clinic row, never from a listing. The caller's allowlist
   * (DirectSiteClientService) has already authorised the clinic. Unknown clinic or a clinician outside the clinic's organisation = 403.
   */
  async resolveTenantForDirectClinic(clinicId: string, clinicianId?: string): Promise<string> {
    const clinic = await this.prisma.clinic.findUnique({ where: { id: clinicId }, select: { tenantId: true } });
    if (!clinic) throw directUnavailable("DIRECT_CLINIC_UNAVAILABLE", "This clinic is not available for direct booking");
    if (clinicianId) await this.assertDirectClinician(clinic.tenantId, clinicianId);
    return clinic.tenantId;
  }

  /** New direct holds/bookings: the clinician belongs to the clinic's organisation and has an active seat. No listing involved. */
  async assertDirectBookable(clinicId: string, clinicianId: string): Promise<void> {
    await this.resolveTenantForDirectClinic(clinicId, clinicianId);
  }

  private async assertDirectClinician(tenantId: string, clinicianId: string): Promise<void> {
    const user = await this.prisma.user.findFirst({ where: { id: clinicianId, tenantId, billingSeatActive: true }, select: { id: true } });
    if (!user) throw directUnavailable("DIRECT_CLINICIAN_UNAVAILABLE", "This clinician is not available for direct booking");
  }

  /** Channel-aware wrappers. Anything other than exactly `DIRECT` is the Marketplace rule (fail closed). */
  resolveTenant(access: BookingAccess | undefined, clinicId: string, clinicianId?: string): Promise<string> {
    return access === "DIRECT" ? this.resolveTenantForDirectClinic(clinicId, clinicianId) : this.resolveTenantForMarketplaceClinic(clinicId, clinicianId);
  }

  assertBookable(access: BookingAccess | undefined, clinicId: string, clinicianId: string): Promise<void> {
    return access === "DIRECT" ? this.assertDirectBookable(clinicId, clinicianId) : this.assertListingBookable(clinicId, clinicianId);
  }

  /** New holds/bookings need a LIVE listing — PAUSED (owner or billing) stays readable but not bookable. */
  async assertListingBookable(clinicId: string, clinicianId: string): Promise<void> {
    const row = await this.prisma.marketplaceListing.findFirst({
      where: { clinicId, clinicianId, status: ListingStatus.LIVE },
      select: { id: true },
    });
    if (!row) {
      throw new ForbiddenException({
        code: "MARKETPLACE_LISTING_PAUSED",
        message: "This clinician is not accepting Kiorly marketplace bookings right now",
      });
    }
  }

  /**
   * Founder decision A (27 Nov 2026): an organisation belongs to its country market for life and a Kiorly booking may only associate a patient
   * with a provider of the SAME market. Kiorly sends the market it resolved for the provider; a different one is refused (409 CROSS_MARKET_BOOKING).
   * Absent (older Kiorly) = no check, so existing callers keep working.
   */
  async assertSameMarket(tenantId: string, requestedMarket: unknown): Promise<void> {
    if (requestedMarket === undefined || requestedMarket === null || requestedMarket === "") return;
    const wanted = typeof requestedMarket === "string" ? requestedMarket.trim().toUpperCase() : "";
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { market: { select: { code: true } } } });
    const actual = tenant?.market?.code?.trim().toUpperCase() ?? "";
    if (!/^[A-Z]{2}$/.test(wanted) || (/^[A-Z]{2}$/.test(actual) && wanted !== actual)) {
      throw new ConflictException({
        code: "CROSS_MARKET_BOOKING",
        message: "This provider belongs to another country market; a booking cannot cross markets",
      });
    }
  }
}

const directUnavailable = (code: string, message: string) => new ForbiddenException({ code, message });
