import { Controller, ForbiddenException, Get, Query, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { MarketplaceAuthGuard } from "./marketplace-auth.guard";
import { MarketplaceClient } from "./marketplace-client.decorator";
import type { PlatformIntegrationPrincipal } from "./platform-integration-client.service";
import { MARKET_ADMIN_SCOPE } from "./kiorly-admin-markets.controller";
import { AdoptionSignalsService } from "./adoption-signals.service";

function assertAdmin(client: PlatformIntegrationPrincipal) {
  if (!client.scopes.includes(MARKET_ADMIN_SCOPE)) {
    throw new ForbiddenException({
      code: "MARKET_ADMIN_SCOPE_REQUIRED",
      message: "This client may not read adoption signals",
    });
  }
}

/** CLOSE-020 — signed Clinic/Nurse standalone workflow adoption aggregates. */
@ApiTags("marketplace")
@Controller("marketplace/v1/adoption-signals")
@UseGuards(MarketplaceAuthGuard)
export class AdoptionSignalsController {
  constructor(private readonly adoption: AdoptionSignalsService) {}

  @Get()
  @ApiOperation({ summary: "Privacy-preserving standalone workflow adoption (CLOSE-020)" })
  async list(
    @MarketplaceClient() c: PlatformIntegrationPrincipal,
    @Query("market") market?: string,
    @Query("windowDays") windowDays?: string,
  ) {
    assertAdmin(c);
    const w = Number(windowDays) || 90;
    return this.adoption.snapshotForMarket(market?.trim() || "EG", w);
  }
}