import { Controller, ForbiddenException, Get, Query, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { MarketplaceAuthGuard } from "./marketplace-auth.guard";
import { MarketplaceClient } from "./marketplace-client.decorator";
import type { PlatformIntegrationPrincipal } from "./platform-integration-client.service";
import { MARKET_ADMIN_SCOPE } from "./kiorly-admin-markets.controller";
import { BillingProjectionService } from "./billing-projection.service";

function assertAdmin(client: PlatformIntegrationPrincipal) {
  if (!client.scopes.includes(MARKET_ADMIN_SCOPE)) {
    throw new ForbiddenException({
      code: "MARKET_ADMIN_SCOPE_REQUIRED",
      message: "This client may not read billing projections",
    });
  }
}

/**
 * FINAL-017 — signed Clinic (+ Nurse) billing-projection partner read (FIN-01 consumer).
 * Marketplace Control Center ingests per-org Subscription×PlanPrice; never catalogue×orgCount as MRR.
 * No PHI — SaaS subscription operational fields only.
 */
@ApiTags("marketplace")
@Controller("marketplace/v1/billing-subscriptions")
@UseGuards(MarketplaceAuthGuard)
export class BillingProjectionController {
  constructor(private readonly billing: BillingProjectionService) {}

  @Get()
  @ApiOperation({
    summary:
      "Authoritative Clinic/Nurse SaaS subscription projections for Control Center (FIN-01 / FINAL-017)",
  })
  async list(
    @MarketplaceClient() c: PlatformIntegrationPrincipal,
    @Query("market") market?: string,
  ) {
    assertAdmin(c);
    return this.billing.snapshotForMarket(market?.trim() || "EG");
  }
}
