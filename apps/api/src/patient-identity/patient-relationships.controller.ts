import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { NavTabAccessService } from "../user-nav-tabs/nav-tab-access.service";
import { PATIENT_MUTATE_ROLES } from "../user-nav-tabs/nav-tab-module-roles.contract";
import { canAccess } from "./family-delegation.core";
import { FamilyDelegationPreviewBodyDto } from "./dto/family-delegation-preview.dto";
import { CanActDto, CreateRelationshipDto } from "./dto/relationship.dto";
import { PatientRelationshipsService } from "./patient-relationships.service";

/** Guardians and delegated access on the patient page. Routes are `/patients/:id/relationships...` so they never collide with the family-links routes. */
@ApiTags("patient-identity")
@ApiBearerAuth("bearer")
@Controller("patients")
@UseGuards(JwtAuthGuard)
export class PatientRelationshipsController {
  constructor(private readonly rel: PatientRelationshipsService, private readonly nav: NavTabAccessService) {}

  private assertRegistrar(user: JwtUser) {
    return this.nav.assertMutateTab(user, "patients", PATIENT_MUTATE_ROLES, "You are not allowed to manage patient relationships");
  }

  @Post("family-delegation/preview")
  @HttpCode(200)
  @ApiOperation({ summary: "P2.38 synthetic family-delegation purpose check (no DB write)" })
  previewFamilyDelegation(@CurrentUser() user: JwtUser, @Body() body: FamilyDelegationPreviewBodyDto) {
    requireTenantId(user);
    const delegation = body.delegation
      ? {
          id: body.delegation.id,
          patientId: body.delegation.patientId,
          delegateUserId: body.delegation.delegateUserId,
          purposes: body.delegation.purposes,
          expiresAtMs: body.delegation.expiresAtMs,
          revokedAtMs: body.delegation.revokedAtMs ?? null,
        }
      : null;
    return canAccess(delegation, body.dataType, body.nowMs ?? Date.now());
  }

  @Get(":id/relationships")
  @ApiOperation({ summary: "Delegated access around one patient: who may act for them and for whom they may act, with roles, scopes, expiry and status; minor flag and the guardian review date" })
  @ApiOkResponse()
  list(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.rel.list(requireTenantId(user), user, id);
  }

  @Post(":id/relationships")
  @ApiOperation({ summary: "Grant delegated access: roles and explicit scopes (optional expiry). Guardian roles need a minor patient; the acting person must not be a minor." })
  async create(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: CreateRelationshipDto) {
    const tenantId = requireTenantId(user);
    await this.assertRegistrar(user);
    return this.rel.create(tenantId, user, id, body);
  }

  @Post(":id/relationships/can-act")
  @HttpCode(200)
  @ApiOperation({ summary: "May another patient perform a scope for this patient right now? (booking, prescription collection ...)" })
  canAct(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: CanActDto) {
    return this.rel.canAct(requireTenantId(user), user, id, body);
  }

  @Post(":id/relationships/:linkId/revoke")
  @HttpCode(200)
  @ApiOperation({ summary: "Revoke a delegation: it stops working immediately" })
  async revoke(@CurrentUser() user: JwtUser, @Param("id") id: string, @Param("linkId") linkId: string) {
    const tenantId = requireTenantId(user);
    await this.assertRegistrar(user);
    return this.rel.revoke(tenantId, user, id, linkId);
  }
}
