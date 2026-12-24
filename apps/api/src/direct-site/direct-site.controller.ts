import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post, Query, UseGuards, UseInterceptors } from "@nestjs/common";
import { ApiHeader, ApiOperation, ApiTags } from "@nestjs/swagger";
import { DirectSiteAuthGuard } from "./direct-site-auth.guard";
import { DirectSiteBusyInterceptor } from "./direct-site-busy.interceptor";
import { DirectSiteClient } from "./direct-site-client.decorator";
import { DirectSiteService } from "./direct-site.service";
import type { PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";
import { DirectSiteCancelBodyDto, DirectSiteHoldBodyDto, DirectSiteRescheduleBodyDto } from "./direct-site.dto";
import type { MarketplaceBookingBody } from "../marketplace/marketplace-booking.service";

/**
 * W104 / founder decision 5: slots, hold, confirm, read, cancel and reschedule for a provider's OWN website, signed with a DIRECT_SITE credential (not a Marketplace one).
 * OFF by default: every route answers 403 FEATURE_DISABLED until `clinic.direct_site_api_v1` is enabled for the organisation, and a client can only act
 * on its allowlisted clinics. Same HMAC headers as `/marketplace/v1`; same error codes (SLOT_TAKEN 409, OUT_OF_COVERAGE 422, transient 503 CLINIC_SYSTEM_BUSY).
 */
@ApiTags("direct-site")
@Controller("direct/v1")
@UseGuards(DirectSiteAuthGuard)
@UseInterceptors(DirectSiteBusyInterceptor)
@ApiHeader({ name: "X-Kiorly-Client-Key", required: true })
@ApiHeader({ name: "X-Kiorly-Client-Secret", required: true })
@ApiHeader({ name: "X-Kiorly-Timestamp", required: true })
@ApiHeader({ name: "X-Kiorly-Nonce", required: true })
@ApiHeader({ name: "X-Kiorly-Signature", required: true })
export class DirectSiteController {
  constructor(private readonly direct: DirectSiteService) {}

  @Get("clinics/:clinicId/slots")
  @ApiOperation({ summary: "Bookable slots for a provider's own site (allowlisted clinics only; commission-free CLINIC_LINK channel)" })
  listSlots(
    @DirectSiteClient() client: PlatformIntegrationPrincipal,
    @Param("clinicId") clinicId: string,
    @Query("clinicianId") clinicianId: string,
    @Query("typeId") typeId: string,
    @Query("from") from: string,
    @Query("to") to: string,
    @Query("serviceLocation") serviceLocation?: string,
    @Query("district") district?: string,
    @Query("lat") lat?: string,
    @Query("lng") lng?: string,
  ) {
    return this.direct.listSlots(client, clinicId, { clinicianId, typeId, from, to, serviceLocation, district, lat, lng });
  }

  @Post("holds")
  @ApiOperation({ summary: "Reserve a slot (idempotent on Idempotency-Key: the same key and slot returns the same hold)" })
  @ApiHeader({ name: "Idempotency-Key", required: true })
  createHold(@DirectSiteClient() client: PlatformIntegrationPrincipal, @Headers("idempotency-key") key: string, @Body() body: DirectSiteHoldBodyDto) {
    return this.direct.createHold(client, key, body);
  }

  @Delete("holds/:id")
  @ApiOperation({ summary: "Release a hold this site created" })
  releaseHold(@DirectSiteClient() client: PlatformIntegrationPrincipal, @Param("id") id: string) {
    return this.direct.releaseHold(client, id);
  }

  @Post("bookings")
  @ApiOperation({ summary: "Confirm a booking (idempotent on Idempotency-Key; the source is always CLINIC_LINK, any channel in the body is ignored)" })
  @ApiHeader({ name: "Idempotency-Key", required: true })
  confirmBooking(@DirectSiteClient() client: PlatformIntegrationPrincipal, @Headers("idempotency-key") key: string, @Body() body: MarketplaceBookingBody) {
    return this.direct.confirmBooking(client, key, body);
  }

  @Get("bookings/:externalRef")
  @ApiOperation({ summary: "Read a booking this site created (the Idempotency-Key it was confirmed with). Another site's booking is 404" })
  getBooking(@DirectSiteClient() client: PlatformIntegrationPrincipal, @Param("externalRef") externalRef: string) {
    return this.direct.getBooking(client, externalRef);
  }

  @Post("bookings/:externalRef/cancel")
  @HttpCode(200)
  @ApiOperation({ summary: "Cancel a booking this site created, enforced against the clinic cancellation policy (idempotent; still open while the clinic is paused)" })
  cancelBooking(@DirectSiteClient() client: PlatformIntegrationPrincipal, @Param("externalRef") externalRef: string, @Body() body: DirectSiteCancelBodyDto) {
    return this.direct.cancelBooking(client, externalRef, body ?? {});
  }

  @Post("bookings/:externalRef/reschedule")
  @HttpCode(200)
  @ApiOperation({ summary: "Move a booking this site created to another free slot, within the clinic reschedule policy (409 SLOT_TAKEN with alternatives; 503 CLINIC_PAUSED while the clinic is paused)" })
  rescheduleBooking(@DirectSiteClient() client: PlatformIntegrationPrincipal, @Param("externalRef") externalRef: string, @Body() body: DirectSiteRescheduleBodyDto) {
    return this.direct.rescheduleBooking(client, externalRef, body);
  }
}
