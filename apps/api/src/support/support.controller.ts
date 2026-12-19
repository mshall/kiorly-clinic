import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { NavTabAccessService } from "../user-nav-tabs/nav-tab-access.service";
import { assertSupportAccess, assertSupportMutate } from "./support-access";
import type { SupportPhiAccess } from "./support-access";
import { CreateSupportTicketDto } from "./dto/create-support-ticket.dto";
import { CreateSupportTicketEventDto } from "./dto/create-support-ticket-event.dto";
import { PatchSupportTicketDto } from "./dto/patch-support-ticket.dto";
import { SupportService } from "./support.service";
import { SupportAccessSessionService } from "./support-access-session.service";
import {
  SupportEscalateEngineeringBodyDto,
  SupportRequestAccessBodyDto,
  SupportDecideAccessBodyDto,
  SupportTicketUnmaskRequestBodyDto,
} from "./support.controller.dto";

@ApiTags("support")
@ApiBearerAuth("bearer")
@Controller("support")
@UseGuards(JwtAuthGuard)
export class SupportController {
  constructor(
    private readonly support: SupportService,
    private readonly navTabAccess: NavTabAccessService,
    private readonly accessSessions: SupportAccessSessionService,
  ) {}

  /**
   * D-48 — every ticket/tracking response is masked unless the caller holds an
   * approved, unexpired, owner-authorized unmasking session for this tenant.
   */
  private async ticketPhiAccess(user: JwtUser): Promise<{ tenantId: string; access: SupportPhiAccess }> {
    const tenantId = requireTenantId(user);
    const access = await this.accessSessions.resolveTicketPhiAccess(user, tenantId);
    return { tenantId, access };
  }

  @Get("tickets")
  @ApiOperation({ summary: "List customer support tickets" })
  @ApiOkResponse()
  async listTickets(
    @CurrentUser() user: JwtUser,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
    @Query("status") status?: string,
    @Query("module") module?: string,
    @Query("q") q?: string,
    @Query("assigneeUserId") assigneeUserId?: string,
  ) {
    await assertSupportAccess(user, this.navTabAccess);
    const { tenantId, access } = await this.ticketPhiAccess(user);
    return this.support.listTickets(tenantId, { page, pageSize, status, module, q, assigneeUserId }, access);
  }

  @Get("tickets/:id")
  @ApiOperation({ summary: "Get support ticket detail" })
  @ApiOkResponse()
  async getTicket(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    await assertSupportAccess(user, this.navTabAccess);
    const { tenantId, access } = await this.ticketPhiAccess(user);
    return this.support.getTicket(tenantId, id, access);
  }

  @Post("tickets")
  @ApiOperation({ summary: "Create support ticket" })
  @ApiOkResponse()
  async createTicket(@CurrentUser() user: JwtUser, @Body() body: CreateSupportTicketDto) {
    await assertSupportMutate(user, this.navTabAccess);
    const { tenantId, access } = await this.ticketPhiAccess(user);
    return this.support.createTicket(tenantId, user, body, access);
  }

  @Patch("tickets/:id")
  @ApiOperation({ summary: "Update ticket status, priority, assignee" })
  @ApiOkResponse()
  async patchTicket(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: PatchSupportTicketDto) {
    await assertSupportMutate(user, this.navTabAccess);
    const { tenantId, access } = await this.ticketPhiAccess(user);
    return this.support.patchTicket(tenantId, user, id, body, access);
  }

  @Post("tickets/:id/events")
  @ApiOperation({ summary: "Add comment or timeline event" })
  @ApiOkResponse()
  async addEvent(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: CreateSupportTicketEventDto) {
    await assertSupportMutate(user, this.navTabAccess);
    const { tenantId, access } = await this.ticketPhiAccess(user);
    return this.support.addEvent(tenantId, user, id, body, access);
  }

  @Get("macros")
  @ApiOperation({ summary: "GT-04 — canned support reply macros" })
  @ApiOkResponse()
  async listMacros(@CurrentUser() user: JwtUser) {
    await assertSupportAccess(user, this.navTabAccess);
    return this.support.listMacros();
  }

  @Post("tickets/:id/macros/:macroId")
  @ApiOperation({ summary: "GT-04 — apply a reply macro (counts as first response)" })
  @ApiOkResponse()
  async applyMacro(@CurrentUser() user: JwtUser, @Param("id") id: string, @Param("macroId") macroId: string) {
    await assertSupportMutate(user, this.navTabAccess);
    const { tenantId, access } = await this.ticketPhiAccess(user);
    return this.support.applyMacro(tenantId, user, id, macroId, access);
  }

