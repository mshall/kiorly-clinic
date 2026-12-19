import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { hasAnyRole } from "../common/effective-roles";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { ForbiddenException } from "@nestjs/common";
import { AcquisitionInviteService } from "./acquisition-invite.service";
import { MARKETPLACE_ACQUISITION_FLAG } from "./marketplace-acquisition.service";
import { assertDataUseAllowed } from "../compliance/data-use-matrix.contract";
import type { InvitePermissionAction } from "./acquisition-invite";

const STAFF = [UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.RECEPTIONIST] as const;

class InviteActionDto {
  action!: InvitePermissionAction;
}

class MintQueueDto {
  /** The provider name and organisation reference are derived from the signed-in tenant, never from the request. */
  locale?: "ar" | "en";
}

/**
 * ADR-110 invitation permission API. Entire controller gated by launch-locked flag (OFF → 403 FEATURE_DISABLED).
 * Never sends WhatsApp/SMS.
 */
@ApiTags("patients-marketplace-acquisition")
@ApiBearerAuth("bearer")
@Controller("patients/:patientId/marketplace-invites")
@UseGuards(JwtAuthGuard, FeatureGuard)
@RequiresFeature(MARKETPLACE_ACQUISITION_FLAG)
export class AcquisitionInviteController {
  constructor(private readonly invites: AcquisitionInviteService) {}

  private assertStaff(user: JwtUser) {
    if (!hasAnyRole(user, [...STAFF])) throw new ForbiddenException("Not allowed to manage marketplace invitations");
    // D-15: secondary-purpose (marketplace acquisition) use of real patient data. This gate is additive to
    // the launch-locked feature flag and fails closed with EXTERNAL_APPROVAL_PENDING until the DPO, LEGAL and
    // PRODUCT_OWNER approvals of the M1–M16 data-use matrix are recorded with signed, dated evidence.
    assertDataUseAllowed({
      itemId: "M9",
      purpose: "MARKETPLACE_ACQUISITION",
      dataMode: "REAL_DATA",
      principal: user,
    });
  }

  @Get()
  @ApiOperation({ summary: "List durable marketplace invitation permission rows for a patient (flag OFF → FEATURE_DISABLED)" })
  @ApiOkResponse()
  list(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string) {
    this.assertStaff(user);
    return this.invites.list(requireTenantId(user), patientId);
  }

  @Post()
  @ApiOperation({ summary: "Request invitation permission (creates PERMISSION_PENDING row; does not send)" })
  request(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string) {
    this.assertStaff(user);
    return this.invites.requestPermission(requireTenantId(user), patientId, user.userId);
  }

  @Post(":inviteId/actions")
  @ApiOperation({ summary: "AUTHORIZE | DECLINE | CANCEL | REQUEST on an invite (no send)" })
  act(
    @CurrentUser() user: JwtUser,
    @Param("patientId") patientId: string,
    @Param("inviteId") inviteId: string,
    @Body() body: InviteActionDto,
  ) {
    this.assertStaff(user);
    return this.invites.act(requireTenantId(user), patientId, inviteId, body.action, user.userId);
  }

  @Post(":inviteId/mint-queue")
  @ApiOperation({ summary: "Mint PHI-free activation claim and mark QUEUED locally; never dispatches MessagingHub" })
  mintQueue(
    @CurrentUser() user: JwtUser,
    @Param("patientId") patientId: string,
    @Param("inviteId") inviteId: string,
    @Body() body: MintQueueDto,
  ) {
    this.assertStaff(user);
    return this.invites.mintAndQueue(requireTenantId(user), patientId, inviteId, { locale: body?.locale });
  }

  @Post(":inviteId/fixture-dispatch")
  @ApiOperation({
    summary:
      "Record PHI-free MessagingHub fixture dispatch evidence for a QUEUED invite; never sends WhatsApp/SMS and never sets sentAt",
  })
  fixtureDispatch(
    @CurrentUser() user: JwtUser,
    @Param("patientId") patientId: string,
    @Param("inviteId") inviteId: string,
  ) {
    this.assertStaff(user);
    return this.invites.queueFixtureDispatch(requireTenantId(user), patientId, inviteId);
  }

  @Post(":inviteId/send")
  @ApiOperation({ summary: "Hard-blocked: always INVITE_SEND_DISABLED until counsel enablement" })
  send(@Param("patientId") _patientId: string, @Param("inviteId") _inviteId: string) {
    return this.invites.dispatchSend();
  }
}
