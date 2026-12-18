import { Body, Controller, ForbiddenException, Get, HttpCode, Param, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { MarketplaceAuthGuard } from "./marketplace-auth.guard";
import { MarketplaceClient } from "./marketplace-client.decorator";
import type { PlatformIntegrationPrincipal } from "./platform-integration-client.service";
import { MARKET_ADMIN_SCOPE } from "./kiorly-admin-markets.controller";
import { actorFromSignedBody } from "../markets/market-actor";
import { approvalFromSignedBody } from "../plans/price-approval";
import { PlansService } from "../plans/plans.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  KiorlyAdminClonePlanBodyDto,
  KiorlyAdminCreatePlanBodyDto,
  KiorlyAdminCreatePriceBodyDto,
  KiorlyAdminPatchPlanBodyDto,
  KiorlyAdminPlanEntitlementsBodyDto,
} from "../plans/platform-plans.controller.dto";

function assertAdmin(client: PlatformIntegrationPrincipal) {
  if (!client.scopes.includes(MARKET_ADMIN_SCOPE)) {
    throw new ForbiddenException({ code: "MARKET_ADMIN_SCOPE_REQUIRED", message: "This client may not manage plans" });
  }
}

/**
 * Kiorly admin edition of the Ops console -> Clinic plan catalogue, over the SIGNED marketplace API (same pattern and scope as Market launch, ADR-060). The Clinic stays the
 * only owner of Plan, PlanEntitlement and the effective-dated PlanPrice rows; the Kiorly platform authenticates the console user, enforces the role (super admin changes,
 * ops reads) and sends the actor, which lands on the existing `plan.price.published` audit row. Only the metadata and price routes of the Clinic web are exposed:
 * SB-06 migrations stay in the Clinic's own platform console. Plan create, clone and entitlement writes are exposed here as draft catalogue commands. No PHI.
 */
@ApiTags("marketplace")
@Controller("marketplace/v1/plans")
@UseGuards(MarketplaceAuthGuard)
export class KiorlyAdminPlansController {
  constructor(
    private readonly plans: PlansService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Every plan with its entitlements and every price version, plus the Kiorly markets (id, code, currency)" })
  async list(@MarketplaceClient() c: PlatformIntegrationPrincipal) {
    assertAdmin(c);
    const [plans, markets] = await Promise.all([
      this.plans.listAllPlansUnchecked(),
      this.prisma.market.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, nameEn: true, defaultCurrency: true } }),
    ]);
    return { markets, plans };
  }

  @Post()
  @ApiOperation({ summary: "Create a missing PlanKey as a DRAFT package. Existing keys return 409. No price is published." })
  create(@MarketplaceClient() c: PlatformIntegrationPrincipal, @Body() body: KiorlyAdminCreatePlanBodyDto) {
    assertAdmin(c);
    const actor = actorFromSignedBody(body.actor);
    return this.plans.createPlanUnchecked(
      { key: body.key, nameEn: body.nameEn, nameAr: body.nameAr, sortOrder: body.sortOrder },
      { draft: true, actor: { userId: null, source: "KIORLY_ADMIN", ref: actor.id } },
    );
  }

  @Post(":planId/clone")
  @HttpCode(200)
  @ApiOperation({ summary: "Clone plan metadata and entitlements onto an unused PlanKey. Prices are not copied." })
  clone(@MarketplaceClient() c: PlatformIntegrationPrincipal, @Param("planId") planId: string, @Body() body: KiorlyAdminClonePlanBodyDto) {
    assertAdmin(c);
    const actor = actorFromSignedBody(body.actor);
    return this.plans.clonePlanUnchecked(planId, { targetKey: body.targetKey, nameEn: body.nameEn, nameAr: body.nameAr }, { userId: null, source: "KIORLY_ADMIN", ref: actor.id });
  }

  @Put(":planId/entitlements")
  @ApiOperation({ summary: "Update listed plan entitlement keys. Existing subscribers read the plan immediately. Prices stay unchanged." })
  entitlements(@MarketplaceClient() c: PlatformIntegrationPrincipal, @Param("planId") planId: string, @Body() body: KiorlyAdminPlanEntitlementsBodyDto) {
    assertAdmin(c);
    const actor = actorFromSignedBody(body.actor);
    return this.plans.replacePlanEntitlementsUnchecked(planId, body.entitlements, { userId: null, source: "KIORLY_ADMIN", ref: actor.id });
  }

  @Patch(":planId")
  @ApiOperation({ summary: "Change a plan's names, public flag or order" })
  patch(@MarketplaceClient() c: PlatformIntegrationPrincipal, @Param("planId") planId: string, @Body() body: KiorlyAdminPatchPlanBodyDto) {
    assertAdmin(c);
    actorFromSignedBody(body.actor);
    const { actor: _actor, ...rest } = body;
    return this.plans.patchPlanUnchecked(planId, rest);
  }

  @Post(":planId/prices")
  @HttpCode(200)
  @ApiOperation({ summary: "Publish an effective-dated price version (needs the approval record of the Kiorly admin: proposalId and proposedBy, a different person from the actor), or `preview: true` for the impact on subscribers without publishing" })
  price(@MarketplaceClient() c: PlatformIntegrationPrincipal, @Param("planId") planId: string, @Body() body: KiorlyAdminCreatePriceBodyDto) {
    assertAdmin(c);
    const actor = actorFromSignedBody(body.actor);
    const { actor: _actor, approval: rawApproval, ...rest } = body;
    // maker-checker: a published price (not a preview) carries the approved proposal, and the person who proposed it is never the one publishing it
    const approval = rest.preview ? null : approvalFromSignedBody(rawApproval, actor.id);
    return this.plans.createPlanPriceAs({ userId: null, source: "KIORLY_ADMIN", ref: actor.id, approval }, planId, rest);
  }
}
