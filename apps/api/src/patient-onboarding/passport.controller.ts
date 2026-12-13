import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { NavTabAccessService } from "../user-nav-tabs/nav-tab-access.service";
import { assertSelfRegistrationManager } from "../patient-identity/self-registration-access.contract";
import { PassportConfirmDto, PassportRedeemDto } from "./passport.dto";
import { PassportService } from "./passport.service";

/**
 * Provider-side Kiorly Health Passport scan (staff). Fixed segments under /patients/passport so they never collide with "GET /patients/:id".
 * The generic audit interceptor skips these paths (the body carries the scanned token and the released fields); the service records ids and field NAMES only.
 */
@ApiTags("patient-passport")
@ApiBearerAuth("bearer")
@Controller("patients/passport")
@UseGuards(JwtAuthGuard)
export class PassportController {
  constructor(private readonly passport: PassportService, private readonly nav: NavTabAccessService) {}

  /** G-XP-04 = 5A also covers the Health Passport scan: the registrars plus RECEPTIONIST by default, revoked by View Access or removing the patients tab. */
  private registrar(user: JwtUser) {
    return assertSelfRegistrationManager(this.nav, user);
  }

  @Post("redeem")
  @HttpCode(200)
  @ApiOperation({ summary: "Scan a Kiorly Health Passport QR: redeem the token. 200 RELEASED with match candidates and a draft, or 200 PENDING_PATIENT_APPROVAL (poll). Nothing is created or linked." })
  @ApiOkResponse()
  async redeem(@CurrentUser() user: JwtUser, @Body() body: PassportRedeemDto): Promise<unknown> {
    const tenantId = requireTenantId(user);
    await this.registrar(user);
    return this.passport.redeem(tenantId, user, body);
  }

  @Get("approvals/:id")
  @ApiOperation({ summary: "Poll a pending scan (id = the approvalRef returned by redeem)" })
  @ApiOkResponse()
  async poll(@CurrentUser() user: JwtUser, @Param("id") id: string): Promise<unknown> {
    const tenantId = requireTenantId(user);
    await this.registrar(user);
    return this.passport.poll(tenantId, user, id);
  }

  @Post("confirm")
  @HttpCode(200)
  @ApiOperation({ summary: "Staff decision on a released scan: create a patient (normal create path, MRN generated) or link the Kiorly reference to an existing patient. Never automatic, never a merge." })
  @ApiOkResponse()
  async confirm(@CurrentUser() user: JwtUser, @Body() body: PassportConfirmDto) {
    const tenantId = requireTenantId(user);
    await this.registrar(user);
    return this.passport.confirm(tenantId, user, body);
  }
}
