import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { EnterpriseApprovalStatus } from "@prisma/client";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { EntitlementGuard } from "../entitlements/entitlement.guard";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator";
import { ENTERPRISE_ORG_FLAG } from "./enterprise-org.constants";
import { CreateApprovalDto, CreateOrgNodeDto, ResolveApprovalDto, UpsertPolicyDto } from "./enterprise-org.dto";
import { EnterpriseOrgService } from "./enterprise-org.service";

/** Enterprise org hierarchy/policies: Enterprise plan entitlement; writes need clinic.enterprise_org (OFF => 403 FEATURE_DISABLED). */
@ApiTags("enterprise-org")
@ApiBearerAuth("bearer")
@Controller("enterprise-org")
@UseGuards(JwtAuthGuard, EntitlementGuard, FeatureGuard)
@RequiresEntitlement("enterprise_org")
export class EnterpriseOrgController {
  constructor(private readonly svc: EnterpriseOrgService) {}

  @Get("status") @ApiOperation({ summary: "Enterprise org mode and flag state" })
  status(@CurrentUser() u: JwtUser) { return this.svc.status(u); }

  @Get("structure") @ApiOperation({ summary: "Enterprise structure tree and legacy clinic branches" })
  structure(@CurrentUser() u: JwtUser) { return this.svc.getStructure(u); }

  @Post("structure/nodes") @HttpCode(200) @RequiresFeature(ENTERPRISE_ORG_FLAG)
  @ApiOperation({ summary: "Add holding/group/legal-entity/branch/department node" })
  createNode(@CurrentUser() u: JwtUser, @Body() body: CreateOrgNodeDto) { return this.svc.createNode(u, body); }

  @Get("policies") @ApiOperation({ summary: "List enterprise policies" })
  policies(@CurrentUser() u: JwtUser) { return this.svc.listPolicies(u); }

  @Post("policies/publish") @HttpCode(200) @RequiresFeature(ENTERPRISE_ORG_FLAG)
  @ApiOperation({ summary: "Publish a versioned policy effective from a date" })
  async publishPolicy(
    @CurrentUser() u: JwtUser,
    @Body() body: UpsertPolicyDto,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { replayed, version } = await this.svc.publishPolicyIdempotent(u, body, idempotencyKey);
    if (replayed) res.setHeader("Idempotent-Replay", "true");
    return version;
  }

  @Get("approvals") @ApiOperation({ summary: "List approval requests (opaque subject refs)" })
  approvals(@CurrentUser() u: JwtUser, @Query("status") status?: EnterpriseApprovalStatus) { return this.svc.listApprovals(u, status); }

  @Post("approvals") @HttpCode(200) @RequiresFeature(ENTERPRISE_ORG_FLAG)
  @ApiOperation({ summary: "Idempotent discount/refund/PO approval request" })
  createApproval(@CurrentUser() u: JwtUser, @Body() body: CreateApprovalDto) { return this.svc.createApproval(u, body); }

  @Post("approvals/:id/resolve") @HttpCode(200) @RequiresFeature(ENTERPRISE_ORG_FLAG)
  @ApiOperation({ summary: "Approve or reject pending request" })
  resolveApproval(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() body: ResolveApprovalDto) {
    return this.svc.resolveApproval(u, id, body);
  }
}
