import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { BoundedObjectPipe } from "../common/bounded-json";
import { MarketplaceAuthGuard } from "../marketplace/marketplace-auth.guard.contract";
import { ErxNoticeService } from "./erx-notices.service";
import { RxClarificationService } from "./rx-clarification.service";

/** The signed in doctor's own eRx notices (cancel, supersede, pharmacy chosen). Own rows only. */
@ApiTags("encounters")
@ApiBearerAuth("bearer")
@Controller("erx-notices")
@UseGuards(JwtAuthGuard)
export class ErxNoticesController {
  constructor(private readonly notices: ErxNoticeService, private readonly clarifications: RxClarificationService) {}

  @Get("clarifications")
  @ApiOperation({ summary: "Pharmacy clarification requests on the signed in doctor's prescriptions (clinic.rx_clarification; closed codes only)" })
  @ApiOkResponse()
  listClarifications(@CurrentUser() user: JwtUser, @Query("status") status?: string) {
    return this.clarifications.list(requireTenantId(user), user, status === "OPEN" || status === "ANSWERED" ? status : undefined);
  }

  @Post("clarifications/:id/answer")
  @HttpCode(200)
  @ApiOperation({ summary: "Answer a pharmacy clarification request with a closed outcome (CONFIRMED_AS_WRITTEN, AMENDED_NEW_VERSION, CANCELLED, DECLINED_TO_CLARIFY); idempotent" })
  @ApiOkResponse()
  answerClarification(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body(new BoundedObjectPipe({ maxBytes: 1024, maxDepth: 2, maxKeys: 4 })) body: { outcome?: string }) {
    return this.clarifications.answer(requireTenantId(user), user, id, String(body?.outcome ?? ""));
  }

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
  constructor(private readonly notices: ErxNoticeService, private readonly clarifications: RxClarificationService) {}

  @Post("events")
  @HttpCode(200)
  @ApiOperation({ summary: "Kiorly relays PrescriptionPharmacyChosen about a prescription this Clinic issued (envelope: {type, eventId?, data}); acknowledged and ignored while ERX_DOCTOR_NOTICES is off" })
  event(@Body(new BoundedObjectPipe({ maxBytes: 16 * 1024, maxDepth: 4, maxKeys: 40 })) body: Record<string, unknown>) {
    if (body?.type === "PrescriptionClarificationRequested") return this.clarifications.handleRequested(body as never);
    return this.notices.handleInbound(body as never);
  }
}
