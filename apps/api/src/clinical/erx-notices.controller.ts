import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { BoundedObjectPipe } from "../common/bounded-json";
import { MarketplaceAuthGuard } from "../marketplace/marketplace-auth.guard.contract";
import { ErxNoticeService } from "./erx-notices.service";

/** The signed in doctor's own eRx notices (cancel, supersede, pharmacy chosen). Own rows only. */
@ApiTags("encounters")
@ApiBearerAuth("bearer")
@Controller("erx-notices")
@UseGuards(JwtAuthGuard)
export class ErxNoticesController {
  constructor(private readonly notices: ErxNoticeService) {}

  @Get()
  @ApiOperation({ summary: "eRx notices for the signed in doctor (closed kinds, ids and a pharmacy business name; no patient data)" })
  @ApiOkResponse()
  async list(@CurrentUser() user: JwtUser, @Query("unread") unread?: string) {
    const tenantId = requireTenantId(user);
    return { unread: await this.notices.unreadCount(tenantId, user.userId), items: await this.notices.list(tenantId, user.userId, { unreadOnly: unread === "1" || unread === "true" }) };
  }

  @Post(":id/read")
  @HttpCode(200)
  @ApiOperation({ summary: "Mark one of the signed in doctor's eRx notices as read" })
  @ApiOkResponse()
  read(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.notices.markRead(requireTenantId(user), user.userId, id);
  }
}

/** Kiorly to Clinic: the patient chose or changed the pharmacy (contracts 1.23.0). Signed marketplace client like the rest of marketplace/v1. */
@ApiTags("marketplace")
@Controller("marketplace/v1/erx")
@UseGuards(MarketplaceAuthGuard)
@ApiHeader({ name: "X-Kiorly-Client-Key", required: true })
@ApiHeader({ name: "X-Kiorly-Client-Secret", required: true })
@ApiHeader({ name: "X-Kiorly-Timestamp", required: true })
@ApiHeader({ name: "X-Kiorly-Nonce", required: true })
@ApiHeader({ name: "X-Kiorly-Signature", required: true })
export class MarketplaceErxEventsController {
  constructor(private readonly notices: ErxNoticeService) {}

  @Post("events")
  @HttpCode(200)
  @ApiOperation({ summary: "Kiorly relays PrescriptionPharmacyChosen about a prescription this Clinic issued (envelope: {type, eventId?, data}); acknowledged and ignored while ERX_DOCTOR_NOTICES is off" })
  event(@Body(new BoundedObjectPipe({ maxBytes: 16 * 1024, maxDepth: 4, maxKeys: 40 })) body: Record<string, unknown>) {
    return this.notices.handleInbound(body as never);
  }
}