  @Post("tickets/:id/escalate-engineering")
  @ApiOperation({ summary: "GT-04 — escalate ticket to engineering" })
  @ApiOkResponse()
  async escalateEngineering(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: SupportEscalateEngineeringBodyDto,
  ) {
    await assertSupportMutate(user, this.navTabAccess);
    const { tenantId, access } = await this.ticketPhiAccess(user);
    return this.support.escalateToEngineering(tenantId, user, id, body?.note, access);
  }

  @Get("tracking/logs")
  @ApiOperation({ summary: "Detailed audit trail with resolution hints" })
  @ApiOkResponse()
  async trackingLogs(
    @CurrentUser() user: JwtUser,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
    @Query("q") q?: string,
    @Query("action") action?: string,
    @Query("resource") resource?: string,
    @Query("actorId") actorId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("clinicId") clinicId?: string,
  ) {
    await assertSupportAccess(user, this.navTabAccess);
    const { tenantId, access } = await this.ticketPhiAccess(user);
    return this.support.trackingLogs(tenantId, {
      page,
      pageSize,
      q,
      action,
      resource,
      actorId,
      from,
      to,
      clinicId,
    }, access);
  }

  @Post("tracking/logs/:auditLogId/ticket")
  @ApiOperation({ summary: "Open ticket from audit log" })
  @ApiOkResponse()
  async ticketFromAudit(@CurrentUser() user: JwtUser, @Param("auditLogId") auditLogId: string) {
    await assertSupportMutate(user, this.navTabAccess);
    const { tenantId, access } = await this.ticketPhiAccess(user);
    return this.support.createTicketFromAuditLog(tenantId, user, auditLogId, access);
  }

  @Post("ticket-unmask-requests")
  @ApiOperation({ summary: "D-48 — support staff requests justified, time-boxed ticket PHI unmasking" })
  @ApiOkResponse()
  async requestTicketUnmask(@CurrentUser() user: JwtUser, @Body() body: SupportTicketUnmaskRequestBodyDto) {
    await assertSupportAccess(user, this.navTabAccess);
    return this.accessSessions.requestTicketUnmask(user, body);
  }

  @Get("ticket-unmask-requests/mine")
  @ApiOperation({ summary: "D-48 — list my ticket PHI unmasking requests" })
  @ApiOkResponse()
  async listMyTicketUnmaskRequests(@CurrentUser() user: JwtUser) {
    await assertSupportAccess(user, this.navTabAccess);
    return this.accessSessions.listMyTicketUnmaskRequests(user);
  }

  @Post("access-requests")
  @ApiOperation({ summary: "PA-04 — platform support requests time-boxed tenant access" })
  @ApiOkResponse()
  requestAccess(
    @CurrentUser() user: JwtUser,
    @Body()
    body: SupportRequestAccessBodyDto,
  ) {
    return this.accessSessions.requestAccess(user, body);
  }

  @Get("access-requests/mine")
  @ApiOperation({ summary: "PA-04 — list my platform support access requests" })
  @ApiOkResponse()
  listMyAccessRequests(@CurrentUser() user: JwtUser) {
    return this.accessSessions.listMine(user);
  }

  @Get("access-requests")
  @ApiOperation({ summary: "PA-04 — owner lists pending/prior support access requests" })
  @ApiOkResponse()
  listTenantAccessRequests(@CurrentUser() user: JwtUser) {
    return this.accessSessions.listForTenant(user, requireTenantId(user));
  }

  @Post("access-requests/:id/decide")
  @ApiOperation({ summary: "PA-04 — owner approves or denies support access" })
  @ApiOkResponse()
  decideAccess(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: SupportDecideAccessBodyDto,
  ) {
    return this.accessSessions.decide(user, id, body);
  }

  @Post("access-requests/:id/revoke")
  @ApiOperation({ summary: "PA-04 — revoke a support access session" })
  @ApiOkResponse()
  revokeAccess(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.accessSessions.revoke(user, id);
  }

  @Get("access-sessions/patients/:patientId")
  @ApiOperation({
    summary: "PA-04 — open patient chart under an active approved support session (PHI masked by default)",
  })
  @ApiOkResponse()
  openPatientChart(
    @CurrentUser() user: JwtUser,
    @Param("patientId") patientId: string,
    @Query("tenantId") tenantId: string,
  ) {
    return this.accessSessions.openPatientChart(user, tenantId, patientId);
  }
}
